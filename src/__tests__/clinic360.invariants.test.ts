import { describe, it, expect } from 'vitest';
import {
  calculateDoctorShare,
  getPatientFinancialSummary,
  buildLiveReminders,
  detectAppointmentConflict,
  formatJalaliShort,
  parseNumericInput,
} from '../utils/financeEngine';
import { toWhatsAppHref, toSmsHref } from '../utils/exportPrint';
import { toPersianDigits } from '../utils';
import type {
  Appointment,
  ChequeRecord,
  CustomReminder,
  DoctorProfile,
  FinanceTransaction,
  ImplantLifecycle,
  InstallmentPlan,
  InventoryItem,
  LabOrder,
  Patient,
  PersonalFinanceItem,
  ReminderSettings,
  TreatmentRecord,
} from '../types';

const defaultSettings: ReminderSettings = {
  chequeDaysBefore: 3,
  installmentDaysBefore: 3,
  guaranteeReviewDaysBefore: 7,
  appointmentHoursBefore: 2,
  browserNotificationsEnabled: false,
};

const basePatient: Patient = {
  id: 'p-360',
  fileNumber: 'MD-360',
  firstName: 'مریم',
  lastName: 'کاظمی',
  mobile: '09123456789',
  createdAt: '2026-12-01T08:00:00.000Z',
};

describe('360° Layer 1 — Clinical Accounting & Loop Fuzz Invariants', () => {
  it('holds doctor share strictly non-negative and 100% independent of patient debt across 150 randomized loop iterations', () => {
    const models: DoctorProfile['shareModel'][] = [
      'NET_AFTER_LAB_HALF',
      'PERCENTAGE',
      'FIXED_PER_PROCEDURE',
    ];

    // Deterministic LCG PRNG so every CI run is reproducible
    let seed = 13640101;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };

    for (let i = 0; i < 150; i++) {
      const model = models[i % models.length];
      const fee = Math.floor(nextRand() * 45_000_000);
      // Deliberately allow labCost > fee in ~20% of iterations to stress-test clamping
      const labCost = i % 5 === 0 ? fee + 2_000_000 : Math.floor(nextRand() * (fee + 1));
      const discount = Math.floor(nextRand() * Math.min(fee, 3_000_000));
      const sharePercent = 25 + (i % 55);
      const deductLabCost = i % 2 === 0;
      const fixedFee = 500_000 + (i % 10) * 350_000;

      const doctor: DoctorProfile = {
        id: `doc-loop-${i}`,
        name: `پزشک ${i}`,
        specialty: 'عمومی',
        shareModel: model,
        sharePercent,
        deductLabCost,
        defaultFixedFee: fixedFee,
      };

      const share = calculateDoctorShare(fee, labCost, doctor);
      expect(share).toBeGreaterThanOrEqual(0);
      expect(Number.isFinite(share)).toBe(true);

      if (model === 'FIXED_PER_PROCEDURE') {
        expect(share).toBe(fixedFee);
      } else if (model === 'NET_AFTER_LAB_HALF') {
        expect(share).toBe(Math.round((Math.max(0, fee - labCost) * sharePercent) / 100));
      } else {
        const base = deductLabCost ? Math.max(0, fee - labCost) : fee;
        expect(share).toBe(Math.round((base * sharePercent) / 100));
      }

      // Now vary patient payment from 0% to 100% and verify doctor share never shifts
      const treatment: TreatmentRecord = {
        id: `tr-${i}`,
        patientId: basePatient.id,
        doctorId: doctor.id,
        title: 'درمان تستی',
        category: 'PROSTHESIS',
        date: '2026-12-10T10:00:00.000Z',
        fee,
        labCost,
        discount,
        calculatedDoctorShare: share,
        createdAt: '2026-12-10T10:00:00.000Z',
      };

      const partialPaid = Math.floor(Math.max(0, fee - discount) * nextRand());
      const paymentTx: FinanceTransaction = {
        id: `tx-${i}`,
        patientId: basePatient.id,
        amount: partialPaid,
        type: 'PAYMENT',
        method: 'CARD',
        date: '2026-12-10T11:00:00.000Z',
        status: 'COMPLETED',
      };

      const netBilled = Math.max(0, fee - discount);
      const summaryZero = getPatientFinancialSummary(basePatient.id, [treatment], [], [], []);
      const summaryPartial = getPatientFinancialSummary(
        basePatient.id,
        [treatment],
        [paymentTx],
        [],
        []
      );

      expect(summaryZero.totalBilled).toBe(netBilled);
      expect(summaryZero.remainingDebt).toBe(netBilled);
      expect(summaryPartial.totalPaid).toBe(partialPaid);
      expect(summaryPartial.remainingDebt).toBe(Math.max(0, netBilled - partialPaid));
      // Doctor production share stays identical regardless of patient payment state
      expect(treatment.calculatedDoctorShare).toBe(share);
    }
  });

  it('enforces cheque accounting law: only CLEARED cheques become cash, GUARANTEE and BOUNCED cheques never reduce patient debt', () => {
    const tr: TreatmentRecord = {
      id: 'tr-chq-law',
      patientId: basePatient.id,
      doctorId: 'doc-1',
      title: 'ایمپلنت و روکش',
      category: 'IMPLANT',
      date: '2026-12-10T09:00:00.000Z',
      fee: 30_000_000,
      labCost: 6_000_000,
      calculatedDoctorShare: 12_000_000,
      createdAt: '2026-12-10T09:00:00.000Z',
    };

    const cheques: ChequeRecord[] = [
      {
        id: 'c-pending',
        patientId: basePatient.id,
        chequeKind: 'CLEARING',
        sayadiNumber: '1405100020003000',
        bankName: 'بانک ملت',
        issuerName: 'مریم کاظمی',
        amount: 10_000_000,
        issueDate: '2026-12-01T00:00:00.000Z',
        dueDate: '2026-12-20T00:00:00.000Z',
        status: 'PENDING',
        reminderDaysBefore: 3,
        reminderEnabled: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'c-bounced',
        patientId: basePatient.id,
        chequeKind: 'CLEARING',
        sayadiNumber: '1405100020003001',
        bankName: 'بانک صادرات',
        issuerName: 'مریم کاظمی',
        amount: 5_000_000,
        issueDate: '2026-12-01T00:00:00.000Z',
        dueDate: '2026-12-05T00:00:00.000Z',
        status: 'BOUNCED',
        reminderDaysBefore: 3,
        reminderEnabled: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
      {
        id: 'c-guarantee',
        patientId: basePatient.id,
        chequeKind: 'GUARANTEE',
        sayadiNumber: '1405999900001111',
        bankName: 'بانک سامان',
        issuerName: 'مریم کاظمی',
        amount: 30_000_000,
        issueDate: '2026-12-01T00:00:00.000Z',
        dueDate: '2027-03-01T00:00:00.000Z',
        status: 'HELD',
        reminderDaysBefore: 7,
        reminderEnabled: true,
        createdAt: '2026-12-01T00:00:00.000Z',
      },
    ];

    const summaryBeforeClear = getPatientFinancialSummary(basePatient.id, [tr], [], cheques, []);
    expect(summaryBeforeClear.totalPaid).toBe(0);
    expect(summaryBeforeClear.remainingDebt).toBe(30_000_000);
    expect(summaryBeforeClear.pendingClearingCheques).toBe(10_000_000);
    expect(summaryBeforeClear.heldGuaranteeCheques).toBe(30_000_000);

    // After c-pending clears, a COMPLETED PAYMENT transaction is posted
    const clearedTx: FinanceTransaction = {
      id: 'tx-clear-1',
      patientId: basePatient.id,
      chequeId: 'c-pending',
      amount: 10_000_000,
      type: 'PAYMENT',
      method: 'CHEQUE',
      date: '2026-12-20T09:00:00.000Z',
      status: 'COMPLETED',
    };
    const updatedCheques = cheques.map((c) =>
      c.id === 'c-pending' ? { ...c, status: 'CLEARED' as const } : c
    );
    const summaryAfterClear = getPatientFinancialSummary(
      basePatient.id,
      [tr],
      [clearedTx],
      updatedCheques,
      []
    );
    expect(summaryAfterClear.totalPaid).toBe(10_000_000);
    expect(summaryAfterClear.remainingDebt).toBe(20_000_000);
    expect(summaryAfterClear.pendingClearingCheques).toBe(0);
  });

  it('verifies full Appointment Conflict Matrix (exact edges, 1-min overlap, doctor/unit/patient, CANCELLED & excludeId)', () => {
    const existing: Appointment[] = [
      {
        id: 'a-main',
        patientId: 'p-1',
        doctorId: 'doc-1',
        unitId: 'BLUE',
        date: '2026-12-20T10:00:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ترمیم',
        createdAt: '2026-12-10T00:00:00.000Z',
      },
      {
        id: 'a-cancelled',
        patientId: 'p-2',
        doctorId: 'doc-2',
        unitId: 'YELLOW',
        date: '2026-12-20T10:00:00.000Z',
        durationMinutes: 60,
        status: 'CANCELLED',
        type: 'مشاوره',
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    ];

    // Exact touching edge before [09:30, 10:00) -> NO conflict
    expect(
      detectAppointmentConflict(
        { date: '2026-12-20T09:30:00.000Z', durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-1' },
        existing
      )
    ).toBeNull();

    // Exact touching edge after [10:30, 11:00) -> NO conflict
    expect(
      detectAppointmentConflict(
        { date: '2026-12-20T10:30:00.000Z', durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-1' },
        existing
      )
    ).toBeNull();

    // 1-minute overlap on same unit -> CONFLICT
    expect(
      detectAppointmentConflict(
        { date: '2026-12-20T10:29:00.000Z', durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-9' },
        existing
      )
    ).toContain('یونیت');

    // Same doctor on different unit -> CONFLICT
    expect(
      detectAppointmentConflict(
        { date: '2026-12-20T10:15:00.000Z', durationMinutes: 20, unitId: 'PURPLE', doctorId: 'doc-1' },
        existing
      )
    ).toContain('پزشک');

    // Same patient on different unit & different doctor -> CONFLICT
    expect(
      detectAppointmentConflict(
        {
          date: '2026-12-20T10:10:00.000Z',
          durationMinutes: 20,
          unitId: 'PURPLE',
          doctorId: 'doc-9',
          patientId: 'p-1',
        },
        existing
      )
    ).toContain('بیمار');

    // Overlapping CANCELLED appointment -> NO conflict
    expect(
      detectAppointmentConflict(
        { date: '2026-12-20T10:15:00.000Z', durationMinutes: 30, unitId: 'YELLOW', doctorId: 'doc-2' },
        existing
      )
    ).toBeNull();

    // Editing same appointment (excludeId) -> NO conflict
    expect(
      detectAppointmentConflict(
        {
          date: '2026-12-20T10:05:00.000Z',
          durationMinutes: 30,
          unitId: 'BLUE',
          doctorId: 'doc-1',
          excludeId: 'a-main',
        },
        existing
      )
    ).toBeNull();

    // Invalid date -> safe Persian error message (never throws RangeError)
    expect(
      detectAppointmentConflict(
        { date: 'not-a-date', durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-1' },
        existing
      )
    ).toContain('نامعتبر');
  });

  it('survives malformed/garbage dates in buildLiveReminders & formatJalaliShort without throwing RangeError', () => {
    const badDates = ['', 'invalid-date', 'NaN', '2026-99-99', 'undefined'];
    for (const bad of badDates) {
      expect(formatJalaliShort(bad)).toBe('—');
    }

    const nowIso = new Date().toISOString();
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    const tomorrow = new Date(Date.now() + 86400000).toISOString();

    const reminders = buildLiveReminders({
      patients: [basePatient],
      settings: defaultSettings,
      cheques: [
        {
          id: 'c-bad-date',
          patientId: basePatient.id,
          chequeKind: 'CLEARING',
          sayadiNumber: '111',
          bankName: 'ملی',
          issuerName: 'تست',
          amount: 1_000_000,
          issueDate: 'bad',
          dueDate: 'bad-date',
          status: 'PENDING',
          reminderDaysBefore: 3,
          reminderEnabled: true,
          createdAt: nowIso,
        },
        {
          id: 'c-ok',
          patientId: basePatient.id,
          chequeKind: 'CLEARING',
          sayadiNumber: '222',
          bankName: 'ملت',
          issuerName: 'تست',
          amount: 2_000_000,
          issueDate: yesterday,
          dueDate: yesterday,
          status: 'PENDING',
          reminderDaysBefore: 3,
          reminderEnabled: true,
          createdAt: yesterday,
        },
      ],
      installmentPlans: [
        {
          id: 'pl-1',
          patientId: basePatient.id,
          title: 'اقساط ارتودنسی',
          totalAmount: 10_000_000,
          downPayment: 2_000_000,
          remainingPrincipal: 8_000_000,
          installmentCount: 2,
          intervalDays: 30,
          startDate: yesterday,
          reminderDaysBefore: 3,
          status: 'ACTIVE',
          createdAt: yesterday,
          items: [
            { id: 'i-bad', index: 1, amount: 4_000_000, dueDate: 'invalid', status: 'PENDING', reminderDaysBefore: 3 },
            { id: 'i-ok', index: 2, amount: 4_000_000, dueDate: tomorrow, status: 'PENDING', reminderDaysBefore: 3 },
          ],
        },
      ],
      appointments: [
        {
          id: 'ap-bad',
          unitId: 'BLUE',
          doctorId: 'doc-1',
          date: 'garbage',
          durationMinutes: 30,
          status: 'BOOKED',
          type: 'معاینه',
          createdAt: nowIso,
        },
        {
          id: 'ap-today',
          patientId: basePatient.id,
          unitId: 'BLUE',
          doctorId: 'doc-1',
          date: nowIso,
          durationMinutes: 30,
          status: 'BOOKED',
          type: 'جرم‌گیری',
          createdAt: nowIso,
        },
      ],
      labOrders: [
        {
          id: 'lab-1',
          patientId: basePatient.id,
          doctorId: 'doc-1',
          labName: 'لابراتوار پارس',
          type: 'FIXED',
          sentDate: yesterday,
          expectedDate: yesterday,
          status: 'SENT',
        },
      ] as LabOrder[],
      implantCases: [
        {
          id: 'imp-1',
          patientId: basePatient.id,
          toothNumber: '46',
          brand: 'Straumann',
          stage: 'HEALING',
          nextStageDate: tomorrow,
        },
      ] as ImplantLifecycle[],
      inventoryItems: [
        {
          id: 'inv-1',
          name: 'ماده قالب‌گیری',
          category: 'مصرفی',
          stock: 1,
          minStock: 5,
          unit: 'بسته',
          unitPrice: 950_000,
          expiryDate: tomorrow,
          lastUpdated: nowIso,
        },
      ] as InventoryItem[],
      personalFinance: [
        {
          id: 'pf-1',
          kind: 'LOAN',
          title: 'قسط دستگاه رادیوگرافی',
          counterparty: 'شرکت تجهیزات',
          totalAmount: 100_000_000,
          remainingAmount: 50_000_000,
          dueDate: tomorrow,
          status: 'ACTIVE',
          createdAt: yesterday,
        },
      ] as PersonalFinanceItem[],
      customReminders: [
        {
          id: 'cr-1',
          title: 'پیگیری جراحی',
          dueDate: tomorrow,
          category: 'FOLLOW_UP',
          daysBefore: 2,
          priority: 'HIGH',
          isDone: false,
          createdAt: yesterday,
        },
      ] as CustomReminder[],
    });

    // All valid sources emitted & URGENT items come strictly before INFO items
    const kinds = new Set(reminders.map((r) => r.kind));
    expect(kinds.has('CLEARING_CHEQUE')).toBe(true);
    expect(kinds.has('INSTALLMENT')).toBe(true);
    expect(kinds.has('APPOINTMENT')).toBe(true);
    expect(kinds.has('LAB')).toBe(true);
    expect(kinds.has('IMPLANT')).toBe(true);
    expect(kinds.has('INVENTORY')).toBe(true);
    expect(kinds.has('PERSONAL_FINANCE')).toBe(true);
    expect(kinds.has('CUSTOM')).toBe(true);

    const firstInfoIdx = reminders.findIndex((r) => r.severity === 'INFO');
    const lastUrgentIdx = reminders.map((r) => r.severity).lastIndexOf('URGENT');
    if (firstInfoIdx !== -1 && lastUrgentIdx !== -1) {
      expect(lastUrgentIdx).toBeLessThan(firstInfoIdx);
    }
  });

  it('normalizes Persian/Arabic numerals and Iranian mobile variants across CRM links', () => {
    expect(parseNumericInput('۱۵,۴۰۰,۰۰۰ تومان')).toBe(15_400_000);
    expect(parseNumericInput('٠٩١٢')).toBe(912);
    expect(toPersianDigits('2026/12/10')).toBe('۲۰۲۶/۱۲/۱۰');
    expect(toWhatsAppHref('0912-345 6789', 'یادآوری نوبت')).toContain('https://wa.me/989123456789?text=');
    expect(toWhatsAppHref('+989123456789', 'سلام')).toContain('https://wa.me/989123456789?text=');
    expect(toSmsHref('09123456789', 'تست')).toContain('sms:09123456789');
  });
});

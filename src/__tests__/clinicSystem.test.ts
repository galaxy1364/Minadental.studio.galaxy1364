import { describe, it, expect, afterAll } from 'vitest';
import type { AddressInfo } from 'node:net';
import {
  calculateDoctorShare,
  getPatientFinancialSummary,
  buildLiveReminders,
  parseNumericInput,
} from '../utils/financeEngine';
import type {
  Appointment,
  ChequeRecord,
  CustomReminder,
  DoctorProfile,
  FinanceTransaction,
  InstallmentPlan,
  Patient,
  ReminderSettings,
  TreatmentRecord,
} from '../types';
import { createApp } from '../../server';

const doctorNetHalf: DoctorProfile = {
  id: 'doc-sara',
  name: 'دکتر سارا احمدی',
  specialty: 'پروتز و زیبایی',
  shareModel: 'NET_AFTER_LAB_HALF',
  sharePercent: 50,
  deductLabCost: true,
};

const doctorPercentage: DoctorProfile = {
  id: 'doc-ali',
  name: 'دکتر علی نادری',
  specialty: 'ترمیم',
  shareModel: 'PERCENTAGE',
  sharePercent: 40,
  deductLabCost: false,
};

const doctorFixed: DoctorProfile = {
  id: 'doc-reza',
  name: 'دکتر رضا کریمی',
  specialty: 'درمان ریشه',
  shareModel: 'FIXED_PER_PROCEDURE',
  sharePercent: 0,
  deductLabCost: false,
  defaultFixedFee: 2500000,
};

const samplePatients: Patient[] = [
  {
    id: 'p-1001',
    fileNumber: 'MD-1001',
    firstName: 'علی',
    lastName: 'رضایی',
    mobile: '09121234567',
    createdAt: '2026-12-01T08:00:00.000Z',
  },
];

const defaultReminderSettings: ReminderSettings = {
  chequeDaysBefore: 3,
  installmentDaysBefore: 3,
  guaranteeReviewDaysBefore: 7,
  appointmentHoursBefore: 2,
  browserNotificationsEnabled: false,
};

describe('Mina Dental — Doctor Production Share Engine (Independent of Patient Debt)', () => {
  it('computes (fee - labCost) / 2 accurately for NET_AFTER_LAB_HALF', () => {
    expect(calculateDoctorShare(18_000_000, 3_000_000, doctorNetHalf)).toBe(7_500_000);
  });

  it('computes gross percentage accurately when deductLabCost is false', () => {
    expect(calculateDoctorShare(10_000_000, 2_000_000, doctorPercentage)).toBe(4_000_000);
  });

  it('computes fixed surgical/procedure fee regardless of billed amount', () => {
    expect(calculateDoctorShare(6_500_000, 500_000, doctorFixed)).toBe(2_500_000);
    expect(calculateDoctorShare(6_500_000, 500_000, doctorFixed, 'FIXED_PER_PROCEDURE', 3_200_000)).toBe(3_200_000);
  });

  it('keeps doctor share strictly independent of unpaid patient debt or installments', () => {
    const share = calculateDoctorShare(18_000_000, 3_000_000, doctorNetHalf);
    const treatment: TreatmentRecord = {
      id: 'tr-1',
      patientId: 'p-1001',
      doctorId: 'doc-sara',
      title: 'روکش زیرکونیا',
      category: 'PROSTHESIS',
      date: new Date().toISOString(),
      fee: 18_000_000,
      labCost: 3_000_000,
      calculatedDoctorShare: share,
      createdAt: new Date().toISOString(),
    };

    // Patient paid 0 Toman and owes full 18,000,000 Toman
    const unpaidSummary = getPatientFinancialSummary('p-1001', [treatment], [], [], []);
    expect(unpaidSummary.remainingDebt).toBe(18_000_000);
    expect(unpaidSummary.totalPaid).toBe(0);
    // Doctor earned share MUST remain 7,500,000 Toman
    expect(treatment.calculatedDoctorShare).toBe(7_500_000);
  });
});

describe('Mina Dental — Clearing vs Guarantee Cheques & Installments Accounting', () => {
  it('excludes GUARANTEE cheques and PENDING CLEARING cheques from clinic cash collections', () => {
    const treatment: TreatmentRecord = {
      id: 'tr-1',
      patientId: 'p-1001',
      doctorId: 'doc-sara',
      title: 'ایمپلنت کامل',
      category: 'IMPLANT',
      date: new Date().toISOString(),
      fee: 20_000_000,
      labCost: 4_000_000,
      calculatedDoctorShare: 8_000_000,
      createdAt: new Date().toISOString(),
    };

    const cheques: ChequeRecord[] = [
      {
        id: 'chq-clr-1',
        patientId: 'p-1001',
        chequeKind: 'CLEARING',
        sayadiNumber: '1405111122223333',
        bankName: 'بانک ملت',
        issuerName: 'علی رضایی',
        amount: 8_000_000,
        issueDate: new Date().toISOString(),
        dueDate: new Date(Date.now() + 86400000).toISOString(),
        status: 'PENDING',
        reminderDaysBefore: 3,
        reminderEnabled: true,
        createdAt: new Date().toISOString(),
      },
      {
        id: 'chq-guar-1',
        patientId: 'p-1001',
        chequeKind: 'GUARANTEE',
        sayadiNumber: '1405999988887777',
        bankName: 'بانک سامان',
        issuerName: 'علی رضایی',
        amount: 15_000_000,
        issueDate: new Date().toISOString(),
        dueDate: new Date(Date.now() + 60 * 86400000).toISOString(),
        status: 'HELD',
        reminderDaysBefore: 7,
        reminderEnabled: true,
        createdAt: new Date().toISOString(),
      },
    ];

    const transactions: FinanceTransaction[] = [
      {
        id: 'tx-1',
        patientId: 'p-1001',
        amount: 5_000_000,
        type: 'PAYMENT',
        method: 'CARD',
        date: new Date().toISOString(),
        status: 'COMPLETED',
      },
    ];

    const summary = getPatientFinancialSummary('p-1001', [treatment], transactions, cheques, []);
    expect(summary.totalBilled).toBe(20_000_000);
    expect(summary.totalPaid).toBe(5_000_000);
    expect(summary.remainingDebt).toBe(15_000_000);
    expect(summary.pendingClearingCheques).toBe(8_000_000);
    expect(summary.heldGuaranteeCheques).toBe(15_000_000);
  });

  it('parses Persian, Arabic, and formatted currency numbers accurately', () => {
    expect(parseNumericInput('۱۲,۵۰۰,۰۰۰')).toBe(12_500_000);
    expect(parseNumericInput('٣,٢٠٠,٠٠٠ تومان')).toBe(3_200_000);
    expect(parseNumericInput('4,750,000')).toBe(4_750_000);
  });
});

describe('Mina Dental — Live Reminders Engine (Cheques, Guarantee Return, Installments)', () => {
  it('generates URGENT overdue alerts and SUCCESS guarantee return alerts for completed plans', () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    const tomorrow = new Date(Date.now() + 86400000).toISOString();

    const completedPlan: InstallmentPlan = {
      id: 'plan-done',
      patientId: 'p-1001',
      title: 'طرح اقساط تسویه‌شده',
      totalAmount: 10_000_000,
      downPayment: 4_000_000,
      remainingPrincipal: 6_000_000,
      installmentCount: 2,
      intervalDays: 30,
      startDate: yesterday,
      reminderDaysBefore: 3,
      guaranteeChequeId: 'chq-guar-ready',
      items: [
        {
          id: 'i1',
          index: 1,
          amount: 3_000_000,
          dueDate: yesterday,
          status: 'PAID',
          reminderDaysBefore: 3,
        },
        {
          id: 'i2',
          index: 2,
          amount: 3_000_000,
          dueDate: tomorrow,
          status: 'PAID',
          reminderDaysBefore: 3,
        },
      ],
      status: 'COMPLETED',
      createdAt: yesterday,
    };

    const cheques: ChequeRecord[] = [
      {
        id: 'chq-overdue',
        patientId: 'p-1001',
        chequeKind: 'CLEARING',
        sayadiNumber: '1405000011112222',
        bankName: 'بانک ملی',
        issuerName: 'علی رضایی',
        amount: 4_000_000,
        issueDate: yesterday,
        dueDate: yesterday,
        status: 'PENDING',
        reminderDaysBefore: 3,
        reminderEnabled: true,
        createdAt: yesterday,
      },
      {
        id: 'chq-guar-ready',
        patientId: 'p-1001',
        chequeKind: 'GUARANTEE',
        sayadiNumber: '1405333344445555',
        bankName: 'بانک پاسارگاد',
        issuerName: 'علی رضایی',
        amount: 10_000_000,
        issueDate: yesterday,
        dueDate: tomorrow,
        status: 'HELD',
        linkedInstallmentPlanId: 'plan-done',
        reminderDaysBefore: 7,
        reminderEnabled: true,
        createdAt: yesterday,
      },
    ];

    const customReminders: CustomReminder[] = [
      {
        id: 'rem-active',
        title: 'تماس تایید صیاد',
        dueDate: tomorrow,
        category: 'CHEQUE',
        patientId: 'p-1001',
        daysBefore: 2,
        priority: 'HIGH',
        isDone: false,
        createdAt: yesterday,
      },
      {
        id: 'rem-done',
        title: 'یادآوری انجام‌شده',
        dueDate: tomorrow,
        category: 'OTHER',
        daysBefore: 2,
        priority: 'LOW',
        isDone: true,
        createdAt: yesterday,
      },
    ];

    const appointments: Appointment[] = [];

    const reminders = buildLiveReminders({
      cheques,
      installmentPlans: [completedPlan],
      appointments,
      customReminders,
      patients: samplePatients,
      settings: defaultReminderSettings,
    });

    const overdueChequeRem = reminders.find((r) => r.refId === 'chq-overdue');
    const guaranteeReturnRem = reminders.find((r) => r.refId === 'chq-guar-ready');
    const customActiveRem = reminders.find((r) => r.refId === 'rem-active');
    const customDoneRem = reminders.find((r) => r.refId === 'rem-done');

    expect(overdueChequeRem?.severity).toBe('URGENT');
    expect(guaranteeReturnRem?.severity).toBe('SUCCESS');
    expect(guaranteeReturnRem?.badgeText).toBe('قابل استرداد');
    expect(customActiveRem?.severity).toBe('URGENT');
    expect(customDoneRem).toBeUndefined();
  });
});

describe('Mina Dental — Express Backend Security & Auth Gate', () => {
  const app = createApp();
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  afterAll(() => {
    server.close();
  });

  it('responds 200 OK on /api/health', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual({ status: 'ok' });
  });

  it('rejects unauthenticated GET /api/clinic/bootstrap with 401', async () => {
    const res = await fetch(`${baseUrl}/api/clinic/bootstrap`);
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated PUT /api/clinic/cheques/:id with 401', async () => {
    const res = await fetch(`${baseUrl}/api/clinic/cheques/chq-test-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ amount: 1000000 }),
    });
    expect(res.status).toBe(401);
  });

  it('rejects invalid Bearer tokens on protected routes with 401', async () => {
    const res = await fetch(`${baseUrl}/api/clinic/bootstrap`, {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated POST /api/ai/chat with 401', async () => {
    const res = await fetch(`${baseUrl}/api/ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: 'خلاصه امروز کلینیک' }),
    });
    expect(res.status).toBe(401);
  });

  it('rejects unauthenticated PUT /api/clinic/labs/:id with 401', async () => {
    const res = await fetch(`${baseUrl}/api/clinic/labs/lab-1`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ workType: 'روکش زیرکونیا' }),
    });
    expect(res.status).toBe(401);
  });
});

describe('Mina Dental — Clinical Audit Modules (Lab, Implants, Inventory, Conflicts, CRM)', () => {
  it('generates live alerts for delayed lab orders, upcoming implant stages, low inventory, and personal finance dues', () => {
    const yesterday = new Date(Date.now() - 86400000).toISOString();
    const tomorrow = new Date(Date.now() + 86400000).toISOString();

    const reminders = buildLiveReminders({
      cheques: [],
      installmentPlans: [],
      appointments: [],
      customReminders: [],
      patients: samplePatients,
      labOrders: [
        {
          id: 'lab-late',
          patientId: 'p-1001',
          doctorId: 'doc-sara',
          labName: 'لابراتوار پارس',
          type: 'FIXED',
          toothNumber: '14',
          sentDate: yesterday,
          expectedDate: yesterday,
          status: 'SENT',
          cost: 2_500_000,
        },
      ],
      implantCases: [
        {
          id: 'imp-1',
          patientId: 'p-1001',
          toothNumber: '36',
          brand: 'Osstem',
          model: 'TSIII 4.5x10',
          surgeryDate: yesterday,
          stage: 'HEALING',
          nextStageDate: tomorrow,
        },
      ],
      inventoryItems: [
        {
          id: 'inv-low',
          name: 'کامپوزیت A2',
          category: 'ترمیم',
          stock: 0,
          minStock: 4,
          unit: 'سرنگ',
          unitPrice: 1_200_000,
          lastUpdated: yesterday,
        },
      ],
      personalFinance: [
        {
          id: 'pf-1',
          title: 'اجاره مطب',
          kind: 'RENT',
          counterparty: 'مالک ساختمان',
          totalAmount: 40_000_000,
          remainingAmount: 40_000_000,
          dueDate: tomorrow,
          status: 'ACTIVE',
          createdAt: yesterday,
        },
      ],
      settings: defaultReminderSettings,
    });

    expect(reminders.some((r) => r.kind === 'LAB' && r.severity === 'URGENT')).toBe(true);
    expect(reminders.some((r) => r.kind === 'IMPLANT')).toBe(true);
    expect(reminders.some((r) => r.kind === 'INVENTORY' && r.severity === 'URGENT')).toBe(true);
    expect(reminders.some((r) => r.kind === 'PERSONAL_FINANCE')).toBe(true);
  });

  it('detects overlapping unit and doctor appointment conflicts accurately', async () => {
    const { detectAppointmentConflict } = await import('../utils/financeEngine');
    const existing: Appointment[] = [
      {
        id: 'appt-1',
        patientId: 'p-1001',
        doctorId: 'doc-sara',
        unitId: 'BLUE',
        date: '2026-12-15T10:00:00.000Z',
        durationMinutes: 60,
        status: 'BOOKED',
        type: 'درمان ریشه',
        createdAt: '2026-12-10T08:00:00.000Z',
      },
    ];

    // Same unit overlapping (10:30 - 11:00)
    const unitConflict = detectAppointmentConflict(
      {
        date: '2026-12-15T10:30:00.000Z',
        durationMinutes: 30,
        unitId: 'BLUE',
        doctorId: 'doc-ali',
      },
      existing
    );
    expect(unitConflict).toBeTruthy();

    // Non-overlapping slot (11:00 - 11:30)
    const noConflict = detectAppointmentConflict(
      {
        date: '2026-12-15T11:00:00.000Z',
        durationMinutes: 30,
        unitId: 'BLUE',
        doctorId: 'doc-sara',
      },
      existing
    );
    expect(noConflict).toBeNull();
  });

  it('formats Iranian mobile numbers cleanly into WhatsApp and SMS links', async () => {
    const { toWhatsAppHref, toSmsHref } = await import('../utils/exportPrint');
    expect(toWhatsAppHref('09121234567', 'سلام')).toBe('https://wa.me/989121234567?text=%D8%B3%D9%84%D8%A7%D9%85');
    expect(toSmsHref('09121234567', 'یادآوری')).toContain('sms:09121234567');
  });
});

import React, { useEffect } from 'react';
import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import type { AddressInfo } from 'node:net';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { createApp } from '../../server';
import type { AuthRequest } from '../middleware/auth';
import { AppProvider, useAppStore } from '../store';
import Treatments from '../pages/Treatments';
import {
  buildLiveReminders,
  calculateDoctorShare,
  computeDailyCashRegister,
  computeLabFinancialLedger,
  getPatientFinancialSummary,
  validateSayadiNumber,
} from '../utils/financeEngine';
import { parsePalmerTooth } from '../utils/palmer';
import { getFdiFromPalmer } from '../components/dental/toothAnatomy';
import type {
  Appointment,
  ChequeRecord,
  DoctorPayout,
  DoctorProfile,
  FinanceTransaction,
  ImplantLifecycle,
  InstallmentPlan,
  InventoryItem,
  LabOrder,
  Patient,
  ReminderSettings,
  Role,
  TreatmentRecord,
} from '../types';

function StoreProbe({
  role,
  onStore,
}: {
  role?: Role;
  onStore: (s: ReturnType<typeof useAppStore>) => void;
}) {
  const store = useAppStore();
  onStore(store);
  useEffect(() => {
    if (role && store.currentUser?.role !== role) {
      store.switchClinicRole(role);
    }
  }, [role]);
  return null;
}

function createFullEcosystemServerDb() {
  const patientsMap = new Map<string, any>();
  const appointmentsMap = new Map<string, any>();
  const treatmentsMap = new Map<string, any>();
  const payoutsMap = new Map<string, any>();
  const installmentsMap = new Map<string, any>();
  const chequesMap = new Map<string, any>();
  const transactionsMap = new Map<string, any>();
  const labsMap = new Map<string, any>();
  const implantsMap = new Map<string, any>();
  const inventoryMap = new Map<string, any>();

  const staffMembers = [
    {
      id: 'st-mgr',
      name: 'Manager',
      role: 'MANAGER',
      email: 'admin@minadental.ir',
      mobile: '09120000001',
      active: true,
      canEditPrices: true,
      canViewFinance: true,
      canManageStaff: true,
    },
    {
      id: 'st-doc',
      name: 'Doctor',
      role: 'DOCTOR',
      email: 'doc@minadental.ir',
      mobile: '09120000004',
      active: true,
      canEditPrices: false,
      canViewFinance: false,
      canManageStaff: false,
    },
    {
      id: 'st-sec',
      name: 'Secretary',
      role: 'SECRETARY',
      email: 'sec@minadental.ir',
      mobile: '09120000002',
      active: true,
      canEditPrices: false,
      canViewFinance: true,
      canManageStaff: false,
    },
    {
      id: 'st-asst',
      name: 'Assistant',
      role: 'ASSISTANT',
      email: 'asst@minadental.ir',
      mobile: '09120000003',
      active: true,
      canEditPrices: false,
      canViewFinance: false,
      canManageStaff: false,
    },
  ];

  return {
    patientsMap,
    appointmentsMap,
    treatmentsMap,
    payoutsMap,
    installmentsMap,
    chequesMap,
    transactionsMap,
    labsMap,
    implantsMap,
    inventoryMap,
    deps: {
      mutationRateLimitMax: 300,
      authMiddleware: (req: AuthRequest, res: any, next: any) => {
        const hdr = String(req.headers['x-test-user'] || '');
        if (!hdr) {
          res.status(401).json({ error: 'Unauthorized' });
          return;
        }
        const [uid, email, name] = hdr.split('|');
        req.user = { uid, email, name } as any;
        next();
      },
      getOrCreateUser: async (uid: string, email: string, displayName?: string) => ({
        id: 1,
        uid,
        email,
        displayName: displayName || null,
        role: email === 'admin@minadental.ir' ? 'ADMIN' : 'STAFF',
        createdAt: new Date(),
      }),
      getClinicSnapshot: async () => ({
        doctors: [],
        patients: Array.from(patientsMap.values()),
        appointments: Array.from(appointmentsMap.values()),
        treatmentRecords: Array.from(treatmentsMap.values()),
        doctorPayouts: Array.from(payoutsMap.values()),
        installmentPlans: Array.from(installmentsMap.values()),
        cheques: Array.from(chequesMap.values()),
        financeTransactions: Array.from(transactionsMap.values()),
        customReminders: [],
        labOrders: Array.from(labsMap.values()),
        implantCases: Array.from(implantsMap.values()),
        inventoryItems: Array.from(inventoryMap.values()),
        services: [],
        staffMembers,
        personalFinance: [],
        campaigns: [],
        insurances: [],
        patientImages: [],
      }) as any,
      upsertPatient: async (row: any) => {
        patientsMap.set(row.id, row);
        return row;
      },
      upsertAppointment: async (row: any) => {
        appointmentsMap.set(row.id, row);
        return row;
      },
      upsertTreatmentRecord: async (row: any) => {
        treatmentsMap.set(row.id, row);
        return row;
      },
      upsertDoctorPayout: async (row: any) => {
        payoutsMap.set(row.id, row);
        return row;
      },
      upsertInstallmentPlan: async (row: any) => {
        installmentsMap.set(row.id, row);
        return row;
      },
      upsertCheque: async (row: any) => {
        chequesMap.set(row.id, row);
        return row;
      },
      upsertFinanceTransaction: async (row: any) => {
        transactionsMap.set(row.id, row);
        return row;
      },
      upsertLabOrder: async (row: any) => {
        labsMap.set(row.id, row);
        return row;
      },
      upsertImplantCase: async (row: any) => {
        implantsMap.set(row.id, row);
        return row;
      },
      upsertInventoryItem: async (row: any) => {
        inventoryMap.set(row.id, row);
        return row;
      },
      deleteInventoryItemById: async (id: string) => {
        inventoryMap.delete(id);
      },
    },
  };
}

describe('MD-WP-0032 — Full 360° Treatments + Appointments + Patients + Finance/Lab/Implant/Inventory/Reminders Ecosystem & 53,500-Record Unbounded Scale Suite', () => {
  const ecoDb = createFullEcosystemServerDb();
  const app = createApp(ecoDb.deps);
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  const ADMIN_HDR = {
    'Content-Type': 'application/json',
    'x-test-user': 'u-admin|admin@minadental.ir|Manager',
  };
  const DOC_HDR = {
    'Content-Type': 'application/json',
    'x-test-user': 'u-doc|doc@minadental.ir|Doctor',
  };
  const SEC_HDR = {
    'Content-Type': 'application/json',
    'x-test-user': 'u-sec|sec@minadental.ir|Secretary',
  };
  const ASST_HDR = {
    'Content-Type': 'application/json',
    'x-test-user': 'u-asst|asst@minadental.ir|Assistant',
  };

  beforeEach(() => {
    localStorage.clear();
    cleanup();
  });

  afterAll(() => {
    server.close();
  });

  it('MD-TC-0032-01: Full End-to-End Clinical + Financial Ecosystem — Patient -> Appointment -> Treatment -> Doctor Share Independence -> Lab -> Implant -> Installments + Cheques (Idempotent) -> Live Reminders -> Z-Report', async () => {
    let store!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.doctors.length).toBeGreaterThan(0));

    const doctor = store.doctors[0];
    let patientId = '';
    let apptId = '';
    let trtId = '';
    let expectedShare = 0;
    let planId = '';
    let clearingChequeId = '';
    let guaranteeChequeId = '';
    let labId = '';
    let implantId = '';

    // 1. Register patient + book appointment + progress appointment lifecycle
    await act(async () => {
      const pt = await store.addPatient({
        firstName: 'شهاب',
        lastName: 'ایمپلنت‌کار',
        mobile: '09125550199',
        nationalId: '0012345679',
        allergies: 'لیدوکائین',
        anticoagulant: true,
      });
      patientId = pt.id;

      const apptSlot = new Date();
      apptSlot.setHours(18, 0, 0, 0);
      const appt = await store.addAppointment({
        patientId,
        doctorId: doctor.id,
        unitId: 'BLUE',
        date: apptSlot.toISOString(),
        durationMinutes: 60,
        status: 'BOOKED',
        type: 'جراحی ایمپلنت UR6',
      });
      apptId = appt.id;
      store.updateAppointmentStatus(apptId, 'ARRIVED');
      store.updateAppointmentStatus(apptId, 'IN_UNIT');
    });

    // 2. Record Treatment (18M fee, 3M labCost, 1M discount -> 17M net patient charge) + Lab Order + Implant Case
    await act(async () => {
      const trt = await store.addTreatmentRecord(
        {
          patientId,
          doctorId: doctor.id,
          toothNumber: 'UR6',
          title: 'جراحی ایمپلنت و روکش زیرکونیا',
          category: 'IMPLANT',
          date: new Date().toISOString(),
          fee: 18_000_000,
          labCost: 3_000_000,
          discount: 1_000_000,
          idempotencyKey: 'eco-trt-001',
        },
        true
      );
      trtId = trt.id;
      expectedShare = trt.calculatedDoctorShare;

      // Exact idempotency replay returns identical record & does NOT double-charge debt!
      const trtReplay = await store.addTreatmentRecord(
        {
          patientId,
          doctorId: doctor.id,
          toothNumber: 'UR6',
          title: 'جراحی ایمپلنت و روکش زیرکونیا',
          category: 'IMPLANT',
          date: new Date().toISOString(),
          fee: 18_000_000,
          labCost: 3_000_000,
          discount: 1_000_000,
          idempotencyKey: 'eco-trt-001',
        },
        true
      );
      expect(trtReplay.id).toBe(trtId);

      const lab = await store.addLabOrder({
        patientId,
        doctorId: doctor.id,
        toothNumber: 'UR6',
        labName: 'لابراتوار دیجیتال پارس',
        type: 'FIXED',
        sentDate: new Date().toISOString(),
        expectedDate: new Date(Date.now() - 86_400_000).toISOString(), // 1 day delayed -> URGENT reminder!
        cost: 3_000_000,
        status: 'SENT',
      });
      labId = lab.id;

      const imp = await store.addImplantCase({
        patientId,
        doctorId: doctor.id,
        toothNumber: 'UR6',
        brand: 'Straumann',
        model: 'BLT 4.1x10',
        stage: 'SURGERY',
        surgeryDate: new Date().toISOString(),
        nextStageDate: new Date(Date.now() + 2 * 86_400_000).toISOString(), // within 7-day lead -> reminder!
      });
      implantId = imp.id;

      store.updateAppointmentStatus(apptId, 'TREATED');
    });

    // 3. Verify Doctor Share Independence & Tooth Auto-Update BEFORE any patient payment!
    await waitFor(() => {
      const pt = store.patients.find((p) => p.id === patientId)!;
      expect(pt.toothStates?.some((ts) => ts.toothNumber === 'UR6' && ts.status === 'IMPLANT')).toBe(true);
    });

    const summaryUnpaid = getPatientFinancialSummary(
      patientId,
      store.treatmentRecords,
      store.financeTransactions,
      store.cheques,
      store.installmentPlans
    );
    expect(summaryUnpaid.totalBilled).toBe(17_000_000); // 18M - 1M discount
    expect(summaryUnpaid.totalPaid).toBe(0);
    expect(summaryUnpaid.remainingDebt).toBe(17_000_000);
    expect(expectedShare).toBeGreaterThan(0);

    // 4. Create Installment Plan (12M total: 3M downpayment + 3x3M installments + Guarantee Cheque) + 5M Clearing Cheque
    await act(async () => {
      const plan = await store.addInstallmentPlan({
        patientId,
        title: 'اقساط ایمپلنت UR6',
        totalAmount: 12_000_000,
        downPayment: 3_000_000,
        downPaymentMethod: 'CARD',
        installmentCount: 3,
        intervalDays: 30,
        startDate: new Date().toISOString(),
        reminderDaysBefore: 3,
        guaranteeCheque: {
          sayadiNumber: '1111222233334444',
          bankName: 'بانک ملت',
          issuerName: 'شهاب ایمپلنت‌کار',
          amount: 9_000_000,
          dueDate: new Date(Date.now() + 90 * 86_400_000).toISOString(),
        },
        idempotencyKey: 'eco-plan-001',
      });
      planId = plan.id;
      guaranteeChequeId = plan.guaranteeChequeId!;

      const chq = await store.addCheque({
        patientId,
        chequeKind: 'CLEARING',
        sayadiNumber: '5555666677778888',
        bankName: 'بانک سامان',
        issuerName: 'شهاب ایمپلنت‌کار',
        amount: 5_000_000,
        issueDate: new Date().toISOString(),
        dueDate: new Date().toISOString(),
        status: 'PENDING',
        reminderDaysBefore: 3,
        reminderEnabled: true,
      });
      clearingChequeId = chq.id;
    });

    await waitFor(() => {
      expect(store.installmentPlans.some((p) => p.id === planId)).toBe(true);
      expect(store.cheques.some((c) => c.id === clearingChequeId)).toBe(true);
    });

    // 5. Pay ALL 3 installments (firing double-click race on installment #1!) + Clear Cheque TWICE (idempotent!)
    const activePlan = store.installmentPlans.find((p) => p.id === planId)!;
    await act(async () => {
      await Promise.all([
        store.payInstallmentItem(planId, activePlan.items[0].id, 'CARD'),
        store.payInstallmentItem(planId, activePlan.items[0].id, 'CARD'),
      ]);
      await store.payInstallmentItem(planId, activePlan.items[1].id, 'TRANSFER');
      await store.payInstallmentItem(planId, activePlan.items[2].id, 'CASH');
      await Promise.all([
        store.updateChequeStatus(clearingChequeId, 'CLEARED'),
        store.updateChequeStatus(clearingChequeId, 'CLEARED'),
      ]);
    });

    await waitFor(() => {
      const donePlan = store.installmentPlans.find((p) => p.id === planId)!;
      expect(donePlan.status).toBe('COMPLETED');
      const clearedChq = store.cheques.find((c) => c.id === clearingChequeId)!;
      expect(clearedChq.status).toBe('CLEARED');
    });

    // 6. Verify Exact Zero Debt, Doctor Share STILL Identical, Guarantee Cheque Return Reminder, Lab & Implant Reminders!
    const summaryPaid = getPatientFinancialSummary(
      patientId,
      store.treatmentRecords,
      store.financeTransactions,
      store.cheques,
      store.installmentPlans
    );
    expect(summaryPaid.totalBilled).toBe(17_000_000);
    expect(summaryPaid.totalPaid).toBe(17_000_000); // 3M down + 3M+3M+3M inst + 5M clearing cheque = 17M exact!
    expect(summaryPaid.remainingDebt).toBe(0);
    // Doctor share NEVER changed from 0% paid to 100% paid!
    expect(store.treatmentRecords.find((t) => t.id === trtId)?.calculatedDoctorShare).toBe(expectedShare);

    const reminders = buildLiveReminders({
      cheques: store.cheques,
      installmentPlans: store.installmentPlans,
      appointments: store.appointments,
      customReminders: store.customReminders,
      patients: store.patients,
      settings: store.reminderSettings,
      labOrders: store.labOrders,
      implantCases: store.implantCases,
      inventoryItems: store.inventoryItems,
      treatmentRecords: store.treatmentRecords,
    });
    expect(reminders.some((r) => r.kind === 'GUARANTEE_CHEQUE' && r.refId === guaranteeChequeId && r.severity === 'SUCCESS')).toBe(true);
    expect(reminders.some((r) => r.kind === 'LAB' && r.refId === labId && r.severity === 'URGENT')).toBe(true);
    expect(reminders.some((r) => r.kind === 'IMPLANT' && r.refId === implantId)).toBe(true);

    // 7. Doctor Payout + Z-Report Cash Register + Lab Ledger Exact Arithmetic
    await act(async () => {
      await store.addDoctorPayout({
        doctorId: doctor.id,
        amount: 2_000_000,
        date: new Date().toISOString(),
        method: 'TRANSFER',
        notes: 'تسویه آزمایشی',
      });
    });

    await waitFor(() => expect(store.doctorPayouts.some((p) => p.notes === 'تسویه آزمایشی')).toBe(true));

    const zReport = computeDailyCashRegister(new Date(), store.financeTransactions, store.doctorPayouts);
    expect(zReport.grossInflow).toBeGreaterThanOrEqual(17_000_000);
    expect(zReport.netCashFlow).toBe(zReport.grossInflow - zReport.doctorPayoutsOut);

    const labLedger = computeLabFinancialLedger(store.labOrders);
    expect(labLedger.totalLabCost).toBe(labLedger.activeLabCost + labLedger.deliveredLabCost);
    expect(labLedger.totalLabCost).toBeGreaterThanOrEqual(3_000_000);

    unmount();
  });

  it('MD-TC-0032-02: All 6 Doctor Share Models, Progressive Tiered Same-Tick Burst, Negative/NaN/Over-Fee Clamping & RBAC/Orphan-Patient Guards', async () => {
    const baseDoc: DoctorProfile = {
      id: 'doc-model-test',
      name: 'دکتر مدل',
      specialty: 'متخصص',
      shareModel: 'NET_AFTER_LAB_HALF',
      sharePercent: 50,
      deductLabCost: true,
    };

    // 1. NET_AFTER_LAB_HALF: (10M - 2M) * 50% = 4M
    expect(calculateDoctorShare(10_000_000, 2_000_000, baseDoc)).toBe(4_000_000);
    // Lab cost exceeding fee clamps net to 0 (never negative!)
    expect(calculateDoctorShare(1_000_000, 3_000_000, baseDoc)).toBe(0);

    // 2. PERCENTAGE (with vs without lab deduction)
    expect(calculateDoctorShare(10_000_000, 2_000_000, { ...baseDoc, shareModel: 'PERCENTAGE', sharePercent: 40, deductLabCost: false })).toBe(4_000_000);
    expect(calculateDoctorShare(10_000_000, 2_000_000, { ...baseDoc, shareModel: 'PERCENTAGE', sharePercent: 40, deductLabCost: true })).toBe(3_200_000);

    // 3. FIXED_PER_PROCEDURE
    expect(calculateDoctorShare(10_000_000, 2_000_000, { ...baseDoc, shareModel: 'FIXED_PER_PROCEDURE', defaultFixedFee: 2_500_000 })).toBe(2_500_000);
    expect(calculateDoctorShare(10_000_000, 2_000_000, { ...baseDoc, shareModel: 'FIXED_PER_PROCEDURE' }, undefined, 3_300_000)).toBe(3_300_000);

    // 4. CATEGORY_PERCENTAGE
    const catDoc: DoctorProfile = {
      ...baseDoc,
      shareModel: 'CATEGORY_PERCENTAGE',
      deductLabCost: true,
      categoryRates: { GENERAL: 40, RESTORATION: 50, ENDO: 55, IMPLANT: 45, PROSTHESIS: 35, SURGERY: 60 },
    };
    expect(calculateDoctorShare(10_000_000, 0, catDoc, undefined, undefined, { category: 'SURGERY' })).toBe(6_000_000);
    expect(calculateDoctorShare(10_000_000, 2_000_000, catDoc, undefined, undefined, { category: 'PROSTHESIS' })).toBe(2_800_000);

    // 5. HYBRID_FIXED_PLUS_PERCENT (floor 1M + 40% of excess 7M = 3.8M)
    const hybDoc: DoctorProfile = {
      ...baseDoc,
      shareModel: 'HYBRID_FIXED_PLUS_PERCENT',
      hybridBaseFee: 1_000_000,
      sharePercent: 40,
      deductLabCost: true,
    };
    expect(calculateDoctorShare(10_000_000, 2_000_000, hybDoc)).toBe(3_800_000);

    // 6. TIERED_PROGRESSIVE crossing 50M threshold (monthlyProductionBefore = 45M, new net = 15M -> 5M@45% + 10M@50% = 7.25M)
    const tierDoc: DoctorProfile = {
      ...baseDoc,
      shareModel: 'TIERED_PROGRESSIVE',
      deductLabCost: true,
      tieredRates: [
        { upTo: 50_000_000, percent: 45 },
        { upTo: 120_000_000, percent: 50 },
        { upTo: null, percent: 55 },
      ],
    };
    expect(calculateDoctorShare(15_000_000, 0, tierDoc, undefined, undefined, { monthlyProductionBefore: 45_000_000 })).toBe(7_250_000);

    // 7. Store-Level Guards: Orphan Patient, Invalid Doctor, Clamped NaN/Negative/Over-Fee Discount, RBAC Blocks
    let store!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.doctors.length).toBeGreaterThan(0));

    // Orphan patient rejected!
    await expect(
      store.addTreatmentRecord({
        patientId: 'non-existent-patient-xyz',
        doctorId: store.doctors[0].id,
        title: 'درمان یتیم',
        category: 'GENERAL',
        date: new Date().toISOString(),
        fee: 1_000_000,
        labCost: 0,
      })
    ).rejects.toThrow('بیمار معتبر');

    // Invalid doctor rejected!
    await expect(
      store.addTreatmentRecord({
        patientId: store.patients[0].id,
        doctorId: 'non-existent-doc-xyz',
        title: 'درمان بدون پزشک',
        category: 'GENERAL',
        date: new Date().toISOString(),
        fee: 1_000_000,
        labCost: 0,
      })
    ).rejects.toThrow('پزشک معالج');

    // Negative/NaN/Over-Fee Discount clamped cleanly (never negative debt or NaN!)
    let clampedRec!: TreatmentRecord;
    await act(async () => {
      clampedRec = await store.addTreatmentRecord({
        patientId: store.patients[0].id,
        doctorId: store.doctors[0].id,
        title: 'تست ایمن‌سازی اعداد',
        category: 'RESTORATION',
        date: new Date().toISOString(),
        fee: 2_000_000,
        labCost: Number.NaN,
        discount: 99_999_999,
      });
    });
    expect(clampedRec.fee).toBe(2_000_000);
    expect(clampedRec.labCost).toBe(0);
    expect(clampedRec.discount).toBe(2_000_000); // clamped strictly to <= fee!

    // Zero/Negative Doctor Payout rejected!
    await expect(
      store.addDoctorPayout({
        doctorId: store.doctors[0].id,
        amount: 0,
        date: new Date().toISOString(),
        method: 'CASH',
      })
    ).rejects.toThrow('بزرگ‌تر از صفر');

    // Switch to SECRETARY -> cannot record treatments!
    await act(async () => {
      store.switchClinicRole('SECRETARY');
    });
    await waitFor(() => expect(store.currentUser?.role).toBe('SECRETARY'));
    await expect(
      store.addTreatmentRecord({
        patientId: store.patients[0].id,
        doctorId: store.doctors[0].id,
        title: 'تلاش منشی',
        category: 'GENERAL',
        date: new Date().toISOString(),
        fee: 500_000,
        labCost: 0,
      })
    ).rejects.toThrow('فقط برای پزشک یا مدیر');

    // Switch to ASSISTANT -> cannot record treatments OR doctor payouts!
    await act(async () => {
      store.switchClinicRole('ASSISTANT');
    });
    await waitFor(() => expect(store.currentUser?.role).toBe('ASSISTANT'));
    await expect(
      store.addDoctorPayout({
        doctorId: store.doctors[0].id,
        amount: 1_000_000,
        date: new Date().toISOString(),
        method: 'CASH',
      })
    ).rejects.toThrow('مجوز مالی');

    unmount();
  });

  it('MD-TC-0032-03: Palmer Permanent (32) + Pediatric Primary (20) Matrix & Treatments UI Wizard (404 ?patientId Recovery, Medical Safety Banner, Chairside 3-Click Flow & Full Submit)', async () => {
    // 1. All 32 Permanent & 20 Primary Palmer codes parse cleanly & map to unique valid FDI codes!
    const permQuads = ['UR', 'UL', 'LR', 'LL'] as const;
    const fdiSet = new Set<string>();
    for (const q of permQuads) {
      for (let n = 1; n <= 8; n++) {
        const code = `${q}${n}`;
        const parsed = parsePalmerTooth(code);
        expect(parsed?.canonical).toBe(code);
        const fdi = getFdiFromPalmer(q, n);
        expect(fdi).toMatch(/^[1-4][1-8]$/);
        fdiSet.add(fdi);
      }
      for (const letter of ['A', 'B', 'C', 'D', 'E']) {
        const code = `${q}${letter}`;
        const parsed = parsePalmerTooth(code);
        expect(parsed?.canonical).toBe(code);
        const fdi = getFdiFromPalmer(q, letter);
        expect(fdi).toMatch(/^[5-8][1-5]$/);
        fdiSet.add(fdi);
      }
    }
    expect(fdiSet.size).toBe(52); // 32 permanent + 20 primary = 52 unique FDI teeth!

    // 2. Invalid ?patientId=deleted-patient-404 recovers cleanly to PATIENT selection step (zero crash!)
    const { unmount: unmount404 } = render(
      <MemoryRouter initialEntries={['/treatments?patientId=deleted-patient-404']}>
        <AppProvider>
          <Treatments />
        </AppProvider>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByPlaceholderText('جستجو و انتخاب بیمار...')).toBeTruthy();
    });
    unmount404();

    // 3. Full Treatments UI Wizard Flow: Medical Alert Banner + Chairside 3-Click Fast Mode + Missing Doctor Validation + Final Submit
    let store!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <MemoryRouter initialEntries={['/treatments']}>
        <AppProvider>
          <StoreProbe role="MANAGER" onStore={(s) => (store = s)} />
          <Treatments />
        </AppProvider>
      </MemoryRouter>
    );
    await waitFor(() => expect(store.patients.length).toBeGreaterThan(0));

    let flaggedPtId = '';
    await act(async () => {
      const p = await store.addPatient({
        firstName: 'فرهاد',
        lastName: 'حساس‌دارو',
        mobile: '09127770011',
        allergies: 'پنی‌سیلین و آسپرین',
        diabetic: true,
      });
      flaggedPtId = p.id;
    });

    // Search & pick patient in Step 1
    const searchInput = screen.getByPlaceholderText('جستجو و انتخاب بیمار...');
    fireEvent.change(searchInput, { target: { value: 'حساس‌دارو' } });
    const ptBtn = await screen.findByText(/فرهاد حساس‌دارو/);
    fireEvent.click(ptBtn);

    // Step 2: Medical Alert Banner MUST be visible!
    const alertBanner = await screen.findByTestId('treatments-medical-alert');
    expect(alertBanner.textContent).toContain('پنی‌سیلین');
    expect(alertBanner.textContent).toContain('دیابت');

    // Toggle Chairside 3-Click Fast Mode & pick tooth UR6 -> jumps directly to PREVIEW!
    fireEvent.click(screen.getByTestId('treatments-chairside-mode-toggle'));
    expect(screen.getByTestId('treatments-fast-procedures')).toBeTruthy();
    fireEvent.click(screen.getByTestId('tooth-btn-UR-6'));

    await waitFor(() => {
      expect(screen.getByText('پیش‌نمایش و جزئیات نهایی')).toBeTruthy();
    });

    // Attempting final confirm WITHOUT selecting a doctor stops & displays Persian error!
    const confirmTrigger = screen.getByRole('button', { name: /تأیید نهایی و ثبت درمان/i });
    fireEvent.click(confirmTrigger);
    await waitFor(() => {
      expect(screen.getByText(/لطفاً پزشک معالج را انتخاب کنید/)).toBeTruthy();
    });

    // Select doctor & submit treatment -> CONFIRMATION step with TRT tracking code!
    const docSelect = screen.getByRole('combobox');
    fireEvent.change(docSelect, { target: { value: store.doctors[0].id } });
    fireEvent.click(confirmTrigger);

    // Confirm inside modal
    const modalApprove = await screen.findByRole('button', { name: /تایید قطعی/i });
    fireEvent.click(modalApprove);

    const trackingBadge = await screen.findByTestId('treatment-tracking-code');
    expect(trackingBadge.textContent).toMatch(/^TRT-/);

    await waitFor(() => {
      expect(store.treatmentRecords.some((t) => t.patientId === flaggedPtId && t.toothNumber === 'UR6')).toBe(true);
    });

    unmount();
  });

  it('MD-TC-0032-04: Live Server Full-Ecosystem RBAC Matrix, Payload Validation (Sayadi/Discount/Path-Traversal) & 60-Request Multi-Module Concurrent Stampede', async () => {
    const nowIso = new Date().toISOString();

    // 1. ASSISTANT RBAC Matrix -> 403 Forbidden on ALL clinical & financial endpoints!
    const asstTargets = [
      { path: '/api/clinic/treatments/t-asst', body: { patientId: 'p1', doctorId: 'd1', title: 'ترمیم', date: nowIso, fee: 1000, labCost: 0, calculatedDoctorShare: 500 } },
      { path: '/api/clinic/payouts/po-asst', body: { doctorId: 'd1', amount: 1000, date: nowIso, method: 'CASH' } },
      { path: '/api/clinic/installments/ins-asst', body: { patientId: 'p1', title: 'قسط', totalAmount: 1000, downPayment: 0, remainingPrincipal: 1000, items: [], status: 'ACTIVE' } },
      { path: '/api/clinic/cheques/chq-asst', body: { patientId: 'p1', chequeKind: 'CLEARING', sayadiNumber: '1234567890123456', bankName: 'ملت', issuerName: 'تست', amount: 1000, dueDate: nowIso, status: 'PENDING' } },
      { path: '/api/clinic/transactions/tx-asst', body: { patientId: 'p1', amount: 1000, type: 'PAYMENT', method: 'CASH', status: 'COMPLETED', date: nowIso } },
      { path: '/api/clinic/labs/lab-asst', body: { patientId: 'p1', labName: 'پارس', type: 'FIXED', sentDate: nowIso, expectedDate: nowIso } },
      { path: '/api/clinic/implants/imp-asst', body: { patientId: 'p1', toothNumber: 'UR6', brand: 'Osstem', stage: 'SURGERY' } },
    ];
    for (const t of asstTargets) {
      const res = await fetch(`${baseUrl}${t.path}`, { method: 'PUT', headers: ASST_HDR, body: JSON.stringify(t.body) });
      expect(res.status, `ASSISTANT must get 403 on ${t.path}`).toBe(403);
    }

    // 2. SECRETARY gets 403 on Treatments & Implants, 200 on Lab/Cheque/Installment/Transaction/Payout!
    const secTrt = await fetch(`${baseUrl}/api/clinic/treatments/t-sec`, {
      method: 'PUT',
      headers: SEC_HDR,
      body: JSON.stringify({ patientId: 'p1', doctorId: 'd1', title: 'تلاش منشی', date: nowIso, fee: 1000, labCost: 0, calculatedDoctorShare: 500 }),
    });
    expect(secTrt.status).toBe(403);

    const secImp = await fetch(`${baseUrl}/api/clinic/implants/imp-sec`, {
      method: 'PUT',
      headers: SEC_HDR,
      body: JSON.stringify({ patientId: 'p1', toothNumber: 'UR6', brand: 'Osstem', stage: 'SURGERY' }),
    });
    expect(secImp.status).toBe(403);

    const secChequeOk = await fetch(`${baseUrl}/api/clinic/cheques/chq-sec-ok`, {
      method: 'PUT',
      headers: SEC_HDR,
      body: JSON.stringify({
        patientId: 'p1',
        chequeKind: 'CLEARING',
        sayadiNumber: '۱۲۳۴-۵۶۷۸-۹۰۱۲-۳۴۵۶', // Persian formatted 16-digit Sayadi -> normalized!
        bankName: 'ملت',
        issuerName: 'بیمار تست',
        amount: 5_000_000,
        dueDate: nowIso,
        status: 'PENDING',
      }),
    });
    expect(secChequeOk.status).toBe(200);
    expect((await secChequeOk.json()).cheque.sayadiNumber).toBe('1234567890123456');

    // 3. Server-Side Input Validation Guards
    // Discount > fee -> 400!
    const badDiscount = await fetch(`${baseUrl}/api/clinic/treatments/t-bad-disc`, {
      method: 'PUT',
      headers: DOC_HDR,
      body: JSON.stringify({ patientId: 'p1', doctorId: 'd1', title: 'تخفیف غیرمجاز', date: nowIso, fee: 1_000_000, discount: 2_000_000, labCost: 0, calculatedDoctorShare: 500_000 }),
    });
    expect(badDiscount.status).toBe(400);

    // Invalid 12-digit Sayadi -> 400!
    const badSayadi = await fetch(`${baseUrl}/api/clinic/cheques/chq-bad-sayadi`, {
      method: 'PUT',
      headers: ADMIN_HDR,
      body: JSON.stringify({ patientId: 'p1', chequeKind: 'CLEARING', sayadiNumber: '123456789012', bankName: 'ملی', issuerName: 'تست', amount: 1000, dueDate: nowIso, status: 'PENDING' }),
    });
    expect(badSayadi.status).toBe(400);

    // Zero payout -> 400!
    const zeroPayout = await fetch(`${baseUrl}/api/clinic/payouts/po-zero`, {
      method: 'PUT',
      headers: ADMIN_HDR,
      body: JSON.stringify({ doctorId: 'd1', amount: 0, date: nowIso, method: 'CASH' }),
    });
    expect(zeroPayout.status).toBe(400);

    // Path traversal resource ID -> 400!
    const traversal = await fetch(`${baseUrl}/api/clinic/inventory/..%2Fevil`, {
      method: 'PUT',
      headers: ADMIN_HDR,
      body: JSON.stringify({ name: 'دستکش', category: 'مصرفی', stock: 10, minStock: 5 }),
    });
    expect(traversal.status).toBe(400);

    // 4. 60-Request Simultaneous Multi-Module HTTP Stampede (15 Treatments + 15 Transactions + 10 Labs + 10 Implants + 10 Inventory)
    const burst: Promise<Response>[] = [];
    for (let i = 0; i < 15; i++) {
      burst.push(
        fetch(`${baseUrl}/api/clinic/treatments/burst-trt-${i}`, {
          method: 'PUT',
          headers: i % 2 === 0 ? ADMIN_HDR : DOC_HDR,
          body: JSON.stringify({
            patientId: `p-${i}`,
            doctorId: 'd-1',
            toothNumber: 'UR6',
            title: `درمان هم‌زمان ${i}`,
            category: 'ENDO',
            date: nowIso,
            fee: 4_000_000,
            labCost: 500_000,
            discount: 0,
            calculatedDoctorShare: 1_750_000,
          }),
        })
      );
      burst.push(
        fetch(`${baseUrl}/api/clinic/transactions/burst-tx-${i}`, {
          method: 'PUT',
          headers: i % 2 === 0 ? ADMIN_HDR : SEC_HDR,
          body: JSON.stringify({
            patientId: `p-${i}`,
            amount: 2_000_000,
            type: 'PAYMENT',
            method: 'CARD',
            status: 'COMPLETED',
            date: nowIso,
          }),
        })
      );
    }
    for (let i = 0; i < 10; i++) {
      burst.push(
        fetch(`${baseUrl}/api/clinic/labs/burst-lab-${i}`, {
          method: 'PUT',
          headers: SEC_HDR,
          body: JSON.stringify({
            patientId: `p-${i}`,
            labName: 'لابراتوار پارس',
            type: 'FIXED',
            sentDate: nowIso,
            expectedDate: nowIso,
            cost: 1_500_000,
            status: 'SENT',
          }),
        })
      );
      burst.push(
        fetch(`${baseUrl}/api/clinic/implants/burst-imp-${i}`, {
          method: 'PUT',
          headers: DOC_HDR,
          body: JSON.stringify({
            patientId: `p-${i}`,
            toothNumber: 'LL6',
            brand: 'Straumann',
            stage: 'SURGERY',
          }),
        })
      );
      burst.push(
        fetch(`${baseUrl}/api/clinic/inventory/burst-inv-${i}`, {
          method: 'PUT',
          headers: ADMIN_HDR,
          body: JSON.stringify({
            name: `کامپوزیت ${i}`,
            category: 'مواد ترمیمی',
            stock: 20 + i,
            minStock: 5,
          }),
        })
      );
    }

    const burstRes = await Promise.all(burst);
    expect(burstRes.length).toBe(60);
    expect(burstRes.every((r) => r.status === 200)).toBe(true);
    expect(ecoDb.treatmentsMap.size).toBe(15);
    expect(ecoDb.transactionsMap.size).toBe(15);
    expect(ecoDb.labsMap.size).toBe(10);
    expect(ecoDb.implantsMap.size).toBe(10);
    expect(ecoDb.inventoryMap.size).toBe(10);

    // 5. Audit trail captured every action & RBAC denial!
    const auditRes = await fetch(`${baseUrl}/api/clinic/audit-log`, { headers: ADMIN_HDR });
    const { entries } = await auditRes.json();
    const actionSet = new Set(entries.map((e: any) => e.action));
    expect(actionSet.has('TREATMENT_UPSERT')).toBe(true);
    expect(actionSet.has('FINANCE_UPSERT')).toBe(true);
    expect(actionSet.has('LAB_UPSERT')).toBe(true);
    expect(actionSet.has('IMPLANT_UPSERT')).toBe(true);
    expect(actionSet.has('INVENTORY_UPSERT')).toBe(true);
    expect(actionSet.has('RBAC_DENIED')).toBe(true);
  });

  it('MD-TC-0032-05: Unbounded 53,500-Record Full-Clinic Scale Stress — 10,000 Patients + 15,000 Appointments + 20,000 Treatments + 3,000 Labs + 2,000 Implants + 2,000 Cheques + 1,000 Installments + 500 Inventory Items', () => {
    const now = new Date('2026-12-12T10:00:00.000Z');
    const dayMs = 86_400_000;
    const oldVisitIso = new Date(now.getTime() - 220 * dayMs).toISOString(); // > 180 days -> triggers Recall!
    const recentVisitIso = new Date(now.getTime() - 5 * dayMs).toISOString();
    const yesterdayIso = new Date(now.getTime() - dayMs).toISOString();
    const tomorrowIso = new Date(now.getTime() + dayMs).toISOString();
    const farFutureIso = new Date(now.getTime() + 90 * dayMs).toISOString();

    const patients: Patient[] = Array.from({ length: 10_000 }, (_, i) => ({
      id: `p-${i}`,
      fileNumber: `F-${10000 + i}`,
      firstName: `بیمار${i}`,
      lastName: 'کلینیک',
      mobile: `0912${String(1000000 + i).slice(0, 7)}`,
      createdAt: oldVisitIso,
    }));

    const appointments: Appointment[] = Array.from({ length: 15_000 }, (_, i) => ({
      id: `a-${i}`,
      patientId: `p-${i % 10_000}`,
      doctorId: `d-${(i % 8) + 1}`,
      unitId: i % 3 === 0 ? 'BLUE' : i % 3 === 1 ? 'YELLOW' : 'PURPLE',
      date: i < 20 ? now.toISOString() : i < 5000 ? recentVisitIso : oldVisitIso,
      durationMinutes: 30,
      status: i < 20 ? 'CONFIRMED' : 'COMPLETED',
      type: 'درمان',
      createdAt: oldVisitIso,
    }));

    const treatmentRecords: TreatmentRecord[] = Array.from({ length: 20_000 }, (_, i) => ({
      id: `tr-${i}`,
      patientId: `p-${i % 10_000}`,
      doctorId: `d-${(i % 8) + 1}`,
      toothNumber: 'UR6',
      title: 'ترمیم و عصب‌کشی',
      category: i % 2 === 0 ? 'RESTORATION' : 'ENDO',
      date: i % 100 === 0 ? oldVisitIso : recentVisitIso,
      fee: 3_000_000,
      labCost: i % 4 === 0 ? 500_000 : 0,
      discount: i % 10 === 0 ? 200_000 : 0,
      calculatedDoctorShare: 1_250_000,
      createdAt: recentVisitIso,
    }));

    const labOrders: LabOrder[] = Array.from({ length: 3_000 }, (_, i) => ({
      id: `lab-${i}`,
      patientId: `p-${i}`,
      doctorId: 'd-1',
      toothNumber: 'UL6',
      labName: `لابراتوار ${(i % 5) + 1}`,
      type: i % 2 === 0 ? 'FIXED' : 'REMOVABLE',
      sentDate: recentVisitIso,
      expectedDate: i < 15 ? yesterdayIso : farFutureIso,
      cost: 1_500_000,
      status: i < 15 ? 'SENT' : i % 2 === 0 ? 'DELIVERED' : 'RECEIVED',
    }));

    const implantCases: ImplantLifecycle[] = Array.from({ length: 2_000 }, (_, i) => ({
      id: `imp-${i}`,
      patientId: `p-${i}`,
      doctorId: 'd-1',
      toothNumber: 'LR6',
      brand: 'Straumann',
      stage: i < 10 ? 'HEALING' : 'COMPLETED',
      surgeryDate: recentVisitIso,
      nextStageDate: i < 10 ? tomorrowIso : undefined,
    }));

    const cheques: ChequeRecord[] = Array.from({ length: 2_000 }, (_, i) => ({
      id: `chq-${i}`,
      patientId: `p-${i}`,
      chequeKind: i % 5 === 0 ? 'GUARANTEE' : 'CLEARING',
      sayadiNumber: `${String(1000000000000000 + i).slice(0, 16)}`,
      bankName: 'بانک ملت',
      issuerName: `صادرکننده ${i}`,
      amount: 2_000_000,
      issueDate: recentVisitIso,
      dueDate: i < 10 ? yesterdayIso : farFutureIso,
      status: i % 5 === 0 ? 'HELD' : i < 10 ? 'PENDING' : 'CLEARED',
      reminderDaysBefore: 3,
      reminderEnabled: true,
      createdAt: recentVisitIso,
    }));

    const installmentPlans: InstallmentPlan[] = Array.from({ length: 1_000 }, (_, i) => ({
      id: `ins-${i}`,
      patientId: `p-${i}`,
      title: `طرح اقساط ${i}`,
      totalAmount: 6_000_000,
      downPayment: 2_000_000,
      remainingPrincipal: 4_000_000,
      installmentCount: 2,
      intervalDays: 30,
      startDate: recentVisitIso,
      reminderDaysBefore: 3,
      status: i < 10 ? 'ACTIVE' : 'COMPLETED',
      items: [
        {
          id: `ins-item-${i}-1`,
          index: 1,
          amount: 2_000_000,
          dueDate: i < 10 ? yesterdayIso : farFutureIso,
          reminderDaysBefore: 3,
          status: i < 10 ? 'PENDING' : 'PAID',
        },
        {
          id: `ins-item-${i}-2`,
          index: 2,
          amount: 2_000_000,
          dueDate: farFutureIso,
          reminderDaysBefore: 3,
          status: i < 10 ? 'PENDING' : 'PAID',
        },
      ],
      createdAt: recentVisitIso,
    }));

    const inventoryItems: InventoryItem[] = Array.from({ length: 500 }, (_, i) => ({
      id: `inv-${i}`,
      name: `کالای مصرفی ${i}`,
      category: 'مواد دندانپزشکی',
      stock: i < 5 ? 0 : i < 15 ? 3 : 50,
      minStock: 10,
      unit: 'بسته',
      unitPrice: 400_000,
      expiryDate: i >= 15 && i < 20 ? tomorrowIso : farFutureIso,
      lastUpdated: now.toISOString(),
    }));

    const settings: ReminderSettings = {
      chequeDaysBefore: 3,
      installmentDaysBefore: 3,
      appointmentHoursBefore: 2,
      guaranteeReviewDaysBefore: 7,
      labDaysBefore: 2,
      implantDaysBefore: 7,
      inventoryLowStockEnabled: true,
      inventoryExpiryDaysBefore: 30,
      personalFinanceDaysBefore: 5,
      recallDays: 180,
      browserNotificationsEnabled: true,
    };

    // Total dataset: 10k + 15k + 20k + 3k + 2k + 2k + 1k + 500 = 53,500 records!
    const tRemStart = performance.now();
    const reminders = buildLiveReminders({
      cheques,
      installmentPlans,
      appointments,
      customReminders: [],
      patients,
      settings,
      labOrders,
      implantCases,
      inventoryItems,
      treatmentRecords,
      now,
    });
    const remMs = performance.now() - tRemStart;

    // Must complete in well under 2 seconds (was 15,000+ ms before O(P+A+T) optimization!)
    expect(remMs).toBeLessThan(2000);
    const kinds = new Set(reminders.map((r) => r.kind));
    expect(kinds.has('CLEARING_CHEQUE')).toBe(true);
    expect(kinds.has('INSTALLMENT')).toBe(true);
    expect(kinds.has('APPOINTMENT')).toBe(true);
    expect(kinds.has('LAB')).toBe(true);
    expect(kinds.has('IMPLANT')).toBe(true);
    expect(kinds.has('INVENTORY')).toBe(true);
    expect(kinds.has('RECALL')).toBe(true);

    // Lab Ledger across 3,000 orders -> exact 4.5B Toman total invariance
    const labLedger = computeLabFinancialLedger(labOrders);
    expect(labLedger.totalLabCost).toBe(3_000 * 1_500_000);
    expect(labLedger.totalLabCost).toBe(labLedger.activeLabCost + labLedger.deliveredLabCost);
    expect(labLedger.byLab.length).toBe(5);

    // Daily Cash Register across 20,000 transactions + 500 doctor payouts -> exact arithmetic invariance
    const transactions: FinanceTransaction[] = Array.from({ length: 20_000 }, (_, i) => ({
      id: `tx-${i}`,
      patientId: `p-${i % 10_000}`,
      amount: 1_000_000,
      type: 'PAYMENT',
      method: (['CARD', 'CASH', 'TRANSFER', 'CHEQUE', 'INSURANCE'] as const)[i % 5],
      date: i < 500 ? now.toISOString() : yesterdayIso,
      status: 'COMPLETED',
    }));
    const payouts: DoctorPayout[] = Array.from({ length: 500 }, (_, i) => ({
      id: `po-${i}`,
      doctorId: `d-${(i % 8) + 1}`,
      amount: 500_000,
      date: i < 100 ? now.toISOString() : yesterdayIso,
      method: 'TRANSFER',
      createdAt: now.toISOString(),
    }));
    const zRep = computeDailyCashRegister(now, transactions, payouts);
    expect(zRep.grossInflow).toBe(500 * 1_000_000);
    expect(zRep.doctorPayoutsOut).toBe(100 * 500_000);
    expect(zRep.netCashFlow).toBe(450_000_000);
    expect(zRep.posCardTotal + zRep.cashTotal + zRep.transferTotal + zRep.chequeClearedTotal + zRep.insuranceTotal).toBe(
      zRep.grossInflow
    );

    // Validate Sayadi helper with Persian, Arabic, dashes & invalid lengths
    expect(validateSayadiNumber('۱۲۳۴-۵۶۷۸-۹۰۱۲-۳۴۵۶').valid).toBe(true);
    expect(validateSayadiNumber('1234').valid).toBe(false);
  });
});

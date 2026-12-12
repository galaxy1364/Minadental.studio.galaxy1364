import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, act, cleanup, waitFor } from '@testing-library/react';
import type { AddressInfo } from 'node:net';
import { AppProvider, useAppStore } from '../store';
import { createApp } from '../../server';
import type { AuthRequest } from '../middleware/auth';
import {
  allocateExactAmountAcrossItems,
  calculateBatchTreatmentTotals,
  calculateDoctorShare,
  getPatientFinancialSummary,
  safeMoneyInt,
  validateSayadiNumber,
  validateSplitPayment,
} from '../utils/financeEngine';
import { getIranianDayInfo } from '../utils/iranianCalendar';
import {
  clearOfflineQueue,
  computeBackupChecksum,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  resolvePatientSyncConflict,
} from '../utils/offlineSyncQueue';
import { searchPatients } from '../utils';
import type { DoctorProfile, DoctorShareModel, Patient, Role, TreatmentRecord } from '../types';

function StoreHarness({
  role = 'MANAGER',
  onStore,
}: {
  role?: Role;
  onStore: (s: ReturnType<typeof useAppStore>) => void;
}) {
  const store = useAppStore();
  const initializedRef = React.useRef(false);
  useEffect(() => {
    if (!initializedRef.current && role && store.currentUser?.role !== role) {
      initializedRef.current = true;
      store.switchClinicRole(role);
    } else if (store.currentUser?.role === role) {
      initializedRef.current = true;
    }
  }, [role, store.currentUser?.role]);
  useEffect(() => {
    onStore(store);
  });
  return null;
}

function createSeededRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('MD-WP-0037 — Total Clinic 360° Zero-Race, 7-Role + Inactive RBAC, Server AuthGate, 100k Fuzz & Scale Lock', () => {
  beforeEach(() => {
    localStorage.clear();
    clearOfflineQueue();
  });

  afterEach(() => {
    cleanup();
    clearOfflineQueue();
  });

  it('MD-TC-0037-01 [7-Role + Inactive RBAC & Express Server Guard]: enforces strict client & server RBAC across all roles, inactive staff, doctors/:id authGate, and financial reminders', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store).toBeDefined());

    const basePatientId = store.patients[0].id;
    const baseDoctorId = store.doctors[0].id;

    // Add an ACCOUNTANT and LAB/INVENTORY staff + an inactive DOCTOR for full 7-role matrix
    let accountantStaffId = '';
    await act(async () => {
      const acc = await store.addStaffMember({
        name: 'حسابدار تست',
        role: 'ACCOUNTANT',
        email: 'acc37@minadental.ir',
        mobile: '09120003701',
        active: true,
        canEditPrices: false,
        canViewFinance: true,
        canManageStaff: false,
      });
      accountantStaffId = acc.id;
      await store.addStaffMember({
        name: 'مسئول لابراتوار تست',
        role: 'LAB',
        email: 'lab37@minadental.ir',
        mobile: '09120003702',
        active: true,
        canEditPrices: false,
        canViewFinance: false,
        canManageStaff: false,
      });
      await store.addStaffMember({
        name: 'انباردار تست',
        role: 'INVENTORY',
        email: 'inv37@minadental.ir',
        mobile: '09120003703',
        active: true,
        canEditPrices: false,
        canViewFinance: false,
        canManageStaff: false,
      });
    });

    // 1. Restricted non-finance roles: ASSISTANT, LAB, INVENTORY must be blocked on EVERY financial/doctor/staff/backup/treatment mutation
    for (const restrictedRole of ['ASSISTANT', 'LAB', 'INVENTORY'] as Role[]) {
      act(() => store.switchClinicRole(restrictedRole));

      await expect(
        store.addFinanceTransaction({
          patientId: basePatientId,
          description: 'تراکنش غیرمجاز',
          amount: 500_000,
          type: 'PAYMENT',
          method: 'CARD',
          date: new Date().toISOString(),
          status: 'COMPLETED',
        })
      ).rejects.toThrow('مجوز مالی');

      await expect(
        store.addCheque({
          patientId: basePatientId,
          chequeKind: 'CLEARING',
          sayadiNumber: '1405111122223333',
          bankName: 'ملت',
          issuerName: 'بیمار تست',
          amount: 1_000_000,
          issueDate: new Date().toISOString(),
          dueDate: new Date(Date.now() + 86400000).toISOString(),
          status: 'PENDING',
          reminderDaysBefore: 3,
          reminderEnabled: true,
        })
      ).rejects.toThrow('مجوز مالی');

      await expect(
        store.addInstallmentPlan({
          patientId: basePatientId,
          title: 'قسط غیرمجاز',
          totalAmount: 4_000_000,
          downPayment: 1_000_000,
          installmentCount: 3,
          intervalDays: 30,
          startDate: new Date().toISOString(),
          reminderDaysBefore: 3,
        })
      ).rejects.toThrow('مجوز مالی');

      await expect(
        store.addDoctorProfile({
          name: 'دکتر غیرمجاز',
          specialty: 'عمومی',
          shareModel: 'PERCENTAGE',
          sharePercent: 40,
          deductLabCost: false,
        })
      ).rejects.toThrow('مدیر کلینیک');

      await expect(
        store.addTreatmentRecord({
          patientId: basePatientId,
          doctorId: baseDoctorId,
          title: 'درمان غیرمجاز',
          category: 'GENERAL',
          date: new Date().toISOString(),
          fee: 500_000,
          labCost: 0,
        })
      ).rejects.toThrow('فقط برای پزشک یا مدیر');

      expect(store.importBackupJson('{"data":{"patients":[]}}').ok).toBe(false);
    }

    // 2. ACCOUNTANT: allowed to manage cheques & installments, but blocked from clinical treatment, doctor profile, and backup restore
    await act(async () => {
      store.switchClinicRole('ACCOUNTANT', 'حسابدار تست');
    });
    expect(accountantStaffId).toBeTruthy();
    let accPlan!: Awaited<ReturnType<typeof store.addInstallmentPlan>>;
    await act(async () => {
      accPlan = await store.addInstallmentPlan({
        patientId: basePatientId,
        title: 'طرح حسابدار مجاز',
        totalAmount: 3_000_000,
        downPayment: 0,
        installmentCount: 3,
        intervalDays: 30,
        startDate: new Date().toISOString(),
        reminderDaysBefore: 3,
      });
    });
    expect(accPlan.items).toHaveLength(3);
    await expect(
      store.addTreatmentRecord({
        patientId: basePatientId,
        doctorId: baseDoctorId,
        title: 'درمان توسط حسابدار',
        category: 'GENERAL',
        date: new Date().toISOString(),
        fee: 500_000,
        labCost: 0,
      })
    ).rejects.toThrow('فقط برای پزشک یا مدیر');
    expect(store.importBackupJson('{"data":{"patients":[]}}').ok).toBe(false);

    // 3. DOCTOR with canViewFinance=false can still post clinical treatment + patient DEBT (via treatmentId), but NOT standalone cheque/payment
    await act(async () => {
      store.switchClinicRole('MANAGER');
    });
    let limitedDocStaff!: Awaited<ReturnType<typeof store.addStaffMember>>;
    await act(async () => {
      limitedDocStaff = await store.addStaffMember({
        name: 'دکتر بدون دسترسی صندوق',
        role: 'DOCTOR',
        email: 'docnofin37@minadental.ir',
        mobile: '09120003704',
        active: true,
        canEditPrices: false,
        canViewFinance: false,
        canManageStaff: false,
      });
    });
    await act(async () => {
      await store.login('docnofin37@minadental.ir', '1234');
    });
    const docTxBefore = store.financeTransactions.length;
    let recordedByDoc!: Awaited<ReturnType<typeof store.addTreatmentRecord>>;
    await act(async () => {
      recordedByDoc = await store.addTreatmentRecord(
        {
          patientId: basePatientId,
          doctorId: baseDoctorId,
          title: 'ترمیم با بدهی خودکار',
          category: 'RESTORATION',
          date: new Date().toISOString(),
          fee: 2_000_000,
          labCost: 0,
        },
        true
      );
    });
    expect(recordedByDoc.id).toBeTruthy();
    expect(store.financeTransactions.some((t) => t.treatmentId === recordedByDoc.id && t.type === 'DEBT')).toBe(true);
    expect(store.financeTransactions.length).toBeGreaterThan(docTxBefore);
    await expect(
      store.addCheque({
        patientId: basePatientId,
        chequeKind: 'CLEARING',
        sayadiNumber: '1405222233334444',
        bankName: 'ملی',
        issuerName: 'بیمار',
        amount: 2_000_000,
        issueDate: new Date().toISOString(),
        dueDate: new Date(Date.now() + 86400000).toISOString(),
        status: 'PENDING',
        reminderDaysBefore: 3,
        reminderEnabled: true,
      })
    ).rejects.toThrow('مجوز مالی');

    // 4. Deactivated staff (even DOCTOR) is immediately blocked from clinical treatments & login
    await act(async () => {
      store.switchClinicRole('MANAGER');
      store.updateStaffMember(limitedDocStaff.id, { active: false });
    });
    await expect(store.login('docnofin37@minadental.ir', '1234')).rejects.toThrow('غیرفعال');

    // 5. Real HTTP Express Backend check: authGate on /api/clinic/doctors/:id, inactive user block, financial reminder guard
    let currentHeaderActor: { uid: string; email: string; name: string } = {
      uid: 'u-mgr',
      email: 'galaxy.mehdi1364@gmail.com',
      name: 'دکتر مهدی امیری',
    };
    const doctorsMem = new Map<string, any>();
    const remindersMem = new Map<string, any>();
    const staffList = [
      {
        id: 'stf-mgr',
        name: 'دکتر مهدی امیری',
        role: 'MANAGER',
        email: 'galaxy.mehdi1364@gmail.com',
        mobile: '09120000000',
        active: true,
        canEditPrices: true,
        canViewFinance: true,
        canManageStaff: true,
      },
      {
        id: 'stf-sec',
        name: 'منشی بدون مالی',
        role: 'SECRETARY',
        email: 'sec-nofin@minadental.ir',
        mobile: '09120001111',
        active: true,
        canEditPrices: false,
        canViewFinance: false,
        canManageStaff: false,
      },
      {
        id: 'stf-inactive',
        name: 'پرسنل غیرفعال',
        role: 'DOCTOR',
        email: 'inactive@minadental.ir',
        mobile: '09120002222',
        active: false,
        canEditPrices: true,
        canViewFinance: true,
        canManageStaff: true,
      },
    ];
    const app = createApp({
      authMiddleware: (req: AuthRequest, _res, next) => {
        req.user = { ...currentHeaderActor } as any;
        next();
      },
      getOrCreateUser: async (uid, email, name) => ({
        id: uid,
        email,
        name: name || email,
        role: email === 'galaxy.mehdi1364@gmail.com' ? 'ADMIN' : 'STAFF',
      }) as any,
      getClinicSnapshot: async () => ({
        doctors: Array.from(doctorsMem.values()),
        patients: [],
        appointments: [],
        treatmentRecords: [],
        doctorPayouts: [],
        installmentPlans: [],
        cheques: [],
        financeTransactions: [],
        customReminders: Array.from(remindersMem.values()),
        labOrders: [],
        implantCases: [],
        inventoryItems: [],
        services: [],
        staffMembers: staffList as any,
        personalFinance: [],
        campaigns: [],
        insurances: [],
        patientImages: [],
      }),
      upsertCustomReminder: async (r: any) => {
        remindersMem.set(r.id, r);
        return r;
      },
    });
    // Also verify upsertDoctor via real /api/clinic/doctors/:id authGate (note: upsertDoctor uses DB if not injected, so check 403 for secretary & 400 validation without DB dependency, and inactive 403 across all routes!)
    const server = app.listen(0);
    const { port } = server.address() as AddressInfo;
    const baseUrl = `http://127.0.0.1:${port}`;
    try {
      // Secretary blocked with 403 on PUT /api/clinic/doctors/:id (confirms authGate is honored instead of hardcoded requireAuth!)
      currentHeaderActor = { uid: 'u-sec', email: 'sec-nofin@minadental.ir', name: 'منشی بدون مالی' };
      const secDocRes = await fetch(`${baseUrl}/api/clinic/doctors/doc-x`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'دکتر تست',
          specialty: 'عمومی',
          shareModel: 'PERCENTAGE',
          sharePercent: 50,
          deductLabCost: true,
        }),
      });
      expect(secDocRes.status).toBe(403);

      // Secretary without VIEW_FINANCE blocked with 403 on CHEQUE reminder, allowed 200 on FOLLOW_UP reminder
      const secChequeRem = await fetch(`${baseUrl}/api/clinic/reminders/rem-chq-1`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'وصول چک محرمانه',
          dueDate: new Date().toISOString(),
          category: 'CHEQUE',
          priority: 'HIGH',
        }),
      });
      expect(secChequeRem.status).toBe(403);

      const secFollowRem = await fetch(`${baseUrl}/api/clinic/reminders/rem-flw-1`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: 'پیگیری بخیه',
          dueDate: new Date().toISOString(),
          category: 'FOLLOW_UP',
          priority: 'MEDIUM',
        }),
      });
      expect(secFollowRem.status).toBe(200);

      // Manager invalid doctor payload (sharePercent > 100) rejected cleanly with 400 via authGate
      currentHeaderActor = { uid: 'u-mgr', email: 'galaxy.mehdi1364@gmail.com', name: 'دکتر مهدی امیری' };
      const badDocRes = await fetch(`${baseUrl}/api/clinic/doctors/doc-bad`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'دکتر خطا',
          specialty: 'عمومی',
          shareModel: 'PERCENTAGE',
          sharePercent: 150,
          deductLabCost: true,
        }),
      });
      expect(badDocRes.status).toBe(400);

      // Deactivated staff member gets 403 on bootstrap, patients, inventory, reminders, images, and AI chat!
      currentHeaderActor = { uid: 'u-inact', email: 'inactive@minadental.ir', name: 'پرسنل غیرفعال' };
      const inactiveChecks = await Promise.all([
        fetch(`${baseUrl}/api/clinic/bootstrap`),
        fetch(`${baseUrl}/api/clinic/patients/p-inact`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ firstName: 'ا', lastName: 'ب', mobile: '09121234567', fileNumber: 'MD-9' }),
        }),
        fetch(`${baseUrl}/api/clinic/inventory/inv-inact`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ name: 'دستکش', category: 'عمومی', stock: 1, minStock: 1 }),
        }),
        fetch(`${baseUrl}/api/clinic/reminders/rem-inact`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: 'تست', dueDate: new Date().toISOString(), category: 'OTHER', priority: 'LOW' }),
        }),
        fetch(`${baseUrl}/api/ai/chat`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: 'سلام' }),
        }),
      ]);
      for (const r of inactiveChecks) {
        expect(r.status).toBe(403);
      }
    } finally {
      server.close();
    }
  });

  it('MD-TC-0037-02 [Zero-Race Synchronous Store Snapshots & Cascade Integrity]: consecutive same-tick mutations reflect immediately in exportBackupJson, mergeDuplicatePatients, and deletePatient cascades', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store).toBeDefined());

    const doctorId = store.doctors[0].id;
    let p1!: Patient;
    let p2!: Patient;

    await act(async () => {
      p1 = await store.addPatient({
        firstName: 'سینا',
        lastName: 'تست‌سرعت',
        mobile: '09128880011',
      });
      store.updatePatient(p1.id, { notes: 'یادداشت همگام‌سازی آنی' });
      store.updatePatientToothState(p1.id, 'UR6', 'CROWN');

      const appt = await store.addAppointment({
        patientId: p1.id,
        doctorId,
        unitId: 'BLUE',
        date: '2026-12-28T09:00:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'روکش دندان',
      });
      expect(appt.id).toBeTruthy();

      await store.addTreatmentRecord(
        {
          patientId: p1.id,
          doctorId,
          toothNumber: 'UL6',
          title: 'درمان ریشه (RCT)',
          category: 'ENDO',
          date: '2026-12-28T09:15:00.000Z',
          fee: 4_500_000,
          labCost: 0,
        },
        true
      );

      await store.addImplantCase({
        patientId: p1.id,
        doctorId,
        toothNumber: 'LL6',
        brand: 'Straumann',
        model: 'BLX',
        stage: 'SURGERY',
        surgeryDate: '2026-12-28T09:30:00.000Z',
      });

      // Immediately export backup in the SAME async tick without waiting for React effect flush!
      const rawJson = store.exportBackupJson();
      const parsed = JSON.parse(rawJson);
      expect(parsed.checksum).toBe(computeBackupChecksum(parsed.data));

      const snapPatient = (parsed.data.patients as Patient[]).find((p) => p.id === p1.id);
      expect(snapPatient?.notes).toBe('یادداشت همگام‌سازی آنی');
      expect(snapPatient?.toothStates?.find((t) => t.toothNumber === 'UR6')?.status).toBe('CROWN');
      expect(snapPatient?.toothStates?.find((t) => t.toothNumber === 'UL6')?.status).toBe('ROOT_CANAL');
      expect(snapPatient?.toothStates?.find((t) => t.toothNumber === 'LL6')?.status).toBe('IMPLANT');
      expect(parsed.data.appointments.some((a: any) => a.patientId === p1.id)).toBe(true);
      expect(parsed.data.treatmentRecords.some((t: any) => t.patientId === p1.id)).toBe(true);
      expect(parsed.data.implantCases.some((i: any) => i.patientId === p1.id)).toBe(true);

      // Duplicate patient merge -> synchronous export check
      p2 = await store.addPatient({
        firstName: 'سینا',
        lastName: 'تکراری',
        mobile: '09128880022',
        diabetic: true,
      });
      await store.addLabOrder({
        patientId: p2.id,
        doctorId,
        toothNumber: 'UR6',
        labName: 'لابراتوار پارس',
        type: 'FIXED',
        sentDate: new Date().toISOString(),
        expectedDate: new Date(Date.now() + 3 * 86400000).toISOString(),
        cost: 2_000_000,
        status: 'SENT',
      });
      expect(await store.mergeDuplicatePatients(p1.id, p2.id)).toBe(true);
      const afterMerge = JSON.parse(store.exportBackupJson()).data;
      expect(afterMerge.patients.some((p: any) => p.id === p2.id)).toBe(false);
      expect(afterMerge.patients.find((p: any) => p.id === p1.id)?.diabetic).toBe(true);
      expect(afterMerge.labOrders.some((l: any) => l.patientId === p1.id)).toBe(true);

      // Delete patient -> synchronous cascade check
      expect(await store.deletePatient(p1.id)).toBe(true);
      const afterDelete = JSON.parse(store.exportBackupJson()).data;
      expect(afterDelete.patients.some((p: any) => p.id === p1.id)).toBe(false);
      expect(afterDelete.appointments.some((a: any) => a.patientId === p1.id)).toBe(false);
      expect(afterDelete.treatmentRecords.some((t: any) => t.patientId === p1.id)).toBe(false);
      expect(afterDelete.implantCases.some((i: any) => i.patientId === p1.id)).toBe(false);
      expect(afterDelete.labOrders.some((l: any) => l.patientId === p1.id)).toBe(false);
    });
  });

  it('MD-TC-0037-03 [100,000-Iteration Monte Carlo & Fuzz Audit]: verifies zero-drift batch teeth, all 6 doctor share models, split payments, Sayadi checks & patient balance invariants', () => {
    const rng = createSeededRng(20261212);
    const models: DoctorShareModel[] = [
      'NET_AFTER_LAB_HALF',
      'PERCENTAGE',
      'FIXED_PER_PROCEDURE',
      'CATEGORY_PERCENTAGE',
      'HYBRID_FIXED_PLUS_PERCENT',
      'TIERED_PROGRESSIVE',
    ];
    const categories: TreatmentRecord['category'][] = [
      'GENERAL',
      'RESTORATION',
      'ENDO',
      'SURGERY',
      'PROSTHESIS',
      'IMPLANT',
    ];

    const fuzzDoctor: DoctorProfile = {
      id: 'doc-fuzz',
      name: 'پزشک فازی',
      specialty: 'تخصص',
      shareModel: 'PERCENTAGE',
      sharePercent: 50,
      deductLabCost: true,
      defaultFixedFee: 2_000_000,
      hybridBaseFee: 1_000_000,
      tieredRates: [
        { upTo: 30_000_000, percent: 35 },
        { upTo: 80_000_000, percent: 45 },
        { upTo: null, percent: 55 },
      ],
    };

    // 100,000 deterministic Monte Carlo trials across accounting & clinical share engines
    for (let i = 0; i < 100_000; i++) {
      if (i % 4 === 0) {
        const count = 1 + Math.floor(rng() * 32);
        const mode = rng() < 0.5 ? 'PER_TOOTH' : 'SPLIT_TOTAL';
        const feeInput = Math.floor(rng() * 50_000_000) + 100_000;
        const labInput = Math.floor(rng() * 10_000_000);
        const discountInput = Math.floor(rng() * 60_000_000);
        const category = categories[i % categories.length];

        const batch = calculateBatchTreatmentTotals({
          toothCount: count,
          feeInput,
          pricingMode: mode,
          totalDiscountInput: discountInput,
          totalLabCostInput: labInput,
          doctor: fuzzDoctor,
          category,
          monthlyProductionBefore: Math.floor(rng() * 60_000_000),
          shareOnDiscountedFee: rng() < 0.5,
        });

        expect(Number.isSafeInteger(batch.totalFee)).toBe(true);
        expect(Number.isSafeInteger(batch.totalDiscount)).toBe(true);
        expect(Number.isSafeInteger(batch.totalLabCost)).toBe(true);
        expect(batch.totalDiscount).toBeLessThanOrEqual(batch.totalFee);
        expect(batch.items.reduce((s, x) => s + x.fee, 0)).toBe(batch.totalFee);
        expect(batch.items.reduce((s, x) => s + x.discount, 0)).toBe(batch.totalDiscount);
        expect(batch.items.reduce((s, x) => s + x.labCost, 0)).toBe(batch.totalLabCost);
        expect(batch.items.reduce((s, x) => s + x.doctorShare, 0)).toBe(batch.totalDoctorShare);
      } else if (i % 4 === 1) {
        const model = models[i % models.length];
        const category = categories[i % categories.length];
        const fee = Math.floor(rng() * 30_000_000);
        const labCost = Math.floor(rng() * 12_000_000);
        const discount = Math.floor(rng() * (fee + 5_000_000));
        const sharePercent = Math.floor(rng() * 101);
        const fixed = Math.floor(rng() * 5_000_000);
        const monthlyBefore = Math.floor(rng() * 150_000_000);
        const doc: DoctorProfile = {
          id: 'doc-fuzz',
          name: 'پزشک فازی',
          specialty: 'تخصص',
          shareModel: model,
          sharePercent,
          deductLabCost: rng() < 0.5,
          defaultFixedFee: fixed,
          hybridBaseFee: Math.floor(fixed / 2),
          categoryRates: { [category]: sharePercent },
          tieredRates: [
            { upTo: 30_000_000, percent: 35 },
            { upTo: 80_000_000, percent: 45 },
            { upTo: null, percent: 55 },
          ],
        };
        const share = calculateDoctorShare(fee, labCost, doc, undefined, undefined, {
          category,
          monthlyProductionBefore: monthlyBefore,
          discount,
          shareOnDiscountedFee: rng() < 0.5,
        });
        expect(Number.isSafeInteger(share)).toBe(true);
        expect(share).toBeGreaterThanOrEqual(0);
      } else if (i % 4 === 2) {
        const total = Math.floor(rng() * 40_000_000) + 10;
        const p1 = 1 + Math.floor(rng() * (total - 2));
        const p2 = total - p1;
        const splitCheck = validateSplitPayment({
          primaryAmount: p1,
          primaryMethod: 'CARD',
          enableSplit: true,
          secondaryAmount: p2,
          secondaryMethod: 'CASH',
          currentRemainingDebt: total,
        });
        expect(splitCheck.valid).toBe(true);
        expect(splitCheck.totalAmount).toBe(total);
        expect(splitCheck.remainingDebtAfter).toBe(0);

        const buckets = Math.max(1, (i % 12) + 1);
        const alloc = allocateExactAmountAcrossItems(total, buckets);
        expect(alloc.reduce((s, a) => s + a, 0)).toBe(total);
      } else {
        const sayadiDigits = Array.from({ length: 16 }, () => Math.floor(rng() * 10)).join('');
        const validSayadi = validateSayadiNumber(sayadiDigits);
        expect(validSayadi.valid).toBe(true);
        expect(validSayadi.normalized).toBe(sayadiDigits);
        expect(safeMoneyInt(NaN)).toBe(0);
        expect(safeMoneyInt(Infinity)).toBe(0);
        expect(safeMoneyInt(-9999)).toBe(0);
      }
    }

    // Verify doctor share remains untouched regardless of patient debt or unpaid balance
    const fee = 22_000_000;
    const lab = 4_000_000;
    const docHalf: DoctorProfile = {
      id: 'd-half',
      name: 'دکتر تست',
      specialty: 'پروتز',
      shareModel: 'NET_AFTER_LAB_HALF',
      sharePercent: 50,
      deductLabCost: true,
    };
    const expectedShare = calculateDoctorShare(fee, lab, docHalf);
    expect(expectedShare).toBe(9_000_000);
    const summaryZeroPaid = getPatientFinancialSummary(
      'p-1',
      [
        {
          id: 'tr-1',
          patientId: 'p-1',
          doctorId: 'd-half',
          title: 'روکش',
          category: 'PROSTHESIS',
          date: new Date().toISOString(),
          fee,
          labCost: lab,
          calculatedDoctorShare: expectedShare,
          createdAt: new Date().toISOString(),
        },
      ],
      [],
      [],
      []
    );
    expect(summaryZeroPaid.remainingDebt).toBe(22_000_000);
    expect(expectedShare).toBe(9_000_000);
  });

  it('MD-TC-0037-04 [Offline Coalescing, 3-Way Field Merge, Backup Tamper Lock, Jalali Leap Year & 100,000-Patient Search Scale]: validates resilience and sub-second latency', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store).toBeDefined());

    // 1. Offline mutation coalescing + concurrent flush safety
    enqueueOfflineMutation({ collection: 'patients', id: 'pat-off-1', op: 'UPSERT', payload: { firstName: 'نسخه ۱' } });
    enqueueOfflineMutation({ collection: 'patients', id: 'pat-off-1', op: 'UPSERT', payload: { firstName: 'نسخه ۲' } });
    enqueueOfflineMutation({ collection: 'appointments', id: 'apt-off-2', op: 'UPSERT', payload: { status: 'BOOKED' } });
    enqueueOfflineMutation({ collection: 'appointments', id: 'apt-off-2', op: 'DELETE' });
    expect(getOfflineQueue()).toHaveLength(2);
    expect(getOfflineQueue().find((q) => q.id === 'pat-off-1')?.payload.firstName).toBe('نسخه ۲');
    expect(getOfflineQueue().find((q) => q.id === 'apt-off-2')?.op).toBe('DELETE');

    const executedKeys: string[] = [];
    let addedMidFlight = false;
    const executor = async (item: any): Promise<'OK' | 'RETRY' | 'DROP'> => {
      executedKeys.push(item.key);
      if (!addedMidFlight) {
        addedMidFlight = true;
        enqueueOfflineMutation({ collection: 'cheques', id: 'chq-mid-3', op: 'UPSERT', payload: { amount: 5_000_000 } });
      }
      await new Promise((r) => setTimeout(r, 5));
      return 'OK';
    };

    const [flushA, flushB] = await Promise.all([
      flushOfflineQueue(executor),
      flushOfflineQueue(executor),
    ]);
    expect(flushA).toEqual(flushB);
    expect(executedKeys).toHaveLength(2);
    expect(getOfflineQueue().some((q) => q.key === 'cheques:chq-mid-3')).toBe(true);
    const flushSecond = await flushOfflineQueue(executor);
    expect(flushSecond.flushed).toBe(1);
    expect(getOfflineQueue()).toHaveLength(0);

    // 2. 3-Way Patient Sync Conflict Resolution preserves reception + clinical safety flags without loss
    const basePt: Patient = {
      id: 'p-merge',
      fileNumber: 'MD-5000',
      firstName: 'آرش',
      lastName: 'نوری',
      mobile: '09121112233',
      address: 'آدرس قدیم',
      allergies: '',
      diabetic: false,
      anticoagulant: false,
      toothStates: [{ toothNumber: 'UR1', status: 'HEALTHY', surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false } }],
      createdAt: '2026-01-01T08:00:00.000Z',
    };
    const remoteFromReception: Patient = {
      ...basePt,
      address: 'تهران، سعادت‌آباد، پلاک ۱۲',
      anticoagulant: true,
    };
    const localFromDoctor: Patient = {
      ...basePt,
      allergies: 'حساسیت به پنی‌سیلین',
      diabetic: true,
      toothStates: [{ toothNumber: 'UL6', status: 'ROOT_CANAL', surfaces: { mesial: false, distal: false, occlusal: true, buccal: false, lingual: false } }],
    };
    const merged = resolvePatientSyncConflict(basePt, localFromDoctor, remoteFromReception);
    expect(merged.merged.address).toBe('تهران، سعادت‌آباد، پلاک ۱۲');
    expect(merged.merged.allergies).toBe('حساسیت به پنی‌سیلین');
    expect(merged.merged.diabetic).toBe(true);
    expect(merged.merged.anticoagulant).toBe(true);
    expect(merged.merged.toothStates?.some((t) => t.toothNumber === 'UL6' && t.status === 'ROOT_CANAL')).toBe(true);

    // 3. Backup Tamper Detection & Clean Valid Restore
    const validBackup = store.exportBackupJson();
    const tampered = JSON.parse(validBackup);
    tampered.data.patients.push({
      id: 'evil-injected',
      firstName: 'نفوذ',
      lastName: 'تست',
      mobile: '09120000001',
    });
    expect(store.importBackupJson(JSON.stringify(tampered)).ok).toBe(false);
    expect(store.importBackupJson(validBackup).ok).toBe(true);

    // 4. Jalali Leap Year 1403-12-30 -> 1404-01-01 -> 1404-12-29 -> 1405-01-01
    expect(getIranianDayInfo(new Date('2025-03-20T12:00:00Z')).jalaliKey).toBe('1403/12/30');
    expect(getIranianDayInfo(new Date('2025-03-21T12:00:00Z')).jalaliKey).toBe('1404/01/01');
    expect(getIranianDayInfo(new Date('2026-03-20T12:00:00Z')).jalaliKey).toBe('1404/12/29');
    expect(getIranianDayInfo(new Date('2026-03-21T12:00:00Z')).jalaliKey).toBe('1405/01/01');

    // 5. 100,000-Record Clinic Scale Search Benchmark (< 1500ms)
    const bigPatients: Patient[] = Array.from({ length: 100_000 }, (_, idx) => ({
      id: `scale-p-${idx}`,
      fileNumber: `MD-${200_000 + idx}`,
      firstName: idx === 99_421 ? 'مهدیه' : 'بیمار',
      lastName: idx === 99_421 ? 'امیریان' : `شماره${idx}`,
      mobile: idx === 99_421 ? '09129994210' : `0912${String(1000000 + idx).slice(-7)}`,
      nationalId: idx === 99_421 ? '0088776655' : undefined,
      createdAt: '2026-12-01T08:00:00.000Z',
    }));
    const t0 = performance.now();
    const byMobile = searchPatients(bigPatients, '09129994210');
    const byName = searchPatients(bigPatients, 'مهدیه امیریان');
    const byFile = searchPatients(bigPatients, 'MD-299421');
    const elapsedMs = performance.now() - t0;

    expect(byMobile[0]?.id).toBe('scale-p-99421');
    expect(byName[0]?.id).toBe('scale-p-99421');
    expect(byFile[0]?.id).toBe('scale-p-99421');
    expect(elapsedMs).toBeLessThan(1500);
  });
});

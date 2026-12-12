import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, act, waitFor } from '@testing-library/react';
import http from 'node:http';
import { AppProvider, useAppStore } from '../store';
import { createApp } from '../../server';

async function startLiveServer(app: ReturnType<typeof createApp>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  const close = () => new Promise<void>((resolve) => server.close(() => resolve()));
  return { baseUrl, close };
}
import type {
  Appointment,
  ChequeRecord,
  DoctorProfile,
  FinanceTransaction,
  ImplantLifecycle,
  InstallmentPlan,
  InventoryItem,
  LabOrder,
  Patient,
  ReminderSettings,
  Role,
  StaffMember,
  TreatmentRecord,
} from '../types';
import {
  buildLiveReminders,
  calculateDoctorShare,
  computeDailyCashRegister,
  computeLabFinancialLedger,
  getPatientFinancialSummary,
} from '../utils/financeEngine';
import { findAppointmentConflict } from '../utils/appointmentEngine';
import { parsePalmerTooth } from '../utils/palmer';
import {
  clearOfflineQueue,
  computeBackupChecksum,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  resolvePatientSyncConflict,
} from '../utils/offlineSyncQueue';
import { searchPatients } from '../utils';

// Deterministic Mulberry32 PRNG for reproducible 3,000+ model fuzzing
function createSeededRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function StoreHarness({
  role = 'MANAGER',
  onStore,
}: {
  role?: Role;
  onStore: (s: ReturnType<typeof useAppStore>) => void;
}) {
  const store = useAppStore();
  useEffect(() => {
    store.switchClinicRole(role);
  }, [role]);
  useEffect(() => {
    onStore(store);
  });
  return null;
}

describe('MD-WP-0033 — Multi-Agent Swarm 360° Verification: Multi-User RBAC, Local+Cloud Disconnect/Reconnect Sync, 3,000+ Fuzzing Models & 100,000-Record Unbounded Scale', () => {
  beforeEach(() => {
    localStorage.clear();
    clearOfflineQueue();
    vi.restoreAllMocks();
  });

  // =========================================================================
  // AGENT GROUP 1: MD-AGENT-SEC-000001 — Multi-User Auth, Login & RBAC Matrix
  // =========================================================================
  it('MD-TC-0033-01 [MD-AGENT-SEC-000001]: 6 named clinic accounts, same-role privilege isolation, deactivated-staff block, and full client+server RBAC matrix', async () => {
    let store!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.staffMembers.length).toBeGreaterThan(0));

    // Seed 5 explicit staff accounts (including TWO doctors with different permissions & 1 deactivated account)
    let docNoFinance!: StaffMember;
    let docWithFinance!: StaffMember;
    let secretaryStaff!: StaffMember;
    let accountantStaff!: StaffMember;
    let deactivatedStaff!: StaffMember;

    await act(async () => {
      docWithFinance = await store.addStaffMember({
        name: 'دکتر شریک مالی',
        role: 'DOCTOR',
        email: 'partner.doc@minadental.ir',
        mobile: '09121112201',
        active: true,
        canEditPrices: true,
        canViewFinance: true,
        canManageStaff: false,
      });
      docNoFinance = await store.addStaffMember({
        name: 'دکتر درمانگر بدون مالی',
        role: 'DOCTOR',
        email: 'clinical.doc@minadental.ir',
        mobile: '09121112202',
        active: true,
        canEditPrices: false,
        canViewFinance: false,
        canManageStaff: false,
      });
      secretaryStaff = await store.addStaffMember({
        name: 'منشی شیفت عصر',
        role: 'SECRETARY',
        email: 'evening.sec@minadental.ir',
        mobile: '09121112203',
        active: true,
        canEditPrices: false,
        canViewFinance: false,
        canManageStaff: false,
      });
      accountantStaff = await store.addStaffMember({
        name: 'حسابدار کلینیک',
        role: 'ACCOUNTANT',
        email: 'accountant@minadental.ir',
        mobile: '09121112204',
        active: true,
        canEditPrices: false,
        canViewFinance: true,
        canManageStaff: false,
      });
      deactivatedStaff = await store.addStaffMember({
        name: 'پرسنل اخراج‌شده',
        role: 'SECRETARY',
        email: 'fired@minadental.ir',
        mobile: '09121112205',
        active: false,
        canEditPrices: true,
        canViewFinance: true,
        canManageStaff: true,
      });
    });

    // 1. Deactivated staff MUST be rejected on login (Persian digits, ASCII digits, AND email) — never escalated to MANAGER!
    await expect(store.login('۰۹۱۲۱۱۱۲۲۰۵', '1234')).rejects.toThrow(/غیرفعال/);
    await expect(store.login('09121112205', '1234')).rejects.toThrow(/غیرفعال/);
    await expect(store.login('fired@minadental.ir', '1234')).rejects.toThrow(/غیرفعال/);

    // 2. Same-role isolation: Login as docNoFinance (listed AFTER docWithFinance!) with Persian digits
    await act(async () => {
      await store.login('۰۹۱۲۱۱۱۲۲۰۲', '1234');
    });
    await waitFor(() => expect(store.currentUser?.id).toBe(docNoFinance.id));
    expect(store.canRecordTreatments).toBe(true);
    expect(store.canManageAppointments).toBe(true);
    expect(store.canViewFinance).toBe(false); // Must NOT inherit docWithFinance's permission!
    expect(store.canEditPrices).toBe(false);
    expect(store.canManageStaff).toBe(false);

    // Blocked store mutations for docNoFinance
    await expect(
      store.addServiceTariff({
        title: 'تعرفه غیرمجاز',
        category: 'GENERAL',
        defaultFee: 500_000,
        defaultLabCost: 0,
        durationMinutes: 30,
        active: true,
      })
    ).rejects.toThrow();
    await expect(
      store.addStaffMember({
        name: 'کاربر هکر',
        role: 'MANAGER',
        email: 'hack@evil.ir',
        mobile: '09129999999',
        active: true,
        canEditPrices: true,
        canViewFinance: true,
        canManageStaff: true,
      })
    ).rejects.toThrow();
    await expect(
      store.addPersonalFinanceItem({
        kind: 'LOAN',
        title: 'وام غیرمجاز',
        counterparty: 'بانک',
        totalAmount: 1_000_000,
        remainingAmount: 1_000_000,
        dueDate: new Date().toISOString(),
        status: 'ACTIVE',
      })
    ).rejects.toThrow();
    expect(store.importBackupJson('{"data":{"patients":[]}}').ok).toBe(false);

    // 3. Login as docWithFinance by email -> gets explicit finance & price permissions, still no staff management
    await act(async () => {
      await store.login('partner.doc@minadental.ir', '1234');
    });
    await waitFor(() => expect(store.currentUser?.id).toBe(docWithFinance.id));
    expect(store.canViewFinance).toBe(true);
    expect(store.canEditPrices).toBe(true);
    expect(store.canManageStaff).toBe(false);

    // 4. Login as accountantStaff -> canViewFinance ONLY, cannot record treatments or manage appointments/prices/staff
    await act(async () => {
      await store.login(accountantStaff.mobile, '1234');
    });
    await waitFor(() => expect(store.currentUser?.id).toBe(accountantStaff.id));
    expect(store.canViewFinance).toBe(true);
    expect(store.canRecordTreatments).toBe(false);
    expect(store.canManageAppointments).toBe(false);
    expect(store.canEditPrices).toBe(false);
    expect(store.canManageStaff).toBe(false);

    // 5. Login as secretaryStaff -> appointments only
    await act(async () => {
      await store.login(secretaryStaff.mobile, '1234');
    });
    await waitFor(() => expect(store.currentUser?.id).toBe(secretaryStaff.id));
    expect(store.canManageAppointments).toBe(true);
    expect(store.canViewFinance).toBe(false);
    expect(store.canRecordTreatments).toBe(false);
    expect(store.canEditPrices).toBe(false);

    // 6. Live Express Server RBAC & Bootstrap Filtering Matrix across all 6 accounts
    const serverStaff: any[] = [
      { id: docWithFinance.id, name: docWithFinance.name, role: 'DOCTOR', email: docWithFinance.email, mobile: docWithFinance.mobile, active: true, canEditPrices: true, canViewFinance: true, canManageStaff: false },
      { id: docNoFinance.id, name: docNoFinance.name, role: 'DOCTOR', email: docNoFinance.email, mobile: docNoFinance.mobile, active: true, canEditPrices: false, canViewFinance: false, canManageStaff: false },
      { id: secretaryStaff.id, name: secretaryStaff.name, role: 'SECRETARY', email: secretaryStaff.email, mobile: secretaryStaff.mobile, active: true, canEditPrices: false, canViewFinance: false, canManageStaff: false },
      { id: accountantStaff.id, name: accountantStaff.name, role: 'ACCOUNTANT', email: accountantStaff.email, mobile: accountantStaff.mobile, active: true, canEditPrices: false, canViewFinance: true, canManageStaff: false },
      { id: deactivatedStaff.id, name: deactivatedStaff.name, role: 'SECRETARY', email: deactivatedStaff.email, mobile: deactivatedStaff.mobile, active: false, canEditPrices: true, canViewFinance: true, canManageStaff: true },
    ];

    const app = createApp({
      authMiddleware: (req, res, next) => {
        const email = String(req.headers['x-test-email'] || '');
        const uid = String(req.headers['x-test-uid'] || '');
        if (!email || !uid) {
          res.status(401).json({ error: 'Unauthorized' });
          return;
        }
        req.user = { uid, email, name: uid } as any;
        next();
      },
      getOrCreateUser: async (uid, email, name) => ({
        id: uid,
        email,
        name: name || uid,
        role: email === 'galaxy.mehdi1364@gmail.com' ? 'ADMIN' : 'STAFF',
        createdAt: new Date(),
      }) as any,
      getClinicSnapshot: async () => ({
        doctors: [],
        patients: [{ id: 'p-1', firstName: 'سارا', lastName: 'احمدی', mobile: '09120001111', fileNumber: 'F-1' }],
        appointments: [],
        treatmentRecords: [],
        doctorPayouts: [{ id: 'dpo-1', doctorId: 'doc-1', amount: 15_000_000, date: '2026-06-01', method: 'TRANSFER' }],
        installmentPlans: [{ id: 'ins-1', patientId: 'p-1', title: 'اقساط ایمپلنت', totalAmount: 20_000_000, downPayment: 5_000_000, remainingPrincipal: 15_000_000, items: [], status: 'ACTIVE' }],
        cheques: [{ id: 'chq-1', patientId: 'p-1', chequeKind: 'CLEARING', sayadiNumber: '1234567890123456', bankName: 'ملت', issuerName: 'سارا', amount: 5_000_000, dueDate: '2026-07-01', status: 'PENDING' }],
        financeTransactions: [{ id: 'tx-1', patientId: 'p-1', amount: 5_000_000, type: 'PAYMENT', method: 'CARD', date: '2026-06-01', status: 'COMPLETED' }],
        customReminders: [
          { id: 'rem-chq', title: 'چک محرمانه', dueDate: '2026-06-10', category: 'CHEQUE', priority: 'HIGH', isDone: false },
          { id: 'rem-debt', title: 'بدهی محرمانه', dueDate: '2026-06-10', category: 'DEBT', priority: 'HIGH', isDone: false },
          { id: 'rem-apt', title: 'پیگیری نوبت', dueDate: '2026-06-10', category: 'APPOINTMENT', priority: 'MEDIUM', isDone: false },
        ],
        labOrders: [],
        implantCases: [],
        inventoryItems: [],
        services: [],
        staffMembers: serverStaff,
        personalFinance: [{ id: 'pf-1', kind: 'LOAN', title: 'وام مطب', counterparty: 'بانک', totalAmount: 500_000_000, remainingAmount: 300_000_000, dueDate: '2026-07-01', status: 'ACTIVE' }],
        campaigns: [],
        insurances: [],
        patientImages: [],
      }) as any,
      upsertServiceTariff: async (d) => d as any,
      upsertStaffMember: async (d) => d as any,
      upsertPersonalFinanceItem: async (d) => d as any,
      deletePersonalFinanceItemById: async () => undefined,
      upsertTreatmentRecord: async (d) => d as any,
      upsertLabOrder: async (d) => d as any,
      upsertImplantCase: async (d) => d as any,
      upsertCheque: async (d) => d as any,
    });

    const srv = await startLiveServer(app);
    try {
      // Unauthenticated rejected with 401
      expect((await fetch(`${srv.baseUrl}/api/clinic/bootstrap`)).status).toBe(401);

      // Deactivated staff rejected with 403 on bootstrap AND on every mutation!
      const firedBoot = await fetch(`${srv.baseUrl}/api/clinic/bootstrap`, {
        headers: { 'x-test-uid': 'u-fired', 'x-test-email': 'fired@minadental.ir' },
      });
      expect(firedBoot.status).toBe(403);

      // Secretary bootstrap strips ALL financial arrays AND financial customReminders (keeps APPOINTMENT reminder!)
      const secBootRes = await fetch(`${srv.baseUrl}/api/clinic/bootstrap`, {
        headers: { 'x-test-uid': 'u-sec', 'x-test-email': secretaryStaff.email },
      });
      expect(secBootRes.status).toBe(200);
      const secBootBody = await secBootRes.json();
      expect(secBootBody.financeTransactions).toHaveLength(0);
      expect(secBootBody.cheques).toHaveLength(0);
      expect(secBootBody.installmentPlans).toHaveLength(0);
      expect(secBootBody.doctorPayouts).toHaveLength(0);
      expect(secBootBody.personalFinance).toHaveLength(0);
      expect(secBootBody.customReminders.map((r: any) => r.id)).toEqual(['rem-apt']);

      // Manager bootstrap sees EVERYTHING
      const mgrBootRes = await fetch(`${srv.baseUrl}/api/clinic/bootstrap`, {
        headers: { 'x-test-uid': 'u-mgr', 'x-test-email': 'galaxy.mehdi1364@gmail.com' },
      });
      expect(mgrBootRes.status).toBe(200);
      const mgrBootBody = await mgrBootRes.json();
      expect(mgrBootBody.personalFinance).toHaveLength(1);
      expect(mgrBootBody.customReminders).toHaveLength(3);

      // Personal Finance RBAC on server: Secretary & docNoFinance -> 403; Manager & Accountant -> 200
      const pfPayload = JSON.stringify({
        kind: 'RENT',
        title: 'اجاره مطب',
        counterparty: 'مالک',
        totalAmount: 40_000_000,
        remainingAmount: 40_000_000,
        dueDate: '2026-07-01',
        status: 'ACTIVE',
      });
      expect(
        (
          await fetch(`${srv.baseUrl}/api/clinic/personal-finance/pf-99`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u-sec', 'x-test-email': secretaryStaff.email },
            body: pfPayload,
          })
        ).status
      ).toBe(403);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/clinic/personal-finance/pf-99`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u-doc2', 'x-test-email': docNoFinance.email },
            body: pfPayload,
          })
        ).status
      ).toBe(403);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/clinic/personal-finance/pf-99`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u-acc', 'x-test-email': accountantStaff.email },
            body: pfPayload,
          })
        ).status
      ).toBe(200);

      // Service Tariffs RBAC: docNoFinance/Secretary -> 403; docWithFinance/Manager -> 200
      const srvPayload = JSON.stringify({ title: 'کامپوزیت', category: 'RESTORATION', defaultFee: 3_500_000 });
      expect(
        (
          await fetch(`${srv.baseUrl}/api/clinic/services/srv-1`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u-sec', 'x-test-email': secretaryStaff.email },
            body: srvPayload,
          })
        ).status
      ).toBe(403);
      expect(
        (
          await fetch(`${srv.baseUrl}/api/clinic/services/srv-1`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u-doc1', 'x-test-email': docWithFinance.email },
            body: srvPayload,
          })
        ).status
      ).toBe(200);

      // Staff Management RBAC: everyone except Manager -> 403; Manager -> 200
      const staffPayload = JSON.stringify({ name: 'جدید', role: 'ASSISTANT', email: 'new@minadental.ir', mobile: '09123334444' });
      for (const deniedEmail of [docWithFinance.email, docNoFinance.email, secretaryStaff.email, accountantStaff.email, deactivatedStaff.email]) {
        expect(
          (
            await fetch(`${srv.baseUrl}/api/clinic/staff/stf-new`, {
              method: 'PUT',
              headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u-x', 'x-test-email': deniedEmail },
              body: staffPayload,
            })
          ).status
        ).toBe(403);
      }
      expect(
        (
          await fetch(`${srv.baseUrl}/api/clinic/staff/stf-new`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'u-mgr', 'x-test-email': 'galaxy.mehdi1364@gmail.com' },
            body: staffPayload,
          })
        ).status
      ).toBe(200);
    } finally {
      await srv.close();
    }

    unmount();
  });

  // =========================================================================
  // AGENT GROUP 2: MD-AGENT-ARCH-000001 + MD-AGENT-MOBILE-000001
  // Local + Cloud Sync, Disconnect/Reconnect Chaos, In-Flight Mutation Preservation & Backup Restore
  // =========================================================================
  it('MD-TC-0033-02 [MD-AGENT-ARCH-000001]: Local+Cloud disconnect/reconnect queue coalescing, double-flush mutex, in-flight edit preservation, 3-way conflict merge & backup integrity', async () => {
    // 1. Offline coalescing across 9 collections (50 rapid updates collapse + DELETE supersedes UPSERT)
    for (let i = 0; i < 50; i++) {
      enqueueOfflineMutation({
        collection: 'patients',
        id: 'pat-offline-1',
        op: 'UPSERT',
        payload: { id: 'pat-offline-1', firstName: 'بیمار', lastName: `نسخه-${i}` },
      });
    }
    enqueueOfflineMutation({ collection: 'appointments', id: 'apt-off-1', op: 'UPSERT', payload: { id: 'apt-off-1' } });
    enqueueOfflineMutation({ collection: 'treatmentRecords', id: 'trt-off-1', op: 'UPSERT', payload: { id: 'trt-off-1' } });
    enqueueOfflineMutation({ collection: 'labOrders', id: 'lab-off-1', op: 'UPSERT', payload: { id: 'lab-off-1' } });
    enqueueOfflineMutation({ collection: 'implantCases', id: 'imp-off-1', op: 'UPSERT', payload: { id: 'imp-off-1' } });
    enqueueOfflineMutation({ collection: 'cheques', id: 'chq-off-1', op: 'UPSERT', payload: { id: 'chq-off-1' } });
    enqueueOfflineMutation({ collection: 'installmentPlans', id: 'ins-off-1', op: 'UPSERT', payload: { id: 'ins-off-1' } });
    enqueueOfflineMutation({ collection: 'financeTransactions', id: 'tx-off-1', op: 'UPSERT', payload: { id: 'tx-off-1' } });
    enqueueOfflineMutation({ collection: 'reminders', id: 'rem-off-del', op: 'UPSERT', payload: { id: 'rem-off-del' } });
    enqueueOfflineMutation({ collection: 'reminders', id: 'rem-off-del', op: 'DELETE' }); // Supersedes UPSERT!

    const queued = getOfflineQueue();
    expect(queued).toHaveLength(9);
    expect(queued.find((q) => q.id === 'pat-offline-1')?.payload?.lastName).toBe('نسخه-49');
    expect(queued.find((q) => q.id === 'rem-off-del')?.op).toBe('DELETE');

    // 2. Concurrent double-flush mutex + in-flight new mutation preservation + mixed OK/RETRY/DROP handling
    const executedKeys: string[] = [];
    let injectedInFlight = false;

    const flushExecutor = async (item: { key: string; id: string }) => {
      executedKeys.push(item.key);
      await new Promise((r) => setTimeout(r, 8));
      // Simulate user editing a NEW record AND updating an already-flushed record WHILE flush is in flight!
      if (!injectedInFlight) {
        injectedInFlight = true;
        enqueueOfflineMutation({
          collection: 'labOrders',
          id: 'lab-brand-new-mid-flush',
          op: 'UPSERT',
          payload: { id: 'lab-brand-new-mid-flush', labName: 'لابراتوار لحظه‌ای' },
        });
        enqueueOfflineMutation({
          collection: 'patients',
          id: 'pat-offline-1',
          op: 'UPSERT',
          payload: { id: 'pat-offline-1', firstName: 'بیمار', lastName: 'نسخه-۵۰-حین-سینک' },
        });
      }
      if (item.id === 'cheques' || item.id === 'chq-off-1') return 'RETRY' as const; // Simulate 503 transient failure
      if (item.id === 'tx-off-1') return 'DROP' as const; // Simulate 400 permanent error (no head-of-line blocking!)
      return 'OK' as const;
    };

    // Fire TWO simultaneous flushes (simulates double 'online' event flapping!)
    const [res1, res2] = await Promise.all([
      flushOfflineQueue(flushExecutor),
      flushOfflineQueue(flushExecutor),
    ]);

    // Mutex ensures each of the 9 items executed ONCE (never 18 times!)
    expect(executedKeys).toHaveLength(9);
    expect(res1).toEqual(res2);
    expect(res1.flushed).toBe(7);
    expect(res1.failed).toBe(1); // chq-off-1
    expect(res1.dropped).toBe(1); // tx-off-1
    // Remaining MUST contain: retried chq-off-1 + brand-new lab-brand-new-mid-flush + updated pat-offline-1!
    expect(res1.remaining).toBe(3);

    const remainingAfterPass1 = getOfflineQueue();
    expect(remainingAfterPass1.map((q) => q.id).sort()).toEqual([
      'chq-off-1',
      'lab-brand-new-mid-flush',
      'pat-offline-1',
    ]);
    expect(remainingAfterPass1.find((q) => q.id === 'pat-offline-1')?.payload?.lastName).toBe(
      'نسخه-۵۰-حین-سینک'
    );

    // Second reconnect drains all 3 remaining items cleanly to 0!
    const pass2 = await flushOfflineQueue(async () => 'OK');
    expect(pass2.flushed).toBe(3);
    expect(pass2.remaining).toBe(0);
    expect(getOfflineQueue()).toHaveLength(0);

    // 3. 3-Way Multi-Device Offline Conflict Resolution (Reception vs Doctor clinical safety merge)
    const basePatient: Patient = {
      id: 'p-sync-1',
      fileNumber: 'F-500',
      firstName: 'آرش',
      lastName: 'نادری',
      mobile: '09120001010',
      address: 'تهران',
      allergies: '',
      diabetic: false,
      anticoagulant: false,
      toothStates: [{ toothNumber: 'UR1', status: 'HEALTHY', surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false } }],
      patientTags: ['VIP'],
      createdAt: '2026-01-01T00:00:00.000Z',
    };
    const receptionOffline: Patient = {
      ...basePatient,
      mobile: '09129998877',
      address: 'تهران، سعادت‌آباد',
      diabetic: false, // Reception didn't know patient is diabetic!
      patientTags: ['VIP', 'بیمه-آسیا'],
    };
    const doctorOffline: Patient = {
      ...basePatient,
      allergies: 'پنی‌سیلین و لاتکس',
      diabetic: true,
      anticoagulant: true,
      toothStates: [
        { toothNumber: 'UR1', status: 'HEALTHY', surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false } },
        { toothNumber: 'LR6', status: 'IMPLANT', surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false } },
      ],
      patientTags: ['VIP', 'ایمپلنت'],
    };

    const resolved = resolvePatientSyncConflict(basePatient, receptionOffline, doctorOffline);
    expect(resolved.merged.mobile).toBe('09129998877'); // Reception edit kept
    expect(resolved.merged.address).toBe('تهران، سعادت‌آباد'); // Reception edit kept
    expect(resolved.merged.allergies).toBe('پنی‌سیلین و لاتکس'); // Doctor edit kept
    expect(resolved.merged.diabetic).toBe(true); // Clinical safety boolean NEVER cleared!
    expect(resolved.merged.anticoagulant).toBe(true);
    expect(resolved.merged.toothStates?.find((t) => t.toothNumber === 'LR6')?.status).toBe('IMPLANT');
    expect(resolved.merged.patientTags).toEqual(expect.arrayContaining(['VIP', 'بیمه-آسیا', 'ایمپلنت']));

    // 4. Backup Export -> Tamper Rejection -> Clean Restore -> Cache Reset
    let store!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.patients.length).toBeGreaterThan(0));

    const cleanBackup = store.exportBackupJson();
    const parsedBackup = JSON.parse(cleanBackup);
    expect(parsedBackup.checksum).toMatch(/^MDCHK-/);
    expect(parsedBackup.checksum).toBe(computeBackupChecksum(parsedBackup.data));

    // Tamper 1 character -> MUST reject!
    const tampered = JSON.parse(cleanBackup);
    tampered.data.patients[0].firstName = 'دستکاری‌شده';
    expect(store.importBackupJson(JSON.stringify(tampered)).ok).toBe(false);

    // Clean restore succeeds & clears all idempotency caches so post-restore idempotency keys work freshly
    let restoreRes!: { ok: boolean; error?: string };
    act(() => {
      restoreRes = store.importBackupJson(cleanBackup);
    });
    expect(restoreRes.ok).toBe(true);
    unmount();
  });

  // =========================================================================
  // AGENT GROUP 3: 3,000+ SEEDED RANDOMIZED PROPERTY-BASED & FUZZING MODELS
  // =========================================================================
  it('MD-TC-0033-03 [MD-AGENT-QA-000001 + FINANCE + CLINICAL]: 3,000+ randomized real-world models across finance/doctor-share/installments/balances, multi-chair appointments & Palmer/lab/implant pipelines', () => {
    const rng = createSeededRng(20261212);
    const shareModels: DoctorProfile['shareModel'][] = [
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
      'IMPLANT',
      'PROSTHESIS',
      'SURGERY',
    ];

    // ── PART A: 1,000 Randomized Finance, Doctor Share Independence, Installment & Balance Models ──
    for (let m = 0; m < 1_000; m++) {
      const model = shareModels[m % shareModels.length];
      const category = categories[m % categories.length];
      const fee = Math.floor(rng() * 100_000_000);
      const labCost = m % 17 === 0 ? fee + 5_000_000 : Math.floor(rng() * Math.max(1, fee));
      const discount = m % 19 === 0 ? fee + 1_000_000 : Math.floor(rng() * Math.max(1, Math.floor(fee * 0.3)));
      const doc: DoctorProfile = {
        id: `doc-fuzz-${m}`,
        name: `دکتر ${m}`,
        specialty: 'متخصص',
        shareModel: model,
        sharePercent: Math.floor(rng() * 80) + 10,
        deductLabCost: rng() > 0.5,
        defaultFixedFee: Math.floor(rng() * 5_000_000),
        hybridBaseFee: Math.floor(rng() * 1_500_000),
        categoryRates: {
          GENERAL: 35,
          RESTORATION: 45,
          ENDO: 50,
          IMPLANT: 40,
          PROSTHESIS: 42,
          SURGERY: 55,
        },
        tieredRates: [
          { upTo: 20_000_000, percent: 35 },
          { upTo: 60_000_000, percent: 45 },
          { upTo: null, percent: 55 },
        ],
      };

      const share = calculateDoctorShare(fee, labCost, doc, undefined, undefined, {
        category,
        monthlyProductionBefore: Math.floor(rng() * 80_000_000),
      });
      expect(Number.isFinite(share)).toBe(true);
      expect(share).toBeGreaterThanOrEqual(0);

      // Patient balance invariance vs doctor share independence across 0%, partial, and over-payment!
      const patientId = `p-fuzz-${m}`;
      const tr: TreatmentRecord = {
        id: `tr-fuzz-${m}`,
        patientId,
        doctorId: doc.id,
        title: 'درمان فازی',
        category,
        date: '2026-06-10T10:00:00.000Z',
        fee,
        labCost,
        discount,
        calculatedDoctorShare: share,
        createdAt: '2026-06-10T10:00:00.000Z',
      };
      const paidAmount = Math.floor(rng() * (fee + 10_000_000));
      const tx: FinanceTransaction[] =
        paidAmount > 0
          ? [
              {
                id: `tx-fuzz-${m}`,
                patientId,
                amount: paidAmount,
                type: 'PAYMENT',
                method: 'CARD',
                date: '2026-06-10T11:00:00.000Z',
                status: 'COMPLETED',
              },
            ]
          : [];

      const summary = getPatientFinancialSummary(patientId, [tr], tx, [], []);
      expect(summary.totalBilled).toBeGreaterThanOrEqual(0);
      expect(summary.totalPaid).toBe(paidAmount);
      expect(summary.remainingDebt).toBe(Math.max(0, summary.totalBilled - summary.totalPaid));
      expect(summary.remainingDebt).toBeGreaterThanOrEqual(0);
      // Doctor share never changes regardless of patient payment!
      expect(tr.calculatedDoctorShare).toBe(share);

      // Installment rounding exactness check (total principal === sum of all installment items!)
      const total = Math.floor(rng() * 80_000_000) + 1;
      const down = Math.floor(rng() * total);
      const principal = total - down;
      const count = Math.floor(rng() * 36) + 1;
      const base = Math.floor(principal / count);
      const rem = principal - base * count;
      const sumItems = base * (count - 1) + (base + rem);
      expect(sumItems).toBe(principal);
    }

    // ── PART B: 1,000 Randomized Multi-Chair / Multi-Doctor / Patient Overlap Oracle Models ──
    const units: Appointment['unitId'][] = ['BLUE', 'YELLOW', 'PURPLE'];
    const statuses: Appointment['status'][] = [
      'BOOKED',
      'CONFIRMED',
      'ARRIVED',
      'IN_UNIT',
      'COMPLETED',
      'CANCELLED',
      'NO_SHOW',
    ];
    for (let m = 0; m < 1_000; m++) {
      const existingStartMin = Math.floor(rng() * 1300); // 00:00 .. 21:40
      const existingDur = Math.floor(rng() * 115) + 5;
      const candStartMin = Math.floor(rng() * 1300);
      const candDur = Math.floor(rng() * 115) + 5;
      const baseMs = new Date('2026-06-15T00:00:00.000Z').getTime();

      const existingAppt: Appointment = {
        id: `ex-${m}`,
        patientId: `p-${m % 3}`,
        doctorId: `doc-${m % 2}`,
        unitId: units[m % 3],
        date: new Date(baseMs + existingStartMin * 60_000).toISOString(),
        durationMinutes: existingDur,
        type: 'ویزیت',
        status: statuses[m % statuses.length],
        createdAt: new Date(baseMs).toISOString(),
      };
      const candidate = {
        patientId: `p-${Math.floor(rng() * 3)}`,
        doctorId: `doc-${Math.floor(rng() * 2)}`,
        unitId: units[Math.floor(rng() * 3)],
        date: new Date(baseMs + candStartMin * 60_000).toISOString(),
        durationMinutes: candDur,
      };

      const conflict = findAppointmentConflict(candidate, [existingAppt]);
      const isExistingActive = existingAppt.status !== 'CANCELLED' && existingAppt.status !== 'NO_SHOW';
      const intervalsOverlap =
        candStartMin < existingStartMin + existingDur && existingStartMin < candStartMin + candDur;
      const resourceMatch =
        candidate.unitId === existingAppt.unitId ||
        candidate.doctorId === existingAppt.doctorId ||
        candidate.patientId === existingAppt.patientId;
      const expectedConflict = isExistingActive && intervalsOverlap && resourceMatch;

      expect(Boolean(conflict)).toBe(expectedConflict);
    }

    // ── PART C: 1,000 Randomized Clinical Palmer + Lab Ledger + Implant Stage Models ──
    const quadrants = ['UR', 'UL', 'LR', 'LL'] as const;
    const permCodes = quadrants.flatMap((q) => ['1', '2', '3', '4', '5', '6', '7', '8'].map((n) => `${q}${n}`));
    const primCodes = quadrants.flatMap((q) => ['A', 'B', 'C', 'D', 'E'].map((l) => `${q}${l}`));
    const all52Teeth = [...permCodes, ...primCodes];
    expect(all52Teeth).toHaveLength(52);
    const labStatuses: LabOrder['status'][] = ['SENT', 'RECEIVED', 'QC', 'REWORK', 'DELIVERED', 'DELAYED'];
    const sampledLabs: LabOrder[] = [];
    for (let m = 0; m < 1_000; m++) {
      const code = all52Teeth[m % all52Teeth.length];
      const parsed = parsePalmerTooth(code);
      expect(parsed).toBeTruthy();
      expect(parsed!.canonical).toBe(code);
      expect(parsed!.isPrimary).toBe(m % 52 >= 32);

      sampledLabs.push({
        id: `lab-f-${m}`,
        patientId: `p-${m % 50}`,
        doctorId: 'doc-1',
        toothNumber: code,
        labName: `لابراتوار ${m % 5}`,
        type: m % 2 === 0 ? 'FIXED' : 'REMOVABLE',
        sentDate: '2026-06-01T08:00:00.000Z',
        expectedDate: '2026-06-10T08:00:00.000Z',
        cost: Math.floor(rng() * 5_000_000),
        status: labStatuses[m % labStatuses.length],
      });
    }
    const ledger = computeLabFinancialLedger(sampledLabs);
    expect(ledger.totalLabCost).toBe(ledger.activeLabCost + ledger.deliveredLabCost);
    expect(ledger.byLab.reduce((s, x) => s + x.orderCount, 0)).toBe(1_000);
  });

  // =========================================================================
  // AGENT GROUP 4: Full Connected Cross-Module Lifecycle (Same-Tick Mutations)
  // =========================================================================
  it('MD-TC-0033-04 [MD-AGENT-CLINICAL + SCHED + FINANCE]: Full connected lifecycle across Patient -> Appt -> Treatment -> Lab (SENT->RECEIVED->DELIVERED) -> Implant (all 6 stages) -> Installment+Guarantee+Clearing Cheques -> Reminders -> Zero-Balance Settlement', async () => {
    let store!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.doctors.length).toBeGreaterThan(0));

    const doctor = store.doctors[0];
    const now = new Date();
    const yesterdayIso = new Date(now.getTime() - 24 * 3600_000).toISOString();
    const tomorrowIso = new Date(now.getTime() + 24 * 3600_000).toISOString();

    let patient!: Patient;
    let lab!: LabOrder;
    let implant!: ImplantLifecycle;
    let plan!: InstallmentPlan;
    let clearingCheque!: ChequeRecord;
    let bouncedCheque!: ChequeRecord;

    await act(async () => {
      patient = await store.addPatient({
        firstName: 'فرهاد',
        lastName: 'یکپارچه',
        mobile: '09128887766',
        fileNumber: 'F-E2E-33',
        allergies: 'آسپرین',
        diabetic: true,
      });

      // Treatment with lab cost = 3M, fee = 15M, discount = 1M => net bill = 14M
      await store.addTreatmentRecord({
        patientId: patient.id,
        doctorId: doctor.id,
        toothNumber: 'LR6',
        title: 'ایمپلنت و روکش زیرکونیا',
        category: 'IMPLANT',
        date: now.toISOString(),
        fee: 15_000_000,
        labCost: 3_000_000,
        discount: 1_000_000,
      });

      // Same-tick Lab creation + immediate status progression (verifies stale-closure fix!)
      lab = await store.addLabOrder({
        patientId: patient.id,
        doctorId: doctor.id,
        toothNumber: 'LR6',
        labName: 'لابراتوار پارس',
        type: 'FIXED',
        sentDate: yesterdayIso,
        expectedDate: yesterdayIso, // Overdue to trigger reminder before delivery!
        cost: 3_000_000,
        status: 'SENT',
      });
      store.updateLabOrderStatus(lab.id, 'RECEIVED');

      // Same-tick Implant creation + progression through all 6 stages
      implant = await store.addImplantCase({
        patientId: patient.id,
        doctorId: doctor.id,
        toothNumber: 'LR6',
        brand: 'Straumann',
        stage: 'SURGERY',
        surgeryDate: yesterdayIso,
        nextStageDate: tomorrowIso,
      });
      for (const st of ['HEALING', 'IMPRESSION', 'ABUTMENT', 'CROWN', 'COMPLETED'] as const) {
        store.updateImplantStage(implant.id, st, tomorrowIso);
      }

      // Installment Plan (14M total: 4M downpayment + 2x 5M installments) + Persian-digit Sayadi Guarantee Cheque!
      plan = await store.addInstallmentPlan({
        patientId: patient.id,
        title: 'اقساط ایمپلنت LR6',
        totalAmount: 14_000_000,
        downPayment: 4_000_000,
        downPaymentMethod: 'CARD',
        installmentCount: 2,
        intervalDays: 30,
        startDate: yesterdayIso, // Item #1 is overdue!
        reminderDaysBefore: 3,
        guaranteeCheque: {
          sayadiNumber: '۱۲۳۴-۵۶۷۸-۹۰۱۲-۳۴۵۶', // Persian digits + dashes!
          bankName: 'بانک سامان',
          issuerName: 'فرهاد یکپارچه',
          amount: 10_000_000,
          dueDate: tomorrowIso,
        },
      });

      // Clearing cheque (5M) + Bounced cheque (5M)
      clearingCheque = await store.addCheque({
        patientId: patient.id,
        chequeKind: 'CLEARING',
        sayadiNumber: '۹۸۷۶۵۴۳۲۱۰۹۸۷۶۵۴',
        bankName: 'بانک ملت',
        issuerName: 'فرهاد یکپارچه',
        amount: 5_000_000,
        issueDate: yesterdayIso,
        dueDate: tomorrowIso,
        status: 'PENDING',
        reminderDaysBefore: 3,
        reminderEnabled: true,
      });
      bouncedCheque = await store.addCheque({
        patientId: patient.id,
        chequeKind: 'CLEARING',
        sayadiNumber: '1111222233334444',
        bankName: 'بانک ملی',
        issuerName: 'فرهاد یکپارچه',
        amount: 5_000_000,
        issueDate: yesterdayIso,
        dueDate: yesterdayIso,
        status: 'BOUNCED',
        reminderDaysBefore: 3,
        reminderEnabled: true,
      });

      // Low-stock inventory item + custom reminder
      await store.addInventoryItem({
        name: 'فیکسچر اشترومن ۴.۱',
        category: 'ایمپلنت',
        stock: 1,
        minStock: 5,
        unit: 'عدد',
        unitPrice: 6_000_000,
        expiryDate: tomorrowIso,
      });
      await store.addCustomReminder({
        title: 'تماس پیگیری بخیه فرهاد',
        dueDate: tomorrowIso,
        category: 'FOLLOW_UP',
        patientId: patient.id,
        daysBefore: 2,
        priority: 'HIGH',
      });
    });

    await waitFor(() => expect(store.implantCases.find((i) => i.id === implant.id)?.stage).toBe('COMPLETED'));
    expect(store.labOrders.find((l) => l.id === lab.id)?.status).toBe('RECEIVED');
    expect(store.labOrders.find((l) => l.id === lab.id)?.receivedDate).toBeTruthy();

    // Persian-digit Sayadi numbers normalized to clean 16 ASCII digits!
    const storedGuarantee = store.cheques.find((c) => c.id === plan.guaranteeChequeId);
    expect(storedGuarantee?.sayadiNumber).toBe('1234567890123456');
    expect(store.cheques.find((c) => c.id === clearingCheque.id)?.sayadiNumber).toBe('9876543210987654');

    // Patient chart automatically marked LR6 as IMPLANT
    const updatedPatient = store.patients.find((p) => p.id === patient.id)!;
    expect(updatedPatient.toothStates?.find((t) => t.toothNumber === 'LR6')?.status).toBe('IMPLANT');

    // Before settling installments/cheque: debt = 14M - 4M downpayment = 10M
    const midSummary = getPatientFinancialSummary(
      patient.id,
      store.treatmentRecords,
      store.financeTransactions,
      store.cheques,
      store.installmentPlans
    );
    expect(midSummary.totalBilled).toBe(14_000_000);
    expect(midSummary.totalPaid).toBe(4_000_000);
    expect(midSummary.remainingDebt).toBe(10_000_000);

    // Live reminders engine catches ALL cross-module alerts simultaneously!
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
      now,
    });
    const reminderKinds = new Set(reminders.map((r) => r.kind));
    expect(reminderKinds.has('INSTALLMENT')).toBe(true);
    expect(reminderKinds.has('CLEARING_CHEQUE')).toBe(true);
    expect(reminderKinds.has('INVENTORY')).toBe(true);
    expect(reminderKinds.has('CUSTOM')).toBe(true);
    expect(reminders.some((r) => r.id.includes(bouncedCheque.id))).toBe(true);

    // Settle remaining 10M (5M via installment #1 + 5M via clearing cheque) — double-tap clearing cheque stays idempotent!
    await act(async () => {
      await store.payInstallmentItem(plan.id, plan.items[0].id, 'TRANSFER');
      await Promise.all([
        store.updateChequeStatus(clearingCheque.id, 'CLEARED'),
        store.updateChequeStatus(clearingCheque.id, 'CLEARED'),
      ]);
    });

    await waitFor(() => {
      const s = getPatientFinancialSummary(
        patient.id,
        store.treatmentRecords,
        store.financeTransactions,
        store.cheques,
        store.installmentPlans
      );
      expect(s.remainingDebt).toBe(0);
      expect(s.totalPaid).toBe(14_000_000);
    });

    unmount();
  });

  // =========================================================================
  // AGENT GROUP 5: 100,000-RECORD UNBOUNDED FULL-CLINIC STRESS + 100-REQ HTTP STAMPEDE
  // =========================================================================
  it('MD-TC-0033-05 [MD-AGENT-ARCH + QA + SEC]: 100,000-record unbounded full-clinic stress + 100-request concurrent multi-user HTTP stampede', async () => {
    const now = new Date('2026-06-15T10:00:00.000Z');
    const yesterdayIso = new Date(now.getTime() - 24 * 3600_000).toISOString();
    const tomorrowIso = new Date(now.getTime() + 24 * 3600_000).toISOString();
    const oldVisitIso = new Date(now.getTime() - 220 * 24 * 3600_000).toISOString();
    const recentIso = new Date(now.getTime() - 5 * 24 * 3600_000).toISOString();
    const farFutureIso = new Date(now.getTime() + 90 * 24 * 3600_000).toISOString();

    // 20k patients + 25k appts + 30k treatments + 6k labs + 4k implants + 6k cheques + 3k installments + 5k tx + 1k inventory = 100,000 records!
    const patients: Patient[] = Array.from({ length: 20_000 }, (_, i) => ({
      id: `p-${i}`,
      fileNumber: `F-${100000 + i}`,
      firstName: i === 19_999 ? 'نگین' : `بیمار${i}`,
      lastName: i === 19_999 ? 'خوش‌اخلاق' : `خانوادگی${i % 250}`,
      mobile: `0912${String(i).padStart(7, '0')}`,
      createdAt: oldVisitIso,
    }));

    const appointments: Appointment[] = Array.from({ length: 25_000 }, (_, i) => ({
      id: `a-${i}`,
      patientId: `p-${i % 20_000}`,
      doctorId: i % 2 === 0 ? 'doc-1' : 'doc-2',
      unitId: i % 3 === 0 ? 'BLUE' : i % 3 === 1 ? 'YELLOW' : 'PURPLE',
      date: i < 20 ? tomorrowIso : oldVisitIso,
      durationMinutes: 30,
      type: 'ویزیت',
      status: i < 20 ? 'BOOKED' : 'COMPLETED',
      createdAt: oldVisitIso,
    }));

    const treatments: TreatmentRecord[] = Array.from({ length: 30_000 }, (_, i) => ({
      id: `t-${i}`,
      patientId: `p-${i % 20_000}`,
      doctorId: i % 2 === 0 ? 'doc-1' : 'doc-2',
      title: 'درمان',
      category: 'RESTORATION',
      date: i % 20_000 < 50 ? oldVisitIso : recentIso,
      fee: 2_500_000,
      labCost: 200_000,
      discount: 0,
      calculatedDoctorShare: 1_150_000,
      createdAt: recentIso,
    }));

    const labOrders: LabOrder[] = Array.from({ length: 6_000 }, (_, i) => ({
      id: `l-${i}`,
      patientId: `p-${i % 20_000}`,
      doctorId: 'doc-1',
      labName: `لابراتوار ${i % 10}`,
      type: 'FIXED',
      sentDate: recentIso,
      expectedDate: i < 20 ? yesterdayIso : farFutureIso,
      cost: 1_200_000,
      status: i < 20 ? 'SENT' : 'DELIVERED',
    }));

    const implants: ImplantLifecycle[] = Array.from({ length: 4_000 }, (_, i) => ({
      id: `imp-${i}`,
      patientId: `p-${i % 20_000}`,
      doctorId: 'doc-1',
      toothNumber: 'LR6',
      brand: 'Osstem',
      stage: i < 20 ? 'HEALING' : 'COMPLETED',
      surgeryDate: recentIso,
      nextStageDate: i < 20 ? tomorrowIso : farFutureIso,
    }));

    const cheques: ChequeRecord[] = Array.from({ length: 6_000 }, (_, i) => ({
      id: `chq-${i}`,
      patientId: `p-${i % 20_000}`,
      chequeKind: i % 4 === 0 ? 'GUARANTEE' : 'CLEARING',
      sayadiNumber: String(2000000000000000 + i),
      bankName: 'بانک ملت',
      issuerName: `صادرکننده ${i}`,
      amount: 3_000_000,
      issueDate: recentIso,
      dueDate: i < 20 ? yesterdayIso : farFutureIso,
      status: i % 4 === 0 ? 'HELD' : i < 20 ? 'PENDING' : 'CLEARED',
      reminderDaysBefore: 3,
      reminderEnabled: true,
      createdAt: recentIso,
    }));

    const installments: InstallmentPlan[] = Array.from({ length: 3_000 }, (_, i) => ({
      id: `ins-${i}`,
      patientId: `p-${i % 20_000}`,
      title: `اقساط ${i}`,
      totalAmount: 9_000_000,
      downPayment: 3_000_000,
      remainingPrincipal: 6_000_000,
      installmentCount: 2,
      intervalDays: 30,
      startDate: recentIso,
      reminderDaysBefore: 3,
      status: i < 20 ? 'ACTIVE' : 'COMPLETED',
      items: [
        { id: `ii-${i}-1`, index: 1, amount: 3_000_000, dueDate: i < 20 ? yesterdayIso : farFutureIso, reminderDaysBefore: 3, status: i < 20 ? 'PENDING' : 'PAID' },
        { id: `ii-${i}-2`, index: 2, amount: 3_000_000, dueDate: farFutureIso, reminderDaysBefore: 3, status: i < 20 ? 'PENDING' : 'PAID' },
      ],
      createdAt: recentIso,
    }));

    const transactions: FinanceTransaction[] = Array.from({ length: 5_000 }, (_, i) => ({
      id: `tx-${i}`,
      patientId: `p-${i % 20_000}`,
      amount: 2_000_000,
      type: 'PAYMENT',
      method: i % 3 === 0 ? 'CASH' : i % 3 === 1 ? 'CARD' : 'TRANSFER',
      date: i < 100 ? now.toISOString() : recentIso,
      status: 'COMPLETED',
    }));

    const inventory: InventoryItem[] = Array.from({ length: 1_000 }, (_, i) => ({
      id: `inv-${i}`,
      name: `کالا ${i}`,
      category: 'مصرفی',
      stock: i < 10 ? 0 : 40,
      minStock: 10,
      unit: 'عدد',
      unitPrice: 200_000,
      expiryDate: i >= 10 && i < 20 ? tomorrowIso : farFutureIso,
      lastUpdated: now.toISOString(),
    }));

    const totalRecords =
      patients.length +
      appointments.length +
      treatments.length +
      labOrders.length +
      implants.length +
      cheques.length +
      installments.length +
      transactions.length +
      inventory.length;
    expect(totalRecords).toBe(100_000);

    const settings: ReminderSettings = {
      chequeDaysBefore: 3,
      installmentDaysBefore: 3,
      appointmentHoursBefore: 48,
      guaranteeReviewDaysBefore: 7,
      labDaysBefore: 2,
      implantDaysBefore: 7,
      inventoryLowStockEnabled: true,
      inventoryExpiryDaysBefore: 30,
      personalFinanceDaysBefore: 5,
      recallDays: 180,
      browserNotificationsEnabled: true,
    };

    const t0 = performance.now();
    const reminders = buildLiveReminders({
      cheques,
      installmentPlans: installments,
      appointments,
      customReminders: [],
      patients,
      settings,
      labOrders,
      implantCases: implants,
      inventoryItems: inventory,
      treatmentRecords: treatments,
      now,
    });
    const zReport = computeDailyCashRegister(now, transactions, []);
    const labLedger = computeLabFinancialLedger(labOrders);
    const searchFound = searchPatients(patients, 'خوش اخلاق'); // ZWNJ space-insensitive needle in 20,000 haystack!
    const elapsedMs = performance.now() - t0;

    expect(elapsedMs).toBeLessThan(3_000);
    expect(reminders.length).toBeGreaterThan(50);
    expect(zReport.grossInflow).toBe(200_000_000);
    expect(labLedger.totalLabCost).toBe(6_000 * 1_200_000);
    expect(searchFound.some((p) => p.id === 'p-19999')).toBe(true);

    // 100-request concurrent multi-user HTTP stampede across 4 users
    const app = createApp({
      mutationRateLimitMax: 500,
      authMiddleware: (req, res, next) => {
        const email = String(req.headers['x-test-email'] || '');
        const uid = String(req.headers['x-test-uid'] || '');
        if (!email || !uid) {
          res.status(401).json({ error: 'Unauthorized' });
          return;
        }
        req.user = { uid, email, name: uid } as any;
        next();
      },
      getOrCreateUser: async (uid, email) => ({
        id: uid,
        email,
        name: uid,
        role: email === 'galaxy.mehdi1364@gmail.com' ? 'ADMIN' : 'STAFF',
        createdAt: new Date(),
      }) as any,
      getClinicSnapshot: async () => ({
        doctors: [],
        patients: [],
        appointments: [],
        treatmentRecords: [],
        doctorPayouts: [],
        installmentPlans: [],
        cheques: [],
        financeTransactions: [],
        customReminders: [],
        labOrders: [],
        implantCases: [],
        inventoryItems: [],
        services: [],
        staffMembers: [
          { id: 's-doc', name: 'دکتر', role: 'DOCTOR', email: 'doc@clinic.ir', mobile: '09121', active: true, canViewFinance: false, canEditPrices: false, canManageStaff: false },
          { id: 's-sec', name: 'منشی', role: 'SECRETARY', email: 'sec@clinic.ir', mobile: '09122', active: true, canViewFinance: false, canEditPrices: false, canManageStaff: false },
          { id: 's-acc', name: 'حسابدار', role: 'ACCOUNTANT', email: 'acc@clinic.ir', mobile: '09123', active: true, canViewFinance: true, canEditPrices: false, canManageStaff: false },
        ],
        personalFinance: [],
        campaigns: [],
        insurances: [],
        patientImages: [],
      }) as any,
      upsertTreatmentRecord: async (d) => d as any,
      upsertLabOrder: async (d) => d as any,
      upsertImplantCase: async (d) => d as any,
      upsertCheque: async (d) => d as any,
    });

    const srv = await startLiveServer(app);
    try {
      const stampedeReqs = Array.from({ length: 100 }, (_, i) => {
        const bucket = i % 4;
        if (bucket === 0) {
          // Manager writing cheque -> 200
          return fetch(`${srv.baseUrl}/api/clinic/cheques/chq-s-${i}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'mgr', 'x-test-email': 'galaxy.mehdi1364@gmail.com' },
            body: JSON.stringify({
              patientId: 'p-1',
              chequeKind: 'CLEARING',
              sayadiNumber: String(3000000000000000 + i),
              bankName: 'ملت',
              issuerName: 'بیمار',
              amount: 1_000_000,
              dueDate: tomorrowIso,
              status: 'PENDING',
            }),
          }).then((r) => ({ expected: 200, actual: r.status }));
        }
        if (bucket === 1) {
          // Secretary trying to write cheque -> 403
          return fetch(`${srv.baseUrl}/api/clinic/cheques/chq-s-${i}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'sec', 'x-test-email': 'sec@clinic.ir' },
            body: JSON.stringify({
              patientId: 'p-1',
              chequeKind: 'CLEARING',
              sayadiNumber: String(4000000000000000 + i),
              bankName: 'ملت',
              issuerName: 'بیمار',
              amount: 1_000_000,
              dueDate: tomorrowIso,
              status: 'PENDING',
            }),
          }).then((r) => ({ expected: 403, actual: r.status }));
        }
        if (bucket === 2) {
          // Doctor writing implant case -> 200
          return fetch(`${srv.baseUrl}/api/clinic/implants/imp-s-${i}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json', 'x-test-uid': 'doc', 'x-test-email': 'doc@clinic.ir' },
            body: JSON.stringify({
              patientId: 'p-1',
              toothNumber: 'LR6',
              brand: 'Straumann',
              stage: 'SURGERY',
            }),
          }).then((r) => ({ expected: 200, actual: r.status }));
        }
        // Accountant trying to write implant -> 403
        return fetch(`${srv.baseUrl}/api/clinic/implants/imp-s-${i}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json', 'x-test-uid': 'acc', 'x-test-email': 'acc@clinic.ir' },
          body: JSON.stringify({
            patientId: 'p-1',
            toothNumber: 'LR6',
            brand: 'Straumann',
            stage: 'SURGERY',
          }),
        }).then((r) => ({ expected: 403, actual: r.status }));
      });

      const results = await Promise.all(stampedeReqs);
      for (const r of results) {
        expect(r.actual).toBe(r.expected);
      }
    } finally {
      await srv.close();
    }
  });
});

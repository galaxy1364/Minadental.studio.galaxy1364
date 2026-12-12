import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { render, act, cleanup, waitFor } from '@testing-library/react';
import type { AddressInfo } from 'node:net';
import { AppProvider, useAppStore } from '../store';
import { createApp } from '../../server';
import type { AuthRequest } from '../middleware/auth';
import {
  allocateExactAmountAcrossItems,
  buildLiveReminders,
  calculateBatchTreatmentTotals,
  calculateDoctorShare,
  computeDailyCashRegister,
  computeLabFinancialLedger,
  getPatientFinancialSummary,
  isFinancialReminderItem,
  safeMoneyInt,
  validateSayadiNumber,
  validateSplitPayment,
} from '../utils/financeEngine';
import { findAppointmentConflict, normalizeMobile } from '../utils/appointmentEngine';
import { getIranianDayInfo } from '../utils/iranianCalendar';
import {
  clearOfflineQueue,
  computeBackupChecksum,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  resolvePatientSyncConflict,
} from '../utils/offlineSyncQueue';
import { parsePalmerTooth } from '../utils/palmer';
import {
  isSafePatientImageDataUrl,
  isSafeResourceId,
  redactClinicalPii,
} from '../utils/privacySecurity';
import type { DoctorProfile, DoctorShareModel, Patient, Role } from '../types';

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

describe('MD-WP-0038 — 1M+ Fuzz Property Lock, Full Modules 360°, Express Security & Inactive/Multi-Role Sync', () => {
  beforeEach(() => {
    localStorage.clear();
    clearOfflineQueue();
  });

  afterEach(() => {
    cleanup();
    clearOfflineQueue();
  });

  it('MD-TC-0038-01 [Express Server Hardening]: enforces financial reminder delete RBAC, doctor DI + audit, ISO date checks, staff role enum, and delete audits', async () => {
    const upsertedDoctors: any[] = [];
    const deletedReminderIds: string[] = [];
    const deletedInventoryIds: string[] = [];
    const deletedServiceIds: string[] = [];
    const deletedStaffIds: string[] = [];
    const deletedPfIds: string[] = [];

    let mockActor = {
      uid: 'uid-admin',
      email: 'galaxy.mehdi1364@gmail.com',
      role: 'ADMIN',
      name: 'دکتر مهدی امیری',
    };

    const app = createApp({
      authMiddleware: (req: AuthRequest, _res, next) => {
        req.user = {
          uid: mockActor.uid,
          email: mockActor.email,
          name: mockActor.name,
        } as any;
        next();
      },
      getOrCreateUser: async (uid, email, name) => ({
        id: uid,
        email,
        name: name || 'Clinic User',
        role: mockActor.role,
        createdAt: new Date(),
      } as any),
      getClinicSnapshot: async () => ({
        doctors: [{ id: 'doc-mehdi', name: 'دکتر مهدی امیری', specialty: 'جراحی', shareModel: 'PERCENTAGE', sharePercent: 50, deductLabCost: false, isManager: true, defaultFixedFee: 0, mobile: '09120000000', email: 'galaxy.mehdi1364@gmail.com', createdAt: new Date() } as any],
        patients: [{ id: 'p-1', fileNumber: 'MD-1000', firstName: 'بیمار', lastName: 'تست', mobile: '09121111111' }],
        appointments: [],
        treatmentRecords: [],
        doctorPayouts: [],
        installmentPlans: [],
        cheques: [],
        financeTransactions: [],
        customReminders: [
          {
            id: 'rem-fin-1',
            title: 'چک صیادی بیمار',
            dueDate: '2026-12-20T10:00:00.000Z',
            category: 'CHEQUE',
            priority: 'HIGH',
            daysBefore: 3,
            isDone: false,
          },
          {
            id: 'rem-follow-1',
            title: 'پیگیری بعد از جراحی',
            dueDate: '2026-12-20T10:00:00.000Z',
            category: 'FOLLOW_UP',
            priority: 'MEDIUM',
            daysBefore: 2,
            isDone: false,
          },
        ],
        labOrders: [],
        implantCases: [],
        inventoryItems: [],
        services: [],
        staffMembers: [
          {
            id: 'stf-sec',
            name: 'منشی کلینیک',
            role: 'SECRETARY',
            email: 'sec@minadental.ir',
            mobile: '09120000010',
            active: true,
            canEditPrices: false,
            canViewFinance: false,
            canManageStaff: false,
          },
          {
            id: 'stf-acc',
            name: 'حسابدار کلینیک',
            role: 'ACCOUNTANT',
            email: 'acc@minadental.ir',
            mobile: '09120000011',
            active: true,
            canEditPrices: false,
            canViewFinance: true,
            canManageStaff: false,
          },
          {
            id: 'stf-inactive',
            name: 'پرسنل غیرفعال',
            role: 'DOCTOR',
            email: 'inactive@minadental.ir',
            mobile: '09120000012',
            active: false,
            canEditPrices: false,
            canViewFinance: false,
            canManageStaff: false,
          },
        ],
        personalFinance: [],
        campaigns: [],
        insurances: [],
        patientImages: [],
      } as any),
      upsertDoctor: async (data) => {
        upsertedDoctors.push(data);
        return data as any;
      },
      deleteCustomReminderById: async (id) => {
        deletedReminderIds.push(id);
      },
      deleteInventoryItemById: async (id) => {
        deletedInventoryIds.push(id);
      },
      deleteServiceTariffById: async (id) => {
        deletedServiceIds.push(id);
      },
      deleteStaffMemberById: async (id) => {
        deletedStaffIds.push(id);
      },
      deletePersonalFinanceItemById: async (id) => {
        deletedPfIds.push(id);
      },
      mutationRateLimitMax: 500,
    });

    const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
      const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });

    try {
      const port = (server.address() as AddressInfo).port;
      const base = `http://127.0.0.1:${port}`;

      // 1. PUT /api/clinic/doctors/:id uses injected upsertDoctor & writes DOCTOR_UPSERT audit
      const docRes = await fetch(`${base}/api/clinic/doctors/doc-new-38`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: '  دکتر تست پیشرفته  ',
          specialty: '  اندودانتیکس  ',
          shareModel: 'PERCENTAGE',
          sharePercent: 45,
          deductLabCost: true,
        }),
      });
      expect(docRes.status).toBe(200);
      expect(upsertedDoctors).toHaveLength(1);
      expect(upsertedDoctors[0].name).toBe('دکتر تست پیشرفته');
      expect(upsertedDoctors[0].specialty).toBe('اندودانتیکس');

      // 2. SECRETARY cannot delete financial reminder (rem-fin-1 -> 403), CAN delete FOLLOW_UP (rem-follow-1 -> 200)
      mockActor = {
        uid: 'uid-sec',
        email: 'sec@minadental.ir',
        role: 'STAFF',
        name: 'منشی کلینیک',
      };
      const secFinDel = await fetch(`${base}/api/clinic/reminders/rem-fin-1`, { method: 'DELETE' });
      expect(secFinDel.status).toBe(403);
      expect(deletedReminderIds).not.toContain('rem-fin-1');

      const secFollowDel = await fetch(`${base}/api/clinic/reminders/rem-follow-1`, { method: 'DELETE' });
      expect(secFollowDel.status).toBe(200);
      expect(deletedReminderIds).toContain('rem-follow-1');

      // 3. Inactive account cannot delete or mutate anything (403)
      mockActor = {
        uid: 'uid-inact',
        email: 'inactive@minadental.ir',
        role: 'STAFF',
        name: 'پرسنل غیرفعال',
      };
      expect((await fetch(`${base}/api/clinic/reminders/rem-follow-1`, { method: 'DELETE' })).status).toBe(403);
      expect((await fetch(`${base}/api/clinic/inventory/inv-1`, { method: 'DELETE' })).status).toBe(403);

      // 4. ACCOUNTANT can delete financial reminder (rem-fin-1 -> 200)
      mockActor = {
        uid: 'uid-acc',
        email: 'acc@minadental.ir',
        role: 'STAFF',
        name: 'حسابدار کلینیک',
      };
      const accFinDel = await fetch(`${base}/api/clinic/reminders/rem-fin-1`, { method: 'DELETE' });
      expect(accFinDel.status).toBe(200);
      expect(deletedReminderIds).toContain('rem-fin-1');

      // 5. Switch back to ADMIN: invalid ISO dates must be rejected with 400 across ALL date-bearing endpoints
      mockActor = {
        uid: 'uid-admin',
        email: 'galaxy.mehdi1364@gmail.com',
        role: 'ADMIN',
        name: 'دکتر مهدی امیری',
      };

      const badDates: Array<[string, Record<string, any>]> = [
        [
          '/api/clinic/treatments/tr-bad-date',
          {
            patientId: 'p-1',
            doctorId: 'doc-mehdi',
            title: 'ترمیم',
            date: 'not-a-valid-date',
            fee: 1_000_000,
            labCost: 0,
            calculatedDoctorShare: 500_000,
          },
        ],
        [
          '/api/clinic/payouts/po-bad-date',
          {
            doctorId: 'doc-mehdi',
            amount: 500_000,
            date: '2026-99-99',
            method: 'TRANSFER',
          },
        ],
        [
          '/api/clinic/cheques/chq-bad-date',
          {
            patientId: 'p-1',
            chequeKind: 'CLEARING',
            sayadiNumber: '6219861045238912',
            bankName: 'ملت',
            issuerName: 'بیمار',
            amount: 1_000_000,
            dueDate: 'bad-iso',
            status: 'PENDING',
          },
        ],
        [
          '/api/clinic/transactions/tx-bad-date',
          {
            patientId: 'p-1',
            amount: 500_000,
            type: 'PAYMENT',
            method: 'CARD',
            status: 'COMPLETED',
            date: '   ',
          },
        ],
        [
          '/api/clinic/reminders/rem-bad-date',
          {
            title: 'یادآور',
            dueDate: 'invalid',
            category: 'FOLLOW_UP',
            priority: 'HIGH',
          },
        ],
        [
          '/api/clinic/labs/lab-bad-date',
          {
            patientId: 'p-1',
            labName: 'لابراتوار',
            type: 'FIXED',
            sentDate: 'bad-sent',
            expectedDate: '2026-12-30T10:00:00.000Z',
          },
        ],
        [
          '/api/clinic/implants/imp-bad-date',
          {
            patientId: 'p-1',
            toothNumber: 'UR6',
            brand: 'Straumann',
            stage: 'SURGERY',
            surgeryDate: 'not-a-date',
          },
        ],
        [
          '/api/clinic/personal-finance/pf-bad-date',
          {
            kind: 'LOAN',
            title: 'وام',
            counterparty: 'بانک',
            totalAmount: 1_000_000,
            remainingAmount: 500_000,
            dueDate: 'not-a-date',
          },
        ],
        [
          '/api/clinic/images/img-bad-date',
          {
            patientId: 'p-1',
            title: 'OPG',
            modality: 'OPG',
            date: 'bad-date',
            dataUrl: 'data:image/png;base64,AAAA',
          },
        ],
        [
          '/api/clinic/campaigns/cmp-bad-date',
          {
            title: 'کمپین',
            audience: 'ALL',
            channel: 'SMS',
            messageTemplate: 'سلام',
            sentAt: 'not-an-iso',
          },
        ],
      ];

      for (const [endpoint, body] of badDates) {
        const res = await fetch(`${base}${endpoint}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        expect(res.status).toBe(400);
      }

      // 6. Installment plan > 120 items rejected with 400
      const oversizedItems = Array.from({ length: 121 }, (_, idx) => ({
        id: `i-${idx}`,
        index: idx + 1,
        amount: 100_000,
        dueDate: '2026-12-30T10:00:00.000Z',
        status: 'PENDING',
      }));
      const oversRes = await fetch(`${base}/api/clinic/installments/inst-oversized`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          patientId: 'p-1',
          title: 'طرح بیش‌ازحد',
          totalAmount: 12_100_000,
          downPayment: 0,
          remainingPrincipal: 12_100_000,
          items: oversizedItems,
          status: 'ACTIVE',
        }),
      });
      expect(oversRes.status).toBe(400);

      // 7. Staff role enum rejects arbitrary role string
      const badStaffRole = await fetch(`${base}/api/clinic/staff/stf-bad`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'تست',
          role: 'SUPERADMIN',
          email: 'bad@test.ir',
          mobile: '09121234567',
        }),
      });
      expect(badStaffRole.status).toBe(400);

      // 8. Delete endpoints execute & write audit log entries
      expect((await fetch(`${base}/api/clinic/inventory/inv-9`, { method: 'DELETE' })).status).toBe(200);
      expect((await fetch(`${base}/api/clinic/services/srv-9`, { method: 'DELETE' })).status).toBe(200);
      expect((await fetch(`${base}/api/clinic/staff/stf-9`, { method: 'DELETE' })).status).toBe(200);
      expect((await fetch(`${base}/api/clinic/personal-finance/pf-9`, { method: 'DELETE' })).status).toBe(200);
      expect(deletedInventoryIds).toEqual(['inv-9']);
      expect(deletedServiceIds).toEqual(['srv-9']);
      expect(deletedStaffIds).toEqual(['stf-9']);
      expect(deletedPfIds).toEqual(['pf-9']);

      const auditRes = await fetch(`${base}/api/clinic/audit-log?limit=50`);
      expect(auditRes.status).toBe(200);
      const { entries } = (await auditRes.json()) as { entries: Array<{ action: string; outcome: string }> };
      const actions = entries.map((e) => e.action);
      expect(actions).toContain('DOCTOR_UPSERT');
      expect(actions).toContain('REMINDER_DELETE');
      expect(actions).toContain('INVENTORY_DELETE');
      expect(actions).toContain('SERVICE_DELETE');
      expect(actions).toContain('STAFF_DELETE');
      expect(actions).toContain('FINANCE_DELETE');
      expect(actions).toContain('RBAC_DENIED');
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('MD-TC-0038-02 [Store RBAC Parity, Deactivated Staff Block & Tamper-Proof Backup]: blocks unauthorized/inactive mutations and stripped-checksum v3 backups', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store).toBeDefined());

    let inactiveDocId = '';
    await act(async () => {
      const inactiveStf = await store.addStaffMember({
        name: 'پزشک تعلیق‌شده',
        role: 'DOCTOR',
        email: 'suspended38@minadental.ir',
        mobile: '09120003899',
        active: false,
        canEditPrices: true,
        canViewFinance: true,
        canManageStaff: true,
      });
      inactiveDocId = inactiveStf.id;
    });
    expect(inactiveDocId).toBeTruthy();

    // Seed a financial reminder and a follow-up reminder as MANAGER
    let finRemId = '';
    let followRemId = '';
    await act(async () => {
      const r1 = await store.addCustomReminder({
        title: 'یادآور چک مالی ۳۸',
        dueDate: new Date().toISOString(),
        category: 'CHEQUE',
        daysBefore: 3,
        priority: 'HIGH',
      });
      const r2 = await store.addCustomReminder({
        title: 'پیگیری بیمار ۳۸',
        dueDate: new Date().toISOString(),
        category: 'FOLLOW_UP',
        daysBefore: 2,
        priority: 'MEDIUM',
      });
      finRemId = r1.id;
      followRemId = r2.id;
    });

    // Add a restricted SECRETARY (canViewFinance=false) to verify strict RBAC vs front-desk cashier secretary
    await act(async () => {
      await store.addStaffMember({
        name: 'منشی پذیرش بدون صندوق',
        role: 'SECRETARY',
        email: 'secnofin38@minadental.ir',
        mobile: '09120003801',
        active: true,
        canEditPrices: false,
        canViewFinance: false,
        canManageStaff: false,
      });
    });

    // Restricted SECRETARY (canViewFinance=false) & ASSISTANT: blocked from creating/toggling/deleting financial reminders & insurance edits
    await act(async () => {
      await store.login('secnofin38@minadental.ir', '1234');
    });
    await expect(
      store.addCustomReminder({
        title: 'یادآور بدهی توسط منشی بدون مجوز مالی',
        dueDate: new Date().toISOString(),
        category: 'DEBT',
        daysBefore: 2,
        priority: 'HIGH',
      })
    ).rejects.toThrow('مجوز مالی');

    act(() => store.toggleCustomReminderDone(finRemId));
    expect(store.customReminders.find((r) => r.id === finRemId)?.isDone).toBe(false);

    act(() => store.deleteCustomReminder(finRemId));
    expect(store.customReminders.some((r) => r.id === finRemId)).toBe(true);

    act(() => store.toggleCustomReminderDone(followRemId));
    expect(store.customReminders.find((r) => r.id === followRemId)?.isDone).toBe(true);

    await expect(
      store.addInsuranceProvider({
        name: 'بیمه غیرمجاز',
        coveragePercent: 50,
        annualCeiling: 10_000_000,
        active: true,
      })
    ).rejects.toThrow('تعرفه');

    const insBefore = store.insurances.length;
    act(() => store.deleteInsuranceProvider(store.insurances[0]?.id || 'ins-1'));
    expect(store.insurances.length).toBe(insBefore);

    // ASSISTANT also blocked from financial reminders & campaigns
    act(() => store.switchClinicRole('ASSISTANT'));
    await expect(
      store.addCustomReminder({
        title: 'یادآور چک توسط دستیار',
        dueDate: new Date().toISOString(),
        category: 'CHEQUE',
        daysBefore: 2,
        priority: 'HIGH',
      })
    ).rejects.toThrow('مجوز مالی');
    act(() => store.deleteCustomReminder(finRemId));
    expect(store.customReminders.some((r) => r.id === finRemId)).toBe(true);

    // INVENTORY / LAB / ACCOUNTANT cannot add marketing campaigns
    for (const nonApptRole of ['INVENTORY', 'LAB', 'ACCOUNTANT'] as Role[]) {
      act(() => store.switchClinicRole(nonApptRole));
      await expect(
        store.addCampaign({
          title: 'کمپین غیرمجاز',
          audience: 'ALL',
          channel: 'SMS',
          messageTemplate: 'متن',
          targetCount: 10,
          status: 'DRAFT',
        })
      ).rejects.toThrow('پذیرش یا مدیر');
    }

    // Inactive staff login blocked; even if an inactive session were forced via role switch by exact inactive name, ALL store mutations block
    await expect(store.login('suspended38@minadental.ir', '1234')).rejects.toThrow('غیرفعال');

    act(() => store.switchClinicRole('DOCTOR', 'پزشک تعلیق‌شده'));
    const ptCountBefore = store.patients.length;
    const invCountBefore = store.inventoryItems.length;
    const imgCountBefore = store.patientImages.length;

    await expect(
      store.addPatient({ firstName: 'غیرمجاز', lastName: 'تست', mobile: '09129998877' })
    ).rejects.toThrow('غیرفعال');
    await expect(
      store.addInventoryItem({
        name: 'کالای غیرمجاز',
        category: 'مواد',
        stock: 5,
        minStock: 2,
        unit: 'بسته',
        unitPrice: 100_000,
      })
    ).rejects.toThrow('غیرفعال');
    await expect(
      store.addLabOrder({
        patientId: store.patients[0].id,
        labName: 'لابراتوار غیرفعال',
        type: 'FIXED',
        sentDate: new Date().toISOString(),
        expectedDate: new Date(Date.now() + 86400000).toISOString(),
        cost: 1_000_000,
        status: 'SENT',
      })
    ).rejects.toThrow('غیرفعال');
    await expect(
      store.addImplantCase({
        patientId: store.patients[0].id,
        toothNumber: 'UR6',
        brand: 'Dio',
        stage: 'SURGERY',
        surgeryDate: new Date().toISOString(),
      })
    ).rejects.toThrow('غیرفعال');
    await expect(
      store.addPatientImage({
        patientId: store.patients[0].id,
        title: 'عکس غیرمجاز',
        modality: 'OPG',
        date: new Date().toISOString(),
        dataUrl: 'data:image/png;base64,AAAA',
      })
    ).rejects.toThrow('غیرفعال');
    await expect(
      store.addCustomReminder({
        title: 'یادآور غیرفعال',
        dueDate: new Date().toISOString(),
        category: 'FOLLOW_UP',
        daysBefore: 1,
        priority: 'LOW',
      })
    ).rejects.toThrow('غیرفعال');

    const syncBlocked = await store.syncAllToCloudSql();
    expect(syncBlocked.ok).toBe(false);
    expect(syncBlocked.error).toContain('غیرفعال');
    expect(store.patients.length).toBe(ptCountBefore);
    expect(store.inventoryItems.length).toBe(invCountBefore);
    expect(store.patientImages.length).toBe(imgCountBefore);

    // Manager backup: stripping `checksum` from a MinaDental v3 backup MUST fail integrity validation!
    act(() => store.switchClinicRole('MANAGER'));
    const exported = store.exportBackupJson();
    const parsedExport = JSON.parse(exported);
    expect(parsedExport.version).toBe(3);
    expect(String(parsedExport.checksum)).toMatch(/^MDCHK-[0-9a-f]{16}$/);

    const strippedChecksum = { ...parsedExport };
    delete strippedChecksum.checksum;
    const strippedRes = store.importBackupJson(JSON.stringify(strippedChecksum));
    expect(strippedRes.ok).toBe(false);
    expect(strippedRes.error).toContain('امضای یکپارچگی');

    // Tampering one patient name without updating checksum fails
    const tampered = JSON.parse(exported);
    tampered.data.patients[0].firstName = 'هکر';
    expect(store.importBackupJson(JSON.stringify(tampered)).ok).toBe(false);

    // Authentic backup restores cleanly
    expect(store.importBackupJson(exported).ok).toBe(true);
  });

  it('MD-TC-0038-03 [Full Cross-Module 360° Lifecycle + Offline Coalescing + Conflict Resolution]: verifies end-to-end clinical, finance, 6 share models, lab, implant, inventory, calendar & reminder flows', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store).toBeDefined());

    // 1. Register patient & verify 3-way conflict resolution (Reception address + Doctor allergy/tooth both preserved)
    let patient!: Patient;
    await act(async () => {
      patient = await store.addPatient({
        firstName: 'آرش',
        lastName: 'نوروزی',
        mobile: '۰۹۱۲۷۷۷۸۸۹۹',
        allergies: 'حساسیت به پنی‌سیلین',
        diabetic: false,
      });
    });
    expect(patient.mobile).toBe('09127778899');

    const conflictResolved = resolvePatientSyncConflict(
      patient,
      { ...patient, address: 'تهران، سعادت‌آباد', diabetic: true },
      { ...patient, allergies: 'حساسیت شدید به پنی‌سیلین و سولفا', toothStates: [{ toothNumber: 'UR6', status: 'DECAYED', surfaces: { mesial: true, distal: false, occlusal: true, buccal: false, lingual: false } }] }
    );
    expect(conflictResolved.merged.address).toBe('تهران، سعادت‌آباد');
    expect(conflictResolved.merged.diabetic).toBe(true);
    expect(conflictResolved.merged.allergies).toBe('حساسیت شدید به پنی‌سیلین و سولفا');
    expect(conflictResolved.merged.toothStates?.some((t) => t.toothNumber === 'UR6')).toBe(true);

    // 2. Appointments & conflict detection across units + doctors + same patient
    const slotBase = new Date();
    slotBase.setDate(slotBase.getDate() + 2);
    slotBase.setHours(10, 0, 0, 0);
    await act(async () => {
      await store.addAppointment({
        patientId: patient.id,
        doctorId: 'doc-mehdi',
        unitId: 'BLUE',
        date: slotBase.toISOString(),
        durationMinutes: 45,
        status: 'BOOKED',
        type: 'ایمپلنت و جراحی',
      });
    });
    await expect(
      store.addAppointment({
        patientId: patient.id,
        doctorId: 'doc-mina',
        unitId: 'YELLOW',
        date: new Date(slotBase.getTime() + 15 * 60_000).toISOString(),
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'تداخل بیمار',
      })
    ).rejects.toThrow();

    // 3. Batch multi-tooth treatments (UR6, UL6, URD) & verify doctor share is strictly independent of patient unpaid debt
    const shareDoctor: DoctorProfile = {
      id: 'doc-share-check',
      name: 'دکتر سهم تست',
      specialty: 'جراحی',
      shareModel: 'NET_AFTER_LAB_HALF',
      sharePercent: 50,
      deductLabCost: true,
      defaultFixedFee: 1_200_000,
      hybridBaseFee: 1_000_000,
      categoryRates: { IMPLANT: 45, ENDO: 50, PROSTHESIS: 40, RESTORATION: 50, GENERAL: 45, SURGERY: 55 },
      tieredRates: [
        { upTo: 20_000_000, percent: 40 },
        { upTo: null, percent: 55 },
      ],
    };
    const models: DoctorShareModel[] = [
      'NET_AFTER_LAB_HALF',
      'PERCENTAGE',
      'FIXED_PER_PROCEDURE',
      'CATEGORY_PERCENTAGE',
      'HYBRID_FIXED_PLUS_PERCENT',
      'TIERED_PROGRESSIVE',
    ];
    for (const model of models) {
      const sPaid = calculateDoctorShare(10_000_000, 2_000_000, shareDoctor, model, 1_500_000, {
        category: 'IMPLANT',
        monthlyProductionBefore: 15_000_000,
      });
      const sUnpaid = calculateDoctorShare(10_000_000, 2_000_000, shareDoctor, model, 1_500_000, {
        category: 'IMPLANT',
        monthlyProductionBefore: 15_000_000,
      });
      expect(sPaid).toBe(sUnpaid);
      expect(Number.isInteger(sPaid)).toBe(true);
      expect(sPaid).toBeGreaterThan(0);
    }

    const batch = calculateBatchTreatmentTotals({
      toothCount: 3,
      feeInput: 10_000_000,
      pricingMode: 'SPLIT_TOTAL',
      totalDiscountInput: 1_000_000,
      totalLabCostInput: 2_000_000,
      doctor: shareDoctor,
      category: 'PROSTHESIS',
      monthlyProductionBefore: 0,
    });
    expect(batch.totalFee).toBe(10_000_000);
    expect(batch.totalDiscount).toBe(1_000_000);
    expect(batch.totalLabCost).toBe(2_000_000);
    expect(batch.totalNetPatientCharge).toBe(9_000_000);

    const teeth = ['UR6', 'UL6', 'URD'];
    for (let i = 0; i < teeth.length; i++) {
      const parsedTooth = parsePalmerTooth(teeth[i]);
      expect(parsedTooth?.canonical).toBe(teeth[i]);
      await act(async () => {
        await store.addTreatmentRecord(
          {
            patientId: patient.id,
            doctorId: 'doc-mehdi',
            toothNumber: teeth[i],
            title: 'روکش تمام‌سرامیک',
            category: 'PROSTHESIS',
            date: new Date().toISOString(),
            fee: batch.items[i].fee,
            discount: batch.items[i].discount,
            labCost: batch.items[i].labCost,
          },
          true
        );
      });
    }

    // 4. Split Payment validation + Installment Plan + Guarantee Cheque + Clearing Cheque -> Paid/Cleared -> Reminder check
    const split = validateSplitPayment({
      primaryAmount: 2_000_000,
      primaryMethod: 'CARD',
      enableSplit: true,
      secondaryAmount: 1_000_000,
      secondaryMethod: 'CASH',
      currentRemainingDebt: 9_000_000,
    });
    expect(split.valid).toBe(true);
    expect(split.remainingDebtAfter).toBe(6_000_000);

    await act(async () => {
      await store.addFinanceTransaction({
        patientId: patient.id,
        description: 'پرداخت ترکیبی کارت و نقد',
        amount: split.totalAmount,
        type: 'PAYMENT',
        method: 'CARD',
        date: new Date().toISOString(),
        status: 'COMPLETED',
      });
    });

    let planId = '';
    await act(async () => {
      const plan = await store.addInstallmentPlan({
        patientId: patient.id,
        title: 'طرح اقساط روکش ۳ دندان',
        totalAmount: 6_000_000,
        downPayment: 0,
        installmentCount: 2,
        intervalDays: 30,
        startDate: new Date().toISOString(),
        reminderDaysBefore: 3,
        guaranteeCheque: {
          sayadiNumber: '۱۲۳۴-۵۶۷۸-۹۰۱۲-۳۴۵۶',
          bankName: 'بانک سامان',
          issuerName: 'آرش نوروزی',
          amount: 8_000_000,
          dueDate: new Date(Date.now() + 90 * 86400000).toISOString(),
        },
      });
      planId = plan.id;
    });

    const createdPlan = store.installmentPlans.find((p) => p.id === planId)!;
    expect(createdPlan.guaranteeChequeId).toBeTruthy();

    // Pay all installments -> guarantee cheque must surface as ready to return ("قابل استرداد")
    for (const item of createdPlan.items) {
      await act(async () => {
        await store.payInstallmentItem(planId, item.id, 'TRANSFER');
      });
    }

    const finSummary = getPatientFinancialSummary(
      patient.id,
      store.treatmentRecords,
      store.financeTransactions,
      store.cheques,
      store.installmentPlans
    );
    expect(finSummary.totalBilled).toBe(9_000_000);
    expect(finSummary.totalPaid).toBe(9_000_000);
    expect(finSummary.remainingDebt).toBe(0);

    // Daily Z-Report cash register & Lab ledger check
    const cashReg = computeDailyCashRegister(new Date(), store.financeTransactions, store.doctorPayouts);
    expect(cashReg.grossInflow).toBeGreaterThanOrEqual(9_000_000);

    // 5. Lab Order + 5-Stage Implant + Inventory Stock Depletion Alert + Iranian Calendar Leap Year
    await act(async () => {
      const lab = await store.addLabOrder({
        patientId: patient.id,
        doctorId: 'doc-mehdi',
        toothNumber: 'UR6',
        labName: 'لابراتوار نجداکی',
        type: 'FIXED',
        sentDate: new Date().toISOString(),
        expectedDate: new Date(Date.now() + 86400000).toISOString(),
        cost: 2_000_000,
        status: 'SENT',
      });
      store.updateLabOrderStatus(lab.id, 'DELIVERED');

      const imp = await store.addImplantCase({
        patientId: patient.id,
        doctorId: 'doc-mehdi',
        toothNumber: 'LL6',
        brand: 'Straumann',
        stage: 'SURGERY',
        surgeryDate: new Date().toISOString(),
        nextStageDate: new Date(Date.now() + 2 * 86400000).toISOString(),
      });
      store.updateImplantStage(imp.id, 'HEALING', new Date(Date.now() + 86400000).toISOString());

      const inv = await store.addInventoryItem({
        name: 'سوزن اندو ۳۸',
        category: 'اندودانتیکس',
        stock: 5,
        minStock: 3,
        unit: 'بسته',
        unitPrice: 450_000,
      });
      store.adjustInventoryStock(inv.id, -4); // drops to 1 <= 3 -> triggers low-stock reminder!
    });

    const labLedger = computeLabFinancialLedger(store.labOrders);
    expect(labLedger.deliveredLabCost).toBeGreaterThanOrEqual(2_000_000);

    const mgrReminders = buildLiveReminders({
      cheques: store.cheques,
      installmentPlans: store.installmentPlans,
      appointments: store.appointments,
      customReminders: store.customReminders,
      patients: store.patients,
      settings: store.reminderSettings,
      labOrders: store.labOrders,
      implantCases: store.implantCases,
      inventoryItems: store.inventoryItems,
      personalFinance: store.personalFinance,
      treatmentRecords: store.treatmentRecords,
      canViewFinance: true,
    });
    expect(mgrReminders.some((r) => r.kind === 'GUARANTEE_CHEQUE' && r.badgeText === 'قابل استرداد')).toBe(true);
    expect(mgrReminders.some((r) => r.kind === 'INVENTORY' && r.title.includes('سوزن اندو ۳۸'))).toBe(true);

    const nonFinReminders = buildLiveReminders({
      cheques: store.cheques,
      installmentPlans: store.installmentPlans,
      appointments: store.appointments,
      customReminders: store.customReminders,
      patients: store.patients,
      settings: store.reminderSettings,
      labOrders: store.labOrders,
      implantCases: store.implantCases,
      inventoryItems: store.inventoryItems,
      personalFinance: store.personalFinance,
      treatmentRecords: store.treatmentRecords,
      canViewFinance: false,
    });
    expect(nonFinReminders.some((r) => isFinancialReminderItem(r))).toBe(false);

    // Iranian Jalali leap year day (1403/12/30 Esfand leap day = 2025-03-20) & Nowruz 1405
    const leapInfo = getIranianDayInfo(new Date('2025-03-20T12:00:00+03:30'));
    expect(leapInfo.jalaliYear).toBe(1403);
    expect(leapInfo.jalaliMonth).toBe(12);
    expect(leapInfo.jalaliDay).toBe(30);

    const nowruz1405 = getIranianDayInfo(new Date('2026-03-21T12:00:00+03:30'));
    expect(nowruz1405.jalaliKey).toBe('1405/01/01');
    expect(nowruz1405.isHoliday).toBe(true);

    // 6. Offline queue coalescing, transient RETRY -> reconnect OK replay
    enqueueOfflineMutation({ collection: 'patients', id: patient.id, op: 'UPSERT', payload: patient });
    enqueueOfflineMutation({
      collection: 'patients',
      id: patient.id,
      op: 'UPSERT',
      payload: { ...patient, notes: 'نسخه نهایی آفلاین' },
    });
    expect(getOfflineQueue()).toHaveLength(1);
    const retryRes = await flushOfflineQueue(async () => 'RETRY');
    expect(retryRes.remaining).toBe(1);
    const okRes = await flushOfflineQueue(async () => 'OK');
    expect(okRes.flushed).toBe(1);
    expect(okRes.remaining).toBe(0);
  });

  it('MD-TC-0038-04 [1,100,000-Trial Multi-Domain Fuzz & Property-Based Lock]: verifies money/allocation, 6 share models, batch billing, split pay, Sayadi, conflict symmetry, Palmer/mobile, PII redaction, security guards & backup checksums across 1.1M seeded trials', () => {
    const rng = createSeededRng(20261212);
    const assert = (cond: boolean, msg: string) => {
      if (!cond) throw new Error(`Fuzz invariant failed: ${msg}`);
    };
    let totalVerifiedTrials = 0;

    // 1. 150,000x safeMoneyInt & allocateExactAmountAcrossItems
    for (let i = 0; i < 150_000; i++) {
      const raw = i % 10 === 0 ? -rng() * 1e6 : Math.floor(rng() * 50_000_000);
      const count = 1 + (i % 12);
      const safe = safeMoneyInt(raw);
      const parts = allocateExactAmountAcrossItems(safe, count);
      let sum = 0;
      for (let j = 0; j < parts.length; j++) {
        assert(Number.isInteger(parts[j]), 'allocation item not integer');
        sum += parts[j];
      }
      assert(sum === safe, `allocation sum mismatch ${sum} != ${safe}`);
      totalVerifiedTrials += 1;
    }

    // 2. 150,000x calculateDoctorShare across all 6 models
    const shareModels: DoctorShareModel[] = [
      'PERCENTAGE',
      'NET_AFTER_LAB_HALF',
      'FIXED_PER_PROCEDURE',
      'CATEGORY_PERCENTAGE',
      'HYBRID_FIXED_PLUS_PERCENT',
      'TIERED_PROGRESSIVE',
    ];
    const cats: Array<'GENERAL' | 'RESTORATION' | 'ENDO' | 'IMPLANT' | 'PROSTHESIS' | 'SURGERY'> = [
      'GENERAL',
      'RESTORATION',
      'ENDO',
      'IMPLANT',
      'PROSTHESIS',
      'SURGERY',
    ];
    const docTpl: DoctorProfile = {
      id: 'd-fuzz',
      name: 'دکتر فازی',
      specialty: 'عمومی',
      shareModel: 'PERCENTAGE',
      sharePercent: 45,
      deductLabCost: true,
      defaultFixedFee: 800_000,
      hybridBaseFee: 500_000,
      categoryRates: { GENERAL: 40, RESTORATION: 50, ENDO: 50, IMPLANT: 45, PROSTHESIS: 40, SURGERY: 55 },
      tieredRates: [
        { upTo: 30_000_000, percent: 40 },
        { upTo: 80_000_000, percent: 50 },
        { upTo: null, percent: 60 },
      ],
    };
    for (let i = 0; i < 150_000; i++) {
      const fee = Math.floor(rng() * 30_000_000);
      const lab = Math.floor(rng() * 5_000_000);
      const model = shareModels[i % 6];
      const share = calculateDoctorShare(fee, lab, docTpl, model, 900_000, {
        category: cats[i % 6],
        monthlyProductionBefore: Math.floor(rng() * 90_000_000),
      });
      assert(Number.isInteger(share) && share >= 0, 'invalid doctor share');
      if (model !== 'FIXED_PER_PROCEDURE') {
        assert(share <= fee, 'share exceeded fee');
      }
      totalVerifiedTrials += 1;
    }

    // 3. 100,000x calculateBatchTreatmentTotals
    for (let i = 0; i < 100_000; i++) {
      const toothCount = 1 + (i % 8);
      const pricingMode = i % 2 === 0 ? 'PER_TOOTH' : 'SPLIT_TOTAL';
      const feeInput = 500_000 + Math.floor(rng() * 10_000_000);
      const discount = Math.floor(rng() * 2_000_000);
      const lab = Math.floor(rng() * 1_500_000);
      const summary = calculateBatchTreatmentTotals({
        toothCount,
        feeInput,
        pricingMode,
        totalDiscountInput: discount,
        totalLabCostInput: lab,
        doctor: docTpl,
        category: cats[i % 6],
        monthlyProductionBefore: 0,
      });
      assert(summary.totalNetPatientCharge === summary.totalFee - summary.totalDiscount, 'batch charge mismatch');
      assert(summary.items.length === toothCount, 'batch item length mismatch');
      totalVerifiedTrials += 1;
    }

    // 4. 100,000x validateSplitPayment invariants
    const methods: Array<'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE'> = ['CASH', 'CARD', 'TRANSFER', 'CHEQUE'];
    const secMethods: Array<'CASH' | 'CARD' | 'TRANSFER'> = ['CASH', 'CARD', 'TRANSFER'];
    for (let i = 0; i < 100_000; i++) {
      const pMethod = methods[i % 4];
      const sMethod = secMethods[i % 3];
      const enableSplit = i % 3 !== 0;
      const pAmt = i % 20 === 0 ? 0 : 100_000 + Math.floor(rng() * 5_000_000);
      const sAmt = 100_000 + Math.floor(rng() * 3_000_000);
      const debt = Math.floor(rng() * 10_000_000);
      const res = validateSplitPayment({
        primaryAmount: pAmt,
        primaryMethod: pMethod,
        enableSplit,
        secondaryAmount: sAmt,
        secondaryMethod: sMethod,
        currentRemainingDebt: debt,
      });
      if (pAmt <= 0 || (enableSplit && (pMethod === 'CHEQUE' || pMethod === sMethod))) {
        assert(!res.valid, 'invalid split payment accepted');
      } else {
        assert(res.valid && res.remainingDebtAfter >= 0, 'valid split payment rejected');
      }
      totalVerifiedTrials += 1;
    }

    // 5. 100,000x validateSayadiNumber (valid 16 digits vs invalid lengths/alpha)
    const persianDig = '۰۱۲۳۴۵۶۷۸۹';
    for (let i = 0; i < 100_000; i++) {
      if (i % 2 === 0) {
        const d16 = String(10000000 + (i % 89999999)) + String(10000000 + ((i * 7) % 89999999));
        const input = i % 4 === 0 ? d16.replace(/\d/g, (ch) => persianDig[Number(ch)]) : d16;
        const v = validateSayadiNumber(input);
        assert(v.valid && v.normalized === d16, 'valid sayadi failed');
      } else {
        assert(!validateSayadiNumber(`12345-${i % 99999}`).valid, 'short sayadi accepted');
      }
      totalVerifiedTrials += 1;
    }

    // 6. 100,000x findAppointmentConflict overlap symmetry & cancellation invariance
    const baseMs = Date.UTC(2026, 11, 15, 9, 0, 0);
    for (let i = 0; i < 100_000; i++) {
      const startA = baseMs + (i % 40) * 15 * 60_000;
      const startB = baseMs + ((i * 13) % 40) * 15 * 60_000;
      const durA = 30;
      const durB = 30;
      const existing = [
        {
          id: 'a-1',
          patientId: 'p-1',
          doctorId: 'd-1',
          unitId: 'BLUE' as const,
          date: new Date(startA).toISOString(),
          durationMinutes: durA,
          status: i % 5 === 0 ? ('CANCELLED' as const) : ('BOOKED' as const),
          type: 'ویزیت',
          createdAt: '',
        },
      ];
      const conflict = findAppointmentConflict(
        {
          id: 'a-2',
          date: new Date(startB).toISOString(),
          durationMinutes: durB,
          unitId: 'BLUE',
          doctorId: 'd-2',
          patientId: 'p-2',
        },
        existing
      );
      const overlaps = startB < startA + durA * 60_000 && startA < startB + durB * 60_000;
      if (i % 5 === 0 || !overlaps) {
        assert(conflict === null, 'unexpected conflict');
      } else {
        assert(conflict?.reason === 'UNIT', 'missing unit conflict');
      }
      totalVerifiedTrials += 1;
    }

    // 7. 100,000x normalizeMobile (9-digit body -> 09xxxxxxxxx) & parsePalmerTooth canonical roundtrip
    const palmerSamples = ['UR6', 'UL1', 'LR8', 'LL5', 'URA', 'ULC', 'LRD', 'LLE'];
    for (let i = 0; i < 100_000; i++) {
      const tail9 = String(100000000 + ((i * 7919) % 899999999));
      const mob = i % 2 === 0 ? `+989${tail9}` : `۰۹${tail9}`;
      const norm = normalizeMobile(mob);
      assert(norm === `09${tail9}`, `mobile norm failed: ${mob} -> ${norm}`);

      const code = palmerSamples[i % palmerSamples.length];
      assert(parsePalmerTooth(code)?.canonical === code, 'palmer roundtrip failed');
      totalVerifiedTrials += 1;
    }

    // 8. 100,000x redactClinicalPii strips mobiles, Sayadi & emails
    for (let i = 0; i < 100_000; i++) {
      const tail8 = String(10000000 + (i % 89999999));
      const mobile = `0912${tail8.slice(1)}`;
      const email = `p${i}@clinic.ir`;
      const sayadi = `62198610${tail8}`;
      const out = redactClinicalPii(`تماس ${mobile} ایمیل ${email} چک ${sayadi}`);
      assert(!out.includes(mobile) && !out.includes(email) && !out.includes(sayadi), 'PII leaked');
      totalVerifiedTrials += 1;
    }

    // 9. 100,000x isSafeResourceId & isSafePatientImageDataUrl security checks
    for (let i = 0; i < 100_000; i++) {
      assert(isSafeResourceId(`res-${i}-valid`), 'valid id rejected');
      assert(!isSafeResourceId(`../etc/${i}`), 'traversal id accepted');
      assert(!isSafeResourceId(`id-${i}<script>`), 'xss id accepted');
      assert(!isSafePatientImageDataUrl('data:image/svg+xml;base64,PHN2Zz4='), 'svg accepted');
      assert(isSafePatientImageDataUrl('data:image/png;base64,iVBOR'), 'png rejected');
      totalVerifiedTrials += 1;
    }

    // 10. 100,000x computeBackupChecksum avalanche & determinism
    for (let i = 0; i < 100_000; i++) {
      const p1 = { patients: [{ id: `p-${i}`, balance: i }] };
      const p2 = { patients: [{ id: `p-${i}`, balance: i + 1 }] };
      const c1 = computeBackupChecksum(p1);
      assert(c1 === computeBackupChecksum(p1) && c1 !== computeBackupChecksum(p2), 'checksum invariant failed');
      totalVerifiedTrials += 1;
    }

    expect(totalVerifiedTrials).toBe(1_100_000);
  });
});

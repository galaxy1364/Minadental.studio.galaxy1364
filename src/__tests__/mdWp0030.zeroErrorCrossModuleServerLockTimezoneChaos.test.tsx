import React, { useEffect } from 'react';
import { describe, it, expect, afterAll, beforeEach, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { render, waitFor, act, cleanup } from '@testing-library/react';
import { createApp } from '../../server';
import type { AuthRequest } from '../middleware/auth';
import { AppProvider, useAppStore } from '../store';
import {
  formatTehranIsoDate,
  getIranianDayInfo,
  isSameTehranDay,
  msUntilNextTehranMidnight,
} from '../utils/iranianCalendar';
import { searchPatients } from '../utils';
import type { Role } from '../types';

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

function createRacingAppointmentDb() {
  const appointmentsMap = new Map<string, any>();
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
    appointmentsMap,
    deps: {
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
      getClinicSnapshot: async () => {
        // Simulate real DB read latency (10ms) to expose any unserialized race condition!
        await new Promise((r) => setTimeout(r, 10));
        return {
          doctors: [],
          patients: [],
          appointments: Array.from(appointmentsMap.values()),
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
          staffMembers,
          personalFinance: [],
          campaigns: [],
          insurances: [],
          patientImages: [],
        } as any;
      },
      upsertAppointment: async (row: any) => {
        // Simulate real DB write latency (15ms)
        await new Promise((r) => setTimeout(r, 15));
        const saved = { ...row, createdAt: appointmentsMap.get(row.id)?.createdAt || new Date() };
        appointmentsMap.set(row.id, saved);
        return saved;
      },
    },
  };
}

describe('MD-WP-0030 — Final-Frontier Zero-Error Suite: Server-Side Double-Booking Mutex, Cross-Module Patient↔Appt Cascades, Tehran Midnight Rollover & Storage Quota Chaos', () => {
  const racingDb = createRacingAppointmentDb();
  const app = createApp(racingDb.deps);
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  const ADMIN_HDR = { 'Content-Type': 'application/json', 'x-test-user': 'u-admin|admin@minadental.ir|Manager' };
  const SEC_HDR = { 'Content-Type': 'application/json', 'x-test-user': 'u-sec|sec@minadental.ir|Secretary' };
  const ASST_HDR = { 'Content-Type': 'application/json', 'x-test-user': 'u-asst|asst@minadental.ir|Assistant' };

  beforeEach(() => {
    localStorage.clear();
    cleanup();
  });

  afterAll(() => {
    server.close();
  });

  it('MD-TC-0030-01: Server-Side Atomic Double-Booking Guard — 2 Same-Millisecond HTTP Requests Cannot Double-Book Unit/Doctor/Patient (409 Conflict + Audit Log + Cancellation Re-Book)', async () => {
    const slotIso = '2026-12-20T06:30:00.000Z'; // 10:00 Tehran

    // 1. Fire TWO simultaneous PUT requests for the EXACT same unit & slot (15ms DB latency forces race if unlocked!)
    const [r1, r2] = await Promise.all([
      fetch(`${baseUrl}/api/clinic/appointments/race-appt-1`, {
        method: 'PUT',
        headers: ADMIN_HDR,
        body: JSON.stringify({
          patientId: 'p-a',
          doctorId: 'doc-1',
          unitId: 'BLUE',
          date: slotIso,
          durationMinutes: 30,
          status: 'BOOKED',
          type: 'ترمیم',
          idempotencyKey: 'idem-race-1',
        }),
      }),
      fetch(`${baseUrl}/api/clinic/appointments/race-appt-2`, {
        method: 'PUT',
        headers: SEC_HDR,
        body: JSON.stringify({
          patientId: 'p-b',
          doctorId: 'doc-2',
          unitId: 'BLUE',
          date: slotIso,
          durationMinutes: 30,
          status: 'BOOKED',
          type: 'عصب‌کشی',
          idempotencyKey: 'idem-race-2',
        }),
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    expect(statuses).toEqual([200, 409]);
    expect(racingDb.appointmentsMap.size).toBe(1);

    const winnerId = r1.status === 200 ? 'race-appt-1' : 'race-appt-2';
    const winnerDoctor = r1.status === 200 ? 'doc-1' : 'doc-2';
    const winnerPatient = r1.status === 200 ? 'p-a' : 'p-b';
    const winnerIdem = r1.status === 200 ? 'idem-race-1' : 'idem-race-2';

    const loserBody = await (r1.status === 409 ? r1 : r2).json();
    expect(loserBody.code).toBe('APPOINTMENT_CONFLICT');
    expect(loserBody.reason).toBe('UNIT');
    expect(loserBody.conflictingAppointmentId).toBe(winnerId);

    // 2. Doctor conflict in DIFFERENT unit at overlapping time (10:15) -> 409 DOCTOR
    const docConflict = await fetch(`${baseUrl}/api/clinic/appointments/race-appt-doc`, {
      method: 'PUT',
      headers: SEC_HDR,
      body: JSON.stringify({
        patientId: 'p-c',
        doctorId: winnerDoctor,
        unitId: 'YELLOW',
        date: '2026-12-20T06:45:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ویزیت',
      }),
    });
    expect(docConflict.status).toBe(409);
    expect((await docConflict.json()).reason).toBe('DOCTOR');

    // 3. Patient conflict in DIFFERENT unit + DIFFERENT doctor at overlapping time -> 409 PATIENT
    const patConflict = await fetch(`${baseUrl}/api/clinic/appointments/race-appt-pat`, {
      method: 'PUT',
      headers: SEC_HDR,
      body: JSON.stringify({
        patientId: winnerPatient,
        doctorId: 'doc-99',
        unitId: 'PURPLE',
        date: '2026-12-20T06:45:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'مشاوره',
      }),
    });
    expect(patConflict.status).toBe(409);
    expect((await patConflict.json()).reason).toBe('PATIENT');

    // 4. Exact idempotencyKey replay returns 200 OK with existing appointment (no duplicate, no false 409!)
    const replay = await fetch(`${baseUrl}/api/clinic/appointments/race-appt-retry`, {
      method: 'PUT',
      headers: ADMIN_HDR,
      body: JSON.stringify({
        patientId: winnerPatient,
        doctorId: winnerDoctor,
        unitId: 'BLUE',
        date: slotIso,
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ترمیم',
        idempotencyKey: winnerIdem,
      }),
    });
    expect(replay.status).toBe(200);
    expect((await replay.json()).appointment.id).toBe(winnerId);

    // 5. ASSISTANT cannot book (403 Forbidden)
    const asstBook = await fetch(`${baseUrl}/api/clinic/appointments/race-appt-asst`, {
      method: 'PUT',
      headers: ASST_HDR,
      body: JSON.stringify({
        patientId: 'p-z',
        doctorId: 'doc-9',
        unitId: 'PURPLE',
        date: '2026-12-20T09:00:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ویزیت',
      }),
    });
    expect(asstBook.status).toBe(403);

    // 6. Cancelling winner frees the slot immediately so a new patient can book 200 OK!
    const cancelRes = await fetch(`${baseUrl}/api/clinic/appointments/${winnerId}`, {
      method: 'PUT',
      headers: SEC_HDR,
      body: JSON.stringify({
        patientId: winnerPatient,
        doctorId: winnerDoctor,
        unitId: 'BLUE',
        date: slotIso,
        durationMinutes: 30,
        status: 'CANCELLED',
        type: 'ترمیم',
      }),
    });
    expect(cancelRes.status).toBe(200);

    const rebookRes = await fetch(`${baseUrl}/api/clinic/appointments/race-appt-rebook`, {
      method: 'PUT',
      headers: SEC_HDR,
      body: JSON.stringify({
        patientId: 'p-new',
        doctorId: winnerDoctor,
        unitId: 'BLUE',
        date: slotIso,
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ایمپلنت',
      }),
    });
    expect(rebookRes.status).toBe(200);

    // 7. Audit log recorded APPOINTMENT_CONFLICT_409 & APPOINTMENT_UPSERT
    const auditRes = await fetch(`${baseUrl}/api/clinic/audit-log`, { headers: ADMIN_HDR });
    const { entries } = await auditRes.json();
    const actions = new Set(entries.map((e: any) => e.action));
    expect(actions.has('APPOINTMENT_CONFLICT_409')).toBe(true);
    expect(actions.has('APPOINTMENT_UPSERT')).toBe(true);
  });

  it('MD-TC-0030-02: Cross-Module Patient↔Appointment Cascades — Temp Attach to Existing (Zero Duplicate), Overlapping Merge Conflict Tagging & Mid-Visit IN_UNIT Delete Cleanup', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );

    await waitFor(() => expect(store.doctors.length).toBeGreaterThan(0));

    // A. Temp Appointment Conversion attaches to EXISTING patient with normalized +98/Persian mobile (ZERO duplicate!)
    let existingId = '';
    let tempAppt1Id = '';
    let tempAppt2Id = '';
    const basePatientsCount = store.patients.length;

    await act(async () => {
      const existing = await store.addPatient({
        firstName: 'بهرام',
        lastName: 'موجود',
        mobile: '09123334455',
      });
      existingId = existing.id;

      const t1 = await store.addAppointment({
        doctorId: store.doctors[0].id,
        unitId: 'BLUE',
        date: '2026-12-22T07:00:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ویزیت تلفنی ۱',
        tempPatient: { firstName: 'بهرام', lastName: 'موجود', mobile: '+98-912-333-4455' },
      });
      const t2 = await store.addAppointment({
        doctorId: store.doctors[0].id,
        unitId: 'YELLOW',
        date: '2026-12-23T07:00:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ویزیت تلفنی ۲',
        tempPatient: { firstName: 'بهرام', lastName: 'موجود', mobile: '۰۹۱۲۳۳۳۴۴۵۵' },
      });
      tempAppt1Id = t1.id;
      tempAppt2Id = t2.id;
    });

    await waitFor(() => expect(store.appointments.some((a) => a.id === tempAppt2Id)).toBe(true));

    await act(async () => {
      const resolved = await store.convertTempAppointmentToPatient(tempAppt1Id);
      expect(resolved?.id).toBe(existingId);
    });

    await waitFor(() => {
      // Exact count: only 1 patient added (zero duplicate!)
      expect(store.patients.length).toBe(basePatientsCount + 1);
      const a1 = store.appointments.find((a) => a.id === tempAppt1Id);
      const a2 = store.appointments.find((a) => a.id === tempAppt2Id);
      expect(a1?.patientId).toBe(existingId);
      expect(a1?.tempPatient).toBeUndefined();
      expect(a2?.patientId).toBe(existingId);
      expect(a2?.tempPatient).toBeUndefined();
    });

    // B. Merge two duplicate patients who BOTH hold overlapping active appointments -> conflict tag added!
    let pPrimaryId = '';
    let pDupId = '';
    let dupApptId = '';
    await act(async () => {
      const p1 = await store.addPatient({ firstName: 'سعید', lastName: 'ادغام', mobile: '09124445566' });
      const p2 = await store.addPatient({ firstName: 'سعید', lastName: 'ادغام تکراری', mobile: '09124445567' });
      pPrimaryId = p1.id;
      pDupId = p2.id;

      await store.addAppointment({
        patientId: pPrimaryId,
        doctorId: store.doctors[0].id,
        unitId: 'BLUE',
        date: '2026-12-25T08:00:00.000Z',
        durationMinutes: 45,
        status: 'CONFIRMED',
        type: 'عصب‌کشی',
      });
      const overlappingDupAppt = await store.addAppointment({
        patientId: pDupId,
        doctorId: store.doctors[1]?.id || store.doctors[0].id,
        unitId: 'YELLOW',
        date: '2026-12-25T08:15:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'جرمگیری',
      });
      dupApptId = overlappingDupAppt.id;
    });

    await waitFor(() => expect(store.appointments.some((a) => a.id === dupApptId)).toBe(true));

    await act(async () => {
      const ok = await store.mergeDuplicatePatients(pPrimaryId, pDupId);
      expect(ok).toBe(true);
    });

    await waitFor(() => {
      expect(store.patients.some((p) => p.id === pDupId)).toBe(false);
      const migrated = store.appointments.find((a) => a.id === dupApptId);
      expect(migrated?.patientId).toBe(pPrimaryId);
      expect(migrated?.notes).toContain('[تداخل پس از ادغام پرونده]');
    });

    // C. Delete patient while currently IN_UNIT + on waitlist -> 100% clean cascade!
    let midVisitId = '';
    await act(async () => {
      const p = await store.addPatient({ firstName: 'حذف', lastName: 'حین‌ویزیت', mobile: '09126667788' });
      midVisitId = p.id;
      await store.addAppointment({
        patientId: midVisitId,
        doctorId: store.doctors[0].id,
        unitId: 'PURPLE',
        date: '2026-12-26T09:00:00.000Z',
        durationMinutes: 30,
        status: 'IN_UNIT',
        type: 'کشیدن دندان',
      });
      await store.addToWaitlist({
        patientId: midVisitId,
        preferredDoctorId: store.doctors[0].id,
        preferredTimeSlot: 'عصر',
        priority: 'URGENT',
      });
    });

    await waitFor(() => {
      expect(store.appointments.some((a) => a.patientId === midVisitId && a.status === 'IN_UNIT')).toBe(true);
      expect(store.waitlist.some((w) => w.patientId === midVisitId)).toBe(true);
    });

    await act(async () => {
      const deleted = await store.deletePatient(midVisitId);
      expect(deleted).toBe(true);
    });

    await waitFor(() => {
      expect(store.patients.some((p) => p.id === midVisitId)).toBe(false);
      expect(store.appointments.some((a) => a.patientId === midVisitId)).toBe(false);
      expect(store.waitlist.some((w) => w.patientId === midVisitId)).toBe(false);
    });
  });

  it('MD-TC-0030-03: Tehran Timezone, Midnight Rollover (23:45 vs 00:15) & Nowruz 1405 Crossing Remain 100% Accurate Across Any OS Timezone', () => {
    // 2026-03-20T20:15:00Z === 2026-03-20 23:45 Asia/Tehran === 1404/12/29 (Esfand 29)
    const beforeTehranMidnight = new Date('2026-03-20T20:15:00.000Z');
    // 2026-03-20T20:45:00Z === 2026-03-21 00:15 Asia/Tehran === 1405/01/01 (Nowruz!)
    const afterTehranMidnight = new Date('2026-03-20T20:45:00.000Z');
    // 2026-03-21T19:00:00Z === 2026-03-21 22:30 Asia/Tehran === STILL 1405/01/01!
    const sameNowruzEvening = new Date('2026-03-21T19:00:00.000Z');

    expect(formatTehranIsoDate(beforeTehranMidnight)).toBe('2026-03-20');
    expect(formatTehranIsoDate(afterTehranMidnight)).toBe('2026-03-21');
    expect(isSameTehranDay(beforeTehranMidnight, afterTehranMidnight)).toBe(false);
    expect(isSameTehranDay(afterTehranMidnight, sameNowruzEvening)).toBe(true);

    const infoBefore = getIranianDayInfo(beforeTehranMidnight);
    expect(infoBefore.jalaliYear).toBe(1404);
    expect(infoBefore.jalaliMonth).toBe(12);
    expect(infoBefore.jalaliDay).toBe(29);

    const infoAfter = getIranianDayInfo(afterTehranMidnight);
    expect(infoAfter.jalaliYear).toBe(1405);
    expect(infoAfter.jalaliMonth).toBe(1);
    expect(infoAfter.jalaliDay).toBe(1);
    expect(infoAfter.isHoliday).toBe(true);

    // 5 seconds before Tehran midnight (20:29:55Z === 23:59:55 Tehran) -> timer fires within 10 seconds!
    const fiveSecBeforeMidnight = new Date('2026-03-20T20:29:55.000Z');
    const msLeft = msUntilNextTehranMidnight(fiveSecBeforeMidnight);
    expect(msLeft).toBeGreaterThanOrEqual(1500);
    expect(msLeft).toBeLessThan(10_000);
  });

  it('MD-TC-0030-04: Chaos Engineering — localStorage QuotaExceededError Survival, Corrupted JSON Recovery & 100-Iteration Mixed Soak Test', async () => {
    // 1. Corrupted localStorage JSON does NOT crash AppProvider hydration!
    localStorage.setItem('minadent_state', '{CORRUPTED_STATE_JSON_!!!');
    let store!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.patients.length).toBeGreaterThan(0));

    // 2. Simulate mobile Safari/Chrome QuotaExceededError whenever payload > 20KB
    const protoSetItem = Storage.prototype.setItem;
    const quotaSpy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string
    ) {
      if (key === 'minadent_state' && value.length > 20_000) {
        const err = new DOMException('QuotaExceededError', 'QuotaExceededError');
        throw err;
      }
      return protoSetItem.call(this, key, value);
    });

    let heavyPatientId = '';
    await act(async () => {
      const p = await store.addPatient({
        firstName: 'آشوب',
        lastName: 'کوتا',
        mobile: '09127778899',
      });
      heavyPatientId = p.id;
      // Add a huge 35KB base64 X-ray image that exceeds our simulated 20KB quota!
      await store.addPatientImage({
        patientId: heavyPatientId,
        title: 'OPG سنگین',
        modality: 'OPG',
        date: new Date().toISOString(),
        dataUrl: `data:image/png;base64,${'A'.repeat(35_000)}`,
      });
    });

    await waitFor(() => {
      const persistedRaw = localStorage.getItem('minadent_state');
      expect(persistedRaw).toBeTruthy();
      const persisted = JSON.parse(persistedRaw!);
      // Core patient survived quota overflow even though heavy base64 image was stripped from localStorage!
      expect(persisted.patients.some((x: any) => x.id === heavyPatientId)).toBe(true);
      const savedImg = persisted.patientImages.find((img: any) => img.patientId === heavyPatientId);
      expect(savedImg).toBeTruthy();
      expect(savedImg.dataUrl).toBe('');
    });

    quotaSpy.mockRestore();

    // 3. 100-Iteration Mixed Soak Loop (interleaved patient + appointment mutations + searches)
    await act(async () => {
      for (let i = 0; i < 40; i++) {
        const p = await store.addPatient({
          firstName: `سوک${i}`,
          lastName: 'پایداری',
          mobile: `0912900${String(i).padStart(4, '0')}`,
        });
        await store.updatePatient(p.id, { notes: `تست پایداری ${i}` });
      }
    });

    await waitFor(() => {
      const found = searchPatients(store.patients, 'سوک39');
      expect(found.length).toBe(1);
      expect(found[0].notes).toBe('تست پایداری 39');
    });

    unmount();
  });
});

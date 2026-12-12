import React, { useEffect } from 'react';
import { describe, it, expect, afterAll, beforeEach } from 'vitest';
import type { AddressInfo } from 'node:net';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { createApp } from '../../server';
import type { AuthRequest } from '../middleware/auth';
import { AppProvider, useAppStore } from '../store';
import Patients from '../pages/Patients';
import Appointments from '../pages/Appointments';
import PatientDetailPage from '../pages/PatientDetailPage';
import {
  findAppointmentConflict,
  findNextAvailableSlots,
  getNextClinicalAppointmentStatus,
  normalizeMobile,
} from '../utils/appointmentEngine';
import { normalizePhone, searchPatients, isValidNationalId } from '../utils';
import { sanitizeCsvCell } from '../utils/exportPrint';
import { computeBackupChecksum } from '../utils/offlineSyncQueue';
import type { Appointment, Patient, Role } from '../types';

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

/** Deterministic valid Iranian 10-digit National ID generator for realistic 10,000-patient datasets */
function makeValidNationalId(seed: number): string {
  const base9 = String(100000000 + ((seed * 7919) % 899999999)).slice(0, 9);
  // Avoid all-same-digit sequences
  const digits = base9.split('').map(Number);
  if (digits.every((d) => d === digits[0])) {
    digits[8] = (digits[8] + 1) % 10;
  }
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += digits[i] * (10 - i);
  }
  const rem = sum % 11;
  const check = rem < 2 ? rem : 11 - rem;
  return `${digits.join('')}${check}`;
}

function createHighConcurrencyServerDb() {
  const patientsMap = new Map<string, any>();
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
  ];

  return {
    patientsMap,
    appointmentsMap,
    deps: {
      mutationRateLimitMax: 250,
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
        await new Promise((r) => setTimeout(r, 3));
        return {
          doctors: [],
          patients: Array.from(patientsMap.values()),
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
      upsertPatient: async (row: any) => {
        await new Promise((r) => setTimeout(r, 2));
        const saved = { ...row, createdAt: patientsMap.get(row.id)?.createdAt || new Date() };
        patientsMap.set(row.id, saved);
        return saved;
      },
      upsertAppointment: async (row: any) => {
        await new Promise((r) => setTimeout(r, 4));
        const saved = { ...row, createdAt: appointmentsMap.get(row.id)?.createdAt || new Date() };
        appointmentsMap.set(row.id, saved);
        return saved;
      },
    },
  };
}

describe('MD-WP-0031 — Ultra-Heavy Unbounded Scale (10,000 Patients + 15,000 Appointments + 50-Request Stampede) & Simple-to-Extreme Exhaustive Edge Suite', () => {
  const highDb = createHighConcurrencyServerDb();
  const app = createApp(highDb.deps);
  const server = app.listen(0);
  const { port } = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${port}`;

  const ADMIN_HDR = {
    'Content-Type': 'application/json',
    'x-test-user': 'u-admin|admin@minadental.ir|Manager',
  };
  const SEC_HDR = {
    'Content-Type': 'application/json',
    'x-test-user': 'u-sec|sec@minadental.ir|Secretary',
  };

  beforeEach(() => {
    localStorage.clear();
    cleanup();
  });

  afterAll(() => {
    server.close();
  });

  it('MD-TC-0031-01: Ultra-Heavy Scale — 10,000 Realistic Patients + 15,000 Multi-Year Appointments (Search, Backup Checksum, CSV Formula Guard, 100% Full & 99% Full Slot Discovery)', () => {
    const firstNames = ['مهدی', 'سارا', 'کیوان', 'پریسا', 'علیرضا', 'نازنین', 'حسین', 'مریم', 'آرش', 'زهرا'];
    const lastNames = ['امیری', 'رضایی', 'کاظمی', 'کریمی', 'محمدی', 'احمدی', 'حسینی', 'صادقی', 'موسوی', 'جعفری'];
    const units: Array<'BLUE' | 'YELLOW' | 'PURPLE'> = ['BLUE', 'YELLOW', 'PURPLE'];

    // 1. Build 10,000 realistic Iranian patient records
    const patients: Patient[] = new Array(10_000);
    for (let i = 0; i < 10_000; i++) {
      const fn = firstNames[i % firstNames.length];
      const ln = lastNames[Math.floor(i / 10) % lastNames.length];
      const mobile = `0912${String(1000000 + i).slice(0, 7)}`;
      const nid = makeValidNationalId(i + 1);
      patients[i] = {
        id: `pat-scale-${i}`,
        fileNumber: `MD-${10000 + i}`,
        firstName: i === 7777 ? 'كيوان‌مخصوص' : `${fn} ${i}`, // Arabic ك & ي + ZWNJ needle
        lastName: i === 8888 ? '=CMD|calc!A0' : `${ln}`, // OWASP CSV formula injection needle
        fatherName: i === 5555 ? 'ابوالفضل‌ویژه' : 'محمد',
        mobile,
        secondaryPhone: i === 4444 ? '09359998877' : undefined,
        nationalId: nid,
        patientTags: i === 9999 ? ['VIP-ایمپلنت-ویژه', 'ارتودنسی'] : i % 5 === 0 ? ['VIP'] : [],
        allergies: i % 11 === 0 ? 'پنی‌سیلین' : '',
        diabetic: i % 13 === 0,
        createdAt: new Date(2025, 0, 1 + (i % 365)).toISOString(),
      };
    }

    // Spot-check generated National IDs satisfy official Iranian checksum
    expect(isValidNationalId(patients[0].nationalId!)).toBe(true);
    expect(isValidNationalId(patients[7777].nationalId!)).toBe(true);
    expect(isValidNationalId(patients[9999].nationalId!)).toBe(true);

    // 2. Search across 10,000 patients in Persian, Arabic ي/ك, +98, 0098, Persian digits, National ID, fileNumber, fatherName & tags
    const tSearchStart = performance.now();
    const byArabic = searchPatients(patients, 'کیوان مخصوص');
    const byPlus98 = searchPatients(patients, '+989121007777');
    const by0098 = searchPatients(patients, '00989121007777');
    const byPersianDigits = searchPatients(patients, '۰۹۱۲۱۰۰۷۷۷۷');
    const byNationalId = searchPatients(patients, patients[6543].nationalId!);
    const byFileNumber = searchPatients(patients, 'MD-19999');
    const byFatherName = searchPatients(patients, 'ابوالفضل ویژه');
    const byTag = searchPatients(patients, 'VIP-ایمپلنت-ویژه');
    const bySecondary = searchPatients(patients, '09359998877');
    const searchElapsedMs = performance.now() - tSearchStart;

    expect(byArabic.map((p) => p.id)).toEqual(['pat-scale-7777']);
    expect(byPlus98.map((p) => p.id)).toEqual(['pat-scale-7777']);
    expect(by0098.map((p) => p.id)).toEqual(['pat-scale-7777']);
    expect(byPersianDigits.map((p) => p.id)).toEqual(['pat-scale-7777']);
    expect(byNationalId.map((p) => p.id)).toEqual(['pat-scale-6543']);
    expect(byFileNumber.map((p) => p.id)).toEqual(['pat-scale-9999']);
    expect(byFatherName.map((p) => p.id)).toEqual(['pat-scale-5555']);
    expect(byTag.map((p) => p.id)).toEqual(['pat-scale-9999']);
    expect(bySecondary.map((p) => p.id)).toEqual(['pat-scale-4444']);
    // 9 full scans over 10,000 patients must stay comfortably fast (< 2,500ms even in busy CI)
    expect(searchElapsedMs).toBeLessThan(2500);

    // 3. OWASP CSV Formula Guard across ALL 10,000 patients
    let formulaGuardTriggered = 0;
    for (let i = 0; i < patients.length; i++) {
      const safeLast = sanitizeCsvCell(patients[i].lastName);
      if (patients[i].lastName.startsWith('=')) {
        expect(safeLast.startsWith("'=")).toBe(true);
        formulaGuardTriggered += 1;
      }
      expect(typeof safeLast).toBe('string');
    }
    expect(formulaGuardTriggered).toBe(1);

    // 4. Build 15,000 realistic appointments across 365 days + 100%-booked day + 99%-booked day
    const appointments: Appointment[] = [];
    const baseYearStart = new Date(2026, 0, 1, 9, 0, 0, 0);
    for (let i = 0; i < 14_869; i++) {
      const dayOffset = i % 350; // Days 0..349 (leaves days 355 & 356 strictly controlled below)
      const slotIdx = Math.floor(i / 350) % 20;
      const dt = new Date(baseYearStart.getTime() + dayOffset * 86_400_000);
      dt.setHours(9 + Math.floor(slotIdx / 2), (slotIdx % 2) * 30, 0, 0);
      appointments.push({
        id: `appt-scale-${i}`,
        patientId: `pat-scale-${i % 10_000}`,
        doctorId: `doc-${(i % 10) + 1}`,
        unitId: units[i % 3],
        date: dt.toISOString(),
        durationMinutes: 30,
        status: i % 12 === 0 ? 'CANCELLED' : 'BOOKED',
        type: 'درمان جامع',
        createdAt: dt.toISOString(),
      });
    }

    // Day A (2026-12-22): 100% BOOKED across all 3 units x 22 half-hour slots (09:00..19:30) = 66 appointments
    const fullDay = new Date(2026, 11, 22, 12, 0, 0, 0);
    let idxCounter = 0;
    for (let h = 9; h <= 19; h++) {
      for (const m of [0, 30]) {
        for (const u of units) {
          const dt = new Date(fullDay);
          dt.setHours(h, m, 0, 0);
          appointments.push({
            id: `appt-full-${idxCounter++}`,
            patientId: `pat-scale-${idxCounter}`,
            doctorId: `doc-${(idxCounter % 10) + 1}`,
            unitId: u,
            date: dt.toISOString(),
            durationMinutes: 30,
            status: 'CONFIRMED',
            type: 'پرشده کامل',
            createdAt: dt.toISOString(),
          });
        }
      }
    }

    // Day B (2026-12-23): 99% BOOKED (65 of 66 slots filled), ONLY PURPLE 16:30 is open!
    const almostFullDay = new Date(2026, 11, 23, 12, 0, 0, 0);
    for (let h = 9; h <= 19; h++) {
      for (const m of [0, 30]) {
        for (const u of units) {
          if (h === 16 && m === 30 && u === 'PURPLE') continue; // The ONE open slot in 15,000 appointments!
          const dt = new Date(almostFullDay);
          dt.setHours(h, m, 0, 0);
          appointments.push({
            id: `appt-almost-${idxCounter++}`,
            patientId: `pat-scale-${idxCounter}`,
            doctorId: `doc-${(idxCounter % 10) + 1}`,
            unitId: u,
            date: dt.toISOString(),
            durationMinutes: 30,
            status: 'BOOKED',
            type: 'شلوغ ۹۹٪',
            createdAt: dt.toISOString(),
          });
        }
      }
    }

    expect(appointments.length).toBe(15_000);

    // 5. Slot finder against 15,000 appointments — 100% booked day returns [] and 99% booked day finds exact single gap fast!
    const tSlotStart = performance.now();
    const fullDaySlots = findNextAvailableSlots({ date: fullDay, durationMinutes: 30 }, appointments, 6);
    const almostFullSlots = findNextAvailableSlots({ date: almostFullDay, durationMinutes: 30 }, appointments, 6);
    const slotElapsedMs = performance.now() - tSlotStart;

    expect(fullDaySlots).toEqual([]);
    expect(almostFullSlots).toHaveLength(1);
    expect(almostFullSlots[0].unitId).toBe('PURPLE');
    expect(almostFullSlots[0].time).toBe('16:30');
    // Pre-filtered +/- 36h window keeps 15,000-appointment slot discovery ultra-fast (< 150ms)
    expect(slotElapsedMs).toBeLessThan(150);

    // 6. Backup Checksum + JSON Round-Trip integrity on full 10,000 patients + 15,000 appointments dataset
    const payload = { version: 3, patients, appointments };
    const checksum1 = computeBackupChecksum(payload);
    const serialized = JSON.stringify(payload);
    const parsed = JSON.parse(serialized);
    const checksum2 = computeBackupChecksum(parsed);
    expect(checksum1).toMatch(/^MDCHK-[0-9a-f]{16}$/);
    expect(checksum2).toBe(checksum1);
    expect(parsed.patients.length).toBe(10_000);
    expect(parsed.appointments.length).toBe(15_000);
  });

  it('MD-TC-0031-02: 50-Request Simultaneous HTTP Stampede — 25 Competing Same-Slot (Strictly 1x200 + 24x409), 25 Parallel Distinct Slots (25x200) & 50 Concurrent Patient Upserts (50x200)', async () => {
    const hotSlotIso = '2026-12-28T06:30:00.000Z';

    // A. 25 simultaneous HTTP PUT requests fighting for the EXACT SAME unit & slot!
    const stampedePromises = Array.from({ length: 25 }, (_, i) =>
      fetch(`${baseUrl}/api/clinic/appointments/stampede-${i}`, {
        method: 'PUT',
        headers: i % 2 === 0 ? ADMIN_HDR : SEC_HDR,
        body: JSON.stringify({
          patientId: `p-stampede-${i}`,
          doctorId: `doc-stampede-${i}`,
          unitId: 'BLUE',
          date: hotSlotIso,
          durationMinutes: 30,
          status: 'BOOKED',
          type: `رقابت هم‌زمان ${i}`,
          idempotencyKey: `idem-stampede-${i}`,
        }),
      })
    );
    const stampedeResponses = await Promise.all(stampedePromises);
    const okCount = stampedeResponses.filter((r) => r.status === 200).length;
    const conflictResponses = stampedeResponses.filter((r) => r.status === 409);

    expect(okCount).toBe(1);
    expect(conflictResponses.length).toBe(24);
    for (const cr of conflictResponses) {
      const body = await cr.json();
      expect(body.code).toBe('APPOINTMENT_CONFLICT');
      expect(body.reason).toBe('UNIT');
    }
    expect(highDb.appointmentsMap.size).toBe(1);

    // B. 25 simultaneous NON-OVERLAPPING appointments across 3 units & 9 distinct time slots -> ALL 25 succeed!
    const units: Array<'BLUE' | 'YELLOW' | 'PURPLE'> = ['BLUE', 'YELLOW', 'PURPLE'];
    const distinctPromises = Array.from({ length: 25 }, (_, i) => {
      const unitId = units[i % 3];
      const slotIndex = Math.floor(i / 3); // 0..8 -> 09:00..13:00 on 2026-12-29
      const dt = new Date(Date.UTC(2026, 11, 29, 5 + Math.floor(slotIndex / 2), (slotIndex % 2) * 30, 0));
      return fetch(`${baseUrl}/api/clinic/appointments/parallel-ok-${i}`, {
        method: 'PUT',
        headers: i % 2 === 0 ? ADMIN_HDR : SEC_HDR,
        body: JSON.stringify({
          patientId: `p-par-${i}`,
          doctorId: `doc-par-${i}`,
          unitId,
          date: dt.toISOString(),
          durationMinutes: 30,
          status: 'CONFIRMED',
          type: `موازی مجاز ${i}`,
        }),
      });
    });
    const distinctResponses = await Promise.all(distinctPromises);
    expect(distinctResponses.every((r) => r.status === 200)).toBe(true);
    expect(highDb.appointmentsMap.size).toBe(26); // 1 winner + 25 distinct

    // C. 50 simultaneous patient upserts -> ALL 50 succeed with ZERO lost writes!
    const patientPromises = Array.from({ length: 50 }, (_, i) =>
      fetch(`${baseUrl}/api/clinic/patients/pat-burst-${i}`, {
        method: 'PUT',
        headers: i % 2 === 0 ? ADMIN_HDR : SEC_HDR,
        body: JSON.stringify({
          fileNumber: `B-${5000 + i}`,
          firstName: `بیمارهم‌زمان${i}`,
          lastName: 'فشاربالا',
          mobile: `0912880${String(i).padStart(4, '0')}`,
          balance: 0,
        }),
      })
    );
    const patientResponses = await Promise.all(patientPromises);
    expect(patientResponses.every((r) => r.status === 200)).toBe(true);
    expect(highDb.patientsMap.size).toBe(50);

    // D. Audit log captured all conflict rejections and mutations
    const auditRes = await fetch(`${baseUrl}/api/clinic/audit-log`, { headers: ADMIN_HDR });
    expect(auditRes.status).toBe(200);
    const { entries } = await auditRes.json();
    const conflictLogs = entries.filter((e: any) => e.action === 'APPOINTMENT_CONFLICT_409');
    expect(conflictLogs.length).toBeGreaterThanOrEqual(24);
  });

  it('MD-TC-0031-03: Exact Boundary Algebra, Midnight-Crossing Overlap (23:45+30m vs 00:05), Extreme/NaN/Infinity Durations & Full 10-Status Matrix', () => {
    const baseAppt: Appointment = {
      id: 'a-base',
      patientId: 'p-1',
      doctorId: 'doc-1',
      unitId: 'BLUE',
      date: '2026-12-20T10:00:00.000Z',
      durationMinutes: 30,
      status: 'BOOKED',
      type: 'ترمیم',
      createdAt: '2026-12-20T08:00:00.000Z',
    };

    // 1. Exact touching boundaries: 10:00–10:30 vs 10:30–11:00 and 09:30–10:00 -> ZERO conflict!
    expect(
      findAppointmentConflict(
        { date: '2026-12-20T10:30:00.000Z', durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-1', patientId: 'p-1' },
        [baseAppt]
      )
    ).toBeNull();
    expect(
      findAppointmentConflict(
        { date: '2026-12-20T09:30:00.000Z', durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-1', patientId: 'p-1' },
        [baseAppt]
      )
    ).toBeNull();

    // 2. 1-minute overlap (10:29–10:59) -> STRICT conflict!
    const oneMinOverlap = findAppointmentConflict(
      { date: '2026-12-20T10:29:00.000Z', durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-2', patientId: 'p-2' },
      [baseAppt]
    );
    expect(oneMinOverlap?.reason).toBe('UNIT');

    // 3. Midnight-crossing appointment (23:45 + 30m = 00:15 next day) overlapping 00:05 next day -> STRICT conflict!
    const midnightAppt: Appointment = {
      id: 'a-midnight',
      patientId: 'p-mid-1',
      doctorId: 'doc-1',
      unitId: 'YELLOW',
      date: '2026-12-20T23:45:00.000Z',
      durationMinutes: 30,
      status: 'IN_UNIT',
      type: 'اورژانس شبانه',
      createdAt: '2026-12-20T20:00:00.000Z',
    };
    const nextDayOverlap = findAppointmentConflict(
      { date: '2026-12-21T00:05:00.000Z', durationMinutes: 30, unitId: 'YELLOW', doctorId: 'doc-2', patientId: 'p-mid-2' },
      [midnightAppt]
    );
    expect(nextDayOverlap?.reason).toBe('UNIT');
    expect(nextDayOverlap?.conflictingAppointmentId).toBe('a-midnight');

    // Touching after midnight (00:15 next day) -> ZERO conflict!
    expect(
      findAppointmentConflict(
        { date: '2026-12-21T00:15:00.000Z', durationMinutes: 30, unitId: 'YELLOW', doctorId: 'doc-2', patientId: 'p-mid-2' },
        [midnightAppt]
      )
    ).toBeNull();

    // 4. Extreme & malformed durations (0, -15, NaN, Infinity, -Infinity, 9999, 5, 240) never crash or misbehave!
    const extremeDurations = [0, -15, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 9999, 5, 240];
    for (const dur of extremeDurations) {
      // Overlapping start (10:10) with base 10:00–10:30 MUST always detect conflict cleanly
      const c = findAppointmentConflict(
        { date: '2026-12-20T10:10:00.000Z', durationMinutes: dur, unitId: 'BLUE', doctorId: 'doc-9', patientId: 'p-9' },
        [baseAppt]
      );
      expect(c?.reason).toBe('UNIT');

      // Slot finder with extreme duration must clamp safely and return valid slots without hanging!
      const slots = findNextAvailableSlots(
        { date: new Date(2026, 11, 30, 12, 0, 0), durationMinutes: dur },
        [],
        3
      );
      expect(slots.length).toBe(3);
      expect(slots[0].durationMinutes).toBeGreaterThanOrEqual(15);
      expect(slots[0].durationMinutes).toBeLessThanOrEqual(240);
    }

    // 5. Complete 10-Status Matrix: slot blocking + clinical state transitions (Manager/Secretary vs Assistant)
    const allStatuses: Appointment['status'][] = [
      'BOOKED',
      'CONFIRMED',
      'ARRIVED',
      'IN_UNIT',
      'CONSULTATION_ONLY',
      'TREATED',
      'PENDING_PAYMENT',
      'COMPLETED',
      'CANCELLED',
      'NO_SHOW',
    ];

    for (const st of allStatuses) {
      const testAppt: Appointment = { ...baseAppt, id: `st-${st}`, status: st };
      const conflict = findAppointmentConflict(
        { date: baseAppt.date, durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-x', patientId: 'p-x' },
        [testAppt]
      );
      if (st === 'CANCELLED' || st === 'NO_SHOW') {
        expect(conflict).toBeNull();
      } else {
        expect(conflict?.reason).toBe('UNIT');
      }
    }

    // Transitions with canManageAppointments = true (Manager/Secretary/Doctor)
    expect(getNextClinicalAppointmentStatus('BOOKED', true)?.nextStatus).toBe('ARRIVED');
    expect(getNextClinicalAppointmentStatus('CONFIRMED', true)?.nextStatus).toBe('ARRIVED');
    expect(getNextClinicalAppointmentStatus('ARRIVED', true)?.nextStatus).toBe('IN_UNIT');
    expect(getNextClinicalAppointmentStatus('IN_UNIT', true)?.nextStatus).toBe('TREATED');
    expect(getNextClinicalAppointmentStatus('TREATED', true)?.nextStatus).toBe('PENDING_PAYMENT');
    expect(getNextClinicalAppointmentStatus('PENDING_PAYMENT', true)?.nextStatus).toBe('COMPLETED');
    expect(getNextClinicalAppointmentStatus('COMPLETED', true)).toBeNull();
    expect(getNextClinicalAppointmentStatus('CANCELLED', true)).toBeNull();
    expect(getNextClinicalAppointmentStatus('NO_SHOW', true)).toBeNull();
    expect(getNextClinicalAppointmentStatus('CONSULTATION_ONLY', true)).toBeNull();

    // Transitions with canManageAppointments = false (Assistant cannot push TREATED/PENDING_PAYMENT to billing/completion)
    expect(getNextClinicalAppointmentStatus('IN_UNIT', false)?.nextStatus).toBe('TREATED');
    expect(getNextClinicalAppointmentStatus('TREATED', false)).toBeNull();
    expect(getNextClinicalAppointmentStatus('PENDING_PAYMENT', false)).toBeNull();
  });

  it('MD-TC-0031-04: Everyday Simple-but-Deadly Edge Cases — Empty Clinic (0 Patients / 0 Appointments), 404 Deep-Link, 1-Char & 100-Char Names, Formatted Phones & Waitlist Lifecycle', async () => {
    // 1. Formatted phone edge cases (parentheses, spaces, dashes, 0098, +98, Persian digits)
    expect(normalizePhone('(0912) 345-6789')).toBe('09123456789');
    expect(normalizePhone('0098 912 345 6789')).toBe('09123456789');
    expect(normalizePhone('+۹۸ ۹۱۲ ۳۴۵ ۶۷۸۹')).toBe('09123456789');
    expect(normalizeMobile('(۰۹۱۲) ۳۴۵ ۶۷۸۹')).toBe('09123456789');
    expect(normalizePhone('12345')).toBeNull();

    // 2. Empty Clinic (0 Patients, 0 Appointments) renders BOTH <Patients /> & <Appointments /> with ZERO crash!
    localStorage.setItem(
      'minadent_state',
      JSON.stringify({
        patients: [],
        appointments: [],
        waitlist: [],
      })
    );

    const { unmount: unmountPatients } = render(
      <MemoryRouter initialEntries={['/patients']}>
        <AppProvider>
          <Patients />
        </AppProvider>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByText(/بیماری یافت نشد|پرونده‌ای ثبت نشده|لیست بیماران/i)).toBeTruthy();
    });
    unmountPatients();

    const { unmount: unmountAppts } = render(
      <MemoryRouter initialEntries={['/appointments']}>
        <AppProvider>
          <Appointments />
        </AppProvider>
      </MemoryRouter>
    );
    await waitFor(() => {
      expect(screen.getByTestId('appointments-full-viewport')).toBeTruthy();
    });
    unmountAppts();

    // 3. 404 Deep-Link (/patients/non-existent-id-404) renders graceful not-found state & navigates back to /patients
    const { unmount: unmount404 } = render(
      <MemoryRouter initialEntries={['/patients/non-existent-id-404']}>
        <AppProvider>
          <Routes>
            <Route path="/patients/:id" element={<PatientDetailPage />} />
            <Route path="/patients" element={<div data-testid="patients-list-landing">لیست بیماران</div>} />
          </Routes>
        </AppProvider>
      </MemoryRouter>
    );
    const notFoundBox = await screen.findByTestId('patient-not-found-state');
    expect(notFoundBox.textContent).toContain('پرونده بیمار مورد نظر یافت نشد');
    fireEvent.click(screen.getByRole('button', { name: /بازگشت به لیست بیماران/i }));
    await waitFor(() => {
      expect(screen.getByTestId('patients-list-landing')).toBeTruthy();
    });
    unmount404();

    // 4. Extreme 1-char name, 100-char surname, whitespace/ZWNJ + Full Waitlist Lifecycle (WAITING -> SCHEDULED -> CANCELLED)
    localStorage.clear();
    let store!: ReturnType<typeof useAppStore>;
    const { unmount: unmountStore } = render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.doctors.length).toBeGreaterThan(0));

    const longSurname = 'فامیلی'.repeat(17); // 102 chars
    let extremePatientId = '';
    let waitId = '';

    await act(async () => {
      const p = await store.addPatient({
        firstName: 'ع',
        lastName: longSurname,
        mobile: '(0912) 111 2233',
        notes: 'خط اول\n\tخط دوم\u200Cبا نیم‌فاصله',
      });
      extremePatientId = p.id;

      const w = await store.addToWaitlist({
        patientId: extremePatientId,
        preferredDoctorId: store.doctors[0].id,
        preferredTimeSlot: 'صبح ۹ تا ۱۲',
        priority: 'URGENT',
        notes: 'درد شدید دندان',
      });
      waitId = w.id;
    });

    await waitFor(() => {
      const savedP = store.patients.find((x) => x.id === extremePatientId);
      expect(savedP).toBeTruthy();
      expect(savedP?.firstName).toBe('ع');
      expect(savedP?.lastName.length).toBeGreaterThanOrEqual(100);
      expect(savedP?.mobile).toBe('09121112233');

      const savedW = store.waitlist.find((w) => w.id === waitId);
      expect(savedW?.status).toBe('WAITING');
    });

    // Search finds 1-char + 100-char patient cleanly
    expect(searchPatients(store.patients, '09121112233').some((p) => p.id === extremePatientId)).toBe(true);

    // Waitlist transition WAITING -> SCHEDULED -> CANCELLED
    await act(async () => {
      store.updateWaitlistStatus(waitId, 'SCHEDULED');
    });
    await waitFor(() => {
      expect(store.waitlist.find((w) => w.id === waitId)?.status).toBe('SCHEDULED');
    });

    await act(async () => {
      store.updateWaitlistStatus(waitId, 'CANCELLED');
    });
    await waitFor(() => {
      expect(store.waitlist.find((w) => w.id === waitId)?.status).toBe('CANCELLED');
    });

    unmountStore();
  });
});

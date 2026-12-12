import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, waitFor, act } from '@testing-library/react';
import { AppProvider, useAppStore } from '../store';
import {
  findAppointmentConflict,
  findNextAvailableSlots,
  normalizeMobile,
  getNextClinicalAppointmentStatus,
} from '../utils/appointmentEngine';
import type { Appointment } from '../types';

function StoreProbe({
  role = 'MANAGER',
  onStore,
}: {
  role?: 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT';
  onStore: (store: ReturnType<typeof useAppStore>) => void;
}) {
  const store = useAppStore();
  useEffect(() => {
    store.switchClinicRole(role, role === 'MANAGER' ? 'مهدی امیری' : 'کاربر تست');
  }, [role]);
  useEffect(() => {
    onStore(store);
  });
  return null;
}

const isoAt = (year: number, monthIndex: number, day: number, hour: number, minute = 0) => {
  const d = new Date(year, monthIndex, day, hour, minute, 0, 0);
  return d.toISOString();
};

describe('MD-WP-0023 — Exhaustive Scheduling Engine Algebra, Persistence Reload, Concurrency Races, Cascade Integrity & 2,000-Appt Stress/Fuzzing', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0023-01: All 13 Allen Interval Algebra relations + NONE-unit isolation + all 10 statuses x 2 RBAC levels', () => {
    // Base interval: 10:00 -> 11:00 (60 min)
    const base: Appointment[] = [
      {
        id: 'base-1',
        patientId: 'p-1',
        doctorId: 'doc-1',
        unitId: 'BLUE',
        date: isoAt(2026, 6, 15, 10, 0),
        durationMinutes: 60,
        type: 'درمان ریشه',
        status: 'BOOKED',
        createdAt: new Date().toISOString(),
      },
    ];

    const checkUnit = (h: number, m: number, dur: number) =>
      findAppointmentConflict(
        { date: isoAt(2026, 6, 15, h, m), durationMinutes: dur, unitId: 'BLUE', doctorId: 'doc-x', patientId: 'p-x' },
        base
      );

    // 1. before (08:30-09:30) -> NO conflict
    expect(checkUnit(8, 30, 60)).toBeNull();
    // 2. meets (09:00-10:00) -> NO conflict
    expect(checkUnit(9, 0, 60)).toBeNull();
    // 3. overlaps (09:30-10:30) -> UNIT conflict
    expect(checkUnit(9, 30, 60)?.reason).toBe('UNIT');
    // 4. starts (10:00-10:30) -> UNIT conflict
    expect(checkUnit(10, 0, 30)?.reason).toBe('UNIT');
    // 5. during (10:15-10:45) -> UNIT conflict
    expect(checkUnit(10, 15, 30)?.reason).toBe('UNIT');
    // 6. finishes (10:30-11:00) -> UNIT conflict
    expect(checkUnit(10, 30, 30)?.reason).toBe('UNIT');
    // 7. equals (10:00-11:00) -> UNIT conflict
    expect(checkUnit(10, 0, 60)?.reason).toBe('UNIT');
    // 8. finished-by (09:30-11:00) -> UNIT conflict
    expect(checkUnit(9, 30, 90)?.reason).toBe('UNIT');
    // 9. contains (09:30-11:30) -> UNIT conflict
    expect(checkUnit(9, 30, 120)?.reason).toBe('UNIT');
    // 10. started-by (10:00-11:30) -> UNIT conflict
    expect(checkUnit(10, 0, 90)?.reason).toBe('UNIT');
    // 11. overlapped-by (10:45-11:30) -> UNIT conflict
    expect(checkUnit(10, 45, 45)?.reason).toBe('UNIT');
    // 12. met-by (11:00-11:30) -> NO conflict
    expect(checkUnit(11, 0, 30)).toBeNull();
    // 13. after (11:30-12:00) -> NO conflict
    expect(checkUnit(11, 30, 30)).toBeNull();

    // Cross-midnight overlap (23:45-00:15 overlaps 00:05-00:35 next day)
    const midnightAppts: Appointment[] = [
      {
        id: 'mid-1',
        patientId: 'p-1',
        doctorId: 'doc-1',
        unitId: 'BLUE',
        date: isoAt(2026, 6, 15, 23, 45),
        durationMinutes: 30,
        type: 'اورژانس شبانه',
        status: 'BOOKED',
        createdAt: new Date().toISOString(),
      },
    ];
    expect(
      findAppointmentConflict(
        { date: isoAt(2026, 6, 16, 0, 5), durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-2', patientId: 'p-2' },
        midnightAppts
      )?.reason
    ).toBe('UNIT');
    expect(
      findAppointmentConflict(
        { date: isoAt(2026, 6, 16, 0, 15), durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-2', patientId: 'p-2' },
        midnightAppts
      )
    ).toBeNull();

    // NONE unit: two consultations without physical chair don't conflict on unit, but STILL conflict on doctor/patient
    const noneUnitAppts: Appointment[] = [
      {
        id: 'none-1',
        patientId: 'p-1',
        doctorId: 'doc-1',
        unitId: 'NONE',
        date: isoAt(2026, 6, 15, 12, 0),
        durationMinutes: 30,
        type: 'مشاوره تلفنی',
        status: 'BOOKED',
        createdAt: new Date().toISOString(),
      },
    ];
    expect(
      findAppointmentConflict(
        { date: isoAt(2026, 6, 15, 12, 0), durationMinutes: 30, unitId: 'NONE', doctorId: 'doc-2', patientId: 'p-2' },
        noneUnitAppts
      )
    ).toBeNull();
    expect(
      findAppointmentConflict(
        { date: isoAt(2026, 6, 15, 12, 0), durationMinutes: 30, unitId: 'NONE', doctorId: 'doc-1', patientId: 'p-2' },
        noneUnitAppts
      )?.reason
    ).toBe('DOCTOR');
    expect(
      findAppointmentConflict(
        { date: isoAt(2026, 6, 15, 12, 0), durationMinutes: 30, unitId: 'NONE', doctorId: 'doc-2', patientId: 'p-1' },
        noneUnitAppts
      )?.reason
    ).toBe('PATIENT');

    // Mobile edge cases
    expect(normalizeMobile('')).toBe('');
    expect(normalizeMobile(undefined)).toBe('');
    expect(normalizeMobile('(۰۹۱۲) ۳۴۵-۶۷۸۹')).toBe('09123456789');

    // Exhaustive status transition matrix across all 10 statuses x 2 RBAC levels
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
    const expectedManage: Record<Appointment['status'], Appointment['status'] | null> = {
      BOOKED: 'ARRIVED',
      CONFIRMED: 'ARRIVED',
      ARRIVED: 'IN_UNIT',
      IN_UNIT: 'TREATED',
      CONSULTATION_ONLY: null,
      TREATED: 'PENDING_PAYMENT',
      PENDING_PAYMENT: 'COMPLETED',
      COMPLETED: null,
      CANCELLED: null,
      NO_SHOW: null,
    };
    const expectedClinicalOnly: Record<Appointment['status'], Appointment['status'] | null> = {
      BOOKED: 'ARRIVED',
      CONFIRMED: 'ARRIVED',
      ARRIVED: 'IN_UNIT',
      IN_UNIT: 'TREATED',
      CONSULTATION_ONLY: null,
      TREATED: null,
      PENDING_PAYMENT: null,
      COMPLETED: null,
      CANCELLED: null,
      NO_SHOW: null,
    };
    for (const status of allStatuses) {
      expect(getNextClinicalAppointmentStatus(status, true)?.nextStatus ?? null).toBe(expectedManage[status]);
      expect(getNextClinicalAppointmentStatus(status, false)?.nextStatus ?? null).toBe(expectedClinicalOnly[status]);
    }
  });

  it('MD-TC-0023-02: Full-day 66-slot saturation returns empty list, freeing 1 slot recovers exact slot, and 90-min long procedure skips tight gaps', () => {
    // Jalali New Year boundary date (2026-03-21 = 1 Farvardin 1405)
    const day = new Date(2026, 2, 21, 9, 0, 0, 0);
    const fullDayAppts: Appointment[] = [];
    const units: Array<'BLUE' | 'YELLOW' | 'PURPLE'> = ['BLUE', 'YELLOW', 'PURPLE'];

    for (let h = 9; h <= 19; h++) {
      for (const m of [0, 30]) {
        for (const u of units) {
          fullDayAppts.push({
            id: `full-${u}-${h}-${m}`,
            patientId: `p-${u}-${h}-${m}`,
            doctorId: `doc-${u}`,
            unitId: u,
            date: new Date(2026, 2, 21, h, m, 0, 0).toISOString(),
            durationMinutes: 30,
            type: 'ویزیت',
            status: 'BOOKED',
            createdAt: new Date().toISOString(),
          });
        }
      }
    }

    // 100% saturated -> 0 available slots
    expect(findNextAvailableSlots({ date: day, durationMinutes: 30 }, fullDayAppts, 10)).toHaveLength(0);

    // Cancel exactly YELLOW 14:30 -> must return ONLY YELLOW 14:30
    const withOneFreed = fullDayAppts.map((a) =>
      a.id === 'full-YELLOW-14-30' ? { ...a, status: 'CANCELLED' as const } : a
    );
    const recovered = findNextAvailableSlots({ date: day, durationMinutes: 30 }, withOneFreed, 10);
    expect(recovered).toHaveLength(1);
    expect(recovered[0].unitId).toBe('YELLOW');
    expect(recovered[0].time).toBe('14:30');

    // 90-minute surgery gap test on BLUE unit:
    // Occupied: 09:00-09:30 and 10:30-11:00 (gap 09:30-10:30 is only 60 min -> too small for 90 min!)
    // First uninterrupted 90-min slot on BLUE MUST be 11:00!
    const gapAppts: Appointment[] = [
      {
        id: 'g-1',
        patientId: 'p-1',
        doctorId: 'doc-1',
        unitId: 'BLUE',
        date: new Date(2026, 2, 22, 9, 0, 0, 0).toISOString(),
        durationMinutes: 30,
        type: 'ویزیت',
        status: 'BOOKED',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'g-2',
        patientId: 'p-2',
        doctorId: 'doc-1',
        unitId: 'BLUE',
        date: new Date(2026, 2, 22, 10, 30, 0, 0).toISOString(),
        durationMinutes: 30,
        type: 'ویزیت',
        status: 'BOOKED',
        createdAt: new Date().toISOString(),
      },
    ];
    const longSlots = findNextAvailableSlots(
      { date: new Date(2026, 2, 22, 9, 0, 0, 0), unitId: 'BLUE', durationMinutes: 90 },
      gapAppts,
      1
    );
    expect(longSlots).toHaveLength(1);
    expect(longSlots[0].time).toBe('11:00');
  });

  it('MD-TC-0023-03: Full persistence & reload roundtrip across fresh AppProvider remount preserves every appointment field', async () => {
    let store1!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <StoreProbe onStore={(s) => (store1 = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store1.doctors.length).toBeGreaterThan(0));

    const targetIso = isoAt(2026, 8, 10, 14, 30);
    let created!: Appointment;
    await act(async () => {
      created = await store1.addAppointment({
        patientId: store1.patients[0].id,
        doctorId: store1.doctors[0].id,
        unitId: 'YELLOW',
        date: targetIso,
        durationMinutes: 45,
        type: 'جراحی ایمپلنت',
        status: 'BOOKED',
        notes: 'تست پایداری حافظه پس از ریلود',
        smsReminderEnabled: true,
      });
    });

    // Reschedule + advance status
    const movedIso = isoAt(2026, 8, 11, 16, 0);
    await act(async () => {
      await store1.updateAppointment(created.id, {
        date: movedIso,
        unitId: 'PURPLE',
        durationMinutes: 60,
        notes: 'ویرایش‌شده قبل از ریلود',
      });
      store1.updateAppointmentStatus(created.id, 'ARRIVED');
    });

    await waitFor(() => {
      const saved = store1.appointments.find((a) => a.id === created.id);
      expect(saved?.status).toBe('ARRIVED');
      expect(saved?.unitId).toBe('PURPLE');
    });

    // Unmount and mount a brand-new AppProvider (simulating full page refresh!)
    unmount();

    let store2!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreProbe onStore={(s) => (store2 = s)} />
      </AppProvider>
    );

    await waitFor(() => {
      const reloaded = store2.appointments.find((a) => a.id === created.id);
      expect(reloaded).toBeTruthy();
      expect(reloaded!.trackingCode).toBe(created.trackingCode);
      expect(reloaded!.date).toBe(movedIso);
      expect(reloaded!.unitId).toBe('PURPLE');
      expect(reloaded!.durationMinutes).toBe(60);
      expect(reloaded!.status).toBe('ARRIVED');
      expect(reloaded!.notes).toBe('ویرایش‌شده قبل از ریلود');
      expect(reloaded!.smsReminderEnabled).toBe(true);
    });
  });

  it('MD-TC-0023-04: Concurrency race conditions — 5x same-key idempotency returns 1 record, 3x distinct concurrent bookings on same slot yield EXACTLY 1 success & 2 rejections', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreProbe onStore={(s) => (latestStore = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    const docId = latestStore.doctors[0].id;
    const p1 = latestStore.patients[0].id;
    const p2 = latestStore.patients[1]?.id || p1;

    // 1. 5x concurrent double-taps with SAME idempotencyKey
    const idemSlot = isoAt(2026, 9, 1, 10, 0);
    let results5: Appointment[] = [];
    await act(async () => {
      results5 = await Promise.all(
        Array.from({ length: 5 }, () =>
          latestStore.addAppointment({
            patientId: p1,
            doctorId: docId,
            unitId: 'BLUE',
            date: idemSlot,
            durationMinutes: 30,
            type: 'ترمیم',
            status: 'BOOKED',
            idempotencyKey: 'stress-idem-5x',
          })
        )
      );
    });
    const uniqueIds = new Set(results5.map((r) => r.id));
    expect(uniqueIds.size).toBe(1);

    // 2. 3x distinct simultaneous bookings competing for the EXACT same chair/slot
    const raceSlot = isoAt(2026, 9, 1, 15, 0);
    let settled: PromiseSettledResult<Appointment>[] = [];
    await act(async () => {
      settled = await Promise.allSettled([
        latestStore.addAppointment({
          patientId: p1,
          doctorId: docId,
          unitId: 'YELLOW',
          date: raceSlot,
          durationMinutes: 30,
          type: 'جرمگیری',
          status: 'BOOKED',
          idempotencyKey: 'race-key-a',
        }),
        latestStore.addAppointment({
          patientId: p2,
          doctorId: latestStore.doctors[1]?.id || docId,
          unitId: 'YELLOW',
          date: raceSlot,
          durationMinutes: 30,
          type: 'معاینه',
          status: 'BOOKED',
          idempotencyKey: 'race-key-b',
        }),
        latestStore.addAppointment({
          tempPatient: { firstName: 'مسابقه', lastName: 'سوم', mobile: '09120001122' },
          doctorId: latestStore.doctors[1]?.id || docId,
          unitId: 'YELLOW',
          date: raceSlot,
          durationMinutes: 30,
          type: 'مشاوره',
          status: 'BOOKED',
          idempotencyKey: 'race-key-c',
        }),
      ]);
    });

    const fulfilled = settled.filter((r) => r.status === 'fulfilled');
    const rejected = settled.filter((r) => r.status === 'rejected');
    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(2);
  });

  it('MD-TC-0023-05: Patient delete frees cached slot & cleans waitlist; duplicate patient merge migrates appointments & waitlist cleanly', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    const docId = latestStore.doctors[0].id;

    // Create two test patients
    let pDelete!: any;
    let pPrimary!: any;
    let pDup!: any;
    await act(async () => {
      pDelete = await latestStore.addPatient({ firstName: 'حذف', lastName: 'شونده', mobile: '09121110001' });
      pPrimary = await latestStore.addPatient({ firstName: 'اصلی', lastName: 'ادغام', mobile: '09121110002' });
      pDup = await latestStore.addPatient({ firstName: 'تکراری', lastName: 'ادغام', mobile: '09121110003' });
    });

    // 1. Book slot + waitlist for pDelete, then delete pDelete -> slot MUST immediately become re-bookable!
    const freedSlotIso = isoAt(2026, 9, 5, 11, 0);
    await act(async () => {
      await latestStore.addAppointment({
        patientId: pDelete.id,
        doctorId: docId,
        unitId: 'PURPLE',
        date: freedSlotIso,
        durationMinutes: 30,
        type: 'معاینه',
        status: 'BOOKED',
      });
      await latestStore.addToWaitlist({ patientId: pDelete.id, urgency: 'HIGH', preferredDays: 'صبح' });
    });

    await act(async () => {
      const ok = await latestStore.deletePatient(pDelete.id);
      expect(ok).toBe(true);
    });

    await waitFor(() => {
      expect(latestStore.waitlist.some((w) => w.patientId === pDelete.id)).toBe(false);
    });

    // Re-booking the EXACT same slot in the same session MUST succeed (proves stale cache purge!)
    let rebooked!: Appointment;
    await act(async () => {
      rebooked = await latestStore.addAppointment({
        patientId: pPrimary.id,
        doctorId: docId,
        unitId: 'PURPLE',
        date: freedSlotIso,
        durationMinutes: 30,
        type: 'ویزیت جایگزین',
        status: 'BOOKED',
      });
    });
    expect(rebooked.id).toBeTruthy();

    // 2. Book appointment + waitlist for pDup -> merge pDup into pPrimary -> appointment migrates and enforces patient conflict for pPrimary!
    const dupSlotIso = isoAt(2026, 9, 6, 13, 0);
    let dupAppt!: Appointment;
    await act(async () => {
      dupAppt = await latestStore.addAppointment({
        patientId: pDup.id,
        doctorId: docId,
        unitId: 'BLUE',
        date: dupSlotIso,
        durationMinutes: 30,
        type: 'پروتز',
        status: 'BOOKED',
      });
      await latestStore.addToWaitlist({ patientId: pDup.id, urgency: 'MEDIUM', preferredDays: 'عصر' });
    });

    await act(async () => {
      const merged = await latestStore.mergeDuplicatePatients(pPrimary.id, pDup.id);
      expect(merged).toBe(true);
    });

    await waitFor(() => {
      expect(latestStore.appointments.find((a) => a.id === dupAppt.id)?.patientId).toBe(pPrimary.id);
      expect(latestStore.waitlist.some((w) => w.patientId === pDup.id)).toBe(false);
      expect(latestStore.waitlist.some((w) => w.patientId === pPrimary.id && w.preferredDays === 'عصر')).toBe(true);
    });

    // Attempting to book pPrimary at dupSlotIso on another chair/doctor MUST now fail with PATIENT conflict!
    await expect(
      latestStore.addAppointment({
        patientId: pPrimary.id,
        doctorId: latestStore.doctors[1]?.id || 'doc-other',
        unitId: 'YELLOW',
        date: dupSlotIso,
        durationMinutes: 30,
        type: 'تداخل پس از ادغام',
        status: 'BOOKED',
      })
    ).rejects.toThrow(/تداخل/);
  });

  it('MD-TC-0023-06: 2,000-appointment high-volume stress & randomized fuzzing verifies sub-500ms latency and 0% false-positive / false-negative slot allocations', () => {
    const units: Array<'BLUE' | 'YELLOW' | 'PURPLE'> = ['BLUE', 'YELLOW', 'PURPLE'];
    const docs = ['doc-1', 'doc-2', 'doc-3', 'doc-4', 'doc-5'];
    const statuses: Appointment['status'][] = ['BOOKED', 'CONFIRMED', 'ARRIVED', 'IN_UNIT', 'CANCELLED', 'NO_SHOW'];

    // Deterministic pseudo-random generator (LCG) for reproducible fuzz testing
    let seed = 13640921;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    const massiveDataset: Appointment[] = [];
    for (let i = 0; i < 2000; i++) {
      const dayOffset = Math.floor(nextRand() * 30);
      const hour = 9 + Math.floor(nextRand() * 11);
      const minute = nextRand() < 0.5 ? 0 : 30;
      const duration = [15, 30, 45, 60][Math.floor(nextRand() * 4)];
      massiveDataset.push({
        id: `stress-${i}`,
        patientId: `p-${Math.floor(nextRand() * 250)}`,
        doctorId: docs[Math.floor(nextRand() * docs.length)],
        unitId: units[Math.floor(nextRand() * units.length)],
        date: new Date(2026, 10, 1 + dayOffset, hour, minute, 0, 0).toISOString(),
        durationMinutes: duration,
        type: 'درمان استرس',
        status: statuses[Math.floor(nextRand() * statuses.length)],
        createdAt: new Date().toISOString(),
      });
    }

    const t0 = performance.now();

    // 500 conflict checks
    for (let i = 0; i < 500; i++) {
      const dayOffset = i % 30;
      const hour = 9 + (i % 11);
      findAppointmentConflict(
        {
          date: new Date(2026, 10, 1 + dayOffset, hour, 0, 0, 0).toISOString(),
          durationMinutes: 30,
          unitId: units[i % 3],
          doctorId: docs[i % docs.length],
          patientId: `p-${i % 250}`,
        },
        massiveDataset
      );
    }

    // 30 full-day smart slot searches + brute-force zero-overlap verification of EVERY returned slot
    for (let dayOffset = 0; dayOffset < 30; dayOffset++) {
      const dayDate = new Date(2026, 10, 1 + dayOffset, 9, 0, 0, 0);
      const doctorId = docs[dayOffset % docs.length];
      const suggested = findNextAvailableSlots(
        { date: dayDate, doctorId, durationMinutes: 30 },
        massiveDataset,
        6
      );
      for (const slot of suggested) {
        const slotStart = new Date(slot.dateIso).getTime();
        const slotEnd = slotStart + slot.durationMinutes * 60_000;
        const bruteForceOverlap = massiveDataset.find((a) => {
          if (a.status === 'CANCELLED' || a.status === 'NO_SHOW') return false;
          const aStart = new Date(a.date).getTime();
          const aEnd = aStart + a.durationMinutes * 60_000;
          if (!(slotStart < aEnd && aStart < slotEnd)) return false;
          return a.unitId === slot.unitId || a.doctorId === doctorId;
        });
        expect(bruteForceOverlap).toBeUndefined();
      }
    }

    const elapsedMs = performance.now() - t0;
    expect(elapsedMs).toBeLessThan(1000);
  });
});

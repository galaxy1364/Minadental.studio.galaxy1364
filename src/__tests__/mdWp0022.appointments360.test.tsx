import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Appointments from '../pages/Appointments';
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
  children,
}: {
  role?: 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT';
  onStore: (store: ReturnType<typeof useAppStore>) => void;
  children?: React.ReactNode;
}) {
  const store = useAppStore();
  useEffect(() => {
    store.switchClinicRole(
      role,
      role === 'ASSISTANT' ? 'دستیار آزمایشی' : role === 'DOCTOR' ? 'دکتر آزمایشی' : 'مهدی امیری'
    );
  }, [role]);
  useEffect(() => {
    onStore(store);
  });
  return <>{children}</>;
}

const makeIsoAt = (daysOffset: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

describe('MD-WP-0022 — Exhaustive Real-World 360° Appointments Testing Across All Permutations & Edge Cases', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0022-01: Exhaustive conflict engine permutation matrix (unit, doctor, registered patient, temp mobile normalization, touching boundaries, cancelled/no-show release, self-exclusion)', () => {
    // 1. Mobile normalization across Persian, Arabic, +98, 0098, 98, 10-digit formats
    expect(normalizeMobile('۰۹۱۲-۳۴۵-۶۷۸۹')).toBe('09123456789');
    expect(normalizeMobile('٠٩١٢٣٤٥٦٧٨٩')).toBe('09123456789');
    expect(normalizeMobile('+98 912 345 6789')).toBe('09123456789');
    expect(normalizeMobile('00989123456789')).toBe('09123456789');
    expect(normalizeMobile('989123456789')).toBe('09123456789');
    expect(normalizeMobile('9123456789')).toBe('09123456789');

    const baseDate = makeIsoAt(2, 10, 0); // 10:00 - 10:30
    const existing: Appointment[] = [
      {
        id: 'appt-active-1',
        patientId: 'p-1',
        doctorId: 'doc-1',
        unitId: 'BLUE',
        date: baseDate,
        durationMinutes: 30,
        type: 'عصب‌کشی',
        status: 'BOOKED',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'appt-temp-1',
        tempPatient: { firstName: 'سارا', lastName: 'موقت', mobile: '۰۹۱۲۷۷۷۸۸۹۹' },
        doctorId: 'doc-2',
        unitId: 'YELLOW',
        date: makeIsoAt(2, 11, 0), // 11:00 - 11:45
        durationMinutes: 45,
        type: 'جرمگیری',
        status: 'CONFIRMED',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'appt-cancelled-1',
        patientId: 'p-2',
        doctorId: 'doc-1',
        unitId: 'BLUE',
        date: makeIsoAt(2, 14, 0),
        durationMinutes: 30,
        type: 'معاینه',
        status: 'CANCELLED',
        createdAt: new Date().toISOString(),
      },
      {
        id: 'appt-noshow-1',
        patientId: 'p-3',
        doctorId: 'doc-2',
        unitId: 'PURPLE',
        date: makeIsoAt(2, 15, 0),
        durationMinutes: 30,
        type: 'معاینه',
        status: 'NO_SHOW',
        createdAt: new Date().toISOString(),
      },
    ];

    // 2. Unit conflicts: exact, partial start (09:45-10:15), partial end (10:15-10:45), contained (10:05-10:20), enveloping (09:30-11:00)
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 10, 0), durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-9', patientId: 'p-9' },
        existing
      )?.reason
    ).toBe('UNIT');
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 9, 45), durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-9', patientId: 'p-9' },
        existing
      )?.reason
    ).toBe('UNIT');
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 10, 15), durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-9', patientId: 'p-9' },
        existing
      )?.reason
    ).toBe('UNIT');
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 10, 5), durationMinutes: 15, unitId: 'BLUE', doctorId: 'doc-9', patientId: 'p-9' },
        existing
      )?.reason
    ).toBe('UNIT');
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 9, 30), durationMinutes: 90, unitId: 'BLUE', doctorId: 'doc-9', patientId: 'p-9' },
        existing
      )?.reason
    ).toBe('UNIT');

    // 3. Back-to-back touching boundaries MUST NOT conflict (09:30-10:00 and 10:30-11:00)
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 9, 30), durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-1', patientId: 'p-1' },
        existing
      )
    ).toBeNull();
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 10, 30), durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-1', patientId: 'p-1' },
        existing
      )
    ).toBeNull();

    // 4. Doctor conflict across DIFFERENT unit
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 10, 10), durationMinutes: 20, unitId: 'PURPLE', doctorId: 'doc-1', patientId: 'p-9' },
        existing
      )?.reason
    ).toBe('DOCTOR');

    // 5. Registered patient conflict across DIFFERENT unit and DIFFERENT doctor
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 10, 0), durationMinutes: 30, unitId: 'PURPLE', doctorId: 'doc-9', patientId: 'p-1' },
        existing
      )?.reason
    ).toBe('PATIENT');

    // 6. Temp patient mobile conflict across DIFFERENT unit & doctor despite +98 vs Persian digits
    expect(
      findAppointmentConflict(
        {
          date: makeIsoAt(2, 11, 15),
          durationMinutes: 30,
          unitId: 'PURPLE',
          doctorId: 'doc-9',
          tempPatientMobile: '+989127778899',
        },
        existing
      )?.reason
    ).toBe('PATIENT');

    // 7. CANCELLED & NO_SHOW appointments MUST NOT block new bookings
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 14, 0), durationMinutes: 30, unitId: 'BLUE', doctorId: 'doc-1', patientId: 'p-2' },
        existing
      )
    ).toBeNull();
    expect(
      findAppointmentConflict(
        { date: makeIsoAt(2, 15, 0), durationMinutes: 30, unitId: 'PURPLE', doctorId: 'doc-2', patientId: 'p-3' },
        existing
      )
    ).toBeNull();

    // 8. Rescheduling self-exclusion in conflict engine AND smart slot finder
    expect(
      findAppointmentConflict(
        {
          id: 'appt-active-1',
          date: makeIsoAt(2, 10, 0),
          durationMinutes: 45,
          unitId: 'BLUE',
          doctorId: 'doc-1',
          patientId: 'p-1',
        },
        existing
      )
    ).toBeNull();

    const targetDay = new Date();
    targetDay.setDate(targetDay.getDate() + 2);
    const slotsWithoutExclude = findNextAvailableSlots(
      { date: targetDay, unitId: 'BLUE', doctorId: 'doc-1', durationMinutes: 30 },
      existing,
      10
    );
    expect(slotsWithoutExclude.some((s) => s.time === '10:00')).toBe(false);

    const slotsWithExclude = findNextAvailableSlots(
      {
        date: targetDay,
        unitId: 'BLUE',
        doctorId: 'doc-1',
        durationMinutes: 30,
        excludeAppointmentId: 'appt-active-1',
      },
      existing,
      10
    );
    expect(slotsWithExclude.some((s) => s.time === '10:00')).toBe(true);
  });

  it('MD-TC-0022-02: Store lifecycle guards — cancelled/no-show frees slot despite idempotency cache, duplicate double-tap returns single record, invalid inputs rejected', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreProbe onStore={(s) => (latestStore = s)} />
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));
    const docId = latestStore.doctors[0].id;
    const p1 = latestStore.patients[0].id;
    const p2 = latestStore.patients[1]?.id || latestStore.patients[0].id;
    const slotDate = makeIsoAt(5, 16, 0);

    // 1. Validation rejections
    await expect(
      latestStore.addAppointment({
        patientId: p1,
        doctorId: docId,
        unitId: 'BLUE',
        date: 'not-a-date',
        durationMinutes: 30,
        type: 'معاینه',
        status: 'BOOKED',
      })
    ).rejects.toThrow(/نامعتبر/);

    await expect(
      latestStore.addAppointment({
        patientId: p1,
        doctorId: '',
        unitId: 'BLUE',
        date: slotDate,
        durationMinutes: 30,
        type: 'معاینه',
        status: 'BOOKED',
      })
    ).rejects.toThrow(/الزامی/);

    await expect(
      latestStore.addAppointment({
        patientId: p1,
        doctorId: docId,
        unitId: 'BLUE',
        date: slotDate,
        durationMinutes: 0,
        type: 'معاینه',
        status: 'BOOKED',
      })
    ).rejects.toThrow(/بین ۵ تا ۲۴۰/);

    // 2. Concurrent double-tap idempotency creates ONLY ONE appointment
    let firstBooking!: Appointment;
    let secondBooking!: Appointment;
    await act(async () => {
      [firstBooking, secondBooking] = await Promise.all([
        latestStore.addAppointment({
          patientId: p1,
          doctorId: docId,
          unitId: 'BLUE',
          date: slotDate,
          durationMinutes: 30,
          type: 'ترمیم',
          status: 'BOOKED',
          idempotencyKey: 'double-tap-key-1',
        }),
        latestStore.addAppointment({
          patientId: p1,
          doctorId: docId,
          unitId: 'BLUE',
          date: slotDate,
          durationMinutes: 30,
          type: 'ترمیم',
          status: 'BOOKED',
          idempotencyKey: 'double-tap-key-1',
        }),
      ]);
    });
    expect(firstBooking.id).toBe(secondBooking.id);
    expect(firstBooking.trackingCode).toMatch(/^APT-/);

    // 3. Second distinct booking on same slot MUST fail while active
    await expect(
      latestStore.addAppointment({
        patientId: p2,
        doctorId: docId,
        unitId: 'BLUE',
        date: slotDate,
        durationMinutes: 30,
        type: 'معاینه',
        status: 'BOOKED',
      })
    ).rejects.toThrow(/تداخل/);

    // 4. Cancel the newly booked appointment -> stale cache MUST NOT block re-booking the freed slot!
    act(() => {
      latestStore.updateAppointmentStatus(firstBooking.id, 'CANCELLED');
    });

    await waitFor(() => {
      expect(latestStore.appointments.find((a) => a.id === firstBooking.id)?.status).toBe('CANCELLED');
    });

    let rebookedAfterCancel!: Appointment;
    await act(async () => {
      rebookedAfterCancel = await latestStore.addAppointment({
        patientId: p2,
        doctorId: docId,
        unitId: 'BLUE',
        date: slotDate,
        durationMinutes: 30,
        type: 'جرمگیری',
        status: 'BOOKED',
      });
    });
    expect(rebookedAfterCancel.id).not.toBe(firstBooking.id);

    // 5. Mark NO_SHOW -> slot frees up immediately again!
    act(() => {
      latestStore.updateAppointmentStatus(rebookedAfterCancel.id, 'NO_SHOW');
    });
    await waitFor(() => {
      expect(latestStore.appointments.find((a) => a.id === rebookedAfterCancel.id)?.status).toBe('NO_SHOW');
    });

    let rebookedAfterNoShow!: Appointment;
    await act(async () => {
      rebookedAfterNoShow = await latestStore.addAppointment({
        patientId: p1,
        doctorId: docId,
        unitId: 'BLUE',
        date: slotDate,
        durationMinutes: 30,
        type: 'ویزیت مجدد',
        status: 'BOOKED',
      });
    });
    expect(rebookedAfterNoShow.trackingCode).toMatch(/^APT-/);
  });

  it('MD-TC-0022-03: True in-place rescheduling updates existing appointment without duplicating, preserves trackingCode, and blocks conflicting target slots', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.appointments.length).toBeGreaterThan(0));

    // Book a fresh appointment today with an explicit APT- trackingCode so we can assert exact preservation
    let targetAppt!: Appointment;
    await act(async () => {
      targetAppt = await latestStore.addAppointment({
        patientId: latestStore.patients[0].id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'PURPLE',
        date: makeIsoAt(0, 18, 0),
        durationMinutes: 30,
        type: 'ویزیت عمومی',
        status: 'BOOKED',
      });
    });
    expect(targetAppt.trackingCode).toMatch(/^APT-/);
    const initialCount = latestStore.appointments.length;
    const originalTrackingCode = targetAppt.trackingCode;

    // Click 1-click reschedule button on the card
    const rescheduleBtn = await screen.findByTestId(`appt-reschedule-btn-${targetAppt.id}`);
    fireEvent.click(rescheduleBtn);

    // Modal opens immediately on Step 2 with doctors wheel visible and "تغییر زمان و ویرایش نوبت" title
    await waitFor(() => {
      expect(screen.getByTestId('add-appointment-modal-shell')).toBeTruthy();
      expect(screen.getByTestId('wheel-picker-doctors')).toBeTruthy();
      expect(screen.getByText('تغییر زمان و ویرایش نوبت')).toBeTruthy();
    });

    // Advance to Step 3 (Date & Time)
    fireEvent.click(screen.getByText('مرحله بعد'));
    await waitFor(() => {
      expect(screen.getByTestId('wheel-picker-times')).toBeTruthy();
    });

    // Pick a free late-evening slot (19:30) from wheel-picker-times
    const timeWheel = screen.getByTestId('wheel-picker-times');
    const slot1930 = Array.from(timeWheel.querySelectorAll('button')).find(
      (btn) => btn.textContent?.includes('۱۹:۳۰') && !(btn as HTMLButtonElement).disabled
    );
    expect(slot1930).toBeTruthy();
    fireEvent.click(slot1930!);

    // Advance to Step 4 (Final confirm)
    fireEvent.click(screen.getByText('مرحله بعد'));
    const saveBtn = await screen.findByText('ذخیره تغییرات نوبت');
    fireEvent.click(saveBtn);

    // Verify success screen shows preserved tracking code and NO duplicate appointment was created
    await waitFor(() => {
      expect(screen.getByTestId('appointment-tracking-code')).toBeTruthy();
      expect(latestStore.appointments.length).toBe(initialCount);
      const updated = latestStore.appointments.find((a) => a.id === targetAppt!.id)!;
      expect(updated.trackingCode).toBe(originalTrackingCode);
      expect(new Date(updated.date).getHours()).toBe(19);
      expect(new Date(updated.date).getMinutes()).toBe(30);
    });

    // Also verify conflicting reschedule via updateAppointment is rejected
    const anotherSlot = makeIsoAt(6, 11, 0);
    const docId = latestStore.doctors[0].id;
    let blocker!: Appointment;
    await act(async () => {
      blocker = await latestStore.addAppointment({
        patientId: latestStore.patients[1]?.id || latestStore.patients[0].id,
        doctorId: docId,
        unitId: 'PURPLE',
        date: anotherSlot,
        durationMinutes: 30,
        type: 'جراحی',
        status: 'BOOKED',
      });
    });

    await expect(
      latestStore.updateAppointment(targetAppt!.id, {
        date: anotherSlot,
        unitId: 'PURPLE',
        doctorId: docId,
      })
    ).rejects.toThrow(/تداخل/);
    expect(blocker.id).toBeTruthy();
  });

  it('MD-TC-0022-04: Step 3 dynamic conflict guard blocks extending duration into an adjacent appointment and recovers when shortened', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    // Book a blocker today at 18:30 on PURPLE unit for doctor[1] (or doctor[0])
    const docId = latestStore.doctors[0].id;
    const p1 = latestStore.patients[0];
    const p2 = latestStore.patients[1] || latestStore.patients[0];
    await act(async () => {
      await latestStore.addAppointment({
        patientId: p2.id,
        doctorId: docId,
        unitId: 'PURPLE',
        date: makeIsoAt(0, 18, 30),
        durationMinutes: 30,
        type: 'درمان ریشه',
        status: 'BOOKED',
      });
    });

    // Open New Appointment modal via timeline / add button
    fireEvent.click(screen.getByTestId('appointments-add-btn'));
    await waitFor(() => expect(screen.getByTestId('appt-recent-patients-list')).toBeTruthy());

    // Select first patient and advance to Step 2
    fireEvent.click(screen.getByTestId(`appt-patient-option-${p1.id}`));
    fireEvent.click(screen.getByText('مرحله بعد'));
    await waitFor(() => expect(screen.getByTestId('wheel-picker-units')).toBeTruthy());

    // Select PURPLE unit and a procedure type on Step 2
    const unitWheel = screen.getByTestId('wheel-picker-units');
    const purpleBtn = Array.from(unitWheel.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('یونیت بنفش')
    );
    expect(purpleBtn).toBeTruthy();
    fireEvent.click(purpleBtn!);

    const typeWheel = screen.getByTestId('wheel-picker-types');
    const visitBtn = Array.from(typeWheel.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('ویزیت عمومی')
    );
    expect(visitBtn).toBeTruthy();
    fireEvent.click(visitBtn!);

    // Go to Step 3
    fireEvent.click(screen.getByText('مرحله بعد'));
    await waitFor(() => expect(screen.getByTestId('wheel-picker-times')).toBeTruthy());

    // Pick 18:00 (with default 30 min -> 18:00-18:30, touching 18:30 cleanly without conflict!)
    const timeWheel = screen.getByTestId('wheel-picker-times');
    const slot1800 = Array.from(timeWheel.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('۱۸:۰۰')
    );
    expect(slot1800).toBeTruthy();
    fireEvent.click(slot1800!);

    expect(screen.queryByTestId('modal-time-conflict-warning')).toBeNull();

    // Now extend duration to 60 min (18:00-19:00 -> overlaps 18:30!)
    const durationWheel = screen.getByTestId('wheel-picker-durations');
    const dur60Btn = Array.from(durationWheel.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('۶۰')
    );
    expect(dur60Btn).toBeTruthy();
    fireEvent.click(dur60Btn!);

    // Conflict warning MUST appear and "مرحله بعد" MUST be disabled!
    await waitFor(() => {
      expect(screen.getByTestId('modal-time-conflict-warning')).toBeTruthy();
    });
    const nextBtn = screen.getByText('مرحله بعد').closest('button') as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(true);

    // Shorten duration back to 15 min -> conflict resolves and button re-enables
    const dur15Btn = Array.from(durationWheel.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('۱۵')
    );
    fireEvent.click(dur15Btn!);
    await waitFor(() => {
      expect(screen.queryByTestId('modal-time-conflict-warning')).toBeNull();
      expect(nextBtn.disabled).toBe(false);
    });
  });

  it('MD-TC-0022-05: Temp patient validation blocks blank/short mobile and concurrent conversion merges multiple temp appointments into ONE patient without duplicates', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    // UI check: whitespace-only temp patient fields keep "مرحله بعد" disabled
    fireEvent.click(screen.getByTestId('appointments-add-btn'));
    fireEvent.click(screen.getByTestId('appt-toggle-quick-new-patient'));
    const nextBtn = screen.getByText('مرحله بعد').closest('button') as HTMLButtonElement;
    expect(nextBtn.disabled).toBe(true);

    const firstNameInput = screen.getByPlaceholderText('نام');
    const lastNameInput = screen.getByPlaceholderText('نام خانوادگی');
    const mobileInput = screen.getByPlaceholderText('موبایل');
    fireEvent.change(firstNameInput, { target: { value: '   ' } });
    fireEvent.change(lastNameInput, { target: { value: '   ' } });
    fireEvent.change(mobileInput, { target: { value: '0912' } });
    expect(nextBtn.disabled).toBe(true);

    // Close modal
    fireEvent.click(screen.getByTestId('add-appt-close-btn'));

    // Book 2 temp appointments with different phone formatting for the SAME caller
    const docId = latestStore.doctors[0].id;
    let tempAppt1!: Appointment;
    let tempAppt2!: Appointment;
    await act(async () => {
      tempAppt1 = await latestStore.addAppointment({
        tempPatient: { firstName: 'مهسا', lastName: 'رضوی', mobile: '۰۹۳۵۱۱۱۲۲۳۳' },
        doctorId: docId,
        unitId: 'BLUE',
        date: makeIsoAt(7, 10, 0),
        durationMinutes: 30,
        type: 'معاینه اولیه',
        status: 'BOOKED',
      });
      tempAppt2 = await latestStore.addAppointment({
        tempPatient: { firstName: 'مهسا', lastName: 'رضوی', mobile: '+989351112233' },
        doctorId: docId,
        unitId: 'YELLOW',
        date: makeIsoAt(8, 11, 0),
        durationMinutes: 30,
        type: 'جرمگیری',
        status: 'BOOKED',
      });
    });

    const patientCountBefore = latestStore.patients.length;

    // Concurrent double-click conversion must create ONLY ONE permanent patient and link BOTH appointments
    let converted1: any;
    let converted2: any;
    await act(async () => {
      [converted1, converted2] = await Promise.all([
        latestStore.convertTempAppointmentToPatient(tempAppt1.id),
        latestStore.convertTempAppointmentToPatient(tempAppt1.id),
      ]);
    });

    expect(converted1).toBeTruthy();
    expect(converted1.id).toBe(converted2.id);

    await waitFor(() => {
      expect(latestStore.patients.length).toBe(patientCountBefore + 1);
      const linked1 = latestStore.appointments.find((a) => a.id === tempAppt1.id)!;
      const linked2 = latestStore.appointments.find((a) => a.id === tempAppt2.id)!;
      expect(linked1.patientId).toBe(converted1.id);
      expect(linked1.tempPatient).toBeUndefined();
      expect(linked2.patientId).toBe(converted1.id);
      expect(linked2.tempPatient).toBeUndefined();
    });
  });

  it('MD-TC-0022-06: Waitlist cancellation safety — cancelling modal keeps patient WAITING; completing booking transitions waitlist item to SCHEDULED', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.waitlist.some((w) => w.status === 'WAITING')).toBe(true));
    const initialWaiting = latestStore.waitlist.filter((w) => w.status === 'WAITING');
    const firstWaitingId = initialWaiting[0].id;

    // 1. Open Waitlist -> click 1-click book -> CLOSE modal without saving!
    fireEvent.click(screen.getByTestId('appointments-open-waitlist-btn'));
    const bookNowBtn = await screen.findByTestId(`waitlist-book-now-btn-${firstWaitingId}`);
    fireEvent.click(bookNowBtn);

    await waitFor(() => expect(screen.getByTestId('add-appointment-modal-shell')).toBeTruthy());
    fireEvent.click(screen.getByTestId('add-appt-close-btn'));

    // Patient MUST still be WAITING (bug regression check!)
    await waitFor(() => {
      expect(screen.queryByTestId('add-appointment-modal-shell')).toBeNull();
    });
    expect(latestStore.waitlist.find((w) => w.id === firstWaitingId)?.status).toBe('WAITING');

    // 2. Reopen Waitlist -> click 1-click book -> actually complete express booking!
    fireEvent.click(screen.getByTestId('appointments-open-waitlist-btn'));
    const bookNowBtn2 = await screen.findByTestId(`waitlist-book-now-btn-${firstWaitingId}`);
    fireEvent.click(bookNowBtn2);

    const expressBtn = await screen.findByTestId('modal-express-book-btn');
    fireEvent.click(expressBtn);

    // Express button jumps directly to Step 4 confirmation -> click final submit
    const confirmSubmitBtn = await screen.findByText('ثبت نهایی نوبت');
    fireEvent.click(confirmSubmitBtn);

    await waitFor(() => {
      expect(screen.getByTestId('appointment-tracking-code')).toBeTruthy();
      expect(latestStore.waitlist.find((w) => w.id === firstWaitingId)?.status).toBe('SCHEDULED');
    });
  });

  it('MD-TC-0022-07: Full clinical status lifecycle & strict RBAC isolation (MANAGER vs DOCTOR vs ASSISTANT)', async () => {
    // 1. Clinical workflow engine check
    expect(getNextClinicalAppointmentStatus('BOOKED', true)?.nextStatus).toBe('ARRIVED');
    expect(getNextClinicalAppointmentStatus('ARRIVED', true)?.nextStatus).toBe('IN_UNIT');
    expect(getNextClinicalAppointmentStatus('IN_UNIT', true)?.nextStatus).toBe('TREATED');
    expect(getNextClinicalAppointmentStatus('TREATED', true)?.nextStatus).toBe('PENDING_PAYMENT');
    expect(getNextClinicalAppointmentStatus('PENDING_PAYMENT', true)?.nextStatus).toBe('COMPLETED');
    expect(getNextClinicalAppointmentStatus('TREATED', false)).toBeNull(); // Doctor/Assistant cannot move to finance

    let latestStore!: ReturnType<typeof useAppStore>;
    const { rerender } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));
    let appt!: Appointment;
    await act(async () => {
      appt = await latestStore.addAppointment({
        patientId: latestStore.patients[0].id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'BLUE',
        date: makeIsoAt(0, 17, 0),
        durationMinutes: 30,
        type: 'پروتز ثابت',
        status: 'BOOKED',
      });
    });

    // Advance full lifecycle as MANAGER
    for (const nextStatus of ['ARRIVED', 'IN_UNIT', 'TREATED', 'PENDING_PAYMENT', 'COMPLETED'] as const) {
      act(() => {
        latestStore.updateAppointmentStatus(appt.id, nextStatus);
      });
      await waitFor(() => {
        expect(latestStore.appointments.find((a) => a.id === appt.id)?.status).toBe(nextStatus);
      });
    }

    // Switch role to ASSISTANT (no canManageAppointments, no canViewFinance)
    rerender(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe role="ASSISTANT" onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => {
      expect(latestStore.canManageAppointments).toBe(false);
      expect(latestStore.canViewFinance).toBe(false);
    });

    // Reset to TREATED (allowed for assistant)
    act(() => {
      latestStore.updateAppointmentStatus(appt.id, 'TREATED');
    });
    await waitFor(() => {
      expect(latestStore.appointments.find((a) => a.id === appt.id)?.status).toBe('TREATED');
    });

    // Attempting CANCELLED / PENDING_PAYMENT / COMPLETED via updateAppointmentStatus MUST be blocked silently
    for (const forbidden of ['CANCELLED', 'PENDING_PAYMENT', 'COMPLETED'] as const) {
      act(() => {
        latestStore.updateAppointmentStatus(appt.id, forbidden);
      });
      expect(latestStore.appointments.find((a) => a.id === appt.id)?.status).toBe('TREATED');
    }

    // Attempting forbidden status via updateAppointment MUST reject
    await expect(latestStore.updateAppointment(appt.id, { status: 'CANCELLED' })).rejects.toThrow(/عدم دسترسی/);

    // Financial debt badges MUST be hidden
    expect(screen.queryAllByTestId(/^appt-debt-badge-/).length).toBe(0);
  });

  it('MD-TC-0022-08: Normalized multi-field search (Persian digits, Arabic ي/ك, APT- tracking code), all 4 view modes, freed timeline slot, and Jalali calendar Escape dismissal', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    // Add a distinctive temp appointment today at 13:00 on PURPLE unit
    let customAppt!: Appointment;
    await act(async () => {
      customAppt = await latestStore.addAppointment({
        tempPatient: { firstName: 'کریمی', lastName: 'آزمایشی', mobile: '09128889900' },
        doctorId: latestStore.doctors[0].id,
        unitId: 'PURPLE',
        date: makeIsoAt(0, 13, 0),
        durationMinutes: 30,
        type: 'لامینیت سرامیکی',
        status: 'BOOKED',
      });
    });

    // Open search and test Persian digits mobile search
    fireEvent.click(screen.getByTestId('appointments-search-toggle-btn'));
    const searchInput = screen.getByTestId('appointments-search-input');

    fireEvent.change(searchInput, { target: { value: '۰۹۱۲۸۸۸۹۹۰۰' } });
    await waitFor(() => {
      expect(screen.getByTestId(`appointment-card-${customAppt.id}`)).toBeTruthy();
    });

    // Test Arabic ك / ي normalization against Persian کریمی
    fireEvent.change(searchInput, { target: { value: 'كريمي' } });
    await waitFor(() => {
      expect(screen.getByTestId(`appointment-card-${customAppt.id}`)).toBeTruthy();
    });

    // Test APT- tracking code search
    fireEvent.change(searchInput, { target: { value: customAppt.trackingCode! } });
    await waitFor(() => {
      expect(screen.getByTestId(`appointment-card-${customAppt.id}`)).toBeTruthy();
    });

    // Test zero-result empty state
    fireEvent.change(searchInput, { target: { value: 'عبارت-ناموجود-۹۹۹۹۹' } });
    await waitFor(() => {
      expect(screen.getByText('نوبتی در این فیلتر یافت نشد')).toBeTruthy();
    });

    // Clear search
    fireEvent.change(searchInput, { target: { value: '' } });

    // Switch to TIMELINE view -> 13:00 PURPLE is currently occupied (no timeline-slot-PURPLE-13 button)
    fireEvent.click(screen.getByTestId('appointments-view-timeline'));
    await waitFor(() => expect(screen.getByTestId('appointments-day-timeline')).toBeTruthy());
    expect(screen.queryByTestId('timeline-slot-PURPLE-13')).toBeNull();

    // Cancel customAppt -> 13:00 PURPLE slot MUST immediately become bookable in TIMELINE view!
    act(() => {
      latestStore.updateAppointmentStatus(customAppt.id, 'CANCELLED');
    });
    await waitFor(() => {
      expect(screen.getByTestId('timeline-slot-PURPLE-13')).toBeTruthy();
    });

    // Switch to WEEK view & UNIT view cleanly
    fireEvent.click(screen.getByTestId('appointments-view-week'));
    await waitFor(() => expect(screen.getByTestId('appointments-week-timeline')).toBeTruthy());

    fireEvent.click(screen.getByTestId('appointments-view-unit'));
    await waitFor(() => expect(screen.getByText('یونیت آبی')).toBeTruthy());

    // Open Jalali calendar portal and dismiss with Escape key
    fireEvent.click(screen.getByTestId('appointments-calendar-toggle-btn'));
    await waitFor(() => expect(screen.getByTestId('appointments-calendar-portal')).toBeTruthy());
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByTestId('appointments-calendar-portal')).toBeNull());
  });
});

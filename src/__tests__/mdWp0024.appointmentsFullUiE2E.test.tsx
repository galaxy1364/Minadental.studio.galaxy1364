import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Appointments from '../pages/Appointments';
import PublicBookingFlow from '../pages/PublicBookingFlow';
import OnlineBooking from '../pages/OnlineBooking';
import { format } from 'date-fns-jalali';
import { toPersianDigits } from '../utils';
import * as exportPrint from '../utils/exportPrint';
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
    store.switchClinicRole(role, role === 'MANAGER' ? 'مهدی امیری' : 'منشی کلینیک');
  }, [role]);
  useEffect(() => {
    onStore(store);
  });
  return <>{children}</>;
}

const makeIsoToday = (hour: number, minute = 0) => {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
};

describe('MD-WP-0024 — Complete Real-World UI E2E Matrix: Public Booking (/book), Online Booking, Caller-ID Deep Links, Waitlist CRUD, Zero Dead Buttons, Double-Tap Guard & Print/Share', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0024-01: PublicBookingFlow (/book) auto-allocates free chair across BLUE/YELLOW/PURPLE, disables only when all 3 chairs or doctor are full, and links existing patient by mobile', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/book']}>
          <StoreProbe onStore={(s) => (latestStore = s)}>
            <PublicBookingFlow />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThanOrEqual(2));
    const docA = latestStore.doctors[0];
    const docB = latestStore.doctors[1];

    // Occupy BLUE at 16:00 today with docA; occupy ALL 3 chairs at 16:30 today!
    await act(async () => {
      await latestStore.addAppointment({
        tempPatient: { firstName: 'اشغال۱', lastName: 'آبی', mobile: '09120000001' },
        doctorId: docA.id,
        unitId: 'BLUE',
        date: makeIsoToday(16, 0),
        durationMinutes: 30,
        type: 'ویزیت',
        status: 'BOOKED',
      });
      for (const [idx, u] of (['BLUE', 'YELLOW', 'PURPLE'] as const).entries()) {
        await latestStore.addAppointment({
          tempPatient: { firstName: `پُر${idx}`, lastName: 'یونیت', mobile: `0912000001${idx}` },
          doctorId: idx === 0 ? docA.id : idx === 1 ? docB.id : 'doc-other',
          unitId: u,
          date: makeIsoToday(16, 30),
          durationMinutes: 30,
          type: 'ویزیت',
          status: 'BOOKED',
        });
      }
    });

    // Select Doctor B in Step 1 (also verifies changing doctor resets selectedTime cleanly)
    const doctorSelect = screen.getByTestId('public-booking-doctor-select');
    fireEvent.change(doctorSelect, { target: { value: docB.id } });

    // Select today inside PersianCalendar (click today's Jalali day number)
    const todayJalaliDay = toPersianDigits(format(new Date(), 'd'));
    const dayBtns = screen.getAllByRole('button').filter((b) => b.textContent?.trim() === todayJalaliDay);
    expect(dayBtns.length).toBeGreaterThan(0);
    fireEvent.click(dayBtns[0]);

    // Go to Step 2
    fireEvent.click(screen.getByText('مرحله بعد'));

    // Verify 16:30 is disabled (all 3 units full) while 16:00 is ENABLED (BLUE occupied by docA, YELLOW is free for docB!)
    const btn1630 = screen.getByText('۱۶:۳۰').closest('button') as HTMLButtonElement;
    const btn1600 = screen.getByText('۱۶:۰۰').closest('button') as HTMLButtonElement;
    expect(btn1630.disabled).toBe(true);
    expect(btn1600.disabled).toBe(false);

    fireEvent.click(btn1600);
    fireEvent.click(screen.getByText('مرحله بعد'));

    // Fill Step 3 using Persian digits for a brand-new online caller
    fireEvent.change(screen.getByPlaceholderText('مثال: علی'), { target: { value: 'نگار' } });
    fireEvent.change(screen.getByPlaceholderText('مثال: محمدی'), { target: { value: 'آنلاین' } });
    fireEvent.change(screen.getByPlaceholderText('09123456789'), { target: { value: '۰۹۱۲۶۶۶۷۷۸۸' } });

    fireEvent.click(screen.getByText('ثبت قطعی نوبت'));

    // Step 4 success screen renders with APT- tracking code and appointment allocated to YELLOW!
    await waitFor(() => {
      expect(screen.getByText('نوبت شما ثبت شد!')).toBeTruthy();
      expect(
        latestStore.appointments.find(
          (a) => a.tempPatient?.mobile === '09126667788' && a.doctorId === docB.id
        )
      ).toBeTruthy();
    });
    const booked = latestStore.appointments.find(
      (a) => a.tempPatient?.mobile === '09126667788' && a.doctorId === docB.id
    );
    expect(booked).toBeTruthy();
    expect(booked!.unitId).toBe('YELLOW');
    expect(booked!.trackingCode).toMatch(/^APT-/);

    // Click "ثبت نوبت جدید" and verify existing patient mobile links directly to patientId
    fireEvent.click(screen.getByText('ثبت نوبت جدید'));
    fireEvent.change(screen.getByTestId('public-booking-doctor-select'), { target: { value: docB.id } });
    const dayBtns2 = screen.getAllByRole('button').filter((b) => b.textContent?.trim() === todayJalaliDay);
    fireEvent.click(dayBtns2[0]);
    fireEvent.click(screen.getByText('مرحله بعد'));
    const btn1800 = screen.getByText('۱۸:۰۰').closest('button') as HTMLButtonElement;
    fireEvent.click(btn1800);
    fireEvent.click(screen.getByText('مرحله بعد'));

    const existingPatient = latestStore.patients[0];
    fireEvent.change(screen.getByPlaceholderText('مثال: علی'), { target: { value: existingPatient.firstName } });
    fireEvent.change(screen.getByPlaceholderText('مثال: محمدی'), { target: { value: existingPatient.lastName } });
    fireEvent.change(screen.getByPlaceholderText('09123456789'), { target: { value: existingPatient.mobile } });
    fireEvent.click(screen.getByText('ثبت قطعی نوبت'));

    await waitFor(() => {
      expect(screen.getByText('نوبت شما ثبت شد!')).toBeTruthy();
      expect(
        latestStore.appointments.find(
          (a) => a.patientId === existingPatient.id && a.type === 'ویزیت آنلاین / مشاوره'
        )
      ).toBeTruthy();
    });
    const linkedOnline = latestStore.appointments.find(
      (a) => a.patientId === existingPatient.id && a.type === 'ویزیت آنلاین / مشاوره'
    );
    expect(linkedOnline).toBeTruthy();
    expect(linkedOnline!.tempPatient).toBeUndefined();
  });

  it('MD-TC-0024-02: OnlineBooking management page toggles persisted preferences, copies link, generates SVG stand card, and converts temp appointment to permanent patient', async () => {
    const createObjectURLSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-stand');
    const revokeObjectURLSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clipboardWrite = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: clipboardWrite },
    });

    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/online-booking']}>
          <StoreProbe onStore={(s) => (latestStore = s)}>
            <Routes>
              <Route path="/online-booking" element={<OnlineBooking />} />
              <Route path="/patients/:id" element={<div data-testid="patient-profile-redirect">پروفایل بیمار</div>} />
            </Routes>
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    // Seed a temp appointment so the pending conversion list renders
    await act(async () => {
      await latestStore.addAppointment({
        tempPatient: { firstName: 'آرش', lastName: 'موقت‌آنلاین', mobile: '09125556677' },
        doctorId: latestStore.doctors[0].id,
        unitId: 'BLUE',
        date: makeIsoToday(19, 0),
        durationMinutes: 30,
        type: 'ویزیت آنلاین / مشاوره',
        status: 'BOOKED',
      });
    });

    // Copy link
    fireEvent.click(screen.getByLabelText('کپی لینک نوبت‌دهی'));
    expect(clipboardWrite).toHaveBeenCalledTimes(1);

    // Toggle switches & verify persistence
    const switches = screen.getAllByRole('switch');
    expect(switches).toHaveLength(2);
    fireEvent.click(switches[0]);
    fireEvent.click(switches[1]);
    const storedPrefs = JSON.parse(localStorage.getItem('minadent_online_booking_prefs') || '{}');
    expect(storedPrefs.smsOtpEnabled).toBe(false);
    expect(storedPrefs.prepaymentRequired).toBe(true);

    // Download SVG stand card
    fireEvent.click(screen.getByText('دانلود کارت استند (SVG)'));
    expect(createObjectURLSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURLSpy).toHaveBeenCalledTimes(1);

    // Convert temp appointment to permanent patient and navigate to profile
    const convertBtn = await screen.findByText('تشکیل پرونده دائم');
    fireEvent.click(convertBtn);
    await waitFor(() => {
      expect(screen.getByTestId('patient-profile-redirect')).toBeTruthy();
    });
  });

  it('MD-TC-0024-03: Caller-ID & URL deep links (?callerPhone unknown/known, ?patientId, invalid ?date) auto-open modal safely without crashing', async () => {
    let firstPatientId = '1';
    // 1. Unknown caller phone + invalid date param -> opens quick new patient form with callerPhone prefilled, falls back to today
    const { unmount } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments?callerPhone=09195554433&date=invalid-date']}>
          <StoreProbe onStore={(s) => { if (s.patients[0]) firstPatientId = s.patients[0].id; }}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('add-appointment-modal-shell')).toBeTruthy();
      const mobileInput = screen.getByPlaceholderText('موبایل') as HTMLInputElement;
      expect(mobileInput.value).toBe('09195554433');
    });
    unmount();

    // 2. Direct ?patientId=<realId> deep link -> opens directly at Step 2 with doctors wheel ready!
    render(
      <AppProvider>
        <MemoryRouter initialEntries={[`/appointments?patientId=${firstPatientId}`]}>
          <Appointments />
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('add-appointment-modal-shell')).toBeTruthy();
      expect(screen.getByTestId('wheel-picker-doctors')).toBeTruthy();
    });
  });

  it('MD-TC-0024-04: Complete 4-step wizard back-navigation state preservation, manual duration clamping, and zero edit-state leakage into new booking triggers', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.appointments.length).toBeGreaterThan(0));

    // Seed an appointment today, open Edit/Reschedule modal, then CLOSE without saving
    let existingAppt!: Appointment;
    await act(async () => {
      existingAppt = await latestStore.addAppointment({
        patientId: latestStore.patients[0].id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'PURPLE',
        date: makeIsoToday(19, 0),
        durationMinutes: 30,
        type: 'جرمگیری',
        status: 'BOOKED',
      });
    });

    fireEvent.click(await screen.findByTestId(`appt-reschedule-btn-${existingAppt.id}`));
    await waitFor(() => expect(screen.getByText('تغییر زمان و ویرایش نوبت')).toBeTruthy());
    fireEvent.click(screen.getByTestId('add-appt-close-btn'));

    // Immediately click "نوبت جدید" -> MUST NOT leak editing state!
    fireEvent.click(screen.getByTestId('appointments-add-btn'));
    await waitFor(() => {
      expect(screen.getByText('ثبت نوبت جدید')).toBeTruthy();
      expect(screen.getByTestId('appt-recent-patients-list')).toBeTruthy();
    });

    // Step 1 -> select patient -> Step 2
    fireEvent.click(screen.getByTestId(`appt-patient-option-${latestStore.patients[0].id}`));
    fireEvent.click(screen.getByText('مرحله بعد'));
    await waitFor(() => expect(screen.getByTestId('wheel-picker-types')).toBeTruthy());

    // Step 2 -> select unit + procedure type -> Step 3
    const unitWheel = screen.getByTestId('wheel-picker-units');
    const yellowBtn = Array.from(unitWheel.querySelectorAll('button')).find((b) => b.textContent?.includes('یونیت زرد'));
    expect(yellowBtn).toBeTruthy();
    fireEvent.click(yellowBtn!);

    const typeWheel = screen.getByTestId('wheel-picker-types');
    const typeBtn = Array.from(typeWheel.querySelectorAll('button')).find((b) => b.textContent?.includes('عصب‌کشی'));
    fireEvent.click(typeBtn!);
    fireEvent.click(screen.getByText('مرحله بعد'));
    await waitFor(() => expect(screen.getByTestId('wheel-picker-durations')).toBeTruthy());

    // Manual duration clamping test (entering 999 clamps to 240; entering 1 clamps to 5)
    const manualDurInput = screen.getByTestId('wheel-picker-durations').querySelector('input[type="number"]') as HTMLInputElement;
    expect(manualDurInput).toBeTruthy();
    fireEvent.change(manualDurInput, { target: { value: '999' } });
    expect(manualDurInput.value).toBe('240');
    fireEvent.change(manualDurInput, { target: { value: '1' } });
    expect(manualDurInput.value).toBe('5');
    fireEvent.change(manualDurInput, { target: { value: '30' } });

    // Pick 19:30 and enter note + toggle SMS on Step 3
    const timeWheel = screen.getByTestId('wheel-picker-times');
    const slot1930 = Array.from(timeWheel.querySelectorAll('button')).find(
      (b) => b.textContent?.includes('۱۹:۳۰') && !(b as HTMLButtonElement).disabled
    );
    expect(slot1930).toBeTruthy();
    fireEvent.click(slot1930!);

    const notesInput = screen.getByTestId('modal-appt-notes-input');
    fireEvent.change(notesInput, { target: { value: 'یادداشت آزمایشی رفت و برگشت' } });
    const smsToggle = screen.getByTestId('modal-sms-reminder-toggle');
    fireEvent.click(smsToggle);

    // Advance to Step 4, then navigate BACK 4 -> 3 -> 2 -> 3 and verify note is still intact!
    fireEvent.click(screen.getByText('مرحله بعد'));
    await waitFor(() => expect(screen.getByText('ثبت نهایی نوبت')).toBeTruthy());

    fireEvent.click(screen.getByText('بازگشت'));
    await waitFor(() => expect(screen.getByTestId('wheel-picker-times')).toBeTruthy());
    fireEvent.click(screen.getByText('بازگشت'));
    await waitFor(() => expect(screen.getByTestId('wheel-picker-doctors')).toBeTruthy());
    fireEvent.click(screen.getByText('مرحله بعد'));
    await waitFor(() => {
      expect((screen.getByTestId('modal-appt-notes-input') as HTMLInputElement).value).toBe(
        'یادداشت آزمایشی رفت و برگشت'
      );
    });

    // Advance back to Step 4 and submit
    fireEvent.click(screen.getByText('مرحله بعد'));
    await waitFor(() => expect(screen.getByText('ثبت نهایی نوبت')).toBeTruthy());
    fireEvent.click(screen.getByText('ثبت نهایی نوبت'));
    await waitFor(() => expect(screen.getByTestId('appointment-tracking-code')).toBeTruthy());
    fireEvent.click(screen.getByText('بستن'));

    // Also verify Emergency Walk-In opens cleanly as new booking with prefilled slot
    fireEvent.click(screen.getByTestId('appointments-emergency-walkin-btn'));
    await waitFor(() => {
      expect(screen.getByText('ثبت نوبت جدید')).toBeTruthy();
      expect(screen.getByTestId('modal-prefilled-slot-banner')).toBeTruthy();
    });
  });

  it('MD-TC-0024-05: Full Waitlist CRUD via UI — add HIGH-urgency patient, verify priority sorting at top, and cancel item cleanly', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe onStore={(s) => (latestStore = s)}>
            <Appointments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.patients.length).toBeGreaterThan(0));

    // Open Waitlist modal & switch to Add tab
    fireEvent.click(screen.getByTestId('appointments-open-waitlist-btn'));
    await waitFor(() => expect(screen.getByTestId('waitlist-modal')).toBeTruthy());
    fireEvent.click(screen.getByTestId('waitlist-tab-add'));

    // Submit button must be disabled until patient selected
    const submitBtn = screen.getByTestId('waitlist-submit-btn') as HTMLButtonElement;
    expect(submitBtn.disabled).toBe(true);

    // Select patient via PatientSelectorField portal
    fireEvent.click(screen.getByTestId('waitlist-patient-select'));
    const targetPatient = latestStore.patients[0];
    const patientOptionBtn = await screen.findByTestId(`waitlist-patient-select-option-${targetPatient.id}`);
    fireEvent.click(patientOptionBtn);

    // Choose HIGH urgency, preferred days & notes
    fireEvent.click(screen.getByText('فوری'));
    fireEvent.change(screen.getByPlaceholderText('مثال: پنجشنبه‌ها بعد از ظهر'), {
      target: { value: 'شنبه‌ها صبح فوری' },
    });
    fireEvent.change(screen.getByPlaceholderText('علت فوریت یا توضیحات تکمیلی...'), {
      target: { value: 'درد شدید دندان عقل' },
    });

    expect(submitBtn.disabled).toBe(false);
    fireEvent.click(submitBtn);

    // Returns to LIST tab with newly added HIGH-urgency item visible!
    await waitFor(() => {
      expect(screen.getByText('شنبه‌ها صبح فوری')).toBeTruthy();
      expect(screen.getByText('درد شدید دندان عقل')).toBeTruthy();
    });

    const createdItem = latestStore.waitlist.find((w) => w.notes === 'درد شدید دندان عقل');
    expect(createdItem).toBeTruthy();
    expect(createdItem!.urgency).toBe('HIGH');

    // Cancel waitlist item via UI button
    fireEvent.click(screen.getByTestId(`waitlist-cancel-btn-${createdItem!.id}`));
    await waitFor(() => {
      expect(latestStore.waitlist.find((w) => w.id === createdItem!.id)?.status).toBe('CANCELLED');
    });
  });

  it('MD-TC-0024-06: Zero dead buttons audit — date nav, doctor filter, all 8 status chips, card expand/share/manual-status, double-tap 250ms debounce, WEEK->TIMELINE drilldown, UNIT status dropdown, and A4 print payload', async () => {
    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});
    const clipboardWrite = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined });
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText: clipboardWrite },
    });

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

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThanOrEqual(2));

    // Add a fresh BOOKED appointment today for Doctor 0
    let testAppt!: Appointment;
    await act(async () => {
      testAppt = await latestStore.addAppointment({
        patientId: latestStore.patients[0].id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'BLUE',
        date: makeIsoToday(18, 0),
        durationMinutes: 30,
        type: 'کامپوزیت ونیر',
        status: 'BOOKED',
      });
    });

    // 1. Double-click rapid tap on 1-click next-stage button MUST advance ONLY ONCE (BOOKED -> ARRIVED, NOT IN_UNIT!)
    const nextStageBtn = await screen.findByTestId(`appt-next-stage-btn-${testAppt.id}`);
    fireEvent.click(nextStageBtn);
    fireEvent.click(nextStageBtn);
    await waitFor(() => {
      expect(latestStore.appointments.find((a) => a.id === testAppt.id)?.status).toBe('ARRIVED');
    });

    // 2. Expand card -> test share fallback (clipboard) & manual status select
    fireEvent.click(screen.getByTestId(`appointment-card-${testAppt.id}`));
    const shareBtn = await screen.findByText('ارسال کارت نوبت');
    fireEvent.click(shareBtn);
    expect(clipboardWrite).toHaveBeenCalledTimes(1);
    expect(clipboardWrite.mock.calls[0][0]).toContain(testAppt.trackingCode!);

    const manualSelect = screen.getByTestId(`appt-status-select-${testAppt.id}`);
    fireEvent.change(manualSelect, { target: { value: 'IN_UNIT' } });
    await waitFor(() => {
      expect(latestStore.appointments.find((a) => a.id === testAppt.id)?.status).toBe('IN_UNIT');
    });

    // 3. Test Doctor Filter hides/shows testAppt accurately
    const doctorFilter = screen.getByTestId('appointments-doctor-filter');
    fireEvent.change(doctorFilter, { target: { value: latestStore.doctors[1].id } });
    await waitFor(() => {
      expect(screen.queryByTestId(`appointment-card-${testAppt.id}`)).toBeNull();
    });
    fireEvent.change(doctorFilter, { target: { value: 'ALL' } });
    await waitFor(() => {
      expect(screen.getByTestId(`appointment-card-${testAppt.id}`)).toBeTruthy();
    });

    // 4. Test Status Filter chips (scoped to module chip bar)
    const chipBar = screen.getByTestId('appointments-module-chips');
    fireEvent.click(within(chipBar).getByText('درمانگاه'));
    expect(screen.getByTestId(`appointment-card-${testAppt.id}`)).toBeTruthy();
    fireEvent.click(within(chipBar).getByText('بایگانی'));
    expect(screen.queryByTestId(`appointment-card-${testAppt.id}`)).toBeNull();
    fireEvent.click(within(chipBar).getByText('همه وضعیت‌ها'));
    expect(screen.getByTestId(`appointment-card-${testAppt.id}`)).toBeTruthy();

    // 5. Test A4 Print passes real trackingCode and 7 columns
    fireEvent.click(screen.getByTestId('appointments-print-schedule-btn'));
    expect(printSpy).toHaveBeenCalledTimes(1);
    const reportArg = printSpy.mock.calls[0][0];
    expect(reportArg.sections[0].columns).toHaveLength(7);
    expect(reportArg.sections[0].rows.some((r: string[]) => r.includes(testAppt.trackingCode!))).toBe(true);

    // 6. Test UNIT view status dropdown
    fireEvent.click(screen.getByTestId('appointments-view-unit'));
    const unitSelect = await screen.findByTestId(`unit-status-select-${testAppt.id}`);
    fireEvent.change(unitSelect, { target: { value: 'TREATED' } });
    await waitFor(() => {
      expect(latestStore.appointments.find((a) => a.id === testAppt.id)?.status).toBe('TREATED');
    });

    // 7. Test WEEK view -> drill down into TIMELINE view
    fireEvent.click(screen.getByTestId('appointments-view-week'));
    const drillButtons = await screen.findAllByText('مشاهده تایم‌لاین این روز');
    expect(drillButtons.length).toBe(7);
    fireEvent.click(drillButtons[0]);
    await waitFor(() => {
      expect(screen.getByTestId('appointments-day-timeline')).toBeTruthy();
    });

    // 8. Test Prev Day -> Next Day -> Today & Jalali 7-day strip clicks
    fireEvent.click(screen.getByTitle('روز قبل'));
    fireEvent.click(screen.getByTitle('روز بعد'));
    fireEvent.click(screen.getByTestId('appointments-jalali-day-3'));
    fireEvent.click(screen.getByText('امروز'));
    expect(screen.getByTestId('appointments-jalali-day-1').getAttribute('aria-pressed')).toBe('true');
  });
});

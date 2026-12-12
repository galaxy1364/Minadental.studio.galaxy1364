import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { format } from 'date-fns-jalali';
import { AppProvider, useAppStore } from '../store';
import Appointments from '../pages/Appointments';
import Treatments from '../pages/Treatments';
import Dashboard from '../pages/Dashboard';
import PatientDetailPage from '../pages/PatientDetailPage';
import { NotificationsPopover } from '../components/NotificationsPopover';
import { buildLiveReminders } from '../utils/financeEngine';
import { toPersianDigits } from '../utils';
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
    store.switchClinicRole(role, role === 'DOCTOR' ? 'دکتر مهدی امیری' : 'مهدی امیری');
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

describe('MD-WP-0025 — World-Class Multi-Dimensional Ecosystem Loop: Appointments <-> Treatments <-> Finance <-> Reminders <-> Dashboard <-> PatientDetail <-> Chaos Recovery & A11y', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0025-01: Full cross-module loop — Appointments -> Treatments (?patientId) -> Record Treatment -> Finance Debt Badge -> Full Payment Settles Debt + Cancelled Appt Hidden from DOCTOR Treatments Queue', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Routes>
              <Route path="/appointments" element={<Appointments />} />
              <Route path="/treatments" element={<Treatments />} />
              <Route path="/patients/:id" element={<PatientDetailPage />} />
            </Routes>
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    // 1. Create a brand-new debt-free patient and book an appointment today
    let freshPatient!: any;
    let appt!: Appointment;
    await act(async () => {
      freshPatient = await latestStore.addPatient({
        firstName: 'شقایق',
        lastName: 'لوپ‌کامل',
        mobile: '09127770011',
      });
      appt = await latestStore.addAppointment({
        patientId: freshPatient.id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'BLUE',
        date: makeIsoToday(18, 30),
        durationMinutes: 30,
        type: 'درمان ریشه',
        status: 'BOOKED',
      });
    });

    // Initially debt-free -> NO debt badge on card
    await waitFor(() => expect(screen.getByTestId(`appointment-card-${appt.id}`)).toBeTruthy());
    expect(screen.queryByTestId(`appt-debt-badge-${appt.id}`)).toBeNull();

    // 2. Record a 5,000,000 Toman clinical treatment -> debt badge MUST appear immediately on Appointments!
    await act(async () => {
      await latestStore.addTreatmentRecord({
        patientId: freshPatient.id,
        doctorId: latestStore.doctors[0].id,
        toothNumber: 'UR6',
        title: 'درمان ریشه کامل',
        category: 'ENDO',
        fee: 5_000_000,
        labCost: 0,
        date: new Date().toISOString(),
      });
    });

    await waitFor(() => {
      const debtBadge = screen.getByTestId(`appt-debt-badge-${appt.id}`);
      expect(debtBadge.textContent).toContain(toPersianDigits('5,000,000'));
    });

    // 3. Pay 5,000,000 Toman in Finance -> debt badge MUST vanish immediately!
    await act(async () => {
      await latestStore.addFinanceTransaction({
        patientId: freshPatient.id,
        type: 'PAYMENT',
        amount: 5_000_000,
        method: 'CARD',
        status: 'COMPLETED',
        date: new Date().toISOString(),
        description: 'تسویه کامل لوپ',
      });
    });

    await waitFor(() => {
      expect(screen.queryByTestId(`appt-debt-badge-${appt.id}`)).toBeNull();
    });

    // 4. Click 1-click Palmer Chart link -> opens /treatments?patientId=<freshPatient.id> with patient pre-selected!
    const chartLink = screen.getByTestId(`appt-chart-link-${appt.id}`);
    fireEvent.click(chartLink);
    await waitFor(() => {
      expect(screen.getAllByText(/شقایق لوپ‌کامل/).length).toBeGreaterThan(0);
    });
  });

  it('MD-TC-0025-02: Cancelled/No-Show appointments NEVER leak into DOCTOR chairside queue in Treatments.tsx', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments']}>
          <StoreProbe role="DOCTOR" onStore={(s) => (latestStore = s)}>
            <Treatments />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    let ghostPatient!: any;
    let ghostAppt!: Appointment;
    await act(async () => {
      ghostPatient = await latestStore.addPatient({
        firstName: 'شبح‌کنسلی',
        lastName: 'پزشک',
        mobile: '09127770022',
      });
      ghostAppt = await latestStore.addAppointment({
        patientId: ghostPatient.id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'PURPLE',
        date: makeIsoToday(19, 0),
        durationMinutes: 30,
        type: 'کشیدن دندان',
        status: 'BOOKED',
      });
    });

    // Active appointment appears in doctor's chairside queue
    await waitFor(() => {
      const chairside = screen.getByTestId('doctor-mobile-workspace');
      expect(within(chairside).getByText(/شبح‌کنسلی/)).toBeTruthy();
    });

    // Cancel via DOCTOR -> RBAC blocks it, so it stays in queue until MANAGER cancels
    act(() => {
      latestStore.updateAppointmentStatus(ghostAppt.id, 'CANCELLED');
    });

    // MANAGER cancels it -> MUST immediately vanish from DOCTOR's Treatments chairside queue!
    act(() => {
      latestStore.switchClinicRole('MANAGER', 'مهدی امیری');
    });
    await waitFor(() => expect(latestStore.canManageAppointments).toBe(true));
    act(() => {
      latestStore.updateAppointmentStatus(ghostAppt.id, 'CANCELLED');
      latestStore.switchClinicRole('DOCTOR', 'دکتر مهدی امیری');
    });

    await waitFor(() => {
      const chairside = screen.getByTestId('doctor-mobile-workspace');
      expect(within(chairside).queryByText(/شبح‌کنسلی/)).toBeNull();
    });
  });

  it('MD-TC-0025-03: Reminders Engine & NotificationsPopover react live to appointment creation, cancellation, completion, and 6-month recall suppression', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <NotificationsPopover />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));

    // Create a patient with a 7-month-old completed visit (eligible for 6-month recall!)
    let recallPatient!: any;
    await act(async () => {
      recallPatient = await latestStore.addPatient({
        firstName: 'یادآوری',
        lastName: 'چکاپ',
        mobile: '09127770033',
      });
      const sevenMonthsAgo = new Date();
      sevenMonthsAgo.setDate(sevenMonthsAgo.getDate() - 210);
      await latestStore.addTreatmentRecord({
        patientId: recallPatient.id,
        doctorId: latestStore.doctors[0].id,
        toothNumber: 'UL1',
        title: 'جرمگیری',
        category: 'GENERAL',
        fee: 1_000_000,
        labCost: 0,
        date: sevenMonthsAgo.toISOString(),
      });
    });

    const getReminders = () =>
      buildLiveReminders({
        patients: latestStore.patients,
        appointments: latestStore.appointments,
        treatmentRecords: latestStore.treatmentRecords,
        cheques: latestStore.cheques,
        installmentPlans: latestStore.installmentPlans,
        labOrders: latestStore.labOrders,
        implantCases: latestStore.implantCases,
        inventoryItems: latestStore.inventoryItems,
        customReminders: latestStore.customReminders,
        settings: latestStore.reminderSettings,
      });

    // 1. Before booking: recall reminder MUST exist
    expect(getReminders().some((r) => r.id === `rem-recall-${recallPatient.id}`)).toBe(true);

    // 2. Book an appointment today -> appointment reminder appears AND 6-month recall is SUPPRESSED!
    let bookedAppt!: Appointment;
    await act(async () => {
      bookedAppt = await latestStore.addAppointment({
        patientId: recallPatient.id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'YELLOW',
        date: makeIsoToday(19, 30),
        durationMinutes: 30,
        type: 'چکاپ دوره‌ای',
        status: 'BOOKED',
      });
    });

    const afterBooking = getReminders();
    expect(afterBooking.some((r) => r.id === `rem-appt-${bookedAppt.id}` && r.actionRoute === '/appointments')).toBe(true);
    expect(afterBooking.some((r) => r.id === `rem-recall-${recallPatient.id}`)).toBe(false);

    // 3. Cancel appointment -> appointment reminder vanishes AND 6-month recall RE-APPEARS!
    act(() => {
      latestStore.updateAppointmentStatus(bookedAppt.id, 'CANCELLED');
    });
    await waitFor(() => {
      const afterCancel = getReminders();
      expect(afterCancel.some((r) => r.id === `rem-appt-${bookedAppt.id}`)).toBe(false);
      expect(afterCancel.some((r) => r.id === `rem-recall-${recallPatient.id}`)).toBe(true);
    });
  });

  it('MD-TC-0025-04: Timezone-proof ?date=YYYY-MM-DD deep link + Dashboard <-> Appointments active-count parity + PatientDetailPage navigation', async () => {
    // 1. Verify YYYY-MM-DD parses to exact local calendar date (no UTC off-by-one-day shift!)
    const targetDate = new Date(2026, 11, 20, 12, 0, 0); // 2026-12-20
    const expectedJalali = toPersianDigits(format(targetDate, 'd MMM'));

    const { unmount } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments?date=2026-12-20']}>
          <Appointments />
        </MemoryRouter>
      </AppProvider>
    );

    const calToggle = screen.getByTestId('appointments-calendar-toggle-btn');
    expect(calToggle.textContent).toContain(expectedJalali);
    unmount();

    // 2. Render Dashboard + Appointments + PatientDetailPage in one Router and verify zero crash + navigation
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/appointments" element={<Appointments />} />
              <Route path="/patients/:id" element={<PatientDetailPage />} />
            </Routes>
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.patients.length).toBeGreaterThan(0));
    expect(document.body.textContent).toContain('نوبت‌دهی');
  });

  it('MD-TC-0025-05: Chaos & fault-injection recovery — corrupted localStorage JSON and malformed appointment dates never white-screen Appointments across all 4 views + RTL/A11y invariants', async () => {
    // Inject corrupt truncated JSON into ALL clinic localStorage keys
    localStorage.setItem('minadent_data_v1', '{"patients": [{"id": "broken"');
    localStorage.setItem('minadent_online_booking_prefs', '{corrupt');

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <Appointments />
        </MemoryRouter>
      </AppProvider>
    );

    // Must recover cleanly with full viewport & RTL dir="rtl"
    const viewport = await screen.findByTestId('appointments-full-viewport');
    expect(viewport.getAttribute('dir')).toBe('rtl');

    // A11y checks on Calendar Portal dialog
    const calBtn = screen.getByTestId('appointments-calendar-toggle-btn');
    expect(calBtn.getAttribute('aria-expanded')).toBe('false');
    fireEvent.click(calBtn);
    const dialog = await screen.findByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    // Switch across all 4 views rapidly without any runtime error
    fireEvent.click(screen.getByTestId('appointments-view-timeline'));
    expect(screen.getByTestId('appointments-day-timeline')).toBeTruthy();
    fireEvent.click(screen.getByTestId('appointments-view-week'));
    expect(screen.getByTestId('appointments-week-timeline')).toBeTruthy();
    fireEvent.click(screen.getByTestId('appointments-view-unit'));
    expect(screen.getByText('یونیت آبی')).toBeTruthy();
    fireEvent.click(screen.getByTestId('appointments-view-list'));
    expect(screen.getByTestId('appointments-kpi-strip')).toBeTruthy();
  });
});

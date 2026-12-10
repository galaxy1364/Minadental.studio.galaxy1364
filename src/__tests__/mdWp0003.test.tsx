import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Appointments from '../pages/Appointments';
import AIAssistant from '../pages/AIAssistant';
import Dashboard from '../pages/Dashboard';
import OnlineBooking from '../pages/OnlineBooking';
import { TopBar } from '../components/layout/TopBar';
import { BottomDock } from '../components/layout/BottomDock';
import { hasClinicPermission } from '../../server';
import type { Appointment } from '../types';

function StoreHarness({ onReady }: { onReady: (store: ReturnType<typeof useAppStore>) => void }) {
  const store = useAppStore();
  onReady(store);
  return null;
}

describe('MD-WP-0003 — Appointments Idempotency, Temp Conversion, AI Confirmation Boundary & Essential Gaps', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('MD-TC-0003-01 (MD-AC-0003-01): blocks duplicate/concurrent appointment booking with same idempotencyKey, issues non-PII APT- tracking code, and prevents overlapping slot conflicts', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;

    render(
      <AppProvider>
        <StoreHarness onReady={(s) => (latestStore = s)} />
      </AppProvider>
    );

    const slotDate = new Date();
    slotDate.setDate(slotDate.getDate() + 3);
    slotDate.setHours(10, 0, 0, 0);
    const slotIso = slotDate.toISOString();

    const idemKey = 'apt-idem-wp0003-1';
    let firstAppt!: Appointment;
    let replayAppt!: Appointment;

    await act(async () => {
      [firstAppt, replayAppt] = await Promise.all([
        latestStore.addAppointment({
          patientId: '1',
          doctorId: 'doc-mehdi',
          unitId: 'BLUE',
          date: slotIso,
          durationMinutes: 30,
          status: 'BOOKED',
          type: 'مشاوره ایمپلنت',
          idempotencyKey: idemKey,
        }),
        latestStore.addAppointment({
          patientId: '1',
          doctorId: 'doc-mehdi',
          unitId: 'BLUE',
          date: slotIso,
          durationMinutes: 30,
          status: 'BOOKED',
          type: 'مشاوره ایمپلنت',
          idempotencyKey: idemKey,
        }),
      ]);
    });

    // Must deduplicate to 1 appointment with non-PII APT- tracking code
    expect(firstAppt.id).toBe(replayAppt.id);
    expect(firstAppt.trackingCode).toMatch(/^APT-[A-Z0-9]{8}$/);
    expect(firstAppt.trackingCode).not.toContain('علی');
    expect(firstAppt.trackingCode).not.toContain('0912');

    const matchingAppts = latestStore.appointments.filter((a) => a.idempotencyKey === idemKey);
    expect(matchingAppts.length).toBe(1);

    // Different idempotencyKey at overlapping time on same unit MUST reject with conflict error
    const overlapDate = new Date(slotDate.getTime() + 15 * 60000).toISOString();
    let conflictError: unknown = null;
    await act(async () => {
      try {
        await latestStore.addAppointment({
          patientId: '2',
          doctorId: 'doc-mina',
          unitId: 'BLUE',
          date: overlapDate,
          durationMinutes: 30,
          status: 'BOOKED',
          type: 'ترمیم',
          idempotencyKey: 'apt-idem-wp0003-conflict',
        });
      } catch (err) {
        conflictError = err;
      }
    });

    expect(conflictError).toBeInstanceOf(Error);
    expect((conflictError as Error).message).toContain('تداخل');
  });

  it('MD-TC-0003-02 (MD-AC-0003-02): searches appointments by APT- tracking code and safely converts temp patient without duplicating permanent patients across concurrent clicks', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <StoreHarness onReady={(s) => (latestStore = s)} />
          <Appointments />
        </MemoryRouter>
      </AppProvider>
    );

    const todaySlot1 = new Date();
    todaySlot1.setHours(16, 0, 0, 0);
    const todaySlot2 = new Date();
    todaySlot2.setHours(17, 0, 0, 0);

    let tempAppt1!: Appointment;
    let tempAppt2!: Appointment;
    await act(async () => {
      tempAppt1 = await latestStore.addAppointment({
        tempPatient: { firstName: 'نازنین', lastName: 'موقت', mobile: '09129998877' },
        doctorId: 'doc-mehdi',
        unitId: 'PURPLE',
        date: todaySlot1.toISOString(),
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ویزیت آنلاین',
      });
      tempAppt2 = await latestStore.addAppointment({
        tempPatient: { firstName: 'نازنین', lastName: 'موقت', mobile: '09129998877' },
        doctorId: 'doc-mina',
        unitId: 'YELLOW',
        date: todaySlot2.toISOString(),
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'پایش دوم',
      });
    });

    expect(tempAppt1.trackingCode).toMatch(/^APT-[A-Z0-9]{8}$/);

    // Search in Appointments page by APT- tracking code
    const searchToggle = screen.getByTitle('جستجوی نوبت');
    fireEvent.click(searchToggle);
    const searchInput = await screen.findByPlaceholderText(/کد پیگیری/i);
    fireEvent.change(searchInput, { target: { value: tempAppt1.trackingCode! } });

    await waitFor(() => {
      expect(screen.getByText(/نازنین موقت/)).toBeInTheDocument();
      expect(screen.getByText(tempAppt1.trackingCode!)).toBeInTheDocument();
    });

    // Concurrent conversion of temp appointment must create ONLY ONE permanent patient and link BOTH temp appointments
    const beforeCount = latestStore.patients.length;
    await act(async () => {
      await Promise.all([
        latestStore.convertTempAppointmentToPatient(tempAppt1.id),
        latestStore.convertTempAppointmentToPatient(tempAppt1.id),
      ]);
    });

    await waitFor(() => {
      expect(latestStore.patients.length).toBe(beforeCount + 1);
      const updated1 = latestStore.appointments.find((a) => a.id === tempAppt1.id);
      const updated2 = latestStore.appointments.find((a) => a.id === tempAppt2.id);
      expect(updated1?.patientId).toBeTruthy();
      expect(updated1?.tempPatient).toBeUndefined();
      expect(updated2?.patientId).toBe(updated1?.patientId);
      expect(updated2?.tempPatient).toBeUndefined();
    });
  });

  it('MD-TC-0003-03 (MD-AC-0003-03): enforces MANAGE_APPOINTMENTS RBAC in server matrix and blocks unauthorized roles from archiving/completing appointments', async () => {
    expect(hasClinicPermission('ADMIN', null, 'MANAGE_APPOINTMENTS')).toBe(true);
    expect(
      hasClinicPermission('STAFF', { role: 'SECRETARY', active: true }, 'MANAGE_APPOINTMENTS')
    ).toBe(true);
    expect(
      hasClinicPermission('STAFF', { role: 'DOCTOR', active: true }, 'MANAGE_APPOINTMENTS')
    ).toBe(true);
    expect(
      hasClinicPermission('STAFF', { role: 'ASSISTANT', active: true }, 'MANAGE_APPOINTMENTS')
    ).toBe(false);
    expect(
      hasClinicPermission('STAFF', { role: 'LAB', active: true }, 'MANAGE_APPOINTMENTS')
    ).toBe(false);

    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness onReady={(s) => (latestStore = s)} />
      </AppProvider>
    );

    act(() => {
      latestStore.switchClinicRole('ASSISTANT');
    });

    await waitFor(() => {
      expect(latestStore.currentUser?.role).toBe('ASSISTANT');
      expect(latestStore.canManageAppointments).toBe(false);
    });

    // ASSISTANT attempting to archive an appointment to COMPLETED must be blocked
    const originalStatus = latestStore.appointments.find((a) => a.id === '101')?.status;
    act(() => {
      latestStore.updateAppointmentStatus('101', 'COMPLETED');
    });
    expect(latestStore.appointments.find((a) => a.id === '101')?.status).toBe(originalStatus);
  });

  it('MD-TC-0003-04 (MD-AC-0003-04): enforces Rule 20 AI suggestion-vs-confirmation boundary — drafting never mutates store until explicit authorized confirmation', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;

    render(
      <AppProvider>
        <MemoryRouter>
          <StoreHarness onReady={(s) => (latestStore = s)} />
          <AIAssistant />
        </MemoryRouter>
      </AppProvider>
    );

    // Must explicitly disclose read-only data boundary and confirmation policy
    expect(screen.getByTestId('ai-data-boundary-banner')).toBeInTheDocument();

    const initialRemindersCount = latestStore.customReminders.length;

    // Click to prepare an AI-suggested operational reminder draft
    const draftBtn = screen.getByTestId('ai-prepare-reminder-draft');
    fireEvent.click(draftBtn);

    // Draft modal/card MUST appear, and ZERO records mutated before confirmation
    expect(screen.getByTestId('ai-confirmation-panel')).toBeInTheDocument();
    expect(latestStore.customReminders.length).toBe(initialRemindersCount);

    // Confirming explicitly saves exactly 1 reminder
    const confirmBtn = screen.getByTestId('ai-confirm-draft-btn');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(latestStore.customReminders.length).toBe(initialRemindersCount + 1);
    });
  });

  it('MD-TC-0003-05 (MD-AC-0003-05): eliminates dead buttons and hardcoded mocks across TopBar, Dashboard, BottomDock, and OnlineBooking', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <StoreHarness onReady={(s) => (latestStore = s)} />
          <TopBar />
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/online-booking" element={<OnlineBooking />} />
          </Routes>
          <BottomDock />
        </MemoryRouter>
      </AppProvider>
    );

    // 1. TopBar account button MUST open user popover with logout & add-user link
    const accountBtn = screen.getByTestId('topbar-account-btn');
    fireEvent.click(accountBtn);
    expect(screen.getByTestId('topbar-account-popover')).toBeInTheDocument();
    expect(screen.getByText(/خروج از حساب/)).toBeInTheDocument();

    // 2. TopBar global search button MUST open search popover and find patient
    const globalSearchBtn = screen.getByTestId('topbar-search-btn');
    fireEvent.click(globalSearchBtn);
    const globalInput = screen.getByTestId('topbar-global-search-input');
    fireEvent.change(globalInput, { target: { value: 'علی رضایی' } });
    await waitFor(() => {
      expect(screen.getByTestId('topbar-search-results')).toHaveTextContent('علی رضایی');
    });

    // 3. Dashboard MUST show real live inventory count (default has 2 low-stock items, NOT hardcoded 3) and zero fake hardcoded patients
    expect(screen.queryByText(/مریم رضایی/)).not.toBeInTheDocument();
    expect(screen.queryByText(/علی احمدی/)).not.toBeInTheDocument();
    expect(screen.getByTestId('dashboard-low-stock-banner')).toHaveTextContent('۲ قلم کالا');

    // 4. BottomDock MUST show real live lab count (2 active lab orders in defaultState, not mock 0)
    const moreBtn = screen.getByRole('button', { name: /بیشتر/ });
    fireEvent.click(moreBtn);
    expect(screen.getByTestId('dock-badge-lab')).toHaveTextContent('۲');
  });
});

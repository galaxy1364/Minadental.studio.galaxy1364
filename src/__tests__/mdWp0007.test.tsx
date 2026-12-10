import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Dashboard from '../pages/Dashboard';
import Treatments from '../pages/Treatments';
import Patients from '../pages/Patients';
import type { Role } from '../types';

function RoleSetter({ role }: { role: Role }) {
  const { switchClinicRole, currentUser } = useAppStore();
  useEffect(() => {
    if (currentUser?.role !== role) {
      switchClinicRole(
        role,
        role === 'ASSISTANT' ? 'دستیار تست' : role === 'SECRETARY' ? 'منشی تست' : 'دکتر مهدی امیری'
      );
    }
  }, [role, currentUser?.role, switchClinicRole]);
  return null;
}

function ClinicalStateSeeder({
  moveToUnitId,
  moveToPaymentId,
  addAllergicPatient,
}: {
  moveToUnitId?: string;
  moveToPaymentId?: string;
  addAllergicPatient?: boolean;
}) {
  const { updateAppointmentStatus, updatePatient, patients } = useAppStore();
  const doneRef = React.useRef(false);
  useEffect(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    if (moveToUnitId) {
      updateAppointmentStatus(moveToUnitId, 'IN_UNIT');
    }
    if (moveToPaymentId) {
      updateAppointmentStatus(moveToPaymentId, 'PENDING_PAYMENT');
    }
    if (addAllergicPatient && patients.some((p) => p.id === '1')) {
      updatePatient('1', {
        allergies: 'پنی‌سیلین و لیدوکائین',
        diabetic: true,
        bloodPressure: true,
      });
    }
  }, [moveToUnitId, moveToPaymentId, addAllergicPatient, updateAppointmentStatus, updatePatient, patients]);
  return null;
}

describe('MD-WP-0007 — World-Class Bento Role-Adaptive Clinic Dashboard, Operatory Grid & Medical Alerts', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('MD-TC-0007-01 / MD-AC-0007-01: Dashboard is strictly role-adaptive and hides all financial KPIs/charts/actions from non-finance ASSISTANT role', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-clinical-only-view')).toBeTruthy();
    });
    expect(screen.queryByTestId('dashboard-kpi-today-cash')).toBeNull();
    expect(screen.queryByTestId('dashboard-quick-pay-btn')).toBeNull();
    expect(screen.queryByText('درآمد ماهانه واقعی (تومان)')).toBeNull();
    unmount();

    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-kpi-today-cash')).toBeTruthy();
      expect(screen.getByText('درآمد ماهانه واقعی (تومان)')).toBeTruthy();
    });
  });

  it('MD-TC-0007-02 / MD-AC-0007-02: Live Multi-Room Operatory Grid displays all 3 chairs, live active patient with medical flag, and 1-click chairside chart button', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <ClinicalStateSeeder moveToUnitId="101" addAllergicPatient />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const grid = screen.getByTestId('dashboard-operatory-grid');
      expect(grid).toBeTruthy();
      expect(grid.textContent).toContain('یونیت آبی');
      expect(grid.textContent).toContain('یونیت زرد');
      expect(grid.textContent).toContain('یونیت بنفش');
      expect(grid.textContent).toContain('علی رضایی');
      expect(grid.textContent).toContain('پنی‌سیلین');
    });

    expect(screen.getByTestId('dashboard-chair-chart-btn-BLUE')).toBeTruthy();
  });

  it('MD-TC-0007-03 / MD-AC-0007-03: Dashboard Quick Actions launch AddAppointmentModal inline and Cashier column opens PaymentModal directly with patient debt', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <ClinicalStateSeeder moveToPaymentId="101" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    // Quick Action: New Appointment opens modal inline
    const quickApptBtn = await screen.findByTestId('dashboard-quick-appt-btn');
    fireEvent.click(quickApptBtn);
    await waitFor(() => {
      expect(screen.getByText(/ثبت نوبت جدید/i)).toBeTruthy();
    });
    // Close modal via ESC or cancel button
    const closeButtons = screen.getAllByRole('button');
    const closeBtn = closeButtons.find((b) => b.getAttribute('aria-label') === 'بستن' || b.textContent?.includes('انصراف'));
    if (closeBtn) fireEvent.click(closeBtn);

    // Cashier column: click Pay button for patient 101 in PENDING_PAYMENT
    const cashierPayBtn = await screen.findByTestId('dashboard-cashier-pay-btn-101');
    fireEvent.click(cashierPayBtn);
    await waitFor(() => {
      expect(screen.getByText(/ثبت دریافت وجه/i)).toBeTruthy();
    });
  });

  it('MD-TC-0007-04 / MD-AC-0007-04: Today Urgent Clinic Action Queue surfaces real urgent alerts and filters financial reminders out for ASSISTANT', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const queue = screen.getByTestId('dashboard-urgent-queue');
      expect(queue).toBeTruthy();
      expect(queue.textContent).toMatch(/چک|قسط|لابراتوار/);
    });
    unmount();

    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const queue = screen.getByTestId('dashboard-urgent-queue');
      expect(queue).toBeTruthy();
      expect(queue.textContent).not.toContain('چک صیادی');
      expect(queue.textContent).not.toContain('قسط');
    });
  });

  it('MD-TC-0007-05 / MD-AC-0007-05: Treatments ?patientId= deep-link opens Palmer chart immediately with Medical Safety Alert Banner, and Patients ?new=1 opens AddPatientModal', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/treatments?patientId=1']}>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <ClinicalStateSeeder addAllergicPatient />
          <Routes>
            <Route path="/treatments" element={<Treatments />} />
          </Routes>
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const alertBanner = screen.getByTestId('treatments-medical-alert');
      expect(alertBanner).toBeTruthy();
      expect(alertBanner.textContent).toContain('پنی‌سیلین');
      expect(alertBanner.textContent).toContain('دیابت');
    });
    unmount();

    render(
      <MemoryRouter initialEntries={['/patients?new=1']}>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Routes>
            <Route path="/patients" element={<Patients />} />
          </Routes>
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/تشکیل پرونده جدید/i)).toBeTruthy();
    });
  });
});

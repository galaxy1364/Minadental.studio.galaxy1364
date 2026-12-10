import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Appointments from '../pages/Appointments';
import * as appointmentEngine from '../utils/appointmentEngine';
import * as exportPrint from '../utils/exportPrint';

function RoleHarness({ role, children }: { role: 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT'; children: React.ReactNode }) {
  const { switchClinicRole } = useAppStore();
  useEffect(() => {
    switchClinicRole(role, role === 'ASSISTANT' ? 'دستیار آزمایشی' : 'مهدی امیری');
  }, [role]);
  return <>{children}</>;
}

describe('MD-WP-0014 — Ultra-Smart Clinical Scheduling Engine, Next-Available Slot Finder, Connected Waitlist & Sky-Cyan Liquid Glass UX (Section 80)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0014-01 / MD-AC-0014-01: Appointments renders Sky-Cyan Liquid Glass Command Header (#0284c7), 7-Day Jalali Quick Strip, Live KPI Bar, Animated Search Glass, and Horizontal Module Chip Bar', () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <RoleHarness role="MANAGER">
            <Appointments />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    const header = screen.getByTestId('appointments-command-header');
    expect(header).toBeTruthy();
    expect(header.getAttribute('data-theme-hex')).toBe('#0284c7');

    // 7-Day Jalali horizontal strip without overlap
    const jalaliStrip = screen.getByTestId('appointments-jalali-strip');
    expect(jalaliStrip).toBeTruthy();
    expect(jalaliStrip.className).toContain('flex-nowrap');
    expect(jalaliStrip.className).toContain('overflow-x-auto');
    for (let i = 0; i < 7; i++) {
      const dayBtn = screen.getByTestId(`appointments-jalali-day-${i}`);
      expect(dayBtn).toBeTruthy();
      expect(dayBtn.className).toContain('shrink-0');
    }

    // Live KPI bar
    expect(screen.getByTestId('appointments-kpi-strip')).toBeTruthy();
    expect(screen.getByTestId('appointments-kpi-total')).toBeTruthy();
    expect(screen.getByTestId('appointments-kpi-arrived')).toBeTruthy();
    expect(screen.getByTestId('appointments-kpi-in-unit')).toBeTruthy();
    expect(screen.getByTestId('appointments-kpi-open-slots')).toBeTruthy();

    // Horizontal sliding module chip bar + animated search glass
    const moduleChips = screen.getByTestId('appointments-module-chips');
    expect(moduleChips).toBeTruthy();
    expect(moduleChips.className).toContain('overflow-x-auto');

    const searchToggle = screen.getByTestId('appointments-search-toggle-btn');
    fireEvent.click(searchToggle);
    expect(screen.getByTestId('appointments-search-input')).toBeTruthy();
  });

  it('MD-TC-0014-02 / MD-AC-0014-02: Smart Next-Available Slot Finder (findNextAvailableSlots) & 1-Click Emergency Walk-In Injection pre-fill conflict-free unit and time', async () => {
    // Verify engine function exists and returns conflict-free slots
    const findSlotsFn = (appointmentEngine as any).findNextAvailableSlots;
    expect(typeof findSlotsFn).toBe('function');

    const sampleSlots = findSlotsFn(
      {
        date: new Date(),
        durationMinutes: 30,
      },
      [],
      4
    );
    expect(Array.isArray(sampleSlots)).toBe(true);
    expect(sampleSlots.length).toBe(4);
    expect(sampleSlots[0]).toHaveProperty('unitId');
    expect(sampleSlots[0]).toHaveProperty('time');

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <RoleHarness role="MANAGER">
            <Appointments />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    const smartStrip = screen.getByTestId('appointments-smart-slots-strip');
    expect(smartStrip).toBeTruthy();

    const firstSlotBtn = smartStrip.querySelector('[data-testid^="appointments-smart-slot-btn-"]') as HTMLElement;
    expect(firstSlotBtn).toBeTruthy();
    fireEvent.click(firstSlotBtn);

    await waitFor(() => {
      expect(screen.getByTestId('modal-prefilled-slot-banner')).toBeTruthy();
    });
  });

  it('MD-TC-0014-03 / MD-AC-0014-03: Smart Waitlist button (appointments-open-waitlist-btn) opens WaitlistModal and supports 1-click booking transition for waiting patients', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <RoleHarness role="MANAGER">
            <Appointments />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    const waitlistBtn = screen.getByTestId('appointments-open-waitlist-btn');
    fireEvent.click(waitlistBtn);

    const waitlistModal = await screen.findByTestId('waitlist-modal');
    expect(waitlistModal).toBeTruthy();

    // Seeded waitlist has waiting patient item(s); click 1-click book button
    const bookNowBtn = waitlistModal.querySelector('[data-testid^="waitlist-book-now-btn-"]') as HTMLElement;
    expect(bookNowBtn).toBeTruthy();
    fireEvent.click(bookNowBtn);

    // Should open AddAppointmentModal directly at Step 2 with patient pre-selected
    await waitFor(() => {
      expect(screen.getByText('ثبت نوبت جدید')).toBeTruthy();
      expect(screen.getByText('انتخاب یونیت درمانی')).toBeTruthy();
    });
  });

  it('MD-TC-0014-04 / MD-AC-0014-04: Appointment cards provide 1-Click Chairside Next-Stage button, direct Palmer Chart link, /patients/:id link, doctor badge, and RBAC financial debt isolation', async () => {
    const { unmount } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <RoleHarness role="MANAGER">
            <Appointments />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    // Check doctor badge, chart link, and 1-click next stage button on today's seeded appointments
    const nextStageBtns = screen.queryAllByTestId(/^appt-next-stage-btn-/);
    expect(nextStageBtns.length).toBeGreaterThan(0);

    const chartLinks = screen.queryAllByTestId(/^appt-chart-link-/);
    expect(chartLinks.length).toBeGreaterThan(0);
    expect(chartLinks[0].getAttribute('href')).toContain('/treatments?patientId=');

    const doctorBadges = screen.queryAllByTestId(/^appt-doctor-badge-/);
    expect(doctorBadges.length).toBeGreaterThan(0);

    // Manager sees financial debt badge if patient has debt
    const managerDebtBadges = screen.queryAllByTestId(/^appt-debt-badge-/);
    expect(managerDebtBadges.length).toBeGreaterThan(0);

    unmount();

    // Now render as ASSISTANT (no canViewFinance) -> debt badges must be 100% hidden
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <RoleHarness role="ASSISTANT">
            <Appointments />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.queryAllByTestId(/^appt-debt-badge-/).length).toBe(0);
    });
  });

  it('MD-TC-0014-05 / MD-AC-0014-05: Official A4 Daily Schedule Print (appointments-print-schedule-btn) and Emergency Walk-In button (appointments-emergency-walkin-btn) work end-to-end', async () => {
    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <RoleHarness role="MANAGER">
            <Appointments />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    const printBtn = screen.getByTestId('appointments-print-schedule-btn');
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);

    const emergencyBtn = screen.getByTestId('appointments-emergency-walkin-btn');
    fireEvent.click(emergencyBtn);

    await waitFor(() => {
      expect(screen.getByTestId('modal-prefilled-slot-banner')).toBeTruthy();
    });
  });

  it('MD-TC-0014-06 / MD-AC-0014-06: Jalali calendar popover renders inside document.body portal with z-[140] outside backdrop-blur header so sibling strips never overlap it', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <RoleHarness role="MANAGER">
            <Appointments />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    const header = screen.getByTestId('appointments-command-header');
    const toggleBtn = screen.getByTestId('appointments-calendar-toggle-btn');
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');

    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

    const portal = await screen.findByTestId('appointments-calendar-portal');
    expect(portal.className).toContain('z-[140]');
    expect(portal.parentElement).toBe(document.body);
    expect(header.contains(portal)).toBe(false);

    fireEvent.click(screen.getByTestId('appointments-calendar-close-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('appointments-calendar-portal')).toBeNull();
    });
  });
});

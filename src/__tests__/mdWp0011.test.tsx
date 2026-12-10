import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Dashboard from '../pages/Dashboard';
import * as exportPrint from '../utils/exportPrint';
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

describe('MD-WP-0011 — 2026 QBank Tactile Neo-Banking Dashboard, Multi-Color Live Command Hub, Caller-ID Auto-Booking & 7-Day Jalali Scroller', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('MD-TC-0011-01 / MD-AC-0011-01: Multi-Color Clinical & Financial Command Hub switches spotlight modules and enforces canViewFinance RBAC on cheque/installment tab', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-command-banner')).toBeTruthy();
      expect(screen.getByTestId('dashboard-command-tab-APPOINTMENTS')).toBeTruthy();
      expect(screen.getByTestId('dashboard-command-tab-CHEQUES')).toBeTruthy();
      expect(screen.getByTestId('dashboard-command-tab-LAB')).toBeTruthy();
      expect(screen.getByTestId('dashboard-command-tab-IMPLANTS')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('dashboard-command-tab-LAB'));
    await waitFor(() => {
      const spotlight = screen.getByTestId('dashboard-command-spotlight');
      expect(spotlight.textContent).toContain('لابراتوار');
    });
    unmount();

    // Non-finance role (ASSISTANT) must not see CHEQUES command tab
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-command-banner')).toBeTruthy();
    });
    expect(screen.queryByTestId('dashboard-command-tab-CHEQUES')).toBeNull();
  });

  it('MD-TC-0011-02 / MD-AC-0011-02: Incoming Patient Caller-ID lookup recognizes existing patient (Persian/English digits) and auto-suggests appointment for both known and new callers', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    const callerInput = await screen.findByTestId('dashboard-caller-id-input');

    // 1. Existing patient phone in Persian digits (علی رضایی - 09121111111)
    fireEvent.change(callerInput, { target: { value: '۰۹۱۲۱۱۱۱۱۱۱' } });

    await waitFor(() => {
      const matched = screen.getByTestId('dashboard-caller-id-matched');
      expect(matched.textContent).toContain('علی رضایی');
    });

    fireEvent.click(screen.getByTestId('dashboard-caller-book-existing-btn'));
    await waitFor(() => {
      expect(screen.getByText(/انتخاب پزشک/i)).toBeTruthy();
    });

    // Close modal
    const closeBtns = screen.getAllByRole('button');
    const closeBtn = closeBtns.find((b) => b.querySelector('svg.lucide-x'));
    if (closeBtn) fireEvent.click(closeBtn);

    // 2. Unknown caller phone -> auto-suggest new patient appointment
    fireEvent.change(callerInput, { target: { value: '09359998877' } });

    await waitFor(() => {
      const unmatched = screen.getByTestId('dashboard-caller-id-unmatched');
      expect(unmatched.textContent).toContain('بدون پرونده');
    });

    fireEvent.click(screen.getByTestId('dashboard-caller-book-new-btn'));
    await waitFor(() => {
      expect(screen.getByText(/ثبت نوبت جدید/i)).toBeTruthy();
    });
  });

  it('MD-TC-0011-03 / MD-AC-0011-03: QBank Curved Tactile Module Launcher Grid renders edge-to-edge single-corner curved tiles with spring arrows, non-overlapping badges, and RBAC filtering', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    const grid = await screen.findByTestId('dashboard-qbank-module-grid');
    expect(grid).toBeTruthy();

    const apptTile = screen.getByTestId('dashboard-qbank-tile-appointments');
    expect(apptTile.className).toContain('qbank-tile');
    expect(apptTile.className).toContain('tactile-key');
    expect(screen.getByTestId('dashboard-qbank-tile-finance')).toBeTruthy();
    expect(screen.getByTestId('dashboard-qbank-spring-appointments')).toBeTruthy();
    unmount();

    // ASSISTANT must not see finance tile in QBank module launcher grid
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-qbank-module-grid')).toBeTruthy();
    });
    expect(screen.queryByTestId('dashboard-qbank-tile-finance')).toBeNull();
  });

  it('MD-TC-0011-04 / MD-AC-0011-04: Interactive 7-Day Jalali Quick Date Scroller switches active date and collapsible high-density cards toggle cleanly', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    const scroller = await screen.findByTestId('dashboard-jalali-scroller');
    expect(scroller).toBeTruthy();

    const day2Btn = screen.getByTestId('dashboard-scroller-day-2');
    fireEvent.click(day2Btn);

    await waitFor(() => {
      expect(day2Btn.getAttribute('aria-pressed')).toBe('true');
      expect(screen.getByTestId('dashboard-selected-day-summary')).toBeTruthy();
    });

    // Test collapsible operatory section toggle
    const toggleBtn = screen.getByTestId('dashboard-collapse-toggle-operatory');
    fireEvent.click(toggleBtn);
    await waitFor(() => {
      expect(screen.queryByTestId('dashboard-operatory-cards-body')).toBeNull();
    });
    fireEvent.click(toggleBtn);
    await waitFor(() => {
      expect(screen.getByTestId('dashboard-operatory-cards-body')).toBeTruthy();
    });
  });

  it('MD-TC-0011-05 / MD-AC-0011-05: Official A4 Daily Clinic Command Briefing print button invokes printOfficialClinicReport with live operational metrics', async () => {
    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});

    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    const printBtn = await screen.findByTestId('dashboard-print-brief-btn');
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalledTimes(1);
    const reportArg = printSpy.mock.calls[0][0];
    expect(reportArg.title).toContain('گزارش فرماندهی روزانه کلینیک');
    expect(reportArg.sections.length).toBeGreaterThanOrEqual(2);
    printSpy.mockRestore();
  });
});

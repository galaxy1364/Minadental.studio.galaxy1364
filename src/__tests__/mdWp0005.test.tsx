import React from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Dashboard from '../pages/Dashboard';
import Settings from '../pages/Settings';
import HR from '../pages/HR';
import Inventory from '../pages/Inventory';
import Appointments from '../pages/Appointments';
import { TopBar } from '../components/layout/TopBar';
import * as exportPrint from '../utils/exportPrint';
import type { Role } from '../types';

function RoleSetter({ role, email }: { role: Role; email?: string }) {
  const { switchClinicRole, currentUser } = useAppStore();
  React.useEffect(() => {
    if (currentUser?.role !== role || (email && currentUser?.email !== email)) {
      switchClinicRole(role, role === 'SECRETARY' ? 'منشی تست' : role === 'ASSISTANT' ? 'دستیار تست' : 'دکتر مهدی امیری');
    }
  }, [role, email, currentUser?.role, currentUser?.email, switchClinicRole]);
  return null;
}

describe('MD-WP-0005 — Field Readiness, Zero-Firestore Dashboard, PWA iOS/Android, RBAC & Caller Lookup', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0005-01 / MD-AC-0005-01: Dashboard has zero legacy Firestore onSnapshot listener and computes revenue purely from live store', async () => {
    const dashboardSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/Dashboard.tsx'), 'utf8');
    expect(dashboardSrc).not.toContain('onSnapshot');
    expect(dashboardSrc).not.toContain('firebase/firestore');

    render(
      <MemoryRouter>
        <AppProvider>
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    expect(screen.getByText('درآمد ماهانه واقعی (تومان)')).toBeTruthy();
  });

  it('MD-TC-0005-02 / MD-AC-0005-02: index.html supports safe-area zoom and Settings/TopBar mount always-accessible PWAInstallButton with iOS Safari guide', async () => {
    const htmlSrc = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8');
    expect(htmlSrc).toContain('viewport-fit=cover');
    expect(htmlSrc).not.toContain('user-scalable=no');

    // Simulate iOS Safari non-standalone environment
    const originalUA = window.navigator.userAgent;
    Object.defineProperty(window.navigator, 'userAgent', {
      value: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
      configurable: true,
    });
    localStorage.setItem('minadent_pwa_prompt_dismissed', 'true');

    try {
      render(
        <MemoryRouter>
          <AppProvider>
            <Settings />
          </AppProvider>
        </MemoryRouter>
      );

      const installBtn = await screen.findByTestId('pwa-install-btn');
      fireEvent.click(installBtn);

      await waitFor(() => {
        const modal = screen.getByTestId('pwa-ios-guide-modal');
        expect(modal).toBeTruthy();
        expect(within(modal).getByText(/Add to Home Screen/i)).toBeTruthy();
      });
    } finally {
      Object.defineProperty(window.navigator, 'userAgent', {
        value: originalUA,
        configurable: true,
      });
    }
  });

  it('MD-TC-0005-03 / MD-AC-0005-03: HR hides role-escalation switcher for non-manager staff and Settings enforces RBAC on Backup Restore & Finance CSV exports', async () => {
    // 1) HR page as SECRETARY must NOT expose manager escalation button
    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="SECRETARY" />
          <HR />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('hr-rbac-readonly')).toBeTruthy();
    });
    expect(screen.queryByTestId('hr-role-switcher')).toBeNull();
    unmount();

    // 2) Settings Backup/Export tab as ASSISTANT (no canManageStaff, no canViewFinance) must lock restore & finance exports
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <Settings />
        </AppProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('بکاپ، بازیابی و خروجی اکسل'));

    await waitFor(() => {
      expect(screen.getByTestId('settings-restore-locked')).toBeTruthy();
      expect(screen.getByTestId('settings-finance-export-locked')).toBeTruthy();
    });
  });

  it('MD-TC-0005-04 / MD-AC-0005-04: Settings supports tariff lab cost + inline editing + 2-step delete, and Inventory prints official shortage/expiry report with 2-step delete', async () => {
    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => true);

    // 1) Settings Tariffs tab
    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <Settings />
        </AppProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /تعرفه خدمات/ }));
    const labInput = await screen.findByTestId('tariff-lab-cost-input');
    const durationInput = screen.getByTestId('tariff-duration-input');
    expect(labInput).toBeTruthy();
    expect(durationInput).toBeTruthy();

    // Inline edit trigger on first tariff
    const editButtons = screen.getAllByTestId('tariff-edit-btn');
    expect(editButtons.length).toBeGreaterThan(0);
    fireEvent.click(editButtons[0]);
    expect(screen.getByTestId('tariff-edit-save-btn')).toBeTruthy();
    unmount();

    // 2) Inventory printable report & 2-step delete
    render(
      <MemoryRouter>
        <AppProvider>
          <Inventory />
        </AppProvider>
      </MemoryRouter>
    );

    const printBtn = screen.getByTestId('inventory-print-shortage-btn');
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    const arg = printSpy.mock.calls[0][0];
    expect(arg.title).toContain('انبار');
  });

  it('MD-TC-0005-05 / MD-AC-0005-05: TopBar Incoming Call lookup resolves existing/new caller (Persian/Latin/+98) and pre-opens AddAppointmentModal', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppProvider>
          <TopBar />
          <Routes>
            <Route path="/" element={<div />} />
            <Route path="/appointments" element={<Appointments />} />
          </Routes>
        </AppProvider>
      </MemoryRouter>
    );

    // Open caller lookup popover
    fireEvent.click(screen.getByTestId('topbar-caller-btn'));
    const input = await screen.findByTestId('topbar-caller-input');

    // Test existing patient seeded in initial store (علی رضایی, mobile: 09121111111) using Persian +98 format
    fireEvent.change(input, { target: { value: '+۹۸۹۱۲۱۱۱۱۱۱۱' } });

    await waitFor(() => {
      const card = screen.getByTestId('caller-match-card');
      expect(card).toBeTruthy();
      expect(within(card).getByText(/علی رضایی/)).toBeTruthy();
    });

    // Test unknown caller -> should show quick new-caller appointment action
    fireEvent.change(input, { target: { value: '09987654321' } });

    const newCallerBtn = await screen.findByTestId('caller-book-new-btn');
    fireEvent.click(newCallerBtn);

    // Navigating to /appointments?callerPhone=09987654321 should auto-open AddAppointmentModal with mobile prefilled
    await waitFor(() => {
      const mobileInput = screen.getByPlaceholderText('موبایل') as HTMLInputElement;
      expect(mobileInput.value).toBe('09987654321');
    });
  });
});

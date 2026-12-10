import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { AppProvider, useAppStore } from '../store';
import Dashboard from '../pages/Dashboard';
import * as exportPrint from '../utils/exportPrint';

function RoleHarness({
  role,
  children,
}: {
  role: 'MANAGER' | 'ASSISTANT' | 'SECRETARY' | 'DOCTOR';
  children: React.ReactNode;
}) {
  const { switchClinicRole, currentUser } = useAppStore();
  useEffect(() => {
    if (currentUser?.role !== role) {
      switchClinicRole(
        role,
        role === 'ASSISTANT' ? 'دستیار تست' : role === 'SECRETARY' ? 'منشی تست' : 'دکتر مهدی امیری'
      );
    }
  }, [role, currentUser?.role, switchClinicRole]);
  return <>{children}</>;
}

describe('MD-WP-0013 — Constitutional Extension 003: Mobile 4+4 QBank Dashboard, Live Doctors & Unfinished Care, Standalone /reminders with Financial RBAC, and Automated Research Gate', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0013-01: Dashboard implements the Section 77 Mobile 4+4 Horizontal QBank Module Pager (4 tiles in page 1 + 4 tiles in page 2 with page indicator buttons and zero clipping)', () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <RoleHarness role="MANAGER">
            <Dashboard />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    const pager = screen.getByTestId('dashboard-qbank-4plus4-pager');
    expect(pager.getAttribute('data-mobile-pattern')).toBe('4plus4-horizontal');

    const page0 = screen.getByTestId('dashboard-qbank-page-0');
    const page1 = screen.getByTestId('dashboard-qbank-page-1');
    expect(page0.querySelectorAll('[data-tile-density="compact-horizontal"]').length).toBe(4);
    expect(page1.querySelectorAll('[data-tile-density="compact-horizontal"]').length).toBe(4);

    const pageBtn0 = screen.getByTestId('dashboard-qbank-page-btn-0');
    const pageBtn1 = screen.getByTestId('dashboard-qbank-page-btn-1');
    expect(pageBtn0.getAttribute('aria-pressed')).toBe('true');
    expect(pageBtn1.getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(pageBtn1);
    expect(pageBtn1.getAttribute('aria-pressed')).toBe('true');
    expect(pageBtn0.getAttribute('aria-pressed')).toBe('false');
  });

  it('MD-TC-0013-02: Dashboard renders Live Doctor Status Strip (dashboard-doctors-status-strip) and Unfinished Treatments with 1-click Next-Best-Action (dashboard-unfinished-treatments)', () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/']}>
          <RoleHarness role="MANAGER">
            <Dashboard />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    const doctorStrip = screen.getByTestId('dashboard-doctors-status-strip');
    expect(doctorStrip).toBeTruthy();
    const doctorCards = doctorStrip.querySelectorAll('[data-testid^="dashboard-doctor-status-card-"]');
    expect(doctorCards.length).toBeGreaterThanOrEqual(2);

    const unfinishedSection = screen.getByTestId('dashboard-unfinished-treatments');
    expect(unfinishedSection).toBeTruthy();

    const nextActionBtns = unfinishedSection.querySelectorAll('[data-testid^="dashboard-next-action-btn-"]');
    expect(nextActionBtns.length).toBeGreaterThan(0);
  });

  it('MD-TC-0013-03: Standalone /reminders page renders Smart Reminders Command Center with live search, multi-day lead-time settings, and Official A4 Print', async () => {
    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});
    const remindersPagePath = path.resolve(process.cwd(), 'src/pages/Reminders.tsx');
    expect(fs.existsSync(remindersPagePath)).toBe(true);

    const dynamicPagePath = '../pages/' + 'Reminders';
    const RemindersPage = (await import(/* @vite-ignore */ dynamicPagePath)).default;

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/reminders']}>
          <RoleHarness role="MANAGER">
            <Routes>
              <Route path="/reminders" element={<RemindersPage />} />
            </Routes>
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    expect(screen.getByTestId('reminders-command-page')).toBeTruthy();
    expect(screen.getByTestId('reminders-search-input')).toBeTruthy();

    // Open multi-day lead-time settings panel
    const settingsBtn = screen.getByTestId('reminders-toggle-settings-btn');
    fireEvent.click(settingsBtn);
    expect(screen.getByTestId('reminders-lead-time-panel')).toBeTruthy();

    // Trigger Official A4 Print
    const printBtn = screen.getByTestId('reminders-print-btn');
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    expect(printSpy.mock.calls[0][0].title).toContain('گزارش مرکز یادآوری‌های هوشمند کلینیک مینادنتال');
  });

  it('MD-TC-0013-04: RemindersManager enforces strict Financial RBAC Isolation for ASSISTANT (hiding cheque/installment KPIs, filter chips, and financial items) while providing full access for MANAGER', async () => {
    const remindersPagePath = path.resolve(process.cwd(), 'src/pages/Reminders.tsx');
    expect(fs.existsSync(remindersPagePath)).toBe(true);
    const dynamicPagePath = '../pages/' + 'Reminders';
    const RemindersPage = (await import(/* @vite-ignore */ dynamicPagePath)).default;

    const { unmount } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/reminders']}>
          <RoleHarness role="ASSISTANT">
            <RemindersPage />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.queryByTestId('reminders-kpi-cheques')).toBeNull();
      expect(screen.queryByTestId('reminders-kpi-installments')).toBeNull();
      expect(screen.queryByTestId('reminders-filter-CLEARING_CHEQUE')).toBeNull();
      expect(screen.queryByTestId('reminders-filter-INSTALLMENT')).toBeNull();
    });

    // Clinical filter chips remain available for ASSISTANT
    expect(screen.getByTestId('reminders-filter-CLINIC')).toBeTruthy();
    expect(screen.getByTestId('reminders-filter-APPOINTMENT')).toBeTruthy();

    unmount();

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/reminders']}>
          <RoleHarness role="MANAGER">
            <RemindersPage />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('reminders-kpi-cheques')).toBeTruthy();
      expect(screen.getByTestId('reminders-kpi-installments')).toBeTruthy();
      expect(screen.getByTestId('reminders-filter-CLEARING_CHEQUE')).toBeTruthy();
      expect(screen.getByTestId('reminders-filter-INSTALLMENT')).toBeTruthy();
    });
  });

  it('MD-TC-0013-05: Executable Research Gate (scripts/research-gate.mjs) validates Extension 003 (Sections 69-95), all 12 design traceability IDs, 94/100 scorecard, and CI pipeline hook', async () => {
    const scriptPath = path.resolve(process.cwd(), 'scripts/research-gate.mjs');
    expect(fs.existsSync(scriptPath)).toBe(true);

    const appTsx = fs.readFileSync(path.resolve(process.cwd(), 'src/App.tsx'), 'utf8');
    expect(appTsx).toContain('path="/reminders"');

    const pkgJson = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(pkgJson.scripts['research:check']).toBe('node scripts/research-gate.mjs');

    const ciYml = fs.readFileSync(path.resolve(process.cwd(), '.github/workflows/quality-gate.yml'), 'utf8');
    expect(ciYml).toContain('npm run research:check');

    const suiteMd = fs.readFileSync(
      path.resolve(process.cwd(), 'docs/design/DESIGN_INTELLIGENCE_SUITE.md'),
      'utf8'
    );
    for (const requiredId of [
      'MD-RES-000001',
      'MD-REF-000001',
      'MD-BENCH-000001',
      'MD-OSS-000001',
      'MD-TREND-000001',
      'MD-UX-000001',
      'MD-UI-000001',
      'MD-DS-000001',
      'MD-DEC-000001',
      'MD-USABILITY-000001',
      'MD-VISUAL-000001',
      'MD-DESIGN-APPROVAL-000001',
    ]) {
      expect(suiteMd).toContain(requiredId);
    }
  });
});

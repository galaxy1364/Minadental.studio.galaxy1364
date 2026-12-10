import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'fs';
import path from 'path';
import { AppProvider, useAppStore } from '../store';
import { BottomDock } from '../components/layout/BottomDock';
import Finance from '../pages/Finance';
import { PaymentModal } from '../components/PaymentModal';
import Settings from '../pages/Settings';
import * as exportPrint from '../utils/exportPrint';
import { Role } from '../types';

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

describe('MD-WP-0008 — 2026 Liquid-Glass Tactile Shell, PWA/APK/IPA Packaging, Z-Report, Sayadi 16-Digit Validation & Lab Ledger', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('MD-TC-0008-01 / MD-AC-0008-01: Every module has a unique non-repeating theme color in moduleThemes.ts and BottomDock renders tactile 2-col QBank tiles + RBAC isolation', async () => {
    const themeFile = path.resolve(process.cwd(), 'src/config/moduleThemes.ts');
    expect(fs.existsSync(themeFile)).toBe(true);
    const themeImportPath = '../config/' + 'moduleThemes';
    const mod = await import(/* @vite-ignore */ themeImportPath);
    const themes = Object.values(mod.MODULE_THEMES) as Array<{ accentHex: string }>;
    expect(themes.length).toBeGreaterThanOrEqual(16);

    // Zero duplicate accent hex colors across modules
    const uniqueHex = new Set(themes.map((t) => t.accentHex.toLowerCase()));
    expect(uniqueHex.size).toBe(themes.length);

    // BottomDock renders floating liquid-glass nav with tactile keys and hides personal-finance for ASSISTANT
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <BottomDock />
        </AppProvider>
      </MemoryRouter>
    );

    const dockNav = screen.getByTestId('bottom-dock-nav');
    expect(dockNav.className).toContain('liquid-dock');

    // Open More sheet -> 2-col QBank curved grid, personal-finance hidden for non-finance ASSISTANT
    fireEvent.click(screen.getByText('بیشتر'));
    await waitFor(() => {
      const moreGrid = screen.getByTestId('bottom-dock-more-grid');
      expect(moreGrid.className).toContain('grid-cols-2');
      expect(moreGrid.textContent).not.toContain('مالی شخصی');
    });
    unmount();
  });

  it('MD-TC-0008-02 / MD-AC-0008-02: Simultaneous PWA shortcuts, Capacitor APK/IPA config, Android assetlinks.json, and Settings mobile packaging card exist and are valid', async () => {
    const viteCfg = fs.readFileSync(path.resolve(process.cwd(), 'vite.config.ts'), 'utf8');
    expect(viteCfg).toContain('shortcuts:');
    expect(viteCfg).toContain('/appointments');
    expect(viteCfg).toContain('/patients?new=1');

    const capCfgPath = path.resolve(process.cwd(), 'capacitor.config.ts');
    expect(fs.existsSync(capCfgPath)).toBe(true);
    const capCfg = fs.readFileSync(capCfgPath, 'utf8');
    expect(capCfg).toContain('ir.minadental.clinic');
    expect(capCfg).toContain("webDir: 'dist'");

    const assetLinksPath = path.resolve(process.cwd(), 'public/.well-known/assetlinks.json');
    expect(fs.existsSync(assetLinksPath)).toBe(true);
    const assetLinks = JSON.parse(fs.readFileSync(assetLinksPath, 'utf8'));
    expect(Array.isArray(assetLinks)).toBe(true);
    expect(assetLinks[0]?.target?.package_name).toBe('ir.minadental.clinic');

    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Settings />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const card = screen.getByTestId('settings-mobile-packaging-card');
      expect(card).toBeTruthy();
      expect(card.textContent).toContain('PWA');
      expect(card.textContent).toContain('APK');
      expect(card.textContent).toContain('IPA');
    });
  });

  it('MD-TC-0008-03 / MD-AC-0008-03: Finance enforces canViewFinance RBAC lock and provides live Daily Cash Register Closing (Z-Report) with POS/Cash variance and A4 official print', async () => {
    // 1. Non-finance role (ASSISTANT) MUST be locked out of Finance page
    const { unmount } = render(
      <MemoryRouter initialEntries={['/finance']}>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <Finance />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('finance-rbac-locked')).toBeTruthy();
    });
    unmount();

    // 2. Manager opens Z-Report tab, enters physical POS/Cash count, sees live variance & triggers official A4 print
    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});

    render(
      <MemoryRouter initialEntries={['/finance?tab=Z_REPORT']}>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Finance />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('finance-zreport-panel')).toBeTruthy();
    });

    const posInput = screen.getByTestId('zreport-actual-pos-input') as HTMLInputElement;
    fireEvent.change(posInput, { target: { value: '500000' } });

    await waitFor(() => {
      expect(screen.getByTestId('zreport-variance-box')).toBeTruthy();
    });

    fireEvent.click(screen.getByTestId('finance-zreport-print-btn'));
    expect(printSpy).toHaveBeenCalledTimes(1);
    const args = printSpy.mock.calls[0][0];
    expect(args.title).toContain('بستن صندوق');
    printSpy.mockRestore();
  });

  it('MD-TC-0008-04 / MD-AC-0008-04: 16-digit Iranian Sayadi cheque validation blocks malformed numbers (Persian/English) and accepts exact 16-digit numbers in PaymentModal', async () => {
    const engine = await import('../utils/financeEngine');
    expect(engine.validateSayadiNumber('1405123456789012').valid).toBe(true);
    expect(engine.validateSayadiNumber('۱۴۰۵۱۲۳۴۵۶۷۸۹۰۱۲').valid).toBe(true);
    expect(engine.validateSayadiNumber('1405-1234-5678-9012').normalized).toBe('1405123456789012');
    expect(engine.validateSayadiNumber('12345').valid).toBe(false);

    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <PaymentModal patientId="1" defaultAmount={2500000} onClose={() => {}} />
        </AppProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByText('چک (پاس‌شونده / ضمانت)'));
    const sayadiInput = screen.getByPlaceholderText('1403123456789012');
    fireEvent.change(sayadiInput, { target: { value: '123456' } });
    fireEvent.click(screen.getByText('ثبت چک پاس‌شونده و اتصال به یادآوری'));

    await waitFor(() => {
      const err = screen.getByTestId('payment-sayadi-error');
      expect(err.textContent).toContain('۱۶ رقم');
    });
    expect(screen.queryByTestId('payment-tracking-code')).toBeNull();

    // Now enter valid 16-digit Persian Sayadi number -> succeeds!
    fireEvent.change(sayadiInput, { target: { value: '۱۴۰۵۹۸۷۶۵۴۳۲۱۰۱۲' } });
    fireEvent.click(screen.getByText('ثبت چک پاس‌شونده و اتصال به یادآوری'));

    await waitFor(() => {
      expect(screen.getByTestId('payment-tracking-code')).toBeTruthy();
    });
  });

  it('MD-TC-0008-05 / MD-AC-0008-05: Finance Z-Report & Lab Ledger accurately computes per-lab balances and net clinic operational margin', async () => {
    const engine = await import('../utils/financeEngine');
    const ledger = engine.computeLabFinancialLedger([
      {
        id: 'L1',
        patientId: '1',
        doctorId: 'd1',
        labName: 'لابراتوار پارس دنتال',
        type: 'FIXED',
        sentDate: new Date().toISOString(),
        expectedDate: new Date().toISOString(),
        status: 'SENT',
        cost: 1800000,
      },
      {
        id: 'L2',
        patientId: '1',
        doctorId: 'd1',
        labName: 'لابراتوار پارس دنتال',
        type: 'FIXED',
        sentDate: new Date().toISOString(),
        expectedDate: new Date().toISOString(),
        status: 'DELIVERED',
        cost: 2200000,
      },
      {
        id: 'L3',
        patientId: '2',
        doctorId: 'd1',
        labName: 'لابراتوار آریا',
        type: 'REMOVABLE',
        sentDate: new Date().toISOString(),
        expectedDate: new Date().toISOString(),
        status: 'RECEIVED',
        cost: 900000,
      },
    ]);

    expect(ledger.totalLabCost).toBe(4900000);
    expect(ledger.byLab.length).toBe(2);
    const pars = ledger.byLab.find((x: { labName: string }) => x.labName === 'لابراتوار پارس دنتال');
    expect(pars?.totalCost).toBe(4000000);
    expect(pars?.orderCount).toBe(2);

    render(
      <MemoryRouter initialEntries={['/finance?tab=Z_REPORT']}>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Finance />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const labBox = screen.getByTestId('finance-lab-ledger-box');
      expect(labBox).toBeTruthy();
      expect(labBox.textContent).toContain('تراز لابراتوارها');
    });
  });
});

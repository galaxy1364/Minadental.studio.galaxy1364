import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { AppProvider, useAppStore } from '../store';
import Patients from '../pages/Patients';
import { downloadCsv, downloadJsonFile } from '../utils/exportPrint';
import {
  patients as patientsTable,
  appointments as appointmentsTable,
  treatmentRecords as treatmentRecordsTable,
  installmentPlans as installmentPlansTable,
  cheques as chequesTable,
  financeTransactions as financeTransactionsTable,
  customReminders as customRemindersTable,
  labOrders as labOrdersTable,
  implantCases as implantCasesTable,
  patientImages as patientImagesTable,
} from '../db/schema';
import type { Role } from '../types';

function StoreProbe({
  role,
  theme,
  onStore,
  children,
}: {
  role?: Role;
  theme?: 'light' | 'dark';
  onStore: (s: ReturnType<typeof useAppStore>) => void;
  children?: React.ReactNode;
}) {
  const store = useAppStore();
  onStore(store);
  useEffect(() => {
    if (role && store.currentUser?.role !== role) {
      store.switchClinicRole(role);
    }
  }, [role]);
  useEffect(() => {
    if (theme && store.theme !== theme) {
      store.setTheme(theme);
    }
  }, [theme]);
  return <>{children}</>;
}

describe('MD-WP-0029 — Backup/Disaster Recovery Drill, Memory Leak Audit, WCAG/RTL/Dark-Mode Accessibility & PostgreSQL Relational Schema Integrity', () => {
  beforeEach(() => {
    localStorage.clear();
    cleanup();
  });

  it('MD-TC-0029-01: Full Backup & Disaster Recovery Drill — Checksum Integrity, Tamper Rejection, Schema Validation, RBAC Block, Wipe -> 100% Parity Restore & Post-Restore Live Mutation', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );

    await waitFor(() => expect(store.patients.length).toBeGreaterThan(0));

    // 1. Seed a rich patient with clinical + financial + PACS + lab + implant records
    let richId = '';
    await act(async () => {
      const created = await store.addPatient({
        firstName: 'پویا',
        lastName: 'بکاپ‌تست',
        mobile: '09128881234',
        nationalId: '0499370899',
        bloodType: 'O+',
        bmi: 24.6,
        allergies: 'آسپرین',
        diabetic: true,
        patientTags: ['VIP', 'ایمپلنت'],
      });
      richId = created.id;
      await store.updatePatientToothState(richId, { toothNumber: '16', status: 'IMPLANT' });
      await store.addPatientImage({
        patientId: richId,
        title: 'CBCT فک بالا',
        modality: 'CBCT',
        date: new Date().toISOString(),
        dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      });
      await store.addAppointment({
        patientId: richId,
        doctorId: store.doctors[0].id,
        unitId: 'BLUE',
        date: new Date(Date.now() + 86_400_000).toISOString(),
        durationMinutes: 45,
        status: 'BOOKED',
        type: 'جراحی ایمپلنت',
      });
      await store.addLabOrder({
        patientId: richId,
        doctorId: store.doctors[0].id,
        toothNumber: '16',
        labName: 'لابراتوار پارس',
        type: 'FIXED',
        sentDate: new Date().toISOString(),
        expectedDate: new Date(Date.now() + 5 * 86_400_000).toISOString(),
        cost: 3_500_000,
        status: 'SENT',
      });
      await store.addImplantCase({
        patientId: richId,
        doctorId: store.doctors[0].id,
        toothNumber: '16',
        brand: 'Straumann',
        surgeryDate: new Date().toISOString(),
        stage: 'SURGERY',
      });
      await store.addToWaitlist({
        patientId: richId,
        preferredDoctorId: store.doctors[0].id,
        preferredTimeSlot: 'صبح',
        priority: 'HIGH',
        notes: 'تست فهرست انتظار بکاپ',
      });
    });

    await waitFor(() => {
      const p = store.patients.find((x) => x.id === richId);
      expect((p?.toothStates?.length || 0)).toBeGreaterThanOrEqual(1);
      expect(p?.toothStates?.some((t) => t.toothNumber === '16' && t.status === 'IMPLANT')).toBe(true);
      expect(store.patientImages.some((i) => i.patientId === richId)).toBe(true);
    });

    // 2. Export v3 backup with checksum
    const backupJson = store.exportBackupJson();
    const parsedBackup = JSON.parse(backupJson);
    expect(parsedBackup.version).toBe(3);
    expect(String(parsedBackup.checksum)).toMatch(/^MDCHK-[0-9a-f]{16}$/);
    expect(Array.isArray(parsedBackup.data.waitlist)).toBe(true);

    // 3. Tamper detection: modifying a single digit inside data must fail checksum without touching state!
    const tamperedJson = backupJson.replace('پویا', 'هکر');
    const tamperRes = store.importBackupJson(tamperedJson);
    expect(tamperRes.ok).toBe(false);
    expect(tamperRes.error).toContain('دستکاری');
    expect(store.patients.find((p) => p.id === richId)?.firstName).toBe('پویا');

    // 4. Malformed schema rejection (atomic, zero partial corruption)
    const malformedRes = store.importBackupJson(
      JSON.stringify({ patients: [{ id: '', firstName: 123, lastName: null }] })
    );
    expect(malformedRes.ok).toBe(false);
    expect(store.patients.find((p) => p.id === richId)?.firstName).toBe('پویا');

    // 5. RBAC enforcement directly in store.importBackupJson: SECRETARY cannot restore!
    await act(async () => {
      store.switchClinicRole('SECRETARY');
    });
    await waitFor(() => expect(store.canManageStaff).toBe(false));
    const secRestore = store.importBackupJson(backupJson);
    expect(secRestore.ok).toBe(false);
    expect(secRestore.error).toContain('مدیر');

    // Switch back to MANAGER and simulate catastrophic patient deletion
    await act(async () => {
      store.switchClinicRole('MANAGER');
    });
    await waitFor(() => expect(store.canManageStaff).toBe(true));

    await act(async () => {
      const deleted = await store.deletePatient(richId);
      expect(deleted).toBe(true);
    });
    await waitFor(() => {
      expect(store.patients.some((p) => p.id === richId)).toBe(false);
      expect(store.patientImages.some((i) => i.patientId === richId)).toBe(false);
      expect(store.labOrders.some((l) => l.patientId === richId)).toBe(false);
      expect(store.implantCases.some((im) => im.patientId === richId)).toBe(false);
    });

    // 6. Disaster Recovery Restore -> 100% parity across EVERY collection!
    await act(async () => {
      const restoreRes = store.importBackupJson(backupJson);
      expect(restoreRes.ok).toBe(true);
    });

    await waitFor(() => {
      const restored = store.patients.find((p) => p.id === richId);
      expect(restored).toBeTruthy();
      expect(restored?.firstName).toBe('پویا');
      expect(restored?.bmi).toBe(24.6);
      expect(restored?.bloodType).toBe('O+');
      expect(restored?.toothStates?.some((t) => t.toothNumber === '16' && t.status === 'IMPLANT')).toBe(true);
      expect(store.patientImages.some((i) => i.patientId === richId)).toBe(true);
      expect(store.labOrders.some((l) => l.patientId === richId)).toBe(true);
      expect(store.implantCases.some((im) => im.patientId === richId)).toBe(true);
      expect(store.waitlist.some((w) => w.patientId === richId)).toBe(true);
    });

    // 7. Post-restore live mutation works immediately (proving deletedPatientIds cache was cleared on restore!)
    await act(async () => {
      await store.updatePatient(richId, { notes: 'ویرایش موفق پس از بازیابی فاجعه' });
    });
    await waitFor(() => {
      expect(store.patients.find((p) => p.id === richId)?.notes).toBe('ویرایش موفق پس از بازیابی فاجعه');
    });
  });

  it('MD-TC-0029-02: Memory Leak & Resource Cleanup Audit — 50× Open/Close PatientProfile & AddPatientModal, Zero Leaked Blob URLs, Zero Leaked Window Listeners', async () => {
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-url');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    // Track online/offline/keydown listeners added vs removed on window
    const listenerBalance = new Map<string, number>();
    const origAdd = window.addEventListener.bind(window);
    const origRemove = window.removeEventListener.bind(window);
    const addSpy = vi.spyOn(window, 'addEventListener').mockImplementation((type, listener, opts) => {
      if (['online', 'offline', 'keydown', 'resize'].includes(String(type))) {
        listenerBalance.set(String(type), (listenerBalance.get(String(type)) || 0) + 1);
      }
      return origAdd(type, listener, opts);
    });
    const removeSpy = vi.spyOn(window, 'removeEventListener').mockImplementation((type, listener, opts) => {
      if (['online', 'offline', 'keydown', 'resize'].includes(String(type))) {
        listenerBalance.set(String(type), (listenerBalance.get(String(type)) || 0) - 1);
      }
      return origRemove(type, listener, opts);
    });

    let store!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients']}>
          <StoreProbe role="MANAGER" onStore={(s) => (store = s)}>
            <Patients />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(screen.getAllByTestId('patient-card').length).toBeGreaterThan(0));

    // 1. Open and close PatientProfile 30 times + AddPatientModal 20 times = 50 modal cycles!
    for (let i = 0; i < 30; i++) {
      const cards = screen.getAllByTestId('patient-card');
      fireEvent.click(cards[i % cards.length]);
      const closeBtn = screen.getByTestId('patient-profile-close-btn');
      fireEvent.click(closeBtn);
    }

    for (let i = 0; i < 20; i++) {
      fireEvent.click(screen.getByText('پرونده جدید'));
      const shell = screen.getByTestId('add-patient-modal-shell');
      const closeButtons = shell.querySelectorAll('button');
      fireEvent.click(closeButtons[0]);
    }

    // Zero residual modal overlays left in DOM
    expect(screen.queryByTestId('patient-profile-close-btn')).toBeNull();
    expect(screen.queryByTestId('add-patient-modal-shell')).toBeNull();

    // 2. Execute 10 CSV & JSON exports -> every createObjectURL MUST be revoked (0 leaked Blobs!)
    for (let i = 0; i < 5; i++) {
      downloadCsv(`test-${i}.csv`, ['نام', 'موبایل'], [['علی', '09121234567']]);
      downloadJsonFile(`test-${i}.json`, store.exportBackupJson());
    }
    expect(createUrlSpy).toHaveBeenCalledTimes(10);
    expect(revokeUrlSpy).toHaveBeenCalledTimes(10);

    // 3. Unmount entire app -> net leaked window listeners MUST equal 0!
    unmount();
    for (const [evt, balance] of listenerBalance.entries()) {
      expect(balance, `Leaked window '${evt}' event listener!`).toBe(0);
    }

    addSpy.mockRestore();
    removeSpy.mockRestore();
    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
  }, 30_000);

  it('MD-TC-0029-03: WCAG 2.2 AA Accessibility, RTL Direction, Mobile Viewport (375px) Layout & Dark/Light Theme Parity Audit', async () => {
    // Simulate iPhone SE / Android compact mobile viewport (375×812)
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 375 });
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: 812 });

    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients']}>
          <StoreProbe role="MANAGER" theme="dark" onStore={(s) => (store = s)}>
            <Patients />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => {
      expect(document.documentElement.classList.contains('dark')).toBe(true);
      expect(screen.getAllByTestId('patient-card').length).toBeGreaterThan(0);
    });

    // Audit all interactive buttons in Patients header for accessible text, title, or aria-label
    const allButtons = Array.from(document.querySelectorAll('button'));
    const unlabeledButtons = allButtons.filter((btn) => {
      const text = (btn.textContent || '').trim();
      const aria = (btn.getAttribute('aria-label') || '').trim();
      const title = (btn.getAttribute('title') || '').trim();
      return !text && !aria && !title;
    });
    expect(unlabeledButtons.length).toBe(0);

    // Open search bar -> verify close button has accessible aria-label
    fireEvent.click(screen.getByTitle('جستجوی بیمار'));
    const closeSearchBtn = screen.getByTestId('patients-search-close-btn');
    expect(closeSearchBtn.getAttribute('aria-label')).toBeTruthy();
    fireEvent.click(closeSearchBtn);

    // Open PatientProfile -> verify fullscreen-mobile overlay uses RTL & 100dvh safe height
    fireEvent.click(screen.getAllByTestId('patient-card')[0]);
    const overlay = document.querySelector('[data-overlay-mode="fullscreen-mobile"]');
    expect(overlay).toBeTruthy();
    expect(overlay?.getAttribute('dir')).toBe('rtl');
    expect(overlay?.className).toContain('h-[100dvh]');
    fireEvent.click(screen.getByTestId('patient-profile-close-btn'));

    // Toggle back to light theme cleanly
    await act(async () => {
      store.setTheme('light');
    });
    await waitFor(() => expect(document.documentElement.classList.contains('dark')).toBe(false));
  });

  it('MD-TC-0029-04: PostgreSQL Drizzle Schema Integrity — Primary Keys, Unique FileNumber Constraint & Complete Foreign Key Cascade/Set-Null Matrix Across All 9 Child Tables', () => {
    const pCfg = getTableConfig(patientsTable);
    expect(pCfg.name).toBe('patients');
    const idCol = pCfg.columns.find((c) => c.name === 'id');
    const fileNumCol = pCfg.columns.find((c) => c.name === 'file_number');
    expect(idCol?.primary).toBe(true);
    expect(fileNumCol?.isUnique).toBe(true);

    // Every child table linked to patients MUST declare a valid FK with cascade or set null (zero orphan-inducing omissions!)
    const childExpectations: Array<{ table: any; expectedAction: 'cascade' | 'set null' }> = [
      { table: appointmentsTable, expectedAction: 'set null' },
      { table: treatmentRecordsTable, expectedAction: 'cascade' },
      { table: installmentPlansTable, expectedAction: 'cascade' },
      { table: chequesTable, expectedAction: 'cascade' },
      { table: financeTransactionsTable, expectedAction: 'cascade' },
      { table: customRemindersTable, expectedAction: 'set null' },
      { table: labOrdersTable, expectedAction: 'cascade' },
      { table: implantCasesTable, expectedAction: 'cascade' },
      { table: patientImagesTable, expectedAction: 'cascade' },
    ];

    for (const { table, expectedAction } of childExpectations) {
      const cfg = getTableConfig(table);
      const patientFk = cfg.foreignKeys.find((fk) => {
        const ref = fk.reference();
        return getTableConfig(ref.foreignTable).name === 'patients';
      });
      expect(patientFk, `Missing patients FK on table ${cfg.name}`).toBeTruthy();
      expect(patientFk?.onDelete, `Unexpected onDelete policy on ${cfg.name}`).toBe(expectedAction);
    }
  });
});

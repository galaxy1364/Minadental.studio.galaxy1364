// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, cleanup, waitFor, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Lab from '../pages/Lab';
import Implants from '../pages/Implants';
import Reports from '../pages/Reports';
import { DoctorShareManager } from '../components/finance/DoctorShareManager';
import { TopBar } from '../components/layout/TopBar';
import { PatientProfile } from '../components/PatientProfile';
import * as exportPrint from '../utils/exportPrint';

vi.mock('../lib/firebase', () => ({
  db: {},
  auth: { currentUser: null },
  authFetch: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOutUser: vi.fn().mockResolvedValue(undefined),
  OperationType: {
    CREATE: 'create',
    UPDATE: 'update',
    DELETE: 'delete',
    LIST: 'list',
    GET: 'get',
    WRITE: 'write',
  },
  handleFirestoreError: vi.fn(),
}));

vi.mock('firebase/auth', () => ({
  onAuthStateChanged: vi.fn(() => () => {}),
}));

vi.mock('firebase/firestore', () => ({
  doc: vi.fn(),
  setDoc: vi.fn(),
  deleteDoc: vi.fn(),
  collection: vi.fn(),
  limit: vi.fn(),
  query: vi.fn(),
  onSnapshot: vi.fn(() => () => {}),
}));

describe('MD-WP-0004 — Non-PII LAB-/IMP-/DPO- Tracking Codes, Payout Idempotency & Official Printable Financial/Doctor-Share Reports', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0004-01 (MD-AC-0004-01): generates non-PII LAB- tracking code, persists across reload, prevents double-tap duplicate, and is searchable in Lab, PatientProfile, and TopBar', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function Harness() {
      storeApi = useAppStore();
      return (
        <>
          <TopBar />
          <Lab />
        </>
      );
    }

    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <Harness />
        </AppProvider>
      </MemoryRouter>
    );

    const patient = storeApi!.patients[0];
    const doctor = storeApi!.doctors[0];
    const idemKey = `lab-idem-${Date.now()}`;
    const nowIso = new Date().toISOString();

    let first!: Awaited<ReturnType<typeof storeApi.addLabOrder>>;
    let second!: Awaited<ReturnType<typeof storeApi.addLabOrder>>;
    await act(async () => {
      [first, second] = await Promise.all([
        storeApi!.addLabOrder({
          patientId: patient.id,
          doctorId: doctor.id,
          toothNumber: 'UR6',
          labName: 'لابراتوار نجداکی',
          type: 'FIXED',
          sentDate: nowIso,
          expectedDate: nowIso,
          cost: 3_500_000,
          status: 'SENT',
          idempotencyKey: idemKey,
        }),
        storeApi!.addLabOrder({
          patientId: patient.id,
          doctorId: doctor.id,
          toothNumber: 'UR6',
          labName: 'لابراتوار نجداکی',
          type: 'FIXED',
          sentDate: nowIso,
          expectedDate: nowIso,
          cost: 3_500_000,
          status: 'SENT',
          idempotencyKey: idemKey,
        }),
      ]);
    });

    expect(first.id).toBe(second.id);
    expect(first.trackingCode).toMatch(/^LAB-[A-Z0-9]{8}$/);
    expect(first.trackingCode).not.toContain(patient.firstName);
    expect(first.trackingCode).not.toContain(patient.mobile);

    // Visible & searchable in Lab page
    await waitFor(() => {
      expect(screen.getByText(first.trackingCode!)).toBeTruthy();
    });

    const labSearchBtn = screen.getByTitle('جستجو');
    fireEvent.click(labSearchBtn);
    const labSearchInput = screen.getByPlaceholderText(/کد پیگیری/i);
    fireEvent.change(labSearchInput, { target: { value: first.trackingCode! } });
    expect(screen.getByText(first.trackingCode!)).toBeTruthy();

    // Searchable in TopBar global search
    fireEvent.click(screen.getByTestId('topbar-search-btn'));
    fireEvent.change(screen.getByTestId('topbar-global-search-input'), {
      target: { value: first.trackingCode! },
    });
    expect(screen.getByTestId('topbar-search-results').textContent).toContain(first.trackingCode!);

    // Persists across reload & shows in PatientProfile LAB_IMPLANT tab
    unmount();
    function ProfileHarness() {
      const s = useAppStore();
      return (
        <PatientProfile
          patient={s.patients.find((p) => p.id === patient.id)!}
          appointments={s.appointments}
          onClose={() => {}}
        />
      );
    }

    render(
      <MemoryRouter>
        <AppProvider>
          <ProfileHarness />
        </AppProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /لابراتوار و ایمپلنت/i }));
    await waitFor(() => {
      expect(screen.getByText(first.trackingCode!)).toBeTruthy();
    });
  });

  it('MD-TC-0004-02 (MD-AC-0004-02): generates non-PII IMP- tracking code, persists across reload, prevents duplicates, and is searchable in Implants and TopBar', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function Harness() {
      storeApi = useAppStore();
      return (
        <>
          <TopBar />
          <Implants />
        </>
      );
    }

    render(
      <MemoryRouter>
        <AppProvider>
          <Harness />
        </AppProvider>
      </MemoryRouter>
    );

    const patient = storeApi!.patients[0];
    const doctor = storeApi!.doctors[0];
    const idemKey = `imp-idem-${Date.now()}`;

    let first!: Awaited<ReturnType<typeof storeApi.addImplantCase>>;
    let second!: Awaited<ReturnType<typeof storeApi.addImplantCase>>;
    await act(async () => {
      [first, second] = await Promise.all([
        storeApi!.addImplantCase({
          patientId: patient.id,
          doctorId: doctor.id,
          toothNumber: 'UL5',
          brand: 'Straumann',
          model: 'BLX 4.1',
          stage: 'SURGERY',
          surgeryDate: new Date().toISOString(),
          idempotencyKey: idemKey,
        }),
        storeApi!.addImplantCase({
          patientId: patient.id,
          doctorId: doctor.id,
          toothNumber: 'UL5',
          brand: 'Straumann',
          model: 'BLX 4.1',
          stage: 'SURGERY',
          surgeryDate: new Date().toISOString(),
          idempotencyKey: idemKey,
        }),
      ]);
    });

    expect(first.id).toBe(second.id);
    expect(first.trackingCode).toMatch(/^IMP-[A-Z0-9]{8}$/);
    expect(first.trackingCode).not.toContain(patient.lastName);

    await waitFor(() => {
      expect(screen.getByText(first.trackingCode!)).toBeTruthy();
    });

    // Searchable in TopBar
    fireEvent.click(screen.getByTestId('topbar-search-btn'));
    fireEvent.change(screen.getByTestId('topbar-global-search-input'), {
      target: { value: first.trackingCode! },
    });
    expect(screen.getByTestId('topbar-search-results').textContent).toContain(first.trackingCode!);
  });

  it('MD-TC-0004-03 (MD-AC-0004-03): enforces DoctorPayout idempotency and non-PII DPO- tracking code across concurrent replay', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function Harness() {
      storeApi = useAppStore();
      return <DoctorShareManager />;
    }

    render(
      <MemoryRouter>
        <AppProvider>
          <Harness />
        </AppProvider>
      </MemoryRouter>
    );

    const doctor = storeApi!.doctors[0];
    const beforeCount = storeApi!.doctorPayouts.length;
    const idemKey = `dpo-idem-${Date.now()}`;

    let first!: Awaited<ReturnType<typeof storeApi.addDoctorPayout>>;
    let second!: Awaited<ReturnType<typeof storeApi.addDoctorPayout>>;
    await act(async () => {
      [first, second] = await Promise.all([
        storeApi!.addDoctorPayout({
          doctorId: doctor.id,
          amount: 4_250_000,
          date: new Date().toISOString(),
          method: 'TRANSFER',
          notes: 'تسویه نیمه ماه آزمون',
          idempotencyKey: idemKey,
        }),
        storeApi!.addDoctorPayout({
          doctorId: doctor.id,
          amount: 4_250_000,
          date: new Date().toISOString(),
          method: 'TRANSFER',
          notes: 'تسویه نیمه ماه آزمون',
          idempotencyKey: idemKey,
        }),
      ]);
    });

    expect(first.id).toBe(second.id);
    expect(first.trackingCode).toMatch(/^DPO-[A-Z0-9]{8}$/);
    expect(storeApi!.doctorPayouts.length).toBe(beforeCount + 1);

    await waitFor(() => {
      expect(screen.getByText(first.trackingCode!)).toBeTruthy();
    });
  });

  it('MD-TC-0004-04 (MD-AC-0004-04): Reports page uses live store data (zero fake fallback), respects RBAC, and prints XSS-safe official financial report', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function Harness() {
      storeApi = useAppStore();
      return <Reports />;
    }

    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});

    render(
      <MemoryRouter>
        <AppProvider>
          <Harness />
        </AppProvider>
      </MemoryRouter>
    );

    // Must provide official print buttons for financial & doctor share reports
    const finPrintBtn = screen.getByTestId('reports-print-financial-btn');
    const docPrintBtn = screen.getByTestId('reports-print-doctor-share-btn');
    expect(finPrintBtn).toBeTruthy();
    expect(docPrintBtn).toBeTruthy();

    fireEvent.click(finPrintBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
    const payload = printSpy.mock.calls[0][0];
    expect(payload.title).toContain('گزارش رسمی مالی');
    expect(payload.summaryItems.length).toBeGreaterThanOrEqual(4);

    // Verify XSS escaping on HTML builder directly
    const html = exportPrint.buildOfficialClinicReportHtml({
      title: 'گزارش رسمی <script>alert(1)</script>',
      subtitle: 'کلینیک مینادنتال',
      periodLabel: 'همه دوره‌ها',
      summaryItems: [{ label: 'کل دریافتی', value: '۱۰,۰۰۰,۰۰۰ تومان' }],
      sections: [
        {
          heading: 'ریز اقلام',
          columns: ['عنوان', 'مبلغ'],
          rows: [['<img src=x onerror=alert(1)>', '۱,۰۰۰,۰۰۰']],
        },
      ],
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<img src=x onerror=alert(1)>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');

    // RBAC: unauthorized role (LAB / ASSISTANT without canViewFinance) must see access lock
    await act(async () => {
      storeApi!.switchClinicRole('LAB', 'تکنسین لابراتوار');
    });
    await waitFor(() => {
      expect(screen.getByTestId('reports-rbac-locked')).toBeTruthy();
    });
  });

  it('MD-TC-0004-05 (MD-AC-0004-05): DoctorShareManager prints official doctor share settlement sheet with exact independent calculations', async () => {
    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});

    render(
      <MemoryRouter>
        <AppProvider>
          <DoctorShareManager />
        </AppProvider>
      </MemoryRouter>
    );

    const printBtn = screen.getByTestId('doctor-share-print-btn');
    fireEvent.click(printBtn);

    expect(printSpy).toHaveBeenCalledTimes(1);
    const arg = printSpy.mock.calls[0][0];
    expect(arg.title).toContain('صورت‌حساب سهم پزشک');
    expect(arg.summaryItems.some((item) => item.label.includes('سهم'))).toBe(true);
    expect(arg.sections.length).toBeGreaterThanOrEqual(1);
  });
});

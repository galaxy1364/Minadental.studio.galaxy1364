import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Finance from '../pages/Finance';
import Patients from '../pages/Patients';
import Appointments from '../pages/Appointments';
import { PaymentModal } from '../components/PaymentModal';
import { PatientProfile } from '../components/PatientProfile';
import { buildLiveReminders } from '../utils/financeEngine';

function FinanceInspector() {
  const store = useAppStore();
  return (
    <div data-testid="finance-inspector" style={{ display: 'none' }}>
      <span data-testid="chq-count">{store.cheques.length}</span>
      <span data-testid="ins-count">{store.installmentPlans.length}</span>
      <span data-testid="tx-count">{store.financeTransactions.length}</span>
      <span data-testid="latest-chq-json">{JSON.stringify(store.cheques[0] || null)}</span>
      <span data-testid="latest-ins-json">{JSON.stringify(store.installmentPlans[0] || null)}</span>
      <span data-testid="total-doctor-share">
        {store.treatmentRecords.reduce((s, r) => s + r.calculatedDoctorShare, 0)}
      </span>
      <span data-testid="total-collected">
        {store.financeTransactions
          .filter((t) => t.type === 'PAYMENT' && t.status === 'COMPLETED')
          .reduce((s, t) => s + t.amount, 0)}
      </span>
    </div>
  );
}

describe('MD-WP-0002 — Cheques & Installments Idempotency, Tracking Codes & Production-Scale Volume', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('MD-TC-0002-01: prevents duplicate cheques and installment plans (plus guarantee cheque & down payment) on concurrent replay and rapid double-click', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function CaptureStore() {
      storeApi = useAppStore();
      return null;
    }

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/finance?tab=CHEQUES']}>
          <CaptureStore />
          <FinanceInspector />
          <Finance />
        </MemoryRouter>
      </AppProvider>
    );

    const initialChqCount = Number(screen.getByTestId('chq-count').textContent);
    const initialInsCount = Number(screen.getByTestId('ins-count').textContent);
    const initialTxCount = Number(screen.getByTestId('tx-count').textContent);

    // 1. Concurrent store replay for addCheque with identical idempotencyKey
    const chqKey = `idem-chq-${Date.now()}`;
    let c1: any;
    let c2: any;
    await act(async () => {
      [c1, c2] = await Promise.all([
        storeApi!.addCheque({
          patientId: '1',
          chequeKind: 'CLEARING',
          sayadiNumber: '1405111122223333',
          bankName: 'بانک ملت',
          issuerName: 'علی رضایی',
          amount: 4500000,
          issueDate: new Date().toISOString(),
          dueDate: new Date(Date.now() + 10 * 86400000).toISOString(),
          status: 'PENDING',
          reminderDaysBefore: 3,
          reminderEnabled: true,
          idempotencyKey: chqKey,
        } as any),
        storeApi!.addCheque({
          patientId: '1',
          chequeKind: 'CLEARING',
          sayadiNumber: '1405111122223333',
          bankName: 'بانک ملت',
          issuerName: 'علی رضایی',
          amount: 4500000,
          issueDate: new Date().toISOString(),
          dueDate: new Date(Date.now() + 10 * 86400000).toISOString(),
          status: 'PENDING',
          reminderDaysBefore: 3,
          reminderEnabled: true,
          idempotencyKey: chqKey,
        } as any),
      ]);
    });

    expect(c1.id).toBe(c2.id);
    expect(c1.trackingCode).toMatch(/^CHQ-[A-Z0-9]{6,10}$/);
    expect(c1.trackingCode).toBe(c2.trackingCode);
    expect(Number(screen.getByTestId('chq-count').textContent)).toBe(initialChqCount + 1);

    // 2. Concurrent store replay for addInstallmentPlan with down payment + guarantee cheque
    const insKey = `idem-ins-${Date.now()}`;
    let p1: any;
    let p2: any;
    await act(async () => {
      [p1, p2] = await Promise.all([
        storeApi!.addInstallmentPlan({
          patientId: '1',
          title: 'طرح اقساط ایمپلنت تست',
          totalAmount: 12000000,
          downPayment: 4000000,
          downPaymentMethod: 'CARD',
          installmentCount: 2,
          intervalDays: 30,
          startDate: new Date(Date.now() + 30 * 86400000).toISOString(),
          reminderDaysBefore: 3,
          idempotencyKey: insKey,
          guaranteeCheque: {
            sayadiNumber: '1405999988887777',
            bankName: 'بانک سامان',
            issuerName: 'علی رضایی',
            amount: 8000000,
            dueDate: new Date(Date.now() + 60 * 86400000).toISOString(),
          },
        } as any),
        storeApi!.addInstallmentPlan({
          patientId: '1',
          title: 'طرح اقساط ایمپلنت تست',
          totalAmount: 12000000,
          downPayment: 4000000,
          downPaymentMethod: 'CARD',
          installmentCount: 2,
          intervalDays: 30,
          startDate: new Date(Date.now() + 30 * 86400000).toISOString(),
          reminderDaysBefore: 3,
          idempotencyKey: insKey,
          guaranteeCheque: {
            sayadiNumber: '1405999988887777',
            bankName: 'بانک سامان',
            issuerName: 'علی رضایی',
            amount: 8000000,
            dueDate: new Date(Date.now() + 60 * 86400000).toISOString(),
          },
        } as any),
      ]);
    });

    expect(p1.id).toBe(p2.id);
    expect(p1.trackingCode).toMatch(/^INS-[A-Z0-9]{6,10}$/);
    expect(p1.trackingCode).toBe(p2.trackingCode);
    // Strictly +1 installment plan, +1 guarantee cheque (total +2 cheques), +1 downpayment transaction
    expect(Number(screen.getByTestId('ins-count').textContent)).toBe(initialInsCount + 1);
    expect(Number(screen.getByTestId('chq-count').textContent)).toBe(initialChqCount + 2);
    expect(Number(screen.getByTestId('tx-count').textContent)).toBe(initialTxCount + 1);
  });

  it('MD-TC-0002-02: generates non-PII CHQ-/INS- tracking codes, shows them in PaymentModal/Cheques/Installments/PatientProfile, persists across reload, and is searchable', async () => {
    // 1. Register a cheque via PaymentModal -> receipt MUST display non-PII CHQ- code
    const payModal = render(
      <AppProvider>
        <MemoryRouter>
          <PaymentModal patientId="1" defaultAmount={3500000} onClose={() => {}} />
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByText('چک (پاس‌شونده / ضمانت)'));
    fireEvent.change(screen.getByPlaceholderText('1403123456789012'), {
      target: { value: '1405777766665555' },
    });
    fireEvent.click(screen.getByText('ثبت چک پاس‌شونده و اتصال به یادآوری'));

    await waitFor(() => {
      expect(screen.getByTestId('payment-tracking-code')).toBeTruthy();
    });

    const chqCode = (screen.getByTestId('payment-tracking-code').textContent || '').trim();
    expect(chqCode).toMatch(/^CHQ-[A-Z0-9]{6,10}$/);
    expect(chqCode).not.toContain('علی');
    expect(chqCode).not.toContain('رضایی');
    expect(chqCode).not.toContain('09121111111');
    expect(chqCode).not.toContain('MD-1000');
    payModal.unmount();

    // 2. Create an installment plan via InstallmentsManager UI
    const instView = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/finance?tab=INSTALLMENTS']}>
          <FinanceInspector />
          <Finance />
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByText('تعریف طرح اقساط جدید'));
    fireEvent.change(screen.getByPlaceholderText('مثلاً اقساط ایمپلنت فک بالا'), {
      target: { value: 'طرح اقساط روکش ایمپلنت' },
    });
    fireEvent.change(screen.getByPlaceholderText('20,000,000'), {
      target: { value: '9000000' },
    });
    fireEvent.change(screen.getByPlaceholderText('5,000,000'), {
      target: { value: '3000000' },
    });
    fireEvent.click(screen.getByText('ثبت نهایی طرح اقساط و فعال‌سازی یادآورها'));

    await waitFor(() => {
      const latestIns = JSON.parse(screen.getByTestId('latest-ins-json').textContent || '{}');
      expect(latestIns.trackingCode).toMatch(/^INS-[A-Z0-9]{6,10}$/);
    });

    const latestIns = JSON.parse(screen.getByTestId('latest-ins-json').textContent || '{}');
    const insCode: string = latestIns.trackingCode;
    expect(insCode).not.toContain('علی');
    expect(insCode).not.toContain('09121111111');
    instView.unmount();

    // 3. Simulate full reload (fresh AppProvider mount) -> verify search in ChequesManager & InstallmentsManager
    const reloadedFinance = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/finance?tab=CHEQUES']}>
          <Finance />
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByTitle('جستجو'));
    const searchInput = screen.getByPlaceholderText(/جستجوی بیمار/i);
    fireEvent.change(searchInput, { target: { value: chqCode } });
    expect(screen.getByText(chqCode)).toBeTruthy();

    // Switch to INSTALLMENTS tab & search insCode
    fireEvent.click(screen.getByText('اقساط'));
    fireEvent.change(searchInput, { target: { value: insCode } });
    expect(screen.getByText(insCode)).toBeTruthy();
    reloadedFinance.unmount();

    // 4. Verify PatientProfile FINANCE tab displays both CHQ- and INS- codes
    function ProfileHarness() {
      const { patients, appointments } = useAppStore();
      return <PatientProfile patient={patients[0]} appointments={appointments} onClose={() => {}} />;
    }

    render(
      <AppProvider>
        <MemoryRouter>
          <ProfileHarness />
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByText(/مالی، چک و اقساط/));
    expect(screen.getByText(chqCode)).toBeTruthy();
    expect(screen.getByText(insCode)).toBeTruthy();
  });

  it('MD-TC-0002-03: prevents duplicate cash postings on double-click/concurrent cheque clearing and installment payment, keeps guarantee cheques out of revenue, and keeps doctor share independent', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function CaptureStore() {
      storeApi = useAppStore();
      return null;
    }

    render(
      <AppProvider>
        <MemoryRouter>
          <CaptureStore />
          <FinanceInspector />
        </MemoryRouter>
      </AppProvider>
    );

    const initialCollected = Number(screen.getByTestId('total-collected').textContent);
    const initialDoctorShare = Number(screen.getByTestId('total-doctor-share').textContent);
    const initialTxCount = Number(screen.getByTestId('tx-count').textContent);

    // 1. Concurrent double-clearing of CHQ-1 (8,000,000 clearing cheque)
    await act(async () => {
      await Promise.all([
        storeApi!.updateChequeStatus('CHQ-1', 'CLEARED'),
        storeApi!.updateChequeStatus('CHQ-1', 'CLEARED'),
      ]);
    });

    // Strictly ONE payment of 8,000,000 posted
    expect(Number(screen.getByTestId('tx-count').textContent)).toBe(initialTxCount + 1);
    expect(Number(screen.getByTestId('total-collected').textContent)).toBe(initialCollected + 8000000);

    // 2. Concurrent double-payment of INST-1-1 (3,000,000 installment)
    await act(async () => {
      await Promise.all([
        storeApi!.payInstallmentItem('INST-PLAN-1', 'INST-1-1', 'CARD'),
        storeApi!.payInstallmentItem('INST-PLAN-1', 'INST-1-1', 'CARD'),
      ]);
    });

    // Strictly ONE payment of 3,000,000 posted
    expect(Number(screen.getByTestId('tx-count').textContent)).toBe(initialTxCount + 2);
    expect(Number(screen.getByTestId('total-collected').textContent)).toBe(
      initialCollected + 8000000 + 3000000
    );

    // 3. Guarantee cheque status transitions (RETURNED / EXECUTED) NEVER create cash revenue
    await act(async () => {
      await storeApi!.updateChequeStatus('CHQ-GUAR-1', 'RETURNED');
    });
    expect(Number(screen.getByTestId('tx-count').textContent)).toBe(initialTxCount + 2);
    expect(Number(screen.getByTestId('total-collected').textContent)).toBe(
      initialCollected + 8000000 + 3000000
    );

    // 4. Doctor share MUST remain completely independent of patient payments/cheques/installments
    expect(Number(screen.getByTestId('total-doctor-share').textContent)).toBe(initialDoctorShare);
  });

  it('MD-TC-0002-04: handles representative production-scale dataset (500 patients, 600 appointments, 400 treatments, 300 tx, 120 cheques, 80 plans) with bounded pagination, genuine recent filter, and exact search', async () => {
    const now = Date.now();
    const DAY = 86400000;

    // Build 500 patients: 1..100 recent (last 10 days), 101..500 old (120 days ago)
    const bigPatients = Array.from({ length: 500 }).map((_, idx) => {
      const n = idx + 1;
      return {
        id: `p-${n}`,
        fileNumber: `MD-${2000 + n}`,
        firstName: `بیمار${n}`,
        lastName: `آزمایشی`,
        mobile: `0912${String(1000000 + n)}`,
        createdAt: new Date(now - (n <= 100 ? 5 : 120) * DAY).toISOString(),
      };
    });

    const bigAppointments = Array.from({ length: 600 }).map((_, idx) => ({
      id: `apt-${idx + 1}`,
      patientId: `p-${(idx % 500) + 1}`,
      doctorId: idx % 2 === 0 ? 'doc-mehdi' : 'doc-mina',
      unitId: idx % 3 === 0 ? 'BLUE' : idx % 3 === 1 ? 'YELLOW' : 'PURPLE',
      date: new Date(now + (idx < 12 ? 0 : (idx % 30) + 1) * DAY).toISOString(),
      durationMinutes: 30,
      status: 'BOOKED',
      type: 'معاینه و درمان',
      createdAt: new Date(now - 2 * DAY).toISOString(),
    }));

    const bigTreatments = Array.from({ length: 400 }).map((_, idx) => ({
      id: `trt-${idx + 1}`,
      patientId: `p-${(idx % 500) + 1}`,
      doctorId: 'doc-mina',
      toothNumber: 'UR6',
      title: 'ترمیم کامپوزیت',
      category: 'RESTORATION',
      date: new Date(now - (idx % 60) * DAY).toISOString(),
      fee: 2000000,
      labCost: 0,
      calculatedDoctorShare: 1000000,
      trackingCode: `TRT-VOL${String(idx + 1).padStart(5, '0')}`,
      createdAt: new Date(now - (idx % 60) * DAY).toISOString(),
    }));

    const bigTransactions = Array.from({ length: 300 }).map((_, idx) => ({
      id: `tx-${idx + 1}`,
      patientId: `p-${(idx % 500) + 1}`,
      amount: 1000000,
      type: 'PAYMENT',
      method: 'CARD',
      description: `دریافتی شماره ${idx + 1}`,
      date: new Date(now - (idx % 45) * DAY).toISOString(),
      status: 'COMPLETED',
      trackingCode: `PAY-VOL${String(idx + 1).padStart(5, '0')}`,
    }));

    const bigCheques = Array.from({ length: 120 }).map((_, idx) => ({
      id: `chq-${idx + 1}`,
      patientId: `p-${(idx % 500) + 1}`,
      chequeKind: idx % 3 === 0 ? 'GUARANTEE' : 'CLEARING',
      sayadiNumber: `1405${String(100000000000 + idx)}`,
      bankName: 'بانک ملت',
      issuerName: `بیمار${(idx % 500) + 1} آزمایشی`,
      amount: 5000000,
      issueDate: new Date(now - 10 * DAY).toISOString(),
      dueDate: new Date(now + ((idx % 20) + 1) * DAY).toISOString(),
      status: idx % 3 === 0 ? 'HELD' : 'PENDING',
      reminderDaysBefore: 3,
      reminderEnabled: true,
      trackingCode: idx === 115 ? 'CHQ-VOL99999' : `CHQ-V${String(idx + 1).padStart(7, '0')}`,
      createdAt: new Date(now - 10 * DAY).toISOString(),
    }));

    const bigPlans = Array.from({ length: 80 }).map((_, idx) => ({
      id: `ins-${idx + 1}`,
      patientId: `p-${(idx % 500) + 1}`,
      title: `طرح اقساط ${idx + 1}`,
      totalAmount: 10000000,
      downPayment: 2000000,
      remainingPrincipal: 8000000,
      installmentCount: 2,
      intervalDays: 30,
      startDate: new Date(now + 5 * DAY).toISOString(),
      reminderDaysBefore: 3,
      status: 'ACTIVE',
      trackingCode: idx === 77 ? 'INS-VOL88888' : `INS-V${String(idx + 1).padStart(7, '0')}`,
      createdAt: new Date(now - 5 * DAY).toISOString(),
      items: [
        {
          id: `ins-${idx + 1}-1`,
          index: 1,
          amount: 4000000,
          dueDate: new Date(now + 2 * DAY).toISOString(),
          status: 'PENDING',
          reminderDaysBefore: 3,
        },
        {
          id: `ins-${idx + 1}-2`,
          index: 2,
          amount: 4000000,
          dueDate: new Date(now + 32 * DAY).toISOString(),
          status: 'PENDING',
          reminderDaysBefore: 3,
        },
      ],
    }));

    localStorage.setItem(
      'minadent_state',
      JSON.stringify({
        isAuthenticated: true,
        patients: bigPatients,
        appointments: bigAppointments,
        treatmentRecords: bigTreatments,
        financeTransactions: bigTransactions,
        cheques: bigCheques,
        installmentPlans: bigPlans,
      })
    );

    // 1. Patients page: bounded DOM rendering + load-more pagination + genuine recent filter + instant search
    const patientsRender = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients']}>
          <Patients />
        </MemoryRouter>
      </AppProvider>
    );

    const initialCards = screen.getAllByTestId('patient-card');
    expect(initialCards.length).toBeLessThanOrEqual(60);
    expect(initialCards.length).toBeGreaterThan(0);
    expect(screen.getByText(/نمایش بیماران بیشتر/)).toBeTruthy();

    // Recent filter MUST filter out patients older than 30 days (leaving 100 recent patients, NOT 500)
    fireEvent.click(screen.getByText('اخیراً افزوده شده'));
    const loadMoreBtnRecent = screen.getByText(/نمایش بیماران بیشتر/);
    // Out of 100 recent patients, if page size is 48, remaining is 52 (۵۲)
    expect(loadMoreBtnRecent.textContent).toContain('۵۲');

    // Switch back to all and search patient #487 (which is beyond first page!)
    fireEvent.click(screen.getByText('همه بیماران'));
    fireEvent.click(screen.getByTitle('جستجوی بیمار'));
    fireEvent.change(screen.getByPlaceholderText(/جستجوی نام، موبایل/i), {
      target: { value: 'بیمار487' },
    });
    expect(screen.getByText('بیمار487 آزمایشی')).toBeTruthy();
    patientsRender.unmount();

    // 2. Appointments page mounts cleanly with 600 appointments
    const apptRender = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <Appointments />
        </MemoryRouter>
      </AppProvider>
    );
    expect(screen.getByText('نوبت‌دهی')).toBeTruthy();
    apptRender.unmount();

    // 3. Finance page computes exact KPIs & finds specific CHQ-VOL99999 / INS-VOL88888 among 120 cheques & 80 plans
    const finRender = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/finance?tab=CHEQUES']}>
          <FinanceInspector />
          <Finance />
        </MemoryRouter>
      </AppProvider>
    );

    // 300 transactions * 1,000,000 = 300,000,000 collected
    expect(Number(screen.getByTestId('total-collected').textContent)).toBe(300000000);
    // 400 treatments * 1,000,000 = 400,000,000 doctor share
    expect(Number(screen.getByTestId('total-doctor-share').textContent)).toBe(400000000);

    fireEvent.click(screen.getByTitle('جستجو'));
    const finSearch = screen.getByPlaceholderText(/جستجوی بیمار/i);
    fireEvent.change(finSearch, { target: { value: 'CHQ-VOL99999' } });
    expect(screen.getByText('CHQ-VOL99999')).toBeTruthy();

    fireEvent.click(screen.getByText('اقساط'));
    fireEvent.change(finSearch, { target: { value: 'INS-VOL88888' } });
    expect(screen.getByText('INS-VOL88888')).toBeTruthy();
    finRender.unmount();

    // 4. buildLiveReminders runs cleanly on full production-scale volume
    const reminders = buildLiveReminders({
      cheques: bigCheques as any,
      installmentPlans: bigPlans as any,
      appointments: bigAppointments as any,
      customReminders: [],
      patients: bigPatients as any,
      settings: {
        chequeDaysBefore: 3,
        installmentDaysBefore: 3,
        guaranteeReviewDaysBefore: 5,
        appointmentHoursBefore: 2,
        browserNotificationsEnabled: false,
      },
    });
    expect(reminders.length).toBeGreaterThan(80);
  });

  it('MD-TC-0002-05: full E2E installment + guarantee cheque lifecycle (create -> pay all -> auto-complete -> return guarantee -> reload) preserves exact cash and zero duplicates', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function CaptureStore() {
      storeApi = useAppStore();
      return null;
    }

    const firstMount = render(
      <AppProvider>
        <MemoryRouter>
          <CaptureStore />
          <FinanceInspector />
        </MemoryRouter>
      </AppProvider>
    );

    const baseCollected = Number(screen.getByTestId('total-collected').textContent);

    let createdPlan: any;
    await act(async () => {
      createdPlan = await storeApi!.addInstallmentPlan({
        patientId: '3',
        title: 'طرح کامل ارتودنسی',
        totalAmount: 11000000,
        downPayment: 3000000,
        downPaymentMethod: 'CARD',
        installmentCount: 2,
        intervalDays: 30,
        startDate: new Date(Date.now() + 15 * 86400000).toISOString(),
        reminderDaysBefore: 3,
        idempotencyKey: 'e2e-ortho-plan-1',
        guaranteeCheque: {
          sayadiNumber: '1405444433332222',
          bankName: 'بانک پاسارگاد',
          issuerName: 'سارا کاظمی',
          amount: 8000000,
          dueDate: new Date(Date.now() + 70 * 86400000).toISOString(),
        },
      } as any);
    });

    expect(createdPlan.trackingCode).toMatch(/^INS-[A-Z0-9]{6,10}$/);
    expect(createdPlan.guaranteeChequeId).toBeTruthy();

    // Pay both installments
    await act(async () => {
      await storeApi!.payInstallmentItem(createdPlan.id, createdPlan.items[0].id, 'CARD');
      await storeApi!.payInstallmentItem(createdPlan.id, createdPlan.items[1].id, 'TRANSFER');
    });

    // Return guarantee cheque after plan completion
    await act(async () => {
      await storeApi!.updateChequeStatus(createdPlan.guaranteeChequeId, 'RETURNED');
    });

    const planCode = createdPlan.trackingCode;
    const planId = createdPlan.id;
    const guarId = createdPlan.guaranteeChequeId;
    firstMount.unmount();

    // Reload from localStorage in fresh AppProvider
    function ReloadVerify() {
      const store = useAppStore();
      const plan = store.installmentPlans.find((p) => p.id === planId);
      const guar = store.cheques.find((c) => c.id === guarId);
      const collected = store.financeTransactions
        .filter((t) => t.type === 'PAYMENT' && t.status === 'COMPLETED')
        .reduce((s, t) => s + t.amount, 0);
      return (
        <div>
          <span data-testid="reloaded-plan-status">{plan?.status}</span>
          <span data-testid="reloaded-plan-code">{plan?.trackingCode}</span>
          <span data-testid="reloaded-guar-status">{guar?.status}</span>
          <span data-testid="reloaded-guar-code">{guar?.trackingCode}</span>
          <span data-testid="reloaded-collected">{collected}</span>
        </div>
      );
    }

    render(
      <AppProvider>
        <ReloadVerify />
      </AppProvider>
    );

    expect(screen.getByTestId('reloaded-plan-status').textContent).toBe('COMPLETED');
    expect(screen.getByTestId('reloaded-plan-code').textContent).toBe(planCode);
    expect(screen.getByTestId('reloaded-guar-status').textContent).toBe('RETURNED');
    expect(screen.getByTestId('reloaded-guar-code').textContent).toMatch(/^CHQ-[A-Z0-9]{6,10}$/);
    // Exact cash collected = base + 3,000,000 down payment + 4,000,000 + 4,000,000 = +11,000,000 (guarantee 8M excluded!)
    expect(Number(screen.getByTestId('reloaded-collected').textContent)).toBe(baseCollected + 11000000);
  });
});

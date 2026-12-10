import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Treatments from '../pages/Treatments';
import Finance from '../pages/Finance';
import { PaymentModal } from '../components/PaymentModal';
import { PatientProfile } from '../components/PatientProfile';

function StateInspector() {
  const store = useAppStore();
  return (
    <div data-testid="inspector" style={{ display: 'none' }}>
      <span data-testid="trt-count">{store.treatmentRecords.length}</span>
      <span data-testid="tx-count">{store.financeTransactions.length}</span>
      <span data-testid="lab-count">{store.labOrders.length}</span>
      <span data-testid="imp-count">{store.implantCases.length}</span>
      <span data-testid="latest-trt-json">{JSON.stringify(store.treatmentRecords[0] || null)}</span>
      <span data-testid="latest-tx-json">{JSON.stringify(store.financeTransactions[0] || null)}</span>
      <span data-testid="can-record-treatments">{String((store as any).canRecordTreatments)}</span>
      <button onClick={() => store.switchClinicRole('SECRETARY')}>switch-secretary</button>
      <button onClick={() => store.switchClinicRole('DOCTOR')}>switch-doctor</button>
      <button onClick={() => store.switchClinicRole('MANAGER')}>switch-manager</button>
    </div>
  );
}

describe('MD-WP-0001 — Clinical Treatment Registration & Linked Financial Hardening', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('MD-TC-0001-01: blocks submit with Persian error when doctor is unselected, and blocks unauthorized SECRETARY role', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments']}>
          <StateInspector />
          <Treatments />
        </MemoryRouter>
      </AppProvider>
    );

    const initialTrtCount = Number(screen.getByTestId('trt-count').textContent);
    const initialTxCount = Number(screen.getByTestId('tx-count').textContent);

    // Step 1: search & pick patient "علی رضایی"
    fireEvent.change(screen.getByPlaceholderText('جستجو و انتخاب بیمار...'), {
      target: { value: 'علی' },
    });
    fireEvent.click(screen.getByText('علی رضایی'));

    // Step 2: click tooth UR6
    const toothBtn = screen.getAllByRole('button').find((b) => b.textContent?.trim() === '۶');
    expect(toothBtn).toBeTruthy();
    fireEvent.click(toothBtn!);

    // Step 3: pick a general service
    fireEvent.click(screen.getByText('جرم‌گیری و بروساژ دو فک'));

    // Step 4: PREVIEW — doctor dropdown MUST NOT silently pre-select doctors[0]
    const doctorSelect = screen.getByLabelText(/پزشک معالج/i) as HTMLSelectElement;
    expect(doctorSelect.value).toBe('');

    // Try confirming without choosing a doctor
    fireEvent.click(screen.getByText('تأیید نهایی و ثبت درمان'));

    // Expect inline Persian validation error next to field and NO confirmation modal opened
    expect(screen.getByText(/لطفاً پزشک معالج را انتخاب کنید/)).toBeTruthy();
    expect(screen.queryByText('تاییدیه نهایی هوشمند')).toBeNull();
    expect(Number(screen.getByTestId('trt-count').textContent)).toBe(initialTrtCount);
    expect(Number(screen.getByTestId('tx-count').textContent)).toBe(initialTxCount);

    // Now switch role to SECRETARY (unauthorized for clinical treatment recording)
    fireEvent.click(screen.getByText('switch-secretary'));
    expect(screen.getByTestId('can-record-treatments').textContent).toBe('false');

    // Select a valid doctor and attempt to submit as SECRETARY
    fireEvent.change(doctorSelect, { target: { value: 'doc-mehdi' } });
    fireEvent.click(screen.getByText('تأیید نهایی و ثبت درمان'));

    expect(screen.queryByText('تاییدیه نهایی هوشمند')).toBeNull();
    expect(screen.getByText(/ثبت درمان بالینی فقط برای پزشک یا مدیر مجاز است/)).toBeTruthy();
    expect(Number(screen.getByTestId('trt-count').textContent)).toBe(initialTrtCount);
  });

  it('MD-TC-0001-02: prevents duplicate records on rapid double-click and idempotencyKey replay', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function CaptureStore() {
      storeApi = useAppStore();
      return null;
    }

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments']}>
          <CaptureStore />
          <StateInspector />
          <Treatments />
        </MemoryRouter>
      </AppProvider>
    );

    const initialTrtCount = Number(screen.getByTestId('trt-count').textContent);
    const initialTxCount = Number(screen.getByTestId('tx-count').textContent);
    const initialLabCount = Number(screen.getByTestId('lab-count').textContent);

    // Navigate to PREVIEW
    fireEvent.change(screen.getByPlaceholderText('جستجو و انتخاب بیمار...'), {
      target: { value: 'علی' },
    });
    fireEvent.click(screen.getByText('علی رضایی'));
    const toothBtn = screen.getAllByRole('button').find((b) => b.textContent?.trim() === '۶');
    fireEvent.click(toothBtn!);
    fireEvent.click(screen.getByText('جرم‌گیری و بروساژ دو فک'));

    // Choose valid doctor & enable Lab
    const doctorSelect = screen.getByLabelText(/پزشک معالج/i) as HTMLSelectElement;
    fireEvent.change(doctorSelect, { target: { value: 'doc-mehdi' } });
    fireEvent.click(screen.getByText('ارجاع به لابراتوار'));

    // Open confirm modal
    fireEvent.click(screen.getByText('تأیید نهایی و ثبت درمان'));
    const confirmBtn = screen.getByText('تایید قطعی');

    // Rapid double-click
    fireEvent.click(confirmBtn);
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.getByText('درمان با موفقیت ثبت شد')).toBeTruthy();
    });

    expect(Number(screen.getByTestId('trt-count').textContent)).toBe(initialTrtCount + 1);
    expect(Number(screen.getByTestId('tx-count').textContent)).toBe(initialTxCount + 1);
    expect(Number(screen.getByTestId('lab-count').textContent)).toBe(initialLabCount + 1);

    // Store-level idempotencyKey replay test for treatment & finance payment
    expect(storeApi).toBeTruthy();
    const idemKeyTrt = `idem-trt-${Date.now()}`;
    let r1: any;
    let r2: any;
    await act(async () => {
      [r1, r2] = await Promise.all([
        storeApi!.addTreatmentRecord(
          {
            patientId: '1',
            doctorId: 'doc-mina',
            toothNumber: 'UL5',
            title: 'تست هم‌توانی درمان',
            category: 'GENERAL',
            date: new Date().toISOString(),
            fee: 2000000,
            labCost: 0,
            idempotencyKey: idemKeyTrt,
          } as any,
          true
        ),
        storeApi!.addTreatmentRecord(
          {
            patientId: '1',
            doctorId: 'doc-mina',
            toothNumber: 'UL5',
            title: 'تست هم‌توانی درمان',
            category: 'GENERAL',
            date: new Date().toISOString(),
            fee: 2000000,
            labCost: 0,
            idempotencyKey: idemKeyTrt,
          } as any,
          true
        ),
      ]);
    });

    expect(r1.id).toBe(r2.id);
    expect(r1.trackingCode).toBe(r2.trackingCode);
    await waitFor(() => {
      expect(Number(screen.getByTestId('trt-count').textContent)).toBe(initialTrtCount + 2);
      expect(Number(screen.getByTestId('tx-count').textContent)).toBe(initialTxCount + 2);
    });

    const idemKeyPay = `idem-pay-${Date.now()}`;
    let p1: any;
    let p2: any;
    await act(async () => {
      [p1, p2] = await Promise.all([
        storeApi!.addFinanceTransaction({
          patientId: '1',
          amount: 1500000,
          type: 'PAYMENT',
          method: 'CARD',
          description: 'تست هم‌توانی پرداخت',
          date: new Date().toISOString(),
          status: 'COMPLETED',
          idempotencyKey: idemKeyPay,
        } as any),
        storeApi!.addFinanceTransaction({
          patientId: '1',
          amount: 1500000,
          type: 'PAYMENT',
          method: 'CARD',
          description: 'تست هم‌توانی پرداخت',
          date: new Date().toISOString(),
          status: 'COMPLETED',
          idempotencyKey: idemKeyPay,
        } as any),
      ]);
    });
    expect(p1.id).toBe(p2.id);
    expect(p1.trackingCode).toBe(p2.trackingCode);
  });

  it('MD-TC-0001-03: displays net post-discount charge in confirmation modal, posts exact net debt, and preserves independent doctor share', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments']}>
          <StateInspector />
          <Treatments />
        </MemoryRouter>
      </AppProvider>
    );

    // Pick patient "مریم احمدی"
    fireEvent.change(screen.getByPlaceholderText('جستجو و انتخاب بیمار...'), {
      target: { value: 'مریم' },
    });
    fireEvent.click(screen.getByText('مریم احمدی'));

    // Pick tooth
    const toothBtn = screen.getAllByRole('button').find((b) => b.textContent?.trim() === '۴');
    fireEvent.click(toothBtn!);

    // Switch to PROSTHESIS tab & pick Zirconia Crown (fee 8,500,000, lab 2,500,000)
    fireEvent.click(screen.getByText('پروتز'));
    fireEvent.click(screen.getByText('روکش زیرکونیا تمام سرامیک'));

    // Choose Dr. Mina (NET_AFTER_LAB_HALF -> (8,500,000 - 2,500,000) / 2 = 3,000,000)
    const doctorSelect = screen.getByLabelText(/پزشک معالج/i) as HTMLSelectElement;
    fireEvent.change(doctorSelect, { target: { value: 'doc-mina' } });

    // Apply discount of 1,500,000 -> netPatientCharge MUST be 7,000,000
    const discountInput = screen.getByLabelText(/تخفیف/i);
    fireEvent.change(discountInput, { target: { value: '1500000' } });

    // Open confirmation modal
    fireEvent.click(screen.getByText('تأیید نهایی و ثبت درمان'));

    // Modal MUST show 7,000,000 (۷,۰۰۰,۰۰۰ تومان) as بدهی بیمار, NOT 8,500,000
    const modalDebtEl = screen.getByTestId('confirm-modal-patient-debt');
    expect(modalDebtEl.textContent).toContain('۷,۰۰۰,۰۰۰');
    expect(modalDebtEl.textContent).not.toContain('۸,۵۰۰,۰۰۰');

    // Submit and verify persisted records
    fireEvent.click(screen.getByText('تایید قطعی'));
    await waitFor(() => {
      expect(screen.getByText('درمان با موفقیت ثبت شد')).toBeTruthy();
    });

    const savedTrt = JSON.parse(screen.getByTestId('latest-trt-json').textContent || '{}');
    const savedTx = JSON.parse(screen.getByTestId('latest-tx-json').textContent || '{}');

    expect(savedTrt.fee).toBe(8500000);
    expect(savedTrt.labCost).toBe(2500000);
    expect(savedTrt.discount).toBe(1500000);
    expect(savedTrt.calculatedDoctorShare).toBe(3000000);
    expect(savedTx.type).toBe('DEBT');
    expect(savedTx.amount).toBe(7000000);
  });

  it('MD-TC-0001-04: generates non-PII tracking codes (TRT- / PAY-), persists after reload, and is searchable in Finance and PatientProfile', async () => {
    const { unmount } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments']}>
          <StateInspector />
          <Treatments />
        </MemoryRouter>
      </AppProvider>
    );

    // Register a treatment
    fireEvent.change(screen.getByPlaceholderText('جستجو و انتخاب بیمار...'), {
      target: { value: 'علی' },
    });
    fireEvent.click(screen.getByText('علی رضایی'));
    const toothBtn = screen.getAllByRole('button').find((b) => b.textContent?.trim() === '۶');
    fireEvent.click(toothBtn!);
    fireEvent.click(screen.getByText('جرم‌گیری و بروساژ دو فک'));
    fireEvent.change(screen.getByLabelText(/پزشک معالج/i), { target: { value: 'doc-mehdi' } });
    fireEvent.click(screen.getByText('تأیید نهایی و ثبت درمان'));
    fireEvent.click(screen.getByText('تایید قطعی'));

    await waitFor(() => {
      expect(screen.getByTestId('treatment-tracking-code')).toBeTruthy();
    });

    const trtCode = (screen.getByTestId('treatment-tracking-code').textContent || '').trim();
    expect(trtCode).toMatch(/^TRT-[A-Z0-9]{6,10}$/);
    // Zero PII in tracking code
    expect(trtCode).not.toContain('علی');
    expect(trtCode).not.toContain('رضایی');
    expect(trtCode).not.toContain('09121111111');
    expect(trtCode).not.toContain('MD-1000');

    unmount();

    // Now record a payment via PaymentModal
    const paymentRender = render(
      <AppProvider>
        <MemoryRouter>
          <PaymentModal patientId="1" defaultAmount={1200000} onClose={() => {}} />
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByText('ثبت قطعی دریافت وجه'));
    await waitFor(() => {
      expect(screen.getByTestId('payment-tracking-code')).toBeTruthy();
    });

    const payCode = (screen.getByTestId('payment-tracking-code').textContent || '').trim();
    expect(payCode).toMatch(/^PAY-[A-Z0-9]{6,10}$/);
    expect(payCode).not.toContain('09121111111');
    paymentRender.unmount();

    // Simulate reload: fresh AppProvider mount -> verify search in Finance
    const financeRender = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/finance']}>
          <Finance />
        </MemoryRouter>
      </AppProvider>
    );

    // Switch sub-filter to ALL transactions and search by payCode
    fireEvent.click(screen.getByText('همه تراکنش‌ها'));
    fireEvent.click(screen.getByTitle('جستجو'));
    const searchInput = screen.getByPlaceholderText(/جستجوی بیمار/i);
    fireEvent.change(searchInput, { target: { value: payCode } });

    expect(screen.getByText(payCode)).toBeTruthy();
    // Also search by trtCode on linked DEBT transaction
    fireEvent.change(searchInput, { target: { value: trtCode } });
    expect(screen.getByText(trtCode)).toBeTruthy();
    financeRender.unmount();

    // Verify PatientProfile shows and searches tracking code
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

    expect(screen.getAllByText(trtCode).length).toBeGreaterThan(0);
  });

  it('MD-TC-0001-05: full E2E scenario — patient, chart toggle Permanent/Primary, tooth/surfaces, doctor, submit, and reload persistence', async () => {
    const firstMount = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments']}>
          <StateInspector />
          <Treatments />
        </MemoryRouter>
      </AppProvider>
    );

    const initialTrtCount = Number(screen.getByTestId('trt-count').textContent);
    const initialTxCount = Number(screen.getByTestId('tx-count').textContent);
    const initialLabCount = Number(screen.getByTestId('lab-count').textContent);

    // 1. Select patient "سارا کاظمی"
    fireEvent.change(screen.getByPlaceholderText('جستجو و انتخاب بیمار...'), {
      target: { value: 'سارا' },
    });
    fireEvent.click(screen.getByText('سارا کاظمی'));

    // 2. Toggle Permanent -> Primary -> back to Permanent
    fireEvent.click(screen.getByText('شیری (Primary)'));
    expect(screen.getAllByText('E').length).toBeGreaterThan(0);
    fireEvent.click(screen.getByText('دائمی (Permanent)'));

    // 3. Pick tooth UR6
    const toothSix = screen.getAllByRole('button').find((b) => b.textContent?.trim() === '۶');
    expect(toothSix).toBeTruthy();
    fireEvent.click(toothSix!);

    // 4. Switch to RESTORATION tab, toggle surfaces M & O, choose composite restoration
    fireEvent.click(screen.getByText('ترمیم'));
    fireEvent.click(screen.getByText('M'));
    fireEvent.click(screen.getByText('O'));
    fireEvent.click(screen.getByText('ترمیم کامپوزیت زیبایی'));

    // 5. Select active doctor Dr. Sara Karimi & link Lab
    fireEvent.change(screen.getByLabelText(/پزشک معالج/i), { target: { value: 'doc-sara' } });
    fireEvent.click(screen.getByText('ارجاع به لابراتوار'));

    // 6. Submit
    fireEvent.click(screen.getByText('تأیید نهایی و ثبت درمان'));
    fireEvent.click(screen.getByText('تایید قطعی'));

    await waitFor(() => {
      expect(screen.getByText('درمان با موفقیت ثبت شد')).toBeTruthy();
    });
    const codeBeforeReload = (screen.getByTestId('treatment-tracking-code').textContent || '').trim();
    expect(codeBeforeReload).toMatch(/^TRT-[A-Z0-9]{6,10}$/);

    // 7. Full unmount & remount (simulating reload)
    firstMount.unmount();

    function ReloadCheck() {
      const store = useAppStore();
      const sara = store.patients.find((p) => p.id === '3');
      const ur6 = sara?.toothStates?.find((ts) => ts.toothNumber === 'UR6');
      return (
        <div>
          <span data-testid="reloaded-trt-count">{store.treatmentRecords.length}</span>
          <span data-testid="reloaded-tx-count">{store.financeTransactions.length}</span>
          <span data-testid="reloaded-lab-count">{store.labOrders.length}</span>
          <span data-testid="reloaded-code">{(store.treatmentRecords[0] as any)?.trackingCode || ''}</span>
          <span data-testid="reloaded-surfaces">{JSON.stringify(ur6?.surfaces || {})}</span>
        </div>
      );
    }

    render(
      <AppProvider>
        <ReloadCheck />
      </AppProvider>
    );

    expect(Number(screen.getByTestId('reloaded-trt-count').textContent)).toBe(initialTrtCount + 1);
    expect(Number(screen.getByTestId('reloaded-tx-count').textContent)).toBe(initialTxCount + 1);
    expect(Number(screen.getByTestId('reloaded-lab-count').textContent)).toBe(initialLabCount + 1);
    expect(screen.getByTestId('reloaded-code').textContent).toBe(codeBeforeReload);
    const surfaces = JSON.parse(screen.getByTestId('reloaded-surfaces').textContent || '{}');
    expect(surfaces.mesial).toBe(true);
    expect(surfaces.occlusal).toBe(true);
  });
});

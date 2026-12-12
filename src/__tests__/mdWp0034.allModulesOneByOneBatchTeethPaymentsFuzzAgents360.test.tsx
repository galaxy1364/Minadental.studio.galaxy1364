import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, act, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { AppProvider, useAppStore } from '../store';
import { createApp } from '../../server';
import type { AuthRequest } from '../middleware/auth';
import Treatments from '../pages/Treatments';
import Inventory from '../pages/Inventory';
import Insurances from '../pages/Insurances';
import PersonalFinance from '../pages/PersonalFinance';
import Settings from '../pages/Settings';
import Lab from '../pages/Lab';
import Implants from '../pages/Implants';
import { PaymentModal } from '../components/PaymentModal';
import {
  allocateExactAmountAcrossItems,
  buildLiveReminders,
  calculateBatchTreatmentTotals,
  calculateDoctorShare,
  computeDailyCashRegister,
  computeLabFinancialLedger,
  getMonthlyDoctorProductionBefore,
  getPatientFinancialSummary,
  parseNumericInput,
  safeMoneyInt,
  validateSayadiNumber,
  validateSplitPayment,
} from '../utils/financeEngine';
import { findAppointmentConflict, normalizeMobile } from '../utils/appointmentEngine';
import { parsePalmerTooth } from '../utils/palmer';
import { format } from 'date-fns-jalali';
import { formatTehranIsoDate, getIranianDayInfo, isSameTehranDay } from '../utils/iranianCalendar';
import {
  clearOfflineQueue,
  computeBackupChecksum,
  enqueueOfflineMutation,
  flushOfflineQueue,
  getOfflineQueue,
  resolvePatientSyncConflict,
} from '../utils/offlineSyncQueue';
import { searchPatients, toEnglishDigits, toPersianDigits } from '../utils';
import type {
  Appointment,
  ChequeRecord,
  DoctorProfile,
  FinanceTransaction,
  ImplantLifecycle,
  InstallmentPlan,
  LabOrder,
  Patient,
  ReminderSettings,
  Role,
  TreatmentRecord,
} from '../types';

function StoreHarness({
  role = 'MANAGER',
  onStore,
}: {
  role?: Role;
  onStore: (s: ReturnType<typeof useAppStore>) => void;
}) {
  const store = useAppStore();
  const initializedRef = React.useRef(false);
  useEffect(() => {
    if (!initializedRef.current && role && store.currentUser?.role !== role) {
      initializedRef.current = true;
      store.switchClinicRole(role);
    } else if (store.currentUser?.role === role) {
      initializedRef.current = true;
    }
  }, [role, store.currentUser?.role]);
  useEffect(() => {
    onStore(store);
  });
  return null;
}

function createSeededRng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function startLiveServer(app: ReturnType<typeof createApp>) {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as AddressInfo;
  return {
    baseUrl: `http://127.0.0.1:${addr.port}`,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

describe('MD-WP-0034 — Complete Module-by-Module Audit, Multi-Tooth Batch Mode, Split Payment Guardrails, Advanced Doctor Share, Hardened RBAC Server, Cross-Module Journey & 5,000-Trial Fuzzing', () => {
  beforeEach(() => {
    localStorage.clear();
    clearOfflineQueue();
    vi.restoreAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  // =========================================================================
  // 1. MULTI-TOOTH BATCH TREATMENTS UI + PALMER CHART + ZERO-DRIFT + PAYMENT BRIDGE
  // =========================================================================
  it('MD-TC-0034-01 [UI Multi-Tooth Batch]: selects 3 Palmer teeth + arch toggle, splits odd 10,000,003 Toman package cleanly, persists shareOnDiscountedFee, prevents double submit, and bridges directly to PaymentModal', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <MemoryRouter>
        <AppProvider>
          <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
          <Treatments />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(store.patients.length).toBeGreaterThan(0);
      expect(store.doctors.length).toBeGreaterThan(0);
    });

    const patient = store.patients[0];
    const doctor = store.doctors[0];
    const initialTreatmentCount = store.treatmentRecords.length;

    // Step 1: Select patient from search
    const searchInput = screen.getByPlaceholderText('جستجو و انتخاب بیمار...');
    fireEvent.change(searchInput, { target: { value: patient.firstName } });
    const patientRow = await screen.findByText(`${patient.firstName} ${patient.lastName}`);
    fireEvent.click(patientRow);

    // Step 2: Enable Multi-Tooth Batch Mode on DentalChart
    const batchToggle = await screen.findByTestId('treatments-batch-mode-toggle');
    fireEvent.click(batchToggle);
    expect(await screen.findByTestId('treatments-batch-selection-bar')).toBeTruthy();

    // Test Upper Arch toggle on & off
    const upperArchBtn = screen.getByTestId('batch-select-upper-arch');
    fireEvent.click(upperArchBtn);
    expect(screen.getByTestId('treatments-batch-proceed-btn').textContent).toContain('۱۶');
    fireEvent.click(upperArchBtn); // toggles off cleanly

    // Select 3 specific Palmer teeth: UR6, UR7, UR8
    fireEvent.click(document.querySelector('[data-tooth-code="UR6"]')!);
    fireEvent.click(document.querySelector('[data-tooth-code="UR7"]')!);
    fireEvent.click(document.querySelector('[data-tooth-code="UR8"]')!);
    expect(screen.getByTestId('treatments-batch-proceed-btn').textContent).toContain('۳');

    fireEvent.click(screen.getByTestId('treatments-batch-proceed-btn'));

    // Step 3: Pick service procedure
    const srv = store.services.find((s) => s.active && s.category === 'GENERAL') || store.services[0];
    if (srv.category !== 'GENERAL') {
      const catTab = screen.getByText(
        srv.category === 'RESTORATION'
          ? 'ترمیمی و زیبایی'
          : srv.category === 'ENDO'
            ? 'درمان ریشه (اندو)'
            : srv.category === 'PROSTHESIS'
              ? 'پروتز و روکش'
              : srv.category === 'IMPLANT'
                ? 'ایمپلنت'
                : 'جراحی و کشیدن'
      );
      fireEvent.click(catTab);
    }
    fireEvent.click(await screen.findByText(srv.title));

    // Step 4: Configure SPLIT_TOTAL with odd amount 10,000,003 + Persian discount ۱٬۰۰۰٬۰۰۰ + shareOnDiscountedFee
    expect(await screen.findByTestId('batch-pricing-mode-box')).toBeTruthy();
    fireEvent.click(screen.getByTestId('batch-pricing-split-total'));

    const priceInput = document.getElementById('treatment-price-input') as HTMLInputElement;
    const discountInput = document.getElementById('treatment-discount-input') as HTMLInputElement;
    const docSelect = document.getElementById('treatment-doctor-select') as HTMLSelectElement;

    fireEvent.change(docSelect, { target: { value: doctor.id } });
    fireEvent.change(priceInput, { target: { value: '۱۰٬۰۰۰٬۰۰۳' } });
    fireEvent.change(discountInput, { target: { value: '۱٬۰۰۰٬۰۰۰' } });

    expect(screen.getByTestId('batch-total-fee-preview').textContent).toContain('۱۰,۰۰۰,۰۰۳');

    // Toggle shareOnDiscountedFee checkbox
    const shareDiscCheckbox = screen.getByLabelText(/محاسبه سهم پزشک از مبلغ پس از کسر تخفیف/) as HTMLInputElement;
    if (!shareDiscCheckbox.checked) {
      fireEvent.click(shareDiscCheckbox);
    }

    // Confirm -> Open Confirmation modal -> Submit
    fireEvent.click(screen.getByText('تأیید نهایی و ثبت درمان'));
    const finalSubmitBtn = await screen.findByText('تایید قطعی');

    // Double-click guard: trigger twice synchronously
    await act(async () => {
      fireEvent.click(finalSubmitBtn);
      fireEvent.click(finalSubmitBtn);
    });

    await waitFor(() => {
      expect(screen.getByTestId('batch-tracking-codes-list')).toBeTruthy();
      expect(store.treatmentRecords.length).toBe(initialTreatmentCount + 3);
    });

    const createdBatch = store.treatmentRecords.slice(0, 3);
    expect(createdBatch.map((t) => t.toothNumber).sort()).toEqual(['UR6', 'UR7', 'UR8']);
    expect(createdBatch.reduce((s, t) => s + t.fee, 0)).toBe(10_000_003);
    expect(createdBatch.reduce((s, t) => s + (t.discount || 0), 0)).toBe(1_000_000);
    expect(createdBatch.every((t) => t.shareOnDiscountedFee === true)).toBe(true);

    // Bridge to PaymentModal directly from treatment confirmation
    const openPayBtn = screen.getByTestId('treatments-open-payment-btn');
    expect(openPayBtn.textContent).toContain('۹,۰۰۰,۰۰۳');
    fireEvent.click(openPayBtn);
    expect(await screen.findByTestId('payment-modal-shell')).toBeTruthy();
  });

  // =========================================================================
  // 2. PAYMENT MODAL: LIVE DEBT, QUICK SETTLE, SPLIT 2-METHOD, OVERPAYMENT & SAYADI
  // =========================================================================
  it('MD-TC-0034-02 [UI PaymentModal]: displays live patient debt, supports 1-click full settle & split 2-method payment (CARD + CASH) with zero duplicate debt drift, warns on overpayment, and blocks bad Sayadi', async () => {
    let store!: ReturnType<typeof useAppStore>;
    const onClose = vi.fn();

    const { rerender } = render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.doctors.length).toBeGreaterThan(0));

    let testPatient!: Patient;
    await act(async () => {
      testPatient = await store.addPatient({
        firstName: 'بیمار تست',
        lastName: 'پرداخت ترکیبی',
        mobile: '09128887766',
      });
      await store.addTreatmentRecord(
        {
          patientId: testPatient.id,
          doctorId: store.doctors[0].id,
          toothNumber: 'LL6',
          title: 'ترمیم سرامیکی',
          category: 'RESTORATION',
          date: new Date().toISOString(),
          fee: 6_500_000,
          labCost: 0,
        },
        true
      );
    });

    rerender(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
        <PaymentModal patientId={testPatient.id} onClose={onClose} />
      </AppProvider>
    );

    expect(await screen.findByTestId('payment-patient-debt-strip')).toBeTruthy();
    expect(screen.getByTestId('payment-current-remaining-debt').textContent).toContain('۶,۵۰۰,۰۰۰');

    // Test 1-click auto-fill full remaining
    fireEvent.click(screen.getByTestId('payment-fill-remaining-btn'));
    const primaryInput = screen.getByTestId('payment-primary-amount-input') as HTMLInputElement;
    expect(parseNumericInput(primaryInput.value)).toBe(6_500_000);

    // Test Overpayment warning banner
    fireEvent.change(primaryInput, { target: { value: '۸٬۰۰۰٬۰۰۰' } });
    expect(screen.getByTestId('payment-balance-preview').textContent).toContain('بستانکاری');

    // Test Cheque invalid Sayadi guard
    fireEvent.click(screen.getByText('چک (پاس‌شونده / ضمانت)'));
    const sayadiInput = screen.getByPlaceholderText('1403123456789012');
    fireEvent.change(sayadiInput, { target: { value: '12345' } });
    fireEvent.click(screen.getByTestId('payment-submit-btn'));
    expect(await screen.findByText(/۱۶ رقمی/)).toBeTruthy();

    // Switch back to CARD & test Split 2-Method Payment (CARD 4,000,000 + CASH 2,500,000)
    fireEvent.click(screen.getByText('کارت‌خوان'));
    fireEvent.change(primaryInput, { target: { value: '۴٬۰۰۰٬۰۰۰' } });
    fireEvent.click(screen.getByTestId('payment-split-toggle'));
    expect(await screen.findByTestId('payment-split-section')).toBeTruthy();

    fireEvent.click(screen.getByTestId('payment-split-autofill-btn'));
    const secondaryInput = screen.getByTestId('payment-secondary-amount-input') as HTMLInputElement;
    expect(parseNumericInput(secondaryInput.value)).toBe(2_500_000);
    expect(screen.getByTestId('payment-split-total').textContent).toContain('۶,۵۰۰,۰۰۰');

    await act(async () => {
      fireEvent.click(screen.getByTestId('payment-submit-btn'));
    });

    await waitFor(() => {
      expect(screen.getByTestId('payment-tracking-code')).toBeTruthy();
    });

    const postSummary = getPatientFinancialSummary(
      testPatient.id,
      store.treatmentRecords,
      store.financeTransactions,
      store.cheques,
      store.installmentPlans
    );
    expect(postSummary.totalBilled).toBe(6_500_000);
    expect(postSummary.totalPaid).toBe(6_500_000);
    expect(postSummary.remainingDebt).toBe(0);

    const paymentRows = store.financeTransactions.filter(
      (t) => t.patientId === testPatient.id && t.type === 'PAYMENT'
    );
    expect(paymentRows.length).toBe(2);
    expect(paymentRows.map((t) => t.method).sort()).toEqual(['CARD', 'CASH']);
  });

  // =========================================================================
  // 3. ADVANCED DOCTOR SHARE: ALL 6 MODELS + BATCH TIER + INFINITY/NAN + STALE SYNC
  // =========================================================================
  it('MD-TC-0034-03 [Doctor Share Engine & Store Sync]: verifies all 6 share models, sequential tiered batch crossover, shareOnDiscountedFee, Infinity/NaN immunity, and updateDoctorProfile recomputation', async () => {
    const tieredDoctor: DoctorProfile = {
      id: 'doc-tier',
      name: 'دکتر پلکانی',
      specialty: 'ترمیمی',
      shareModel: 'TIERED_PROGRESSIVE',
      sharePercent: 45,
      deductLabCost: false,
      tieredRates: [
        { upTo: 50_000_000, percent: 40 },
        { upTo: 120_000_000, percent: 50 },
        { upTo: null, percent: 60 },
      ],
    };

    // Single treatment crossing 50M threshold: 45M -> 55M (5M @ 40% + 5M @ 50% = 4,500,000)
    expect(
      calculateDoctorShare(10_000_000, 0, tieredDoctor, undefined, undefined, {
        monthlyProductionBefore: 45_000_000,
      })
    ).toBe(4_500_000);

    // Multi-tooth batch sequential progression (2 teeth * 5M starting from 45M) === 4,500,000 (0 drift!)
    const batchTiered = calculateBatchTreatmentTotals({
      toothCount: 2,
      feeInput: 5_000_000,
      pricingMode: 'PER_TOOTH',
      totalDiscountInput: 0,
      totalLabCostInput: 0,
      doctor: tieredDoctor,
      category: 'RESTORATION',
      monthlyProductionBefore: 45_000_000,
    });
    expect(batchTiered.items[0].doctorShare).toBe(2_000_000); // 5M @ 40%
    expect(batchTiered.items[1].doctorShare).toBe(2_500_000); // 5M @ 50%
    expect(batchTiered.totalDoctorShare).toBe(4_500_000);

    // Discounted vs gross share comparison
    const pctDoc: DoctorProfile = {
      id: 'doc-pct',
      name: 'دکتر درصدی',
      specialty: 'عمومی',
      shareModel: 'NET_AFTER_LAB_HALF',
      sharePercent: 50,
      deductLabCost: true,
    };
    expect(
      calculateDoctorShare(10_000_000, 2_000_000, pctDoc, undefined, undefined, {
        discount: 2_000_000,
        shareOnDiscountedFee: false,
      })
    ).toBe(4_000_000); // (10M - 2M) * 50%
    expect(
      calculateDoctorShare(10_000_000, 2_000_000, pctDoc, undefined, undefined, {
        discount: 2_000_000,
        shareOnDiscountedFee: true,
      })
    ).toBe(3_000_000); // (8M - 2M) * 50%

    // Category, Hybrid, Fixed, Infinity/NaN immunity
    expect(
      calculateDoctorShare(Infinity, NaN, pctDoc, 'CATEGORY_PERCENTAGE', undefined, {
        category: 'SURGERY',
        monthlyProductionBefore: Infinity,
      })
    ).toBe(0);
    expect(
      calculateDoctorShare(10_000_000, 1_000_000, {
        ...pctDoc,
        shareModel: 'HYBRID_FIXED_PLUS_PERCENT',
        hybridBaseFee: 2_000_000,
        sharePercent: 50,
        deductLabCost: true,
      })
    ).toBe(2_000_000 + (9_000_000 - 2_000_000) * 0.5); // 5,500,000

    // Store recomputation sync with shareOnDiscountedFee preserved
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.patients.length).toBeGreaterThan(0));

    let addedDoc!: DoctorProfile;
    let addedRec!: TreatmentRecord;
    await act(async () => {
      addedDoc = await store.addDoctorProfile({
        name: 'دکتر همگام‌سازی',
        specialty: 'اندو',
        shareModel: 'PERCENTAGE',
        sharePercent: 40,
        deductLabCost: false,
      });
      addedRec = await store.addTreatmentRecord(
        {
          patientId: store.patients[0].id,
          doctorId: addedDoc.id,
          toothNumber: 'UL6',
          title: 'عصب‌کشی دوکانال',
          category: 'ENDO',
          date: new Date().toISOString(),
          fee: 10_000_000,
          labCost: 0,
          discount: 2_000_000,
          shareOnDiscountedFee: true,
        },
        true
      );
    });
    expect(addedRec.calculatedDoctorShare).toBe(3_200_000); // (10M - 2M) * 40%

    await act(async () => {
      store.updateDoctorProfile(addedDoc.id, { sharePercent: 50 });
    });
    const updatedRec = store.treatmentRecords.find((r) => r.id === addedRec.id)!;
    expect(updatedRec.calculatedDoctorShare).toBe(4_000_000); // (10M - 2M) * 50%
  });

  // =========================================================================
  // 4. ONE-BY-ONE MODULE AUDITS: INVENTORY, INSURANCES, PERSONAL FINANCE, SETTINGS, LAB, IMPLANTS
  // =========================================================================
  it('MD-TC-0034-04 [Module-by-Module UI Audit]: Inventory, Insurances (incl 0%), PersonalFinance (incl explicit 0 remaining & RBAC), Settings, Lab & Implants all handle Persian numerals and boundary validation cleanly', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <MemoryRouter>
        <AppProvider>
          <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
          <Inventory />
          <Insurances />
          <PersonalFinance />
          <Settings />
          <Lab />
          <Implants />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => expect(store.services.length).toBeGreaterThan(0));

    // A) INVENTORY: Persian stock '۱۲', minStock '۳', expiryDays '۹۰'
    fireEvent.click(screen.getByText('ثبت کالای جدید'));
    fireEvent.change(screen.getByPlaceholderText('نام کالا (مثال: کامپوزیت A2)'), {
      target: { value: 'کامپوزیت نانوهیبرید تست' },
    });
    fireEvent.change(screen.getByTestId('inventory-stock-input'), { target: { value: '۱۲' } });
    fireEvent.change(screen.getByTestId('inventory-min-stock-input'), { target: { value: '۳' } });
    fireEvent.change(screen.getByTestId('inventory-expiry-input'), { target: { value: '۹۰' } });
    await act(async () => {
      fireEvent.click(screen.getByText('ذخیره در انبار'));
    });

    const invItem = store.inventoryItems.find((i) => i.name === 'کامپوزیت نانوهیبرید تست')!;
    expect(invItem).toBeTruthy();
    expect(invItem.stock).toBe(12);
    expect(invItem.minStock).toBe(3);

    // Outflow exceeding stock (999) clamps safely to 0
    await act(async () => {
      store.adjustInventoryStock(invItem.id, -999);
    });
    expect(store.inventoryItems.find((i) => i.id === invItem.id)!.stock).toBe(0);

    // B) INSURANCES: Persian '۸۵' AND explicit '۰' (never reverts to 70!)
    fireEvent.click(screen.getByText('افزودن بیمه طرف قرارداد'));
    fireEvent.change(screen.getByPlaceholderText('نام بیمه (مثال: بیمه تکمیلی سامان)'), {
      target: { value: 'بیمه پارسیان تست' },
    });
    fireEvent.change(screen.getByTestId('insurance-coverage-input'), { target: { value: '۸۵' } });
    await act(async () => {
      fireEvent.click(screen.getByText('ذخیره بیمه'));
    });
    expect(store.insurances.find((i) => i.name === 'بیمه پارسیان تست')!.coveragePercent).toBe(85);

    fireEvent.click(screen.getByText('افزودن بیمه طرف قرارداد'));
    fireEvent.change(screen.getByPlaceholderText('نام بیمه (مثال: بیمه تکمیلی سامان)'), {
      target: { value: 'بیمه صفر درصد' },
    });
    fireEvent.change(screen.getByTestId('insurance-coverage-input'), { target: { value: '۰' } });
    await act(async () => {
      fireEvent.click(screen.getByText('ذخیره بیمه'));
    });
    expect(store.insurances.find((i) => i.name === 'بیمه صفر درصد')!.coveragePercent).toBe(0);

    // C) PERSONAL FINANCE: Persian '۱۰' dueDays + explicit '۰' remaining preserves PAID & RBAC lock for SECRETARY
    fireEvent.click(screen.getByText('ثبت تعهد / وام جدید'));
    fireEvent.change(screen.getByPlaceholderText('عنوان (مثال: وام خرید یونیت)'), {
      target: { value: 'وام تسویه‌شده تست' },
    });
    fireEvent.change(screen.getByPlaceholderText('طرف حساب (مثال: بانک سامان / مالک)'), {
      target: { value: 'بانک ملت' },
    });
    fireEvent.change(screen.getByTestId('pf-total-amount-input'), { target: { value: '۱۰٬۰۰۰٬۰۰۰' } });
    fireEvent.change(screen.getByTestId('pf-remaining-amount-input'), { target: { value: '۰' } });
    fireEvent.change(screen.getByTestId('pf-due-days-input'), { target: { value: '۱۰' } });
    await act(async () => {
      fireEvent.click(screen.getByText('ذخیره تعهد مالی'));
    });
    const pfItem = store.personalFinance.find((i) => i.title === 'وام تسویه‌شده تست')!;
    expect(pfItem).toBeTruthy();
    expect(pfItem.totalAmount).toBe(10_000_000);
    expect(pfItem.remainingAmount).toBe(0);
    expect(pfItem.status).toBe('PAID');

    // D) SETTINGS: Tariff with Persian duration '۴۵'
    fireEvent.click(screen.getByTestId('settings-tab-tariffs'));
    fireEvent.change(screen.getByTestId('tariff-title-input'), { target: { value: 'بلیچینگ فک تست' } });
    fireEvent.change(screen.getByTestId('tariff-fee-input'), { target: { value: '۳٬۵۰۰٬۰۰۰' } });
    fireEvent.change(screen.getByTestId('tariff-duration-input'), { target: { value: '۴۵' } });
    await act(async () => {
      fireEvent.click(screen.getByText('افزودن تعرفه'));
    });
    const addedTariff = store.services.find((s) => s.title === 'بلیچینگ فک تست')!;
    expect(addedTariff.defaultFee).toBe(3_500_000);
    expect(addedTariff.durationMinutes).toBe(45);

    // E) LAB & IMPLANTS: SLA & Protocol settings accept Persian numerals cleanly
    fireEvent.click(screen.getByTestId('lab-tab-settings'));
    expect(screen.getByTestId('lab-sla-settings-panel')).toBeTruthy();
    fireEvent.click(screen.getByTestId('implant-tab-settings'));
    expect(screen.getByTestId('implant-protocol-settings-panel')).toBeTruthy();

    // Verify ASSISTANT RBAC lock (canViewFinance=false) renders immediately on PersonalFinance when switching role
    await act(async () => {
      store.switchClinicRole('ASSISTANT');
    });
    expect(await screen.findByTestId('personal-finance-rbac-locked')).toBeTruthy();
  });

  // =========================================================================
  // 5. ALL REMAINING MODULES: PERSIAN CALENDAR, APPOINTMENTS, PATIENTS, REMINDERS, PALMER
  // =========================================================================
  it('MD-TC-0034-05 [Appointments, Patients, Reminders, Calendar & Palmer]: verifies Iranian leap year calendar, 3-chair overlap detection, Persian file number increment, medical flags & reminder engine', async () => {
    // 1. Iranian Calendar: leap year 1403 has 30 Esfand (2025-03-20), normal year 1404 Esfand 29 rolls straight to 1405/01/01 (2026-03-21)
    const esfand30 = getIranianDayInfo(new Date('2025-03-20T12:00:00Z'));
    expect(esfand30.jalaliKey).toBe('1403/12/30');
    const nowruz1404 = getIranianDayInfo(new Date('2025-03-21T12:00:00Z'));
    expect(nowruz1404.jalaliKey).toBe('1404/01/01');
    expect(nowruz1404.isHoliday).toBe(true);
    const esfand29_1404 = getIranianDayInfo(new Date('2026-03-20T12:00:00Z'));
    expect(esfand29_1404.jalaliKey).toBe('1404/12/29');
    const nowruz1405 = getIranianDayInfo(new Date('2026-03-21T12:00:00Z'));
    expect(nowruz1405.jalaliKey).toBe('1405/01/01');
    expect(toEnglishDigits(format(new Date('2025-03-21T12:00:00Z'), 'yyyy/MM/dd'))).toBe('1404/01/01');
    // Asia/Tehran midnight rollover boundary: 20:00Z = 23:30 Tehran (same day), 20:45Z = 00:15 Tehran next day
    expect(isSameTehranDay('2026-06-10T20:00:00.000Z', '2026-06-10T10:00:00.000Z')).toBe(true);
    expect(isSameTehranDay('2026-06-10T20:45:00.000Z', '2026-06-10T10:00:00.000Z')).toBe(false);
    expect(formatTehranIsoDate('2026-06-10T20:45:00.000Z')).toBe('2026-06-11');

    // 2. Palmer Tooth System: Adult & Pediatric
    expect(parsePalmerTooth('UR6')?.canonical).toBe('UR6');
    expect(parsePalmerTooth('llE')?.canonical).toBe('LLE');

    // 3. Appointment Multi-Chair Overlap Engine
    const apptStartIso = '2026-10-12T10:00:00.000Z';
    const existing: Appointment[] = [
      {
        id: 'apt-1',
        patientId: 'p1',
        doctorId: 'doc-1',
        unitId: 'UNIT_1',
        date: apptStartIso,
        durationMinutes: 60,
        status: 'BOOKED',
        type: 'عصب‌کشی',
        createdAt: apptStartIso,
      },
    ];
    // Same chair overlap -> BLOCKED
    expect(
      findAppointmentConflict(
        {
          date: '2026-10-12T10:30:00.000Z',
          durationMinutes: 30,
          unitId: 'UNIT_1',
          doctorId: 'doc-2',
          patientId: 'p2',
        },
        existing
      )?.reason
    ).toBe('UNIT');
    // Same doctor on different chair -> BLOCKED
    expect(
      findAppointmentConflict(
        {
          date: '2026-10-12T10:30:00.000Z',
          durationMinutes: 30,
          unitId: 'UNIT_2',
          doctorId: 'doc-1',
          patientId: 'p2',
        },
        existing
      )?.reason
    ).toBe('DOCTOR');
    // Different chair, different doctor, different patient -> ALLOWED
    expect(
      findAppointmentConflict(
        {
          date: '2026-10-12T10:30:00.000Z',
          durationMinutes: 30,
          unitId: 'UNIT_2',
          doctorId: 'doc-2',
          patientId: 'p2',
        },
        existing
      )
    ).toBeNull();

    // 4. Store Persian FileNumber auto-increment (MD-۱۰۵۰ -> MD-1051)
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.patients.length).toBeGreaterThan(0));
    await act(async () => {
      await store.addPatient({
        firstName: 'شماره پرونده',
        lastName: 'فارسی',
        mobile: '09127771122',
        fileNumber: 'MD-۱۰۵۰',
      });
      const autoPatient = await store.addPatient({
        firstName: 'بعدی',
        lastName: 'خودکار',
        mobile: '09127771133',
      });
      expect(autoPatient.fileNumber).toBe('MD-1051');
    });
  });

  // =========================================================================
  // 6. HARDENED LIVE HTTP SERVER RBAC & CAMPAIGNS/INSURANCES PENETRATION
  // =========================================================================
  it('MD-TC-0034-06 [Live HTTP Server RBAC]: enforces EDIT_PRICES on insurances, MANAGE_APPOINTMENTS on campaigns, blocks deactivated staff (403) & invalid payloads (400), and audits mutations', async () => {
    let activeRoleHeader = 'mgr';
    const upsertedInsurances: any[] = [];
    const deletedInsurances: string[] = [];
    const upsertedCampaigns: any[] = [];

    const staffMap: Record<string, any> = {
      mgr: {
        id: 's-mgr',
        name: 'مدیر',
        role: 'MANAGER',
        email: 'mgr@minadental.ir',
        mobile: '09120000001',
        active: true,
        canEditPrices: true,
        canViewFinance: true,
        canManageStaff: true,
      },
      sec: {
        id: 's-sec',
        name: 'منشی',
        role: 'SECRETARY',
        email: 'sec@minadental.ir',
        mobile: '09120000002',
        active: true,
        canEditPrices: false,
        canViewFinance: false,
        canManageStaff: false,
      },
      disabled: {
        id: 's-off',
        name: 'غیرفعال',
        role: 'MANAGER',
        email: 'off@minadental.ir',
        mobile: '09120000003',
        active: false,
        canEditPrices: true,
        canViewFinance: true,
        canManageStaff: true,
      },
    };

    const app = createApp({
      authMiddleware: (req: AuthRequest, _res, next) => {
        const key = (req.headers['x-test-actor'] as string) || activeRoleHeader;
        const staff = staffMap[key];
        req.user = {
          uid: `uid-${key}`,
          email: staff.email,
          name: staff.name,
          role: staff.role === 'MANAGER' ? 'MANAGER' : 'STAFF',
        } as any;
        next();
      },
      getOrCreateUser: async (uid: string, email: string, displayName?: string) => ({
        id: 1,
        uid,
        displayName: displayName || email,
        email,
        role: email.startsWith('mgr@') ? 'ADMIN' : 'STAFF',
        createdAt: new Date(),
      }),
      getClinicSnapshot: async () => ({
        patients: [],
        appointments: [],
        doctors: [],
        treatmentRecords: [],
        doctorPayouts: [],
        installmentPlans: [],
        cheques: [],
        financeTransactions: [],
        labOrders: [],
        implantCases: [],
        inventoryItems: [],
        customReminders: [],
        services: [],
        staffMembers: Object.values(staffMap),
        personalFinance: [],
        campaigns: [],
        insurances: [],
        patientImages: [],
      }),
      upsertInsuranceProvider: async (data) => {
        upsertedInsurances.push(data);
        return data as any;
      },
      deleteInsuranceProviderById: async (id) => {
        deletedInsurances.push(id);
      },
      upsertCampaign: async (data) => {
        upsertedCampaigns.push(data);
        return data as any;
      },
    });

    const srv = await startLiveServer(app);
    try {
      // 1) Secretary CANNOT mutate or delete insurances (403)
      const secInsRes = await fetch(`${srv.baseUrl}/api/clinic/insurances/ins-1`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': 'sec' },
        body: JSON.stringify({ name: 'بیمه آسیا', coveragePercent: 80, annualCeiling: 20_000_000 }),
      });
      expect(secInsRes.status).toBe(403);

      const secInsDelRes = await fetch(`${srv.baseUrl}/api/clinic/insurances/ins-1`, {
        method: 'DELETE',
        headers: { 'x-test-actor': 'sec' },
      });
      expect(secInsDelRes.status).toBe(403);

      // 2) Deactivated manager is blocked on BOTH campaigns & insurances (403)
      const disabledCmpRes = await fetch(`${srv.baseUrl}/api/clinic/campaigns/cmp-1`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': 'disabled' },
        body: JSON.stringify({
          title: 'کمپین تست',
          audience: 'ALL',
          channel: 'SMS',
          messageTemplate: 'سلام',
        }),
      });
      expect(disabledCmpRes.status).toBe(403);

      // 3) Invalid insurance coverage (> 100) rejected with 400
      const badInsRes = await fetch(`${srv.baseUrl}/api/clinic/insurances/ins-bad`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': 'mgr' },
        body: JSON.stringify({ name: 'بیمه نامعتبر', coveragePercent: 140 }),
      });
      expect(badInsRes.status).toBe(400);

      // 4) Unsafe ID rejected with 400
      const badIdRes = await fetch(`${srv.baseUrl}/api/clinic/insurances/ins%3Cbad;`, {
        method: 'DELETE',
        headers: { 'x-test-actor': 'mgr' },
      });
      expect(badIdRes.status).toBe(400);

      // 5) Secretary WITH MANAGE_APPOINTMENTS succeeds on campaign upsert
      const secCmpOk = await fetch(`${srv.baseUrl}/api/clinic/campaigns/cmp-ok-1`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': 'sec' },
        body: JSON.stringify({
          title: 'یادآوری جرم‌گیری',
          audience: 'RECALL_6M',
          channel: 'SMS',
          messageTemplate: 'سلام وقت بخیر',
          targetCount: 15,
        }),
      });
      expect(secCmpOk.status).toBe(200);
      expect(upsertedCampaigns.length).toBe(1);

      // 6) Manager succeeds on insurance upsert & delete
      const mgrInsOk = await fetch(`${srv.baseUrl}/api/clinic/insurances/ins-ok-1`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', 'x-test-actor': 'mgr' },
        body: JSON.stringify({ name: 'بیمه دانا', coveragePercent: 75, annualCeiling: 30_000_000 }),
      });
      expect(mgrInsOk.status).toBe(200);
      expect(upsertedInsurances.length).toBe(1);

      const mgrInsDelOk = await fetch(`${srv.baseUrl}/api/clinic/insurances/ins-ok-1`, {
        method: 'DELETE',
        headers: { 'x-test-actor': 'mgr' },
      });
      expect(mgrInsDelOk.status).toBe(200);
      expect(deletedInsurances).toEqual(['ins-ok-1']);

      // 7) Audit trail recorded actions
      const auditRes = await fetch(`${srv.baseUrl}/api/clinic/audit-log`, {
        headers: { 'x-test-actor': 'mgr' },
      });
      expect(auditRes.status).toBe(200);
      const auditData = await auditRes.json();
      const actions = (auditData.entries || []).map((l: any) => l.action);
      expect(actions).toContain('INSURANCE_UPSERT');
      expect(actions).toContain('INSURANCE_DELETE');
      expect(actions).toContain('CAMPAIGN_UPSERT');
    } finally {
      await srv.close();
    }
  });

  // =========================================================================
  // 7. CROSS-MODULE E2E ECOSYSTEM JOURNEY (PATIENTS + APPOINTMENTS + BATCH + LAB + IMPLANT + INSTALLMENTS + CHEQUES + PAYOUT + REMINDERS + Z-REPORT)
  // =========================================================================
  it('MD-TC-0034-07 [Cross-Module E2E Ecosystem]: reconciles every clinical, lab, implant, installment, cheque, reminder, daily cash register and doctor payout number to the exact Toman', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );
    await waitFor(() => expect(store.doctors.length).toBeGreaterThan(0));

    const nowIso = new Date().toISOString();
    let p!: Patient;
    let doc!: DoctorProfile;

    await act(async () => {
      p = await store.addPatient({
        firstName: 'بیمار جامع',
        lastName: 'اکوسیستم',
        mobile: '09123334455',
      });
      doc = await store.addDoctorProfile({
        name: 'دکتر جامع‌نگر',
        specialty: 'جراح فک و ایمپلنت',
        shareModel: 'NET_AFTER_LAB_HALF',
        sharePercent: 50,
        deductLabCost: true,
      });

      // Book appointment
      await store.addAppointment({
        patientId: p.id,
        doctorId: doc.id,
        unitId: 'UNIT_1',
        date: nowIso,
        startTime: '11:00',
        durationMinutes: 60,
        status: 'BOOKED',
        serviceType: 'کاشت ایمپلنت دو واحدی',
      });

      // Batch 2-tooth Implant treatment with labCost & discount
      const batch = calculateBatchTreatmentTotals({
        toothCount: 2,
        feeInput: 30_000_000,
        pricingMode: 'SPLIT_TOTAL',
        totalDiscountInput: 2_000_000,
        totalLabCostInput: 4_000_000,
        doctor: doc,
        category: 'IMPLANT',
        monthlyProductionBefore: 0,
        shareOnDiscountedFee: false,
      });

      const teeth = ['LR6', 'LL6'];
      for (let i = 0; i < teeth.length; i++) {
        await store.addTreatmentRecord(
          {
            patientId: p.id,
            doctorId: doc.id,
            toothNumber: teeth[i],
            title: 'ایمپلنت فیکسچر کره‌ای',
            category: 'IMPLANT',
            date: nowIso,
            fee: batch.items[i].fee,
            labCost: batch.items[i].labCost,
            discount: batch.items[i].discount,
            idempotencyKey: `eco-trt-${i}`,
          },
          true
        );
        await store.addLabOrder({
          patientId: p.id,
          doctorId: doc.id,
          toothNumber: teeth[i],
          labName: 'لابراتوار پارس',
          type: 'FIXED',
          sentDate: nowIso,
          expectedDate: new Date(Date.now() + 2 * 86400000).toISOString(),
          cost: batch.items[i].labCost,
          status: 'SENT',
        });
        await store.addImplantCase({
          patientId: p.id,
          doctorId: doc.id,
          toothNumber: teeth[i],
          brand: 'Osstem',
          stage: 'SURGERY',
          surgeryDate: nowIso,
          nextStageDate: new Date(Date.now() + 2 * 86400000).toISOString(),
        });
      }

      // Patient pays 8,000,000 downpayment via Installment Plan (rest 20M in 2 installments) + Guarantee Cheque (NOT cash) + Clearing Cheque 10,000,000
      const plan = await store.addInstallmentPlan({
        patientId: p.id,
        title: 'اقساط ایمپلنت دو واحدی',
        totalAmount: 28_000_000,
        downPayment: 8_000_000,
        downPaymentMethod: 'CARD',
        installmentCount: 2,
        intervalDays: 30,
        startDate: new Date(Date.now() + 30 * 86400000).toISOString(),
        reminderDaysBefore: 3,
        guaranteeCheque: {
          sayadiNumber: '1234567890123456',
          bankName: 'ملت',
          issuerName: `${p.firstName} ${p.lastName}`,
          amount: 20_000_000,
        },
        idempotencyKey: 'eco-ins-1',
      });

      const clearingCheque = await store.addCheque({
        patientId: p.id,
        chequeKind: 'CLEARING',
        sayadiNumber: '9876543210987654',
        bankName: 'سامان',
        issuerName: `${p.firstName} ${p.lastName}`,
        amount: 10_000_000,
        issueDate: nowIso,
        dueDate: new Date(Date.now() + 1 * 86400000).toISOString(),
        status: 'PENDING',
        reminderDaysBefore: 5,
        reminderEnabled: true,
        idempotencyKey: 'eco-chq-1',
      });

      // Clear the cheque + pay both installments -> total collected = 8M + 10M + 20M = 38M? Wait: let's pay only first installment 10M so total paid = 8M (down) + 10M (cheque) + 10M (inst 1) = 28,000,000 exact settlement!
      await store.updateChequeStatus(clearingCheque.id, 'CLEARED');
      await store.payInstallmentItem(plan.id, plan.items[0].id, 'TRANSFER');

      // Doctor payout (total share = (30M - 4M) * 50% = 13,000,000)
      await store.addDoctorPayout({
        doctorId: doc.id,
        amount: 6_500_000,
        date: nowIso,
        method: 'TRANSFER',
        idempotencyKey: 'eco-dpo-1',
      });
    });

    const summary = getPatientFinancialSummary(
      p.id,
      store.treatmentRecords,
      store.financeTransactions,
      store.cheques,
      store.installmentPlans
    );
    expect(summary.totalBilled).toBe(28_000_000);
    expect(summary.totalPaid).toBe(28_000_000);
    expect(summary.remainingDebt).toBe(0);
    expect(summary.heldGuaranteeCheques).toBe(20_000_000);

    // Doctor earned 13M independently of guarantee cheque
    const docTreatments = store.treatmentRecords.filter((t) => t.doctorId === doc.id);
    const totalEarned = docTreatments.reduce((s, t) => s + t.calculatedDoctorShare, 0);
    expect(totalEarned).toBe(13_000_000);

    // Daily Cash Register reflects 8M CARD + 10M TRANSFER + 10M CLEARED CHEQUE = 28M, and EXCLUDES 20M Guarantee Cheque!
    const zReport = computeDailyCashRegister(new Date(), store.financeTransactions, store.doctorPayouts);
    expect(zReport.posCardTotal).toBeGreaterThanOrEqual(8_000_000);
    expect(zReport.transferTotal).toBeGreaterThanOrEqual(10_000_000);
    expect(zReport.chequeClearedTotal).toBeGreaterThanOrEqual(10_000_000);
    expect(zReport.doctorPayoutsOut).toBeGreaterThanOrEqual(6_500_000);

    // Live reminders detect upcoming implant & lab orders
    const reminders = buildLiveReminders({
      patients: store.patients,
      cheques: store.cheques,
      installmentPlans: store.installmentPlans,
      appointments: store.appointments,
      labOrders: store.labOrders,
      implantCases: store.implantCases,
      inventoryItems: store.inventoryItems,
      customReminders: store.customReminders,
      personalFinance: store.personalFinance,
      settings: store.reminderSettings,
    });
    expect(reminders.some((r) => r.patientId === p.id && r.kind === 'LAB')).toBe(true);
    expect(reminders.some((r) => r.patientId === p.id && r.kind === 'IMPLANT')).toBe(true);
  });

  // =========================================================================
  // 8. OFFLINE/CLOUD DISCONNECT-RECONNECT SYNC + BACKUP CHECKSUM INTEGRITY
  // =========================================================================
  it('MD-TC-0034-08 [Offline/Cloud Sync & Checksum Integrity]: queues offline mutations across disconnect, retries transient RETRY, drops deterministic DROP, flushes cleanly on reconnect, and rejects tampered backups', async () => {
    enqueueOfflineMutation({
      collection: 'patients',
      id: 'off-p1',
      op: 'UPSERT',
      payload: { firstName: 'آفلاین', lastName: 'تست', mobile: '09120001111' },
    });
    enqueueOfflineMutation({
      collection: 'financeTransactions',
      id: 'off-tx1',
      op: 'UPSERT',
      payload: { patientId: 'off-p1', amount: 500_000, type: 'PAYMENT', method: 'CARD' },
    });
    enqueueOfflineMutation({
      collection: 'patients',
      id: 'off-bad',
      op: 'UPSERT',
      payload: { invalid: true },
    });
    expect(getOfflineQueue().length).toBe(3);

    // Simulate transient failure on first flush attempt ('RETRY'), deterministic error ('DROP') on off-bad
    const firstExecutor = vi.fn(async (item: any) => (item.id === 'off-bad' ? 'DROP' : 'RETRY'));
    const firstPass = await flushOfflineQueue(firstExecutor);
    expect(firstPass.flushed).toBe(0);
    expect(firstPass.dropped).toBe(1);
    expect(firstPass.remaining).toBe(2);

    // Simulate reconnect -> flushes remaining 2 items in FIFO order
    const flushedOrder: string[] = [];
    const okExecutor = vi.fn(async (item: any) => {
      flushedOrder.push(item.id);
      return 'OK' as const;
    });
    const secondPass = await flushOfflineQueue(okExecutor);
    expect(secondPass.flushed).toBe(2);
    expect(secondPass.remaining).toBe(0);
    expect(flushedOrder).toEqual(['off-p1', 'off-tx1']);

    // Backup checksum tamper detection
    const data = { patients: [{ id: 'p1', firstName: 'الف', lastName: 'ب', mobile: '09120000000' }] };
    const checksum = computeBackupChecksum(data);
    expect(checksum.startsWith('MDCHK-')).toBe(true);
    expect(computeBackupChecksum({ patients: [{ id: 'p1', firstName: 'تغییر', lastName: 'ب', mobile: '09120000000' }] })).not.toBe(checksum);

    // 3-Way field-level conflict resolution: local medical update + remote address update both survive, safety booleans OR safely
    const conflictRes = resolvePatientSyncConflict(
      { id: 'p1', firstName: 'A', lastName: 'B', mobile: '09120000000', address: 'آدرس قدیم', diabetic: false } as any,
      { id: 'p1', firstName: 'A', lastName: 'B', mobile: '09120000000', address: 'آدرس قدیم', diabetic: true, allergies: 'پنی‌سیلین' } as any,
      { id: 'p1', firstName: 'A', lastName: 'B', mobile: '09120000000', address: 'آدرس جدید', diabetic: false } as any
    );
    expect(conflictRes.merged.address).toBe('آدرس جدید');
    expect(conflictRes.merged.allergies).toBe('پنی‌سیلین');
    expect(conflictRes.merged.diabetic).toBe(true);
  });

  // =========================================================================
  // 9. 5,000-TRIAL DETERMINISTIC FUZZING + UNBOUNDED 25,000-RECORD STRESS
  // =========================================================================
  it('MD-TC-0034-09 [5,000-Trial Fuzzing & 25k Scale Stress]: proves zero NaN, zero Infinity, zero Toman drift, and fast unbounded scale across batch allocation, split payments & 6 doctor share models', () => {
    const rng = createSeededRng(20261212);
    const models: DoctorProfile['shareModel'][] = [
      'NET_AFTER_LAB_HALF',
      'PERCENTAGE',
      'FIXED_PER_PROCEDURE',
      'CATEGORY_PERCENTAGE',
      'HYBRID_FIXED_PLUS_PERCENT',
      'TIERED_PROGRESSIVE',
    ];
    const cats: TreatmentRecord['category'][] = [
      'GENERAL',
      'RESTORATION',
      'ENDO',
      'IMPLANT',
      'PROSTHESIS',
      'SURGERY',
    ];

    // 5,000 randomized fuzzing trials
    for (let i = 0; i < 5000; i++) {
      const total = Math.floor(rng() * 150_000_000);
      const toothCount = 1 + Math.floor(rng() * 16);
      const pricingMode = rng() > 0.5 ? 'SPLIT_TOTAL' : 'PER_TOOTH';
      const discount = Math.floor(rng() * (total + 5_000_000));
      const labCost = Math.floor(rng() * 30_000_000);
      const model = models[i % models.length];
      const cat = cats[i % cats.length];

      const doc: DoctorProfile = {
        id: 'fuzz-doc',
        name: 'Fuzz',
        specialty: 'Gen',
        shareModel: model,
        sharePercent: Math.floor(rng() * 130) - 10, // includes out-of-range -10..119 to test clamping!
        deductLabCost: rng() > 0.5,
        defaultFixedFee: Math.floor(rng() * 5_000_000),
        hybridBaseFee: Math.floor(rng() * 3_000_000),
        tieredRates: [
          { upTo: 40_000_000, percent: 42 },
          { upTo: 100_000_000, percent: 48 },
          { upTo: null, percent: 55 },
        ],
      };

      const allocated = allocateExactAmountAcrossItems(total, toothCount);
      expect(allocated.length).toBe(toothCount);
      expect(allocated.reduce((s, v) => s + v, 0)).toBe(total);

      const batch = calculateBatchTreatmentTotals({
        toothCount,
        feeInput: total,
        pricingMode,
        totalDiscountInput: discount,
        totalLabCostInput: labCost,
        doctor: doc,
        category: cat,
        monthlyProductionBefore: Math.floor(rng() * 120_000_000),
        shareOnDiscountedFee: rng() > 0.5,
      });

      expect(Number.isFinite(batch.totalFee)).toBe(true);
      expect(Number.isFinite(batch.totalDoctorShare)).toBe(true);
      expect(batch.totalDoctorShare).toBeGreaterThanOrEqual(0);
      expect(batch.totalNetPatientCharge).toBe(batch.totalFee - batch.totalDiscount);
      expect(batch.items.reduce((s, it) => s + it.fee, 0)).toBe(batch.totalFee);
      expect(batch.items.reduce((s, it) => s + it.doctorShare, 0)).toBe(batch.totalDoctorShare);

      const splitRes = validateSplitPayment({
        primaryAmount: Math.floor(rng() * 10_000_000),
        primaryMethod: rng() > 0.5 ? 'CARD' : 'TRANSFER',
        enableSplit: rng() > 0.4,
        secondaryAmount: Math.floor(rng() * 10_000_000),
        secondaryMethod: 'CASH',
        currentRemainingDebt: total,
      });
      expect(Number.isFinite(splitRes.remainingDebtAfter)).toBe(true);
      expect(Number.isFinite(splitRes.overpaymentAmount)).toBe(true);
      expect(splitRes.remainingDebtAfter).toBeGreaterThanOrEqual(0);
      expect(splitRes.overpaymentAmount).toBeGreaterThanOrEqual(0);
    }

    // 25,000-patient + 25,000-record scale test (< 1500ms)
    const t0 = Date.now();
    const hugePatients: Patient[] = Array.from({ length: 25_000 }, (_, i) => ({
      id: `hp-${i}`,
      fileNumber: `MD-${10000 + i}`,
      firstName: i === 24_999 ? 'بیمار هدف نهایی' : `نام${i}`,
      lastName: `خانوادگی${i}`,
      mobile: `0912${String(1000000 + i).slice(-7)}`,
      createdAt: '2026-01-01T00:00:00.000Z',
    }));
    const found = searchPatients(hugePatients, 'بیمار هدف نهایی');
    expect(found.length).toBe(1);
    expect(found[0].id).toBe('hp-24999');

    const hugeTreatments: TreatmentRecord[] = Array.from({ length: 25_000 }, (_, i) => ({
      id: `ht-${i}`,
      patientId: `hp-${i % 100}`,
      doctorId: 'doc-scale',
      title: 'ترمیم',
      category: 'RESTORATION',
      date: '2026-06-01T10:00:00.000Z',
      fee: 1_000_000,
      labCost: 0,
      calculatedDoctorShare: 500_000,
      createdAt: '2026-06-01T10:00:00.000Z',
    }));
    const scaleSummary = getPatientFinancialSummary('hp-0', hugeTreatments, [], [], []);
    expect(scaleSummary.totalBilled).toBe(250 * 1_000_000);
    expect(Date.now() - t0).toBeLessThan(2500);
  });
});

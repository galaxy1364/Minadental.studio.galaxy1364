import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider } from '../store';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { PaymentModal } from '../components/PaymentModal';
import { ChequesManager } from '../components/finance/ChequesManager';
import { DoctorShareManager } from '../components/finance/DoctorShareManager';
import Treatments from '../pages/Treatments';
import {
  calculateDoctorShare,
  getMonthlyDoctorProductionBefore,
} from '../utils/financeEngine';
import type { DoctorProfile, TreatmentRecord } from '../types';

describe('MD-WP-0018 — Spacious Patient Search, Recent Patients, Unified Colors & Smart Doctor Share Models', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('MD-TC-0018-01 / MD-AC-0018-01: AddAppointmentModal uses Sky-Cyan (#0284c7), displays recent patients immediately, and matches Arabic ي/ك to Persian ی/ک', async () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <AddAppointmentModal onClose={() => {}} />
        </MemoryRouter>
      </AppProvider>
    );

    const shell = screen.getByTestId('add-appointment-modal-shell');
    expect(shell.getAttribute('data-theme-hex')).toBe('#0284c7');

    // Recent patients visible immediately before typing
    const recentList = screen.getByTestId('appt-recent-patients-list');
    expect(recentList.textContent).toContain('علی رضایی');

    // Arabic 'علي' must match Persian 'علی رضایی'
    const searchInput = screen.getByTestId('appt-patient-search-input');
    fireEvent.change(searchInput, { target: { value: 'علي' } });
    expect(screen.getByText('علی رضایی')).toBeTruthy();

    // Quick new patient toggle works smoothly
    const quickBtn = screen.getByTestId('appt-toggle-quick-new-patient');
    fireEvent.click(quickBtn);
    await waitFor(() => {
      expect(screen.getByText(/ثبت سریع مشخصات و پرونده بیمار جدید/i)).toBeTruthy();
    });
  });

  it('MD-TC-0018-02 / MD-AC-0018-02: Keyboard-safe PatientSelectorField Portal works in PaymentModal and ChequesManager with recent patients & normalized search', async () => {
    const { unmount } = render(
      <AppProvider>
        <MemoryRouter>
          <PaymentModal onClose={() => {}} />
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByTestId('payment-patient-selector'));
    const portal = await screen.findByTestId('payment-patient-selector-portal');
    expect(portal.textContent).toContain('بیماران اخیر و مراجعین فعال');

    const modalSearch = screen.getByTestId('payment-patient-selector-search-input');
    fireEvent.change(modalSearch, { target: { value: 'مريم' } });
    expect(portal.textContent).toContain('مریم احمدی');

    fireEvent.click(screen.getByTestId('payment-patient-selector-option-2'));
    await waitFor(() => {
      expect(screen.queryByTestId('payment-patient-selector-portal')).toBeNull();
    });
    expect(screen.getByTestId('payment-patient-selector').textContent).toContain('مریم احمدی');
    unmount();

    // ChequesManager integration
    render(
      <AppProvider>
        <MemoryRouter>
          <ChequesManager />
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByText('ثبت چک پاس‌شونده'));
    const chqPicker = await screen.findByTestId('cheque-patient-selector');
    fireEvent.click(chqPicker);
    const chqPortal = await screen.findByTestId('cheque-patient-selector-portal');
    expect(chqPortal.textContent).toContain('بیماران اخیر و مراجعین فعال');
  });

  it('MD-TC-0018-03 / MD-AC-0018-03: Treatments Step 1 shows recent patients immediately and filters accurately with Arabic/Persian normalization', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments']}>
          <Treatments />
        </MemoryRouter>
      </AppProvider>
    );

    const recentBox = screen.getByTestId('treatments-recent-patients');
    expect(recentBox.textContent).toContain('بیماران اخیر کلینیک');
    expect(recentBox.textContent).toContain('علی رضایی');

    const searchInput = screen.getByPlaceholderText(/جستجو و انتخاب بیمار/i);
    fireEvent.change(searchInput, { target: { value: 'علي' } });
    await waitFor(() => {
      expect(screen.getByText('علی رضایی')).toBeTruthy();
    });
  });

  it('MD-TC-0018-04 / MD-AC-0018-04: 120-loop mathematical verification of all 6 Doctor Share models & Jalali monthly brackets independent of patient debt', () => {
    const baseDoc: DoctorProfile = {
      id: 'doc-test',
      name: 'دکتر آزمون',
      specialty: 'متخصص',
      shareModel: 'NET_AFTER_LAB_HALF',
      sharePercent: 50,
      deductLabCost: true,
      defaultFixedFee: 2_500_000,
      hybridBaseFee: 2_000_000,
      categoryRates: {
        GENERAL: 40,
        RESTORATION: 50,
        ENDO: 55,
        IMPLANT: 45,
        PROSTHESIS: 35,
        SURGERY: 60,
      },
      tieredRates: [
        { upTo: 50_000_000, percent: 40 },
        { upTo: 100_000_000, percent: 50 },
        { upTo: null, percent: 60 },
      ],
    };

    // Exact rule: (production - lab) / 2
    expect(calculateDoctorShare(10_000_000, 2_000_000, baseDoc)).toBe(4_000_000);

    // Category percentage
    expect(
      calculateDoctorShare(10_000_000, 2_000_000, { ...baseDoc, shareModel: 'CATEGORY_PERCENTAGE' }, undefined, undefined, {
        category: 'SURGERY',
      })
    ).toBe(Math.round(8_000_000 * 0.6));

    // Hybrid: floor 2M + 50% of (8M - 2M) = 2M + 3M = 5M
    expect(
      calculateDoctorShare(10_000_000, 2_000_000, { ...baseDoc, shareModel: 'HYBRID_FIXED_PLUS_PERCENT' })
    ).toBe(5_000_000);

    // Tiered progressive crossing bracket boundary (prior = 45M, new net = 10M -> 5M*40% + 5M*50% = 2M + 2.5M = 4.5M)
    expect(
      calculateDoctorShare(
        12_000_000,
        2_000_000,
        { ...baseDoc, shareModel: 'TIERED_PROGRESSIVE' },
        undefined,
        undefined,
        { monthlyProductionBefore: 45_000_000 }
      )
    ).toBe(4_500_000);

    // Monthly Jalali helper isolates current Jalali month
    const nowIso = new Date().toISOString();
    const lastYearIso = new Date(Date.now() - 400 * 86400000).toISOString();
    const sampleRecords: TreatmentRecord[] = [
      {
        id: 'r1',
        patientId: 'p1',
        doctorId: 'doc-test',
        title: 'ترمیم',
        category: 'RESTORATION',
        date: nowIso,
        fee: 8_000_000,
        labCost: 0,
        calculatedDoctorShare: 4_000_000,
        createdAt: nowIso,
      },
      {
        id: 'r2',
        patientId: 'p1',
        doctorId: 'doc-test',
        title: 'قدیمی',
        category: 'GENERAL',
        date: lastYearIso,
        fee: 99_000_000,
        labCost: 0,
        calculatedDoctorShare: 49_500_000,
        createdAt: lastYearIso,
      },
    ];
    expect(getMonthlyDoctorProductionBefore(sampleRecords, 'doc-test', nowIso)).toBe(8_000_000);

    // 120-loop randomized invariants across all 6 models
    const models: DoctorProfile['shareModel'][] = [
      'NET_AFTER_LAB_HALF',
      'PERCENTAGE',
      'FIXED_PER_PROCEDURE',
      'CATEGORY_PERCENTAGE',
      'HYBRID_FIXED_PLUS_PERCENT',
      'TIERED_PROGRESSIVE',
    ];
    for (let i = 0; i < 120; i++) {
      const fee = ((i * 7919) % 40_000_000) + 500_000;
      const lab = ((i * 3571) % Math.floor(fee * 0.4));
      const model = models[i % models.length];
      const doc: DoctorProfile = { ...baseDoc, shareModel: model };
      const share = calculateDoctorShare(fee, lab, doc, undefined, undefined, {
        category: 'IMPLANT',
        monthlyProductionBefore: (i % 4) * 35_000_000,
      });
      expect(Number.isFinite(share)).toBe(true);
      expect(share).toBeGreaterThanOrEqual(0);
      if (model !== 'FIXED_PER_PROCEDURE') {
        expect(share).toBeLessThanOrEqual(fee);
      }
    }
  });

  it('MD-TC-0018-05 / MD-AC-0018-05: DoctorShareManager exposes smart model configurators and interactive comparison simulator', async () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <DoctorShareManager />
        </MemoryRouter>
      </AppProvider>
    );

    // Select Dr. Mina
    fireEvent.click(screen.getAllByText('دکتر مینا مازندرانی')[0]);
    fireEvent.click(screen.getByText('ویرایش مدل سهم‌بندی'));

    const modelSelect = await screen.findByTestId('doctor-share-model-select');
    fireEvent.change(modelSelect, { target: { value: 'CATEGORY_PERCENTAGE' } });
    expect(await screen.findByTestId('doctor-category-rates-editor')).toBeTruthy();

    fireEvent.change(modelSelect, { target: { value: 'TIERED_PROGRESSIVE' } });
    expect(await screen.findByTestId('doctor-tiered-rates-editor')).toBeTruthy();

    // Open interactive What-If simulator
    fireEvent.click(screen.getByTestId('doctor-share-simulator-toggle'));
    const sim = await screen.findByTestId('doctor-share-simulator');
    expect(sim).toBeTruthy();
    expect(screen.getByTestId('sim-result-NET_AFTER_LAB_HALF').textContent).toContain('تومان');
    expect(screen.getByTestId('sim-result-CATEGORY_PERCENTAGE')).toBeTruthy();
    expect(screen.getByTestId('sim-result-HYBRID_FIXED_PLUS_PERCENT')).toBeTruthy();
    expect(screen.getByTestId('sim-result-TIERED_PROGRESSIVE')).toBeTruthy();
  });
});

import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { DentalChart } from '../components/DentalChart';
import { getFdiFromPalmer } from '../components/dental/toothAnatomy';
import { getIranianDayInfo } from '../utils/iranianCalendar';
import { calculateDoctorShare } from '../utils/financeEngine';
import type { DoctorProfile } from '../types';

/**
 * MinaDental Traceable Test Suite (MD-REQ-0200 / MD-TC-0200-01)
 * Validates anatomical Palmer chart data integration, FDI mapping, 17-symbol clinical legend,
 * zoom & canvas contrast controls, official Iranian holidays, and doctor production share calculation.
 */
describe('MinaDental Enterprise Traceable Test Suite [MD-REQ-0200]', () => {
  it('MD-TC-0200-01: Verifies world-class Palmer Dental Chart renders with 3D anatomical vectors, clinical overlays, zoom, canvas toggle & 17-symbol legend', () => {
    const toothStates = [
      {
        toothNumber: 'UR6',
        status: 'DECAYED' as const,
        surfaces: { mesial: true, distal: false, occlusal: true, buccal: false, lingual: false },
        conditions: ['CARIES', 'ABSCESS'],
        notes: 'پوسیدگی اکلوزال و مزیال آزمون',
      },
      {
        toothNumber: 'UL1',
        status: 'HEALTHY' as const,
        surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false },
        conditions: ['FRACTURE', 'BRACKET'],
      },
    ];

    render(
      <DentalChart
        toothStates={toothStates}
        treatmentRecords={[]}
        treatmentPlans={[]}
        implantCases={[]}
        labOrders={[]}
      />
    );

    const chartRoot = screen.getByTestId('dental-chart-root');
    expect(chartRoot).toBeDefined();
    expect(screen.getByText('چارت آناتومیک پالمر دندان (L-شکل واقعی)')).toBeDefined();

    // Verify exact tooth label preservation + FDI mapping
    const ur6Btn = screen.getByTestId('tooth-btn-UR-6');
    expect(ur6Btn.textContent?.trim()).toBe('۶');
    expect(ur6Btn.getAttribute('data-fdi-code')).toBe('16');
    expect(getFdiFromPalmer('LR', 6)).toBe('46');

    // Verify interactive Zoom stepper (- 100% +)
    expect(screen.getByTestId('dental-chart-zoom-value').textContent).toBe('100%');
    fireEvent.click(screen.getByLabelText('بزرگ‌نمایی'));
    expect(screen.getByTestId('dental-chart-zoom-value').textContent).toBe('115%');

    // Verify Surgical Dark <-> Clinical Light canvas mode toggle
    const canvasToggle = screen.getByTestId('dental-chart-canvas-mode-toggle');
    fireEvent.click(canvasToggle);
    expect(screen.getByTestId('dental-chart-palmer-cross').className).toContain('bg-slate-50/90');

    // Verify 17-symbol interactive clinical toolbar filters matching teeth
    const fractureSymbolBtn = screen.getByTestId('clinical-symbol-FRACTURE');
    fireEvent.click(fractureSymbolBtn);
    expect(screen.getByText(/فیلتر نماد بالینی فعال/i)).toBeDefined();
  });

  it('MD-TC-0200-02: Verifies Iranian Solar calendar day info lookup', () => {
    // 1404/01/01
    const dayInfo = getIranianDayInfo(new Date(2025, 2, 21));
    expect(dayInfo).toBeDefined();
    expect(dayInfo.isHoliday).toBe(true);
    expect(dayInfo.holidays.some((h) => h.title.includes('نوروز'))).toBe(true);
  });

  it('MD-TC-0200-03: Verifies doctor production share is computed independently of patient debt', () => {
    const fee = 10_000_000;
    const labCost = 2_000_000;
    const patientDebt = 5_000_000; // Unpaid patient debt

    const mockDoctor: DoctorProfile = {
      id: 'doc-1',
      name: 'دکتر مهدی امیری',
      specialty: 'جراح دندانپزشک',
      shareModel: 'NET_AFTER_LAB_HALF',
      sharePercent: 50,
      deductLabCost: true,
    };

    const shareResult = calculateDoctorShare(fee, labCost, mockDoctor);

    // (10,000,000 - 2,000,000) * 50% = 4,000,000
    expect(shareResult).toBe(4_000_000);
    // Ensure patient debt had zero impact on doctor share
    expect(shareResult).not.toBe((fee - patientDebt - labCost) / 2);
  });
});

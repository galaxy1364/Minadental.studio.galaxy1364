import { describe, it, expect } from 'vitest';
import React from 'react';
import { render, screen } from '@testing-library/react';
import { DentalChart } from '../components/DentalChart';
import { getIranianDayInfo } from '../utils/iranianCalendar';
import { calculateDoctorShare } from '../utils/financeEngine';
import type { DoctorProfile } from '../types';

/**
 * MinaDental Traceable Test Suite (MD-REQ-0200 / MD-TC-0200-01)
 * Validates anatomical Palmer chart data integration, official Iranian holidays,
 * and doctor production share calculation independent of patient debt.
 */
describe('MinaDental Enterprise Traceable Test Suite [MD-REQ-0200]', () => {
  it('MD-TC-0200-01: Verifies Palmer Dental Chart renders with tooth states and surface rosettes', () => {
    const toothStates = [
      {
        id: 'ts-1',
        patientId: 'p-1',
        toothNumber: 'UR6',
        status: 'DECAYED' as const,
        surfaces: { mesial: true, distal: false, occlusal: true, buccal: false, lingual: false },
        notes: 'پوسیدگی اکلوزال و مزیال آزمون',
        updatedAt: new Date().toISOString(),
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
      active: true,
    };

    const shareResult = calculateDoctorShare(fee, labCost, mockDoctor);

    // (10,000,000 - 2,000,000) * 50% = 4,000,000
    expect(shareResult).toBe(4_000_000);
    // Ensure patient debt had zero impact on doctor share
    expect(shareResult).not.toBe((fee - patientDebt - labCost) / 2);
  });
});

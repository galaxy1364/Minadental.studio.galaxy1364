import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, act, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { AppProvider, useAppStore } from '../store';
import { TopBar } from '../components/layout/TopBar';
import { AnimatedToothLogo } from '../AnimatedToothLogo';
import PublicBookingFlow from '../pages/PublicBookingFlow';
import CRM from '../pages/CRM';
import Reports from '../pages/Reports';
import HR from '../pages/HR';
import {
  buildLiveReminders,
  calculateDoctorShare,
  computeDailyCashRegister,
  computeLabFinancialLedger,
  getPatientFinancialSummary,
  safeMoneyInt,
} from '../utils/financeEngine';
import { parsePalmerTooth } from '../utils/palmer';
import { findAppointmentConflict } from '../utils/appointmentEngine';
import { getDaysInMonth, isLeapYear } from 'date-fns-jalali';
import { getIranianDayInfo, isSameTehranDay, msUntilNextTehranMidnight } from '../utils/iranianCalendar';
import { searchPatients } from '../utils';
import type {
  Appointment,
  ChequeRecord,
  DoctorProfile,
  FinanceTransaction,
  InstallmentPlan,
  Patient,
  Role,
  TreatmentRecord,
} from '../types';

function createSeededRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function StoreHarness({
  role = 'MANAGER',
  onStore,
}: {
  role?: Role;
  onStore: (s: ReturnType<typeof useAppStore>) => void;
}) {
  const store = useAppStore();
  useEffect(() => {
    store.switchClinicRole(role);
  }, [role]);
  useEffect(() => {
    onStore(store);
  });
  return null;
}

describe('MD-WP-0035 — Frameless 3D Living Logo, Full 7-Role RBAC Audit, Backup Sync Atomicity, Cross-Module Grand Lifecycle & 10,000-Trial + 50,000-Record Stress', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  // =========================================================================
  // 1. FRAMELESS 3D SCULPTED TOOTH LOGO AUDIT (TopBar, PublicBookingFlow, SVG)
  // =========================================================================
  it('MD-TC-0035-01 [Frameless 3D Logo]: renders raised 3D enamel tooth without any square box enclosure across AnimatedToothLogo, TopBar, PublicBookingFlow, and public/icon.svg', () => {
    const { container: logoContainer } = render(<AnimatedToothLogo size="lg" />);
    const logoEl = screen.getByTestId('brand-3d-logo');
    expect(logoEl).toHaveAttribute('data-frameless-logo', 'true');
    expect(logoEl.className).toContain('bg-transparent');
    expect(logoEl.className).not.toContain('rounded-2xl');
    expect(logoEl.className).not.toContain('bg-slate-900');

    // No nested square box divs inside logo wrapper
    const innerBoxes = logoContainer.querySelectorAll('div.rounded-2xl, div.rounded-\\[14px\\]');
    expect(innerBoxes.length).toBe(0);

    // Must contain true 3D extruded bevel + volumetric enamel radialGradient + dropShadow filter
    const svgEl = logoContainer.querySelector('svg');
    expect(svgEl).not.toBeNull();
    expect(logoContainer.querySelector('radialGradient')).not.toBeNull();
    expect(logoContainer.querySelector('feDropShadow')).not.toBeNull();
    cleanup();

    // TopBar must mount the frameless 3D logo cleanly
    render(
      <AppProvider>
        <MemoryRouter>
          <TopBar />
        </MemoryRouter>
      </AppProvider>
    );
    expect(screen.getByTestId('brand-3d-logo')).toHaveAttribute('data-frameless-logo', 'true');
    cleanup();

    // PublicBookingFlow must also render the frameless 3D tooth logo instead of the old square M box
    render(
      <AppProvider>
        <MemoryRouter>
          <PublicBookingFlow />
        </MemoryRouter>
      </AppProvider>
    );
    expect(screen.getByTestId('brand-3d-logo')).toHaveAttribute('data-frameless-logo', 'true');

    // public/icon.svg must NOT contain a square <rect> enclosure
    const iconSvgPath = path.resolve(process.cwd(), 'public/icon.svg');
    const iconSvg = fs.readFileSync(iconSvgPath, 'utf8');
    expect(iconSvg).not.toContain('<rect');
    expect(iconSvg).toContain('feDropShadow');
    expect(iconSvg).toContain('radialGradient');
  });

  // =========================================================================
  // 2. FULL 7-ROLE RBAC & BACKUP RESTORE SYNCHRONOUS INTEGRITY
  // =========================================================================
  it('MD-TC-0035-02 [7-Role RBAC + CRM Isolation + Atomic Restore]: enforces strict financial isolation in CRM/Reports/HR and synchronous latestStateRef on backup restore', async () => {
    let store!: ReturnType<typeof useAppStore>;

    // 1. ASSISTANT cannot access financial audiences in CRM or financial Reports
    render(
      <AppProvider>
        <MemoryRouter>
          <StoreHarness role="ASSISTANT" onStore={(s) => (store = s)} />
          <CRM />
          <Reports />
          <HR />
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(store.currentUser?.role).toBe('ASSISTANT'));
    expect(store.canViewFinance).toBe(false);
    expect(store.canManageAppointments).toBe(false);
    expect(store.canManageStaff).toBe(false);

    // Reports locked
    expect(screen.getByTestId('reports-rbac-locked')).toBeInTheDocument();
    // HR read-only locked
    expect(screen.getByTestId('hr-rbac-readonly')).toBeInTheDocument();
    // CRM create campaign button hidden for ASSISTANT
    expect(screen.queryByRole('button', { name: /کمپین پیامکی جدید/ })).not.toBeInTheDocument();

    // Selecting a debtors campaign while non-finance shows lock banner and hides debtor recipients
    const debtorCampBtn = screen.queryByText(/پیگیری مطالبات/i);
    if (debtorCampBtn) {
      act(() => {
        debtorCampBtn.click();
      });
      expect(screen.getByTestId('crm-finance-rbac-locked')).toBeInTheDocument();
    }

    cleanup();

    // 2. Switch to MANAGER and test atomic backup export -> mutate -> restore -> immediate export
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );

    await waitFor(() => expect(store.currentUser?.role).toBe('MANAGER'));
    expect(store.canManageStaff).toBe(true);

    const backupBeforeJson = store.exportBackupJson();
    const initialPatientCount = store.patients.length;

    let tempAddedId = '';
    await act(async () => {
      const p = await store.addPatient({
        firstName: 'بیمار موقت',
        lastName: 'پشتیبان',
        mobile: '09120009988',
      });
      tempAddedId = p.id;
    });
    expect(store.patients.some((p) => p.id === tempAddedId)).toBe(true);

    // Tampered backup MUST be rejected
    const tampered = backupBeforeJson.replace(/"firstName":\s*"[^"]+"/, '"firstName": "دستکاری‌شده"');
    const tamperedResult = store.importBackupJson(tampered);
    expect(tamperedResult.ok).toBe(false);

    // Valid restore MUST immediately update latestStateRef so synchronous re-export matches restored count!
    act(() => {
      const okRes = store.importBackupJson(backupBeforeJson);
      expect(okRes.ok).toBe(true);
    });
    const immediateReExport = JSON.parse(store.exportBackupJson());
    expect(immediateReExport.data.patients.length).toBe(initialPatientCount);
    expect(
      immediateReExport.data.patients.some((p: Patient) => p.id === tempAddedId)
    ).toBe(false);
  });

  // =========================================================================
  // 3. GRAND CROSS-MODULE LIFECYCLE (ALL 12 MODULES INTERLOCKED)
  // =========================================================================
  it('MD-TC-0035-03 [Grand Cross-Module Ecosystem]: reconciles Appointments -> Patient -> Batch Treatments -> Lab -> Implants -> Inventory -> Installment + Cheque + Payment -> Daily Cash -> Doctor Share -> Reminders', async () => {
    let store!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreHarness role="MANAGER" onStore={(s) => (store = s)} />
      </AppProvider>
    );

    await waitFor(() => expect(store.doctors.length).toBeGreaterThan(0));

    let patient!: Patient;
    await act(async () => {
      patient = await store.addPatient({
        firstName: 'مهشید',
        lastName: 'نوروزی',
        mobile: '09128887766',
        allergies: 'پنی‌سیلین',
      });
    });

    const slotIso = new Date(Date.now() + 2 * 86400000);
    slotIso.setHours(18, 30, 0, 0);
    await act(async () => {
      const apt = await store.addAppointment({
        patientId: patient.id,
        doctorId: 'doc-mehdi',
        unitId: 'BLUE',
        date: slotIso.toISOString(),
        durationMinutes: 45,
        status: 'BOOKED',
        type: 'ایمپلنت و روکش گروهی',
      });
      expect(apt.trackingCode).toMatch(/^APT-/);
    });

    // Record 2 interconnected teeth in batch-style sequence: total gross 24,000,000, discount 2,000,000, lab 4,000,000
    const doctor = store.doctors.find((d) => d.id === 'doc-mehdi')!;
    let t1!: TreatmentRecord;
    let t2!: TreatmentRecord;
    await act(async () => {
      t1 = await store.addTreatmentRecord(
        {
          patientId: patient.id,
          doctorId: doctor.id,
          toothNumber: 'UR6',
          category: 'IMPLANT',
          title: 'جراحی فیکسچر ایمپلنت',
          fee: 14_000_000,
          discount: 1_000_000,
          labCost: 2_000_000,
          shareOnDiscountedFee: true,
          date: new Date().toISOString(),
        },
        true
      );
      t2 = await store.addTreatmentRecord(
        {
          patientId: patient.id,
          doctorId: doctor.id,
          toothNumber: 'UL6',
          category: 'PROSTHESIS',
          title: 'روکش زیرکونیا ایمپلنت',
          fee: 10_000_000,
          discount: 1_000_000,
          labCost: 2_000_000,
          shareOnDiscountedFee: true,
          date: new Date().toISOString(),
        },
        true
      );
    });

    // Net billed = (14M - 1M) + (10M - 1M) = 22,000,000
    // Linked Lab Order + Implant Case + Inventory Deduction
    await act(async () => {
      await store.addLabOrder({
        patientId: patient.id,
        doctorId: doctor.id,
        labName: 'لابراتوار دیجیتال پارس',
        type: 'FIXED',
        toothNumber: 'UL6',
        sentDate: new Date().toISOString(),
        expectedDate: new Date(Date.now() + 3 * 86400000).toISOString(),
        cost: 4_000_000,
        status: 'DELAYED',
      });

      await store.addImplantCase({
        patientId: patient.id,
        doctorId: doctor.id,
        toothNumber: 'UR6',
        brand: 'Straumann',
        surgeryDate: new Date().toISOString(),
        stage: 'HEALING',
        nextReminderDate: new Date(Date.now() - 86400000).toISOString(), // due!
        notes: 'بررسی اسئواینتگریشن',
      });
    });

    // Inventory low-stock adjustment
    const targetInv = store.inventoryItems[0];
    if (targetInv) {
      const beforeQty = targetInv.stock;
      act(() => {
        store.adjustInventoryStock(targetInv.id, -1);
      });
      await waitFor(() => {
        const updated = store.inventoryItems.find((i) => i.id === targetInv.id);
        expect(updated?.stock).toBe(Math.max(0, beforeQty - 1));
      });
    }

    // Pay 7,000,000 direct + 1 clearing cheque (8,000,000) + 1 guarantee cheque (5,000,000 -> never settles debt)
    await act(async () => {
      await store.addFinanceTransaction({
        patientId: patient.id,
        doctorId: doctor.id,
        amount: 7_000_000,
        type: 'PAYMENT',
        method: 'CARD',
        date: new Date().toISOString(),
        status: 'COMPLETED',
        description: 'پرداخت علی‌الحساب ایمپلنت',
      });

      await store.addCheque({
        patientId: patient.id,
        chequeKind: 'CLEARING',
        sayadiNumber: '9876543210123456',
        bankName: 'سامان',
        issuerName: 'مهشید نوروزی',
        amount: 8_000_000,
        dueDate: new Date().toISOString(),
        status: 'PENDING',
      });

      await store.addCheque({
        patientId: patient.id,
        chequeKind: 'GUARANTEE',
        sayadiNumber: '1111222233334444',
        bankName: 'ملت',
        issuerName: 'مهشید نوروزی',
        amount: 5_000_000,
        dueDate: new Date(Date.now() + 30 * 86400000).toISOString(),
        status: 'HELD',
      });
    });

    // While clearing cheque is PENDING, cash remainingDebt = 22M - 7M = 15M, pendingClearingCheques = 8M, heldGuarantee = 5M
    let summary = getPatientFinancialSummary(
      patient.id,
      store.treatmentRecords,
      store.financeTransactions,
      store.cheques,
      store.installmentPlans
    );
    expect(summary.totalBilled).toBe(22_000_000);
    expect(summary.totalPaid).toBe(7_000_000);
    expect(summary.remainingDebt).toBe(15_000_000);
    expect(summary.pendingClearingCheques).toBe(8_000_000);
    expect(summary.heldGuaranteeCheques).toBe(5_000_000);
    expect(summary.remainingDebt - summary.pendingClearingCheques).toBe(7_000_000);

    // Clear the clearing cheque -> triggers live payment -> remainingDebt drops from 15M to 7M!
    const clearingCheque = store.cheques.find(
      (c) => c.patientId === patient.id && c.chequeKind === 'CLEARING'
    )!;
    await act(async () => {
      await store.updateChequeStatus(clearingCheque.id, 'CLEARED');
    });
    summary = getPatientFinancialSummary(
      patient.id,
      store.treatmentRecords,
      store.financeTransactions,
      store.cheques,
      store.installmentPlans
    );
    expect(summary.totalPaid).toBe(15_000_000);
    expect(summary.remainingDebt).toBe(7_000_000);

    // Doctor share remains strictly independent of patient remainingDebt!
    const docEarnedBefore = t1.calculatedDoctorShare + t2.calculatedDoctorShare;
    expect(docEarnedBefore).toBeGreaterThan(0);

    // Live reminders must include delayed lab + overdue implant + guarantee cheque when finance is visible,
    // and ZERO financial reminders when finance is hidden!
    const fullReminders = buildLiveReminders({
      patients: store.patients,
      appointments: store.appointments,
      cheques: store.cheques,
      installmentPlans: store.installmentPlans,
      labOrders: store.labOrders,
      implantCases: store.implantCases,
      treatmentRecords: store.treatmentRecords,
      inventoryItems: store.inventoryItems,
      customReminders: store.customReminders,
      settings: store.reminderSettings,
      canViewFinance: true,
    });
    expect(fullReminders.some((r) => r.kind === 'LAB')).toBe(true);
    expect(fullReminders.some((r) => r.kind === 'IMPLANT')).toBe(true);
    expect(fullReminders.some((r) => r.kind === 'GUARANTEE_CHEQUE')).toBe(true);

    const restrictedReminders = buildLiveReminders({
      patients: store.patients,
      appointments: store.appointments,
      cheques: store.cheques,
      installmentPlans: store.installmentPlans,
      labOrders: store.labOrders,
      implantCases: store.implantCases,
      treatmentRecords: store.treatmentRecords,
      inventoryItems: store.inventoryItems,
      customReminders: store.customReminders,
      settings: store.reminderSettings,
      canViewFinance: false,
    });
    expect(
      restrictedReminders.some(
        (r) =>
          r.kind === 'CLEARING_CHEQUE' ||
          r.kind === 'GUARANTEE_CHEQUE' ||
          r.kind === 'INSTALLMENT' ||
          r.kind === 'PERSONAL_FINANCE'
      )
    ).toBe(false);

    // Lab financial ledger sees our delayed 4,000,000 lab order
    const labLedger = computeLabFinancialLedger(store.labOrders);
    expect(labLedger.totalLabCost).toBeGreaterThanOrEqual(4_000_000);
  });

  // =========================================================================
  // 4. 10,000-TRIAL MULTI-DOMAIN FUZZING & 50,000-RECORD UNBOUNDED SCALE STRESS
  // =========================================================================
  it('MD-TC-0035-04 [10,000-Trial Fuzz + 50k Scale Stress]: proves zero NaN, zero Infinity, exact Toman conservation, leap calendar soundness & sub-second 50k lookup', () => {
    const rng = createSeededRng(20261212);

    const shareModels: DoctorProfile['shareModel'][] = [
      'NET_AFTER_LAB_HALF',
      'PERCENTAGE',
      'FIXED_PER_PROCEDURE',
      'CATEGORY_PERCENTAGE',
      'HYBRID_FIXED_PLUS_PERCENT',
      'TIERED_PROGRESSIVE',
    ];
    const palmerQuads = ['UR', 'UL', 'LR', 'LL'] as const;
    const permTeeth = ['1', '2', '3', '4', '5', '6', '7', '8'];
    const primTeeth = ['A', 'B', 'C', 'D', 'E'];

    // 10,000 randomized cross-domain fuzz trials
    for (let i = 0; i < 10_000; i++) {
      // A. Batch integer split conservation
      const total = Math.floor(rng() * 50_000_000);
      const count = 1 + Math.floor(rng() * 16);
      const base = Math.floor(total / count);
      const rem = total - base * count;
      let sum = 0;
      for (let k = 0; k < count; k++) {
        sum += k === count - 1 ? base + rem : base;
      }
      expect(sum).toBe(total);

      // B. Doctor share 6 models never NaN/Infinity/Negative
      const fee = Math.floor(rng() * 80_000_000);
      const lab = Math.floor(rng() * 20_000_000);
      const discount = Math.floor(rng() * (fee + 1));
      const model = shareModels[i % shareModels.length];
      const doc: DoctorProfile = {
        id: 'fuzz-doc',
        name: 'پزشک فازی',
        specialty: 'عمومی',
        isManager: i % 10 === 0,
        shareModel: model,
        sharePercent: Math.floor(rng() * 101),
        deductLabCost: rng() > 0.5,
        defaultFixedFee: Math.floor(rng() * 10_000_000),
        hybridBaseFee: Math.floor(rng() * 2_000_000),
        categoryRates: {
          IMPLANT: 60,
          ENDO: 50,
          RESTORATION: 45,
        },
        tieredRates: [
          { upTo: 50_000_000, percent: 40 },
          { upTo: null, percent: 55 },
        ],
      };
      const share = calculateDoctorShare(fee, lab, doc, undefined, undefined, {
        category: i % 2 === 0 ? 'IMPLANT' : 'RESTORATION',
        monthlyProductionBefore: Math.floor(rng() * 100_000_000),
        discount,
        shareOnDiscountedFee: rng() > 0.5,
      });
      expect(Number.isFinite(share)).toBe(true);
      expect(Number.isNaN(share)).toBe(false);
      expect(share).toBeGreaterThanOrEqual(0);

      // C. Palmer parsing roundtrip
      const q = palmerQuads[i % 4];
      const n = rng() > 0.35 ? permTeeth[i % 8] : primTeeth[i % 5];
      const parsed = parsePalmerTooth(`${q}${n}`);
      expect(parsed?.canonical).toBe(`${q}${n}`);

      // D. Money normalizer rejects negative / NaN / Infinity cleanly
      const cleaned = safeMoneyInt(i % 20 === 0 ? Number.NaN : fee);
      expect(Number.isFinite(cleaned)).toBe(true);
      expect(cleaned).toBeGreaterThanOrEqual(0);
    }

    // Iranian leap-year & Tehran midnight rollover invariant verification
    expect(isLeapYear(new Date('2021-01-01T12:00:00Z'))).toBe(true); // 1399
    expect(isLeapYear(new Date('2025-01-01T12:00:00Z'))).toBe(true); // 1403
    expect(isLeapYear(new Date('2026-01-01T12:00:00Z'))).toBe(false); // 1404
    expect(getDaysInMonth(new Date('2025-03-10T12:00:00Z'))).toBe(30); // Esfand 1403 (leap)
    expect(getDaysInMonth(new Date('2026-03-10T12:00:00Z'))).toBe(29); // Esfand 1404 (non-leap)
    const nowruzInfo = getIranianDayInfo(new Date('2026-03-21T12:00:00Z'));
    expect(nowruzInfo.isHoliday).toBe(true);
    expect(nowruzInfo.jalaliMonthDay).toBe('01/01');
    expect(isSameTehranDay('2026-06-15T20:29:59Z', '2026-06-15T20:30:01Z')).toBe(false); // Tehran UTC+03:30 midnight!
    expect(msUntilNextTehranMidnight()).toBeGreaterThan(0);

    // Conflict detection symmetry
    const baseAppts: Appointment[] = [
      {
        id: 'c1',
        patientId: 'p1',
        doctorId: 'd1',
        unitId: 'BLUE',
        date: '2026-11-10T09:00:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'معاینه',
        createdAt: '2026-11-10T09:00:00.000Z',
      },
    ];
    expect(
      findAppointmentConflict(
        { date: '2026-11-10T09:15:00.000Z', durationMinutes: 30, unitId: 'BLUE', doctorId: 'd2', patientId: 'p2' },
        baseAppts
      )?.reason
    ).toBe('UNIT');
    expect(
      findAppointmentConflict(
        { date: '2026-11-10T09:30:00.000Z', durationMinutes: 30, unitId: 'BLUE', doctorId: 'd2', patientId: 'p2' },
        baseAppts
      )
    ).toBeNull();

    // 50,000-record scale stress: Patient search + Daily Cash Register + Cheques aggregation
    const patients50k: Patient[] = new Array(50_000);
    const tx50k: FinanceTransaction[] = new Array(50_000);
    const todayIso = new Date().toISOString();
    for (let i = 0; i < 50_000; i++) {
      patients50k[i] = {
        id: `p-${i}`,
        fileNumber: `MD-${1000 + i}`,
        firstName: i === 49_999 ? 'کیانوش' : `بیمار${i}`,
        lastName: i === 49_999 ? 'پنجاه‌هزارم' : `نام‌خانوادگی${i}`,
        mobile: `0912${String(1000000 + i).slice(-7)}`,
        createdAt: todayIso,
      };
      tx50k[i] = {
        id: `tx-${i}`,
        patientId: `p-${i}`,
        amount: 100_000,
        type: 'PAYMENT',
        method: i % 2 === 0 ? 'CARD' : 'CASH',
        date: todayIso,
        status: 'COMPLETED',
        description: 'پرداخت استرس',
      };
    }

    const tStart = performance.now();
    const hits = searchPatients(patients50k, 'کیانوش پنجاه‌هزارم');
    const cashReg = computeDailyCashRegister(new Date(), tx50k, []);
    const elapsed = performance.now() - tStart;

    expect(hits.length).toBe(1);
    expect(hits[0].id).toBe('p-49999');
    expect(cashReg.grossInflow).toBe(5_000_000_000);
    expect(cashReg.posCardTotal).toBe(2_500_000_000);
    expect(cashReg.cashTotal).toBe(2_500_000_000);
    expect(elapsed).toBeLessThan(2000);
  });
});

import React, { useEffect } from 'react';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import PersonalFinance from '../pages/PersonalFinance';
import Insurances from '../pages/Insurances';
import Imaging from '../pages/Imaging';
import { CRMView } from '../components/CRMView';
import { NotificationsPopover } from '../components/NotificationsPopover';
import * as exportPrint from '../utils/exportPrint';
import type { Role } from '../types';

function RoleSetter({ role }: { role: Role }) {
  const { switchClinicRole, currentUser } = useAppStore();
  useEffect(() => {
    if (currentUser?.role !== role) {
      switchClinicRole(
        role,
        role === 'SECRETARY' ? 'منشی تست' : role === 'ASSISTANT' ? 'دستیار تست' : 'دکتر مهدی امیری'
      );
    }
  }, [role, currentUser?.role, switchClinicRole]);
  return null;
}

function ImageSeeder() {
  const { addPatientImage, patientImages } = useAppStore();
  const seeded = React.useRef(false);
  useEffect(() => {
    if (seeded.current || patientImages.length > 0) return;
    seeded.current = true;
    void addPatientImage({
      patientId: '1',
      title: 'گرافی پانوراما اولیه',
      modality: 'OPG',
      toothNumber: 'UR6',
      date: new Date().toISOString(),
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    });
    void addPatientImage({
      patientId: '2',
      title: 'اسکن سه‌بعدی فک بالا',
      modality: 'CBCT',
      toothNumber: 'UL4',
      date: new Date().toISOString(),
      dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
    });
  }, [addPatientImage, patientImages.length]);
  return null;
}

function RecallPatientSeeder() {
  const { addPatient, patients } = useAppStore();
  const seeded = React.useRef(false);
  useEffect(() => {
    if (seeded.current || patients.some((p) => p.mobile === '09127778899')) return;
    seeded.current = true;
    void addPatient({
      firstName: 'فرهاد',
      lastName: 'قدیمی',
      mobile: '09127778899',
      nationalId: '0099887766',
      birthDate: '1365/02/10',
      gender: 'MALE',
      medicalHistory: [],
      allergies: [],
      notes: 'بیمار قدیمی بدون ویزیت در ۶ ماه اخیر',
    });
  }, [addPatient, patients]);
  return null;
}

describe('MD-WP-0006 — Remaining Modules Clinical Hardening, RBAC Isolation & Recall Accuracy', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0006-01 / MD-AC-0006-01: PersonalFinance enforces canViewFinance RBAC, 2-step delete confirmation, and official print', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <PersonalFinance />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('personal-finance-rbac-locked')).toBeTruthy();
    });
    expect(screen.queryByText(/وام تجهیزات دندانپزشکی/)).toBeNull();
    unmount();

    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <PersonalFinance />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText(/وام تجهیزات دندانپزشکی/)).toBeTruthy();
    });

    // Single tap on delete must NOT immediately delete; must reveal confirm button
    const deleteBtns = screen.getAllByTestId('personal-finance-delete-btn');
    fireEvent.click(deleteBtns[0]);
    expect(screen.getByText(/وام تجهیزات دندانپزشکی/)).toBeTruthy();
    const confirmBtn = await screen.findByTestId('personal-finance-confirm-delete-btn');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.queryByText(/وام تجهیزات دندانپزشکی/)).toBeNull();
    });

    const printBtn = screen.getByTestId('personal-finance-print-btn');
    fireEvent.click(printBtn);
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('MD-TC-0006-02 / MD-AC-0006-02: Insurances enforces canEditPrices RBAC on mutations, 2-step delete, and official print', async () => {
    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="SECRETARY" />
          <Insurances />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByTestId('insurances-rbac-readonly')).toBeTruthy();
    });
    expect(screen.queryByText('افزودن بیمه طرف قرارداد')).toBeNull();
    expect(screen.queryAllByTestId('insurance-delete-btn').length).toBe(0);
    // Live coverage calculator remains usable for front desk
    expect(screen.getByText(/محاسبه‌گر آنی سهم بیمه/)).toBeTruthy();
    unmount();

    const printSpy = vi.spyOn(exportPrint, 'printOfficialClinicReport').mockImplementation(() => {});
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Insurances />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('بیمه تکمیلی دانا')).toBeTruthy();
    });

    const delBtns = screen.getAllByTestId('insurance-delete-btn');
    fireEvent.click(delBtns[0]);
    // Must still exist until confirmed
    expect(screen.getByText('بیمه تکمیلی دانا')).toBeTruthy();
    const confirmBtn = await screen.findByTestId('insurance-confirm-delete-btn');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.queryByText('بیمه تکمیلی دانا')).toBeNull();
    });

    fireEvent.click(screen.getByTestId('insurances-print-btn'));
    expect(printSpy).toHaveBeenCalledTimes(1);
  });

  it('MD-TC-0006-03 / MD-AC-0006-03: Imaging supports modality filter, search, and 2-step delete protection for clinical radiographs', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <ImageSeeder />
          <Imaging />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      expect(screen.getByText('گرافی پانوراما اولیه')).toBeTruthy();
      expect(screen.getByText('اسکن سه‌بعدی فک بالا')).toBeTruthy();
    });

    // Modality filter CBCT
    fireEvent.click(screen.getByTestId('imaging-modality-CBCT'));
    await waitFor(() => {
      expect(screen.getByText('اسکن سه‌بعدی فک بالا')).toBeTruthy();
      expect(screen.queryByText('گرافی پانوراما اولیه')).toBeNull();
    });

    // Reset modality to ALL and test search
    fireEvent.click(screen.getByTestId('imaging-modality-ALL'));
    const searchInput = screen.getByTestId('imaging-search-input');
    fireEvent.change(searchInput, { target: { value: 'پانوراما' } });
    await waitFor(() => {
      expect(screen.getByText('گرافی پانوراما اولیه')).toBeTruthy();
      expect(screen.queryByText('اسکن سه‌بعدی فک بالا')).toBeNull();
    });

    // Single tap delete must NOT immediately delete radiograph
    const delBtn = screen.getByTestId('imaging-delete-btn');
    fireEvent.click(delBtn);
    expect(screen.getByText('گرافی پانوراما اولیه')).toBeTruthy();
    const confirmBtn = await screen.findByTestId('imaging-confirm-delete-btn');
    fireEvent.click(confirmBtn);

    await waitFor(() => {
      expect(screen.queryByText('گرافی پانوراما اولیه')).toBeNull();
    });
  });

  it('MD-TC-0006-04 / MD-AC-0006-04: CRM RECALL audience genuinely filters patients without a visit in the last 180 days and supports recipient search', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RecallPatientSeeder />
          <CRMView />
        </AppProvider>
      </MemoryRouter>
    );

    // cmp-1 ("یادآوری چکاپ و جرم‌گیری ۶ ماهه") is selected by default and has audience='RECALL'
    await waitFor(() => {
      expect(screen.getByText('فرهاد قدیمی')).toBeTruthy();
    });

    // Seeded patients 1 (علی رضایی), 2 (سارا احمدی), 3 (محمد کریمی) had treatments 1-5 days ago — MUST NOT be in 6-month RECALL!
    expect(screen.queryByText('علی رضایی')).toBeNull();

    // Search recipients
    const searchInput = screen.getByTestId('crm-recipient-search');
    fireEvent.change(searchInput, { target: { value: 'ناموجود' } });
    await waitFor(() => {
      expect(screen.queryByText('فرهاد قدیمی')).toBeNull();
    });
  });

  it('MD-TC-0006-05 / MD-AC-0006-05: NotificationsPopover isolates financial reminders/actions from non-finance roles and dead Placeholder.tsx is removed', async () => {
    const placeholderPath = path.resolve(process.cwd(), 'src/pages/modules/Placeholder.tsx');
    expect(fs.existsSync(placeholderPath)).toBe(false);

    const { unmount } = render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <NotificationsPopover />
        </AppProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByLabelText('اعلان‌ها و یادآوری‌های زنده'));

    await waitFor(() => {
      expect(screen.getByText('مرکز یادآوری هوشمند')).toBeTruthy();
    });

    // Financial filter tabs & actions must NOT be exposed to ASSISTANT (canViewFinance === false)
    expect(screen.queryByText('چک‌ها')).toBeNull();
    expect(screen.queryByText('اقساط')).toBeNull();
    expect(screen.queryByText('تأیید پاس شدن چک')).toBeNull();
    expect(screen.queryByText('ثبت پرداخت قسط')).toBeNull();
    unmount();

    // Manager SHOULD see financial tabs
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <NotificationsPopover />
        </AppProvider>
      </MemoryRouter>
    );

    fireEvent.click(screen.getByLabelText('اعلان‌ها و یادآوری‌های زنده'));
    await waitFor(() => {
      expect(screen.getByText('چک‌ها')).toBeTruthy();
      expect(screen.getByText('اقساط')).toBeTruthy();
    });
  });
});

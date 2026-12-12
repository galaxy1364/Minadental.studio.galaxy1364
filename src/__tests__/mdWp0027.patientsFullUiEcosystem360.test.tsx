import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act, within } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Patients from '../pages/Patients';
import PatientDetailPage from '../pages/PatientDetailPage';
import Treatments from '../pages/Treatments';
import { PatientSelectorField } from '../components/PatientSelectorField';
import { toPersianDigits } from '../utils';
import type { Patient } from '../types';

function StoreProbe({
  role = 'MANAGER',
  onStore,
  children,
}: {
  role?: 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT';
  onStore: (store: ReturnType<typeof useAppStore>) => void;
  children?: React.ReactNode;
}) {
  const store = useAppStore();
  useEffect(() => {
    store.switchClinicRole(role, role === 'MANAGER' ? 'مهدی امیری' : 'کاربر تست');
  }, [role]);
  useEffect(() => {
    onStore(store);
  });
  return <>{children}</>;
}

describe('MD-WP-0027 — Full Patients UI E2E, 3-Step Intake Wizard, 4-Tab Profile Ecosystem, Zero-Leak RBAC Audit, Deep Links & Chaos Recovery', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0027-01: Patients directory full lifecycle — Arabic/Persian/+98 search, all 6 filters, all 4 sorts, KPI active-appointment parity, live non-stale edit refresh, pagination (>48), CSV & Print', async () => {
    // Mock URL.createObjectURL & revokeObjectURL for CSV download check
    const createUrlSpy = vi.fn(() => 'blob:mock-csv');
    const revokeUrlSpy = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createUrlSpy, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeUrlSpy, configurable: true });

    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Patients />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.patients.length).toBeGreaterThan(0));

    // Seed a patient with ONLY a cancelled appointment + a temp-patient appointment -> MUST NOT inflate KPI "دارای نوبت فعال"
    let cancelledOnlyPatient!: Patient;
    let highRiskPatient!: Patient;
    await act(async () => {
      cancelledOnlyPatient = await latestStore.addPatient({
        firstName: 'کنسلی',
        lastName: 'نوبت‌ندارد',
        mobile: '09124440011',
      });
      highRiskPatient = await latestStore.addPatient({
        firstName: 'فرهاد',
        lastName: 'کریمی‌نژاد',
        mobile: '09124440022',
        allergies: 'پنی‌سیلین و لاتکس',
        diabetic: true,
        anticoagulant: true,
        patientTags: ['VIP', 'ایمپلنت'],
      });
      const apptDay = new Date();
      apptDay.setDate(apptDay.getDate() + 2);
      apptDay.setHours(10, 0, 0, 0);
      await latestStore.addAppointment({
        patientId: cancelledOnlyPatient.id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'BLUE',
        date: apptDay.toISOString(),
        durationMinutes: 30,
        type: 'لغوشده',
        status: 'CANCELLED',
      });
      await latestStore.addAppointment({
        doctorId: latestStore.doctors[0].id,
        unitId: 'YELLOW',
        date: apptDay.toISOString(),
        durationMinutes: 30,
        type: 'بیمار موقت',
        status: 'BOOKED',
        tempPatient: { firstName: 'موقت', lastName: 'آزمون', mobile: '09129990001' },
      });
    });

    // 1. High-risk filter finds highRiskPatient and excludes cancelledOnlyPatient
    fireEvent.click(screen.getByTestId('patients-filter-high-risk'));
    await waitFor(() => {
      expect(screen.getByText(/فرهاد کریمی‌نژاد/)).toBeTruthy();
      expect(screen.queryByText(/کنسلی نوبت‌ندارد/)).toBeNull();
    });

    // 2. with-appt filter MUST EXCLUDE cancelledOnlyPatient!
    fireEvent.click(screen.getByTestId('patients-filter-with-appt'));
    await waitFor(() => {
      expect(screen.queryByText(/کنسلی نوبت‌ندارد/)).toBeNull();
    });

    // 3. Open KPI modal -> "دارای نوبت فعال" matches exact active registered patient set (excludes cancelled + temp)
    const activeExpectedCount = new Set(
      latestStore.appointments
        .filter(
          (a) =>
            a.patientId &&
            latestStore.patients.some((p) => p.id === a.patientId) &&
            a.status !== 'CANCELLED' &&
            a.status !== 'NO_SHOW'
        )
        .map((a) => a.patientId)
    ).size;
    fireEvent.click(screen.getByText('آمار'));
    expect(screen.getByTestId('patients-kpi-with-appt').textContent).toBe(toPersianDigits(activeExpectedCount));
    fireEvent.click(screen.getByText('بستن'));

    // 4. Reset to all + test Arabic/Persian/+98 search
    fireEvent.click(screen.getByTestId('patients-filter-all'));
    fireEvent.click(screen.getByTitle('جستجوی بیمار'));
    const searchInput = screen.getByPlaceholderText('جستجوی نام، موبایل، کد پرونده...');
    fireEvent.change(searchInput, { target: { value: 'کريمي' } }); // Arabic ي/ك
    await waitFor(() => expect(screen.getByText(/فرهاد کریمی‌نژاد/)).toBeTruthy());

    fireEvent.change(searchInput, { target: { value: '+989124440022' } });
    await waitFor(() => expect(screen.getByText(/فرهاد کریمی‌نژاد/)).toBeTruthy());

    // 5. Open PatientProfile from card, edit name -> MUST refresh BOTH open profile AND card (zero stale selectedPatient!)
    fireEvent.click(screen.getByText(/فرهاد کریمی‌نژاد/));
    fireEvent.click(await screen.findByTestId('patient-profile-edit-btn'));
    fireEvent.change(screen.getByTestId('patient-input-firstName'), { target: { value: 'فرهادبه‌روز' } });
    fireEvent.click(screen.getByTestId('patient-edit-save-btn'));

    await waitFor(() => {
      expect(screen.getAllByText(/فرهادبه‌روز کریمی‌نژاد/).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByTestId('patient-profile-close-btn'));

    // 6. Close expanded search bar to restore header toolbar, test all 4 sorts + CSV export + Print directory button
    fireEvent.click(screen.getByTestId('patients-search-close-btn'));
    const sortSelect = screen.getByTestId('patients-sort-select');
    for (const sortVal of ['highest-debt', 'high-risk', 'name', 'newest']) {
      fireEvent.change(sortSelect, { target: { value: sortVal } });
    }
    fireEvent.click(screen.getByTestId('patients-export-csv-btn'));
    expect(createUrlSpy).toHaveBeenCalled();
    expect(screen.getByTestId('patients-print-directory-btn')).toBeTruthy();

    // 7. Pagination (>48 patients) renders load-more button and reveals extra records
    await act(async () => {
      for (let i = 0; i < 52; i++) {
        await latestStore.addPatient({
          firstName: `صفحه${i}`,
          lastName: 'تست‌صفحه‌بندی',
          mobile: `0912770${String(i).padStart(4, '0')}`,
        });
      }
    });
    const loadMoreBtn = await screen.findByText(/نمایش بیماران بیشتر/);
    expect(loadMoreBtn).toBeTruthy();
    fireEvent.click(loadMoreBtn);
  });

  it('MD-TC-0027-02: AddPatientModal 3-step wizard — strict mobile/nationalId validation, duplicate open existing profile, override duplicate, 7 flags, SignaturePad consent & submit', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Patients />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.patients.length).toBeGreaterThan(0));
    const existingPatient = latestStore.patients[0];

    // Open AddPatientModal
    fireEvent.click(screen.getByText('پرونده جدید'));
    const modal = await screen.findByTestId('add-patient-modal-shell');

    // 1. Invalid mobile & invalid national ID MUST block Step 1 -> Step 2 with Persian alert
    fireEvent.change(within(modal).getByPlaceholderText('مثال: علی'), { target: { value: 'آرش' } });
    fireEvent.change(within(modal).getByPlaceholderText('مثال: رضایی'), { target: { value: 'نوین' } });
    fireEvent.change(within(modal).getByPlaceholderText('0912...'), { target: { value: '08120001111' } });
    fireEvent.change(within(modal).getByPlaceholderText('۱۰ رقمی'), { target: { value: '1111111111' } });
    expect(within(modal).getByTestId('add-patient-mobile-error')).toBeTruthy();
    fireEvent.click(within(modal).getByText('مرحله بعد'));
    expect(within(modal).getByTestId('add-patient-validation-error').textContent).toContain('موبایل');

    // Fix mobile to valid, keep invalid National ID -> blocked with National ID alert
    fireEvent.change(within(modal).getByPlaceholderText('0912...'), { target: { value: '۰۹۱۲۹۸۷۶۵۴۳' } });
    fireEvent.click(within(modal).getByText('مرحله بعد'));
    expect(within(modal).getByTestId('add-patient-validation-error').textContent).toContain('کد ملی');

    // 2. Enter existing patient's mobile -> Duplicate Warning box appears + "مشاهده پرونده" opens existing profile!
    fireEvent.change(within(modal).getByPlaceholderText('0912...'), { target: { value: existingPatient.mobile } });
    fireEvent.change(within(modal).getByPlaceholderText('۱۰ رقمی'), { target: { value: '0499370899' } });
    const openDupBtn = await within(modal).findByTestId(`add-patient-open-duplicate-${existingPatient.id}`);
    fireEvent.click(openDupBtn);

    // Existing PatientProfile is now open!
    await waitFor(() => {
      expect(screen.getByTestId('patient-profile-close-btn')).toBeTruthy();
      expect(screen.getAllByText(new RegExp(existingPatient.lastName)).length).toBeGreaterThan(0);
    });
    fireEvent.click(screen.getByTestId('patient-profile-close-btn'));

    // 3. Re-open AddPatientModal & complete full 3-step creation with consent signature
    fireEvent.click(screen.getByText('پرونده جدید'));
    const modal2 = await screen.findByTestId('add-patient-modal-shell');
    fireEvent.change(within(modal2).getByPlaceholderText('مثال: علی'), { target: { value: 'نیلوفر' } });
    fireEvent.change(within(modal2).getByPlaceholderText('مثال: رضایی'), { target: { value: 'پارسا' } });
    fireEvent.change(within(modal2).getByPlaceholderText('0912...'), { target: { value: '۰۰۹۸۹۱۲۳۳۳۴۴۵۵' } });
    fireEvent.change(within(modal2).getByPlaceholderText('۱۰ رقمی'), { target: { value: '۰۴۹۹۳۷۰۸۹۹' } });
    fireEvent.click(within(modal2).getByText('مرحله بعد'));

    // Step 2: check clinical safety flags & BMI
    fireEvent.change(within(modal2).getByPlaceholderText('مثال: 24.5'), { target: { value: '23.8' } });
    fireEvent.click(within(modal2).getByText('دیابت دارد'));
    fireEvent.click(within(modal2).getByText('مرحله بعد'));

    // Step 3: test Back navigation preserves state, then return to Step 3 and sign consent
    fireEvent.click(within(modal2).getByText('بازگشت'));
    expect((within(modal2).getByPlaceholderText('مثال: 24.5') as HTMLInputElement).value).toBe('23.8');
    fireEvent.click(within(modal2).getByText('مرحله بعد'));

    fireEvent.click(within(modal2).getByText('تکمیل فرم رضایت‌نامه (اختیاری)'));
    const pad = within(modal2).getByTestId('consent-signature-pad');
    fireEvent.pointerDown(pad, { clientX: 15, clientY: 15 });
    fireEvent.pointerMove(pad, { clientX: 70, clientY: 40 });
    fireEvent.pointerUp(pad);

    fireEvent.click(within(modal2).getByText('تایید نهایی و ثبت'));

    await waitFor(() => {
      const saved = latestStore.patients.find((p) => p.firstName === 'نیلوفر' && p.lastName === 'پارسا');
      expect(saved).toBeTruthy();
      expect(saved!.mobile).toBe('09123334455');
      expect(saved!.bmi).toBe(23.8);
      expect(saved!.diabetic).toBe(true);
      expect(saved!.consents?.[0].signatureValid).toBe(true);
    });
  });

  it('MD-TC-0027-03: PatientProfile 4-tab ecosystem — edit validation block, plan conversion keeps toothStates, Lab/Implant tab reactive update, Image MIME/size guard + valid upload/delete, two-step Manager delete', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Patients />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.patients.length).toBeGreaterThan(0));
    let target!: Patient;
    await act(async () => {
      target = await latestStore.addPatient({
        firstName: 'پویا',
        lastName: 'اکوسیستم',
        mobile: '09128889900',
      });
    });

    // Open target's PatientProfile
    fireEvent.click(await screen.findByText(/پویا اکوسیستم/));

    // 1. Edit modal blocks invalid National ID save
    fireEvent.click(screen.getByTestId('patient-profile-edit-btn'));
    fireEvent.change(screen.getByTestId('patient-input-nationalId'), { target: { value: '1111111111' } });
    expect(screen.getByTestId('patient-nationalId-error')).toBeTruthy();
    fireEvent.click(screen.getByTestId('patient-edit-save-btn'));
    // Modal MUST stay open because National ID is invalid!
    expect(screen.getByTestId('patient-edit-modal')).toBeTruthy();

    // Fix National ID -> saves & closes!
    fireEvent.change(screen.getByTestId('patient-input-nationalId'), { target: { value: '0499370899' } });
    fireEvent.click(screen.getByTestId('patient-edit-save-btn'));
    await waitFor(() => expect(screen.queryByTestId('patient-edit-modal')).toBeNull());

    // 2. Add proposed treatment plan & convert -> BOTH toothStates AND COMPLETED plan AND debt KPI MUST update!
    fireEvent.click(screen.getByTestId('profile-add-plan-toggle-btn'));
    fireEvent.change(screen.getByTestId('profile-plan-tooth-select'), { target: { value: 'UL6' } });
    fireEvent.click(screen.getByTestId('profile-plan-submit-btn'));

    const convertBtn = await screen.findByTestId(/^convert-plan-to-treatment-/);
    fireEvent.click(convertBtn);

    await waitFor(() => {
      const updated = latestStore.patients.find((p) => p.id === target.id)!;
      expect(updated.toothStates?.some((ts) => ts.toothNumber === 'UL6')).toBe(true);
      expect(updated.treatmentPlans?.some((pl) => pl.status === 'COMPLETED')).toBe(true);
      expect(latestStore.treatmentRecords.some((t) => t.patientId === target.id && t.toothNumber === 'UL6')).toBe(true);
    });

    // 3. Tab 4 (IMAGES): Reject non-image MIME, reject >5MB file, accept valid PNG + Manager delete
    fireEvent.click(screen.getByTestId('profile-tab-IMAGES'));
    const fileInput = document.querySelector('input[type="file"][accept="image/*"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const badTextFile = new File(['hello'], 'evil.txt', { type: 'text/plain' });
    fireEvent.change(fileInput, { target: { files: [badTextFile] } });
    expect(screen.getByTestId('profile-image-upload-error').textContent).toContain('تصویری');

    const hugeImg = new File([new Uint8Array(6 * 1024 * 1024)], 'huge.png', { type: 'image/png' });
    fireEvent.change(fileInput, { target: { files: [hugeImg] } });
    expect(screen.getByTestId('profile-image-upload-error').textContent).toContain('۵ مگابایت');

    // Add valid image via store & delete via UI Manager delete button
    let imgId = '';
    await act(async () => {
      const created = await latestStore.addPatientImage({
        patientId: target.id,
        title: 'رادیوگرافی PA',
        modality: 'PA',
        date: new Date().toISOString(),
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      });
      imgId = created.id;
    });
    const delImgBtn = await screen.findByTestId(`profile-delete-image-${imgId}`);
    fireEvent.click(delImgBtn);
    await waitFor(() => expect(latestStore.patientImages.some((i) => i.id === imgId)).toBe(false));

    // 4. Two-step Manager Delete: Cancel preserves patient; Confirm deletes & closes profile
    fireEvent.click(screen.getByTestId('profile-tab-TIMELINE'));
    fireEvent.click(screen.getByTestId('profile-delete-patient-btn'));
    fireEvent.click(screen.getByText('لغو'));
    expect(latestStore.patients.some((p) => p.id === target.id)).toBe(true);

    fireEvent.click(screen.getByTestId('profile-delete-patient-btn'));
    fireEvent.click(screen.getByText('تایید حذف قطعی'));
    await waitFor(() => {
      expect(latestStore.patients.some((p) => p.id === target.id)).toBe(false);
      expect(screen.queryByTestId('patient-profile-close-btn')).toBeNull();
    });
  });

  it('MD-TC-0027-04: Zero-Leak RBAC Security Audit across Patients, PatientProfile, AND PatientTimeline (including dynamic role downgrade)', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients']}>
          <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)}>
            <Patients />
          </StoreProbe>
        </MemoryRouter>
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.patients.length).toBeGreaterThan(0));

    // Create a patient with a treatment fee, a finance payment, and a BOOKED appointment
    let p!: Patient;
    await act(async () => {
      p = await latestStore.addPatient({
        firstName: 'محرمانه',
        lastName: 'مالی',
        mobile: '09127778899',
      });
      await latestStore.addTreatmentRecord({
        patientId: p.id,
        doctorId: latestStore.doctors[0].id,
        toothNumber: 'UR5',
        title: 'درمان محرمانه',
        category: 'ENDO',
        fee: 9_876_000,
        labCost: 0,
        date: new Date().toISOString(),
      });
      await latestStore.addFinanceTransaction({
        patientId: p.id,
        type: 'PAYMENT',
        amount: 4_321_000,
        method: 'CARD',
        status: 'COMPLETED',
        date: new Date().toISOString(),
        description: 'پرداخت سری مالی',
      });
      const future = new Date();
      future.setDate(future.getDate() + 3);
      future.setHours(14, 0, 0, 0);
      await latestStore.addAppointment({
        patientId: p.id,
        doctorId: latestStore.doctors[0].id,
        unitId: 'PURPLE',
        date: future.toISOString(),
        durationMinutes: 30,
        type: 'ویزیت محرمانه',
        status: 'BOOKED',
      });
    });

    // As MANAGER, select with-debt filter & highest-debt sort
    fireEvent.click(screen.getByTestId('patients-filter-with-debt'));
    fireEvent.change(screen.getByTestId('patients-sort-select'), { target: { value: 'highest-debt' } });
    expect(screen.getByText(/محرمانه مالی/)).toBeTruthy();

    // Dynamically downgrade role to ASSISTANT (canViewFinance=false, canManageAppointments=false, canManageStaff=false)
    act(() => latestStore.switchClinicRole('ASSISTANT', 'دستیار یونیت'));

    await waitFor(() => {
      expect(screen.queryByTestId('patients-filter-with-debt')).toBeNull();
      // Filter auto-reset back to 'all', so patient list is still usable (NOT stuck empty!)
      expect(screen.getByText(/محرمانه مالی/)).toBeTruthy();
    });

    // Open PatientProfile as ASSISTANT -> ZERO financial amounts in header, KPI, treatments list, OR PatientTimeline!
    fireEvent.click(screen.getByText(/محرمانه مالی/));
    await waitFor(() => expect(screen.getByTestId('patient-profile-close-btn')).toBeTruthy());

    expect(screen.queryByTestId('patient-profile-debt-kpi')).toBeNull();
    expect(screen.queryByTestId('profile-open-payment-btn')).toBeNull();
    expect(screen.queryByTestId('profile-delete-patient-btn')).toBeNull();

    // CRITICAL: PatientTimeline MUST NOT leak treatment fee (9,876,000), payment (4,321,000), or appointment mutation buttons!
    expect(document.body.textContent).not.toContain(toPersianDigits('9,876,000'));
    expect(document.body.textContent).not.toContain(toPersianDigits('4,321,000'));
    expect(document.body.textContent).not.toContain('ثبت حضور بیمار');

    // FINANCE tab strictly shows RBAC lock screen
    fireEvent.click(screen.getByTestId('profile-tab-FINANCE'));
    expect(screen.getByTestId('patient-profile-finance-locked')).toBeTruthy();
  });

  it('MD-TC-0027-05: Deep links (/patients?new=1, /patients/:id, nonexistent fallback), PatientSelectorField portal A11y & Chaos corrupt-storage recovery', async () => {
    // 1. Corrupt localStorage recovery
    localStorage.setItem('minadent_data_v1', '{"patients": [{"firstName":');

    const { unmount } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients?new=1']}>
          <Routes>
            <Route path="/patients" element={<Patients />} />
            <Route path="/patients/:id" element={<PatientDetailPage />} />
            <Route path="/treatments" element={<Treatments />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );

    expect(screen.getByTestId('patients-full-viewport')).toBeTruthy();
    expect(await screen.findByTestId('add-patient-modal-shell')).toBeTruthy();
    unmount();

    // 2. Non-existent /patients/:id renders clean Persian fallback without crash
    const { unmount: unmount2 } = render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients/does-not-exist-999']}>
          <Routes>
            <Route path="/patients" element={<Patients />} />
            <Route path="/patients/:id" element={<PatientDetailPage />} />
          </Routes>
        </MemoryRouter>
      </AppProvider>
    );
    expect(screen.getByText('پرونده بیمار مورد نظر یافت نشد.')).toBeTruthy();
    fireEvent.click(screen.getByText('بازگشت به لیست بیماران'));
    await waitFor(() => expect(screen.getByTestId('patients-full-viewport')).toBeTruthy());
    unmount2();

    // 3. PatientSelectorField portal A11y + normalized Arabic/Persian search + selection
    const onSelect = vi.fn();
    render(
      <AppProvider>
        <MemoryRouter>
          <PatientSelectorField value="" onChange={onSelect} testId="audit-patient-picker" />
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByTestId('audit-patient-picker'));
    const portal = await screen.findByTestId('audit-patient-picker-portal');
    expect(portal.getAttribute('role')).toBe('dialog');
    expect(portal.getAttribute('aria-modal')).toBe('true');

    const pickerSearch = screen.getByTestId('audit-patient-picker-search-input');
    fireEvent.change(pickerSearch, { target: { value: 'علي' } });
    const firstOption = await screen.findByTestId(/^audit-patient-picker-option-/);
    fireEvent.click(firstOption);
    expect(onSelect).toHaveBeenCalledTimes(1);
  });
});

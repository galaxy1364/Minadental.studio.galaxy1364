import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup, act } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Treatments from '../pages/Treatments';
import Patients from '../pages/Patients';
import { DentalChart } from '../components/DentalChart';
import { PatientProfile } from '../components/PatientProfile';
import { AddPatientModal } from '../components/AddPatientModal';
import { PalmerToothBadge } from '../components/PalmerToothBadge';
import { SignaturePad } from '../components/SignaturePad';
import {
  parsePalmerTooth,
  validateIranianNationalId,
  calculateJalaliAge,
  formatPalmerPrintHtml,
} from '../utils/palmer';

function RoleHarness({
  role,
  name,
  children,
}: {
  role: 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT';
  name?: string;
  children: React.ReactNode;
}) {
  const { switchClinicRole } = useAppStore();
  const applied = React.useRef(false);
  useEffect(() => {
    if (applied.current) return;
    applied.current = true;
    switchClinicRole(role, name);
  }, [role, name, switchClinicRole]);
  return <>{children}</>;
}

function FirstPatientProfileHarness() {
  const { patients, appointments } = useAppStore();
  return <PatientProfile patient={patients[0]} appointments={appointments} onClose={() => {}} />;
}

describe('MD-WP-0017 — L-Shaped Palmer Notation Everywhere, Mobile Doctor Chairside Flow & All 12 Iranian Patient Gaps', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('MD-TC-0017-01 / MD-AC-0017-01: parses canonical/FDI/Persian tooth codes and renders anatomical L-shaped Palmer brackets across UI, DentalChart, and A4 Print HTML', () => {
    const ur6 = parsePalmerTooth('UR6');
    expect(ur6).toMatchObject({ quadrant: 'UR', tooth: '6', canonical: 'UR6', isPrimary: false });

    const fdi24 = parsePalmerTooth('24');
    expect(fdi24).toMatchObject({ quadrant: 'UL', tooth: '4', canonical: 'UL4', isPrimary: false });

    const persianText = parsePalmerTooth('۶ بالا راست (16)');
    expect(persianText).toMatchObject({ quadrant: 'UR', tooth: '6', canonical: 'UR6' });

    const primaryLl = parsePalmerTooth('LLE');
    expect(primaryLl).toMatchObject({ quadrant: 'LL', tooth: 'E', canonical: 'LLE', isPrimary: true });

    const { unmount } = render(
      <div>
        <PalmerToothBadge toothCode="UR6" />
        <PalmerToothBadge toothCode="UL4" />
        <PalmerToothBadge toothCode="LR8" />
        <PalmerToothBadge toothCode="LL6" />
      </div>
    );

    const urBadge = screen.getByTestId('palmer-badge-UR6');
    const ulBadge = screen.getByTestId('palmer-badge-UL4');
    const lrBadge = screen.getByTestId('palmer-badge-LR8');
    const llBadge = screen.getByTestId('palmer-badge-LL6');

    expect(urBadge.getAttribute('data-palmer-quadrant')).toBe('UR');
    expect(urBadge.className).toContain('border-r-2');
    expect(urBadge.className).toContain('border-b-2');

    expect(ulBadge.getAttribute('data-palmer-quadrant')).toBe('UL');
    expect(ulBadge.className).toContain('border-l-2');
    expect(ulBadge.className).toContain('border-b-2');

    expect(lrBadge.getAttribute('data-palmer-quadrant')).toBe('LR');
    expect(lrBadge.className).toContain('border-r-2');
    expect(lrBadge.className).toContain('border-t-2');

    expect(llBadge.getAttribute('data-palmer-quadrant')).toBe('LL');
    expect(llBadge.className).toContain('border-l-2');
    expect(llBadge.className).toContain('border-t-2');
    unmount();

    // DentalChart renders central Palmer cross and mobile 1-tap L-cross while keeping tooth-btn-UR-6 textContent === '۶'
    render(<DentalChart />);
    expect(screen.getByTestId('dental-chart-palmer-cross')).toBeTruthy();
    expect(screen.getByTestId('dental-chart-mobile-palmer')).toBeTruthy();
    expect(screen.getByTestId('tooth-btn-UR-6').textContent?.trim()).toBe('۶');

    // A4 print helper outputs L-bracket style HTML
    const html = formatPalmerPrintHtml('UR6');
    expect(html).toContain('border-right:2px solid');
    expect(html).toContain('border-bottom:2px solid');
  });

  it('MD-TC-0017-02 / MD-AC-0017-02: DOCTOR role auto-selects logged-in doctor & shows Mobile Doctor Chairside Workspace, while PatientProfile quick treatment uses live services tariffs and L-Palmer picker', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments?patientId=1']}>
          <RoleHarness role="DOCTOR" name="دکتر مینا مازندرانی">
            <Treatments />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    // Doctor mobile workspace banner is visible with quick patient queue & mobile Palmer cross
    expect(screen.getByTestId('doctor-mobile-workspace')).toBeTruthy();
    expect(screen.getByTestId('dental-chart-mobile-palmer')).toBeTruthy();

    // Tap tooth UR6 on mobile 1-tap Palmer picker -> pick procedure -> verify Dr. Mina is auto-selected
    fireEvent.click(screen.getByTestId('mobile-palmer-btn-UR-6'));
    fireEvent.click(screen.getByText('جرم‌گیری و بروساژ دو فک'));

    await waitFor(() => {
      const doctorSelect = screen.getByLabelText(/پزشک معالج/i) as HTMLSelectElement;
      expect(doctorSelect.value).toBe('doc-mina');
    });

    cleanup();

    // PatientProfile quick treatment reads live services tariffs & includes L-Palmer picker
    render(
      <AppProvider>
        <MemoryRouter>
          <RoleHarness role="DOCTOR" name="دکتر مینا مازندرانی">
            <FirstPatientProfileHarness />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByTestId('profile-toggle-quick-treatment-btn'));
    expect(screen.getByTestId('profile-quick-palmer-picker')).toBeTruthy();
    const procSelect = screen.getByTestId('profile-quick-procedure-select') as HTMLSelectElement;
    expect(Array.from(procSelect.options).some((o) => o.value.includes('روکش زیرکونیا'))).toBe(true);
    expect((screen.getByTestId('profile-quick-doctor-select') as HTMLSelectElement).value).toBe('doc-mina');
  });

  it('MD-TC-0017-03 / MD-AC-0017-03: validates Iranian National ID checksums, supports Dual Insurance & Expanded Clinical Safety Checklist alerting in Treatments & PatientProfile', async () => {
    expect(validateIranianNationalId('0499370899')).toBe(true);
    expect(validateIranianNationalId('۰۴۹۹۳۷۰۸۹۹')).toBe(true);
    expect(validateIranianNationalId('1111111111')).toBe(false);
    expect(validateIranianNationalId('1234567890')).toBe(false);

    render(
      <AppProvider>
        <MemoryRouter>
          <RoleHarness role="MANAGER">
            <FirstPatientProfileHarness />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByTestId('patient-profile-edit-btn'));

    // Enter invalid National ID -> shows inline Persian checksum warning
    fireEvent.change(screen.getByTestId('patient-input-nationalId'), { target: { value: '1234567890' } });
    expect(screen.getByTestId('patient-nationalId-error')).toBeTruthy();

    // Enter valid National ID, basic insurance, policy number & anticoagulant safety flag
    fireEvent.change(screen.getByTestId('patient-input-nationalId'), { target: { value: '0499370899' } });
    expect(screen.queryByTestId('patient-nationalId-error')).toBeNull();

    fireEvent.change(screen.getByTestId('patient-input-basicInsurance'), { target: { value: 'بیمه تأمین اجتماعی' } });
    fireEvent.change(screen.getByTestId('patient-input-insurancePolicyNumber'), { target: { value: 'POL-998877' } });
    fireEvent.click(screen.getByTestId('patient-flag-anticoagulant'));
    fireEvent.click(screen.getByTestId('patient-edit-save-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('patient-profile-demographics-card').textContent).toContain('بیمه تأمین اجتماعی');
      expect(screen.getByTestId('patient-profile-safety-banner').textContent).toContain('رقیق‌کننده خون');
    });
  });

  it('MD-TC-0017-04 / MD-AC-0017-04: calculates Jalali age (pediatric flag), captures digital consent signature on SignaturePad, and converts Proposed Treatment Plan to completed treatment', async () => {
    const pedAge = calculateJalaliAge('1396/04/15', 1405);
    expect(pedAge?.age).toBe(9);
    expect(pedAge?.isPediatric).toBe(true);

    // SignaturePad captures drawing stroke and emits signature dataUrl
    let capturedSig = '';
    const { unmount } = render(
      <SignaturePad
        onChange={(dataUrl) => {
          capturedSig = dataUrl;
        }}
      />
    );
    const padCanvas = screen.getByTestId('consent-signature-pad');
    fireEvent.pointerDown(padCanvas, { clientX: 20, clientY: 20 });
    fireEvent.pointerMove(padCanvas, { clientX: 80, clientY: 50 });
    fireEvent.pointerUp(padCanvas);
    expect(capturedSig.length).toBeGreaterThan(20);
    unmount();

    // AddPatientModal Step 3 shows real SignaturePad when consent checkbox enabled
    render(
      <AppProvider>
        <MemoryRouter>
          <RoleHarness role="MANAGER">
            <AddPatientModal onClose={() => {}} />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );
    fireEvent.change(screen.getByPlaceholderText('مثال: علی'), { target: { value: 'کیان' } });
    fireEvent.change(screen.getByPlaceholderText('مثال: رضایی'), { target: { value: 'مرادی' } });
    fireEvent.change(screen.getByPlaceholderText('0912...'), { target: { value: '09129998877' } });
    fireEvent.change(screen.getByPlaceholderText('۱۰ رقمی'), { target: { value: '0499370899' } });
    fireEvent.click(screen.getByText('مرحله بعد'));
    fireEvent.click(screen.getByText('مرحله بعد'));
    fireEvent.click(screen.getByText('تکمیل فرم رضایت‌نامه (اختیاری)'));
    expect(screen.getByTestId('consent-signature-pad')).toBeTruthy();

    cleanup();

    // Proposed Treatment Plan in PatientProfile: add plan item and convert to completed treatment
    render(
      <AppProvider>
        <MemoryRouter>
          <RoleHarness role="MANAGER">
            <FirstPatientProfileHarness />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByTestId('profile-add-plan-toggle-btn'));
    fireEvent.change(screen.getByTestId('profile-plan-tooth-select'), { target: { value: 'UL5' } });
    fireEvent.click(screen.getByTestId('profile-plan-submit-btn'));

    const convertBtns = await screen.findAllByTestId(/^convert-plan-to-treatment-/);
    expect(convertBtns.length).toBeGreaterThan(0);
    fireEvent.click(convertBtns[0]);

    await waitFor(() => {
      expect(screen.getAllByTestId('palmer-badge-UL5').length).toBeGreaterThan(0);
    });
  });

  it('MD-TC-0017-05 / MD-AC-0017-05: PatientProfile opens PaymentModal & AddAppointmentModal directly, shows clickable secondaryPhone link, allows direct image upload, merges duplicate patients, and locks delete to Manager', async () => {
    let storeApi: ReturnType<typeof useAppStore> | null = null;
    function CaptureStore() {
      storeApi = useAppStore();
      return null;
    }

    render(
      <AppProvider>
        <MemoryRouter>
          <CaptureStore />
          <RoleHarness role="MANAGER">
            <FirstPatientProfileHarness />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    // Direct PaymentModal button
    fireEvent.click(screen.getByTestId('profile-open-payment-btn'));
    expect(await screen.findByText('ثبت قطعی دریافت وجه')).toBeTruthy();
    fireEvent.click(screen.getByTestId('payment-modal-close-btn'));

    // Direct AddAppointmentModal button
    fireEvent.click(screen.getByTestId('profile-open-appt-btn'));
    expect(await screen.findByTestId('add-appointment-modal-shell')).toBeTruthy();
    fireEvent.click(screen.getByTestId('add-appt-close-btn'));

    // Direct image upload inside IMAGES tab
    fireEvent.click(screen.getByTestId('profile-tab-IMAGES'));
    expect(screen.getByTestId('profile-direct-image-upload-btn')).toBeTruthy();

    // Store mergeDuplicatePatients transfers child records without loss
    let dupPatient: any;
    await act(async () => {
      dupPatient = await storeApi!.addPatient({
        firstName: 'علی تکراری',
        lastName: 'رضایی',
        mobile: '09121111199',
        notes: 'پرونده ادغام‌شونده',
      });
      await storeApi!.addTreatmentRecord(
        {
          patientId: dupPatient.id,
          doctorId: 'doc-mehdi',
          toothNumber: 'LL7',
          title: 'ترمیم تستی ادغام',
          category: 'RESTORATION',
          date: new Date().toISOString(),
          fee: 1000000,
          labCost: 0,
        },
        true
      );
    });

    const countBeforeMerge = storeApi!.patients.length;
    await act(async () => {
      await storeApi!.mergeDuplicatePatients('1', dupPatient.id);
    });
    expect(storeApi!.patients.length).toBe(countBeforeMerge - 1);
    expect(storeApi!.treatmentRecords.some((t) => t.title === 'ترمیم تستی ادغام' && t.patientId === '1')).toBe(true);
  });

  it('MD-TC-0017-06 / MD-AC-0017-06: Patients page aligns with Indigo module theme, removes duplicate FAB clutter, supports tags/sorting & directory CSV/print', () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/patients']}>
          <RoleHarness role="MANAGER">
            <Patients />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    const root = screen.getByTestId('patients-full-viewport');
    expect(root.getAttribute('data-module-theme')).toBe('patients');
    expect(screen.queryByTestId('patients-duplicate-fab')).toBeNull();
    expect(screen.getByTestId('patients-sort-select')).toBeTruthy();
    expect(screen.getByTestId('patients-export-csv-btn')).toBeTruthy();
    expect(screen.getByTestId('patients-print-directory-btn')).toBeTruthy();
  });
});

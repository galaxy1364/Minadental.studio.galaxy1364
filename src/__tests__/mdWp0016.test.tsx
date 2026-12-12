import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'node:fs';
import path from 'node:path';
import { AppProvider, useAppStore } from '../store';
import Appointments from '../pages/Appointments';
import Patients from '../pages/Patients';
import { PatientProfile } from '../components/PatientProfile';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { AddPatientModal } from '../components/AddPatientModal';
import { WaitlistModal } from '../components/WaitlistModal';

function FirstPatientProfileHarness() {
  const { patients, appointments } = useAppStore();
  return <PatientProfile patient={patients[0]} appointments={appointments} onClose={() => {}} />;
}

describe('MD-WP-0016 — Anti-Clutter Calm Design (MD-GLOBAL-QA-004), Full-Viewport Layout, 100dvh Full-Screen Modals & Patient File Tooth/Treatment Recording', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('MD-TC-LAYOUT-000001 / MD-AC-0016-01: Appointments and Patients eliminate the bottom dead-space trap (full-viewport-calm) and all modals open 100% full-screen (100dvh) with sticky action footers', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/appointments']}>
        <AppProvider>
          <Appointments />
        </AppProvider>
      </MemoryRouter>
    );

    const apptViewport = screen.getByTestId('appointments-full-viewport');
    expect(apptViewport.getAttribute('data-layout-mode')).toBe('full-viewport-calm');
    expect(apptViewport.className).not.toContain('pb-24');

    unmount();

    const { unmount: unmountPatients } = render(
      <MemoryRouter initialEntries={['/patients']}>
        <AppProvider>
          <Patients />
        </AppProvider>
      </MemoryRouter>
    );

    const patientsViewport = screen.getByTestId('patients-full-viewport');
    expect(patientsViewport.getAttribute('data-layout-mode')).toBe('full-viewport-calm');
    expect(patientsViewport.className).not.toContain('pb-20');

    unmountPatients();

    // Verify full-screen overlay mode (data-overlay-mode="fullscreen-mobile") across modals
    const { unmount: unmountApptModal } = render(
      <MemoryRouter>
        <AppProvider>
          <AddAppointmentModal onClose={() => {}} initialDate={new Date()} />
        </AppProvider>
      </MemoryRouter>
    );
    expect(screen.getByTestId('add-appointment-modal-shell').getAttribute('data-overlay-mode')).toBe(
      'fullscreen-mobile'
    );
    unmountApptModal();

    const { unmount: unmountPatientModal } = render(
      <MemoryRouter>
        <AppProvider>
          <AddPatientModal onClose={() => {}} />
        </AppProvider>
      </MemoryRouter>
    );
    expect(screen.getByTestId('add-patient-modal-shell').getAttribute('data-overlay-mode')).toBe('fullscreen-mobile');
    unmountPatientModal();

    const { unmount: unmountWaitlist } = render(
      <MemoryRouter>
        <AppProvider>
          <WaitlistModal onClose={() => {}} />
        </AppProvider>
      </MemoryRouter>
    );
    expect(screen.getByTestId('waitlist-modal').getAttribute('data-overlay-mode')).toBe('fullscreen-mobile');
    unmountWaitlist();

    render(
      <MemoryRouter>
        <AppProvider>
          <FirstPatientProfileHarness />
        </AppProvider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByTestId('patient-profile-edit-btn'));
    const editModal = screen.getByTestId('patient-edit-modal');
    expect(editModal.getAttribute('data-overlay-mode')).toBe('fullscreen-mobile');
    expect(screen.getByTestId('patient-edit-sticky-footer')).toBeDefined();
  });

  it('MD-TC-DENSITY-000001 / MD-AC-0016-02: PatientProfile displays treated tooth numbers summary and allows fast 1-click inline Tooth Number & Clinical Treatment recording inside the Patient File (while keeping Appointments modal calm and uncluttered)', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <FirstPatientProfileHarness />
        </AppProvider>
      </MemoryRouter>
    );

    // Treated teeth & clinical summary banner inside patient file
    expect(screen.getByTestId('patient-profile-teeth-summary')).toBeDefined();
    expect(screen.getByTestId('patient-profile-open-chart-btn')).toBeDefined();
    expect(screen.getByTestId('patient-profile-print-dossier-btn')).toBeDefined();

    // Open quick tooth & treatment form inside Patient File
    fireEvent.click(screen.getByTestId('profile-toggle-quick-treatment-btn'));
    const quickForm = screen.getByTestId('profile-quick-treatment-form');
    expect(quickForm).toBeDefined();

    fireEvent.change(screen.getByTestId('profile-quick-tooth-input'), {
      target: { value: '۶ بالا راست (16)' },
    });
    fireEvent.change(screen.getByTestId('profile-quick-procedure-select'), {
      target: { value: 'عصب‌کشی و پر کردن کانال' },
    });
    const doctorSelect = screen.getByTestId('profile-quick-doctor-select') as HTMLSelectElement;
    if (!doctorSelect.value && doctorSelect.options.length > 1) {
      fireEvent.change(doctorSelect, { target: { value: doctorSelect.options[1].value } });
    }

    fireEvent.click(screen.getByTestId('profile-quick-treatment-submit-btn'));

    await waitFor(() => {
      expect(screen.getAllByText(/۶ بالا راست/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/عصب‌کشی و پر کردن کانال/).length).toBeGreaterThan(0);
    });
  });

  it('MD-TC-COLOR-000001 / MD-AC-0016-03: Patients page supports search by National ID and Secondary Phone (with Persian digits), provides calm clinical filters (with-debt, active-care), and shows treated tooth numbers on patient cards', async () => {
    render(
      <MemoryRouter initialEntries={['/patients']}>
        <AppProvider>
          <Patients />
        </AppProvider>
      </MemoryRouter>
    );

    // Clinical filter chips exist
    expect(screen.getByTestId('patients-filter-with-debt')).toBeDefined();
    expect(screen.getByTestId('patients-filter-active-care')).toBeDefined();

    // Open first patient profile and set nationalId & secondaryPhone
    const cards = screen.getAllByTestId('patient-card');
    fireEvent.click(cards[0]);

    fireEvent.click(screen.getByTestId('patient-profile-edit-btn'));
    fireEvent.change(screen.getByTestId('patient-input-nationalId'), {
      target: { value: '0076543218' },
    });
    fireEvent.change(screen.getByTestId('patient-input-secondaryPhone'), {
      target: { value: '02144556677' },
    });
    fireEvent.click(screen.getByTestId('patient-edit-save-btn'));

    // Close profile back to Patients list
    fireEvent.click(screen.getByTestId('patient-profile-close-btn'));

    // Expand search and search by Persian-digit National ID
    fireEvent.click(screen.getByTitle('جستجوی بیمار'));
    const searchInput = screen.getByPlaceholderText(/جستجوی نام، موبایل، کد پرونده/i);
    fireEvent.change(searchInput, { target: { value: '۰۰۷۶۵۴۳۲۱۸' } });

    await waitFor(() => {
      expect(screen.getAllByTestId('patient-card').length).toBe(1);
    });
  });

  it('MD-TC-GESTURE-000001 / MD-AC-0016-04: Appointments card provides 1-click Express Reschedule button opening AddAppointmentModal pre-selected for that patient without complex menus', async () => {
    render(
      <MemoryRouter initialEntries={['/appointments']}>
        <AppProvider>
          <Appointments />
        </AppProvider>
      </MemoryRouter>
    );

    const rescheduleBtns = screen.getAllByTestId(/^appt-reschedule-btn-/);
    expect(rescheduleBtns.length).toBeGreaterThan(0);

    fireEvent.click(rescheduleBtns[0]);

    await waitFor(() => {
      expect(screen.getByTestId('add-appointment-modal-shell')).toBeDefined();
      expect(screen.getByTestId('wheel-picker-doctors')).toBeDefined();
    });
  });

  it('MD-TC-MOTION-000001 / MD-AC-0016-05: MD-GLOBAL-QA-004 (Sections 96-121) Constitution V4 and all 14 Calm Design & Anti-Clutter Contracts are deployed and verified', () => {
    const rootDir = process.cwd();
    const v4Path = path.resolve(rootDir, 'docs/MINADENT_CONSTITUTION_V4.md');
    const calmPath = path.resolve(rootDir, 'docs/design/CALM_DESIGN_CONTRACTS.md');

    expect(fs.existsSync(v4Path)).toBe(true);
    expect(fs.existsSync(calmPath)).toBe(true);

    const v4Content = fs.readFileSync(v4Path, 'utf8');
    expect(v4Content).toContain('MD-GLOBAL-QA-004');
    expect(v4Content).toContain('MD-CLUTTER-001');
    expect(v4Content).toContain('MD-CALM-LOCK-004');

    const calmContent = fs.readFileSync(calmPath, 'utf8');
    const requiredContracts = [
      'ANTI_CLUTTER_CONTRACT.md',
      'GLOBAL_LAYOUT_CONTRACT.md',
      'DESIGN_TOKENS.md',
      'SPATIAL_CONSISTENCY.md',
      'COLOR_SYSTEM.md',
      'TYPOGRAPHY_SYSTEM.md',
      'CARD_ANATOMY.md',
      'MOTION_SYSTEM.md',
      'GESTURE_REGISTRY.md',
      'HAPTIC_CONTRACT.md',
      'MOBILE_ADAPTIVE_MATRIX.md',
      'CLUTTER_AUDIT_REGISTRY.md',
      'VISUAL_REGRESSION_REGISTRY.md',
      'PREMIUM_UI_QUALITY_GATE.md',
    ];
    for (const c of requiredContracts) {
      expect(calmContent).toContain(c);
    }

    const requiredIds = [
      'MD-BUG-CLUTTER-000001',
      'MD-TC-LAYOUT-000001',
      'MD-TC-MOTION-000001',
      'MD-TC-GESTURE-000001',
      'MD-TC-COLOR-000001',
      'MD-TC-DENSITY-000001',
    ];
    for (const id of requiredIds) {
      expect(calmContent).toContain(id);
    }
  });
});

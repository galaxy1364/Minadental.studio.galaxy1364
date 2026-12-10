import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Lab from '../pages/Lab';
import Implants from '../pages/Implants';
import Patients from '../pages/Patients';
import { PatientProfile } from '../components/PatientProfile';

function RoleSetter({ role, children }: { role: 'MANAGER' | 'ASSISTANT' | 'SECRETARY' | 'DOCTOR'; children: React.ReactNode }) {
  const { switchClinicRole } = useAppStore();
  const appliedRef = React.useRef(false);
  React.useEffect(() => {
    if (appliedRef.current) return;
    appliedRef.current = true;
    switchClinicRole(role);
  }, [role, switchClinicRole]);
  return <>{children}</>;
}

function seedClinicStateWithLabImplantAndTreatments() {
  const nowIso = new Date().toISOString();
  const futureIso = new Date(Date.now() + 5 * 86400000).toISOString();
  const state = {
    patients: [
      {
        id: 'p1',
        firstName: 'سارا',
        lastName: 'محمدی',
        mobile: '09121112233',
        fileNumber: '1001',
        allergies: 'پنی‌سیلین',
        diabetic: false,
        bloodPressure: false,
        createdAt: nowIso,
      },
    ],
    doctors: [
      {
        id: 'd1',
        name: 'دکتر مهدی امیری',
        specialty: 'جراح و دندانپزشک',
        phone: '09120000000',
        commissionRate: 50,
        shareFormula: 'HALF_AFTER_LAB',
      },
    ],
    appointments: [
      {
        id: 'a1',
        patientId: 'p1',
        doctorId: 'd1',
        unitId: 'BLUE',
        date: nowIso,
        duration: 45,
        type: 'پروتز و ایمپلنت',
        status: 'SCHEDULED',
        trackingCode: 'APT-10010001',
      },
    ],
    treatmentRecords: [
      {
        id: 'tr1',
        patientId: 'p1',
        doctorId: 'd1',
        date: nowIso,
        toothNumber: 'UR6',
        category: 'پروتز ثابت',
        title: 'روکش زیرکونیا',
        fee: 8500000,
        discount: 500000,
        doctorShare: 3500000,
        status: 'COMPLETED',
        trackingCode: 'TRT-10010001',
      },
    ],
    financeTransactions: [
      {
        id: 'tx1',
        patientId: 'p1',
        date: nowIso,
        amount: 3000000,
        type: 'PAYMENT',
        method: 'CARD',
        description: 'پیش‌پرداخت پروتز',
        trackingCode: 'PAY-10010001',
      },
    ],
    cheques: [],
    installmentPlans: [],
    labOrders: [
      {
        id: 'lab1',
        patientId: 'p1',
        doctorId: 'd1',
        toothNumber: 'UR6',
        labName: 'لابراتوار نجداکی (Najdaki)',
        labPhone: '02122334455',
        type: 'FIXED',
        sentDate: nowIso,
        expectedDate: futureIso,
        cost: 2500000,
        status: 'SENT',
        notes: 'رنگ A2 زیرکونیا',
        trackingCode: 'LAB-10010001',
      },
    ],
    implantCases: [
      {
        id: 'imp1',
        patientId: 'p1',
        doctorId: 'd1',
        toothNumber: 'UL4',
        brand: 'Straumann',
        model: 'BLX 4.1 x 10mm',
        stage: 'IMPRESSION',
        surgeryDate: nowIso,
        nextStageDate: futureIso,
        notes: 'فیکسچر با گشتاور ۳۵ نیوتن',
        trackingCode: 'IMP-10010001',
      },
    ],
    customReminders: [],
  };
  localStorage.setItem('minadent_state', JSON.stringify(state));
}

describe('MD-WP-0010 — Interactive Lab & Implant Pipelines, Collapsible Patient Cards, Live Care Pipeline & Profile Finance RBAC', () => {
  beforeEach(() => {
    localStorage.clear();
    seedClinicStateWithLabImplantAndTreatments();
  });

  it('MD-TC-0010-01 / MD-AC-0010-01: Lab renders 5-stage interactive pipeline stepper, collapsible card toggle, 1-click follow-up reminder, and SLA Reminder Settings tab', async () => {
    render(
      <MemoryRouter initialEntries={['/lab']}>
        <AppProvider>
          <Lab />
        </AppProvider>
      </MemoryRouter>
    );

    const stepper = screen.getByTestId('lab-pipeline-stepper-lab1');
    expect(stepper).toBeTruthy();

    // Advance order directly to QC via interactive pipeline stepper button
    const qcStepBtn = screen.getByTestId('lab-step-btn-lab1-QC');
    fireEvent.click(qcStepBtn);

    await waitFor(() => {
      expect(qcStepBtn.getAttribute('data-active')).toBe('true');
    });

    // Collapsible card details toggle works
    const collapseBtn = screen.getByTestId('lab-card-collapse-btn-lab1');
    fireEvent.click(collapseBtn);
    expect(screen.queryByTestId('lab-card-details-lab1')).toBeNull();
    fireEvent.click(collapseBtn);
    expect(screen.getByTestId('lab-card-details-lab1')).toBeTruthy();

    // 1-click follow-up reminder creation
    const reminderBtn = screen.getByTestId('lab-create-reminder-btn-lab1');
    fireEvent.click(reminderBtn);
    await waitFor(() => {
      expect(screen.getByTestId('lab-reminder-confirmed-lab1')).toBeTruthy();
    });

    // SLA & Reminder Settings chip tab
    const settingsTab = screen.getByTestId('lab-tab-settings');
    fireEvent.click(settingsTab);
    expect(screen.getByTestId('lab-sla-settings-panel')).toBeTruthy();
    expect(screen.getByTestId('lab-print-report-btn')).toBeTruthy();
  });

  it('MD-TC-0010-02 / MD-AC-0010-02: Implants renders progress bar, collapsible card toggle, 1-click stage reminder scheduler, and 1-click linked Lab Crown order creation', async () => {
    render(
      <MemoryRouter initialEntries={['/implants']}>
        <AppProvider>
          <Implants />
        </AppProvider>
      </MemoryRouter>
    );

    const progressBar = screen.getByTestId('implant-progress-bar-imp1');
    expect(progressBar).toBeTruthy();
    expect(progressBar.textContent).toContain('۳ از ۶');

    // Collapsible card toggle
    const collapseBtn = screen.getByTestId('implant-card-collapse-btn-imp1');
    fireEvent.click(collapseBtn);
    expect(screen.queryByTestId('implant-card-details-imp1')).toBeNull();
    fireEvent.click(collapseBtn);
    expect(screen.getByTestId('implant-card-details-imp1')).toBeTruthy();

    // 1-click stage reminder scheduler
    const reminderBtn = screen.getByTestId('implant-schedule-reminder-btn-imp1');
    fireEvent.click(reminderBtn);
    await waitFor(() => {
      expect(screen.getByTestId('implant-reminder-confirmed-imp1')).toBeTruthy();
    });

    // 1-click linked Lab Crown order creation from Implant card
    const createLabBtn = screen.getByTestId('implant-create-lab-order-btn-imp1');
    fireEvent.click(createLabBtn);

    await waitFor(() => {
      expect(screen.getByTestId('implant-lab-order-linked-imp1')).toBeTruthy();
    });

    // Settings chip tab & print button
    fireEvent.click(screen.getByTestId('implant-tab-settings'));
    expect(screen.getByTestId('implant-protocol-settings-panel')).toBeTruthy();
    expect(screen.getByTestId('implant-print-report-btn')).toBeTruthy();
  });

  it('MD-TC-0010-03 / MD-AC-0010-03: Patients list renders live care pipeline strip on patient card and expands collapsible inline clinical/financial summary', async () => {
    render(
      <MemoryRouter initialEntries={['/patients']}>
        <AppProvider>
          <RoleSetter role="MANAGER">
            <Patients />
          </RoleSetter>
        </AppProvider>
      </MemoryRouter>
    );

    const pipelineStrip = screen.getByTestId('patient-card-pipeline-p1');
    expect(pipelineStrip).toBeTruthy();
    expect(pipelineStrip.textContent).toContain('لابراتوار');
    expect(pipelineStrip.textContent).toContain('ایمپلنت');

    // Expand inline collapsible summary on patient card without opening full modal
    const expandBtn = screen.getByTestId('patient-card-expand-btn-p1');
    fireEvent.click(expandBtn);

    const expandedBox = screen.getByTestId('patient-card-expanded-p1');
    expect(expandedBox).toBeTruthy();
    expect(expandedBox.textContent).toContain('روکش زیرکونیا');
    expect(expandedBox.textContent).toContain('UR6');
    expect(expandedBox.textContent).toContain('دکتر مهدی امیری');
    expect(screen.getByTestId('patient-card-debt-badge-p1')).toBeTruthy();
  });

  it('MD-TC-0010-04 / MD-AC-0010-04: PatientProfile renders live end-to-end care pipeline banner and supports reactive Lab & Implant stage updates in LAB_IMPLANT tab', async () => {
    function Harness() {
      const { patients, appointments } = useAppStore();
      return <PatientProfile patient={patients[0]} appointments={appointments} onClose={() => {}} />;
    }

    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER">
            <Harness />
          </RoleSetter>
        </AppProvider>
      </MemoryRouter>
    );

    const livePipeline = screen.getByTestId('patient-profile-live-pipeline');
    expect(livePipeline).toBeTruthy();
    expect(livePipeline.textContent).toContain('روکش زیرکونیا');
    expect(livePipeline.textContent).toContain('UR6');
    expect(livePipeline.textContent).toContain('UL4');

    // Switch to LAB_IMPLANT tab and reactively update Lab order & Implant stage
    fireEvent.click(screen.getByTestId('profile-tab-LAB_IMPLANT'));

    const labSelect = screen.getByTestId('profile-lab-status-select-lab1') as HTMLSelectElement;
    fireEvent.change(labSelect, { target: { value: 'RECEIVED' } });
    expect(labSelect.value).toBe('RECEIVED');

    const impSelect = screen.getByTestId('profile-implant-stage-select-imp1') as HTMLSelectElement;
    fireEvent.change(impSelect, { target: { value: 'ABUTMENT' } });
    expect(impSelect.value).toBe('ABUTMENT');
  });

  it('MD-TC-0010-05 / MD-AC-0010-05: Non-finance role (ASSISTANT) cannot see patient debt or financial transactions in Patients card or PatientProfile', async () => {
    function ProfileHarness() {
      const { patients, appointments } = useAppStore();
      return (
        <div>
          <Patients />
          <PatientProfile patient={patients[0]} appointments={appointments} onClose={() => {}} />
        </div>
      );
    }

    render(
      <MemoryRouter initialEntries={['/patients']}>
        <AppProvider>
          <RoleSetter role="ASSISTANT">
            <ProfileHarness />
          </RoleSetter>
        </AppProvider>
      </MemoryRouter>
    );

    // Expand patient card as ASSISTANT -> no debt badge
    fireEvent.click(screen.getByTestId('patient-card-expand-btn-p1'));
    expect(screen.queryByTestId('patient-card-debt-badge-p1')).toBeNull();

    // In PatientProfile -> no debt KPI and FINANCE tab shows RBAC lock
    expect(screen.queryByTestId('patient-profile-debt-kpi')).toBeNull();
    fireEvent.click(screen.getByTestId('profile-tab-FINANCE'));
    expect(screen.getByTestId('patient-profile-finance-locked')).toBeTruthy();
  });
});

import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import fs from 'fs';
import path from 'path';
import { AppProvider, useAppStore } from '../store';
import Treatments from '../pages/Treatments';
import Appointments from '../pages/Appointments';
import { DentalChart } from '../components/DentalChart';

function RoleSetter({ role }: { role: 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT' | 'LAB' | 'INVENTORY' }) {
  const { switchClinicRole } = useAppStore();
  const applied = React.useRef(false);
  React.useEffect(() => {
    if (applied.current) return;
    applied.current = true;
    switchClinicRole(role);
  }, [role, switchClinicRole]);
  return null;
}

describe('MD-WP-0009 — 2026 Interactive Palmer Chart, 3-Click Chairside Flow, Multi-Chair Day/Week Timeline & Extension 002 Governance', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('MD-TC-0009-01 / MD-AC-0009-01: DentalChart displays live Clinical Arch Status Summary and per-tooth history data attributes while preserving exact tooth labels', () => {
    render(
      <DentalChart
        toothStates={[
          {
            toothNumber: 'UR6',
            status: 'ROOT_CANAL',
            surfaces: { mesial: false, distal: false, occlusal: true, buccal: false, lingual: false },
          },
          {
            toothNumber: 'UL4',
            status: 'CROWN',
            surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false },
          },
          {
            toothNumber: 'LR6',
            status: 'IMPLANT',
            surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false },
          },
        ]}
        toothTreatmentCounts={{ UR6: 2, UL4: 1 }}
      />
    );

    const summary = screen.getByTestId('dental-chart-summary');
    expect(summary).toBeTruthy();
    expect(summary.textContent).toContain('عصب‌کشی');
    expect(summary.textContent).toContain('روکش');
    expect(summary.textContent).toContain('ایمپلنت');

    const ur6Btn = screen.getByTestId('tooth-btn-UR-6');
    expect(ur6Btn.getAttribute('data-has-history')).toBe('true');
    // Must preserve exact single-digit Persian label so legacy selectors never regress
    expect(ur6Btn.textContent?.trim()).toBe('۶');
  });

  it('MD-TC-0009-02 / MD-AC-0009-02: Treatments renders Per-Tooth Clinical History and supports 3-Click Chairside Fast Mode straight to Preview', async () => {
    localStorage.setItem(
      'minadent_state',
      JSON.stringify({
        treatmentRecords: [
          {
            id: 'trt-seed-ur6-wp9',
            patientId: '1',
            doctorId: 'doc-mehdi',
            toothNumber: 'UR6',
            title: 'عصب‌کشی ۳ کانال مولر',
            category: 'ENDO',
            date: new Date().toISOString(),
            fee: 5500000,
            labCost: 0,
            calculatedDoctorShare: 5500000,
            trackingCode: 'TRT-UR6WP09',
          },
        ],
      })
    );

    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/treatments?patientId=1']}>
          <Treatments />
        </MemoryRouter>
      </AppProvider>
    );

    // Toggle 3-Click Chairside Fast Mode
    const fastModeBtn = screen.getByTestId('treatments-chairside-mode-toggle');
    fireEvent.click(fastModeBtn);

    // Fast procedure bar appears
    const fastBar = screen.getByTestId('treatments-fast-procedures');
    expect(fastBar).toBeTruthy();

    // Click 1: select quick procedure "جرم‌گیری و بروساژ دو فک"
    fireEvent.click(screen.getByTestId('fast-proc-btn-0'));

    // Click 2: click tooth UR6 on Palmer chart -> jumps directly to PREVIEW with tooth UR6 & title set!
    fireEvent.click(screen.getByTestId('tooth-btn-UR-6'));

    await waitFor(() => {
      expect(screen.getByText('پیش‌نمایش و جزئیات نهایی')).toBeTruthy();
    });

    // Go back to TREATMENT_DETAILS -> Per-Tooth Clinical History shows prior UR6 treatment!
    fireEvent.click(screen.getByText('بازگشت'));
    await waitFor(() => {
      const historyBox = screen.getByTestId('treatments-tooth-history');
      expect(historyBox).toBeTruthy();
      expect(historyBox.textContent).toContain('عصب‌کشی ۳ کانال مولر');
    });
  });

  it('MD-TC-0009-03 / MD-AC-0009-03: Appointments provides Multi-Unit Day Timeline with empty-slot 1-click booking pre-filling chair and time', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <Appointments />
        </MemoryRouter>
      </AppProvider>
    );

    // Switch to Day Timeline view
    const timelineBtn = screen.getByTestId('appointments-view-timeline');
    fireEvent.click(timelineBtn);

    const timelineGrid = screen.getByTestId('appointments-day-timeline');
    expect(timelineGrid).toBeTruthy();
    expect(timelineGrid.textContent).toContain('یونیت آبی');
    expect(timelineGrid.textContent).toContain('یونیت زرد');
    expect(timelineGrid.textContent).toContain('یونیت بنفش');

    // Click an empty slot on PURPLE chair at 15:00 -> opens AddAppointmentModal with chair & time pre-filled
    const emptySlot = screen.getByTestId('timeline-slot-PURPLE-15');
    fireEvent.click(emptySlot);

    await waitFor(() => {
      expect(screen.getByText('ثبت نوبت جدید')).toBeTruthy();
      expect(screen.getByTestId('modal-prefilled-slot-banner').textContent).toContain('یونیت بنفش');
    });
  });

  it('MD-TC-0009-04 / MD-AC-0009-04: Appointments provides 7-Day Jalali Week View, Doctor Filter, and enforces canManageAppointments RBAC in UNIT view', async () => {
    render(
      <AppProvider>
        <MemoryRouter initialEntries={['/appointments']}>
          <RoleSetter role="ASSISTANT" />
          <Appointments />
        </MemoryRouter>
      </AppProvider>
    );

    // Doctor filter exists and filters cleanly
    const doctorFilter = screen.getByTestId('appointments-doctor-filter') as HTMLSelectElement;
    expect(doctorFilter).toBeTruthy();
    expect(doctorFilter.options.length).toBeGreaterThan(1);

    // Week view renders 7 Jalali day cards
    fireEvent.click(screen.getByTestId('appointments-view-week'));
    const weekGrid = screen.getByTestId('appointments-week-timeline');
    expect(weekGrid).toBeTruthy();
    expect(screen.getAllByTestId(/^week-day-card-/).length).toBe(7);

    // Switch to UNIT view as ASSISTANT -> must NOT expose PENDING_PAYMENT/COMPLETED/CANCELLED status options
    fireEvent.click(screen.getByTestId('appointments-view-unit'));
    await waitFor(() => {
      const selects = screen.queryAllByTestId(/^unit-status-select-/);
      for (const sel of selects) {
        const optionValues = Array.from((sel as HTMLSelectElement).options).map((o) => o.value);
        expect(optionValues).not.toContain('PENDING_PAYMENT');
        expect(optionValues).not.toContain('COMPLETED');
        expect(optionValues).not.toContain('CANCELLED');
      }
    });
  });

  it('MD-TC-0009-05 / MD-AC-0009-05: Extension 002 Multiplatform Governance files, AGENTS.md, CI workflow, and RELEASE_MANIFEST.json exist and are valid', () => {
    const root = process.cwd();
    const requiredDocs = [
      'docs/MINADENT_CONSTITUTION_V2.md',
      'AGENTS.md',
      'docs/engineering/GOVERNANCE_SUITE.md',
      'RELEASE_MANIFEST.json',
      '.github/workflows/quality-gate.yml',
    ];

    for (const rel of requiredDocs) {
      expect(fs.existsSync(path.join(root, rel)), `Missing required governance artifact: ${rel}`).toBe(true);
    }

    const manifest = JSON.parse(fs.readFileSync(path.join(root, 'RELEASE_MANIFEST.json'), 'utf8'));
    expect(manifest.releaseTrainId).toMatch(/^MD-RT-/);
    expect(manifest.appVersion).toBeTruthy();
    expect(manifest.platforms?.pwa?.status).toBe('READY');
    expect(manifest.platforms?.androidApk?.status).toBe('BLOCKED_NO_ANDROID_SDK_IN_SANDBOX');
    expect(manifest.platforms?.iosIpa?.status).toBe('BLOCKED_NO_MACOS_XCODE_IN_SANDBOX');
    expect(manifest.releaseLock).toBe('NO PUSH — NO MERGE — NO RELEASE — NO DEPLOY');
  });
});

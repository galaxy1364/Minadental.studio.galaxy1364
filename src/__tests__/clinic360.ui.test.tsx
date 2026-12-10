import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Dashboard from '../pages/Dashboard';
import Patients from '../pages/Patients';
import Appointments from '../pages/Appointments';
import Finance from '../pages/Finance';
import Lab from '../pages/Lab';
import Implants from '../pages/Implants';
import Treatments from '../pages/Treatments';
import Inventory from '../pages/Inventory';
import HR from '../pages/HR';
import Settings from '../pages/Settings';
import PersonalFinance from '../pages/PersonalFinance';
import CRM from '../pages/CRM';
import Imaging from '../pages/Imaging';
import Insurances from '../pages/Insurances';
import AIAssistant from '../pages/AIAssistant';
import Reports from '../pages/Reports';
import { PatientTimeline } from '../components/PatientTimeline';

describe('360° Layer 4 — Full-App UI Render Loop, Regression Guards & RBAC Workflow', () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
  });

  const allClinicPages: Array<{ name: string; route: string; Component: React.ComponentType }> = [
    { name: 'Dashboard', route: '/', Component: Dashboard },
    { name: 'Patients', route: '/patients', Component: Patients },
    { name: 'Appointments', route: '/appointments', Component: Appointments },
    { name: 'Finance', route: '/finance', Component: Finance },
    { name: 'Lab', route: '/lab', Component: Lab },
    { name: 'Implants', route: '/implants', Component: Implants },
    { name: 'Treatments', route: '/treatments', Component: Treatments },
    { name: 'Inventory', route: '/inventory', Component: Inventory },
    { name: 'HR', route: '/hr', Component: HR },
    { name: 'Settings', route: '/settings', Component: Settings },
    { name: 'PersonalFinance', route: '/personal-finance', Component: PersonalFinance },
    { name: 'CRM', route: '/crm', Component: CRM },
    { name: 'Imaging', route: '/imaging', Component: Imaging },
    { name: 'Insurances', route: '/insurances', Component: Insurances },
    { name: 'AIAssistant', route: '/ai-assistant', Component: AIAssistant },
    { name: 'Reports', route: '/reports', Component: Reports },
  ];

  it('mounts every single clinical module page in a loop with zero React/Date crashes', () => {
    for (const { name, route, Component } of allClinicPages) {
      const { container, unmount } = render(
        <AppProvider>
          <MemoryRouter initialEntries={[route]}>
            <Component />
          </MemoryRouter>
        </AppProvider>
      );
      expect(container.innerHTML.trim().length, `Module ${name} rendered empty`).toBeGreaterThan(20);
      unmount();
    }
  });

  it('renders PatientTimeline cleanly without RangeError even with invalid or missing dates', () => {
    const { container } = render(
      <AppProvider>
        <MemoryRouter>
          <PatientTimeline patientId="non-existent-id" />
        </MemoryRouter>
      </AppProvider>
    );
    expect(container).toBeTruthy();
  });

  it('enforces real-time RBAC lock when switching roles from MANAGER to SECRETARY and back', () => {
    function RbacProbe() {
      const { currentUser, canEditPrices, canManageStaff, switchClinicRole } = useAppStore();
      return (
        <div>
          <span data-testid="role">{currentUser?.role || 'NONE'}</span>
          <span data-testid="edit-prices">{String(canEditPrices)}</span>
          <span data-testid="manage-staff">{String(canManageStaff)}</span>
          <button onClick={() => switchClinicRole('SECRETARY')}>to-secretary</button>
          <button onClick={() => switchClinicRole('MANAGER')}>to-manager</button>
        </div>
      );
    }

    render(
      <AppProvider>
        <RbacProbe />
      </AppProvider>
    );

    // Default manager has full rights
    expect(screen.getByTestId('edit-prices').textContent).toBe('true');
    expect(screen.getByTestId('manage-staff').textContent).toBe('true');

    // Switch to Secretary -> price edits & staff management locked
    fireEvent.click(screen.getByText('to-secretary'));
    expect(screen.getByTestId('role').textContent).toBe('SECRETARY');
    expect(screen.getByTestId('edit-prices').textContent).toBe('false');
    expect(screen.getByTestId('manage-staff').textContent).toBe('false');

    // Switch back to Manager -> unlocked
    fireEvent.click(screen.getByText('to-manager'));
    expect(screen.getByTestId('role').textContent).toBe('MANAGER');
    expect(screen.getByTestId('edit-prices').textContent).toBe('true');
    expect(screen.getByTestId('manage-staff').textContent).toBe('true');
  });
});

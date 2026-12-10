import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import Dashboard from '../pages/Dashboard';
import { BottomDock } from '../components/layout/BottomDock';
import type { Role } from '../types';

function RoleSetter({ role }: { role: Role }) {
  const { switchClinicRole, currentUser } = useAppStore();
  useEffect(() => {
    if (currentUser?.role !== role) {
      switchClinicRole(
        role,
        role === 'ASSISTANT' ? 'دستیار تست' : role === 'SECRETARY' ? 'منشی تست' : 'دکتر مهدی امیری'
      );
    }
  }, [role, currentUser?.role, switchClinicRole]);
  return null;
}

describe('MD-WP-0012 — Zero-Scroll Compact Neo-Banking Mobile Dashboard, Non-Overlapping 7-Day Jalali Flex Scroller & Icon-Clear Dock Badges', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('MD-TC-0012-01 / MD-AC-0012-01: 7-Day Jalali Scroller uses horizontal flex-nowrap strip (never grid-cols-7) to prevent day button overlap on mobile viewports', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    const scroller = await screen.findByTestId('dashboard-jalali-scroller');
    expect(scroller.className).toContain('flex');
    expect(scroller.className).toContain('overflow-x-auto');
    expect(scroller.className).not.toContain('grid-cols-7');

    const day0 = screen.getByTestId('dashboard-scroller-day-0');
    expect(day0.className).toContain('shrink-0');
  });

  it('MD-TC-0012-02 / MD-AC-0012-02: Quick Actions render in a single non-wrapping horizontal strip and Caller-ID bar uses a compact single-row layout when idle', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    const quickActions = await screen.findByTestId('dashboard-quick-actions');
    expect(quickActions.className).toContain('flex-nowrap');
    expect(quickActions.className).toContain('overflow-x-auto');

    const callerBar = screen.getByTestId('dashboard-caller-id-bar');
    expect(callerBar.getAttribute('data-compact-row')).toBe('true');
  });

  it('MD-TC-0012-03 / MD-AC-0012-03: QBank Curved Tactile Module Grid uses compact horizontal tile geometry (flex-row) to fit all modules in minimal vertical space', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    const apptTile = await screen.findByTestId('dashboard-qbank-tile-appointments');
    expect(apptTile.className).toContain('qbank-tile');
    expect(apptTile.className).toContain('tactile-key');
    expect(apptTile.getAttribute('data-tile-density')).toBe('compact-horizontal');
  });

  it('MD-TC-0012-04 / MD-AC-0012-04: Operatory chair grid uses 3-column mobile strip (grid-cols-3) and Patient Pipeline uses horizontal snap strip on mobile to eliminate 10-page vertical stacking', async () => {
    render(
      <MemoryRouter>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <Dashboard />
        </AppProvider>
      </MemoryRouter>
    );

    const operatoryBody = await screen.findByTestId('dashboard-operatory-cards-body');
    expect(operatoryBody.className).toContain('grid-cols-3');

    const pipelineBody = screen.getByTestId('dashboard-pipeline-cards-body');
    expect(pipelineBody.className).toContain('overflow-x-auto');
    expect(pipelineBody.className).toContain('md:grid-cols-3');
  });

  it('MD-TC-0012-05 / MD-AC-0012-05: BottomDock notification badges use icon-clear corner positioning with ring separation so numbers never overlap module icons', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <BottomDock />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const apptBadge = screen.getByTestId('dock-badge-appointments');
      expect(apptBadge.getAttribute('data-badge-placement')).toBe('corner-clear');
      expect(apptBadge.className).toContain('ring-2');
    });
  });
});

import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import { BottomDock } from '../components/layout/BottomDock';
import { RemindersManager } from '../components/finance/RemindersManager';
import { NotificationsPopover } from '../components/NotificationsPopover';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { PaymentModal } from '../components/PaymentModal';
import Settings from '../pages/Settings';
import Lab from '../pages/Lab';
import Implants from '../pages/Implants';
import Inventory from '../pages/Inventory';
import { MODULE_THEMES } from '../config/moduleThemes';
import { buildLiveReminders, isFinancialReminderItem } from '../utils/financeEngine';
import {
  isWithinQuietHours,
  dispatchSmartPhoneNotifications,
  sendTestPhoneNotification,
} from '../utils/phoneNotifications';
import type {
  Appointment,
  ImplantLifecycle,
  InventoryItem,
  LabOrder,
  Patient,
  PersonalFinanceItem,
  ReminderSettings,
  Role,
  TreatmentRecord,
} from '../types';

function RoleSetter({ role }: { role: Role }) {
  const { switchClinicRole, currentUser } = useAppStore();
  useEffect(() => {
    if (currentUser?.role !== role) {
      switchClinicRole(
        role,
        role === 'ASSISTANT' ? 'دستیار کلینیک' : role === 'SECRETARY' ? 'منشی کلینیک' : 'دکتر مهدی امیری'
      );
    }
  }, [role, currentUser?.role, switchClinicRole]);
  return null;
}

const baseSettings: ReminderSettings = {
  chequeDaysBefore: 3,
  installmentDaysBefore: 3,
  guaranteeReviewDaysBefore: 7,
  appointmentHoursBefore: 2,
  labDaysBefore: 2,
  implantDaysBefore: 7,
  inventoryExpiryDaysBefore: 30,
  inventoryLowStockEnabled: true,
  personalFinanceDaysBefore: 5,
  recallDays: 180,
  browserNotificationsEnabled: true,
  soundAndVibrateEnabled: true,
  quietHoursEnabled: false,
  quietStartHour: 22,
  quietEndHour: 8,
  digestEnabled: true,
  snoozedUntilMap: {},
};

const samplePatient: Patient = {
  id: 'pat-1',
  fileNumber: '1001',
  firstName: 'سارا',
  lastName: 'کریمی',
  mobile: '09121112233',
  createdAt: '2025-01-01T09:00:00.000Z',
  diabetic: false,
  bloodPressure: false,
};

describe('MD-WP-0019 — Smart Multi-Module Reminders, Phone Push Notifications & Full-Screen iPhone Modals', () => {
  beforeEach(() => {
    cleanup();
    window.localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('MD-TC-0019-01 / MD-AC-0019-01: BottomDock includes /reminders & /settings in full-screen iPhone drawer, non-truncated labels, and RBAC reminder badge', async () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <BottomDock />
        </AppProvider>
      </MemoryRouter>
    );

    const drawer = document.querySelector('[data-drawer-mode="fullscreen-iphone"]');
    expect(drawer).toBeTruthy();
    expect(drawer?.className).toContain('h-[100dvh]');

    fireEvent.click(screen.getByText('بیشتر'));

    await waitFor(() => {
      const moreGrid = screen.getByTestId('bottom-dock-more-grid');
      expect(moreGrid.textContent).toContain('مرکز یادآوری');
      expect(moreGrid.textContent).toContain('تنظیمات');
      expect(moreGrid.textContent).toContain('پرسنل و پزشکان');
      expect(moreGrid.textContent).not.toContain('پرسنل و پز...');
    });

    const managerRemindersBadge = screen.queryByTestId('dock-badge-reminders');
    const managerCount = managerRemindersBadge ? managerRemindersBadge.textContent : '0';
    unmount();

    // ASSISTANT must NOT see finance items in reminders badge count
    render(
      <MemoryRouter initialEntries={['/']}>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <BottomDock />
        </AppProvider>
      </MemoryRouter>
    );

    await waitFor(() => {
      const moreGrid = screen.getByTestId('bottom-dock-more-grid');
      expect(moreGrid.textContent).toContain('مرکز یادآوری');
      expect(moreGrid.textContent).not.toContain('مالی شخصی');
    });

    const assistantRemindersBadge = screen.queryByTestId('dock-badge-reminders');
    const assistantCount = assistantRemindersBadge ? assistantRemindersBadge.textContent : '0';
    // Seed data includes cheques & installments, so manager badge count differs from assistant count
    expect(managerCount).not.toBe(assistantCount);
  });

  it('MD-TC-0019-02 / MD-AC-0019-02: buildLiveReminders honors multi-module lead times, 6-month RECALL logic, and snoozedUntilMap suppression', () => {
    const now = new Date('2026-12-10T10:00:00.000Z');
    const labOrders: LabOrder[] = [
      {
        id: 'lab-1',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        labName: 'لابراتوار تست',
        type: 'FIXED',
        toothNumber: 'UR6',
        sentDate: '2026-12-01T10:00:00.000Z',
        expectedDate: '2026-12-15T10:00:00.000Z', // 5 days away
        cost: 2_000_000,
        status: 'SENT',
      },
    ];
    const implantCases: ImplantLifecycle[] = [
      {
        id: 'imp-1',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        toothNumber: 'LL6',
        brand: 'Straumann',
        stage: 'SURGERY',
        surgeryDate: '2026-11-01T10:00:00.000Z',
        nextStageDate: '2026-12-20T10:00:00.000Z', // 10 days away
      },
    ];
    const inventoryItems: InventoryItem[] = [
      {
        id: 'inv-1',
        name: 'ماده قالب‌گیری',
        category: 'مواد مصرفی',
        stock: 2,
        minStock: 5,
        unit: 'بسته',
        unitPrice: 500_000,
        expiryDate: '2027-01-25T10:00:00.000Z', // 46 days away
        lastUpdated: '2026-12-01T10:00:00.000Z',
      },
    ];
    const personalFinance: PersonalFinanceItem[] = [
      {
        id: 'pf-1',
        kind: 'RENT',
        title: 'اجاره مطب',
        counterparty: 'مالک',
        totalAmount: 30_000_000,
        remainingAmount: 30_000_000,
        dueDate: '2026-12-18T10:00:00.000Z', // 8 days away
        status: 'ACTIVE',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ];
    const treatmentRecords: TreatmentRecord[] = [
      {
        id: 'tr-old',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        title: 'جرم‌گیری',
        category: 'GENERAL',
        fee: 1_500_000,
        labCost: 0,
        calculatedDoctorShare: 750_000,
        date: '2026-04-01T10:00:00.000Z', // > 250 days ago
        createdAt: '2026-04-01T10:00:00.000Z',
      },
    ];

    // Default lead times: lab=2 (excludes 5d), implant=7 (excludes 10d), invExp=30 (excludes 46d), pf=5 (excludes 8d)
    const defaultResults = buildLiveReminders({
      cheques: [],
      installmentPlans: [],
      appointments: [],
      customReminders: [],
      patients: [samplePatient],
      labOrders,
      implantCases,
      inventoryItems,
      personalFinance,
      treatmentRecords,
      settings: baseSettings,
      now,
    });

    // Low stock + 6-month RECALL should appear
    expect(defaultResults.some((r) => r.kind === 'INVENTORY' && r.id === 'rem-inv-stock-inv-1')).toBe(true);
    expect(defaultResults.some((r) => r.kind === 'RECALL' && r.patientId === 'pat-1')).toBe(true);
    expect(defaultResults.some((r) => r.kind === 'LAB')).toBe(false);
    expect(defaultResults.some((r) => r.kind === 'IMPLANT')).toBe(false);
    expect(defaultResults.some((r) => r.kind === 'PERSONAL_FINANCE')).toBe(false);

    // Expand lead times -> Lab, Implant, Expiry, Personal Finance appear
    const expandedResults = buildLiveReminders({
      cheques: [],
      installmentPlans: [],
      appointments: [],
      customReminders: [],
      patients: [samplePatient],
      labOrders,
      implantCases,
      inventoryItems,
      personalFinance,
      treatmentRecords,
      settings: {
        ...baseSettings,
        labDaysBefore: 6,
        implantDaysBefore: 12,
        inventoryExpiryDaysBefore: 60,
        inventoryLowStockEnabled: false,
        personalFinanceDaysBefore: 10,
      },
      now,
    });

    expect(expandedResults.some((r) => r.kind === 'LAB')).toBe(true);
    expect(expandedResults.some((r) => r.kind === 'IMPLANT')).toBe(true);
    expect(expandedResults.some((r) => r.id === 'rem-inv-exp-inv-1')).toBe(true);
    expect(expandedResults.some((r) => r.id === 'rem-inv-stock-inv-1')).toBe(false);
    expect(expandedResults.some((r) => r.kind === 'PERSONAL_FINANCE')).toBe(true);

    // Future active appointment suppresses RECALL
    const futureAppt: Appointment[] = [
      {
        id: 'appt-fut',
        patientId: 'pat-1',
        doctorId: 'doc-1',
        unitId: 'u1',
        date: '2026-12-20T10:00:00.000Z',
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'معاینه دوره‌ای',
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ];
    const withFutureAppt = buildLiveReminders({
      cheques: [],
      installmentPlans: [],
      appointments: futureAppt,
      customReminders: [],
      patients: [samplePatient],
      labOrders: [],
      implantCases: [],
      inventoryItems: [],
      personalFinance: [],
      treatmentRecords,
      settings: baseSettings,
      now,
    });
    expect(withFutureAppt.some((r) => r.kind === 'RECALL')).toBe(false);

    // Active snooze suppresses specific reminder ID
    const snoozedResults = buildLiveReminders({
      cheques: [],
      installmentPlans: [],
      appointments: [],
      customReminders: [],
      patients: [samplePatient],
      labOrders,
      implantCases: [],
      inventoryItems: [],
      personalFinance: [],
      treatmentRecords,
      settings: {
        ...baseSettings,
        labDaysBefore: 6,
        snoozedUntilMap: {
          'rem-recall-pat-1': new Date('2026-12-12T10:00:00.000Z').toISOString(),
        },
      },
      now,
    });
    expect(snoozedResults.some((r) => r.id === 'rem-recall-pat-1')).toBe(false);
    expect(snoozedResults.some((r) => r.kind === 'LAB')).toBe(true);
  });

  it('MD-TC-0019-03 / MD-AC-0019-03: phoneNotifications respects quiet hours, deduplicates dispatch, enforces RBAC isolation, and sends test push', async () => {
    // Quiet hours: overnight 22 -> 8
    const quietOvernight: ReminderSettings = {
      ...baseSettings,
      quietHoursEnabled: true,
      quietStartHour: 22,
      quietEndHour: 8,
    };
    expect(isWithinQuietHours(quietOvernight, new Date(2026, 11, 10, 23, 30))).toBe(true);
    expect(isWithinQuietHours(quietOvernight, new Date(2026, 11, 10, 6, 15))).toBe(true);
    expect(isWithinQuietHours(quietOvernight, new Date(2026, 11, 10, 14, 0))).toBe(false);

    // Daytime quiet hours 13 -> 15
    const quietDaytime: ReminderSettings = {
      ...baseSettings,
      quietHoursEnabled: true,
      quietStartHour: 13,
      quietEndHour: 15,
    };
    expect(isWithinQuietHours(quietDaytime, new Date(2026, 11, 10, 14, 0))).toBe(true);
    expect(isWithinQuietHours(quietDaytime, new Date(2026, 11, 10, 16, 0))).toBe(false);

    const ctorSpy = vi.fn();
    class MockNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      onclick: (() => void) | null = null;
      constructor(title: string, options?: NotificationOptions) {
        ctorSpy(title, options);
      }
      close() {}
    }
    vi.stubGlobal('Notification', MockNotification);

    const sampleReminders = [
      {
        id: 'rem-chq-1',
        kind: 'CLEARING_CHEQUE' as const,
        severity: 'URGENT' as const,
        title: 'چک امروز بیمار',
        subtitle: 'بانک ملت',
        dueDate: '2026-12-10',
        daysDiff: 0,
        refId: 'chq-1',
        badgeText: 'امروز',
        actionRoute: '/finance',
      },
      {
        id: 'rem-lab-1',
        kind: 'LAB' as const,
        severity: 'URGENT' as const,
        title: 'تأخیر لابراتوار',
        subtitle: 'روکش زیرکونیا',
        dueDate: '2026-12-10',
        daysDiff: 0,
        refId: 'lab-1',
        badgeText: 'امروز',
        actionRoute: '/lab',
      },
    ];

    // ASSISTANT (canViewFinance: false) -> ONLY clinical lab reminder dispatched, financial cheque strictly suppressed
    const sentAssistant = await dispatchSmartPhoneNotifications({
      reminders: sampleReminders,
      settings: baseSettings,
      canViewFinance: false,
      nowMs: 1_700_000_000_000,
    });
    expect(sentAssistant).toBe(1);
    expect(ctorSpy).toHaveBeenCalledTimes(1);
    expect(ctorSpy.mock.calls[0][0]).toContain('تأخیر لابراتوار');

    // Immediate second call within 6h cooldown -> deduplicated (0 dispatched)
    const deduped = await dispatchSmartPhoneNotifications({
      reminders: sampleReminders,
      settings: baseSettings,
      canViewFinance: false,
      nowMs: 1_700_000_060_000,
    });
    expect(deduped).toBe(0);

    // Send test push
    const testRes = await sendTestPhoneNotification(2, true);
    expect(testRes.ok).toBe(true);
    expect(ctorSpy).toHaveBeenCalledTimes(2);
    expect(ctorSpy.mock.calls[1][0]).toContain('مینادنتال');
  });

  it('MD-TC-0019-04 / MD-AC-0019-04: RemindersManager command hub works end-to-end with test push, snooze, lead times & RBAC isolation', async () => {
    class MockNotification {
      static permission: NotificationPermission = 'granted';
      static requestPermission = vi.fn(async () => 'granted' as NotificationPermission);
      onclick: (() => void) | null = null;
      constructor() {}
      close() {}
    }
    vi.stubGlobal('Notification', MockNotification);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/reminders?tab=SETTINGS']}>
        <AppProvider>
          <RoleSetter role="MANAGER" />
          <RemindersManager />
        </AppProvider>
      </MemoryRouter>
    );

    const panel = await screen.findByTestId('reminders-lead-time-panel');
    expect(panel).toBeTruthy();
    expect(screen.getByTestId('phone-notifications-hub')).toBeTruthy();
    expect(screen.getByTestId('setting-cheque-days')).toBeTruthy();
    expect(screen.getByTestId('setting-lab-days')).toBeTruthy();
    expect(screen.getByTestId('setting-recall-days')).toBeTruthy();

    // Test phone push button displays live confirmation
    fireEvent.click(screen.getByTestId('send-test-phone-notif-btn'));
    await waitFor(() => {
      const msg = screen.getByTestId('phone-notif-status-msg');
      expect(msg.textContent).toContain('با موفقیت');
    });

    // Snooze first active reminder and verify it disappears
    const snoozeButtons = document.querySelectorAll('[data-testid^="reminder-snooze-btn-"]');
    expect(snoozeButtons.length).toBeGreaterThan(0);
    const firstSnoozeId = snoozeButtons[0].getAttribute('data-testid')!.replace('reminder-snooze-btn-', '');
    fireEvent.click(snoozeButtons[0]);
    await waitFor(() => {
      expect(screen.queryByTestId(`reminder-item-${firstSnoozeId}`)).toBeNull();
    });

    // Update clinical lab lead-time input
    const labInput = screen.getByTestId('setting-lab-days') as HTMLInputElement;
    fireEvent.change(labInput, { target: { value: '9' } });
    expect(labInput.value).toBe('9');
    unmount();

    // RBAC: ASSISTANT opens RemindersManager settings -> NO financial controls and NO financial reminders
    render(
      <MemoryRouter initialEntries={['/reminders?tab=SETTINGS']}>
        <AppProvider>
          <RoleSetter role="ASSISTANT" />
          <RemindersManager />
        </AppProvider>
      </MemoryRouter>
    );

    await screen.findByTestId('reminders-lead-time-panel');
    expect(screen.queryByTestId('setting-cheque-days')).toBeNull();
    expect(screen.queryByTestId('setting-installment-days')).toBeNull();
    expect(screen.queryByTestId('setting-personal-finance-days')).toBeNull();
    expect(screen.getByTestId('setting-lab-days')).toBeTruthy();

    const reminderItems = document.querySelectorAll('[data-testid^="reminder-item-"]');
    reminderItems.forEach((el) => {
      expect(el.textContent).not.toContain('چک پاس‌شونده');
      expect(el.textContent).not.toContain('قسط معوقه');
    });
  });

  it('MD-TC-0019-05 / MD-AC-0019-05: Settings Reminders card, unique Gemini fluid pageGradients, Notifications drawer & Full-Screen iPhone Modals across modules', async () => {
    // 1. All module themes have unique pageGradient & accentHex
    const entries = Object.values(MODULE_THEMES);
    expect(entries.length).toBeGreaterThanOrEqual(18);
    expect(new Set(entries.map((t) => t.accentHex.toLowerCase())).size).toBe(entries.length);
    expect(new Set(entries.map((t) => t.pageGradient)).size).toBe(entries.length);

    // 2. Settings renders Reminders Hub card
    const { unmount: unmountSettings } = render(
      <MemoryRouter>
        <AppProvider>
          <Settings />
        </AppProvider>
      </MemoryRouter>
    );
    const card = screen.getByTestId('settings-reminders-hub-card');
    expect(card.textContent).toContain('تنظیمات کامل یادآوری');
    unmountSettings();

    // 3. NotificationsPopover opens full-height iPhone side drawer
    const { unmount: unmountNotif } = render(
      <MemoryRouter>
        <AppProvider>
          <NotificationsPopover />
        </AppProvider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByLabelText(/اعلان‌ها و یادآوری‌ها/i));
    const sideDrawer = await screen.findByTestId('notifications-side-drawer');
    expect(sideDrawer.className).toContain('h-[100dvh]');
    unmountNotif();

    // 4. Key Modals render with data-overlay-mode="fullscreen-mobile"
    const { unmount: unmountAppt } = render(
      <MemoryRouter>
        <AppProvider>
          <AddAppointmentModal onClose={() => {}} />
        </AppProvider>
      </MemoryRouter>
    );
    expect(document.querySelector('[data-overlay-mode="fullscreen-mobile"]')).toBeTruthy();
    unmountAppt();

    const { unmount: unmountPay } = render(
      <MemoryRouter>
        <AppProvider>
          <PaymentModal onClose={() => {}} />
        </AppProvider>
      </MemoryRouter>
    );
    expect(document.querySelector('[data-overlay-mode="fullscreen-mobile"]')).toBeTruthy();
    unmountPay();

    const { unmount: unmountLab } = render(
      <MemoryRouter>
        <AppProvider>
          <Lab />
        </AppProvider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText('سفارش جدید لابراتوار'));
    expect(document.querySelector('[data-overlay-mode="fullscreen-mobile"]')).toBeTruthy();
    unmountLab();

    const { unmount: unmountImp } = render(
      <MemoryRouter>
        <AppProvider>
          <Implants />
        </AppProvider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText('ثبت کیس جدید ایمپلنت'));
    expect(document.querySelector('[data-overlay-mode="fullscreen-mobile"]')).toBeTruthy();
    unmountImp();

    render(
      <MemoryRouter>
        <AppProvider>
          <Inventory />
        </AppProvider>
      </MemoryRouter>
    );
    fireEvent.click(screen.getByText('ثبت کالای جدید'));
    expect(document.querySelector('[data-overlay-mode="fullscreen-mobile"]')).toBeTruthy();
  });
});

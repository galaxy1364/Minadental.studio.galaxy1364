import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  BellRing,
  Calendar,
  CheckCircle2,
  Clock,
  CreditCard,
  FileCheck2,
  Phone,
  Plus,
  Printer,
  Settings2,
  ShieldCheck,
  Trash2,
  X,
  AlertTriangle,
  AlarmClock,
  FlaskConical,
  Wrench,
  Package,
  Wallet,
  Stethoscope,
  Smartphone,
  MessageCircle,
  Volume2,
  Moon,
  Send,
  ArrowUpLeft,
  RotateCcw,
} from 'lucide-react';
import { format } from 'date-fns-jalali';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useAppStore } from '../../store';
import { CustomReminder } from '../../types';
import { cn, toPersianDigits, triggerHaptic } from '../../utils';
import {
  buildLiveReminders,
  formatJalaliShort,
  isFinancialReminderItem,
  LiveReminderItem,
  LiveReminderKind,
} from '../../utils/financeEngine';
import {
  getPhoneNotificationStatus,
  sendTestPhoneNotification,
} from '../../utils/phoneNotifications';
import { printOfficialClinicReport } from '../../utils/exportPrint';
import { PatientSelectorField } from '../PatientSelectorField';

interface RemindersManagerProps {
  searchQuery?: string;
}

export function RemindersManager({ searchQuery = '' }: RemindersManagerProps) {
  const {
    cheques,
    installmentPlans,
    appointments,
    customReminders,
    patients,
    labOrders,
    implantCases,
    inventoryItems,
    personalFinance,
    treatmentRecords,
    reminderSettings,
    canViewFinance,
    currentUser,
    updateReminderSettings,
    addCustomReminder,
    toggleCustomReminderDone,
    deleteCustomReminder,
    updateChequeStatus,
    payInstallmentItem,
    updateLabOrderStatus,
    snoozeReminder,
    clearSnoozedReminders,
  } = useAppStore();

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [filterKind, setFilterKind] = useState<'ALL' | 'CLINIC' | LiveReminderKind>('ALL');
  const [showSettings, setShowSettings] = useState(
    () => searchParams.get('tab')?.toUpperCase() === 'SETTINGS'
  );
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [notifStatusMsg, setNotifStatusMsg] = useState<string | null>(null);
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const busyIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    if (searchParams.get('tab')?.toUpperCase() === 'SETTINGS') {
      setShowSettings(true);
    }
  }, [searchParams]);

  const phoneStatus = useMemo(
    () => getPhoneNotificationStatus(),
    [showSettings, notifStatusMsg, reminderSettings.browserNotificationsEnabled]
  );

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'FOLLOW_UP' as CustomReminder['category'],
    patientId: '',
    dueDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    daysBefore: 2,
    priority: 'HIGH' as CustomReminder['priority'],
  });

  // Strict RBAC financial isolation: filter out all financial reminders for roles without canViewFinance
  const liveReminders = useMemo(() => {
    const all = buildLiveReminders({
      cheques,
      installmentPlans,
      appointments,
      customReminders,
      patients,
      labOrders,
      implantCases,
      inventoryItems,
      personalFinance,
      treatmentRecords,
      settings: reminderSettings,
    });
    if (canViewFinance) return all;
    return all.filter((r) => !isFinancialReminderItem(r));
  }, [
    cheques,
    installmentPlans,
    appointments,
    customReminders,
    patients,
    labOrders,
    implantCases,
    inventoryItems,
    personalFinance,
    treatmentRecords,
    reminderSettings,
    canViewFinance,
  ]);

  useEffect(() => {
    if (!canViewFinance && (filterKind === 'CLEARING_CHEQUE' || filterKind === 'INSTALLMENT')) {
      setFilterKind('ALL');
    }
  }, [canViewFinance, filterKind]);

  const filteredReminders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return liveReminders.filter((item) => {
      if (filterKind !== 'ALL') {
        if (filterKind === 'CLEARING_CHEQUE') {
          if (item.kind !== 'CLEARING_CHEQUE' && item.kind !== 'GUARANTEE_CHEQUE') return false;
        } else if (filterKind === 'CLINIC') {
          if (
            item.kind !== 'LAB' &&
            item.kind !== 'IMPLANT' &&
            item.kind !== 'INVENTORY' &&
            item.kind !== 'PERSONAL_FINANCE'
          ) {
            return false;
          }
        } else if (item.kind !== filterKind) {
          return false;
        }
      }
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        (item.patientName || '').toLowerCase().includes(q)
      );
    });
  }, [liveReminders, filterKind, searchQuery]);

  const counts = useMemo(() => {
    const urgent = liveReminders.filter((r) => r.severity === 'URGENT').length;
    const chequesCount = canViewFinance
      ? liveReminders.filter((r) => r.kind === 'CLEARING_CHEQUE' || r.kind === 'GUARANTEE_CHEQUE').length
      : 0;
    const instCount = canViewFinance
      ? liveReminders.filter((r) => r.kind === 'INSTALLMENT').length
      : 0;
    const apptCount = liveReminders.filter((r) => r.kind === 'APPOINTMENT').length;
    const recallCount = liveReminders.filter((r) => r.kind === 'RECALL').length;
    const customCount = liveReminders.filter((r) => r.kind === 'CUSTOM').length;
    const clinicCount = liveReminders.filter(
      (r) =>
        r.kind === 'LAB' ||
        r.kind === 'IMPLANT' ||
        r.kind === 'INVENTORY' ||
        (canViewFinance && r.kind === 'PERSONAL_FINANCE')
    ).length;
    return { urgent, chequesCount, instCount, apptCount, recallCount, customCount, clinicCount };
  }, [liveReminders, canViewFinance]);

  const completedCustom = useMemo(
    () =>
      customReminders.filter(
        (r) =>
          r.isDone &&
          (canViewFinance || (r.category !== 'CHEQUE' && r.category !== 'INSTALLMENT' && r.category !== 'DEBT'))
      ),
    [customReminders, canViewFinance]
  );

  const snoozedCount = Object.keys(reminderSettings.snoozedUntilMap || {}).length;

  const filterChips = useMemo(() => {
    const chips: Array<{ id: 'ALL' | 'CLINIC' | LiveReminderKind; label: string }> = [
      { id: 'ALL', label: `همه (${toPersianDigits(liveReminders.length)})` },
    ];
    if (canViewFinance) {
      chips.push(
        { id: 'CLEARING_CHEQUE', label: `چک‌ها (${toPersianDigits(counts.chequesCount)})` },
        { id: 'INSTALLMENT', label: `اقساط (${toPersianDigits(counts.instCount)})` }
      );
    }
    chips.push(
      { id: 'CLINIC', label: `کلینیک و انبار (${toPersianDigits(counts.clinicCount)})` },
      { id: 'APPOINTMENT', label: `نوبت‌ها (${toPersianDigits(counts.apptCount)})` },
      { id: 'RECALL', label: `چکاپ ۶ماهه (${toPersianDigits(counts.recallCount)})` },
      { id: 'CUSTOM', label: `سفارشی (${toPersianDigits(counts.customCount)})` }
    );
    return chips;
  }, [liveReminders.length, canViewFinance, counts]);

  const handleToggleBrowserNotifications = async () => {
    triggerHaptic('light');
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatusMsg('مرورگر یا وب‌ویو فعلی از اعلان سیستمی پشتیبانی نمی‌کند.');
      return;
    }

    if (reminderSettings.browserNotificationsEnabled) {
      updateReminderSettings({ browserNotificationsEnabled: false });
      setNotifStatusMsg('اعلان گوشی و مرورگر غیرفعال شد.');
      return;
    }

    if (Notification.permission === 'granted') {
      updateReminderSettings({ browserNotificationsEnabled: true });
      const res = await sendTestPhoneNotification(
        counts.urgent,
        reminderSettings.soundAndVibrateEnabled ?? true
      );
      setNotifStatusMsg(res.message);
      return;
    }

    if (Notification.permission === 'denied') {
      setNotifStatusMsg('دسترسی اعلان در تنظیمات مرورگر یا گوشی مسدود شده است.');
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      updateReminderSettings({ browserNotificationsEnabled: true });
      const res = await sendTestPhoneNotification(
        counts.urgent,
        reminderSettings.soundAndVibrateEnabled ?? true
      );
      setNotifStatusMsg(res.message);
    } else {
      setNotifStatusMsg('اجازه نمایش اعلان روی دستگاه داده نشد.');
    }
  };

  const handleSendTestPush = async () => {
    triggerHaptic('medium');
    if (!reminderSettings.browserNotificationsEnabled) {
      updateReminderSettings({ browserNotificationsEnabled: true });
    }
    const res = await sendTestPhoneNotification(
      counts.urgent,
      reminderSettings.soundAndVibrateEnabled ?? true
    );
    setNotifStatusMsg(res.message);
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.dueDate) return;
    const safeCategory =
      !canViewFinance && (form.category === 'CHEQUE' || form.category === 'INSTALLMENT' || form.category === 'DEBT')
        ? 'FOLLOW_UP'
        : form.category;
    triggerHaptic('success');
    await addCustomReminder({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      category: safeCategory,
      patientId: form.patientId || undefined,
      dueDate: new Date(`${form.dueDate}T09:00:00`).toISOString(),
      daysBefore: Math.max(0, Number(form.daysBefore) || 0),
      priority: form.priority,
    });
    setForm({
      title: '',
      description: '',
      category: 'FOLLOW_UP',
      patientId: '',
      dueDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
      daysBefore: 2,
      priority: 'HIGH',
    });
    setIsAddModalOpen(false);
  };

  const handleQuickAction = async (rem: LiveReminderItem) => {
    if (isFinancialReminderItem(rem) && !canViewFinance) return;
    if (busyIdsRef.current.has(rem.id)) return;
    busyIdsRef.current.add(rem.id);
    setBusyIds((p) => ({ ...p, [rem.id]: true }));
    try {
      triggerHaptic('success');
      if (rem.kind === 'CLEARING_CHEQUE') {
        await updateChequeStatus(rem.refId, 'CLEARED');
      } else if (rem.kind === 'GUARANTEE_CHEQUE') {
        await updateChequeStatus(rem.refId, 'RETURNED');
      } else if (rem.kind === 'INSTALLMENT' && rem.secondaryRefId) {
        await payInstallmentItem(rem.refId, rem.secondaryRefId, 'CARD');
      } else if (rem.kind === 'LAB') {
        await updateLabOrderStatus(rem.refId, 'RECEIVED');
      } else if (rem.kind === 'CUSTOM') {
        toggleCustomReminderDone(rem.refId);
      }
    } finally {
      busyIdsRef.current.delete(rem.id);
      setBusyIds((p) => {
        const next = { ...p };
        delete next[rem.id];
        return next;
      });
    }
  };

  const handlePrintRemindersReport = () => {
    triggerHaptic('medium');
    const today = new Date();
    const summaryItems = [
      { label: 'کل یادآوری‌های فعال', value: `${toPersianDigits(filteredReminders.length)} مورد` },
      { label: 'موارد فوری / سررسید', value: `${toPersianDigits(counts.urgent)} مورد` },
      { label: 'نوبت، لابراتوار و ایمپلنت', value: `${toPersianDigits(counts.clinicCount + counts.apptCount + counts.recallCount)} مورد` },
      ...(canViewFinance
        ? [
            {
              label: 'چک‌ها و اقساط در آستانه موعد',
              value: `${toPersianDigits(counts.chequesCount + counts.instCount)} مورد`,
            },
          ]
        : []),
    ];

    printOfficialClinicReport({
      title: 'گزارش مرکز یادآوری‌های هوشمند کلینیک مینادنتال',
      subtitle: `تاریخ گزارش: ${toPersianDigits(format(today, 'EEEE d MMMM yyyy'))} · کد پیگیری: MD-REM-${format(today, 'yyyyMMdd')} · کاربر: ${currentUser?.name || 'کاربر کلینیک'}`,
      summaryItems,
      sections: [
        {
          heading: 'فهرست یادآوری‌ها و پیگیری‌های فعال',
          columns: canViewFinance
            ? ['عنوان یادآوری', 'جزئیات / بیمار', 'سررسید', 'وضعیت فوریت', 'مبلغ (تومان)']
            : ['عنوان یادآوری', 'جزئیات / بیمار', 'سررسید', 'وضعیت فوریت'],
          rows: filteredReminders.map((rem) => {
            const baseRow = [
              rem.title,
              rem.subtitle,
              formatJalaliShort(rem.dueDate),
              rem.badgeText,
            ];
            if (canViewFinance) {
              baseRow.push(
                rem.amount && rem.amount > 0 ? toPersianDigits(rem.amount.toLocaleString()) : '-'
              );
            }
            return baseRow;
          }),
        },
      ],
    });
  };

  const getKindIcon = (kind: LiveReminderKind) => {
    switch (kind) {
      case 'CLEARING_CHEQUE':
        return <FileCheck2 className="w-4 h-4" />;
      case 'GUARANTEE_CHEQUE':
        return <ShieldCheck className="w-4 h-4" />;
      case 'INSTALLMENT':
        return <CreditCard className="w-4 h-4" />;
      case 'APPOINTMENT':
        return <Calendar className="w-4 h-4" />;
      case 'LAB':
        return <FlaskConical className="w-4 h-4" />;
      case 'IMPLANT':
        return <Wrench className="w-4 h-4" />;
      case 'INVENTORY':
        return <Package className="w-4 h-4" />;
      case 'PERSONAL_FINANCE':
        return <Wallet className="w-4 h-4" />;
      case 'RECALL':
        return <Stethoscope className="w-4 h-4" />;
      case 'CUSTOM':
      default:
        return <BellRing className="w-4 h-4" />;
    }
  };

  const toWhatsAppUrl = (mobile?: string, message?: string) => {
    if (!mobile) return null;
    const digits = mobile.replace(/\D/g, '');
    const intl = digits.startsWith('0') ? `98${digits.slice(1)}` : digits;
    return `https://wa.me/${intl}?text=${encodeURIComponent(message || '')}`;
  };

  return (
    <div className="space-y-3 pb-24">
      {/* Top Action & Role-Scoped Summary Strip */}
      <div className={cn('grid gap-2', canViewFinance ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-2 sm:grid-cols-3')}>
        <div
          data-testid="reminders-kpi-urgent"
          className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm"
        >
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">یادآوری فوری / معوق</p>
          <p className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
            {toPersianDigits(counts.urgent)} <span className="text-[10px] font-medium">مورد</span>
          </p>
        </div>

        {canViewFinance && (
          <div
            data-testid="reminders-kpi-cheques"
            className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm"
          >
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">چک‌های نزدیک / سررسید</p>
            <p className="text-lg font-black text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
              {toPersianDigits(counts.chequesCount)} <span className="text-[10px] font-medium">فقره</span>
            </p>
          </div>
        )}

        {canViewFinance && (
          <div
            data-testid="reminders-kpi-installments"
            className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm"
          >
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">اقساط در آستانه موعد</p>
            <p className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-0.5 tabular-nums">
              {toPersianDigits(counts.instCount)} <span className="text-[10px] font-medium">قسط</span>
            </p>
          </div>
        )}

        <div
          data-testid="reminders-kpi-clinic"
          className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm"
        >
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">لابراتوار، ایمپلنت و چکاپ</p>
          <p className="text-lg font-black text-red-600 dark:text-red-400 mt-0.5 tabular-nums">
            {toPersianDigits(counts.clinicCount + counts.apptCount + counts.recallCount + counts.customCount)}{' '}
            <span className="text-[10px] font-medium">مورد</span>
          </p>
        </div>

        {!canViewFinance && (
          <div
            data-testid="reminders-kpi-appointments"
            className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm"
          >
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">نوبت‌های امروز</p>
            <p className="text-lg font-black text-sky-600 dark:text-sky-400 mt-0.5 tabular-nums">
              {toPersianDigits(counts.apptCount)} <span className="text-[10px] font-medium">نوبت</span>
            </p>
          </div>
        )}
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {filterChips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              data-testid={`reminders-filter-${chip.id}`}
              onClick={() => {
                triggerHaptic('light');
                setFilterKind(chip.id);
              }}
              className={cn(
                'tactile-key px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors',
                filterKind === chip.id
                  ? 'bg-red-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="reminders-print-btn"
            onClick={handlePrintRemindersReport}
            className="tactile-key px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
          >
            <Printer className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
            چاپ گزارش A4
          </button>

          <button
            type="button"
            data-testid="reminders-toggle-settings-btn"
            onClick={() => {
              triggerHaptic('light');
              setShowSettings((v) => !v);
            }}
            className={cn(
              'tactile-key px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border transition-colors',
              showSettings
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            )}
          >
            <Settings2 className="w-3.5 h-3.5" />
            مرکز تنظیمات و اعلان گوشی
          </button>

          <button
            type="button"
            data-testid="reminders-add-custom-btn"
            onClick={() => {
              triggerHaptic('light');
              setIsAddModalOpen(true);
            }}
            className="tactile-key px-3 py-1.5 rounded-xl text-[11px] font-bold bg-red-600 hover:bg-red-700 text-white flex items-center gap-1 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            یادآوری جدید
          </button>
        </div>
      </div>

      {/* Multi-Module Lead-Time & Phone Notification Settings Hub */}
      {showSettings && (
        <div
          data-testid="reminders-lead-time-panel"
          className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-sm space-y-4"
        >
          {/* Phone Notification Center */}
          <div
            data-testid="phone-notifications-hub"
            className="p-3.5 rounded-2xl bg-gradient-to-l from-red-50/80 via-white to-amber-50/50 dark:from-red-950/30 dark:via-slate-900 dark:to-slate-900 border border-red-200/70 dark:border-red-900/50 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-black text-slate-900 dark:text-white">
                    اتصال هوشمند به اعلان‌های گوشی (آیفون / اندروید / مرورگر)
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    وضعیت دستگاه: <strong className="text-slate-700 dark:text-slate-200">{phoneStatus.statusLabel}</strong> · {phoneStatus.hint}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleBrowserNotifications}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors',
                    reminderSettings.browserNotificationsEnabled
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                  )}
                >
                  {reminderSettings.browserNotificationsEnabled ? 'اعلان گوشی: روشن' : 'فعال‌سازی اعلان گوشی'}
                </button>
                <button
                  type="button"
                  data-testid="send-test-phone-notif-btn"
                  onClick={handleSendTestPush}
                  className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-red-600 hover:bg-red-700 text-white flex items-center gap-1"
                >
                  <Send className="w-3.5 h-3.5" />
                  ارسال تست اعلان به گوشی
                </button>
              </div>
            </div>

            {notifStatusMsg && (
              <p
                data-testid="phone-notif-status-msg"
                className="text-[11px] font-bold text-red-700 dark:text-red-300 bg-white/80 dark:bg-slate-800 px-3 py-2 rounded-xl border border-red-100 dark:border-red-900/40"
              >
                {notifStatusMsg}
              </p>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 cursor-pointer">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <Volume2 className="w-3.5 h-3.5 text-red-600" />
                  صدا و ویبره هپتیک اعلان
                </span>
                <input
                  type="checkbox"
                  checked={reminderSettings.soundAndVibrateEnabled ?? true}
                  onChange={(e) =>
                    updateReminderSettings({ soundAndVibrateEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-red-600 rounded"
                />
              </label>

              <label className="flex items-center justify-between p-2.5 rounded-xl bg-white/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700 cursor-pointer">
                <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                  <BellRing className="w-3.5 h-3.5 text-amber-600" />
                  خلاصه هوشمند هم‌زمان
                </span>
                <input
                  type="checkbox"
                  checked={reminderSettings.digestEnabled ?? true}
                  onChange={(e) => updateReminderSettings({ digestEnabled: e.target.checked })}
                  className="w-4 h-4 accent-red-600 rounded"
                />
              </label>

              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-white/90 dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700">
                <label className="flex items-center gap-1.5 text-[11px] font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={reminderSettings.quietHoursEnabled ?? false}
                    onChange={(e) =>
                      updateReminderSettings({ quietHoursEnabled: e.target.checked })
                    }
                    className="w-4 h-4 accent-red-600 rounded"
                  />
                  <Moon className="w-3.5 h-3.5 text-indigo-600" />
                  ساعت سکوت
                </label>
                <div className="flex items-center gap-1 text-[10px] font-bold">
                  <input
                    type="number"
                    min={0}
                    max={23}
                    aria-label="ساعت شروع سکوت"
                    value={reminderSettings.quietStartHour ?? 22}
                    onChange={(e) =>
                      updateReminderSettings({
                        quietStartHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-11 px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-center tabular-nums"
                  />
                  <span>تا</span>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    aria-label="ساعت پایان سکوت"
                    value={reminderSettings.quietEndHour ?? 8}
                    onChange={(e) =>
                      updateReminderSettings({
                        quietEndHour: Math.min(23, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-11 px-1 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-center tabular-nums"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Financial Lead Times (Strictly Finance Roles Only) */}
          {canViewFinance && (
            <div className="space-y-2">
              <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <CreditCard className="w-4 h-4 text-amber-600" />
                قوانین یادآوری مالی، چک صیادی و اقساط
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                    چک پاس‌شونده (روز قبل)
                  </label>
                  <input
                    type="number"
                    data-testid="setting-cheque-days"
                    min={0}
                    max={30}
                    value={reminderSettings.chequeDaysBefore}
                    onChange={(e) =>
                      updateReminderSettings({ chequeDaysBefore: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                  />
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                    سررسید اقساط (روز قبل)
                  </label>
                  <input
                    type="number"
                    data-testid="setting-installment-days"
                    min={0}
                    max={30}
                    value={reminderSettings.installmentDaysBefore}
                    onChange={(e) =>
                      updateReminderSettings({ installmentDaysBefore: Math.max(0, Number(e.target.value) || 0) })
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                  />
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                    بررسی چک ضمانت (روز قبل)
                  </label>
                  <input
                    type="number"
                    data-testid="setting-guarantee-days"
                    min={0}
                    max={60}
                    value={reminderSettings.guaranteeReviewDaysBefore}
                    onChange={(e) =>
                      updateReminderSettings({
                        guaranteeReviewDaysBefore: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                  />
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                    تعهدات مالی شخصی (روز قبل)
                  </label>
                  <input
                    type="number"
                    data-testid="setting-personal-finance-days"
                    min={0}
                    max={30}
                    value={reminderSettings.personalFinanceDaysBefore ?? 5}
                    onChange={(e) =>
                      updateReminderSettings({
                        personalFinanceDaysBefore: Math.max(0, Number(e.target.value) || 0),
                      })
                    }
                    className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Clinical & Operational Lead Times (Available to Clinic Staff) */}
          <div className="space-y-2">
            <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-red-600" />
              قوانین بالینی و عملیاتی (نوبت، لابراتوار، ایمپلنت، انبار و چکاپ ۶ماهه)
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                  قبل از نوبت (ساعت)
                </label>
                <input
                  type="number"
                  data-testid="setting-appt-hours"
                  min={1}
                  max={72}
                  value={reminderSettings.appointmentHoursBefore}
                  onChange={(e) =>
                    updateReminderSettings({
                      appointmentHoursBefore: Math.max(1, Number(e.target.value) || 2),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                />
              </div>

              <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                  تأخیر لابراتوار (روز قبل)
                </label>
                <input
                  type="number"
                  data-testid="setting-lab-days"
                  min={0}
                  max={30}
                  value={reminderSettings.labDaysBefore ?? 2}
                  onChange={(e) =>
                    updateReminderSettings({
                      labDaysBefore: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                />
              </div>

              <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                  مراحل ایمپلنت (روز قبل)
                </label>
                <input
                  type="number"
                  data-testid="setting-implant-days"
                  min={0}
                  max={60}
                  value={reminderSettings.implantDaysBefore ?? 7}
                  onChange={(e) =>
                    updateReminderSettings({
                      implantDaysBefore: Math.max(0, Number(e.target.value) || 0),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                />
              </div>

              <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                  انقضای انبار (روز قبل)
                </label>
                <input
                  type="number"
                  data-testid="setting-inventory-expiry-days"
                  min={1}
                  max={180}
                  value={reminderSettings.inventoryExpiryDaysBefore ?? 30}
                  onChange={(e) =>
                    updateReminderSettings({
                      inventoryExpiryDaysBefore: Math.max(1, Number(e.target.value) || 30),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                />
              </div>

              <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                  چکاپ دوره‌ای (روز)
                </label>
                <input
                  type="number"
                  data-testid="setting-recall-days"
                  min={30}
                  max={730}
                  value={reminderSettings.recallDays ?? 180}
                  onChange={(e) =>
                    updateReminderSettings({
                      recallDays: Math.max(30, Number(e.target.value) || 180),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white font-bold tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={reminderSettings.inventoryLowStockEnabled ?? true}
                  onChange={(e) =>
                    updateReminderSettings({ inventoryLowStockEnabled: e.target.checked })
                  }
                  className="w-4 h-4 accent-red-600 rounded"
                />
                هشدار خودکار اتمام / کمبود موجودی انبار
              </label>

              {snoozedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    clearSnoozedReminders();
                  }}
                  className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  بازگردانی {toPersianDigits(snoozedCount)} مورد تعویق‌یافته
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Live Reminders Feed */}
      {filteredReminders.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-8 text-center border border-slate-100 dark:border-slate-700/60">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-800 dark:text-white">هیچ یادآوری فعالی در این بخش نیست</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {canViewFinance
              ? 'با نزدیک شدن به موعد چک‌ها، اقساط، لابراتوار، ایمپلنت، چکاپ ۶ماهه یا نوبت‌ها، خودکار اینجا نمایش داده می‌شوند.'
              : 'با نزدیک شدن به موعد نوبت‌ها، مراحل ایمپلنت، چکاپ ۶ماهه یا تحویل لابراتوار، خودکار اینجا نمایش داده می‌شوند.'}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredReminders.map((rem) => {
            const isBusy = Boolean(busyIds[rem.id]);
            const waUrl = toWhatsAppUrl(
              rem.patientMobile,
              `با سلام از کلینیک مینادنتال؛ یادآوری ${rem.title} (${formatJalaliShort(rem.dueDate)})`
            );
            const severityStyles =
              rem.severity === 'URGENT'
                ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300'
                : rem.severity === 'WARNING'
                  ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                  : rem.severity === 'SUCCESS'
                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                    : 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300';

            return (
              <div
                key={rem.id}
                data-testid={`reminder-item-${rem.id}`}
                className="bg-white dark:bg-slate-800 rounded-2xl p-3.5 border border-slate-100 dark:border-slate-700/60 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', severityStyles)}>
                    {getKindIcon(rem.kind)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug break-words">
                        {rem.title}
                      </p>
                      <span className={cn('px-2 py-0.5 rounded-lg text-[10px] font-bold', severityStyles)}>
                        {rem.badgeText}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{rem.subtitle}</p>
                    <div className="flex flex-wrap items-center gap-3 mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        سررسید: {formatJalaliShort(rem.dueDate)}
                      </span>
                      {canViewFinance && rem.amount !== undefined && rem.amount > 0 && (
                        <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                          {toPersianDigits(rem.amount.toLocaleString())} تومان
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Actions */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0 justify-end">
                  {rem.patientMobile && (
                    <a
                      href={`tel:${rem.patientMobile}`}
                      className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-slate-600"
                    >
                      <Phone className="w-3 h-3" />
                      تماس
                    </a>
                  )}
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-[11px] font-bold flex items-center gap-1"
                    >
                      <MessageCircle className="w-3 h-3" />
                      واتساپ
                    </a>
                  )}

                  {canViewFinance && rem.kind === 'CLEARING_CHEQUE' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        data-testid={`reminder-action-clear-cheque-${rem.refId}`}
                        onClick={() => handleQuickAction(rem)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isBusy ? 'در حال ثبت...' : 'پاس شد'}
                      </button>
                      {!rem.id.includes('bounced') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => {
                            triggerHaptic('warning');
                            updateChequeStatus(rem.refId, 'BOUNCED');
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 text-[11px] font-bold flex items-center gap-1"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          برگشت
                        </button>
                      )}
                    </>
                  )}

                  {canViewFinance && rem.kind === 'GUARANTEE_CHEQUE' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickAction(rem)}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      {isBusy ? 'در حال ثبت...' : 'ثبت استرداد'}
                    </button>
                  )}

                  {canViewFinance && rem.kind === 'INSTALLMENT' && rem.secondaryRefId && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickAction(rem)}
                      className="px-2.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isBusy ? 'در حال ثبت...' : 'ثبت پرداخت قسط'}
                    </button>
                  )}

                  {rem.kind === 'LAB' && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleQuickAction(rem)}
                      className="px-2.5 py-1.5 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-700 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {isBusy ? 'در حال ثبت...' : 'دریافت از لابراتوار'}
                    </button>
                  )}

                  {rem.kind === 'CUSTOM' && (
                    <>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleQuickAction(rem)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        انجام شد
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          deleteCustomReminder(rem.refId);
                        }}
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-500 hover:text-rose-600"
                        title="حذف"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}

                  <button
                    type="button"
                    data-testid={`reminder-snooze-btn-${rem.id}`}
                    onClick={() => {
                      triggerHaptic('light');
                      snoozeReminder(rem.id, 24);
                    }}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-200 dark:hover:bg-slate-600"
                  >
                    <AlarmClock className="w-3 h-3" />
                    تعویق ۲۴س
                  </button>

                  {rem.actionRoute && (
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('light');
                        navigate(rem.actionRoute!);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 hover:bg-slate-50"
                    >
                      <ArrowUpLeft className="w-3 h-3" />
                      مشاهده بخش
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Completed Custom Reminders */}
      {completedCustom.length > 0 && (
        <div className="bg-slate-50 dark:bg-slate-800/40 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/50 space-y-2">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            یادآوری‌های انجام‌شده ({toPersianDigits(completedCustom.length)})
          </p>
          {completedCustom.map((rem) => (
            <div
              key={rem.id}
              className="flex items-center justify-between gap-2 bg-white dark:bg-slate-800 px-3 py-2 rounded-xl text-xs"
            >
              <div className="min-w-0">
                <p className="font-bold text-slate-400 line-through truncate">{rem.title}</p>
                <p className="text-[10px] text-slate-400">{formatJalaliShort(rem.dueDate)}</p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => toggleCustomReminderDone(rem.id)}
                  className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                >
                  بازگردانی
                </button>
                <button
                  type="button"
                  onClick={() => deleteCustomReminder(rem.id)}
                  className="p-1 text-slate-400 hover:text-rose-500"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add Custom Reminder Modal (iPhone Full-Screen Standard) */}
      {isAddModalOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <BellRing className="w-4 h-4 text-red-600" />
                افزودن یادآوری هوشمند
              </h3>
              <button
                type="button"
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustom} className="p-5 pb-safe space-y-3.5 flex-1 min-h-0 overflow-y-auto">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  عنوان یادآوری *
                </label>
                <input
                  required
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                  placeholder="مثلاً: پیگیری مرحله هیلینگ یا تحویل پروتز بیمار"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    دسته‌بندی
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm((s) => ({ ...s, category: e.target.value as any }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="FOLLOW_UP">پیگیری درمان</option>
                    <option value="APPOINTMENT">نوبت‌دهی</option>
                    {canViewFinance && <option value="CHEQUE">پیگیری چک</option>}
                    {canViewFinance && <option value="INSTALLMENT">پیگیری قسط</option>}
                    {canViewFinance && <option value="DEBT">وصول بدهی</option>}
                    <option value="OTHER">سایر</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    اولویت
                  </label>
                  <select
                    value={form.priority}
                    onChange={(e) => setForm((s) => ({ ...s, priority: e.target.value as any }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  >
                    <option value="HIGH">فوری (قرمز)</option>
                    <option value="MEDIUM">متوسط</option>
                    <option value="LOW">عادی</option>
                  </select>
                </div>
              </div>

              <PatientSelectorField
                label="بیمار مرتبط (اختیاری)"
                accent="red"
                allowEmpty
                emptyLabel="بدون بیمار خاص"
                placeholder="بدون بیمار خاص (کلیک برای انتخاب)"
                testId="reminder-patient-selector"
                value={form.patientId}
                onChange={(id) => setForm((s) => ({ ...s, patientId: id }))}
              />

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    تاریخ سررسید ({formatJalaliShort(form.dueDate)})
                  </label>
                  <input
                    required
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm((s) => ({ ...s, dueDate: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    هشدار چند روز قبل
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={30}
                    value={form.daysBefore}
                    onChange={(e) => setForm((s) => ({ ...s, daysBefore: Math.max(0, Number(e.target.value) || 0) }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  توضیحات
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm((s) => ({ ...s, description: e.target.value }))}
                  placeholder="جزئیات پیگیری..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm shadow-md"
              >
                ثبت یادآوری
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

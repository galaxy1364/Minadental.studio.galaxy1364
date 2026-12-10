import React, { useMemo, useState } from 'react';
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
  Settings2,
  ShieldCheck,
  Trash2,
  X,
  AlertTriangle,
} from 'lucide-react';
import { useAppStore } from '../../store';
import { CustomReminder } from '../../types';
import { cn, toPersianDigits, triggerHaptic } from '../../utils';
import {
  buildLiveReminders,
  formatJalaliShort,
  LiveReminderItem,
  LiveReminderKind,
} from '../../utils/financeEngine';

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
    reminderSettings,
    updateReminderSettings,
    addCustomReminder,
    toggleCustomReminderDone,
    deleteCustomReminder,
    updateChequeStatus,
    payInstallmentItem,
  } = useAppStore();

  const [filterKind, setFilterKind] = useState<'ALL' | 'CLINIC' | LiveReminderKind>('ALL');
  const [showSettings, setShowSettings] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [notifStatusMsg, setNotifStatusMsg] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    description: '',
    category: 'FOLLOW_UP' as CustomReminder['category'],
    patientId: '',
    dueDate: new Date(Date.now() + 86400000).toISOString().split('T')[0],
    daysBefore: 2,
    priority: 'HIGH' as CustomReminder['priority'],
  });

  const liveReminders = useMemo(
    () =>
      buildLiveReminders({
        cheques,
        installmentPlans,
        appointments,
        customReminders,
        patients,
        labOrders,
        implantCases,
        inventoryItems,
        personalFinance,
        settings: reminderSettings,
      }),
    [
      cheques,
      installmentPlans,
      appointments,
      customReminders,
      patients,
      labOrders,
      implantCases,
      inventoryItems,
      personalFinance,
      reminderSettings,
    ]
  );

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
    const chequesCount = liveReminders.filter(
      (r) => r.kind === 'CLEARING_CHEQUE' || r.kind === 'GUARANTEE_CHEQUE'
    ).length;
    const instCount = liveReminders.filter((r) => r.kind === 'INSTALLMENT').length;
    const apptCount = liveReminders.filter((r) => r.kind === 'APPOINTMENT').length;
    const customCount = liveReminders.filter((r) => r.kind === 'CUSTOM').length;
    const clinicCount = liveReminders.filter(
      (r) =>
        r.kind === 'LAB' ||
        r.kind === 'IMPLANT' ||
        r.kind === 'INVENTORY' ||
        r.kind === 'PERSONAL_FINANCE'
    ).length;
    return { urgent, chequesCount, instCount, apptCount, customCount, clinicCount };
  }, [liveReminders]);

  const completedCustom = useMemo(
    () => customReminders.filter((r) => r.isDone),
    [customReminders]
  );

  const handleToggleBrowserNotifications = async () => {
    triggerHaptic('light');
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotifStatusMsg('مرورگر شما از اعلان سیستمی پشتیبانی نمی‌کند.');
      return;
    }

    if (reminderSettings.browserNotificationsEnabled) {
      updateReminderSettings({ browserNotificationsEnabled: false });
      setNotifStatusMsg('اعلان مرورگر غیرفعال شد.');
      return;
    }

    if (Notification.permission === 'granted') {
      updateReminderSettings({ browserNotificationsEnabled: true });
      setNotifStatusMsg('اعلان هوشمند مرورگر فعال شد.');
      new Notification('مینا دنتال — سیستم یادآوری فعال است', {
        body: `هم‌اکنون ${toPersianDigits(counts.urgent)} یادآوری فوری در لیست شما قرار دارد.`,
      });
      return;
    }

    if (Notification.permission === 'denied') {
      setNotifStatusMsg('دسترسی اعلان در تنظیمات مرورگر مسدود شده است.');
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission === 'granted') {
      updateReminderSettings({ browserNotificationsEnabled: true });
      setNotifStatusMsg('اعلان هوشمند مرورگر با موفقیت فعال شد.');
      new Notification('مینا دنتال — یادآوری فعال شد', {
        body: 'سررسید چک‌ها، اقساط و نوبت‌های مهم به شما یادآوری می‌شود.',
      });
    } else {
      setNotifStatusMsg('اجازه نمایش اعلان داده نشد.');
    }
  };

  const handleCreateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.dueDate) return;
    triggerHaptic('success');
    await addCustomReminder({
      title: form.title.trim(),
      description: form.description.trim() || undefined,
      category: form.category,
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
    triggerHaptic('success');
    if (rem.kind === 'CLEARING_CHEQUE') {
      await updateChequeStatus(rem.refId, 'CLEARED');
    } else if (rem.kind === 'GUARANTEE_CHEQUE') {
      await updateChequeStatus(rem.refId, 'RETURNED');
    } else if (rem.kind === 'INSTALLMENT' && rem.secondaryRefId) {
      await payInstallmentItem(rem.refId, rem.secondaryRefId, 'CARD');
    } else if (rem.kind === 'CUSTOM') {
      toggleCustomReminderDone(rem.refId);
    }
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
      case 'IMPLANT':
      case 'INVENTORY':
      case 'PERSONAL_FINANCE':
        return <AlertTriangle className="w-4 h-4" />;
      case 'CUSTOM':
      default:
        return <BellRing className="w-4 h-4" />;
    }
  };

  return (
    <div className="space-y-3 pb-24">
      {/* Top Action & Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">یادآوری فوری / معوق</p>
          <p className="text-lg font-black text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
            {toPersianDigits(counts.urgent)} <span className="text-[10px] font-medium">مورد</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">چک‌های نزدیک / سررسید</p>
          <p className="text-lg font-black text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
            {toPersianDigits(counts.chequesCount)} <span className="text-[10px] font-medium">فقره</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">اقساط در آستانه موعد</p>
          <p className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-0.5 tabular-nums">
            {toPersianDigits(counts.instCount)} <span className="text-[10px] font-medium">قسط</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">لابراتوار، ایمپلنت و انبار</p>
          <p className="text-lg font-black text-teal-600 dark:text-teal-400 mt-0.5 tabular-nums">
            {toPersianDigits(counts.clinicCount + counts.apptCount + counts.customCount)} <span className="text-[10px] font-medium">مورد</span>
          </p>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { id: 'ALL', label: `همه (${toPersianDigits(liveReminders.length)})` },
            { id: 'CLEARING_CHEQUE', label: `چک‌ها (${toPersianDigits(counts.chequesCount)})` },
            { id: 'INSTALLMENT', label: `اقساط (${toPersianDigits(counts.instCount)})` },
            { id: 'CLINIC', label: `کلینیک و انبار (${toPersianDigits(counts.clinicCount)})` },
            { id: 'CUSTOM', label: `سفارشی (${toPersianDigits(counts.customCount)})` },
            { id: 'APPOINTMENT', label: `نوبت امروز (${toPersianDigits(counts.apptCount)})` },
          ].map((chip) => (
            <button
              key={chip.id}
              onClick={() => {
                triggerHaptic('light');
                setFilterKind(chip.id as any);
              }}
              className={cn(
                'px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors',
                filterKind === chip.id
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
              )}
            >
              {chip.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              triggerHaptic('light');
              setShowSettings((v) => !v);
            }}
            className={cn(
              'px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border transition-colors',
              showSettings
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 border-transparent'
                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
            )}
          >
            <Settings2 className="w-3.5 h-3.5" />
            تنظیم روز یادآوری
          </button>
          <button
            onClick={() => {
              triggerHaptic('light');
              setIsAddModalOpen(true);
            }}
            className="px-3 py-1.5 rounded-xl text-[11px] font-bold bg-teal-600 hover:bg-teal-700 text-white flex items-center gap-1 shadow-sm"
          >
            <Plus className="w-3.5 h-3.5" />
            یادآوری جدید
          </button>
        </div>
      </div>

      {/* Reminder Settings Panel */}
      {showSettings && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-4 border border-slate-200 dark:border-slate-700 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
              <Bell className="w-4 h-4 text-teal-600" />
              بازه زمانی پیش‌فرض یادآوری‌ها (چند روز قبل از سررسید)
            </h4>
            <button
              onClick={handleToggleBrowserNotifications}
              className={cn(
                'px-3 py-1.5 rounded-xl text-[11px] font-bold transition-colors',
                reminderSettings.browserNotificationsEnabled
                  ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                  : 'bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200'
              )}
            >
              {reminderSettings.browserNotificationsEnabled ? 'اعلان مرورگر: روشن' : 'فعال‌سازی اعلان مرورگر'}
            </button>
          </div>

          {notifStatusMsg && (
            <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-900/30 px-3 py-1.5 rounded-xl">
              {notifStatusMsg}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-slate-50 dark:bg-slate-900/50 p-3 rounded-xl">
              <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1.5">
                چک پاس‌شونده (روز قبل)
              </label>
              <input
                type="number"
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
          </div>
        </div>
      )}

      {/* Live Reminders Feed */}
      {filteredReminders.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl p-8 text-center border border-slate-100 dark:border-slate-700/60">
          <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
          <p className="text-sm font-bold text-slate-800 dark:text-white">هیچ یادآوری فعالی در این بخش نیست</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            با نزدیک شدن به موعد چک‌ها یا اقساط، به صورت خودکار اینجا نمایش داده می‌شوند.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {filteredReminders.map((rem) => {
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
                className="bg-white dark:bg-slate-800 rounded-2xl p-3.5 border border-slate-100 dark:border-slate-700/60 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <div className={cn('w-9 h-9 rounded-xl flex items-center justify-center shrink-0', severityStyles)}>
                    {getKindIcon(rem.kind)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white truncate">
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
                      {rem.amount !== undefined && rem.amount > 0 && (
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

                  {rem.kind === 'CLEARING_CHEQUE' && (
                    <>
                      <button
                        onClick={() => handleQuickAction(rem)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        پاس شد
                      </button>
                      {!rem.id.includes('bounced') && (
                        <button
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

                  {rem.kind === 'GUARANTEE_CHEQUE' && (
                    <button
                      onClick={() => handleQuickAction(rem)}
                      className="px-2.5 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      ثبت استرداد
                    </button>
                  )}

                  {rem.kind === 'INSTALLMENT' && rem.secondaryRefId && (
                    <button
                      onClick={() => handleQuickAction(rem)}
                      className="px-2.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      ثبت پرداخت قسط
                    </button>
                  )}

                  {rem.kind === 'CUSTOM' && (
                    <>
                      <button
                        onClick={() => handleQuickAction(rem)}
                        className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold flex items-center gap-1"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        انجام شد
                      </button>
                      <button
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
                  onClick={() => toggleCustomReminderDone(rem.id)}
                  className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                >
                  بازگردانی
                </button>
                <button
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

      {/* Add Custom Reminder Modal */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-[90] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden max-h-[90dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <BellRing className="w-4 h-4 text-teal-600" />
                افزودن یادآوری هوشمند
              </h3>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateCustom} className="p-5 space-y-3.5 overflow-y-auto">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  عنوان یادآوری *
                </label>
                <input
                  required
                  type="text"
                  value={form.title}
                  onChange={(e) => setForm((s) => ({ ...s, title: e.target.value }))}
                  placeholder="مثلاً: پیگیری تسویه بدهی یا چک بیمار"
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
                    <option value="CHEQUE">پیگیری چک</option>
                    <option value="INSTALLMENT">پیگیری قسط</option>
                    <option value="DEBT">وصول بدهی</option>
                    <option value="FOLLOW_UP">پیگیری درمان</option>
                    <option value="APPOINTMENT">نوبت‌دهی</option>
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

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                  بیمار مرتبط (اختیاری)
                </label>
                <select
                  value={form.patientId}
                  onChange={(e) => setForm((s) => ({ ...s, patientId: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white"
                >
                  <option value="">بدون بیمار خاص</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({toPersianDigits(p.fileNumber)})
                    </option>
                  ))}
                </select>
              </div>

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
                className="w-full py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm shadow-md"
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

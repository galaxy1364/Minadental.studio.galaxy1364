import React, { useMemo, useState, useEffect, useRef } from 'react';
import {
  Bell,
  Calendar,
  Clock,
  X,
  FileCheck2,
  ShieldCheck,
  CreditCard,
  BellRing,
  CheckCircle2,
  Phone,
  ChevronLeft,
  FlaskConical,
  Wrench,
  Package,
  Wallet,
  Stethoscope,
  AlarmClock,
  Smartphone,
  MessageCircle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import {
  buildLiveReminders,
  formatJalaliShort,
  isFinancialReminderItem,
  LiveReminderItem,
  LiveReminderKind,
} from '../utils/financeEngine';
import { getPhoneNotificationStatus } from '../utils/phoneNotifications';

type DrawerFilter = 'ALL' | 'CHEQUES' | 'INSTALLMENT' | 'APPOINTMENT' | 'CLINIC' | 'RECALL' | 'CUSTOM';

export function NotificationsPopover() {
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
    updateChequeStatus,
    payInstallmentItem,
    toggleCustomReminderDone,
    updateLabOrderStatus,
    snoozeReminder,
  } = useAppStore();

  const [isOpen, setIsOpen] = useState(false);
  const [filter, setFilter] = useState<DrawerFilter>('ALL');
  const [busyIds, setBusyIds] = useState<Record<string, boolean>>({});
  const busyIdsRef = useRef<Set<string>>(new Set());
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const phoneStatus = useMemo(() => getPhoneNotificationStatus(), [isOpen]);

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

  const urgentCount = useMemo(
    () => liveReminders.filter((r) => r.severity === 'URGENT').length,
    [liveReminders]
  );

  const filterChips = useMemo(() => {
    const base: Array<{ id: DrawerFilter; label: string }> = [
      { id: 'ALL', label: 'همه' },
    ];
    if (canViewFinance) {
      base.push({ id: 'CHEQUES', label: 'چک‌ها' });
      base.push({ id: 'INSTALLMENT', label: 'اقساط' });
    }
    base.push(
      { id: 'APPOINTMENT', label: 'نوبت‌ها' },
      { id: 'CLINIC', label: 'کلینیک و انبار' },
      { id: 'RECALL', label: 'چکاپ ۶ماهه' },
      { id: 'CUSTOM', label: 'سفارشی' }
    );
    return base;
  }, [canViewFinance]);

  useEffect(() => {
    if (!canViewFinance && (filter === 'CHEQUES' || filter === 'INSTALLMENT')) {
      setFilter('ALL');
    }
  }, [canViewFinance, filter]);

  const filtered = useMemo(() => {
    return liveReminders.filter((item) => {
      if (filter === 'ALL') return true;
      if (filter === 'CHEQUES') {
        return item.kind === 'CLEARING_CHEQUE' || item.kind === 'GUARANTEE_CHEQUE';
      }
      if (filter === 'CLINIC') {
        return (
          item.kind === 'LAB' ||
          item.kind === 'IMPLANT' ||
          item.kind === 'INVENTORY' ||
          item.kind === 'PERSONAL_FINANCE'
        );
      }
      return item.kind === filter;
    });
  }, [liveReminders, filter]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsOpen(false);
    };
    if (isOpen) {
      document.addEventListener('keydown', onKeyDown);
    }
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isOpen]);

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

  const renderIcon = (kind: LiveReminderKind) => {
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
    <>
      {/* Bell Trigger Button */}
      <button
        type="button"
        onClick={() => {
          triggerHaptic('light');
          setIsOpen(true);
        }}
        aria-label="اعلان‌ها و یادآوری‌های زنده"
        className={cn(
          'relative p-2 rounded-xl transition-all',
          urgentCount > 0
            ? 'bg-rose-50 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/50'
            : 'bg-red-50/70 dark:bg-slate-800 text-red-600 dark:text-red-400 hover:bg-red-100/70 dark:hover:bg-slate-700'
        )}
      >
        <Bell className={cn('w-4 h-4 sm:w-5 sm:h-5', urgentCount > 0 && 'animate-bell-swing')} />
        {liveReminders.length > 0 && (
          <span
            className={cn(
              'absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 flex items-center justify-center text-[10px] font-black text-white rounded-full ring-2 ring-white dark:ring-slate-900 tabular-nums',
              urgentCount > 0 ? 'bg-rose-500' : 'bg-red-600'
            )}
          >
            {toPersianDigits(liveReminders.length)}
          </span>
        )}
      </button>

      {/* Slide-Over Side Drawer (iPhone Full-Height & Swipe-to-Dismiss) */}
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex justify-end" dir="rtl">
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-slate-900/45 backdrop-blur-xs transition-opacity"
            onClick={() => setIsOpen(false)}
          />

          {/* Drawer Panel (Slides from left in RTL layout, swipe left to close) */}
          <div
            data-testid="notifications-side-drawer"
            onTouchStart={(e) => {
              const t = e.touches[0];
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY };
            }}
            onTouchMove={(e) => {
              if (!touchStartRef.current) return;
              const t = e.touches[0];
              if (!t) return;
              const dx = t.clientX - touchStartRef.current.x;
              const dy = t.clientY - touchStartRef.current.y;
              if (dx < -72 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                touchStartRef.current = null;
                triggerHaptic('light');
                setIsOpen(false);
              }
            }}
            onTouchEnd={() => {
              touchStartRef.current = null;
            }}
            className="relative mr-auto w-full sm:max-w-md bg-white dark:bg-slate-900 h-[100dvh] pt-safe shadow-2xl flex flex-col animate-in slide-in-from-left duration-200 border-r border-slate-200/70 dark:border-slate-800"
          >
            {/* Header */}
            <div className="px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-l from-red-50/80 via-white to-amber-50/40 dark:from-red-950/30 dark:via-slate-900 dark:to-slate-900 shrink-0 gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="w-9 h-9 rounded-xl bg-red-600 text-white flex items-center justify-center shadow-sm shrink-0">
                  <BellRing className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <h3 className="font-black text-sm text-slate-900 dark:text-white truncate">
                    مرکز یادآوری هوشمند
                  </h3>
                  <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      {toPersianDigits(liveReminders.length)} فعال • {toPersianDigits(urgentCount)} فوری
                    </span>
                    <Link
                      to="/reminders?tab=SETTINGS"
                      onClick={() => setIsOpen(false)}
                      className={cn(
                        'inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-bold',
                        phoneStatus.permission === 'granted' && reminderSettings.browserNotificationsEnabled
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                      )}
                    >
                      <Smartphone className="w-3 h-3" />
                      {phoneStatus.permission === 'granted' && reminderSettings.browserNotificationsEnabled
                        ? 'اعلان گوشی فعال'
                        : 'تنظیم اعلان گوشی'}
                    </Link>
                  </div>
                </div>
              </div>
              <button
                type="button"
                aria-label="بستن پنل اعلان‌ها"
                onClick={() => setIsOpen(false)}
                className="p-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Filter Chips */}
            <div className="px-3 py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center gap-1.5 overflow-x-auto no-scrollbar shrink-0">
              {filterChips.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setFilter(t.id);
                  }}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors',
                    filter === t.id
                      ? 'bg-red-600 text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                  )}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {/* Reminders List */}
            <div className="flex-1 min-h-0 overflow-y-auto p-3 space-y-2.5">
              {filtered.length === 0 ? (
                <div className="py-12 text-center">
                  <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2 opacity-80" />
                  <p className="text-sm font-bold text-slate-800 dark:text-slate-200">
                    همه موارد این بخش بررسی شده‌اند
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    {canViewFinance
                      ? 'سررسید چک‌ها، اقساط، لابراتوار و چکاپ‌ها خودکار اینجا ظاهر می‌شوند.'
                      : 'نوبت‌ها، پیگیری لابراتوار، ایمپلنت و چکاپ‌های بیمار خودکار اینجا ظاهر می‌شوند.'}
                  </p>
                </div>
              ) : (
                filtered.map((rem) => {
                  const isBusy = Boolean(busyIds[rem.id]);
                  const waUrl = toWhatsAppUrl(
                    rem.patientMobile,
                    `با سلام از کلینیک مینادنتال؛ یادآوری ${rem.title} (${formatJalaliShort(rem.dueDate)})`
                  );
                  const tone =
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
                      className="p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/60 dark:border-slate-700/60 space-y-2"
                    >
                      <div className="flex items-start gap-2.5">
                        <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0', tone)}>
                          {renderIcon(rem.kind)}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1.5">
                            <p className="text-xs font-black text-slate-900 dark:text-white leading-snug break-words">
                              {rem.title}
                            </p>
                            <span className={cn('px-1.5 py-0.5 rounded-md text-[10px] font-bold shrink-0', tone)}>
                              {rem.badgeText}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                            {rem.subtitle}
                          </p>
                          <div className="flex items-center justify-between mt-1.5 text-[10px] text-slate-500 dark:text-slate-400">
                            <span className="flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              {formatJalaliShort(rem.dueDate)}
                            </span>
                            {rem.amount !== undefined && rem.amount > 0 && canViewFinance && (
                              <span className="font-black text-slate-800 dark:text-slate-200 tabular-nums">
                                {toPersianDigits(rem.amount.toLocaleString())} تومان
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Quick Action Row */}
                      <div className="flex items-center flex-wrap gap-1.5 pt-1 border-t border-slate-200/60 dark:border-slate-700/60">
                        {rem.patientMobile && (
                          <a
                            href={`tel:${rem.patientMobile}`}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1"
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
                            className="px-2 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-[10px] font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1"
                          >
                            <MessageCircle className="w-3 h-3" />
                            واتساپ
                          </a>
                        )}

                        {canViewFinance && rem.kind === 'CLEARING_CHEQUE' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickAction(rem)}
                            className="flex-1 py-1 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10px] font-bold"
                          >
                            {isBusy ? 'در حال ثبت...' : 'تأیید پاس شدن چک'}
                          </button>
                        )}
                        {canViewFinance && rem.kind === 'GUARANTEE_CHEQUE' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickAction(rem)}
                            className="flex-1 py-1 px-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-[10px] font-bold"
                          >
                            {isBusy ? 'در حال ثبت...' : 'ثبت استرداد ضمانت'}
                          </button>
                        )}
                        {canViewFinance && rem.kind === 'INSTALLMENT' && rem.secondaryRefId && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickAction(rem)}
                            className="flex-1 py-1 px-2 rounded-lg bg-red-600 hover:bg-red-700 disabled:opacity-50 text-white text-[10px] font-bold"
                          >
                            {isBusy ? 'در حال ثبت...' : 'ثبت پرداخت قسط'}
                          </button>
                        )}
                        {rem.kind === 'LAB' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickAction(rem)}
                            className="flex-1 py-1 px-2 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-700 disabled:opacity-50 text-white text-[10px] font-bold"
                          >
                            {isBusy ? 'در حال ثبت...' : 'دریافت از لابراتوار'}
                          </button>
                        )}
                        {rem.kind === 'CUSTOM' && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleQuickAction(rem)}
                            className="flex-1 py-1 px-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-[10px] font-bold"
                          >
                            انجام شد
                          </button>
                        )}

                        <button
                          type="button"
                          data-testid="notif-snooze-btn"
                          onClick={() => {
                            triggerHaptic('light');
                            snoozeReminder(rem.id, 24);
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-200/70 dark:bg-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1"
                        >
                          <AlarmClock className="w-3 h-3" />
                          تعویق ۲۴س
                        </button>

                        {rem.actionRoute && (
                          <Link
                            to={rem.actionRoute}
                            onClick={() => setIsOpen(false)}
                            className="px-2 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200"
                          >
                            مشاهده
                          </Link>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Footer Links */}
            <div className="p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-800/40 grid grid-cols-2 gap-2 shrink-0">
              <Link
                to="/reminders"
                onClick={() => setIsOpen(false)}
                className="py-2.5 px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center justify-center gap-1"
              >
                مرکز یادآوری کامل
                <ChevronLeft className="w-3.5 h-3.5" />
              </Link>
              <Link
                to="/reminders?tab=SETTINGS"
                onClick={() => setIsOpen(false)}
                className="py-2.5 px-3 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-1"
              >
                تنظیمات اعلان گوشی
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

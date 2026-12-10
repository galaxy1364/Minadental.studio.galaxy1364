import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store';
import {
  Calendar,
  Clock,
  Package,
  Activity,
  ChevronLeft,
  CheckCircle2,
  DollarSign,
  FlaskConical,
  CreditCard,
  AlertTriangle,
  Plus,
  Stethoscope,
  UserPlus,
  ShieldAlert,
  Wrench,
  Wallet,
  CalendarDays,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { format, isSameDay } from 'date-fns-jalali';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

import { cn, triggerHaptic, toPersianDigits, getPatientMedicalFlags } from '../utils';
import {
  buildLiveReminders,
  formatJalaliShort,
  getPatientFinancialSummary,
  isFinancialReminderItem,
  LiveReminderKind,
} from '../utils/financeEngine';
import { PersianCalendar } from '../components/PersianCalendar';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { PaymentModal } from '../components/PaymentModal';

function aggregateMonthlyRevenue(
  transactions: { status?: string; type?: string; amount?: number; date?: string }[]
) {
  const monthlyRevenue: Record<string, number> = {};
  transactions.forEach((t) => {
    if (t.status === 'COMPLETED' && t.type === 'PAYMENT' && (t.amount || 0) > 0 && t.date) {
      const dateObj = new Date(t.date);
      if (!isNaN(dateObj.getTime())) {
        const month = format(dateObj, 'MMMM');
        monthlyRevenue[month] = (monthlyRevenue[month] || 0) + (t.amount || 0);
      }
    }
  });
  return Object.keys(monthlyRevenue).map((month) => ({
    month,
    revenue: monthlyRevenue[month],
  }));
}

const OPERATORY_UNITS = [
  { id: 'BLUE', label: 'یونیت آبی', accent: 'text-sky-700 dark:text-sky-300', tint: 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200/80 dark:border-sky-900/60' },
  { id: 'YELLOW', label: 'یونیت زرد', accent: 'text-amber-700 dark:text-amber-300', tint: 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-900/60' },
  { id: 'PURPLE', label: 'یونیت بنفش', accent: 'text-violet-700 dark:text-violet-300', tint: 'bg-violet-50/70 dark:bg-violet-950/30 border-violet-200/80 dark:border-violet-900/60' },
] as const;

const ROLE_LABELS: Record<string, string> = {
  MANAGER: 'مدیر کلینیک',
  DOCTOR: 'پزشک معالج',
  SECRETARY: 'پذیرش و صندوق',
  ASSISTANT: 'دستیار بالینی',
  ACCOUNTANT: 'حسابدار',
  LAB: 'واحد لابراتوار',
  INVENTORY: 'مسئول انبار',
};

const IMPLANT_STAGE_STEPS = [
  { id: 'SURGERY', label: 'جراحی' },
  { id: 'HEALING', label: 'هیلینگ' },
  { id: 'IMPRESSION', label: 'قالب‌گیری' },
  { id: 'CROWN', label: 'روکش' },
] as const;

const IMPLANT_STAGE_ORDER: Record<string, number> = {
  SURGERY: 0,
  HEALING: 1,
  IMPRESSION: 2,
  ABUTMENT: 2,
  CROWN: 3,
  COMPLETED: 4,
};

const LAB_STAGE_STEPS = [
  { id: 'SENT', label: 'ارسال' },
  { id: 'RECEIVED', label: 'دریافت' },
  { id: 'QC', label: 'کنترل کیفی' },
  { id: 'DELIVERED', label: 'تحویل' },
] as const;

const LAB_STAGE_ORDER: Record<string, number> = {
  SENT: 0,
  DELAYED: 0,
  RECEIVED: 1,
  QC: 2,
  REWORK: 1,
  DELIVERED: 3,
};

export default function Dashboard() {
  const {
    patients,
    doctors,
    appointments,
    currentUser,
    updateAppointmentStatus,
    treatmentRecords,
    financeTransactions,
    inventoryItems,
    implantCases,
    labOrders,
    cheques,
    installmentPlans,
    customReminders,
    personalFinance,
    reminderSettings,
    canManageAppointments,
    canViewFinance,
    canRecordTreatments,
  } = useAppStore();

  const navigate = useNavigate();
  const today = useMemo(() => new Date(), []);

  const [selectedDate, setSelectedDate] = useState(new Date());
  const [isQuickApptOpen, setIsQuickApptOpen] = useState(false);
  const [paymentTarget, setPaymentTarget] = useState<{ patientId?: string; defaultAmount?: number } | null>(null);
  const [pipelineTab, setPipelineTab] = useState<'ALL' | 'WAITING' | 'CLINIC' | 'CASHIER'>('ALL');
  const [isMobileCalendarOpen, setIsMobileCalendarOpen] = useState(false);

  const patientMap = useMemo(() => {
    const m = new Map<string, (typeof patients)[number]>();
    for (const p of patients) m.set(p.id, p);
    return m;
  }, [patients]);

  const doctorMap = useMemo(() => {
    const m = new Map<string, (typeof doctors)[number]>();
    for (const d of doctors) m.set(d.id, d);
    return m;
  }, [doctors]);

  const revenueData = useMemo(
    () => (canViewFinance ? aggregateMonthlyRevenue(financeTransactions) : []),
    [financeTransactions, canViewFinance]
  );

  // Today's live cash register metrics (strictly for finance-authorized roles)
  const todayCashStats = useMemo(() => {
    if (!canViewFinance) return { total: 0, card: 0, other: 0, count: 0 };
    let total = 0;
    let card = 0;
    let other = 0;
    let count = 0;
    for (const tx of financeTransactions) {
      if (tx.status !== 'COMPLETED' || tx.type !== 'PAYMENT' || !tx.date) continue;
      const d = new Date(tx.date);
      if (Number.isNaN(d.getTime()) || !isSameDay(d, today)) continue;
      total += tx.amount;
      count += 1;
      if (tx.method === 'CARD') card += tx.amount;
      else other += tx.amount;
    }
    return { total, card, other, count };
  }, [financeTransactions, canViewFinance, today]);

  const todayAppointments = useMemo(
    () =>
      appointments
        .filter((a) => {
          const d = new Date(a.date);
          return !Number.isNaN(d.getTime()) && isSameDay(d, today);
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [appointments, today]
  );

  const selectedDateAppointmentsCount = useMemo(
    () =>
      appointments.filter((a) => {
        const d = new Date(a.date);
        return !Number.isNaN(d.getTime()) && isSameDay(d, selectedDate);
      }).length,
    [appointments, selectedDate]
  );

  const waitingAppointments = useMemo(
    () => todayAppointments.filter((a) => a.status === 'BOOKED' || a.status === 'CONFIRMED'),
    [todayAppointments]
  );
  const inClinicAppointments = useMemo(
    () => todayAppointments.filter((a) => a.status === 'ARRIVED' || a.status === 'IN_UNIT' || a.status === 'TREATED'),
    [todayAppointments]
  );
  const cashierAppointments = useMemo(
    () => todayAppointments.filter((a) => a.status === 'PENDING_PAYMENT'),
    [todayAppointments]
  );
  const completedTodayCount = useMemo(
    () => todayAppointments.filter((a) => a.status === 'COMPLETED').length,
    [todayAppointments]
  );

  const lowStockItems = useMemo(
    () => inventoryItems.filter((i) => i.stock <= i.minStock),
    [inventoryItems]
  );

  const upcomingFinanceStats = useMemo(() => {
    if (!canViewFinance) return { dueSoonCount: 0, dueSoonAmount: 0, overdueInstallments: 0 };
    const horizonMs = Date.now() + 3 * 86400000;
    let dueSoonCount = 0;
    let dueSoonAmount = 0;
    for (const c of cheques) {
      if (c.chequeKind === 'CLEARING' && c.status === 'PENDING') {
        const dueMs = new Date(c.dueDate).getTime();
        if (dueMs <= horizonMs) {
          dueSoonCount += 1;
          dueSoonAmount += c.amount;
        }
      }
    }
    let overdueInstallments = 0;
    for (const pl of installmentPlans) {
      for (const item of pl.items) {
        if (item.status !== 'PAID' && new Date(item.dueDate).getTime() <= horizonMs) {
          overdueInstallments += 1;
          dueSoonAmount += item.amount;
        }
      }
    }
    return { dueSoonCount, dueSoonAmount, overdueInstallments };
  }, [cheques, installmentPlans, canViewFinance]);

  const activeImplants = useMemo(
    () => implantCases.filter((c) => c.stage !== 'COMPLETED').slice(0, 3),
    [implantCases]
  );
  const activeLabs = useMemo(
    () => labOrders.filter((l) => l.status !== 'DELIVERED'),
    [labOrders]
  );
  const delayedLabsCount = useMemo(
    () =>
      activeLabs.filter(
        (l) => l.status === 'DELAYED' || (l.status === 'SENT' && new Date(l.expectedDate).getTime() < Date.now())
      ).length,
    [activeLabs]
  );

  // Today's Urgent Action Queue (Role-filtered via canViewFinance)
  const urgentQueue = useMemo(() => {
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
      settings: reminderSettings,
    });
    const scoped = canViewFinance
      ? all
      : all.filter((r) => !isFinancialReminderItem(r));
    return scoped.slice(0, 6);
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
    reminderSettings,
    canViewFinance,
  ]);

  const calendarEvents = useMemo(
    () =>
      appointments.map((a) => {
        let type: 'normal' | 'warning' | 'success' = 'normal';
        if (a.status === 'NO_SHOW' || a.status === 'CANCELLED') type = 'warning';
        if (a.status === 'COMPLETED' || a.status === 'TREATED') type = 'success';
        return {
          date: new Date(a.date).toISOString().split('T')[0],
          type,
        };
      }),
    [appointments]
  );

  const getReminderLink = (kind: LiveReminderKind) => {
    switch (kind) {
      case 'CLEARING_CHEQUE':
      case 'GUARANTEE_CHEQUE':
        return '/finance?tab=CHEQUES';
      case 'INSTALLMENT':
        return '/finance?tab=INSTALLMENTS';
      case 'LAB':
        return '/lab';
      case 'IMPLANT':
        return '/implants';
      case 'INVENTORY':
        return '/inventory';
      case 'PERSONAL_FINANCE':
        return '/personal-finance';
      default:
        return '/appointments';
    }
  };

  const renderReminderIcon = (kind: LiveReminderKind) => {
    switch (kind) {
      case 'LAB':
        return <FlaskConical className="w-4 h-4 text-violet-600 dark:text-violet-300" />;
      case 'IMPLANT':
        return <Wrench className="w-4 h-4 text-sky-600 dark:text-sky-300" />;
      case 'INVENTORY':
        return <Package className="w-4 h-4 text-amber-600 dark:text-amber-300" />;
      case 'CLEARING_CHEQUE':
      case 'GUARANTEE_CHEQUE':
      case 'INSTALLMENT':
        return <CreditCard className="w-4 h-4 text-rose-600 dark:text-rose-300" />;
      case 'PERSONAL_FINANCE':
        return <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-300" />;
      default:
        return <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-300" />;
    }
  };

  return (
    <div
      className="pb-24 pt-2 px-3 sm:px-5 max-w-7xl mx-auto space-y-4"
      dir="rtl"
      data-testid={canViewFinance ? 'dashboard-full-command-view' : 'dashboard-clinical-only-view'}
    >
      {/* ZONE 1: Liquid-Glass Command Hero & Quick Actions */}
      <section className="bg-white/85 dark:bg-slate-900/85 backdrop-blur-md rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
              سلام، {currentUser?.name || 'همکار گرامی'}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1">
              <span>{ROLE_LABELS[currentUser?.role || 'MANAGER'] || 'کاربر کلینیک'}</span>
              <span aria-hidden="true">·</span>
              <span>امروز {toPersianDigits(format(today, 'EEEE d MMMM yyyy'))}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                {toPersianDigits(todayAppointments.length)} نوبت ثبت‌شده
              </span>
            </div>
          </div>

          {/* One-Click Clinical Quick Actions */}
          <div
            data-testid="dashboard-quick-actions"
            className="flex flex-wrap items-center gap-2"
          >
            <button
              type="button"
              data-testid="dashboard-quick-appt-btn"
              onClick={() => {
                triggerHaptic('light');
                setIsQuickApptOpen(true);
              }}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              نوبت جدید
            </button>

            {canViewFinance && (
              <button
                type="button"
                data-testid="dashboard-quick-pay-btn"
                onClick={() => {
                  triggerHaptic('light');
                  setPaymentTarget({});
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-white text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Wallet className="w-4 h-4" />
                دریافت وجه / چک
              </button>
            )}

            {canRecordTreatments && (
              <Link
                to="/treatments"
                onClick={() => triggerHaptic('light')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                ثبت درمان
              </Link>
            )}

            <Link
              to="/patients?new=1"
              onClick={() => triggerHaptic('light')}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-xs font-bold flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-4 h-4 text-sky-600 dark:text-sky-400" />
              پرونده جدید
            </Link>
          </div>
        </div>

        {/* ZONE 2: Role-Adaptive 4-Column Bento KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          {canViewFinance ? (
            <Link
              to="/finance"
              data-testid="dashboard-kpi-today-cash"
              className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 hover:border-teal-400 transition-colors"
            >
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">دریافتی امروز صندوق</p>
              <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                {toPersianDigits(todayCashStats.total.toLocaleString())}{' '}
                <span className="text-[10px] font-medium text-slate-500">تومان</span>
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums truncate">
                کارتخوان {toPersianDigits(todayCashStats.card.toLocaleString())} · نقد/واریز{' '}
                {toPersianDigits(todayCashStats.other.toLocaleString())}
              </p>
            </Link>
          ) : (
            <Link
              to="/appointments"
              className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 hover:border-teal-400 transition-colors"
            >
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">بیماران در درمانگاه</p>
              <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                {toPersianDigits(inClinicAppointments.length)}{' '}
                <span className="text-[10px] font-medium text-slate-500">نفر فعال</span>
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
                در انتظار پذیرش: {toPersianDigits(waitingAppointments.length)} نفر
              </p>
            </Link>
          )}

          <Link
            to="/appointments"
            className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 hover:border-teal-400 transition-colors"
          >
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">نوبت‌های امروز</p>
            <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {toPersianDigits(completedTodayCount)} / {toPersianDigits(todayAppointments.length)}
            </p>
            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums">
              درمانگاه {toPersianDigits(inClinicAppointments.length)} · انتظار {toPersianDigits(waitingAppointments.length)}
            </p>
          </Link>

          {canViewFinance ? (
            <Link
              to="/finance?tab=CHEQUES"
              className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 hover:border-teal-400 transition-colors"
            >
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">چک و اقساط ۷۲ ساعت آینده</p>
              <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                {toPersianDigits(upcomingFinanceStats.dueSoonCount + upcomingFinanceStats.overdueInstallments)}{' '}
                <span className="text-[10px] font-medium text-slate-500">مورد</span>
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 tabular-nums truncate">
                جمع {toPersianDigits(upcomingFinanceStats.dueSoonAmount.toLocaleString())} تومان
              </p>
            </Link>
          ) : (
            <Link
              to="/implants"
              className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 hover:border-teal-400 transition-colors"
            >
              <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">کیس‌های فعال ایمپلنت</p>
              <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
                {toPersianDigits(activeImplants.length)}{' '}
                <span className="text-[10px] font-medium text-slate-500">پرونده</span>
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                پیگیری جراحی، هیلینگ و قالب‌گیری
              </p>
            </Link>
          )}

          <Link
            to="/lab"
            className="p-3.5 rounded-2xl bg-slate-50/80 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 hover:border-teal-400 transition-colors"
          >
            <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">لابراتوار رفت و برگشت</p>
            <p className="text-lg sm:text-xl font-black text-slate-900 dark:text-white mt-1 tabular-nums">
              {toPersianDigits(activeLabs.length)}{' '}
              <span className="text-[10px] font-medium text-slate-500">کار فعال</span>
            </p>
            <p
              className={cn(
                'text-[10px] mt-1 font-bold tabular-nums',
                delayedLabsCount > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              {delayedLabsCount > 0
                ? `${toPersianDigits(delayedLabsCount)} سفارش دارای تأخیر`
                : 'همه سفارش‌ها طبق برنامه'}
            </p>
          </Link>
        </div>
      </section>

      {/* ZONE 3: Bento Command Center Main Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* PRIMARY 8-COL WORKSPACE */}
        <div className="xl:col-span-8 space-y-4">
          {/* LIVE MULTI-ROOM OPERATORY CHAIR GRID (OpenDentist-inspired Bento Module) */}
          <section
            data-testid="dashboard-operatory-grid"
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  وضعیت لحظه‌ای یونیت‌های درمان
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  نمای زنده ۳ یونیت کلینیک با هشدار پزشکی بیمار و ورود مستقیم به چارت پالمر
                </p>
              </div>
              <Link
                to="/appointments"
                className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-0.5 whitespace-nowrap"
              >
                نمای کامل نوبت‌ها
                <ChevronLeft className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {OPERATORY_UNITS.map((unit) => {
                const seated = todayAppointments.find(
                  (a) => a.unitId === unit.id && (a.status === 'IN_UNIT' || a.status === 'TREATED')
                );
                const nextUp = !seated
                  ? todayAppointments.find(
                      (a) => a.unitId === unit.id && (a.status === 'ARRIVED' || a.status === 'BOOKED' || a.status === 'CONFIRMED')
                    )
                  : undefined;

                const activeAppt = seated || nextUp;
                const patient = activeAppt?.patientId ? patientMap.get(activeAppt.patientId) : undefined;
                const doctor = activeAppt?.doctorId ? doctorMap.get(activeAppt.doctorId) : undefined;
                const medicalFlags = getPatientMedicalFlags(patient);
                const patientName = patient
                  ? `${patient.firstName} ${patient.lastName}`
                  : activeAppt?.tempPatient
                    ? `${activeAppt.tempPatient.firstName} ${activeAppt.tempPatient.lastName}`
                    : '';

                return (
                  <div
                    key={unit.id}
                    className={cn(
                      'rounded-2xl border p-3.5 flex flex-col justify-between gap-3 transition-colors',
                      seated ? unit.tint : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70'
                    )}
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className={cn('text-xs font-black', unit.accent)}>{unit.label}</span>
                        <span
                          className={cn(
                            'text-[10px] font-bold',
                            seated ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500 dark:text-slate-400'
                          )}
                        >
                          {seated ? 'مشغول روی یونیت' : nextUp ? 'آماده · نوبت بعدی' : 'آزاد'}
                        </span>
                      </div>

                      {activeAppt ? (
                        <div>
                          <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                            {patientName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate tabular-nums">
                            {activeAppt.type} · {toPersianDigits(format(new Date(activeAppt.date), 'HH:mm'))}
                            {doctor ? ` · ${doctor.name}` : ''}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                          نوبتی برای امروز روی این یونیت ثبت نشده است.
                        </p>
                      )}

                      {medicalFlags.length > 0 && (
                        <div className="px-2.5 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 text-[10px] font-bold text-rose-700 dark:text-rose-300 flex items-start gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span className="leading-snug">{medicalFlags.join(' · ')}</span>
                        </div>
                      )}
                    </div>

                    {seated && activeAppt ? (
                      <div className="flex items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                        {patient && (
                          <button
                            type="button"
                            data-testid={`dashboard-chair-chart-btn-${unit.id}`}
                            onClick={() => {
                              triggerHaptic('medium');
                              navigate(`/treatments?patientId=${patient.id}`);
                            }}
                            className="flex-1 min-h-[36px] px-2.5 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold flex items-center justify-center gap-1 transition-colors"
                          >
                            <Stethoscope className="w-3.5 h-3.5" />
                            چارت درمان
                          </button>
                        )}
                        {canManageAppointments && (
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic('success');
                              updateAppointmentStatus(activeAppt.id, 'PENDING_PAYMENT');
                            }}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold hover:bg-slate-50 dark:hover:bg-slate-700"
                          >
                            صندوق
                          </button>
                        )}
                      </div>
                    ) : nextUp ? (
                      <div className="pt-2 border-t border-slate-200/70 dark:border-slate-700/60">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic('medium');
                            updateAppointmentStatus(nextUp.id, 'IN_UNIT');
                          }}
                          className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-800 dark:text-slate-100 text-[11px] font-bold transition-colors"
                        >
                          فراخوان به یونیت
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </section>

          {/* TODAY'S PATIENT PIPELINE (WAITING -> CLINIC -> DIRECT CASHIER SETTLEMENT) */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                خط روند بیماران امروز
              </h2>

              {/* Segmented Filter Control */}
              <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800">
                {[
                  { id: 'ALL', label: 'همه' },
                  { id: 'WAITING', label: `انتظار (${toPersianDigits(waitingAppointments.length)})` },
                  { id: 'CLINIC', label: `درمانگاه (${toPersianDigits(inClinicAppointments.length)})` },
                  { id: 'CASHIER', label: `صندوق (${toPersianDigits(cashierAppointments.length)})` },
                ].map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setPipelineTab(t.id as typeof pipelineTab);
                    }}
                    className={cn(
                      'px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap transition-colors',
                      pipelineTab === t.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {/* Column 1: Waiting */}
              {(pipelineTab === 'ALL' || pipelineTab === 'WAITING') && (
                <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-slate-700/60">
                    <h3 className="text-xs font-black text-slate-700 dark:text-slate-200">در انتظار پذیرش</h3>
                    <span className="text-xs font-black text-slate-500 tabular-nums">
                      {toPersianDigits(waitingAppointments.length)}
                    </span>
                  </div>
                  {waitingAppointments.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-4 text-center">بیماری در صف پذیرش نیست.</p>
                  ) : (
                    <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                      {waitingAppointments.map((appt) => {
                        const patient = appt.patientId ? patientMap.get(appt.patientId) : undefined;
                        const flags = getPatientMedicalFlags(patient);
                        return (
                          <div key={appt.id} className="py-2.5 first:pt-1 last:pb-0 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                  {patient
                                    ? `${patient.firstName} ${patient.lastName}`
                                    : appt.tempPatient
                                      ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                                      : 'ناشناس'}
                                </p>
                                <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                                  {appt.type} · {toPersianDigits(format(new Date(appt.date), 'HH:mm'))}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  triggerHaptic('medium');
                                  updateAppointmentStatus(appt.id, 'ARRIVED');
                                }}
                                className="px-2.5 py-1.5 rounded-lg bg-amber-100/80 hover:bg-amber-200/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[10px] font-bold whitespace-nowrap"
                              >
                                ثبت پذیرش
                              </button>
                            </div>
                            {flags.length > 0 && (
                              <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                هشدار پزشکی: {flags.join(' · ')}
                              </p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Column 2: In Clinic */}
              {(pipelineTab === 'ALL' || pipelineTab === 'CLINIC') && (
                <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-slate-700/60">
                    <h3 className="text-xs font-black text-teal-700 dark:text-teal-300">درمانگاه و یونیت</h3>
                    <span className="text-xs font-black text-teal-600 dark:text-teal-400 tabular-nums">
                      {toPersianDigits(inClinicAppointments.length)}
                    </span>
                  </div>
                  {inClinicAppointments.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-4 text-center">بیماری داخل درمانگاه نیست.</p>
                  ) : (
                    <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                      {inClinicAppointments.map((appt) => {
                        const patient = appt.patientId ? patientMap.get(appt.patientId) : undefined;
                        return (
                          <div key={appt.id} className="py-2.5 first:pt-1 last:pb-0 space-y-2">
                            <div>
                              <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                {patient
                                  ? `${patient.firstName} ${patient.lastName}`
                                  : appt.tempPatient
                                    ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                                    : 'ناشناس'}
                              </p>
                              <p className="text-[10px] text-slate-500 mt-0.5">
                                {appt.status === 'ARRIVED'
                                  ? 'پذیرش‌شده'
                                  : appt.status === 'IN_UNIT'
                                    ? 'روی یونیت'
                                    : 'اتمام درمان'}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              {appt.status === 'ARRIVED' ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic('light');
                                    updateAppointmentStatus(appt.id, 'IN_UNIT');
                                  }}
                                  className="flex-1 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold"
                                >
                                  ورود به یونیت
                                </button>
                              ) : patient ? (
                                <button
                                  type="button"
                                  onClick={() => navigate(`/treatments?patientId=${patient.id}`)}
                                  className="flex-1 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 text-[10px] font-bold"
                                >
                                  چارت درمان
                                </button>
                              ) : null}

                              {canManageAppointments && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic('success');
                                    updateAppointmentStatus(appt.id, 'PENDING_PAYMENT');
                                  }}
                                  className="flex-1 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-[10px] font-bold"
                                >
                                  ارسال به صندوق
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Column 3: Cashier / Checkout with Live Patient Debt & Direct PaymentModal */}
              {(pipelineTab === 'ALL' || pipelineTab === 'CASHIER') && (
                <div className="rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 p-3 space-y-2">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-slate-700/60">
                    <h3 className="text-xs font-black text-amber-700 dark:text-amber-300">صندوق و تسویه</h3>
                    <span className="text-xs font-black text-amber-600 dark:text-amber-400 tabular-nums">
                      {toPersianDigits(cashierAppointments.length)}
                    </span>
                  </div>
                  {cashierAppointments.length === 0 ? (
                    <p className="text-[11px] text-slate-400 py-4 text-center">بیماری در انتظار صندوق نیست.</p>
                  ) : (
                    <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                      {cashierAppointments.map((appt) => {
                        const patient = appt.patientId ? patientMap.get(appt.patientId) : undefined;
                        const debt =
                          canViewFinance && patient
                            ? getPatientFinancialSummary(
                                patient.id,
                                treatmentRecords,
                                financeTransactions,
                                cheques,
                                installmentPlans
                              ).remainingDebt
                            : 0;

                        return (
                          <div key={appt.id} className="py-2.5 first:pt-1 last:pb-0 space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                {patient
                                  ? `${patient.firstName} ${patient.lastName}`
                                  : appt.tempPatient
                                    ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                                    : 'ناشناس'}
                              </p>
                              {canViewFinance && (
                                <span
                                  className={cn(
                                    'text-[10px] font-black tabular-nums whitespace-nowrap',
                                    debt > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                                  )}
                                >
                                  {debt > 0 ? `${toPersianDigits(debt.toLocaleString())} ت` : 'تسویه'}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5">
                              {canViewFinance && patient && (
                                <button
                                  type="button"
                                  data-testid={`dashboard-cashier-pay-btn-${appt.id}`}
                                  onClick={() => {
                                    triggerHaptic('medium');
                                    setPaymentTarget({ patientId: patient.id, defaultAmount: debt });
                                  }}
                                  className="flex-1 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
                                >
                                  دریافت وجه
                                </button>
                              )}
                              {canManageAppointments && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic('success');
                                    updateAppointmentStatus(appt.id, 'COMPLETED');
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-[10px] font-bold"
                                >
                                  تکمیل نوبت
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </section>

          {/* LIVE MONTHLY REVENUE CHART (STRICTLY FINANCE-AUTHORIZED ROLES) */}
          {canViewFinance && (
            <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <DollarSign className="w-4 h-4 text-emerald-600" />
                  درآمد ماهانه واقعی (تومان)
                </h2>
                <Link
                  to="/reports"
                  className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-0.5"
                >
                  گزارش تفصیلی
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Link>
              </div>
              {revenueData.length === 0 ? (
                <div className="h-56 flex items-center justify-center text-xs text-slate-400">
                  هنوز دریافت نقدی تکمیل‌شده‌ای ثبت نشده است.
                </div>
              ) : (
                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueData} margin={{ top: 10, right: 10, left: -12, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.2} />
                      <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 10, fill: '#64748B' }}
                        tickFormatter={(value) => `${toPersianDigits(Number(value).toLocaleString())}`}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                        contentStyle={{
                          borderRadius: '12px',
                          border: '1px solid #e2e8f0',
                          boxShadow: '0 8px 20px -4px rgba(15, 23, 42, 0.12)',
                          fontSize: '12px',
                        }}
                        formatter={(value: number) => [`${toPersianDigits(value.toLocaleString())} تومان`, 'درآمد واقعی']}
                      />
                      <Bar dataKey="revenue" fill="#3E6B5D" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </section>
          )}
        </div>

        {/* SECONDARY 4-COL ACTION SIDEBAR */}
        <div className="xl:col-span-4 space-y-4">
          {/* TODAY'S URGENT ACTION QUEUE (Role-Scoped) */}
          <section
            data-testid="dashboard-urgent-queue"
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900 dark:text-white">
                کارهای فوری امروز
              </h2>
              <span className="text-[11px] font-bold text-slate-500 tabular-nums">
                {toPersianDigits(urgentQueue.length)} مورد
              </span>
            </div>

            {urgentQueue.length === 0 ? (
              <div className="py-6 text-center space-y-1">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-xs font-bold text-slate-700 dark:text-slate-200">
                  مورد فوری باز وجود ندارد
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {urgentQueue.map((rem) => (
                  <Link
                    key={rem.id}
                    to={getReminderLink(rem.kind)}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-start gap-2.5 hover:opacity-80 transition-opacity"
                  >
                    <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0 mt-0.5">
                      {renderReminderIcon(rem.kind)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {rem.title}
                        </p>
                        <span
                          className={cn(
                            'text-[10px] font-bold shrink-0',
                            rem.severity === 'URGENT'
                              ? 'text-rose-600 dark:text-rose-400'
                              : rem.severity === 'WARNING'
                                ? 'text-amber-600 dark:text-amber-400'
                                : 'text-teal-600 dark:text-teal-400'
                          )}
                        >
                          {rem.badgeText}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {rem.subtitle}
                      </p>
                      <div className="flex items-center justify-between text-[10px] text-slate-400 mt-1 tabular-nums">
                        <span>{formatJalaliShort(rem.dueDate)}</span>
                        {canViewFinance && rem.amount !== undefined && rem.amount > 0 && (
                          <span className="font-bold text-slate-700 dark:text-slate-300">
                            {toPersianDigits(rem.amount.toLocaleString())} تومان
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* LIVE CRITICAL INVENTORY BANNER */}
          <div
            data-testid="dashboard-low-stock-banner"
            className={cn(
              'p-4 rounded-3xl border flex items-center justify-between gap-3',
              lowStockItems.length > 0
                ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-900/60'
                : 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-900/60'
            )}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shrink-0">
                {lowStockItems.length > 0 ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600" />
                ) : (
                  <Package className="w-4 h-4 text-emerald-600" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="font-black text-xs text-slate-900 dark:text-white">
                  {lowStockItems.length > 0 ? 'هشدار موجودی بحرانی انبار' : 'وضعیت موجودی انبار'}
                </h3>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                  {lowStockItems.length > 0
                    ? `${toPersianDigits(lowStockItems.length)} قلم کالا در انبار به حداقل رسیده‌اند.`
                    : 'تمامی اقلام انبار بالاتر از حداقل موجودی هستند.'}
                </p>
              </div>
            </div>
            <Link
              to="/inventory"
              className="px-3 py-2 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[11px] font-bold whitespace-nowrap shrink-0"
            >
              انبار
            </Link>
          </div>

          {/* ACTIVE IMPLANTS & LAB PIPELINE */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                <Activity className="w-4 h-4 text-teal-600" />
                ایمپلنت و لابراتوار فعال
              </h2>
              <Link to="/implants" className="text-xs font-bold text-teal-600 dark:text-teal-400 flex items-center gap-0.5">
                مشاهده همه
                <ChevronLeft className="w-3.5 h-3.5" />
              </Link>
            </div>

            {activeImplants.length === 0 && activeLabs.length === 0 ? (
              <p className="text-xs text-slate-400 text-center py-4">
                مورد فعال ایمپلنت یا لابراتواری در جریان نیست.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeImplants.map((imp) => {
                  const p = patientMap.get(imp.patientId);
                  const stepIdx = IMPLANT_STAGE_ORDER[imp.stage] ?? 0;
                  return (
                    <div key={imp.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                            ایمپلنت {imp.brand} {imp.model || ''}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                            {p ? `${p.firstName} ${p.lastName}` : imp.patientId} · دندان {imp.toothNumber}
                          </p>
                        </div>
                        <span className="text-[10px] font-bold text-sky-600 dark:text-sky-400 shrink-0">
                          {IMPLANT_STAGE_STEPS[Math.min(stepIdx, IMPLANT_STAGE_STEPS.length - 1)].label}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {IMPLANT_STAGE_STEPS.map((st, idx) => (
                          <div key={st.id} className="space-y-1">
                            <div
                              className={cn(
                                'h-1.5 rounded-full',
                                idx < stepIdx
                                  ? 'bg-teal-500'
                                  : idx === stepIdx
                                    ? 'bg-sky-500'
                                    : 'bg-slate-200 dark:bg-slate-700'
                              )}
                            />
                            <span className="block text-[9px] text-slate-500 text-center">{st.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}

                {activeLabs.slice(0, 3).map((lab) => {
                  const p = patientMap.get(lab.patientId);
                  const stepIdx = LAB_STAGE_ORDER[lab.status] ?? 0;
                  return (
                    <div key={lab.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                            {lab.labName} ({lab.type === 'FIXED' ? 'ثابت' : 'متحرک'})
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 truncate">
                            {p ? `${p.firstName} ${p.lastName}` : lab.patientId}
                            {lab.toothNumber ? ` · دندان ${lab.toothNumber}` : ''}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'text-[10px] font-bold shrink-0',
                            lab.status === 'DELAYED' ? 'text-rose-600 dark:text-rose-400' : 'text-violet-600 dark:text-violet-400'
                          )}
                        >
                          {lab.status === 'DELAYED' ? 'تأخیر لابراتوار' : lab.status === 'SENT' ? 'ارسال‌شده' : 'دریافت‌شده'}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {LAB_STAGE_STEPS.map((st, idx) => (
                          <div key={st.id} className="space-y-1">
                            <div
                              className={cn(
                                'h-1.5 rounded-full',
                                idx < stepIdx
                                  ? 'bg-teal-500'
                                  : idx === stepIdx
                                    ? lab.status === 'DELAYED'
                                      ? 'bg-rose-500'
                                      : 'bg-violet-500'
                                    : 'bg-slate-200 dark:bg-slate-700'
                              )}
                            />
                            <span className="block text-[9px] text-slate-500 text-center">{st.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* QUICK JALALI CALENDAR (Collapsible on mobile, expanded on desktop) */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsMobileCalendarOpen((v) => !v)}
                className="flex items-center gap-1.5 text-sm font-black text-slate-900 dark:text-white xl:cursor-default"
              >
                <CalendarDays className="w-4 h-4 text-teal-600" />
                تقویم ایرانی سریع
                <span className="xl:hidden text-slate-400">
                  {isMobileCalendarOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate(`/appointments?date=${selectedDate.toISOString().slice(0, 10)}`)}
                className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline tabular-nums"
              >
                نوبت‌های این روز ({toPersianDigits(selectedDateAppointmentsCount)})
              </button>
            </div>

            <div className={cn(isMobileCalendarOpen ? 'block' : 'hidden xl:block')}>
              <PersianCalendar
                selectedDate={selectedDate}
                onSelectDate={(d) => setSelectedDate(d)}
                events={calendarEvents as any}
              />
            </div>
          </section>
        </div>
      </div>

      {/* Inline Modals launched straight from Dashboard Quick Actions & Cashier Queue */}
      {isQuickApptOpen && (
        <AddAppointmentModal onClose={() => setIsQuickApptOpen(false)} />
      )}

      {paymentTarget && canViewFinance && (
        <PaymentModal
          patientId={paymentTarget.patientId}
          defaultAmount={paymentTarget.defaultAmount}
          onClose={() => setPaymentTarget(null)}
        />
      )}
    </div>
  );
}

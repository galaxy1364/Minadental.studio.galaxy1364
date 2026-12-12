import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store';
import {
  Calendar,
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
  PhoneIncoming,
  ArrowUpLeft,
  Printer,
  Users,
  CircleDollarSign,
  PieChart,
  Sparkles,
  X,
} from 'lucide-react';
import { format, isSameDay, addDays } from 'date-fns-jalali';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

import { cn, triggerHaptic, toPersianDigits, toEnglishDigits, getPatientMedicalFlags } from '../utils';
import {
  buildLiveReminders,
  formatJalaliShort,
  getPatientFinancialSummary,
  isFinancialReminderItem,
  LiveReminderKind,
} from '../utils/financeEngine';
import { MODULE_THEMES } from '../config/moduleThemes';
import { printOfficialClinicReport, formatPalmerUnicode } from '../utils/exportPrint';
import { PersianCalendar } from '../components/PersianCalendar';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { PaymentModal } from '../components/PaymentModal';
import { PalmerToothBadge } from '../components/PalmerToothBadge';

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

type CommandFocusKey = 'APPOINTMENTS' | 'CHEQUES' | 'LAB' | 'IMPLANTS' | 'URGENT';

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
  const [commandFocus, setCommandFocus] = useState<CommandFocusKey>('APPOINTMENTS');
  const [callerPhoneInput, setCallerPhoneInput] = useState('');
  const [apptModalConfig, setApptModalConfig] = useState<{
    open: boolean;
    initialPatientId?: string | null;
    initialCallerPhone?: string;
    initialDate?: Date;
  }>({ open: false });
  const [paymentTarget, setPaymentTarget] = useState<{ patientId?: string; defaultAmount?: number } | null>(null);
  const [pipelineTab, setPipelineTab] = useState<'ALL' | 'WAITING' | 'CLINIC' | 'CASHIER'>('ALL');
  const [isMobileCalendarOpen, setIsMobileCalendarOpen] = useState(false);
  const [isOperatoryCollapsed, setIsOperatoryCollapsed] = useState(false);
  const [isPipelineCollapsed, setIsPipelineCollapsed] = useState(false);
  const [qbankPage, setQbankPage] = useState<0 | 1>(0);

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

  const selectedDateAppointments = useMemo(
    () =>
      appointments
        .filter((a) => {
          const d = new Date(a.date);
          return !Number.isNaN(d.getTime()) && isSameDay(d, selectedDate);
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [appointments, selectedDate]
  );

  const selectedDateAppointmentsCount = selectedDateAppointments.length;

  // 7-Day Jalali Quick Date Scroller items starting from today - 1 to today + 5
  const jalaliWeekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const dateObj = addDays(today, idx - 1);
      const count = appointments.filter((a) => {
        if (a.status === 'CANCELLED' || a.status === 'NO_SHOW') return false;
        const d = new Date(a.date);
        return !Number.isNaN(d.getTime()) && isSameDay(d, dateObj);
      }).length;
      return {
        idx,
        date: dateObj,
        dayName: format(dateObj, 'EEEE'),
        dayNum: format(dateObj, 'd'),
        monthName: format(dateObj, 'MMM'),
        count,
        isToday: isSameDay(dateObj, today),
      };
    });
  }, [today, appointments]);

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
    return scoped.slice(0, 4);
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

  // Incoming Caller-ID Live Lookup (supports Persian/Arabic/English digits)
  const callerLookupResult = useMemo(() => {
    const normalized = toEnglishDigits(callerPhoneInput).replace(/[^0-9]/g, '');
    if (normalized.length < 4) return null;
    const matchedPatient =
      patients.find((p) => {
        const pm = toEnglishDigits(p.mobile || '').replace(/[^0-9]/g, '');
        return pm.includes(normalized) || normalized.includes(pm);
      }) || null;

    if (matchedPatient) {
      const fin = canViewFinance
        ? getPatientFinancialSummary(
            matchedPatient.id,
            treatmentRecords,
            financeTransactions,
            cheques,
            installmentPlans
          )
        : null;
      return {
        status: 'MATCHED' as const,
        normalizedPhone: normalized,
        patient: matchedPatient,
        medicalFlags: getPatientMedicalFlags(matchedPatient),
        remainingDebt: fin?.remainingDebt || 0,
      };
    }

    return {
      status: 'UNMATCHED' as const,
      normalizedPhone: normalized,
      patient: null,
      medicalFlags: [],
      remainingDebt: 0,
    };
  }, [
    callerPhoneInput,
    patients,
    canViewFinance,
    treatmentRecords,
    financeTransactions,
    cheques,
    installmentPlans,
  ]);

  // Compact QBank Curved Tactile Module Launcher Tiles (edge-to-edge 2-col mobile / 4-col desktop)
  const qbankLauncherModules = useMemo(() => {
    const items = [
      {
        id: 'appointments',
        theme: MODULE_THEMES.appointments,
        icon: Calendar,
        subtitle: 'تایم‌لاین یونیت‌ها',
        badge: waitingAppointments.length + inClinicAppointments.length,
        requiresFinance: false,
      },
      {
        id: 'patients',
        theme: MODULE_THEMES.patients,
        icon: Users,
        subtitle: 'پرونده و خط روند',
        badge: patients.length,
        requiresFinance: false,
      },
      {
        id: 'treatments',
        theme: MODULE_THEMES.treatments,
        icon: Stethoscope,
        subtitle: 'چارت پالمر ۳ کلیکی',
        badge: inClinicAppointments.length,
        requiresFinance: false,
      },
      {
        id: 'lab',
        theme: MODULE_THEMES.lab,
        icon: FlaskConical,
        subtitle: 'لابراتوار ۵ مرحله‌ای',
        badge: activeLabs.length,
        requiresFinance: false,
      },
      {
        id: 'implants',
        theme: MODULE_THEMES.implants,
        icon: Wrench,
        subtitle: 'جراحی و هیلینگ',
        badge: implantCases.filter((c) => c.stage !== 'COMPLETED').length,
        requiresFinance: false,
      },
      {
        id: 'finance',
        theme: MODULE_THEMES.finance,
        icon: CircleDollarSign,
        subtitle: 'صندوق، چک و اقساط',
        badge: upcomingFinanceStats.dueSoonCount + upcomingFinanceStats.overdueInstallments,
        requiresFinance: true,
      },
      {
        id: 'inventory',
        theme: MODULE_THEMES.inventory,
        icon: Package,
        subtitle: 'موجودی و هشدار کسری',
        badge: lowStockItems.length,
        requiresFinance: false,
      },
      {
        id: 'reports',
        theme: MODULE_THEMES.reports,
        icon: PieChart,
        subtitle: 'گزارش و تراز کلینیک',
        badge: 0,
        requiresFinance: true,
      },
    ];
    return items.filter((item) => !item.requiresFinance || canViewFinance);
  }, [
    waitingAppointments.length,
    inClinicAppointments.length,
    patients.length,
    activeLabs.length,
    implantCases,
    upcomingFinanceStats.dueSoonCount,
    upcomingFinanceStats.overdueInstallments,
    lowStockItems.length,
    canViewFinance,
  ]);

  const qbankModulePages = useMemo(
    () => [qbankLauncherModules.slice(0, 4), qbankLauncherModules.slice(4, 8)],
    [qbankLauncherModules]
  );

  // Section 77: Live Doctor Shift & Chair Status
  const doctorStatusList = useMemo(() => {
    return doctors.map((doc) => {
      const docTodayAppts = todayAppointments.filter((a) => a.doctorId === doc.id);
      const activeChairAppt = docTodayAppts.find(
        (a) => a.status === 'IN_UNIT' || a.status === 'TREATED'
      );
      const activePatient = activeChairAppt?.patientId
        ? patientMap.get(activeChairAppt.patientId)
        : undefined;
      return {
        id: doc.id,
        name: doc.name,
        specialty: doc.specialty,
        todayCount: docTodayAppts.length,
        isBusy: Boolean(activeChairAppt),
        activeUnitId: activeChairAppt?.unitId,
        activePatientName: activePatient
          ? `${activePatient.firstName} ${activePatient.lastName}`
          : activeChairAppt?.tempPatient
            ? `${activeChairAppt.tempPatient.firstName} ${activeChairAppt.tempPatient.lastName}`
            : null,
      };
    });
  }, [doctors, todayAppointments, patientMap]);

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
        return <FlaskConical className="w-3.5 h-3.5 text-violet-600 dark:text-violet-300" />;
      case 'IMPLANT':
        return <Wrench className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300" />;
      case 'INVENTORY':
        return <Package className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300" />;
      case 'CLEARING_CHEQUE':
      case 'GUARANTEE_CHEQUE':
      case 'INSTALLMENT':
        return <CreditCard className="w-3.5 h-3.5 text-rose-600 dark:text-rose-300" />;
      case 'PERSONAL_FINANCE':
        return <Wallet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-300" />;
      default:
        return <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-300" />;
    }
  };

  const handlePrintDailyBrief = () => {
    triggerHaptic('medium');
    const summaryItems = [
      { label: 'نوبت‌های امروز', value: `${toPersianDigits(todayAppointments.length)} نوبت` },
      { label: 'درمانگاه / انتظار', value: `${toPersianDigits(inClinicAppointments.length)} / ${toPersianDigits(waitingAppointments.length)} نفر` },
      { label: 'سفارش‌های فعال لابراتوار', value: `${toPersianDigits(activeLabs.length)} مورد (${toPersianDigits(delayedLabsCount)} تأخیر)` },
      ...(canViewFinance
        ? [
            {
              label: 'دریافتی امروز صندوق',
              value: `${toPersianDigits(todayCashStats.total.toLocaleString())} تومان`,
            },
          ]
        : []),
    ];

    printOfficialClinicReport({
      title: 'گزارش فرماندهی روزانه کلینیک مینادنتال',
      subtitle: `تاریخ گزارش: ${toPersianDigits(format(today, 'EEEE d MMMM yyyy'))} · کد پیگیری: MD-BRIEF-${format(today, 'yyyyMMdd')} · نقش: ${ROLE_LABELS[currentUser?.role || 'MANAGER'] || 'کاربر'}`,
      summaryItems,
      sections: [
        {
          heading: 'وضعیت نوبت‌ها و یونیت‌های امروز',
          columns: ['بیمار', 'پزشک', 'یونیت', 'ساعت', 'نوع خدمت', 'وضعیت'],
          rows: todayAppointments.map((a) => {
            const p = a.patientId ? patientMap.get(a.patientId) : undefined;
            const d = a.doctorId ? doctorMap.get(a.doctorId) : undefined;
            const pName = p
              ? `${p.firstName} ${p.lastName}`
              : a.tempPatient
                ? `${a.tempPatient.firstName} ${a.tempPatient.lastName}`
                : 'بیمار';
            return [
              pName,
              d?.name || '-',
              a.unitId === 'BLUE' ? 'یونیت آبی' : a.unitId === 'YELLOW' ? 'یونیت زرد' : 'یونیت بنفش',
              toPersianDigits(format(new Date(a.date), 'HH:mm')),
              a.type,
              a.status,
            ];
          }),
        },
        {
          heading: 'لابراتوار و ایمپلنت‌های در جریان',
          columns: ['بخش', 'بیمار', 'جزئیات', 'وضعیت فعلی'],
          rows: [
            ...activeLabs.map((l) => {
              const p = patientMap.get(l.patientId);
              return [
                'لابراتوار',
                p ? `${p.firstName} ${p.lastName}` : l.patientId,
                `${l.labName} (${l.type === 'FIXED' ? 'ثابت' : 'متحرک'})`,
                l.status,
              ];
            }),
            ...activeImplants.map((imp) => {
              const p = patientMap.get(imp.patientId);
              return [
                'ایمپلنت',
                p ? `${p.firstName} ${p.lastName}` : imp.patientId,
                `${imp.brand} · دندان ${formatPalmerUnicode(imp.toothNumber)}`,
                imp.stage,
              ];
            }),
          ],
        },
      ],
    });
  };

  const commandTabs = useMemo(() => {
    const list: Array<{
      id: CommandFocusKey;
      label: string;
      countText: string;
      activeClass: string;
      badgeColor: string;
    }> = [
      {
        id: 'APPOINTMENTS',
        label: 'نوبت و یونیت‌ها',
        countText: toPersianDigits(todayAppointments.length),
        activeClass: 'bg-sky-600 text-white shadow-xs',
        badgeColor: 'text-sky-600 dark:text-sky-300',
      },
      ...(canViewFinance
        ? [
            {
              id: 'CHEQUES' as CommandFocusKey,
              label: 'قسط و چک صیادی',
              countText: toPersianDigits(
                upcomingFinanceStats.dueSoonCount + upcomingFinanceStats.overdueInstallments
              ),
              activeClass: 'bg-amber-600 text-white shadow-xs',
              badgeColor: 'text-amber-600 dark:text-amber-300',
            },
          ]
        : []),
      {
        id: 'LAB',
        label: 'لابراتوار رفت و برگشت',
        countText: toPersianDigits(activeLabs.length),
        activeClass: 'bg-fuchsia-600 text-white shadow-xs',
        badgeColor: 'text-fuchsia-600 dark:text-fuchsia-300',
      },
      {
        id: 'IMPLANTS',
        label: 'روند ایمپلنت',
        countText: toPersianDigits(implantCases.filter((c) => c.stage !== 'COMPLETED').length),
        activeClass: 'bg-cyan-600 text-white shadow-xs',
        badgeColor: 'text-cyan-600 dark:text-cyan-300',
      },
      {
        id: 'URGENT',
        label: 'امور مهم و ضروری',
        countText: toPersianDigits(urgentQueue.length),
        activeClass: 'bg-rose-600 text-white shadow-xs',
        badgeColor: 'text-rose-600 dark:text-rose-300',
      },
    ];
    return list;
  }, [
    todayAppointments.length,
    canViewFinance,
    upcomingFinanceStats.dueSoonCount,
    upcomingFinanceStats.overdueInstallments,
    activeLabs.length,
    implantCases,
    urgentQueue.length,
  ]);

  return (
    <div
      className="pb-24 pt-1.5 px-2 sm:px-4 max-w-7xl mx-auto space-y-2.5"
      dir="rtl"
      data-testid={canViewFinance ? 'dashboard-full-command-view' : 'dashboard-clinical-only-view'}
    >
      {/* ZONE 1: Compact Neo-Banking Multi-Color Command Hub */}
      <section
        data-testid="dashboard-command-banner"
        className="liquid-glass rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 sm:p-4 space-y-2.5"
      >
        {/* Row 1: Greeting + Single-Row Horizontal Quick Actions Strip (Never wraps into 3 rows) */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2">
          <div className="flex items-baseline justify-between gap-2 min-w-0">
            <h1 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight truncate">
              سلام، {currentUser?.name || 'همکار گرامی'}
            </h1>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              <span>{ROLE_LABELS[currentUser?.role || 'MANAGER'] || 'کاربر کلینیک'}</span>
              <span aria-hidden="true">·</span>
              <span>{toPersianDigits(format(today, 'd MMMM yyyy'))}</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums font-bold text-teal-700 dark:text-teal-300">
                {toPersianDigits(todayAppointments.length)} نوبت
              </span>
            </div>
          </div>

          {/* Single-Line Horizontal Quick Action Strip */}
          <div
            data-testid="dashboard-quick-actions"
            className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
          >
            <button
              type="button"
              data-testid="dashboard-quick-appt-btn"
              onClick={() => {
                triggerHaptic('light');
                setApptModalConfig({ open: true });
              }}
              className="tactile-key h-9 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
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
                className="tactile-key h-9 px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:hover:bg-white dark:text-slate-900 text-white text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                <Wallet className="w-3.5 h-3.5" />
                دریافت وجه / چک
              </button>
            )}

            {canRecordTreatments && (
              <Link
                to="/treatments"
                onClick={() => triggerHaptic('light')}
                className="tactile-key h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
              >
                <Stethoscope className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                ثبت درمان
              </Link>
            )}

            <Link
              to="/patients?new=1"
              onClick={() => triggerHaptic('light')}
              className="tactile-key h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <UserPlus className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />
              پرونده جدید
            </Link>

            <button
              type="button"
              data-testid="dashboard-print-brief-btn"
              onClick={handlePrintDailyBrief}
              className="tactile-key h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              چاپ گزارش روزانه
            </button>
          </div>
        </div>

        {/* Row 2: Single-Row Sleek Incoming Caller-ID Bar (Expands ONLY when phone number is entered) */}
        <div
          data-testid="dashboard-caller-id-bar"
          data-compact-row="true"
          className="rounded-2xl bg-slate-50/90 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700/70 px-2.5 py-2 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <div className="w-7 h-7 rounded-lg bg-teal-600/12 dark:bg-teal-400/15 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
                <PhoneIncoming className="w-3.5 h-3.5" />
              </div>
              <span className="text-[11px] font-black text-slate-800 dark:text-slate-100 truncate">
                تماس ورودی (Caller-ID) و نوبت‌دهی خودکار
              </span>
            </div>

            <div className="flex items-center gap-1.5 w-44 sm:w-64 shrink-0">
              <input
                type="tel"
                dir="ltr"
                data-testid="dashboard-caller-id-input"
                value={callerPhoneInput}
                onChange={(e) => setCallerPhoneInput(e.target.value)}
                placeholder="0912..."
                className="w-full h-8 px-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500"
              />
              {callerPhoneInput && (
                <button
                  type="button"
                  onClick={() => setCallerPhoneInput('')}
                  aria-label="پاک کردن شماره تماس"
                  className="p-1.5 rounded-lg bg-slate-200/70 dark:bg-slate-700 text-slate-600 dark:text-slate-300"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>

          {callerLookupResult?.status === 'MATCHED' && callerLookupResult.patient && (
            <div
              data-testid="dashboard-caller-id-matched"
              className="rounded-xl bg-teal-50/90 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800/80 p-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="space-y-0.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                  <span className="font-black text-slate-900 dark:text-white">
                    {callerLookupResult.patient.firstName} {callerLookupResult.patient.lastName}
                  </span>
                  <span aria-hidden="true" className="text-slate-400">·</span>
                  <span className="font-mono text-teal-700 dark:text-teal-300 font-bold">
                    پرونده {toPersianDigits(callerLookupResult.patient.fileNumber)}
                  </span>
                  {canViewFinance && (
                    <>
                      <span aria-hidden="true" className="text-slate-400">·</span>
                      <span
                        className={cn(
                          'font-bold tabular-nums text-[11px]',
                          callerLookupResult.remainingDebt > 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        )}
                      >
                        {callerLookupResult.remainingDebt > 0
                          ? `بدهی: ${toPersianDigits(callerLookupResult.remainingDebt.toLocaleString())} ت`
                          : 'تسویه'}
                      </span>
                    </>
                  )}
                </div>
                {callerLookupResult.medicalFlags.length > 0 && (
                  <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                    هشدار پزشکی: {callerLookupResult.medicalFlags.join(' · ')}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  data-testid="dashboard-caller-book-existing-btn"
                  onClick={() => {
                    triggerHaptic('medium');
                    setApptModalConfig({
                      open: true,
                      initialPatientId: callerLookupResult.patient!.id,
                    });
                  }}
                  className="tactile-key h-8 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold whitespace-nowrap"
                >
                  پیشنهاد خودکار تعیین نوبت
                </button>
                <button
                  type="button"
                  onClick={() => navigate(`/patients/${callerLookupResult.patient!.id}`)}
                  className="tactile-key h-8 px-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold whitespace-nowrap"
                >
                  پرونده
                </button>
              </div>
            </div>
          )}

          {callerLookupResult?.status === 'UNMATCHED' && (
            <div
              data-testid="dashboard-caller-id-unmatched"
              className="rounded-xl bg-amber-50/90 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 p-2.5 flex flex-wrap items-center justify-between gap-2"
            >
              <p className="text-[11px] font-black text-amber-900 dark:text-amber-200">
                شماره {toPersianDigits(callerLookupResult.normalizedPhone)} بدون پرونده قبلی است
              </p>
              <button
                type="button"
                data-testid="dashboard-caller-book-new-btn"
                onClick={() => {
                  triggerHaptic('medium');
                  setApptModalConfig({
                    open: true,
                    initialPatientId: null,
                    initialCallerPhone: callerLookupResult.normalizedPhone,
                  });
                }}
                className="tactile-key h-8 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold whitespace-nowrap"
              >
                تشکیل پرونده و تعیین نوبت خودکار
              </button>
            </div>
          )}
        </div>

        {/* Row 3: Multi-Color Command Tabs + 1-Line Compact Spotlight */}
        <div className="space-y-2">
          <div className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar">
            {commandTabs.map((tab) => {
              const isActive = commandFocus === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  data-testid={`dashboard-command-tab-${tab.id}`}
                  onClick={() => {
                    triggerHaptic('light');
                    setCommandFocus(tab.id);
                  }}
                  className={cn(
                    'tactile-key h-8 px-3 rounded-xl text-[11px] font-black flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-all border',
                    isActive
                      ? cn(tab.activeClass, 'border-transparent')
                      : 'bg-slate-50/90 dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'text-[10px] font-mono tabular-nums',
                      isActive ? 'text-white/90' : tab.badgeColor
                    )}
                  >
                    ({tab.countText})
                  </span>
                </button>
              );
            })}
          </div>

          <div
            data-testid="dashboard-command-spotlight"
            className={cn(
              'rounded-2xl border px-3 py-2 transition-colors',
              commandFocus === 'APPOINTMENTS' &&
                'bg-sky-50/75 dark:bg-sky-950/35 border-sky-200/80 dark:border-sky-800/60',
              commandFocus === 'CHEQUES' &&
                'bg-amber-50/75 dark:bg-amber-950/35 border-amber-200/80 dark:border-amber-800/60',
              commandFocus === 'LAB' &&
                'bg-fuchsia-50/75 dark:bg-fuchsia-950/35 border-fuchsia-200/80 dark:border-fuchsia-800/60',
              commandFocus === 'IMPLANTS' &&
                'bg-cyan-50/75 dark:bg-cyan-950/35 border-cyan-200/80 dark:border-cyan-800/60',
              commandFocus === 'URGENT' &&
                'bg-rose-50/75 dark:bg-rose-950/35 border-rose-200/80 dark:border-rose-800/60'
            )}
          >
            {commandFocus === 'APPOINTMENTS' && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-sky-950 dark:text-sky-200 truncate tabular-nums">
                  نوبت‌های امروز: انتظار {toPersianDigits(waitingAppointments.length)} · درمانگاه{' '}
                  {toPersianDigits(inClinicAppointments.length)} · تکمیل {toPersianDigits(completedTodayCount)}
                </p>
                <Link
                  to="/appointments"
                  className="tactile-key px-2.5 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
                >
                  تایم‌لاین نوبت‌دهی
                </Link>
              </div>
            )}

            {commandFocus === 'CHEQUES' && canViewFinance && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-amber-950 dark:text-amber-200 truncate tabular-nums">
                  چک صیادی ۷۲ ساعت: {toPersianDigits(upcomingFinanceStats.dueSoonCount)} فقره · اقساط:{' '}
                  {toPersianDigits(upcomingFinanceStats.overdueInstallments)} · جمع{' '}
                  {toPersianDigits(upcomingFinanceStats.dueSoonAmount.toLocaleString())} ت
                </p>
                <Link
                  to="/finance?tab=CHEQUES"
                  className="tactile-key px-2.5 py-1 rounded-lg bg-amber-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
                >
                  چک‌ها و اقساط
                </Link>
              </div>
            )}

            {commandFocus === 'LAB' && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-fuchsia-950 dark:text-fuchsia-200 truncate tabular-nums">
                  لابراتوار رفت و برگشت: {toPersianDigits(activeLabs.length)} سفارش فعال · تأخیر SLA:{' '}
                  {toPersianDigits(delayedLabsCount)} مورد
                </p>
                <Link
                  to="/lab"
                  className="tactile-key px-2.5 py-1 rounded-lg bg-fuchsia-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
                >
                  ماژول لابراتوار
                </Link>
              </div>
            )}

            {commandFocus === 'IMPLANTS' && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-cyan-950 dark:text-cyan-200 truncate tabular-nums">
                  پرونده‌های ایمپلنت در جریان (جراحی، هیلینگ، قالب‌گیری):{' '}
                  {toPersianDigits(implantCases.filter((c) => c.stage !== 'COMPLETED').length)} کیس
                </p>
                <Link
                  to="/implants"
                  className="tactile-key px-2.5 py-1 rounded-lg bg-cyan-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
                >
                  ماژول ایمپلنت
                </Link>
              </div>
            )}

            {commandFocus === 'URGENT' && (
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold text-rose-950 dark:text-rose-200 truncate tabular-nums">
                  هشدارهای فوری امروز: {toPersianDigits(urgentQueue.length)} مورد · کسری انبار:{' '}
                  {toPersianDigits(lowStockItems.length)} قلم
                </p>
                <Link
                  to="/reminders"
                  className="tactile-key px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-bold whitespace-nowrap shrink-0"
                >
                  مرکز یادآوری
                </Link>
              </div>
            )}
          </div>
        </div>

        {/* Row 4: Compact 2x2 / 4-Col Role-Adaptive KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
          {canViewFinance ? (
            <Link
              to="/finance"
              data-testid="dashboard-kpi-today-cash"
              className="tactile-key qbank-tile p-2.5 bg-amber-50/70 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-800/60"
            >
              <p className="text-[10px] font-bold text-amber-800 dark:text-amber-300 truncate">دریافتی امروز صندوق</p>
              <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-0.5 tabular-nums truncate">
                {toPersianDigits(todayCashStats.total.toLocaleString())}{' '}
                <span className="text-[9px] font-medium text-slate-500">تومان</span>
              </p>
            </Link>
          ) : (
            <Link
              to="/appointments"
              className="tactile-key qbank-tile p-2.5 bg-teal-50/70 dark:bg-teal-950/35 border border-teal-200/80 dark:border-teal-800/60"
            >
              <p className="text-[10px] font-bold text-teal-800 dark:text-teal-300 truncate">بیماران در درمانگاه</p>
              <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {toPersianDigits(inClinicAppointments.length)}{' '}
                <span className="text-[9px] font-medium text-slate-500">نفر فعال</span>
              </p>
            </Link>
          )}

          <Link
            to="/appointments"
            className="tactile-key qbank-tile p-2.5 bg-sky-50/70 dark:bg-sky-950/35 border border-sky-200/80 dark:border-sky-800/60"
          >
            <p className="text-[10px] font-bold text-sky-800 dark:text-sky-300 truncate">نوبت‌های امروز</p>
            <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {toPersianDigits(completedTodayCount)} / {toPersianDigits(todayAppointments.length)}
            </p>
          </Link>

          {canViewFinance ? (
            <Link
              to="/finance?tab=CHEQUES"
              className="tactile-key qbank-tile p-2.5 bg-emerald-50/70 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60"
            >
              <p className="text-[10px] font-bold text-emerald-800 dark:text-emerald-300 truncate">چک و اقساط ۷۲ ساعت</p>
              <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {toPersianDigits(upcomingFinanceStats.dueSoonCount + upcomingFinanceStats.overdueInstallments)}{' '}
                <span className="text-[9px] font-medium text-slate-500">مورد</span>
              </p>
            </Link>
          ) : (
            <Link
              to="/implants"
              className="tactile-key qbank-tile p-2.5 bg-cyan-50/70 dark:bg-cyan-950/35 border border-cyan-200/80 dark:border-cyan-800/60"
            >
              <p className="text-[10px] font-bold text-cyan-800 dark:text-cyan-300 truncate">ایمپلنت‌های فعال</p>
              <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
                {toPersianDigits(activeImplants.length)}{' '}
                <span className="text-[9px] font-medium text-slate-500">کیس</span>
              </p>
            </Link>
          )}

          <Link
            to="/lab"
            className="tactile-key qbank-tile p-2.5 bg-fuchsia-50/70 dark:bg-fuchsia-950/35 border border-fuchsia-200/80 dark:border-fuchsia-800/60"
          >
            <p className="text-[10px] font-bold text-fuchsia-800 dark:text-fuchsia-300 truncate">لابراتوار رفت و برگشت</p>
            <p className="text-sm sm:text-base font-black text-slate-900 dark:text-white mt-0.5 tabular-nums">
              {toPersianDigits(activeLabs.length)}{' '}
              <span className="text-[9px] font-medium text-slate-500">سفارش</span>
            </p>
          </Link>
        </div>
      </section>

      {/* ZONE 2: Section 77 Mobile 4+4 Horizontal QBank Curved Tactile Module Pager */}
      <section className="space-y-1.5">
        <div className="flex items-center justify-between px-1 gap-2">
          <h2 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5 truncate">
            <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <span className="truncate">کاشی‌های منحنی ماژول‌های کلینیک (الگوی ۴+۴ کیوبانک)</span>
          </h2>

          {/* Mobile 4+4 Page Selector Pills */}
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              data-testid="dashboard-qbank-page-btn-0"
              aria-pressed={qbankPage === 0 ? 'true' : 'false'}
              onClick={() => {
                triggerHaptic('light');
                setQbankPage(0);
              }}
              className={cn(
                'tactile-key h-6 px-2 rounded-lg text-[10px] font-black transition-all',
                qbankPage === 0
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              )}
            >
              ۴ اول
            </button>
            <button
              type="button"
              data-testid="dashboard-qbank-page-btn-1"
              aria-pressed={qbankPage === 1 ? 'true' : 'false'}
              onClick={() => {
                triggerHaptic('light');
                setQbankPage(1);
              }}
              className={cn(
                'tactile-key h-6 px-2 rounded-lg text-[10px] font-black transition-all',
                qbankPage === 1
                  ? 'bg-teal-600 text-white shadow-xs'
                  : 'bg-slate-200/80 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
              )}
            >
              ۴ دوم
            </button>
          </div>
        </div>

        <div data-testid="dashboard-qbank-module-grid">
          <div
            data-testid="dashboard-qbank-4plus4-pager"
            data-mobile-pattern="4plus4-horizontal"
            className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar gap-2.5 lg:grid lg:grid-cols-2"
          >
            {qbankModulePages.map((pageItems, pageIdx) => (
              <div
                key={pageIdx}
                data-testid={`dashboard-qbank-page-${pageIdx}`}
                data-page-active={qbankPage === pageIdx ? 'true' : 'false'}
                className={cn(
                  'w-full min-w-[92%] sm:min-w-[85%] lg:min-w-0 shrink-0 snap-start grid grid-cols-2 gap-2 transition-opacity',
                  qbankPage !== pageIdx && 'opacity-95 lg:opacity-100'
                )}
              >
                {pageItems.map((mod) => {
                  const IconComponent = mod.icon;
                  return (
                    <Link
                      key={mod.id}
                      to={mod.theme.path}
                      data-testid={`dashboard-qbank-tile-${mod.id}`}
                      data-tile-density="compact-horizontal"
                      onClick={() => triggerHaptic('medium')}
                      className={cn(
                        'qbank-tile tactile-key relative flex items-center justify-between px-3 py-2.5 min-h-[58px] border transition-all gap-2',
                        mod.theme.tileBg,
                        mod.theme.tileBorder
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {/* Module Icon — Strictly separated from numeric badge */}
                        <div
                          data-testid={`dashboard-tile-icon-${mod.id}`}
                          className={cn(
                            'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                            mod.theme.iconBg,
                            mod.theme.iconText
                          )}
                        >
                          <IconComponent className="w-4 h-4" strokeWidth={2.2} />
                        </div>

                        <div className="min-w-0">
                          <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                            {mod.theme.label}
                          </p>
                          <p className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                            {mod.subtitle}
                          </p>
                        </div>
                      </div>

                      {/* Curved Corner Spring Action Indicator + Non-Overlapping Count */}
                      <div className="flex items-center gap-1 shrink-0">
                        {mod.badge > 0 && (
                          <span
                            data-testid={`dashboard-tile-badge-${mod.id}`}
                            className="text-[11px] font-black text-slate-800 dark:text-slate-100 tabular-nums"
                          >
                            {toPersianDigits(mod.badge)}
                          </span>
                        )}
                        <div
                          data-testid={`dashboard-qbank-spring-${mod.id}`}
                          className={cn(
                            'qbank-spring-arrow w-6 h-6 rounded-lg flex items-center justify-center',
                            mod.theme.iconBg,
                            mod.theme.iconText
                          )}
                        >
                          <ArrowUpLeft className="w-3.5 h-3.5" strokeWidth={2.4} />
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ZONE 2.2: Live Clinic Doctors Status Strip (Section 77 Morning Huddle) */}
      <section
        data-testid="dashboard-doctors-status-strip"
        className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 px-3 py-2.5 flex items-center flex-nowrap gap-2 overflow-x-auto no-scrollbar"
      >
        <span className="text-[11px] font-black text-slate-700 dark:text-slate-200 whitespace-nowrap shrink-0 flex items-center gap-1">
          <Stethoscope className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          وضعیت پزشکان:
        </span>
        {doctorStatusList.map((doc) => (
          <Link
            key={doc.id}
            to="/appointments"
            data-testid={`dashboard-doctor-status-card-${doc.id}`}
            onClick={() => triggerHaptic('light')}
            className={cn(
              'tactile-key shrink-0 px-2.5 py-1.5 rounded-2xl border flex items-center gap-2 transition-colors',
              doc.isBusy
                ? 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-200/80 dark:border-teal-800/70'
                : 'bg-slate-50/80 dark:bg-slate-800/60 border-slate-200/70 dark:border-slate-700/70'
            )}
          >
            <span
              className={cn(
                'w-2 h-2 rounded-full shrink-0',
                doc.isBusy ? 'bg-teal-500 animate-pulse' : 'bg-emerald-500'
              )}
            />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px]">
                <span className="font-black text-slate-900 dark:text-white whitespace-nowrap">
                  {doc.name}
                </span>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 tabular-nums whitespace-nowrap">
                  ({toPersianDigits(doc.todayCount)} نوبت)
                </span>
              </div>
              <p className="text-[9px] text-slate-500 dark:text-slate-400 whitespace-nowrap">
                {doc.isBusy && doc.activePatientName
                  ? `مشغول در یونیت (${doc.activePatientName})`
                  : 'آماده پذیرش بیمار'}
              </p>
            </div>
          </Link>
        ))}
      </section>

      {/* ZONE 2.5: Non-Overlapping Horizontal Flex 7-Day Jalali Scroller */}
      <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-black text-slate-900 dark:text-white truncate">
              نوار تقویم جلالی ۷ روزه
            </h2>
            <p
              data-testid="dashboard-selected-day-summary"
              className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums truncate"
            >
              {toPersianDigits(format(selectedDate, 'EEEE d MMMM'))} ·{' '}
              {toPersianDigits(selectedDateAppointmentsCount)} نوبت
            </p>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              data-testid="dashboard-book-selected-day-btn"
              onClick={() => {
                triggerHaptic('light');
                setApptModalConfig({ open: true, initialDate: selectedDate });
              }}
              className="tactile-key h-7 px-2.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold whitespace-nowrap"
            >
              ثبت نوبت
            </button>
            <button
              type="button"
              onClick={() =>
                navigate(
                  `/appointments?date=${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`
                )
              }
              className="tactile-key h-7 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[10px] font-bold whitespace-nowrap"
            >
              تایم‌لاین
            </button>
          </div>
        </div>

        {/* Horizontal Flex Strip (NEVER grid-cols-7, zero button collision on mobile!) */}
        <div
          data-testid="dashboard-jalali-scroller"
          className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar py-0.5"
        >
          {jalaliWeekDays.map((d) => {
            const isSelected = isSameDay(d.date, selectedDate);
            return (
              <button
                key={d.idx}
                type="button"
                aria-pressed={isSelected ? 'true' : 'false'}
                data-testid={`dashboard-scroller-day-${d.idx}`}
                onClick={() => {
                  triggerHaptic('light');
                  setSelectedDate(d.date);
                }}
                className={cn(
                  'tactile-key shrink-0 min-w-[68px] px-2.5 py-1.5 rounded-2xl border text-center transition-all flex flex-col items-center justify-center gap-0.5',
                  isSelected
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900 dark:border-white shadow-xs'
                    : d.isToday
                      ? 'bg-teal-50/80 dark:bg-teal-950/40 border-teal-300 dark:border-teal-800 text-teal-900 dark:text-teal-200'
                      : 'bg-slate-50/80 dark:bg-slate-800/50 border-slate-200/70 dark:border-slate-700/70 text-slate-700 dark:text-slate-200'
                )}
              >
                <span className="text-[9px] font-bold opacity-80 whitespace-nowrap">
                  {d.isToday ? 'امروز' : d.dayName}
                </span>
                <span className="text-xs font-black tabular-nums whitespace-nowrap">
                  {toPersianDigits(d.dayNum)} {d.monthName}
                </span>
                <span
                  className={cn(
                    'text-[9px] font-bold tabular-nums whitespace-nowrap',
                    isSelected
                      ? 'text-teal-300 dark:text-teal-700'
                      : 'text-slate-500 dark:text-slate-400'
                  )}
                >
                  {toPersianDigits(d.count)} نوبت
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* ZONE 3: Compact Bento Command Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-2.5 items-start">
        {/* PRIMARY 8-COL WORKSPACE */}
        <div className="xl:col-span-8 space-y-2.5">
          {/* LIVE 3-COLUMN SIDE-BY-SIDE OPERATORY CHAIR STRIP (Even on Mobile!) */}
          <section
            data-testid="dashboard-operatory-grid"
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-black text-slate-900 dark:text-white">
                وضعیت لحظه‌ای ۳ یونیت درمان
              </h2>
              <div className="flex items-center gap-1.5">
                <Link
                  to="/appointments"
                  className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-0.5 whitespace-nowrap"
                >
                  نمای کامل
                  <ChevronLeft className="w-3 h-3" />
                </Link>
                <button
                  type="button"
                  data-testid="dashboard-collapse-toggle-operatory"
                  onClick={() => {
                    triggerHaptic('light');
                    setIsOperatoryCollapsed((v) => !v);
                  }}
                  aria-label="جمع و باز کردن وضعیت یونیت‌ها"
                  className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  {isOperatoryCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
              </div>
            </div>

            {!isOperatoryCollapsed && (
              <div
                data-testid="dashboard-operatory-cards-body"
                className="grid grid-cols-3 gap-2"
              >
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
                        'qbank-tile border p-2.5 flex flex-col justify-between gap-2 transition-colors min-w-0',
                        seated ? unit.tint : 'bg-slate-50/70 dark:bg-slate-800/50 border-slate-200/80 dark:border-slate-700/70'
                      )}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center justify-between gap-1">
                          <span className={cn('text-[11px] font-black truncate', unit.accent)}>{unit.label}</span>
                          <span
                            className={cn(
                              'text-[9px] font-bold shrink-0',
                              seated ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500 dark:text-slate-400'
                            )}
                          >
                            {seated ? 'مشغول' : nextUp ? 'آماده' : 'آزاد'}
                          </span>
                        </div>

                        {activeAppt ? (
                          <div className="min-w-0">
                            <p className="text-xs font-black text-slate-900 dark:text-white truncate">
                              {patientName}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                              {activeAppt.type} · {toPersianDigits(format(new Date(activeAppt.date), 'HH:mm'))}
                            </p>
                          </div>
                        ) : (
                          <p className="text-[10px] text-slate-400 py-1 truncate">
                            بدون نوبت
                          </p>
                        )}

                        {medicalFlags.length > 0 && (
                          <div className="px-1.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-900/70 text-[9px] font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1 truncate">
                            <ShieldAlert className="w-3 h-3 shrink-0" />
                            <span className="truncate">{medicalFlags.join(' · ')}</span>
                          </div>
                        )}
                      </div>

                      {seated && activeAppt ? (
                        <div className="flex items-center gap-1 pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60">
                          {patient && (
                            <button
                              type="button"
                              data-testid={`dashboard-chair-chart-btn-${unit.id}`}
                              onClick={() => {
                                triggerHaptic('medium');
                                navigate(`/treatments?patientId=${patient.id}`);
                              }}
                              className="tactile-key flex-1 h-7 px-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold flex items-center justify-center gap-1 truncate"
                            >
                              <Stethoscope className="w-3 h-3 shrink-0" />
                              <span className="truncate">چارت درمان</span>
                            </button>
                          )}
                          {canManageAppointments && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic('success');
                                updateAppointmentStatus(activeAppt.id, 'PENDING_PAYMENT');
                              }}
                              className="tactile-key h-7 px-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold shrink-0"
                            >
                              صندوق
                            </button>
                          )}
                        </div>
                      ) : nextUp ? (
                        <div className="pt-1.5 border-t border-slate-200/70 dark:border-slate-700/60">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic('medium');
                              updateAppointmentStatus(nextUp.id, 'IN_UNIT');
                            }}
                            className="tactile-key w-full h-7 px-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-teal-500 text-slate-800 dark:text-slate-100 text-[10px] font-bold truncate"
                          >
                            فراخوان
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* TODAY'S PATIENT PIPELINE (Horizontal Snap Strip on Mobile, 3-Col Grid on Desktop) */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <h2 className="text-xs font-black text-slate-900 dark:text-white">
                  خط روند بیماران امروز
                </h2>
                <button
                  type="button"
                  data-testid="dashboard-collapse-toggle-pipeline"
                  onClick={() => {
                    triggerHaptic('light');
                    setIsPipelineCollapsed((v) => !v);
                  }}
                  aria-label="جمع و باز کردن خط روند بیماران"
                  className="p-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  {isPipelineCollapsed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="flex items-center gap-1 p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800">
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
                      'px-2 py-1 rounded-lg text-[10px] font-bold whitespace-nowrap transition-colors',
                      pipelineTab === t.id
                        ? 'bg-white dark:bg-slate-700 text-slate-900 dark:text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {!isPipelineCollapsed && (
              <div
                data-testid="dashboard-pipeline-cards-body"
                className="flex overflow-x-auto snap-x no-scrollbar gap-2.5 md:grid md:grid-cols-3"
              >
                {/* Column 1: Waiting */}
                {(pipelineTab === 'ALL' || pipelineTab === 'WAITING') && (
                  <div className="min-w-[230px] md:min-w-0 shrink-0 snap-start rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70 dark:border-slate-700/60">
                      <h3 className="text-[11px] font-black text-slate-700 dark:text-slate-200">در انتظار پذیرش</h3>
                      <span className="text-[11px] font-black text-slate-500 tabular-nums">
                        {toPersianDigits(waitingAppointments.length)}
                      </span>
                    </div>
                    {waitingAppointments.length === 0 ? (
                      <p className="text-[10px] text-slate-400 py-2 text-center">بیماری در صف پذیرش نیست.</p>
                    ) : (
                      <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                        {waitingAppointments.map((appt) => {
                          const patient = appt.patientId ? patientMap.get(appt.patientId) : undefined;
                          const flags = getPatientMedicalFlags(patient);
                          return (
                            <div key={appt.id} className="py-1.5 first:pt-0.5 last:pb-0 space-y-1">
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                    {patient
                                      ? `${patient.firstName} ${patient.lastName}`
                                      : appt.tempPatient
                                        ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                                        : 'ناشناس'}
                                  </p>
                                  <p className="text-[10px] text-slate-500 truncate">
                                    {appt.type} · {toPersianDigits(format(new Date(appt.date), 'HH:mm'))}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    triggerHaptic('medium');
                                    updateAppointmentStatus(appt.id, 'ARRIVED');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-amber-100/80 hover:bg-amber-200/80 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 text-[10px] font-bold whitespace-nowrap"
                                >
                                  ثبت پذیرش
                                </button>
                              </div>
                              {flags.length > 0 && (
                                <p className="text-[9px] font-bold text-rose-600 dark:text-rose-400 truncate">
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
                  <div className="min-w-[230px] md:min-w-0 shrink-0 snap-start rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70 dark:border-slate-700/60">
                      <h3 className="text-[11px] font-black text-teal-700 dark:text-teal-300">درمانگاه و یونیت</h3>
                      <span className="text-[11px] font-black text-teal-600 dark:text-teal-400 tabular-nums">
                        {toPersianDigits(inClinicAppointments.length)}
                      </span>
                    </div>
                    {inClinicAppointments.length === 0 ? (
                      <p className="text-[10px] text-slate-400 py-2 text-center">بیماری داخل درمانگاه نیست.</p>
                    ) : (
                      <div className="divide-y divide-slate-200/70 dark:divide-slate-700/60">
                        {inClinicAppointments.map((appt) => {
                          const patient = appt.patientId ? patientMap.get(appt.patientId) : undefined;
                          return (
                            <div key={appt.id} className="py-1.5 first:pt-0.5 last:pb-0 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                                  {patient
                                    ? `${patient.firstName} ${patient.lastName}`
                                    : appt.tempPatient
                                      ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                                      : 'ناشناس'}
                                </p>
                                <span className="text-[9px] text-slate-500 shrink-0">
                                  {appt.status === 'ARRIVED'
                                    ? 'پذیرش‌شده'
                                    : appt.status === 'IN_UNIT'
                                      ? 'روی یونیت'
                                      : 'اتمام درمان'}
                                </span>
                              </div>
                              <div className="flex items-center gap-1">
                                {appt.status === 'ARRIVED' ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      triggerHaptic('light');
                                      updateAppointmentStatus(appt.id, 'IN_UNIT');
                                    }}
                                    className="flex-1 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[10px] font-bold"
                                  >
                                    ورود به یونیت
                                  </button>
                                ) : patient ? (
                                  <button
                                    type="button"
                                    onClick={() => navigate(`/treatments?patientId=${patient.id}`)}
                                    className="flex-1 py-1 rounded-lg bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 text-[10px] font-bold"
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
                                    className="flex-1 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 text-[10px] font-bold"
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
                  <div className="min-w-[230px] md:min-w-0 shrink-0 snap-start rounded-2xl bg-slate-50/80 dark:bg-slate-800/40 border border-slate-200/70 dark:border-slate-800 p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between pb-1.5 border-b border-slate-200/70 dark:border-slate-700/60">
                      <h3 className="text-[11px] font-black text-amber-700 dark:text-amber-300">صندوق و تسویه</h3>
                      <span className="text-[11px] font-black text-amber-600 dark:text-amber-400 tabular-nums">
                        {toPersianDigits(cashierAppointments.length)}
                      </span>
                    </div>
                    {cashierAppointments.length === 0 ? (
                      <p className="text-[10px] text-slate-400 py-2 text-center">بیماری در انتظار صندوق نیست.</p>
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
                            <div key={appt.id} className="py-1.5 first:pt-0.5 last:pb-0 space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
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

                              <div className="flex items-center gap-1">
                                {canViewFinance && patient && (
                                  <button
                                    type="button"
                                    data-testid={`dashboard-cashier-pay-btn-${appt.id}`}
                                    onClick={() => {
                                      triggerHaptic('medium');
                                      setPaymentTarget({ patientId: patient.id, defaultAmount: debt });
                                    }}
                                    className="flex-1 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[10px] font-bold"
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
                                    className="px-2 py-1 rounded-lg bg-slate-200/80 hover:bg-slate-300/80 dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-[10px] font-bold"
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
            )}
          </section>

          {/* COMPACT MONTHLY REVENUE CHART (STRICTLY FINANCE-AUTHORIZED ROLES) */}
          {canViewFinance && (
            <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1.5">
                  <DollarSign className="w-3.5 h-3.5 text-emerald-600" />
                  درآمد ماهانه واقعی (تومان)
                </h2>
                <Link
                  to="/reports"
                  className="text-[11px] font-bold text-teal-600 dark:text-teal-400 hover:underline flex items-center gap-0.5"
                >
                  گزارش تفصیلی
                  <ChevronLeft className="w-3 h-3" />
                </Link>
              </div>
              {revenueData.length === 0 ? (
                <div className="h-32 flex items-center justify-center text-xs text-slate-400">
                  هنوز دریافت نقدی تکمیل‌شده‌ای ثبت نشده است.
                </div>
              ) : (
                <div className="h-36 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={revenueData} margin={{ top: 6, right: 6, left: -16, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#94a3b8" opacity={0.2} />
                      <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748B' }} />
                      <YAxis
                        axisLine={false}
                        tickLine={false}
                        tick={{ fontSize: 9, fill: '#64748B' }}
                        tickFormatter={(value) => `${toPersianDigits(Number(value).toLocaleString())}`}
                      />
                      <Tooltip
                        cursor={{ fill: 'rgba(15, 23, 42, 0.04)' }}
                        contentStyle={{
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0',
                          fontSize: '11px',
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

        {/* SECONDARY 4-COL ACTION SIDEBAR (Ultra-Compact Density) */}
        <div className="xl:col-span-4 space-y-2.5">
          {/* TODAY'S URGENT ACTION QUEUE (Role-Scoped, Compact Rows) */}
          <section
            data-testid="dashboard-urgent-queue"
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black text-slate-900 dark:text-white">
                کارهای فوری امروز
              </h2>
              <Link to="/reminders" className="text-[10px] font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                همه ({toPersianDigits(urgentQueue.length)})
              </Link>
            </div>

            {urgentQueue.length === 0 ? (
              <div className="py-3 text-center space-y-1">
                <CheckCircle2 className="w-6 h-6 text-emerald-500 mx-auto" />
                <p className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                  مورد فوری باز وجود ندارد
                </p>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {urgentQueue.slice(0, 3).map((rem) => (
                  <Link
                    key={rem.id}
                    to={getReminderLink(rem.kind)}
                    className="py-1.5 first:pt-0 last:pb-0 flex items-center gap-2 hover:opacity-80 transition-opacity"
                  >
                    <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                      {renderReminderIcon(rem.kind)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate">
                          {rem.title}
                        </p>
                        <span
                          className={cn(
                            'text-[9px] font-bold shrink-0',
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
                      <div className="flex items-center justify-between text-[9px] text-slate-400 tabular-nums">
                        <span className="truncate">{rem.subtitle}</span>
                        <span className="shrink-0">{formatJalaliShort(rem.dueDate)}</span>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* COMPACT CRITICAL INVENTORY BANNER */}
          <div
            data-testid="dashboard-low-stock-banner"
            className={cn(
              'p-3 rounded-2xl border flex items-center justify-between gap-2',
              lowStockItems.length > 0
                ? 'bg-amber-50/70 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-900/60'
                : 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-900/60'
            )}
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-7 h-7 rounded-xl bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 flex items-center justify-center shrink-0">
                {lowStockItems.length > 0 ? (
                  <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
                ) : (
                  <Package className="w-3.5 h-3.5 text-emerald-600" />
                )}
              </div>
              <div className="min-w-0">
                <h3 className="font-black text-[11px] text-slate-900 dark:text-white truncate">
                  {lowStockItems.length > 0 ? 'هشدار موجودی بحرانی انبار' : 'وضعیت موجودی انبار'}
                </h3>
                <p className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
                  {lowStockItems.length > 0
                    ? `${toPersianDigits(lowStockItems.length)} قلم کالا به حداقل رسیده‌اند.`
                    : 'تمامی اقلام انبار کامل هستند.'}
                </p>
              </div>
            </div>
            <Link
              to="/inventory"
              className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-[10px] font-bold whitespace-nowrap shrink-0"
            >
              انبار
            </Link>
          </div>

          {/* COMPACT UNFINISHED TREATMENTS & ACTIVE IMPLANTS / LAB WITH 1-CLICK NEXT-BEST-ACTION (Section 77 & 78) */}
          <section
            data-testid="dashboard-unfinished-treatments"
            className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black text-slate-900 dark:text-white flex items-center gap-1">
                <Activity className="w-3.5 h-3.5 text-teal-600" />
                درمان‌های نیمه‌تمام، ایمپلنت و لابراتوار فعال
              </h2>
              <Link to="/implants" className="text-[10px] font-bold text-teal-600 dark:text-teal-400 flex items-center gap-0.5">
                همه
                <ChevronLeft className="w-3 h-3" />
              </Link>
            </div>

            {activeImplants.length === 0 && activeLabs.length === 0 ? (
              <p className="text-[11px] text-slate-400 text-center py-2">
                مورد فعال ایمپلنت یا لابراتواری در جریان نیست.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {activeImplants.slice(0, 1).map((imp) => {
                  const p = patientMap.get(imp.patientId);
                  const stepIdx = IMPLANT_STAGE_ORDER[imp.stage] ?? 0;
                  const nextStepLabel =
                    IMPLANT_STAGE_STEPS[Math.min(stepIdx + 1, IMPLANT_STAGE_STEPS.length - 1)].label;
                  return (
                    <div key={imp.id} className="py-1.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="font-bold text-[11px] text-slate-900 dark:text-white truncate">
                            ایمپلنت {imp.brand} · {p ? `${p.firstName} ${p.lastName}` : imp.patientId}
                          </p>
                          <PalmerToothBadge toothCode={imp.toothNumber} />
                        </div>
                        <button
                          type="button"
                          data-testid={`dashboard-next-action-btn-implant-${imp.id}`}
                          onClick={() => {
                            triggerHaptic('light');
                            navigate('/implants');
                          }}
                          className="tactile-key px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 text-[9px] font-black shrink-0"
                        >
                          اقدام بعدی: {nextStepLabel}
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {IMPLANT_STAGE_STEPS.map((st, idx) => (
                          <div
                            key={st.id}
                            className={cn(
                              'h-1 rounded-full',
                              idx < stepIdx
                                ? 'bg-teal-500'
                                : idx === stepIdx
                                  ? 'bg-sky-500'
                                  : 'bg-slate-200 dark:bg-slate-700'
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}

                {activeLabs.slice(0, 2).map((lab) => {
                  const p = patientMap.get(lab.patientId);
                  const stepIdx = LAB_STAGE_ORDER[lab.status] ?? 0;
                  return (
                    <div key={lab.id} className="py-1.5 first:pt-0 last:pb-0 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <p className="font-bold text-[11px] text-slate-900 dark:text-white truncate">
                            {lab.labName} · {p ? `${p.firstName} ${p.lastName}` : lab.patientId}
                          </p>
                          {lab.toothNumber && <PalmerToothBadge toothCode={lab.toothNumber} />}
                        </div>
                        <button
                          type="button"
                          data-testid={`dashboard-next-action-btn-lab-${lab.id}`}
                          onClick={() => {
                            triggerHaptic('light');
                            navigate('/lab');
                          }}
                          className={cn(
                            'tactile-key px-2 py-0.5 rounded-lg text-[9px] font-black shrink-0',
                            lab.status === 'DELAYED'
                              ? 'bg-rose-50 dark:bg-rose-900/40 text-rose-700 dark:text-rose-300'
                              : 'bg-violet-50 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300'
                          )}
                        >
                          {lab.status === 'DELAYED' ? 'اقدام فوری: پیگیری تأخیر' : 'اقدام بعدی: کنترل لابراتوار'}
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {LAB_STAGE_STEPS.map((st, idx) => (
                          <div
                            key={st.id}
                            className={cn(
                              'h-1 rounded-full',
                              idx < stepIdx
                                ? 'bg-teal-500'
                                : idx === stepIdx
                                  ? lab.status === 'DELAYED'
                                    ? 'bg-rose-500'
                                    : 'bg-violet-500'
                                  : 'bg-slate-200 dark:bg-slate-700'
                            )}
                          />
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* QUICK JALALI CALENDAR (Collapsed on mobile, expandable on tap) */}
          <section className="bg-white dark:bg-slate-900 rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setIsMobileCalendarOpen((v) => !v)}
                className="flex items-center gap-1.5 text-xs font-black text-slate-900 dark:text-white xl:cursor-default"
              >
                <CalendarDays className="w-3.5 h-3.5 text-teal-600" />
                تقویم ایرانی سریع
                <span className="xl:hidden text-slate-400">
                  {isMobileCalendarOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </span>
              </button>
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/appointments?date=${selectedDate.getFullYear()}-${String(selectedDate.getMonth() + 1).padStart(2, '0')}-${String(selectedDate.getDate()).padStart(2, '0')}`
                  )
                }
                className="text-[10px] font-bold text-teal-600 dark:text-teal-400 hover:underline tabular-nums"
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

      {/* Inline Modals launched straight from Dashboard Quick Actions, Caller-ID Lookup & Cashier Queue */}
      {apptModalConfig.open && (
        <AddAppointmentModal
          initialPatientId={apptModalConfig.initialPatientId}
          initialCallerPhone={apptModalConfig.initialCallerPhone}
          initialDate={apptModalConfig.initialDate}
          onClose={() => setApptModalConfig({ open: false })}
        />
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

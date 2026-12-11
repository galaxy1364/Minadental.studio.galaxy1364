import React, { useMemo, useState, useEffect } from 'react';
import {
  Plus,
  ArrowUpRight,
  ArrowDownRight,
  Search,
  CreditCard,
  Banknote,
  Calendar as CalendarIcon,
  Wallet,
  BarChart3,
  X,
  FileCheck2,
  CalendarClock,
  Stethoscope,
  BellRing,
  Users,
  ShieldCheck,
  Lock,
  Printer,
  Calculator,
  FlaskConical,
} from 'lucide-react';
import { useAppStore } from '../store';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { Link, useSearchParams } from 'react-router-dom';
import { FinancialDashboard } from '../components/FinancialDashboard';
import { ChequesManager } from '../components/finance/ChequesManager';
import { InstallmentsManager } from '../components/finance/InstallmentsManager';
import { DoctorShareManager } from '../components/finance/DoctorShareManager';
import { RemindersManager } from '../components/finance/RemindersManager';
import { PaymentModal } from '../components/PaymentModal';
import {
  buildLiveReminders,
  computeDailyCashRegister,
  computeLabFinancialLedger,
  formatJalaliShort,
  getPatientFinancialSummary,
  parseNumericInput,
} from '../utils/financeEngine';
import { printOfficialClinicReport } from '../utils/exportPrint';
import { isSameDay } from 'date-fns-jalali';

type FinanceTab = 'OVERVIEW' | 'Z_REPORT' | 'CHEQUES' | 'INSTALLMENTS' | 'DOCTOR_SHARE' | 'REMINDERS' | 'DASHBOARD';
type OverviewSubFilter = 'DEBTORS' | 'ALL' | 'PAYMENT' | 'DEBT';

export default function Finance() {
  const {
    patients,
    financeTransactions,
    treatmentRecords,
    cheques,
    installmentPlans,
    appointments,
    customReminders,
    reminderSettings,
    doctorPayouts,
    labOrders,
    canViewFinance,
  } = useAppStore();

  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as FinanceTab) || 'OVERVIEW';

  const [activeTab, setActiveTab] = useState<FinanceTab>(initialTab);
  const [overviewFilter, setOverviewFilter] = useState<OverviewSubFilter>('DEBTORS');
  const [search, setSearch] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isKpiModalOpen, setIsKpiModalOpen] = useState(false);
  const [paymentModalPatientId, setPaymentModalPatientId] = useState<string | null | undefined>(undefined);
  const [zReportDate, setZReportDate] = useState<string>(() => new Date().toISOString().split('T')[0]);
  const [actualPosCount, setActualPosCount] = useState<string>('');
  const [actualCashCount, setActualCashCount] = useState<string>('');

  useEffect(() => {
    const paramTab = searchParams.get('tab') as FinanceTab | null;
    if (
      paramTab &&
      ['OVERVIEW', 'Z_REPORT', 'CHEQUES', 'INSTALLMENTS', 'DOCTOR_SHARE', 'REMINDERS', 'DASHBOARD'].includes(paramTab)
    ) {
      setActiveTab(paramTab);
    }
  }, [searchParams]);

  const handleTabChange = (tab: FinanceTab) => {
    triggerHaptic('light');
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  const liveReminders = useMemo(
    () =>
      buildLiveReminders({
        cheques,
        installmentPlans,
        appointments,
        customReminders,
        patients,
        settings: reminderSettings,
      }),
    [cheques, installmentPlans, appointments, customReminders, patients, reminderSettings]
  );

  const urgentReminderCount = useMemo(
    () => liveReminders.filter((r) => r.severity === 'URGENT' || r.severity === 'WARNING').length,
    [liveReminders]
  );

  const activeChequesCount = useMemo(
    () =>
      cheques.filter(
        (c) =>
          (c.chequeKind === 'CLEARING' && (c.status === 'PENDING' || c.status === 'BOUNCED')) ||
          (c.chequeKind === 'GUARANTEE' && c.status === 'HELD')
      ).length,
    [cheques]
  );

  const activeInstallmentsCount = useMemo(
    () => installmentPlans.filter((p) => p.status === 'ACTIVE').length,
    [installmentPlans]
  );

  // Real KPI summary
  const kpi = useMemo(() => {
    const today = new Date();
    const todayIncome = financeTransactions
      .filter((t) => t.type === 'PAYMENT' && t.status === 'COMPLETED' && isSameDay(new Date(t.date), today))
      .reduce((sum, t) => sum + t.amount, 0);

    const totalPatientDebt = patients.reduce((sum, p) => {
      const s = getPatientFinancialSummary(p.id, treatmentRecords, financeTransactions, cheques, installmentPlans);
      return sum + s.remainingDebt;
    }, 0);

    const pendingClearingAmount = cheques
      .filter((c) => c.chequeKind === 'CLEARING' && c.status === 'PENDING')
      .reduce((sum, c) => sum + c.amount, 0);

    const heldGuaranteeAmount = cheques
      .filter((c) => c.chequeKind === 'GUARANTEE' && c.status === 'HELD')
      .reduce((sum, c) => sum + c.amount, 0);

    const totalDoctorEarned = treatmentRecords.reduce((sum, r) => sum + r.calculatedDoctorShare, 0);
    const totalDoctorPaid = doctorPayouts.reduce((sum, p) => sum + p.amount, 0);
    const doctorPayable = Math.max(0, totalDoctorEarned - totalDoctorPaid);

    const totalCollected = financeTransactions
      .filter((t) => t.type === 'PAYMENT' && t.status === 'COMPLETED')
      .reduce((sum, t) => sum + t.amount, 0);

    return {
      todayIncome,
      totalPatientDebt,
      pendingClearingAmount,
      heldGuaranteeAmount,
      doctorPayable,
      totalCollected,
    };
  }, [financeTransactions, patients, treatmentRecords, cheques, installmentPlans, doctorPayouts]);

  // Patient debt rows
  const patientSummaries = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patients
      .map((p) => ({
        patient: p,
        summary: getPatientFinancialSummary(p.id, treatmentRecords, financeTransactions, cheques, installmentPlans),
      }))
      .filter(({ patient }) => {
        if (!q) return true;
        const hasMatchingCode =
          financeTransactions.some(
            (tx) => tx.patientId === patient.id && (tx.trackingCode || '').toLowerCase().includes(q)
          ) ||
          treatmentRecords.some(
            (tr) => tr.patientId === patient.id && (tr.trackingCode || '').toLowerCase().includes(q)
          ) ||
          cheques.some(
            (chq) =>
              chq.patientId === patient.id &&
              ((chq.trackingCode || '').toLowerCase().includes(q) ||
                chq.sayadiNumber.toLowerCase().includes(q))
          ) ||
          installmentPlans.some(
            (pl) => pl.patientId === patient.id && (pl.trackingCode || '').toLowerCase().includes(q)
          );
        return (
          `${patient.firstName} ${patient.lastName}`.toLowerCase().includes(q) ||
          patient.fileNumber.toLowerCase().includes(q) ||
          patient.mobile.includes(q) ||
          hasMatchingCode
        );
      })
      .sort((a, b) => b.summary.remainingDebt - a.summary.remainingDebt);
  }, [patients, treatmentRecords, financeTransactions, cheques, installmentPlans, search]);

  // Filtered ledger transactions
  const filteredTransactions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...financeTransactions]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .filter((t) => {
        if (overviewFilter === 'PAYMENT' && t.type !== 'PAYMENT') return false;
        if (overviewFilter === 'DEBT' && t.type !== 'DEBT') return false;
        if (!q) return true;
        const p = patients.find((x) => x.id === t.patientId);
        const name = p ? `${p.firstName} ${p.lastName}`.toLowerCase() : '';
        return (
          name.includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          (t.trackingCode || '').toLowerCase().includes(q)
        );
      });
  }, [financeTransactions, overviewFilter, search, patients]);

  const methodLabel = (method: string) => {
    switch (method) {
      case 'CARD':
        return 'کارت‌خوان';
      case 'CASH':
        return 'نقدی';
      case 'TRANSFER':
        return 'کارت‌به‌کارت';
      case 'CHEQUE':
        return 'چک پاس‌شده';
      case 'INSURANCE':
        return 'بیمه';
      default:
        return method;
    }
  };

  const dailyRegister = useMemo(
    () => computeDailyCashRegister(zReportDate, financeTransactions, doctorPayouts),
    [zReportDate, financeTransactions, doctorPayouts]
  );

  const labLedger = useMemo(() => computeLabFinancialLedger(labOrders), [labOrders]);

  const totalDoctorEarned = useMemo(
    () => treatmentRecords.reduce((sum, r) => sum + (r.calculatedDoctorShare || 0), 0),
    [treatmentRecords]
  );
  const netClinicOperationalMargin = useMemo(
    () => kpi.totalCollected - totalDoctorEarned - labLedger.totalLabCost,
    [kpi.totalCollected, totalDoctorEarned, labLedger.totalLabCost]
  );

  const handlePrintZReport = () => {
    triggerHaptic('success');
    const actualPos = actualPosCount.trim() ? parseNumericInput(actualPosCount) : dailyRegister.posCardTotal;
    const actualCash = actualCashCount.trim() ? parseNumericInput(actualCashCount) : dailyRegister.cashTotal;
    const posDiff = actualPos - dailyRegister.posCardTotal;
    const cashDiff = actualCash - dailyRegister.cashTotal;

    printOfficialClinicReport({
      title: `گزارش رسمی بستن صندوق روزانه (Z-Report) — ${formatJalaliShort(zReportDate)}`,
      subtitle: 'کلینیک دندانپزشکی مینادنتال • تفکیک کارت‌خوان، نقدی، کارت‌به‌کارت و تسویه پزشکان',
      dateIso: zReportDate,
      summaryItems: [
        { label: 'جمع کل ورودی صندوق روز', value: `${toPersianDigits(dailyRegister.grossInflow.toLocaleString())} تومان`, accent: 'emerald' },
        { label: 'کارت‌خوان (POS)', value: `${toPersianDigits(dailyRegister.posCardTotal.toLocaleString())} تومان`, accent: 'teal' },
        { label: 'دریافتی نقدی', value: `${toPersianDigits(dailyRegister.cashTotal.toLocaleString())} تومان`, accent: 'amber' },
        { label: 'خالص نقدینگی صندوق', value: `${toPersianDigits(dailyRegister.netCashFlow.toLocaleString())} تومان`, accent: 'slate' },
      ],
      sections: [
        {
          heading: 'تراز تفکیکی صندوق روزانه و تطبیق پایان شیفت',
          columns: ['سرفصل صندوق', 'تعداد تراکنش', 'مبلغ سیستمی (تومان)', 'شمارش واقعی / اختلاف'],
          rows: [
            [
              'دستگاه کارت‌خوان (POS)',
              toPersianDigits(dailyRegister.posCardCount),
              toPersianDigits(dailyRegister.posCardTotal.toLocaleString()),
              `${toPersianDigits(actualPos.toLocaleString())} (اختلاف: ${toPersianDigits(posDiff.toLocaleString())})`,
            ],
            [
              'وجه نقد دخل',
              toPersianDigits(dailyRegister.cashCount),
              toPersianDigits(dailyRegister.cashTotal.toLocaleString()),
              `${toPersianDigits(actualCash.toLocaleString())} (اختلاف: ${toPersianDigits(cashDiff.toLocaleString())})`,
            ],
            [
              'کارت‌به‌کارت / شبا',
              toPersianDigits(dailyRegister.transferCount),
              toPersianDigits(dailyRegister.transferTotal.toLocaleString()),
              '—',
            ],
            [
              'چک‌های پاس‌شده روز',
              toPersianDigits(dailyRegister.chequeClearedCount),
              toPersianDigits(dailyRegister.chequeClearedTotal.toLocaleString()),
              '—',
            ],
            [
              'خروجی تسویه سهم پزشکان',
              toPersianDigits(dailyRegister.doctorPayoutsCount),
              `-${toPersianDigits(dailyRegister.doctorPayoutsOut.toLocaleString())}`,
              '—',
            ],
          ],
        },
        {
          heading: 'تراز لابراتوارها',
          columns: ['نام لابراتوار', 'کل سفارش‌ها', 'سفارش در جریان', 'جمع هزینه (تومان)'],
          rows: labLedger.byLab.map((row) => [
            row.labName,
            toPersianDigits(row.orderCount),
            toPersianDigits(row.activeCount),
            toPersianDigits(row.totalCost.toLocaleString()),
          ]),
          emptyText: 'سفارش لابراتواری ثبت نشده است.',
        },
      ],
      footerNote: `مانده کل لابراتوارها (فعال و تحویلی): ${toPersianDigits(labLedger.totalLabCost.toLocaleString())} تومان • امضا صندوقدار و مدیر کلینیک`,
    });
  };

  if (!canViewFinance) {
    return (
      <div className="pt-8 px-4 max-w-xl mx-auto" dir="rtl">
        <div
          data-testid="finance-rbac-locked"
          className="bg-white dark:bg-slate-900 rounded-3xl border border-amber-200 dark:border-amber-800/60 p-6 text-center space-y-3 shadow-sm"
        >
          <div className="w-14 h-14 rounded-2xl bg-amber-50 dark:bg-amber-900/30 text-amber-600 dark:text-amber-300 flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="text-base font-black text-slate-900 dark:text-white">
            دسترسی به بخش مالی و صندوق محدود شده است
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            بر اساس سطح دسترسی کلینیک، مشاهده تراکنش‌ها، چک‌ها، بستن صندوق روزانه و سهم پزشکان تنها برای مدیر، حسابدار و منشی مجاز است.
          </p>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold"
          >
            بازگشت به داشبورد بالینی
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto h-full flex flex-col gap-2 relative">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        {!isSearchExpanded ? (
          <>
            <div className="flex items-center gap-1.5">
              <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white shrink-0 mr-1">
                مالی و حسابداری
              </h2>
              <button
                onClick={() => {
                  triggerHaptic('light');
                  setIsSearchExpanded(true);
                }}
                className="p-1.5 text-slate-500 hover:text-teal-600 transition-colors bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700"
                title="جستجو"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  triggerHaptic('light');
                  setIsKpiModalOpen(true);
                }}
                className="p-1.5 text-slate-500 hover:text-teal-600 transition-colors bg-white dark:bg-slate-800 rounded-xl border border-slate-200/70 dark:border-slate-700"
                title="خلاصه آمار مالی"
              >
                <BarChart3 className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <Link
                to="/personal-finance"
                onClick={() => triggerHaptic('light')}
                className="flex items-center justify-center bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 px-2.5 py-1.5 rounded-xl font-bold transition-colors text-[11px] shrink-0 gap-1"
              >
                <Wallet className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">مالی شخصی</span>
              </Link>
              <button
                onClick={() => {
                  triggerHaptic('light');
                  setPaymentModalPatientId(null);
                }}
                className="flex items-center justify-center bg-teal-600 hover:bg-teal-700 text-white px-2.5 py-1.5 rounded-xl font-bold transition-all shadow-sm text-xs shrink-0 gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>ثبت دریافت / چک</span>
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center w-full gap-2">
            <div className="relative flex-1">
              <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
              <input
                autoFocus
                type="text"
                placeholder="جستجوی بیمار، کد پیگیری، چک، صیادی یا درمان..."
                className="w-full pl-3 pr-9 py-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-base focus:ring-2 focus:ring-teal-500"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <button
              onClick={() => {
                setSearch('');
                setIsSearchExpanded(false);
              }}
              className="p-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-500 hover:text-rose-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Main Module Navigation Chips */}
      <div className="flex gap-1.5 bg-white dark:bg-slate-800 p-1.5 rounded-2xl border border-slate-200/70 dark:border-slate-700/70 w-full overflow-x-auto no-scrollbar shrink-0">
        {[
          { id: 'OVERVIEW', label: 'تراکنش و بدهکاران', icon: Users, badge: 0 },
          { id: 'Z_REPORT', label: 'بستن صندوق (Z-Report)', icon: Calculator, badge: 0 },
          { id: 'CHEQUES', label: 'چک‌ها', icon: FileCheck2, badge: activeChequesCount },
          { id: 'INSTALLMENTS', label: 'اقساط', icon: CalendarClock, badge: activeInstallmentsCount },
          { id: 'DOCTOR_SHARE', label: 'سهم پزشکان', icon: Stethoscope, badge: 0 },
          { id: 'REMINDERS', label: 'یادآوری‌ها', icon: BellRing, badge: urgentReminderCount, urgent: true },
          { id: 'DASHBOARD', label: 'تحلیل مالی', icon: BarChart3, badge: 0 },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => handleTabChange(tab.id as FinanceTab)}
              className={cn(
                'px-3 py-2 rounded-xl text-[11px] font-bold transition-all whitespace-nowrap flex items-center justify-center gap-1.5 shrink-0',
                isActive
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white hover:bg-slate-50 dark:hover:bg-slate-700/50'
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
              {tab.badge > 0 && (
                <span
                  className={cn(
                    'px-1.5 py-0.2 rounded-full text-[10px] font-black tabular-nums',
                    isActive
                      ? 'bg-white/20 text-white'
                      : tab.urgent
                        ? 'bg-rose-500 text-white'
                        : 'bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                  )}
                >
                  {toPersianDigits(tab.badge)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      <div className="flex-1 overflow-y-auto min-h-0">
        {activeTab === 'CHEQUES' && <ChequesManager searchQuery={search} />}
        {activeTab === 'INSTALLMENTS' && <InstallmentsManager searchQuery={search} />}
        {activeTab === 'DOCTOR_SHARE' && <DoctorShareManager searchQuery={search} />}
        {activeTab === 'REMINDERS' && <RemindersManager searchQuery={search} />}
        {activeTab === 'DASHBOARD' && <FinancialDashboard />}

        {activeTab === 'Z_REPORT' && (
          <div data-testid="finance-zreport-panel" className="space-y-4 pb-24">
            {/* Z-Report Header & Date Selector */}
            <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200/70 dark:border-slate-700/70 p-4 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="font-black text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Calculator className="w-4 h-4 text-amber-600" />
                  بستن صندوق روزانه کلینیک (Z-Report)
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  تاریخ انتخابی: {formatJalaliShort(zReportDate)} • تفکیک دقیق کارت‌خوان، نقدی، کارت‌به‌کارت و کسری/اضافه صندوق
                </p>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={zReportDate}
                  onChange={(e) => setZReportDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200"
                />
                <button
                  type="button"
                  data-testid="finance-zreport-print-btn"
                  onClick={handlePrintZReport}
                  className="tactile-key px-3.5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-black flex items-center gap-1.5 shadow-sm"
                >
                  <Printer className="w-4 h-4" />
                  چاپ رسمی Z-Report
                </button>
              </div>
            </div>

            {/* Daily Register Breakdown Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-700/70">
                <p className="text-[11px] font-bold text-slate-500">کارت‌خوان (POS)</p>
                <p className="text-base font-black text-sky-700 dark:text-sky-300 mt-1 tabular-nums">
                  {toPersianDigits(dailyRegister.posCardTotal.toLocaleString())} <span className="text-[10px] font-normal">تومان</span>
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">{toPersianDigits(dailyRegister.posCardCount)} تراکنش</p>
              </div>
              <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-700/70">
                <p className="text-[11px] font-bold text-slate-500">دریافتی نقدی دخل</p>
                <p className="text-base font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
                  {toPersianDigits(dailyRegister.cashTotal.toLocaleString())} <span className="text-[10px] font-normal">تومان</span>
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">{toPersianDigits(dailyRegister.cashCount)} تراکنش</p>
              </div>
              <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-700/70">
                <p className="text-[11px] font-bold text-slate-500">کارت‌به‌کارت و چک پاس‌شده</p>
                <p className="text-base font-black text-indigo-700 dark:text-indigo-300 mt-1 tabular-nums">
                  {toPersianDigits((dailyRegister.transferTotal + dailyRegister.chequeClearedTotal).toLocaleString())}{' '}
                  <span className="text-[10px] font-normal">تومان</span>
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  {toPersianDigits(dailyRegister.transferCount + dailyRegister.chequeClearedCount)} فقره
                </p>
              </div>
              <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/70 dark:border-slate-700/70">
                <p className="text-[11px] font-bold text-slate-500">خالص نقدینگی امروز</p>
                <p className="text-base font-black text-teal-700 dark:text-teal-300 mt-1 tabular-nums">
                  {toPersianDigits(dailyRegister.netCashFlow.toLocaleString())} <span className="text-[10px] font-normal">تومان</span>
                </p>
                <p className="text-[10px] text-slate-400 mt-0.5">
                  پس از کسر {toPersianDigits(dailyRegister.doctorPayoutsOut.toLocaleString())} تسویه پزشک
                </p>
              </div>
            </div>

            {/* Physical POS & Cash Reconciliation */}
            {(() => {
              const hasActualPos = actualPosCount.trim().length > 0;
              const hasActualCash = actualCashCount.trim().length > 0;
              const actualPos = hasActualPos ? parseNumericInput(actualPosCount) : dailyRegister.posCardTotal;
              const actualCash = hasActualCash ? parseNumericInput(actualCashCount) : dailyRegister.cashTotal;
              const totalVariance = (actualPos - dailyRegister.posCardTotal) + (actualCash - dailyRegister.cashTotal);

              return (
                <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200/70 dark:border-slate-700/70 p-4 space-y-3">
                  <h4 className="font-black text-xs sm:text-sm text-slate-900 dark:text-white">
                    تطبیق واقعی پایان شیفت (پرینت دستگاه پوز و شمارش نقدی)
                  </h4>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        جمع پرینت دستگاه کارت‌خوان (تومان)
                      </label>
                      <input
                        data-testid="zreport-actual-pos-input"
                        type="text"
                        dir="ltr"
                        placeholder={String(dailyRegister.posCardTotal)}
                        value={actualPosCount}
                        onChange={(e) => setActualPosCount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-left font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                        شمارش واقعی وجه نقد صندوق (تومان)
                      </label>
                      <input
                        data-testid="zreport-actual-cash-input"
                        type="text"
                        dir="ltr"
                        placeholder={String(dailyRegister.cashTotal)}
                        value={actualCashCount}
                        onChange={(e) => setActualCashCount(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-mono text-left font-bold text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>
                  <div
                    data-testid="zreport-variance-box"
                    className={cn(
                      'p-3 rounded-2xl border flex items-center justify-between text-xs font-black',
                      totalVariance === 0
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                        : totalVariance > 0
                          ? 'bg-sky-50/70 dark:bg-sky-950/30 border-sky-200 dark:border-sky-800 text-sky-800 dark:text-sky-300'
                          : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800 text-rose-800 dark:text-rose-300'
                    )}
                  >
                    <span>
                      {totalVariance === 0
                        ? 'صندوق کاملاً تراز است (صفر مغایرت)'
                        : totalVariance > 0
                          ? 'اضافه صندوق نسبت به سیستم'
                          : 'کسری صندوق نسبت به سیستم'}
                    </span>
                    <span dir="ltr" className="tabular-nums">
                      {totalVariance > 0 ? '+' : ''}
                      {toPersianDigits(totalVariance.toLocaleString())} تومان
                    </span>
                  </div>
                </div>
              );
            })()}

            {/* Lab Accounts Payable Ledger & Clinic Operational Margin */}
            <div
              data-testid="finance-lab-ledger-box"
              className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-200/70 dark:border-slate-700/70 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-black text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <FlaskConical className="w-4 h-4 text-fuchsia-600" />
                  تراز لابراتوارها و خالص عملیاتی کلینیک
                </h4>
                <span className="text-xs font-black text-fuchsia-700 dark:text-fuchsia-300 tabular-nums">
                  کل هزینه لابراتوارها: {toPersianDigits(labLedger.totalLabCost.toLocaleString())} تومان
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-900/50 p-3 rounded-2xl">
                <div>
                  <p className="text-[10px] text-slate-500">کل دریافتی صندوق</p>
                  <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                    {toPersianDigits(kpi.totalCollected.toLocaleString())} تومان
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">سهم پزشکان + لابراتوار</p>
                  <p className="text-xs font-black text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
                    {toPersianDigits((totalDoctorEarned + labLedger.totalLabCost).toLocaleString())} تومان
                  </p>
                </div>
                <div>
                  <p className="text-[10px] text-slate-500">خالص عملیاتی کلینیک</p>
                  <p
                    className={cn(
                      'text-xs font-black tabular-nums mt-0.5',
                      netClinicOperationalMargin >= 0
                        ? 'text-teal-700 dark:text-teal-300'
                        : 'text-rose-600 dark:text-rose-400'
                    )}
                  >
                    {toPersianDigits(netClinicOperationalMargin.toLocaleString())} تومان
                  </p>
                </div>
              </div>

              {labLedger.byLab.length === 0 ? (
                <p className="text-xs text-slate-400 text-center py-4">سفارش لابراتواری ثبت نشده است.</p>
              ) : (
                <div className="space-y-2">
                  {labLedger.byLab.map((row) => (
                    <div
                      key={row.labName}
                      className="flex items-center justify-between gap-2 p-3 rounded-2xl bg-slate-50/80 dark:bg-slate-900/50 border border-slate-100 dark:border-slate-700/60"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-black text-slate-900 dark:text-white truncate">{row.labName}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5">
                          {toPersianDigits(row.orderCount)} سفارش ({toPersianDigits(row.activeCount)} در جریان • {toPersianDigits(row.deliveredCount)} تحویلی)
                        </p>
                      </div>
                      <div className="text-left shrink-0">
                        <p className="text-xs font-black text-fuchsia-700 dark:text-fuchsia-300 tabular-nums">
                          {toPersianDigits(row.totalCost.toLocaleString())} تومان
                        </p>
                        {row.activeCost > 0 && (
                          <p className="text-[10px] text-amber-600 dark:text-amber-400 tabular-nums">
                            در جریان: {toPersianDigits(row.activeCost.toLocaleString())}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab === 'OVERVIEW' && (
          <div className="space-y-3 pb-24">
            {/* Compact KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
              <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">دریافتی کل صندوق</p>
                <p className="text-sm sm:text-base font-black text-emerald-600 dark:text-emerald-400 mt-0.5 tabular-nums">
                  {toPersianDigits(kpi.totalCollected.toLocaleString())}{' '}
                  <span className="text-[10px] font-normal">تومان</span>
                </p>
              </div>
              <div className="bg-white dark:bg-slate-800 p-3 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">بدهی مانده بیماران</p>
                <p className="text-sm sm:text-base font-black text-rose-600 dark:text-rose-400 mt-0.5 tabular-nums">
                  {toPersianDigits(kpi.totalPatientDebt.toLocaleString())}{' '}
                  <span className="text-[10px] font-normal">تومان</span>
                </p>
              </div>
              <button
                onClick={() => handleTabChange('CHEQUES')}
                className="text-right bg-white dark:bg-slate-800 p-3 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm hover:border-amber-300 transition-colors"
              >
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">چک پاس‌شونده در جریان</p>
                <p className="text-sm sm:text-base font-black text-amber-600 dark:text-amber-400 mt-0.5 tabular-nums">
                  {toPersianDigits(kpi.pendingClearingAmount.toLocaleString())}{' '}
                  <span className="text-[10px] font-normal">تومان</span>
                </p>
              </button>
              <button
                onClick={() => handleTabChange('DOCTOR_SHARE')}
                className="text-right bg-white dark:bg-slate-800 p-3 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm hover:border-indigo-300 transition-colors"
              >
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">مانده سهم پزشکان (از کارکرد)</p>
                <p className="text-sm sm:text-base font-black text-indigo-600 dark:text-indigo-400 mt-0.5 tabular-nums">
                  {toPersianDigits(kpi.doctorPayable.toLocaleString())}{' '}
                  <span className="text-[10px] font-normal">تومان</span>
                </p>
              </button>
            </div>

            {/* Sub-filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
              {[
                { id: 'DEBTORS', label: 'وضعیت حساب بیماران' },
                { id: 'ALL', label: 'همه تراکنش‌ها' },
                { id: 'PAYMENT', label: 'دریافتی‌ها (سبز)' },
                { id: 'DEBT', label: 'بدهی‌های ثبت‌شده (قرمز)' },
              ].map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    triggerHaptic('light');
                    setOverviewFilter(f.id as OverviewSubFilter);
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors',
                    overviewFilter === f.id
                      ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                  )}
                >
                  {f.label}
                </button>
              ))}
            </div>

            {/* View 1: Patient Financial Ledger / Debtors */}
            {overviewFilter === 'DEBTORS' ? (
              <div className="space-y-2">
                {patientSummaries.map(({ patient, summary }) => (
                  <div
                    key={patient.id}
                    className="bg-white dark:bg-slate-800 rounded-2xl p-3.5 border border-slate-100 dark:border-slate-700/60 shadow-sm space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          to={`/patients/${patient.id}`}
                          className="font-black text-sm text-slate-900 dark:text-white hover:text-teal-600 transition-colors"
                        >
                          {patient.firstName} {patient.lastName}
                        </Link>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          پرونده {toPersianDigits(patient.fileNumber)} • {toPersianDigits(patient.mobile)}
                        </p>
                      </div>
                      <button
                        onClick={() => {
                          triggerHaptic('light');
                          setPaymentModalPatientId(patient.id);
                        }}
                        className="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold shrink-0"
                      >
                        + ثبت پرداخت / چک
                      </button>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center bg-slate-50 dark:bg-slate-900/50 p-2.5 rounded-xl">
                      <div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">کل کارکرد</p>
                        <p className="text-xs font-black text-slate-800 dark:text-slate-200 tabular-nums mt-0.5">
                          {toPersianDigits(summary.totalBilled.toLocaleString())}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">پرداخت‌شده</p>
                        <p className="text-xs font-black text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                          {toPersianDigits(summary.totalPaid.toLocaleString())}
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">مانده بدهی</p>
                        <p
                          className={cn(
                            'text-xs font-black tabular-nums mt-0.5',
                            summary.remainingDebt > 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-emerald-600 dark:text-emerald-400'
                          )}
                        >
                          {summary.remainingDebt > 0
                            ? toPersianDigits(summary.remainingDebt.toLocaleString())
                            : 'تسویه'}
                        </p>
                      </div>
                    </div>

                    {(summary.pendingClearingCheques > 0 ||
                      summary.heldGuaranteeCheques > 0 ||
                      summary.activeInstallmentsRemaining > 0) && (
                      <div className="flex flex-wrap gap-1.5 text-[10px] font-bold">
                        {summary.pendingClearingCheques > 0 && (
                          <span className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-300 flex items-center gap-1 tabular-nums">
                            <FileCheck2 className="w-3 h-3" />
                            چک پاس‌شونده: {toPersianDigits(summary.pendingClearingCheques.toLocaleString())}
                          </span>
                        )}
                        {summary.heldGuaranteeCheques > 0 && (
                          <span className="px-2 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-900/20 text-indigo-700 dark:text-indigo-300 flex items-center gap-1 tabular-nums">
                            <ShieldCheck className="w-3 h-3" />
                            چک ضمانت: {toPersianDigits(summary.heldGuaranteeCheques.toLocaleString())}
                          </span>
                        )}
                        {summary.activeInstallmentsRemaining > 0 && (
                          <span className="px-2 py-1 rounded-lg bg-teal-50 dark:bg-teal-900/20 text-teal-700 dark:text-teal-300 flex items-center gap-1 tabular-nums">
                            <CalendarClock className="w-3 h-3" />
                            مانده اقساط: {toPersianDigits(summary.activeInstallmentsRemaining.toLocaleString())}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              /* View 2: Real Ledger Transactions */
              <div className="space-y-1.5">
                {filteredTransactions.length === 0 ? (
                  <div className="bg-white dark:bg-slate-800 rounded-2xl p-8 text-center text-xs text-slate-500">
                    تراکنشی یافت نشد.
                  </div>
                ) : (
                  filteredTransactions.map((t) => {
                    const patient = patients.find((p) => p.id === t.patientId);
                    const isPayment = t.type === 'PAYMENT';

                    return (
                      <div
                        key={t.id}
                        className="flex flex-row gap-2.5 p-3 rounded-2xl bg-white dark:bg-slate-800 shadow-sm border border-slate-100 dark:border-slate-700/60 items-center justify-between"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div
                            className={cn(
                              'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
                              isPayment
                                ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400'
                                : 'bg-rose-50 dark:bg-rose-900/20 text-rose-600 dark:text-rose-400'
                            )}
                          >
                            {isPayment ? (
                              <ArrowDownRight className="w-4 h-4" />
                            ) : (
                              <ArrowUpRight className="w-4 h-4" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                              {patient ? `${patient.firstName} ${patient.lastName}` : 'بیمار'}
                            </p>
                            {t.description && (
                              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {t.description}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-1.5 text-[10px] text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className="flex items-center gap-0.5">
                                <CalendarIcon className="w-3 h-3" />
                                {formatJalaliShort(t.date)}
                              </span>
                              <span className="flex items-center gap-0.5 bg-slate-50 dark:bg-slate-900 px-1.5 py-0.5 rounded-md border border-slate-100 dark:border-slate-700">
                                {t.method === 'CARD' ? (
                                  <CreditCard className="w-2.5 h-2.5" />
                                ) : (
                                  <Banknote className="w-2.5 h-2.5" />
                                )}
                                {methodLabel(t.method)}
                              </span>
                              {t.trackingCode && (
                                <span
                                  dir="ltr"
                                  className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 select-all"
                                >
                                  {t.trackingCode}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col items-end gap-1 shrink-0">
                          <p
                            className={cn(
                              'font-black text-xs sm:text-sm flex items-center gap-1 tabular-nums',
                              isPayment
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            )}
                          >
                            <span dir="ltr">{toPersianDigits(t.amount.toLocaleString())}</span>
                            <span className="text-[10px] opacity-75">تومان</span>
                          </p>
                          <span
                            className={cn(
                              'px-2 py-0.5 text-[10px] font-bold rounded-lg',
                              t.status === 'COMPLETED'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                                : 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                            )}
                          >
                            {t.status === 'COMPLETED' ? 'تسویه‌شده' : 'بدهکار'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Real KPI Summary Modal */}
      {isKpiModalOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsKpiModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 rounded-none sm:rounded-3xl shadow-2xl w-full sm:max-w-sm overflow-hidden h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800 shrink-0">
              <h3 className="font-black text-slate-900 dark:text-white text-sm">خلاصه وضعیت مالی کلینیک</h3>
              <button
                onClick={() => setIsKpiModalOpen(false)}
                className="p-2 text-slate-500 bg-slate-100 dark:bg-slate-800 rounded-full"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-y-auto p-4 pb-safe grid grid-cols-2 gap-2.5 content-start">
              <div className="bg-emerald-50/60 dark:bg-emerald-900/20 p-3 rounded-2xl">
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">دریافتی امروز</p>
                <p className="text-sm font-black text-emerald-700 dark:text-emerald-300 mt-1 tabular-nums">
                  {toPersianDigits(kpi.todayIncome.toLocaleString())} تومان
                </p>
              </div>
              <div className="bg-rose-50/60 dark:bg-rose-900/20 p-3 rounded-2xl">
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">مانده بدهی بیماران</p>
                <p className="text-sm font-black text-rose-700 dark:text-rose-300 mt-1 tabular-nums">
                  {toPersianDigits(kpi.totalPatientDebt.toLocaleString())} تومان
                </p>
              </div>
              <div className="bg-amber-50/60 dark:bg-amber-900/20 p-3 rounded-2xl">
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">چک پاس‌شونده در جریان</p>
                <p className="text-sm font-black text-amber-700 dark:text-amber-300 mt-1 tabular-nums">
                  {toPersianDigits(kpi.pendingClearingAmount.toLocaleString())} تومان
                </p>
              </div>
              <div className="bg-indigo-50/60 dark:bg-indigo-900/20 p-3 rounded-2xl">
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">چک ضمانت (امانت)</p>
                <p className="text-sm font-black text-indigo-700 dark:text-indigo-300 mt-1 tabular-nums">
                  {toPersianDigits(kpi.heldGuaranteeAmount.toLocaleString())} تومان
                </p>
              </div>
              <div className="col-span-2 bg-teal-50/70 dark:bg-teal-900/20 p-3 rounded-2xl flex items-center justify-between">
                <div>
                  <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">مانده سهم قابل پرداخت پزشکان</p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400">محاسبه‌شده بر اساس کارکرد واقعی (مستقل از بدهی)</p>
                </div>
                <p className="text-sm font-black text-teal-700 dark:text-teal-300 tabular-nums">
                  {toPersianDigits(kpi.doctorPayable.toLocaleString())} تومان
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Global Payment / Cheque Modal */}
      {paymentModalPatientId !== undefined && (
        <PaymentModal
          patientId={paymentModalPatientId || undefined}
          onClose={() => setPaymentModalPatientId(undefined)}
        />
      )}
    </div>
  );
}

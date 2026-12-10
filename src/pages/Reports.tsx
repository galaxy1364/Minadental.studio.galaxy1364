import React, { useMemo, useState } from 'react';
import { format } from 'date-fns-jalali';
import { useAppStore } from '../store';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import {
  TrendingUp,
  Printer,
  Download,
  Lock,
  Stethoscope,
  CircleDollarSign,
  FlaskConical,
  FileCheck2,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import {
  formatJalaliShort,
  getPatientFinancialSummary,
  getShareModelLabel,
} from '../utils/financeEngine';
import { downloadCsv, printOfficialClinicReport } from '../utils/exportPrint';

type PeriodFilter = 'ALL' | '30D' | '90D';

const PERIOD_LABELS: Record<PeriodFilter, string> = {
  ALL: 'کل دوره فعالیت',
  '30D': '۳۰ روز اخیر',
  '90D': '۹۰ روز اخیر',
};

export default function Reports() {
  const {
    patients,
    doctors,
    treatmentRecords,
    financeTransactions,
    cheques,
    installmentPlans,
    doctorPayouts,
    labOrders,
    canViewFinance,
  } = useAppStore();

  const [period, setPeriod] = useState<PeriodFilter>('ALL');

  const cutoffMs = useMemo(() => {
    if (period === '30D') return Date.now() - 30 * 86400000;
    if (period === '90D') return Date.now() - 90 * 86400000;
    return 0;
  }, [period]);

  const inPeriod = (iso?: string) => {
    if (!cutoffMs) return true;
    if (!iso) return false;
    const ms = new Date(iso).getTime();
    return Number.isFinite(ms) && ms >= cutoffMs;
  };

  const filteredTx = useMemo(
    () => financeTransactions.filter((t) => inPeriod(t.date)),
    [financeTransactions, cutoffMs]
  );

  const filteredTreatments = useMemo(
    () => treatmentRecords.filter((t) => inPeriod(t.date)),
    [treatmentRecords, cutoffMs]
  );

  const filteredPayouts = useMemo(
    () => doctorPayouts.filter((p) => inPeriod(p.date)),
    [doctorPayouts, cutoffMs]
  );

  const filteredLabs = useMemo(
    () => labOrders.filter((l) => inPeriod(l.sentDate)),
    [labOrders, cutoffMs]
  );

  const monthlyChartData = useMemo(() => {
    const monthlyRevenue: Record<string, number> = {};
    filteredTx.forEach((t) => {
      if (t.status === 'COMPLETED' && t.type === 'PAYMENT' && t.amount > 0 && t.date) {
        const dateObj = new Date(t.date);
        if (!isNaN(dateObj.getTime())) {
          const month = format(dateObj, 'MMMM');
          monthlyRevenue[month] = (monthlyRevenue[month] || 0) + t.amount;
        }
      }
    });
    return Object.keys(monthlyRevenue).map((month) => ({
      month,
      revenue: monthlyRevenue[month],
    }));
  }, [filteredTx]);

  const financialSummary = useMemo(() => {
    const totalCollected = filteredTx
      .filter((t) => t.status === 'COMPLETED' && t.type === 'PAYMENT')
      .reduce((s, t) => s + t.amount, 0);

    const grossProduction = filteredTreatments.reduce((s, r) => s + r.fee, 0);
    const totalDiscounts = filteredTreatments.reduce((s, r) => s + (r.discount || 0), 0);
    const totalLabCost = filteredTreatments.reduce((s, r) => s + r.labCost, 0);
    const totalDoctorShare = filteredTreatments.reduce((s, r) => s + r.calculatedDoctorShare, 0);
    const totalDoctorPaid = filteredPayouts.reduce((s, p) => s + p.amount, 0);
    const remainingDoctorPayable = Math.max(0, totalDoctorShare - totalDoctorPaid);

    const totalPatientDebt = patients.reduce((sum, p) => {
      const s = getPatientFinancialSummary(
        p.id,
        treatmentRecords,
        financeTransactions,
        cheques,
        installmentPlans
      );
      return sum + s.remainingDebt;
    }, 0);

    const pendingClearingCheques = cheques
      .filter((c) => c.chequeKind === 'CLEARING' && c.status === 'PENDING')
      .reduce((s, c) => s + c.amount, 0);

    const methodTotals: Record<string, number> = {};
    filteredTx
      .filter((t) => t.status === 'COMPLETED' && t.type === 'PAYMENT')
      .forEach((t) => {
        methodTotals[t.method] = (methodTotals[t.method] || 0) + t.amount;
      });

    return {
      totalCollected,
      grossProduction,
      totalDiscounts,
      totalLabCost,
      totalDoctorShare,
      totalDoctorPaid,
      remainingDoctorPayable,
      totalPatientDebt,
      pendingClearingCheques,
      methodTotals,
    };
  }, [
    filteredTx,
    filteredTreatments,
    filteredPayouts,
    patients,
    treatmentRecords,
    financeTransactions,
    cheques,
    installmentPlans,
  ]);

  const doctorRows = useMemo(() => {
    return doctors.map((doc) => {
      const recs = filteredTreatments.filter((r) => r.doctorId === doc.id);
      const pays = filteredPayouts.filter((p) => p.doctorId === doc.id);
      const gross = recs.reduce((s, r) => s + r.fee, 0);
      const lab = recs.reduce((s, r) => s + r.labCost, 0);
      const earned = recs.reduce((s, r) => s + r.calculatedDoctorShare, 0);
      const paid = pays.reduce((s, p) => s + p.amount, 0);
      const remaining = Math.max(0, earned - paid);
      return {
        doctor: doc,
        count: recs.length,
        gross,
        lab,
        earned,
        paid,
        remaining,
      };
    });
  }, [doctors, filteredTreatments, filteredPayouts]);

  if (!canViewFinance) {
    return (
      <div
        data-testid="reports-rbac-locked"
        dir="rtl"
        className="max-w-lg mx-auto my-12 bg-white dark:bg-slate-800 rounded-3xl p-8 text-center border border-slate-200 dark:border-slate-700 shadow-sm space-y-3"
      >
        <div className="w-12 h-12 rounded-2xl bg-rose-50 dark:bg-rose-900/30 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-6 h-6" />
        </div>
        <h2 className="font-black text-base text-slate-900 dark:text-white">
          دسترسی به گزارش‌های مالی محدود شده است
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          مشاهده و چاپ گزارش‌های رسمی مالی و سهم پزشکان تنها برای مدیر کلینیک، حسابدار یا پرسنل دارای مجوز مالی فعال است.
        </p>
      </div>
    );
  }

  const methodLabelFa = (method: string) => {
    switch (method) {
      case 'CARD':
        return 'کارت‌خوان (POS)';
      case 'CASH':
        return 'نقدی';
      case 'TRANSFER':
        return 'کارت‌به‌کارت / واریز بانکی';
      case 'CHEQUE':
        return 'چک پاس‌شده';
      case 'INSURANCE':
        return 'سهم بیمه';
      default:
        return method;
    }
  };

  const handlePrintOfficialFinancialReport = () => {
    triggerHaptic('light');
    printOfficialClinicReport({
      title: 'گزارش رسمی مالی و عملکرد صندوق کلینیک',
      subtitle: 'گزارش تجمیعی درآمد، کارکرد، لابراتوار، مطالبات و چک‌های در جریان',
      periodLabel: PERIOD_LABELS[period],
      referenceCode: `FIN-RPT-${format(new Date(), 'yyyyMMdd')}`,
      summaryItems: [
        {
          label: 'جمع دریافتی وصول‌شده',
          value: `${toPersianDigits(financialSummary.totalCollected.toLocaleString())} تومان`,
          accent: 'emerald',
        },
        {
          label: 'جمع کارکرد بالینی',
          value: `${toPersianDigits(financialSummary.grossProduction.toLocaleString())} تومان`,
          accent: 'teal',
        },
        {
          label: 'مانده بدهی بیماران',
          value: `${toPersianDigits(financialSummary.totalPatientDebt.toLocaleString())} تومان`,
          accent: 'rose',
        },
        {
          label: 'هزینه لابراتوار دوره',
          value: `${toPersianDigits(financialSummary.totalLabCost.toLocaleString())} تومان`,
          accent: 'amber',
        },
        {
          label: 'چک‌های پاس‌شونده در جریان',
          value: `${toPersianDigits(financialSummary.pendingClearingCheques.toLocaleString())} تومان`,
          accent: 'slate',
        },
        {
          label: 'مانده سهم قابل پرداخت پزشکان',
          value: `${toPersianDigits(financialSummary.remainingDoctorPayable.toLocaleString())} تومان`,
          accent: 'teal',
        },
      ],
      sections: [
        {
          heading: 'تفکیک دریافتی‌ها بر اساس روش پرداخت',
          columns: ['روش پرداخت', 'مبلغ وصول‌شده (تومان)'],
          rows: Object.entries(financialSummary.methodTotals).map(([m, amt]) => [
            methodLabelFa(m),
            toPersianDigits(amt.toLocaleString()),
          ]),
          emptyText: 'در این بازه پرداخت وصول‌شده‌ای ثبت نشده است.',
        },
        {
          heading: 'خلاصه کارکرد و سهم پزشکان',
          columns: ['نام پزشک', 'تعداد درمان', 'کارکرد کل', 'هزینه لابراتوار', 'سهم پزشک', 'پرداخت‌شده', 'مانده'],
          rows: doctorRows.map((row) => [
            row.doctor.name,
            toPersianDigits(row.count),
            toPersianDigits(row.gross.toLocaleString()),
            toPersianDigits(row.lab.toLocaleString()),
            toPersianDigits(row.earned.toLocaleString()),
            toPersianDigits(row.paid.toLocaleString()),
            toPersianDigits(row.remaining.toLocaleString()),
          ]),
        },
        {
          heading: 'آخرین سفارش‌های لابراتوار در بازه',
          columns: ['کد پیگیری', 'لابراتوار', 'دندان', 'تاریخ ارسال', 'هزینه (تومان)', 'وضعیت'],
          rows: filteredLabs.slice(0, 15).map((l) => [
            l.trackingCode || '—',
            l.labName,
            l.toothNumber || '—',
            formatJalaliShort(l.sentDate),
            toPersianDigits((l.cost || 0).toLocaleString()),
            l.status,
          ]),
          emptyText: 'سفارش لابراتواری در این بازه ثبت نشده است.',
        },
      ],
      rightSignatureLabel: 'امضا و مهر مدیر کلینیک',
      leftSignatureLabel: 'امضای مسئول مالی / حسابداری',
    });
  };

  const handlePrintDoctorShareReport = () => {
    triggerHaptic('light');
    printOfficialClinicReport({
      title: 'گزارش رسمی تسویه و سهم پزشکان کلینیک',
      subtitle: 'محاسبه‌شده بر مبنای کارکرد انجام‌شده (مستقل از وضعیت بدهی بیمار)',
      periodLabel: PERIOD_LABELS[period],
      referenceCode: `DOC-RPT-${format(new Date(), 'yyyyMMdd')}`,
      summaryItems: [
        {
          label: 'جمع کارکرد کل پزشکان',
          value: `${toPersianDigits(financialSummary.grossProduction.toLocaleString())} تومان`,
          accent: 'slate',
        },
        {
          label: 'جمع سهم قطعی پزشکان',
          value: `${toPersianDigits(financialSummary.totalDoctorShare.toLocaleString())} تومان`,
          accent: 'teal',
        },
        {
          label: 'مانده قابل پرداخت',
          value: `${toPersianDigits(financialSummary.remainingDoctorPayable.toLocaleString())} تومان`,
          accent: 'emerald',
        },
      ],
      sections: [
        {
          heading: 'جدول تفصیلی سهم‌بندی هر پزشک',
          columns: ['پزشک', 'مدل محاسبه', 'تعداد درمان', 'کارکرد', 'لابراتوار', 'سهم قطعی', 'پرداخت‌شده', 'مانده'],
          rows: doctorRows.map((row) => [
            row.doctor.name,
            getShareModelLabel(row.doctor.shareModel, row.doctor.sharePercent, row.doctor.deductLabCost),
            toPersianDigits(row.count),
            toPersianDigits(row.gross.toLocaleString()),
            toPersianDigits(row.lab.toLocaleString()),
            toPersianDigits(row.earned.toLocaleString()),
            toPersianDigits(row.paid.toLocaleString()),
            toPersianDigits(row.remaining.toLocaleString()),
          ]),
        },
        {
          heading: 'تاریخچه پرداخت‌ها و تسویه‌ها با پزشکان',
          columns: ['کد پیگیری', 'پزشک', 'تاریخ', 'روش پرداخت', 'مبلغ (تومان)', 'توضیحات'],
          rows: filteredPayouts.map((po) => {
            const doc = doctors.find((d) => d.id === po.doctorId);
            return [
              po.trackingCode || '—',
              doc?.name || 'پزشک',
              formatJalaliShort(po.date),
              methodLabelFa(po.method),
              toPersianDigits(po.amount.toLocaleString()),
              po.notes || '—',
            ];
          }),
          emptyText: 'پرداخت تسویه‌ای در این بازه ثبت نشده است.',
        },
      ],
      rightSignatureLabel: 'تأیید مدیر کلینیک',
      leftSignatureLabel: 'تأیید حسابداری کلینیک',
    });
  };

  const handleExportCsv = () => {
    triggerHaptic('light');
    downloadCsv(
      `minadental-report-${period.toLowerCase()}.csv`,
      ['پزشک', 'مدل سهم‌بندی', 'تعداد درمان', 'کارکرد کل', 'هزینه لابراتوار', 'سهم پزشک', 'پرداخت‌شده', 'مانده قابل پرداخت'],
      doctorRows.map((r) => [
        r.doctor.name,
        getShareModelLabel(r.doctor.shareModel, r.doctor.sharePercent, r.doctor.deductLabCost),
        r.count,
        r.gross,
        r.lab,
        r.earned,
        r.paid,
        r.remaining,
      ])
    );
  };

  return (
    <div className="pb-24 pt-4 px-3 sm:px-6 max-w-6xl mx-auto space-y-5" dir="rtl">
      {/* Header & Official Print Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
            گزارش‌ساز رسمی مالی و سهم پزشکان
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            بر مبنای داده‌های واقعی ثبت‌شده کلینیک در پایگاه داده (بدون آمار مصنوعی)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="reports-print-financial-btn"
            onClick={handlePrintOfficialFinancialReport}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <Printer className="w-4 h-4" />
            چاپ گزارش رسمی مالی
          </button>
          <button
            type="button"
            data-testid="reports-print-doctor-share-btn"
            onClick={handlePrintDoctorShareReport}
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shadow-sm transition-colors"
          >
            <Stethoscope className="w-4 h-4" />
            چاپ گزارش سهم پزشکان
          </button>
          <button
            type="button"
            data-testid="reports-export-csv-btn"
            onClick={handleExportCsv}
            className="flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold hover:bg-slate-50"
          >
            <Download className="w-4 h-4" />
            خروجی CSV
          </button>
        </div>
      </div>

      {/* Period Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
        {(['ALL', '30D', '90D'] as PeriodFilter[]).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setPeriod(p);
            }}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-colors border',
              period === p
                ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {PERIOD_LABELS[p]}
          </button>
        ))}
      </div>

      {/* Live KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <CircleDollarSign className="w-3.5 h-3.5 text-emerald-600" /> جمع دریافتی وصول‌شده
          </span>
          <p className="text-lg font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {toPersianDigits(financialSummary.totalCollected.toLocaleString())}{' '}
            <span className="text-[10px] font-normal text-slate-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500">جمع کارکرد بالینی دوره</span>
          <p className="text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {toPersianDigits(financialSummary.grossProduction.toLocaleString())}{' '}
            <span className="text-[10px] font-normal text-slate-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <span className="text-[11px] font-bold text-rose-500">مانده بدهی فعلی بیماران</span>
          <p className="text-lg font-black text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            {toPersianDigits(financialSummary.totalPatientDebt.toLocaleString())}{' '}
            <span className="text-[10px] font-normal text-slate-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <span className="text-[11px] font-bold text-amber-600 flex items-center gap-1">
            <FlaskConical className="w-3.5 h-3.5" /> هزینه لابراتوار دوره
          </span>
          <p className="text-lg font-black text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {toPersianDigits(financialSummary.totalLabCost.toLocaleString())}{' '}
            <span className="text-[10px] font-normal text-slate-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1">
            <FileCheck2 className="w-3.5 h-3.5 text-indigo-500" /> چک‌های پاس‌شونده در جریان
          </span>
          <p className="text-lg font-black text-indigo-600 dark:text-indigo-400 mt-1 tabular-nums">
            {toPersianDigits(financialSummary.pendingClearingCheques.toLocaleString())}{' '}
            <span className="text-[10px] font-normal text-slate-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-teal-200/80 dark:border-teal-800/60 shadow-sm">
          <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300">
            مانده سهم قابل پرداخت پزشکان
          </span>
          <p className="text-lg font-black text-teal-700 dark:text-teal-300 mt-1 tabular-nums">
            {toPersianDigits(financialSummary.remainingDoctorPayable.toLocaleString())}{' '}
            <span className="text-[10px] font-normal text-slate-400">تومان</span>
          </p>
        </div>
      </div>

      {/* Live Monthly Revenue Chart (Zero Fake Fallback) */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl shadow-sm border border-slate-100 dark:border-slate-700/60">
        <div className="flex items-center gap-3 mb-5">
          <div className="p-2.5 bg-teal-50 dark:bg-teal-900/30 text-teal-600 rounded-2xl">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">
              نمودار درآمد ماهانه واقعی (تومان)
            </h3>
            <p className="text-xs text-slate-500">بر اساس پرداخت‌های وصول‌شده در بازه انتخابی</p>
          </div>
        </div>

        {monthlyChartData.length === 0 ? (
          <div className="h-56 flex items-center justify-center rounded-2xl bg-slate-50 dark:bg-slate-900/40 text-xs font-bold text-slate-500">
            در بازه انتخابی هنوز پرداخت وصول‌شده‌ای ثبت نشده است.
          </div>
        ) : (
          <div className="h-72 w-full" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 16, right: 24, left: 16, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                <XAxis dataKey="month" tick={{ fill: '#6b7280', fontSize: 12 }} />
                <YAxis
                  tickFormatter={(value) =>
                    new Intl.NumberFormat('fa-IR', { notation: 'compact', compactDisplay: 'short' }).format(
                      value
                    )
                  }
                  tick={{ fill: '#6b7280', fontSize: 12 }}
                />
                <Tooltip
                  formatter={(value: number) => new Intl.NumberFormat('fa-IR').format(value) + ' تومان'}
                  contentStyle={{
                    borderRadius: '12px',
                    border: 'none',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)',
                  }}
                />
                <Legend />
                <Bar dataKey="revenue" name="درآمد واقعی" fill="#0d9488" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Live Doctor Share Breakdown Table */}
      <div className="bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700/60 shadow-sm overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
          <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Stethoscope className="w-4 h-4 text-teal-600" />
            خلاصه تسویه و سهم پزشکان ({PERIOD_LABELS[period]})
          </h3>
          <span className="text-[11px] text-slate-500">مستقل از بدهی بیماران</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-right">
            <thead className="bg-slate-50 dark:bg-slate-900/50 text-slate-600 dark:text-slate-300 font-bold">
              <tr>
                <th className="px-4 py-3">پزشک</th>
                <th className="px-4 py-3">تعداد درمان</th>
                <th className="px-4 py-3">کارکرد کل</th>
                <th className="px-4 py-3">لابراتوار</th>
                <th className="px-4 py-3">سهم قطعی</th>
                <th className="px-4 py-3">پرداخت‌شده</th>
                <th className="px-4 py-3">مانده قابل پرداخت</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
              {doctorRows.map((row) => (
                <tr key={row.doctor.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/30">
                  <td className="px-4 py-3 font-bold text-slate-900 dark:text-white">
                    {row.doctor.name}
                  </td>
                  <td className="px-4 py-3 tabular-nums">{toPersianDigits(row.count)}</td>
                  <td className="px-4 py-3 tabular-nums">{toPersianDigits(row.gross.toLocaleString())}</td>
                  <td className="px-4 py-3 tabular-nums text-amber-600">
                    {toPersianDigits(row.lab.toLocaleString())}
                  </td>
                  <td className="px-4 py-3 tabular-nums font-bold text-teal-700 dark:text-teal-300">
                    {toPersianDigits(row.earned.toLocaleString())}
                  </td>
                  <td className="px-4 py-3 tabular-nums text-emerald-600">
                    {toPersianDigits(row.paid.toLocaleString())}
                  </td>
                  <td className="px-4 py-3 tabular-nums font-black text-slate-900 dark:text-white">
                    {toPersianDigits(row.remaining.toLocaleString())}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

import React, { useState, useMemo, useRef } from 'react';
import { useAppStore } from '../store';
import {
  Wallet,
  Building2,
  Landmark,
  Plus,
  CheckCircle2,
  Trash2,
  Calendar,
  X,
  ArrowDownLeft,
  ArrowUpRight,
  ShieldAlert,
  Printer,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { formatJalaliShort, parseNumericInput } from '../utils/financeEngine';
import { printOfficialClinicReport } from '../utils/exportPrint';
import { PersonalFinanceItem } from '../types';

export default function PersonalFinance() {
  const {
    personalFinance,
    currentUser,
    canViewFinance,
    addPersonalFinanceItem,
    payPersonalFinanceInstallment,
    deletePersonalFinanceItem,
  } = useAppStore();

  const [tab, setTab] = useState<'ALL' | 'LOAN' | 'RENT' | 'DEBT' | 'RECEIVABLE'>('ALL');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [payingIds, setPayingIds] = useState<Record<string, boolean>>({});
  const payingIdsRef = useRef<Set<string>>(new Set());
  const submittingRef = useRef(false);

  const [form, setForm] = useState({
    kind: 'LOAN' as PersonalFinanceItem['kind'],
    title: '',
    counterparty: '',
    totalAmount: '50000000',
    remainingAmount: '50000000',
    monthlyInstallment: '5000000',
    dueDays: '15',
    notes: '',
  });

  const totals = useMemo(() => {
    const loans = personalFinance.filter((i) => i.kind === 'LOAN').reduce((s, i) => s + i.remainingAmount, 0);
    const rent = personalFinance.filter((i) => i.kind === 'RENT').reduce((s, i) => s + i.remainingAmount, 0);
    const debts = personalFinance.filter((i) => i.kind === 'DEBT').reduce((s, i) => s + i.remainingAmount, 0);
    const receivables = personalFinance.filter((i) => i.kind === 'RECEIVABLE').reduce((s, i) => s + i.remainingAmount, 0);
    return { loans, rent, debts, receivables };
  }, [personalFinance]);

  const filtered = useMemo(
    () => (tab === 'ALL' ? personalFinance : personalFinance.filter((i) => i.kind === tab)),
    [personalFinance, tab]
  );

  const kindLabel: Record<PersonalFinanceItem['kind'], string> = {
    LOAN: 'وام بانکی',
    RENT: 'اجاره و رهن',
    DEBT: 'بدهی شخصی/تأمین‌کننده',
    RECEIVABLE: 'طلب شخصی',
  };

  if (!canViewFinance) {
    return (
      <div className="max-w-xl mx-auto px-4 py-12" dir="rtl" data-testid="personal-finance-rbac-locked">
        <div className="bg-white dark:bg-slate-800 rounded-3xl border border-rose-200 dark:border-rose-900/50 p-6 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 dark:bg-rose-900/40 text-rose-600 dark:text-rose-300 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-base font-black text-slate-900 dark:text-white">
            دسترسی به مالی شخصی و تعهدات مطب محدود است
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            حساب کاربری فعلی ({currentUser?.name || 'کاربر'}) مجوز مشاهده یا تغییر اطلاعات مالی و وام‌های کلینیک را ندارد.
            برای دسترسی، از طریق مدیر کلینیک سطح دسترسی مالی را فعال کنید.
          </p>
        </div>
      </div>
    );
  }

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;
    if (!form.title.trim() || !form.counterparty.trim()) return;
    submittingRef.current = true;
    try {
      triggerHaptic('success');
      const dueDays =
        form.dueDays.trim() === '' ? 15 : Math.max(0, parseNumericInput(form.dueDays));
      const total = parseNumericInput(form.totalAmount);
      const remaining =
        form.remainingAmount.trim() !== '' ? parseNumericInput(form.remainingAmount) : total;
      await addPersonalFinanceItem({
        kind: form.kind,
        title: form.title.trim(),
        counterparty: form.counterparty.trim(),
        totalAmount: total,
        remainingAmount: remaining,
        monthlyInstallment: parseNumericInput(form.monthlyInstallment),
        dueDate: new Date(Date.now() + dueDays * 86400000).toISOString(),
        status: remaining === 0 ? 'PAID' : 'ACTIVE',
        notes: form.notes.trim() || undefined,
      });
      setIsAddOpen(false);
      setForm({
        kind: 'LOAN',
        title: '',
        counterparty: '',
        totalAmount: '50000000',
        remainingAmount: '50000000',
        monthlyInstallment: '5000000',
        dueDays: '15',
        notes: '',
      });
    } finally {
      submittingRef.current = false;
    }
  };

  const handlePayInstallment = (id: string) => {
    if (payingIdsRef.current.has(id)) return;
    payingIdsRef.current.add(id);
    setPayingIds((p) => ({ ...p, [id]: true }));
    try {
      triggerHaptic('success');
      payPersonalFinanceInstallment(id);
    } finally {
      setTimeout(() => {
        payingIdsRef.current.delete(id);
        setPayingIds((p) => {
          const next = { ...p };
          delete next[id];
          return next;
        });
      }, 600);
    }
  };

  const handlePrintSummary = () => {
    triggerHaptic('light');
    printOfficialClinicReport({
      title: 'گزارش رسمی تعهدات مالی، وام‌ها و اجاره مطب',
      subtitle: `تنظیم‌شده توسط ${currentUser?.name || 'مدیر کلینیک'}`,
      dateIso: new Date().toISOString(),
      summaryItems: [
        { label: 'مانده وام‌های بانکی', value: `${toPersianDigits(totals.loans.toLocaleString())} تومان` },
        { label: 'تعهد اجاره و رهن', value: `${toPersianDigits(totals.rent.toLocaleString())} تومان` },
        { label: 'بدهی به تأمین‌کنندگان', value: `${toPersianDigits(totals.debts.toLocaleString())} تومان` },
        { label: 'طلب‌های شخصی', value: `${toPersianDigits(totals.receivables.toLocaleString())} تومان` },
      ],
      sections: [
        {
          heading: 'فهرست کامل تعهدات و اقساط فعال',
          columns: ['عنوان', 'نوع', 'طرف حساب', 'مبلغ کل (تومان)', 'مانده (تومان)', 'موعد بعدی', 'وضعیت'],
          rows: personalFinance.map((item) => [
            item.title,
            kindLabel[item.kind],
            item.counterparty,
            toPersianDigits(item.totalAmount.toLocaleString()),
            toPersianDigits(item.remainingAmount.toLocaleString()),
            formatJalaliShort(item.dueDate),
            item.status === 'PAID' ? 'تسویه کامل' : 'فعال',
          ]),
          emptyText: 'تعهد مالی ثبت نشده است.',
        },
      ],
      footerNote: 'محرمانه — سامانه مدیریت کلینیک دندانپزشکی مینادنتال',
    });
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-300 flex items-center justify-center">
              <Wallet className="w-5 h-5" />
            </div>
            مالی شخصی، وام‌ها و اجاره مطب
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            مدیریت اقساط بانکی، اجاره مطب، بدهی به تأمین‌کنندگان و اتصال به یادآوری سررسید
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="personal-finance-print-btn"
            onClick={handlePrintSummary}
            className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-3.5 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Printer className="w-4 h-4" />
            چاپ گزارش رسمی
          </button>
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-emerald-600/20"
          >
            <Plus className="w-4 h-4" />
            ثبت تعهد / وام جدید
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Landmark className="w-3.5 h-3.5 text-indigo-500" /> مانده وام‌ها</span>
          <p className="text-base font-black text-slate-900 dark:text-white mt-1 tabular-nums">{toPersianDigits(totals.loans.toLocaleString())} <span className="text-[10px] font-normal">تومان</span></p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Building2 className="w-3.5 h-3.5 text-amber-500" /> تعهد اجاره</span>
          <p className="text-base font-black text-slate-900 dark:text-white mt-1 tabular-nums">{toPersianDigits(totals.rent.toLocaleString())} <span className="text-[10px] font-normal">تومان</span></p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-rose-500 flex items-center gap-1"><ArrowUpRight className="w-3.5 h-3.5" /> بدهی‌ها</span>
          <p className="text-base font-black text-rose-600 dark:text-rose-400 mt-1 tabular-nums">{toPersianDigits(totals.debts.toLocaleString())} <span className="text-[10px] font-normal">تومان</span></p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1"><ArrowDownLeft className="w-3.5 h-3.5" /> طلب‌ها</span>
          <p className="text-base font-black text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">{toPersianDigits(totals.receivables.toLocaleString())} <span className="text-[10px] font-normal">تومان</span></p>
        </div>
      </div>

      {/* Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'ALL', label: `همه (${toPersianDigits(personalFinance.length)})` },
          { id: 'LOAN', label: 'وام بانکی' },
          { id: 'RENT', label: 'اجاره مطب' },
          { id: 'DEBT', label: 'بدهی‌ها' },
          { id: 'RECEIVABLE', label: 'طلب‌ها' },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border',
              tab === t.id
                ? 'bg-emerald-600 text-white border-emerald-600'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Items */}
      <div className="space-y-3">
        {filtered.length === 0 ? (
          <div className="bg-white dark:bg-slate-800 rounded-2xl p-8 text-center border border-dashed border-slate-200 dark:border-slate-700">
            <p className="text-sm font-bold text-slate-600 dark:text-slate-300">موردی در این دسته‌بندی ثبت نشده است.</p>
          </div>
        ) : (
          filtered.map((item) => {
            const pct = item.totalAmount > 0 ? Math.round(((item.totalAmount - item.remainingAmount) / item.totalAmount) * 100) : 100;
            const isPaying = Boolean(payingIds[item.id]);
            const isConfirmingDelete = confirmDeleteId === item.id;
            return (
              <div key={item.id} className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-black text-sm text-slate-900 dark:text-white">{item.title}</h3>
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                        {kindLabel[item.kind]}
                      </span>
                      {item.status === 'PAID' && (
                        <span className="px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-700 text-[10px] font-bold">تسویه کامل</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      طرف حساب: {item.counterparty} • موعد بعدی: <strong className="text-slate-700 dark:text-slate-200">{formatJalaliShort(item.dueDate)}</strong>
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    {item.status !== 'PAID' && item.remainingAmount > 0 && (
                      <button
                        type="button"
                        disabled={isPaying}
                        onClick={() => handlePayInstallment(item.id)}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        {isPaying
                          ? 'در حال ثبت...'
                          : `پرداخت قسط (${toPersianDigits((item.monthlyInstallment || item.remainingAmount).toLocaleString())})`}
                      </button>
                    )}

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          data-testid="personal-finance-confirm-delete-btn"
                          onClick={() => {
                            triggerHaptic('warning');
                            deletePersonalFinanceItem(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold"
                        >
                          تأیید حذف
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold"
                        >
                          انصراف
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        data-testid="personal-finance-delete-btn"
                        aria-label="حذف تعهد مالی"
                        onClick={() => setConfirmDeleteId(item.id)}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-500">مانده: <strong className="text-slate-900 dark:text-white tabular-nums">{toPersianDigits(item.remainingAmount.toLocaleString())} تومان</strong></span>
                    <span className="text-slate-500 tabular-nums">کل: {toPersianDigits(item.totalAmount.toLocaleString())} ({toPersianDigits(pct)}٪ پرداخت‌شده)</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                    <div className="h-full bg-emerald-500 transition-all" style={{ width: `${Math.min(100, Math.max(0, pct))}%` }} />
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Modal */}
      {isAddOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsAddOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-base">ثبت وام / تعهد مالی شخصی</h3>
              <button type="button" onClick={() => setIsAddOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3">
              <select
                value={form.kind}
                onChange={(e) => setForm((p) => ({ ...p, kind: e.target.value as PersonalFinanceItem['kind'] }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              >
                <option value="LOAN">وام بانکی</option>
                <option value="RENT">اجاره مطب / ملک</option>
                <option value="DEBT">بدهی به شرکت یا فرد</option>
                <option value="RECEIVABLE">طلب شخصی</option>
              </select>
              <input
                required
                placeholder="عنوان (مثال: وام خرید یونیت)"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <input
                required
                placeholder="طرف حساب (مثال: بانک سامان / مالک)"
                value={form.counterparty}
                onChange={(e) => setForm((p) => ({ ...p, counterparty: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">مبلغ کل (تومان)</label>
                  <input
                    dir="ltr"
                    data-testid="pf-total-amount-input"
                    value={form.totalAmount}
                    onChange={(e) => setForm((p) => ({ ...p, totalAmount: e.target.value, remainingAmount: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">قسط ماهانه (تومان)</label>
                  <input
                    dir="ltr"
                    data-testid="pf-monthly-installment-input"
                    value={form.monthlyInstallment}
                    onChange={(e) => setForm((p) => ({ ...p, monthlyInstallment: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">مانده فعلی (تومان)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    data-testid="pf-remaining-amount-input"
                    value={form.remainingAmount}
                    onChange={(e) => setForm((p) => ({ ...p, remainingAmount: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> سررسید بعدی (روز)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    data-testid="pf-due-days-input"
                    value={form.dueDays}
                    onChange={(e) => setForm((p) => ({ ...p, dueDays: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-center"
                  />
                </div>
              </div>
              <button type="submit" className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm">
                ذخیره تعهد مالی
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

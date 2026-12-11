import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  Plus,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  Bell,
  X,
  CreditCard,
  Banknote,
  Wallet,
  FileCheck2,
  RotateCcw,
} from 'lucide-react';
import { useAppStore } from '../../store';
import { cn, toPersianDigits, triggerHaptic } from '../../utils';
import { formatJalaliShort, parseNumericInput } from '../../utils/financeEngine';
import { addDays, differenceInCalendarDays, startOfDay } from 'date-fns-jalali';
import { PatientSelectorField } from '../PatientSelectorField';

interface InstallmentsManagerProps {
  searchQuery?: string;
}

export function InstallmentsManager({ searchQuery = '' }: InstallmentsManagerProps) {
  const {
    installmentPlans,
    patients,
    cheques,
    reminderSettings,
    addInstallmentPlan,
    payInstallmentItem,
    updateInstallmentReminder,
    updateChequeStatus,
  } = useAppStore();

  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(installmentPlans[0]?.id || null);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'OVERDUE' | 'COMPLETED'>('ALL');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [payingTarget, setPayingTarget] = useState<{
    planId: string;
    itemId: string;
    index: number;
    amount: number;
    patientName: string;
  } | null>(null);
  const [payMethod, setPayMethod] = useState<'CARD' | 'CASH' | 'TRANSFER' | 'CHEQUE'>('CARD');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isPaying, setIsPaying] = useState(false);
  const submitLockRef = useRef(false);
  const payLockRef = useRef(false);
  const idempotencyKeyRef = useRef(`ins-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  // Create Installment Plan Form
  const [form, setForm] = useState({
    patientId: patients[0]?.id || '',
    title: '',
    totalAmount: '',
    downPayment: '',
    downPaymentMethod: 'CARD' as 'CARD' | 'CASH' | 'TRANSFER',
    installmentCount: 3,
    intervalDays: 30,
    startDate: addDays(new Date(), 30).toISOString().split('T')[0],
    reminderDaysBefore: reminderSettings.installmentDaysBefore,
    notes: '',
    attachGuaranteeCheque: true,
    guaranteeSayadi: '',
    guaranteeBank: 'بانک ملت',
    guaranteeIssuer: patients[0] ? `${patients[0].firstName} ${patients[0].lastName}` : '',
    guaranteeAmount: '',
  });

  const today = startOfDay(new Date());

  const stats = useMemo(() => {
    let totalRemaining = 0;
    let overdueCount = 0;
    let overdueAmount = 0;
    let upcomingSoonCount = 0;

    installmentPlans.forEach((plan) => {
      if (plan.status === 'COMPLETED') return;
      plan.items.forEach((item) => {
        if (item.status === 'PAID') return;
        totalRemaining += item.amount;
        const diff = differenceInCalendarDays(startOfDay(new Date(item.dueDate)), today);
        if (diff < 0) {
          overdueCount++;
          overdueAmount += item.amount;
        } else if (diff <= (item.reminderDaysBefore ?? plan.reminderDaysBefore)) {
          upcomingSoonCount++;
        }
      });
    });

    return {
      totalRemaining,
      overdueCount,
      overdueAmount,
      upcomingSoonCount,
      activePlansCount: installmentPlans.filter((p) => p.status === 'ACTIVE').length,
      completedPlansCount: installmentPlans.filter((p) => p.status === 'COMPLETED').length,
    };
  }, [installmentPlans, today]);

  const filteredPlans = useMemo(() => {
    return installmentPlans
      .filter((plan) => {
        if (statusFilter === 'ACTIVE') return plan.status === 'ACTIVE';
        if (statusFilter === 'COMPLETED') return plan.status === 'COMPLETED';
        if (statusFilter === 'OVERDUE') {
          return (
            plan.status !== 'COMPLETED' &&
            plan.items.some(
              (i) => i.status !== 'PAID' && differenceInCalendarDays(startOfDay(new Date(i.dueDate)), today) < 0
            )
          );
        }
        return true;
      })
      .filter((plan) => {
        if (!searchQuery.trim()) return true;
        const p = patients.find((x) => x.id === plan.patientId);
        const q = searchQuery.trim().toLowerCase();
        return (
          plan.title.toLowerCase().includes(q) ||
          (plan.trackingCode || '').toLowerCase().includes(q) ||
          (p && `${p.firstName} ${p.lastName}`.toLowerCase().includes(q))
        );
      });
  }, [installmentPlans, statusFilter, searchQuery, patients, today]);

  const previewSchedule = useMemo(() => {
    const total = parseNumericInput(form.totalAmount);
    const down = parseNumericInput(form.downPayment);
    const remaining = Math.max(0, total - down);
    const count = Math.max(1, form.installmentCount);
    if (remaining <= 0) return [];
    const base = Math.floor(remaining / count);
    const rem = remaining - base * count;
    const start = new Date(form.startDate);
    return Array.from({ length: count }).map((_, idx) => ({
      index: idx + 1,
      amount: idx === count - 1 ? base + rem : base,
      dueDate: addDays(start, idx * form.intervalDays).toISOString(),
    }));
  }, [form.totalAmount, form.downPayment, form.installmentCount, form.intervalDays, form.startDate]);

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const total = parseNumericInput(form.totalAmount);
    const down = parseNumericInput(form.downPayment);
    if (!form.patientId || !form.title.trim() || total <= 0) return;
    if (submitLockRef.current || isSubmitting) return;

    submitLockRef.current = true;
    setIsSubmitting(true);
    triggerHaptic('success');
    try {
      const created = await addInstallmentPlan({
        patientId: form.patientId,
        title: form.title.trim(),
        totalAmount: total,
        downPayment: Math.min(total, down),
        downPaymentMethod: form.downPaymentMethod,
        installmentCount: form.installmentCount,
        intervalDays: form.intervalDays,
        startDate: new Date(form.startDate).toISOString(),
        reminderDaysBefore: form.reminderDaysBefore,
        notes: form.notes.trim() || undefined,
        idempotencyKey: idempotencyKeyRef.current,
        guaranteeCheque:
          form.attachGuaranteeCheque && form.guaranteeSayadi.trim()
            ? {
                sayadiNumber: form.guaranteeSayadi.trim(),
                bankName: form.guaranteeBank,
                issuerName: form.guaranteeIssuer.trim() || 'صادرکننده',
                amount: parseNumericInput(form.guaranteeAmount) || Math.max(0, total - down),
                dueDate:
                  previewSchedule[previewSchedule.length - 1]?.dueDate ||
                  addDays(new Date(form.startDate), form.installmentCount * form.intervalDays).toISOString(),
              }
            : undefined,
      });

      setExpandedPlanId(created.id);
      setIsCreateOpen(false);
      setForm((prev) => ({
        ...prev,
        title: '',
        totalAmount: '',
        downPayment: '',
        notes: '',
        guaranteeSayadi: '',
        guaranteeAmount: '',
      }));
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleConfirmPayItem = async () => {
    if (!payingTarget || payLockRef.current || isPaying) return;
    payLockRef.current = true;
    setIsPaying(true);
    triggerHaptic('success');
    try {
      await payInstallmentItem(payingTarget.planId, payingTarget.itemId, payMethod);
      setPayingTarget(null);
    } finally {
      payLockRef.current = false;
      setIsPaying(false);
    }
  };

  return (
    <div className="space-y-4 pb-20">
      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">مانده اقساط فعال</p>
          <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(stats.totalRemaining.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-teal-600 dark:text-teal-400 mt-1">
            {toPersianDigits(stats.activePlansCount)} پرونده فعال
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">اقساط معوقه</p>
          <p className="text-base sm:text-lg font-bold text-red-600 dark:text-red-400 mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(stats.overdueAmount.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-red-600 dark:text-red-400 mt-1">
            {toPersianDigits(stats.overdueCount)} قسط سررسید گذشته
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">نزدیک سررسید (یادآور)</p>
          <p className="text-base sm:text-lg font-bold text-amber-600 dark:text-amber-400 mt-1 tabular-nums">
            {toPersianDigits(stats.upcomingSoonCount)} قسط
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            ارسال هشدار در نوتیفیکیشن
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">طرح‌های تسویه‌شده</p>
          <p className="text-base sm:text-lg font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            {toPersianDigits(stats.completedPlansCount)} پرونده
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            تکمیل و آماده استرداد ضمانت
          </p>
        </div>
      </div>

      {/* Filter + Add CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl overflow-x-auto no-scrollbar">
          {[
            { id: 'ALL', label: 'همه طرح‌ها' },
            { id: 'ACTIVE', label: 'جاری' },
            { id: 'OVERDUE', label: `معوقه (${toPersianDigits(stats.overdueCount)})` },
            { id: 'COMPLETED', label: 'تسویه‌شده' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                triggerHaptic('light');
                setStatusFilter(tab.id as any);
              }}
              className={cn(
                'px-3 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0',
                statusFilter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => {
            triggerHaptic('light');
            idempotencyKeyRef.current = `ins-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
            setIsCreateOpen(true);
          }}
          className="flex items-center justify-center gap-1.5 px-4 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          تعریف طرح اقساط جدید
        </button>
      </div>

      {/* Plans List */}
      {filteredPlans.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <CalendarClock className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">طرح اقساطی یافت نشد</p>
          <p className="text-xs text-slate-500 mt-1">برای تقسیط درمان بیماران همراه با چک ضمانت و یادآور، طرح جدید ثبت کنید.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredPlans.map((plan) => {
            const patient = patients.find((p) => p.id === plan.patientId);
            const patientName = patient ? `${patient.firstName} ${patient.lastName}` : 'بیمار';
            const guaranteeCheque = plan.guaranteeChequeId
              ? cheques.find((c) => c.id === plan.guaranteeChequeId)
              : undefined;
            const paidItemsCount = plan.items.filter((i) => i.status === 'PAID').length;
            const paidInstallmentsSum = plan.items
              .filter((i) => i.status === 'PAID')
              .reduce((s, i) => s + i.amount, 0);
            const remainingSum = Math.max(0, plan.remainingPrincipal - paidInstallmentsSum);
            const progressPct = Math.round((paidItemsCount / Math.max(1, plan.items.length)) * 100);
            const isExpanded = expandedPlanId === plan.id;

            return (
              <div
                key={plan.id}
                className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 overflow-hidden"
              >
                {/* Plan Header (Clickable to expand/collapse) */}
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setExpandedPlanId(isExpanded ? null : plan.id);
                  }}
                  className="w-full p-4 text-right flex flex-col gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-700/20 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">{patientName}</h4>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-medium text-slate-600 dark:text-slate-300">{plan.title}</span>
                        {plan.trackingCode && (
                          <span
                            dir="ltr"
                            className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 select-all"
                          >
                            {plan.trackingCode}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center flex-wrap gap-2 text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                        <span>
                          مبلغ کل: <strong className="tabular-nums">{toPersianDigits(plan.totalAmount.toLocaleString())}</strong> تومان
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          پیش‌پرداخت: <strong className="tabular-nums">{toPersianDigits(plan.downPayment.toLocaleString())}</strong>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {toPersianDigits(paidItemsCount)} از {toPersianDigits(plan.items.length)} قسط پرداخت شده
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-left">
                        <p className="text-[10px] text-slate-400">مانده اقساط</p>
                        <p
                          className={cn(
                            'text-sm font-black tabular-nums',
                            remainingSum === 0
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-slate-900 dark:text-white'
                          )}
                          dir="ltr"
                        >
                          {toPersianDigits(remainingSum.toLocaleString())}
                          <span className="text-[9px] font-normal text-slate-400 mr-1">تومان</span>
                        </p>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="w-4 h-4 text-slate-400" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-400" />
                      )}
                    </div>
                  </div>

                  {/* Progress bar */}
                  <div className="w-full h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-300',
                        plan.status === 'COMPLETED' ? 'bg-emerald-500' : 'bg-teal-600'
                      )}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </button>

                {/* Expanded Details */}
                {isExpanded && (
                  <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-slate-700/60 space-y-3">
                    {/* Linked Guarantee Cheque & Reminder Control */}
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 text-xs">
                      <div className="flex items-center gap-2">
                        <Bell className="w-4 h-4 text-teal-600 shrink-0" />
                        <span className="text-slate-600 dark:text-slate-300">یادآوری پیش از سررسید هر قسط:</span>
                        <select
                          value={plan.reminderDaysBefore}
                          onChange={(e) => {
                            updateInstallmentReminder(plan.id, Number(e.target.value));
                            triggerHaptic('light');
                          }}
                          className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold"
                        >
                          {[1, 2, 3, 5, 7].map((d) => (
                            <option key={d} value={d}>
                              {toPersianDigits(d)} روز قبل
                            </option>
                          ))}
                        </select>
                      </div>

                      {guaranteeCheque ? (
                        <div className="flex items-center flex-wrap gap-2">
                          <span className="flex items-center gap-1 text-indigo-700 dark:text-indigo-300 font-bold">
                            <ShieldCheck className="w-4 h-4" />
                            چک ضمانت {guaranteeCheque.bankName} ({toPersianDigits(guaranteeCheque.amount.toLocaleString())} تومان)
                          </span>
                          {plan.status === 'COMPLETED' && guaranteeCheque.status === 'HELD' && (
                            <button
                              onClick={() => {
                                triggerHaptic('success');
                                updateChequeStatus(guaranteeCheque.id, 'RETURNED');
                              }}
                              className="flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-[11px] font-bold"
                            >
                              <RotateCcw className="w-3 h-3" />
                              استرداد چک ضمانت
                            </button>
                          )}
                          {guaranteeCheque.status === 'RETURNED' && (
                            <span className="text-emerald-600 dark:text-emerald-400 font-bold">· مسترد شد</span>
                          )}
                        </div>
                      ) : (
                        <span className="text-slate-400">بدون چک ضمانت متصل</span>
                      )}
                    </div>

                    {/* Installment Items List */}
                    <div className="divide-y divide-slate-100 dark:divide-slate-700/60 border border-slate-100 dark:border-slate-700/60 rounded-xl overflow-hidden">
                      {plan.items.map((item) => {
                        const diff = differenceInCalendarDays(startOfDay(new Date(item.dueDate)), today);
                        const isPaid = item.status === 'PAID';
                        const isOverdue = !isPaid && diff < 0;
                        const isDueSoon = !isPaid && diff >= 0 && diff <= plan.reminderDaysBefore;

                        return (
                          <div
                            key={item.id}
                            className="p-3 bg-white dark:bg-slate-800/80 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={cn(
                                  'w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold shrink-0 tabular-nums',
                                  isPaid
                                    ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                                    : isOverdue
                                      ? 'bg-red-50 dark:bg-red-900/30 text-red-700 dark:text-red-300'
                                      : isDueSoon
                                        ? 'bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300'
                                        : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                                )}
                              >
                                {isPaid ? <CheckCircle2 className="w-4 h-4" /> : toPersianDigits(item.index)}
                              </div>

                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 dark:text-white">
                                  قسط شماره {toPersianDigits(item.index)} · سررسید {formatJalaliShort(item.dueDate)}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                                  {isPaid ? (
                                    <span className="text-emerald-600 dark:text-emerald-400 font-medium">
                                      پرداخت شده در {item.paidDate ? formatJalaliShort(item.paidDate) : '—'}
                                    </span>
                                  ) : isOverdue ? (
                                    <span className="text-red-600 dark:text-red-400 font-bold">
                                      {toPersianDigits(Math.abs(diff))} روز تأخیر (معوقه)
                                    </span>
                                  ) : diff === 0 ? (
                                    <span className="text-red-600 dark:text-red-400 font-bold">سررسید امروز</span>
                                  ) : (
                                    <span>{toPersianDigits(diff)} روز تا سررسید</span>
                                  )}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-3 shrink-0">
                              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums" dir="ltr">
                                {toPersianDigits(item.amount.toLocaleString())}
                                <span className="text-[9px] font-normal text-slate-400 mr-1">تومان</span>
                              </span>
                              {!isPaid && (
                                <button
                                  onClick={() => {
                                    triggerHaptic('light');
                                    setPayMethod('CARD');
                                    setPayingTarget({
                                      planId: plan.id,
                                      itemId: item.id,
                                      index: item.index,
                                      amount: item.amount,
                                      patientName,
                                    });
                                  }}
                                  className="px-3 py-1.5 bg-teal-600 hover:bg-teal-700 text-white rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap"
                                >
                                  ثبت پرداخت
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Pay Installment Modal */}
      {payingTarget && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setPayingTarget(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-sm rounded-none sm:rounded-3xl shadow-2xl h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                ثبت پرداخت قسط شماره {toPersianDigits(payingTarget.index)}
              </h3>
              <button onClick={() => setPayingTarget(null)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-4">
              <div className="bg-slate-50 dark:bg-slate-800 rounded-xl p-3 flex items-center justify-between">
                <span className="text-xs text-slate-500">{payingTarget.patientName}</span>
                <span className="text-sm font-black text-teal-700 dark:text-teal-400 tabular-nums" dir="ltr">
                  {toPersianDigits(payingTarget.amount.toLocaleString())} تومان
                </span>
              </div>

              <div>
                <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">روش پرداخت</p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'CARD', label: 'کارت‌خوان', icon: CreditCard },
                    { id: 'TRANSFER', label: 'کارت‌به‌کارت', icon: Wallet },
                    { id: 'CASH', label: 'نقدی', icon: Banknote },
                    { id: 'CHEQUE', label: 'چک', icon: FileCheck2 },
                  ].map((m) => {
                    const Icon = m.icon;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setPayMethod(m.id as any)}
                        className={cn(
                          'flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-bold border transition-colors',
                          payMethod === m.id
                            ? 'bg-teal-50 dark:bg-teal-900/30 border-teal-500 text-teal-700 dark:text-teal-300'
                            : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        <Icon className="w-4 h-4" />
                        {m.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <button
                disabled={isPaying}
                onClick={handleConfirmPayItem}
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs transition-colors"
              >
                {isPaying ? 'در حال ثبت...' : 'تأیید و ثبت در صندوق مطب'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Installment Plan Modal */}
      {isCreateOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setIsCreateOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-none sm:rounded-3xl shadow-2xl h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div>
                <h3 className="font-bold text-slate-900 dark:text-white text-sm">تعریف طرح اقساط جدید</h3>
                <p className="text-[11px] text-slate-500">محاسبه خودکار اقساط + اتصال چک ضمانت و یادآور</p>
              </div>
              <button onClick={() => setIsCreateOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex-1 min-h-0 p-5 pb-safe overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <PatientSelectorField
                    label="بیمار"
                    accent="amber"
                    testId="installment-patient-selector"
                    value={form.patientId}
                    onChange={(id, p) => {
                      setForm((f) => ({
                        ...f,
                        patientId: id,
                        guaranteeIssuer: p ? `${p.firstName} ${p.lastName}` : f.guaranteeIssuer,
                      }));
                    }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">عنوان طرح / درمان</label>
                  <input
                    required
                    type="text"
                    placeholder="مثلاً اقساط ایمپلنت فک بالا"
                    value={form.title}
                    onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">مبلغ کل (تومان)</label>
                  <input
                    required
                    type="text"
                    dir="ltr"
                    placeholder="20,000,000"
                    value={form.totalAmount ? parseNumericInput(form.totalAmount).toLocaleString() : ''}
                    onChange={(e) => setForm((f) => ({ ...f, totalAmount: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-left text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">پیش‌پرداخت (تومان)</label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="5,000,000"
                    value={form.downPayment ? parseNumericInput(form.downPayment).toLocaleString() : ''}
                    onChange={(e) => setForm((f) => ({ ...f, downPayment: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-left text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">تعداد اقساط</label>
                  <select
                    value={form.installmentCount}
                    onChange={(e) => setForm((f) => ({ ...f, installmentCount: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    {[2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => (
                      <option key={n} value={n}>
                        {toPersianDigits(n)} قسط
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">فاصله اقساط</label>
                  <select
                    value={form.intervalDays}
                    onChange={(e) => setForm((f) => ({ ...f, intervalDays: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    <option value={14}>دوهفته‌ای</option>
                    <option value={30}>ماهانه (۳۰ روز)</option>
                    <option value={45}>۴۵ روزه</option>
                    <option value={60}>دوماهه</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">یادآوری</label>
                  <select
                    value={form.reminderDaysBefore}
                    onChange={(e) => setForm((f) => ({ ...f, reminderDaysBefore: Number(e.target.value) }))}
                    className="w-full px-2.5 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    {[1, 2, 3, 5, 7].map((d) => (
                      <option key={d} value={d}>
                        {toPersianDigits(d)} روز قبل
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                  تاریخ سررسید اولین قسط <span className="text-teal-600 font-normal">({formatJalaliShort(form.startDate)})</span>
                </label>
                <input
                  required
                  type="date"
                  value={form.startDate}
                  onChange={(e) => setForm((f) => ({ ...f, startDate: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              {/* Live Schedule Preview */}
              {previewSchedule.length > 0 && (
                <div className="bg-teal-50/60 dark:bg-teal-900/20 border border-teal-200/60 dark:border-teal-800/50 rounded-2xl p-3 space-y-1.5">
                  <p className="text-xs font-bold text-teal-800 dark:text-teal-300">
                    پیش‌نمایش جدول اقساط ({toPersianDigits(previewSchedule.length)} قسط):
                  </p>
                  <div className="max-h-28 overflow-y-auto space-y-1 text-[11px]">
                    {previewSchedule.map((row) => (
                      <div key={row.index} className="flex justify-between text-slate-700 dark:text-slate-300">
                        <span>
                          قسط {toPersianDigits(row.index)} · {formatJalaliShort(row.dueDate)}
                        </span>
                        <span className="font-bold tabular-nums" dir="ltr">
                          {toPersianDigits(row.amount.toLocaleString())} تومان
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional Attached Guarantee Cheque */}
              <div className="p-3.5 rounded-2xl bg-indigo-50/50 dark:bg-indigo-900/20 border border-indigo-200/70 dark:border-indigo-800/50 space-y-3">
                <label className="flex items-center justify-between cursor-pointer">
                  <span className="flex items-center gap-2 text-xs font-bold text-indigo-800 dark:text-indigo-300">
                    <ShieldCheck className="w-4 h-4" />
                    ثبت چک ضمانت متصل به این طرح اقساط
                  </span>
                  <input
                    type="checkbox"
                    checked={form.attachGuaranteeCheque}
                    onChange={(e) => setForm((f) => ({ ...f, attachGuaranteeCheque: e.target.checked }))}
                    className="w-4 h-4 text-indigo-600 rounded"
                  />
                </label>

                {form.attachGuaranteeCheque && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="شماره صیادی چک ضمانت"
                      value={form.guaranteeSayadi}
                      onChange={(e) => setForm((f) => ({ ...f, guaranteeSayadi: e.target.value }))}
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl font-mono text-left text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="نام بانک (مثلاً بانک ملت)"
                      value={form.guaranteeBank}
                      onChange={(e) => setForm((f) => ({ ...f, guaranteeBank: e.target.value }))}
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      placeholder="نام صادرکننده"
                      value={form.guaranteeIssuer}
                      onChange={(e) => setForm((f) => ({ ...f, guaranteeIssuer: e.target.value }))}
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl text-slate-900 dark:text-white"
                    />
                    <input
                      type="text"
                      dir="ltr"
                      placeholder="مبلغ ضمانت (اختیاری)"
                      value={form.guaranteeAmount ? parseNumericInput(form.guaranteeAmount).toLocaleString() : ''}
                      onChange={(e) => setForm((f) => ({ ...f, guaranteeAmount: e.target.value }))}
                      className="px-3 py-2 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 rounded-xl font-mono text-left text-slate-900 dark:text-white"
                    />
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className="w-full py-3.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-sm rounded-xl transition-colors"
              >
                {isSubmitting ? 'در حال ثبت...' : 'ثبت نهایی طرح اقساط و فعال‌سازی یادآورها'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

import React, { useMemo, useRef, useState } from 'react';
import {
  FileCheck2,
  ShieldCheck,
  AlertTriangle,
  Plus,
  Bell,
  BellOff,
  CheckCircle2,
  XCircle,
  RotateCcw,
  X,
  Calendar,
  Building2,
  Phone,
  Search,
} from 'lucide-react';
import { useAppStore } from '../../store';
import { ChequeKind, ChequeStatus } from '../../types';
import { cn, toPersianDigits, triggerHaptic } from '../../utils';
import { formatJalaliShort, parseNumericInput, validateSayadiNumber } from '../../utils/financeEngine';
import { differenceInCalendarDays, startOfDay } from 'date-fns-jalali';

const IRANIAN_BANKS = [
  'بانک ملت',
  'بانک ملی',
  'بانک سامان',
  'بانک پاسارگاد',
  'بانک صادرات',
  'بانک تجارت',
  'بانک سپه',
  'بانک پارسیان',
  'بانک شهر',
  'بانک آینده',
  'بانک کشاورزی',
  'بانک رفاه',
];

interface ChequesManagerProps {
  searchQuery?: string;
}

export function ChequesManager({ searchQuery = '' }: ChequesManagerProps) {
  const {
    cheques,
    patients,
    installmentPlans,
    reminderSettings,
    addCheque,
    updateChequeStatus,
    updateChequeReminder,
  } = useAppStore();

  const [kindFilter, setKindFilter] = useState<'ALL' | 'CLEARING' | 'GUARANTEE' | 'URGENT'>('ALL');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [newChequeKind, setNewChequeKind] = useState<ChequeKind>('CLEARING');
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sayadiError, setSayadiError] = useState<string | null>(null);
  const [busyChequeId, setBusyChequeId] = useState<string | null>(null);
  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef(`chq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  // Add Cheque Form State
  const [form, setForm] = useState({
    patientId: patients[0]?.id || '',
    sayadiNumber: '',
    bankName: 'بانک ملت',
    issuerName: patients[0] ? `${patients[0].firstName} ${patients[0].lastName}` : '',
    issuerMobile: patients[0]?.mobile || '',
    amount: '',
    dueDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    linkedInstallmentPlanId: '',
    reminderDaysBefore: reminderSettings.chequeDaysBefore,
    reminderEnabled: true,
    notes: '',
  });

  const today = startOfDay(new Date());

  const stats = useMemo(() => {
    const pendingClearing = cheques.filter((c) => c.chequeKind === 'CLEARING' && c.status === 'PENDING');
    const cleared = cheques.filter((c) => c.chequeKind === 'CLEARING' && c.status === 'CLEARED');
    const bounced = cheques.filter((c) => c.chequeKind === 'CLEARING' && c.status === 'BOUNCED');
    const heldGuarantee = cheques.filter((c) => c.chequeKind === 'GUARANTEE' && c.status === 'HELD');
    const dueSoonOrOverdue = cheques.filter((c) => {
      if (c.chequeKind === 'CLEARING' && c.status === 'BOUNCED') return true;
      if (c.chequeKind === 'CLEARING' && c.status === 'PENDING') {
        const diff = differenceInCalendarDays(startOfDay(new Date(c.dueDate)), today);
        return diff <= (c.reminderDaysBefore ?? reminderSettings.chequeDaysBefore);
      }
      return false;
    });

    return {
      pendingClearingAmount: pendingClearing.reduce((s, c) => s + c.amount, 0),
      pendingClearingCount: pendingClearing.length,
      clearedAmount: cleared.reduce((s, c) => s + c.amount, 0),
      bouncedCount: bounced.length,
      heldGuaranteeAmount: heldGuarantee.reduce((s, c) => s + c.amount, 0),
      heldGuaranteeCount: heldGuarantee.length,
      urgentCount: dueSoonOrOverdue.length,
    };
  }, [cheques, reminderSettings.chequeDaysBefore, today]);

  const filteredCheques = useMemo(() => {
    return cheques
      .filter((c) => {
        if (kindFilter === 'CLEARING') return c.chequeKind === 'CLEARING';
        if (kindFilter === 'GUARANTEE') return c.chequeKind === 'GUARANTEE';
        if (kindFilter === 'URGENT') {
          if (c.status === 'BOUNCED') return true;
          if (c.chequeKind === 'CLEARING' && c.status === 'PENDING') {
            const diff = differenceInCalendarDays(startOfDay(new Date(c.dueDate)), today);
            return diff <= (c.reminderDaysBefore ?? reminderSettings.chequeDaysBefore);
          }
          return false;
        }
        return true;
      })
      .filter((c) => {
        if (!searchQuery.trim()) return true;
        const p = patients.find((x) => x.id === c.patientId);
        const q = searchQuery.trim().toLowerCase();
        return (
          c.sayadiNumber.toLowerCase().includes(q) ||
          (c.trackingCode || '').toLowerCase().includes(q) ||
          c.issuerName.toLowerCase().includes(q) ||
          c.bankName.toLowerCase().includes(q) ||
          (p && `${p.firstName} ${p.lastName}`.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime());
  }, [cheques, kindFilter, searchQuery, patients, reminderSettings.chequeDaysBefore, today]);

  const handleOpenAdd = (kind: ChequeKind) => {
    triggerHaptic('light');
    idempotencyKeyRef.current = `chq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    setNewChequeKind(kind);
    const defaultP = patients[0];
    setForm({
      patientId: defaultP?.id || '',
      sayadiNumber: '',
      bankName: 'بانک ملت',
      issuerName: defaultP ? `${defaultP.firstName} ${defaultP.lastName}` : '',
      issuerMobile: defaultP?.mobile || '',
      amount: '',
      dueDate: new Date(Date.now() + (kind === 'CLEARING' ? 14 : 90) * 24 * 60 * 60 * 1000)
        .toISOString()
        .split('T')[0],
      linkedInstallmentPlanId: '',
      reminderDaysBefore:
        kind === 'CLEARING'
          ? reminderSettings.chequeDaysBefore
          : reminderSettings.guaranteeReviewDaysBefore,
      reminderEnabled: true,
      notes: '',
    });
    setIsAddModalOpen(true);
  };

  const handlePatientSelect = (patientId: string) => {
    const p = patients.find((x) => x.id === patientId);
    setForm((prev) => ({
      ...prev,
      patientId,
      issuerName: p ? `${p.firstName} ${p.lastName}` : prev.issuerName,
      issuerMobile: p?.mobile || prev.issuerMobile,
      linkedInstallmentPlanId: '',
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = parseNumericInput(form.amount);
    if (!form.patientId || !form.sayadiNumber.trim() || numericAmount <= 0) return;
    const sayadiCheck = validateSayadiNumber(form.sayadiNumber);
    if (!sayadiCheck.valid) {
      setSayadiError(sayadiCheck.error);
      triggerHaptic('error');
      return;
    }
    setSayadiError(null);
    if (submitLockRef.current || isSubmitting) return;

    submitLockRef.current = true;
    setIsSubmitting(true);
    triggerHaptic('success');
    try {
      await addCheque({
        patientId: form.patientId,
        chequeKind: newChequeKind,
        sayadiNumber: sayadiCheck.normalized,
        bankName: form.bankName,
        issuerName: form.issuerName.trim() || 'صادرکننده',
        issuerMobile: form.issuerMobile.trim() || undefined,
        amount: numericAmount,
        issueDate: new Date().toISOString(),
        dueDate: new Date(form.dueDate).toISOString(),
        status: newChequeKind === 'CLEARING' ? 'PENDING' : 'HELD',
        linkedInstallmentPlanId:
          newChequeKind === 'GUARANTEE' && form.linkedInstallmentPlanId
            ? form.linkedInstallmentPlanId
            : undefined,
        reminderDaysBefore: form.reminderDaysBefore,
        reminderEnabled: form.reminderEnabled,
        notes: form.notes.trim() || undefined,
        idempotencyKey: idempotencyKeyRef.current,
      });

      setIsAddModalOpen(false);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleStatusChange = async (chequeId: string, nextStatus: ChequeStatus) => {
    if (busyChequeId === chequeId) return;
    setBusyChequeId(chequeId);
    try {
      await updateChequeStatus(chequeId, nextStatus);
    } finally {
      setBusyChequeId(null);
    }
  };

  const getStatusMeta = (kind: ChequeKind, status: ChequeStatus) => {
    if (kind === 'GUARANTEE') {
      switch (status) {
        case 'HELD':
          return { label: 'در امانت مطب', cls: 'text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30' };
        case 'RETURNED':
          return { label: 'مسترد شده به بیمار', cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30' };
        case 'EXECUTED':
          return { label: 'به اجرا گذاشته شده', cls: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/30' };
        default:
          return { label: 'در امانت', cls: 'text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800' };
      }
    }
    switch (status) {
      case 'PENDING':
        return { label: 'در جریان (سررسید نشده)', cls: 'text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30' };
      case 'CLEARED':
        return { label: 'پاس شده (وصول شد)', cls: 'text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30' };
      case 'BOUNCED':
        return { label: 'برگشتی (اقدام فوری)', cls: 'text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-900/30' };
      case 'RETURNED':
        return { label: 'عودت داده شده', cls: 'text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800' };
      default:
        return { label: status, cls: 'text-slate-600 bg-slate-100' };
    }
  };

  const patientPlansForModal = installmentPlans.filter(
    (p) => p.patientId === form.patientId && p.status === 'ACTIVE'
  );

  return (
    <div className="space-y-4 pb-20">
      {/* KPI Summary Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">چک پاس‌شونده در جریان</p>
          <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(stats.pendingClearingAmount.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
            {toPersianDigits(stats.pendingClearingCount)} فقره در انتظار وصول
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">چک‌های پاس‌شده</p>
          <p className="text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(stats.clearedAmount.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            واریز قطعی به صندوق مطب
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">چک ضمانت (امانت مطب)</p>
          <p className="text-base sm:text-lg font-bold text-indigo-700 dark:text-indigo-400 mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(stats.heldGuaranteeAmount.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {toPersianDigits(stats.heldGuaranteeCount)} فقره · خارج از درآمد نقدی
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">هشدار سررسید / برگشتی</p>
          <p className="text-base sm:text-lg font-bold text-red-600 dark:text-red-400 mt-1 tabular-nums">
            {toPersianDigits(stats.urgentCount)} فقره
          </p>
          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
            {toPersianDigits(stats.bouncedCount)} برگشتی · متصل به یادآور
          </p>
        </div>
      </div>

      {/* Filter & Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-xl overflow-x-auto no-scrollbar">
          {[
            { id: 'ALL', label: `همه (${toPersianDigits(cheques.length)})` },
            { id: 'CLEARING', label: 'چک پاس‌شونده' },
            { id: 'GUARANTEE', label: 'چک ضمانت' },
            { id: 'URGENT', label: `یادآوری و فوری (${toPersianDigits(stats.urgentCount)})` },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => {
                triggerHaptic('light');
                setKindFilter(tab.id as any);
              }}
              className={cn(
                'px-3 py-2 text-xs font-bold rounded-lg transition-colors whitespace-nowrap shrink-0',
                kindFilter === tab.id
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => handleOpenAdd('CLEARING')}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            ثبت چک پاس‌شونده
          </button>
          <button
            onClick={() => handleOpenAdd('GUARANTEE')}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-bold transition-colors whitespace-nowrap"
          >
            <ShieldCheck className="w-4 h-4" />
            ثبت چک ضمانت
          </button>
        </div>
      </div>

      {/* Cheques List */}
      {filteredCheques.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center">
          <FileCheck2 className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-300">چکی در این دسته‌بندی ثبت نشده است</p>
          <p className="text-xs text-slate-500 mt-1">می‌توانید چک پاس‌شونده یا چک ضمانت جدید با یادآور خودکار ثبت کنید.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredCheques.map((cheque) => {
            const patient = patients.find((p) => p.id === cheque.patientId);
            const linkedPlan = cheque.linkedInstallmentPlanId
              ? installmentPlans.find((pl) => pl.id === cheque.linkedInstallmentPlanId)
              : undefined;
            const daysDiff = differenceInCalendarDays(startOfDay(new Date(cheque.dueDate)), today);
            const statusMeta = getStatusMeta(cheque.chequeKind, cheque.status);
            const isClearing = cheque.chequeKind === 'CLEARING';
            const isDueUrgent =
              isClearing && cheque.status === 'PENDING' && daysDiff <= cheque.reminderDaysBefore;
            const isGuaranteeReadyToReturn =
              !isClearing && cheque.status === 'HELD' && linkedPlan?.status === 'COMPLETED';

            return (
              <div
                key={cheque.id}
                className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <div
                      className={cn(
                        'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                        isClearing
                          ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300'
                          : 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300'
                      )}
                    >
                      {isClearing ? <FileCheck2 className="w-5 h-5" /> : <ShieldCheck className="w-5 h-5" />}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center flex-wrap gap-2">
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                          {patient ? `${patient.firstName} ${patient.lastName}` : cheque.issuerName}
                        </h4>
                        <span className="text-xs text-slate-400">·</span>
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                          {isClearing ? 'چک پاس‌شونده' : 'چک ضمانت'}
                        </span>
                        <span className={cn('text-[11px] font-bold px-2 py-0.5 rounded-md', statusMeta.cls)}>
                          {statusMeta.label}
                        </span>
                      </div>

                      <div className="flex items-center flex-wrap gap-x-2.5 gap-y-1 text-xs text-slate-500 dark:text-slate-400 mt-1.5">
                        <span className="flex items-center gap-1">
                          <Building2 className="w-3.5 h-3.5" />
                          {cheque.bankName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums" dir="ltr">
                          صیادی: {toPersianDigits(cheque.sayadiNumber)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>صادرکننده: {cheque.issuerName}</span>
                        {cheque.trackingCode && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span
                              dir="ltr"
                              className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 select-all"
                            >
                              {cheque.trackingCode}
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-700/60">
                    <p className="text-base font-black text-slate-900 dark:text-white tabular-nums" dir="ltr">
                      {toPersianDigits(cheque.amount.toLocaleString())}
                      <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
                    </p>
                    <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <Calendar className="w-3.5 h-3.5" />
                      <span className="tabular-nums">
                        {isClearing ? 'سررسید:' : 'موعد بررسی:'} {formatJalaliShort(cheque.dueDate)}
                      </span>
                      {isClearing && cheque.status === 'PENDING' && (
                        <span
                          className={cn(
                            'font-bold',
                            daysDiff < 0
                              ? 'text-red-600 dark:text-red-400'
                              : daysDiff === 0
                                ? 'text-red-600 dark:text-red-400'
                                : daysDiff <= cheque.reminderDaysBefore
                                  ? 'text-amber-600 dark:text-amber-400'
                                  : 'text-slate-500'
                          )}
                        >
                          (
                          {daysDiff < 0
                            ? `${toPersianDigits(Math.abs(daysDiff))} روز گذشته`
                            : daysDiff === 0
                              ? 'امروز'
                              : `${toPersianDigits(daysDiff)} روز مانده`}
                          )
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Linked Plan / Notes / Alert Banner */}
                {(linkedPlan || cheque.notes || isDueUrgent || isGuaranteeReadyToReturn) && (
                  <div className="flex flex-col gap-1.5 text-xs bg-slate-50 dark:bg-slate-900/50 rounded-xl p-2.5 text-slate-600 dark:text-slate-300">
                    {isGuaranteeReadyToReturn && (
                      <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-400">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        طرح اقساط متصل کامل تسویه شده است — این چک ضمانت آماده استرداد به بیمار است.
                      </div>
                    )}
                    {isDueUrgent && (
                      <div className="flex items-center gap-1.5 font-bold text-amber-700 dark:text-amber-400">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        یادآور فعال: {daysDiff <= 0 ? 'موعد وصول چک فرا رسیده است.' : `${toPersianDigits(daysDiff)} روز تا تاریخ سررسید باقی مانده است.`}
                      </div>
                    )}
                    {linkedPlan && (
                      <p>
                        متصل به طرح اقساط: <strong className="text-slate-900 dark:text-white">{linkedPlan.title}</strong>
                      </p>
                    )}
                    {cheque.notes && <p className="text-slate-500 dark:text-slate-400">{cheque.notes}</p>}
                  </div>
                )}

                {/* Reminder Inline Editor */}
                {editingReminderId === cheque.id && (
                  <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl bg-teal-50/60 dark:bg-teal-900/20 border border-teal-200/70 dark:border-teal-800/60 text-xs">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-teal-600" />
                      <span className="font-bold text-slate-700 dark:text-slate-200">یادآوری چند روز قبل از موعد:</span>
                      <select
                        value={cheque.reminderDaysBefore}
                        onChange={(e) => {
                          updateChequeReminder(cheque.id, Number(e.target.value), cheque.reminderEnabled);
                          triggerHaptic('light');
                        }}
                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold"
                      >
                        {[1, 2, 3, 5, 7, 10, 14].map((d) => (
                          <option key={d} value={d}>
                            {toPersianDigits(d)} روز قبل
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => {
                          updateChequeReminder(cheque.id, cheque.reminderDaysBefore, !cheque.reminderEnabled);
                          triggerHaptic('light');
                        }}
                        className={cn(
                          'px-2.5 py-1.5 rounded-lg font-bold text-xs',
                          cheque.reminderEnabled
                            ? 'bg-teal-600 text-white'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300'
                        )}
                      >
                        {cheque.reminderEnabled ? 'یادآور روشن' : 'یادآور خاموش'}
                      </button>
                      <button
                        onClick={() => setEditingReminderId(null)}
                        className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 font-bold"
                      >
                        تأیید
                      </button>
                    </div>
                  </div>
                )}

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <button
                      onClick={() => {
                        triggerHaptic('light');
                        setEditingReminderId(editingReminderId === cheque.id ? null : cheque.id);
                      }}
                      className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700/70 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium transition-colors"
                    >
                      {cheque.reminderEnabled ? (
                        <Bell className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      ) : (
                        <BellOff className="w-3.5 h-3.5 text-slate-400" />
                      )}
                      {cheque.reminderEnabled
                        ? `یادآور: ${toPersianDigits(cheque.reminderDaysBefore)} روز قبل`
                        : 'یادآور خاموش'}
                    </button>
                    {(cheque.issuerMobile || patient?.mobile) && (
                      <a
                        href={`tel:${cheque.issuerMobile || patient?.mobile}`}
                        className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-700/70 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium transition-colors"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        تماس
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {isClearing && (cheque.status === 'PENDING' || cheque.status === 'BOUNCED') && (
                      <>
                        <button
                          disabled={busyChequeId === cheque.id}
                          onClick={() => {
                            triggerHaptic('success');
                            handleStatusChange(cheque.id, 'CLEARED');
                          }}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          پاس شد (ثبت وصول)
                        </button>
                        {cheque.status === 'PENDING' && (
                          <button
                            disabled={busyChequeId === cheque.id}
                            onClick={() => {
                              triggerHaptic('error');
                              handleStatusChange(cheque.id, 'BOUNCED');
                            }}
                            className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 disabled:opacity-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs font-bold transition-colors whitespace-nowrap"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            برگشت خورد
                          </button>
                        )}
                      </>
                    )}

                    {!isClearing && cheque.status === 'HELD' && (
                      <>
                        <button
                          disabled={busyChequeId === cheque.id}
                          onClick={() => {
                            triggerHaptic('success');
                            handleStatusChange(cheque.id, 'RETURNED');
                          }}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          استرداد به بیمار
                        </button>
                        <button
                          disabled={busyChequeId === cheque.id}
                          onClick={() => {
                            triggerHaptic('warning');
                            handleStatusChange(cheque.id, 'EXECUTED');
                          }}
                          className="flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 disabled:opacity-50 dark:bg-red-900/30 text-red-700 dark:text-red-300 text-xs font-bold transition-colors whitespace-nowrap"
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          به اجرا گذاشتن
                        </button>
                      </>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add Cheque Modal */}
      {isAddModalOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2.5">
                <div
                  className={cn(
                    'w-9 h-9 rounded-xl flex items-center justify-center',
                    newChequeKind === 'CLEARING'
                      ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-600'
                      : 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600'
                  )}
                >
                  {newChequeKind === 'CLEARING' ? (
                    <FileCheck2 className="w-5 h-5" />
                  ) : (
                    <ShieldCheck className="w-5 h-5" />
                  )}
                </div>
                <div>
                  <h3 className="font-bold text-slate-900 dark:text-white text-sm">
                    {newChequeKind === 'CLEARING' ? 'ثبت چک پاس‌شونده جدید' : 'ثبت چک ضمانت جدید'}
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    {newChequeKind === 'CLEARING'
                      ? 'پس از پاس شدن، مبلغ خودکار در صندوق ثبت می‌شود'
                      : 'به عنوان امانت نزد مطب نگهداری می‌شود و جزو درآمد نقدی نیست'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setIsAddModalOpen(false)}
                className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
              {/* Switch Cheque Kind */}
              <div className="grid grid-cols-2 gap-2 p-1 bg-slate-100 dark:bg-slate-800 rounded-xl">
                <button
                  type="button"
                  onClick={() => setNewChequeKind('CLEARING')}
                  className={cn(
                    'py-2 rounded-lg text-xs font-bold transition-colors',
                    newChequeKind === 'CLEARING'
                      ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-300 shadow-sm'
                      : 'text-slate-500'
                  )}
                >
                  چک پاس‌شونده
                </button>
                <button
                  type="button"
                  onClick={() => setNewChequeKind('GUARANTEE')}
                  className={cn(
                    'py-2 rounded-lg text-xs font-bold transition-colors',
                    newChequeKind === 'GUARANTEE'
                      ? 'bg-white dark:bg-slate-900 text-indigo-700 dark:text-indigo-300 shadow-sm'
                      : 'text-slate-500'
                  )}
                >
                  چک ضمانت (امانت)
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">بیمار</label>
                <select
                  required
                  value={form.patientId}
                  onChange={(e) => handlePatientSelect(e.target.value)}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} ({toPersianDigits(p.fileNumber)})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    شماره صیادی (۱۶ رقمی)
                  </label>
                  <input
                    required
                    type="text"
                    dir="ltr"
                    placeholder="مثلاً 6219861045238912"
                    value={form.sayadiNumber}
                    onChange={(e) => {
                      setSayadiError(null);
                      setForm((f) => ({ ...f, sayadiNumber: e.target.value }));
                    }}
                    className={cn(
                      'w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border rounded-xl font-mono text-left text-slate-900 dark:text-white',
                      sayadiError ? 'border-rose-500 ring-1 ring-rose-500' : 'border-slate-200 dark:border-slate-700'
                    )}
                  />
                  {sayadiError && (
                    <p data-testid="cheque-sayadi-error" className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1">
                      {sayadiError}
                    </p>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نام بانک</label>
                  <select
                    value={form.bankName}
                    onChange={(e) => setForm((f) => ({ ...f, bankName: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    {IRANIAN_BANKS.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">نام صادرکننده</label>
                  <input
                    required
                    type="text"
                    value={form.issuerName}
                    onChange={(e) => setForm((f) => ({ ...f, issuerName: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">موبایل صادرکننده</label>
                  <input
                    type="tel"
                    dir="ltr"
                    value={form.issuerMobile}
                    onChange={(e) => setForm((f) => ({ ...f, issuerMobile: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-left text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">مبلغ چک (تومان)</label>
                  <input
                    required
                    type="text"
                    dir="ltr"
                    placeholder="مثلاً 10,000,000"
                    value={form.amount ? parseNumericInput(form.amount).toLocaleString() : ''}
                    onChange={(e) => setForm((f) => ({ ...f, amount: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-bold font-mono text-left text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    {newChequeKind === 'CLEARING' ? 'تاریخ سررسید' : 'تاریخ بررسی / پایان ضمانت'}
                    <span className="text-teal-600 font-normal mr-1.5">
                      ({formatJalaliShort(form.dueDate)})
                    </span>
                  </label>
                  <input
                    required
                    type="date"
                    value={form.dueDate}
                    onChange={(e) => setForm((f) => ({ ...f, dueDate: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              {newChequeKind === 'GUARANTEE' && patientPlansForModal.length > 0 && (
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    اتصال به طرح اقساط بیمار (اختیاری)
                  </label>
                  <select
                    value={form.linkedInstallmentPlanId}
                    onChange={(e) => setForm((f) => ({ ...f, linkedInstallmentPlanId: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    <option value="">بدون اتصال به طرح اقساط</option>
                    {patientPlansForModal.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.title} ({toPersianDigits(pl.remainingPrincipal.toLocaleString())} تومان)
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Connected Reminder Config */}
              <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Bell className="w-4 h-4 text-teal-600" />
                    <span className="text-xs font-bold text-slate-800 dark:text-slate-200">یادآوری هوشمند متصل</span>
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer text-xs">
                    <input
                      type="checkbox"
                      checked={form.reminderEnabled}
                      onChange={(e) => setForm((f) => ({ ...f, reminderEnabled: e.target.checked }))}
                      className="w-4 h-4 text-teal-600 rounded"
                    />
                    فعال
                  </label>
                </div>
                {form.reminderEnabled && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-slate-500">چند روز قبل هشدار داده شود؟</span>
                    <select
                      value={form.reminderDaysBefore}
                      onChange={(e) => setForm((f) => ({ ...f, reminderDaysBefore: Number(e.target.value) }))}
                      className="px-2.5 py-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-bold"
                    >
                      {[1, 2, 3, 5, 7, 10, 14].map((d) => (
                        <option key={d} value={d}>
                          {toPersianDigits(d)} روز قبل
                        </option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">توضیحات</label>
                <input
                  type="text"
                  placeholder="مثلاً بابت قسط اول ایمپلنت فک بالا..."
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting}
                className={cn(
                  'w-full py-3.5 text-white font-bold text-sm rounded-xl transition-colors disabled:opacity-50',
                  newChequeKind === 'CLEARING'
                    ? 'bg-teal-600 hover:bg-teal-700'
                    : 'bg-indigo-600 hover:bg-indigo-700'
                )}
              >
                {isSubmitting
                  ? 'در حال ثبت...'
                  : newChequeKind === 'CLEARING'
                    ? 'ثبت چک پاس‌شونده و فعال‌سازی یادآور'
                    : 'ثبت چک ضمانت در امانت مطب'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

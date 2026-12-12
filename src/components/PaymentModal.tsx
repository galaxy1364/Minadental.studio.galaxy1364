import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  X,
  DollarSign,
  CreditCard,
  Wallet,
  FileText,
  ShieldCheck,
  FileCheck2,
  Bell,
  Hash,
  AlertTriangle,
  Split,
  Sparkles,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { useAppStore } from '../store';
import { ChequeKind } from '../types';
import {
  formatJalaliShort,
  getPatientFinancialSummary,
  parseNumericInput,
  validateSayadiNumber,
  validateSplitPayment,
} from '../utils/financeEngine';
import { PatientSelectorField } from './PatientSelectorField';

interface PaymentModalProps {
  patientId?: string;
  defaultAmount?: number;
  onClose: () => void;
}

const METHOD_LABEL_FA: Record<'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE', string> = {
  CARD: 'کارت‌خوان',
  TRANSFER: 'کارت‌به‌کارت',
  CASH: 'نقدی',
  CHEQUE: 'چک',
};

export function PaymentModal({ patientId, defaultAmount = 0, onClose }: PaymentModalProps) {
  const {
    patients,
    treatmentRecords,
    financeTransactions,
    cheques,
    installmentPlans,
    addFinanceTransaction,
    addCheque,
    reminderSettings,
  } = useAppStore();

  const [selectedPatientId, setSelectedPatientId] = useState<string>(patientId || patients[0]?.id || '');
  const patient = patients.find((p) => p.id === selectedPatientId);

  const patientSummary = useMemo(
    () =>
      selectedPatientId
        ? getPatientFinancialSummary(
            selectedPatientId,
            treatmentRecords,
            financeTransactions,
            cheques,
            installmentPlans
          )
        : {
            totalBilled: 0,
            totalPaid: 0,
            remainingDebt: 0,
            pendingClearingCheques: 0,
            heldGuaranteeCheques: 0,
            activeInstallmentsRemaining: 0,
          },
    [selectedPatientId, treatmentRecords, financeTransactions, cheques, installmentPlans]
  );

  const [amount, setAmount] = useState<string>(defaultAmount ? defaultAmount.toString() : '');
  const [method, setMethod] = useState<'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE'>('CARD');
  const [enableSplit, setEnableSplit] = useState(false);
  const [secondaryAmount, setSecondaryAmount] = useState('');
  const [secondaryMethod, setSecondaryMethod] = useState<'CASH' | 'CARD' | 'TRANSFER'>('CASH');
  const [description, setDescription] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [receiptTrackingCode, setReceiptTrackingCode] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef(`pay-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);

  const [chequeKind, setChequeKind] = useState<ChequeKind>('CLEARING');
  const [chequeDetails, setChequeDetails] = useState({
    issuerName: '',
    bankName: 'ملت',
    sayadiNumber: '',
    dueDate: new Date(Date.now() + 30 * 86400000).toISOString().split('T')[0],
    reminderDaysBefore: reminderSettings.chequeDaysBefore,
    notes: '',
  });

  useEffect(() => {
    if (patient && !chequeDetails.issuerName) {
      setChequeDetails((s) => ({ ...s, issuerName: `${patient.firstName} ${patient.lastName}` }));
    }
  }, [patient]);

  useEffect(() => {
    setChequeDetails((s) => ({
      ...s,
      reminderDaysBefore:
        chequeKind === 'CLEARING'
          ? reminderSettings.chequeDaysBefore
          : reminderSettings.guaranteeReviewDaysBefore,
    }));
  }, [chequeKind, reminderSettings]);

  useEffect(() => {
    if (method === 'CHEQUE' && enableSplit) {
      setEnableSplit(false);
    } else if (enableSplit && secondaryMethod === method) {
      const alt = (['CASH', 'TRANSFER', 'CARD'] as const).find((m) => m !== method) || 'CASH';
      setSecondaryMethod(alt);
    }
  }, [method, enableSplit, secondaryMethod]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sayadiError, setSayadiError] = useState<string | null>(null);

  const parsedAmount = parseNumericInput(amount);
  const parsedSecondaryAmount = parseNumericInput(secondaryAmount);

  const paymentValidation = useMemo(
    () =>
      validateSplitPayment({
        primaryAmount: parsedAmount,
        primaryMethod: method,
        enableSplit,
        secondaryAmount: parsedSecondaryAmount,
        secondaryMethod,
        currentRemainingDebt: patientSummary.remainingDebt,
      }),
    [parsedAmount, method, enableSplit, parsedSecondaryAmount, secondaryMethod, patientSummary.remainingDebt]
  );

  const handleFillFullRemaining = () => {
    if (patientSummary.remainingDebt <= 0) return;
    triggerHaptic('light');
    setSubmitError(null);
    if (enableSplit && parsedSecondaryAmount > 0 && parsedSecondaryAmount < patientSummary.remainingDebt) {
      setAmount(String(patientSummary.remainingDebt - parsedSecondaryAmount));
    } else {
      setEnableSplit(false);
      setSecondaryAmount('');
      setAmount(String(patientSummary.remainingDebt));
    }
  };

  const handleSubmit = async () => {
    if (!selectedPatientId || submitLockRef.current || isSubmitting) return;
    setSubmitError(null);

    if (!paymentValidation.valid) {
      setSubmitError(paymentValidation.error);
      triggerHaptic('error');
      return;
    }

    let finalSayadi = 'ثبت‌نشده';
    if (method === 'CHEQUE' && chequeDetails.sayadiNumber.trim()) {
      const check = validateSayadiNumber(chequeDetails.sayadiNumber);
      if (!check.valid) {
        setSayadiError(check.error);
        triggerHaptic('error');
        return;
      }
      finalSayadi = check.normalized;
      setSayadiError(null);
    }

    submitLockRef.current = true;
    triggerHaptic('light');
    setIsSubmitting(true);

    try {
      if (method === 'CHEQUE') {
        const dueIso = chequeDetails.dueDate
          ? new Date(`${chequeDetails.dueDate}T09:00:00`).toISOString()
          : new Date().toISOString();

        const savedCheque = await addCheque({
          patientId: selectedPatientId,
          chequeKind,
          sayadiNumber: finalSayadi,
          bankName: chequeDetails.bankName.trim() || 'نامشخص',
          issuerName:
            chequeDetails.issuerName.trim() ||
            (patient ? `${patient.firstName} ${patient.lastName}` : 'بیمار'),
          issuerMobile: patient?.mobile,
          amount: paymentValidation.primaryAmount,
          issueDate: new Date().toISOString(),
          dueDate: dueIso,
          status: chequeKind === 'CLEARING' ? 'PENDING' : 'HELD',
          reminderDaysBefore: Math.max(0, Number(chequeDetails.reminderDaysBefore) || 0),
          reminderEnabled: true,
          notes: chequeDetails.notes.trim() || description.trim() || undefined,
          idempotencyKey: idempotencyKeyRef.current,
        });

        setReceiptTrackingCode(savedCheque.trackingCode || '');
        setSuccessMessage(
          chequeKind === 'CLEARING'
            ? `چک پاس‌شونده به مبلغ ${toPersianDigits(paymentValidation.primaryAmount.toLocaleString())} تومان ثبت و به یادآوری هوشمند متصل شد.`
            : `چک ضمانت به مبلغ ${toPersianDigits(paymentValidation.primaryAmount.toLocaleString())} تومان در امانت مطب ثبت شد (خارج از درآمد نقدی).`
        );
      } else if (enableSplit) {
        const nowIso = new Date().toISOString();
        const baseDesc = description.trim() || 'دریافت وجه ترکیبی درمان';
        const firstTx = await addFinanceTransaction({
          patientId: selectedPatientId,
          amount: paymentValidation.primaryAmount,
          type: 'PAYMENT',
          method,
          description: `${baseDesc} (بخش ۱: ${METHOD_LABEL_FA[method]})`,
          date: nowIso,
          status: 'COMPLETED',
          idempotencyKey: `${idempotencyKeyRef.current}:part1`,
        });
        const secondTx = await addFinanceTransaction({
          patientId: selectedPatientId,
          amount: paymentValidation.secondaryAmount,
          type: 'PAYMENT',
          method: secondaryMethod,
          description: `${baseDesc} (بخش ۲: ${METHOD_LABEL_FA[secondaryMethod]})`,
          date: nowIso,
          status: 'COMPLETED',
          idempotencyKey: `${idempotencyKeyRef.current}:part2`,
        });

        setReceiptTrackingCode(
          [firstTx.trackingCode, secondTx.trackingCode].filter(Boolean).join(' · ')
        );
        setSuccessMessage(
          `دریافت ترکیبی به جمع کل ${toPersianDigits(paymentValidation.totalAmount.toLocaleString())} تومان (${toPersianDigits(paymentValidation.primaryAmount.toLocaleString())} ${METHOD_LABEL_FA[method]} + ${toPersianDigits(paymentValidation.secondaryAmount.toLocaleString())} ${METHOD_LABEL_FA[secondaryMethod]}) با موفقیت ثبت شد.`
        );
      } else {
        const savedTx = await addFinanceTransaction({
          patientId: selectedPatientId,
          amount: paymentValidation.primaryAmount,
          type: 'PAYMENT',
          method,
          description: description.trim() || 'دریافت وجه درمان',
          date: new Date().toISOString(),
          status: 'COMPLETED',
          idempotencyKey: idempotencyKeyRef.current,
        });

        setReceiptTrackingCode(savedTx.trackingCode || '');
        setSuccessMessage(
          `مبلغ ${toPersianDigits(paymentValidation.primaryAmount.toLocaleString())} تومان با موفقیت در صندوق کلینیک ثبت شد.`
        );
      }

      triggerHaptic('success');
      setIsSuccess(true);
    } catch (error) {
      const message =
        error instanceof Error && error.message
          ? error.message
          : 'خطا در ثبت دریافت وجه. لطفاً اطلاعات را بررسی کرده و مجدداً تلاش کنید.';
      setSubmitError(message);
      triggerHaptic('error');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div
        data-overlay-mode="fullscreen-mobile"
        className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
        dir="rtl"
      >
        <div className="bg-white dark:bg-slate-900 w-full sm:max-w-sm rounded-none sm:rounded-3xl shadow-2xl p-7 pt-safe pb-safe h-[100dvh] sm:h-auto flex flex-col items-center justify-center text-center animate-in zoom-in-95 duration-200">
          <div className="w-16 h-16 bg-emerald-100 dark:bg-emerald-900/50 rounded-full flex items-center justify-center mb-4">
            <DollarSign className="w-8 h-8 text-emerald-600 dark:text-emerald-400" />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">ثبت موفق</h2>
          {receiptTrackingCode && (
            <div className="mb-3 px-4 py-2 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center gap-2">
              <Hash className="w-4 h-4 text-emerald-600 shrink-0" />
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">کد پیگیری رسید:</span>
              <span
                data-testid="payment-tracking-code"
                dir="ltr"
                className="font-mono text-xs font-black text-emerald-700 dark:text-emerald-300 tracking-wider select-all"
              >
                {receiptTrackingCode}
              </span>
            </div>
          )}
          <p className="text-xs text-slate-600 dark:text-slate-300 mb-6 leading-relaxed">{successMessage}</p>
          <button
            onClick={onClose}
            className="w-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-200 font-bold py-3 rounded-xl transition-colors"
          >
            بستن
          </button>
        </div>
      </div>
    );
  }

  const formatAmount = (val: string) => {
    const num = parseNumericInput(val);
    if (!num) return '';
    return num.toLocaleString();
  };

  return (
    <div
      data-testid="payment-modal-shell"
      data-overlay-mode="fullscreen-mobile"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl flex flex-col h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
              <DollarSign className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-black text-base text-slate-900 dark:text-white">ثبت دریافت وجه / چک</h2>
              {patient && (
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {patient.firstName} {patient.lastName}
                </p>
              )}
            </div>
          </div>
          <button
            data-testid="payment-modal-close-btn"
            onClick={onClose}
            className="p-2 bg-slate-100 dark:bg-slate-800 rounded-xl hover:bg-slate-200 text-slate-500 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 flex-1 overflow-y-auto space-y-4 min-h-0">
          {!patientId && (
            <PatientSelectorField
              label="انتخاب بیمار"
              accent="amber"
              testId="payment-patient-selector"
              value={selectedPatientId}
              onChange={(newId, found) => {
                setSelectedPatientId(newId);
                setSubmitError(null);
                if (found) {
                  setChequeDetails((s) => ({ ...s, issuerName: `${found.firstName} ${found.lastName}` }));
                }
              }}
            />
          )}

          {/* Live Patient Debt Guardrail Strip */}
          {patient && (
            <div
              data-testid="payment-patient-debt-strip"
              className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 p-3 space-y-2"
            >
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-white dark:bg-slate-900 rounded-xl p-2 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">جمع کارکرد</span>
                  <span className="text-xs font-black text-slate-800 dark:text-slate-100 tabular-nums">
                    {toPersianDigits(patientSummary.totalBilled.toLocaleString())} ت
                  </span>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-xl p-2 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">پرداخت‌شده</span>
                  <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                    {toPersianDigits(patientSummary.totalPaid.toLocaleString())} ت
                  </span>
                </div>
                <div className="bg-white dark:bg-slate-900 rounded-xl p-2 border border-slate-100 dark:border-slate-800">
                  <span className="text-[10px] text-slate-500 block">مانده بدهی</span>
                  <span
                    data-testid="payment-current-remaining-debt"
                    className={cn(
                      'text-xs font-black tabular-nums',
                      patientSummary.remainingDebt > 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-teal-600 dark:text-teal-400'
                    )}
                  >
                    {toPersianDigits(patientSummary.remainingDebt.toLocaleString())} ت
                  </span>
                </div>
              </div>
              {patientSummary.remainingDebt > 0 && (
                <button
                  type="button"
                  data-testid="payment-fill-remaining-btn"
                  onClick={handleFillFullRemaining}
                  className="w-full py-2 px-3 rounded-xl bg-teal-50 dark:bg-teal-900/30 hover:bg-teal-100 dark:hover:bg-teal-900/50 text-teal-700 dark:text-teal-300 border border-teal-200 dark:border-teal-800 text-[11px] font-black flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  درج خودکار کل مانده بدهی ({toPersianDigits(patientSummary.remainingDebt.toLocaleString())} تومان)
                </button>
              )}
            </div>
          )}

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                {enableSplit ? 'مبلغ بخش اول (تومان)' : 'مبلغ (تومان)'}
              </label>
              {method !== 'CHEQUE' && (
                <button
                  type="button"
                  data-testid="payment-split-toggle"
                  onClick={() => {
                    triggerHaptic('light');
                    setSubmitError(null);
                    setEnableSplit((v) => !v);
                  }}
                  className={cn(
                    'px-2.5 py-1 rounded-lg text-[10px] font-bold border flex items-center gap-1 transition-colors',
                    enableSplit
                      ? 'bg-indigo-600 text-white border-indigo-600'
                      : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  )}
                >
                  <Split className="w-3 h-3" />
                  {enableSplit ? 'حالت پرداخت ترکیبی (فعال)' : 'پرداخت ترکیبی ۲ روشی'}
                </button>
              )}
            </div>
            <input
              type="text"
              dir="ltr"
              data-testid="payment-primary-amount-input"
              value={formatAmount(amount)}
              onChange={(e) => {
                setSubmitError(null);
                setAmount(e.target.value);
              }}
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-lg focus:ring-2 focus:ring-teal-500 font-bold text-right text-slate-900 dark:text-white tabular-nums"
              placeholder="0"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-2">
              {enableSplit ? 'روش دریافت بخش اول' : 'روش دریافت'}
            </label>
            <div className="grid grid-cols-2 gap-2">
              {[
                { id: 'CARD', label: 'کارت‌خوان', icon: <CreditCard className="w-4 h-4" /> },
                { id: 'TRANSFER', label: 'کارت به کارت', icon: <Wallet className="w-4 h-4" /> },
                { id: 'CASH', label: 'نقدی', icon: <DollarSign className="w-4 h-4" /> },
                { id: 'CHEQUE', label: 'چک (پاس‌شونده / ضمانت)', icon: <FileText className="w-4 h-4" /> },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    setSubmitError(null);
                    setMethod(m.id as any);
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-xs font-bold transition-all border',
                    method === m.id
                      ? 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  {m.icon}
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Secondary Split Payment Box */}
          {enableSplit && method !== 'CHEQUE' && (
            <div
              data-testid="payment-split-section"
              className="space-y-2.5 p-3.5 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800"
            >
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-black text-indigo-900 dark:text-indigo-200">
                  بخش دوم پرداخت ترکیبی
                </label>
                {patientSummary.remainingDebt > parsedAmount && (
                  <button
                    type="button"
                    data-testid="payment-split-autofill-btn"
                    onClick={() => {
                      const rem = Math.max(0, patientSummary.remainingDebt - parsedAmount);
                      setSecondaryAmount(String(rem));
                      setSubmitError(null);
                    }}
                    className="text-[10px] font-black text-indigo-700 dark:text-indigo-300 bg-white dark:bg-slate-900 px-2 py-1 rounded-lg border border-indigo-200 dark:border-indigo-700"
                  >
                    تکمیل باقیمانده ({toPersianDigits((patientSummary.remainingDebt - parsedAmount).toLocaleString())} ت)
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  dir="ltr"
                  data-testid="payment-secondary-amount-input"
                  value={formatAmount(secondaryAmount)}
                  onChange={(e) => {
                    setSubmitError(null);
                    setSecondaryAmount(e.target.value);
                  }}
                  placeholder="مبلغ بخش دوم (تومان)"
                  className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 rounded-xl text-sm font-bold text-right tabular-nums"
                />
                <select
                  data-testid="payment-secondary-method-select"
                  value={secondaryMethod}
                  onChange={(e) => {
                    setSubmitError(null);
                    setSecondaryMethod(e.target.value as 'CASH' | 'CARD' | 'TRANSFER');
                  }}
                  className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 rounded-xl text-xs font-bold"
                >
                  {(['CARD', 'TRANSFER', 'CASH'] as const)
                    .filter((m) => m !== method)
                    .map((m) => (
                      <option key={m} value={m}>
                        {METHOD_LABEL_FA[m]}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex items-center justify-between text-[11px] font-bold text-indigo-900 dark:text-indigo-200 pt-1">
                <span>جمع کل دو بخش:</span>
                <span data-testid="payment-split-total" className="tabular-nums font-black">
                  {toPersianDigits((parsedAmount + parsedSecondaryAmount).toLocaleString())} تومان
                </span>
              </div>
            </div>
          )}

          {/* Live Post-Payment Balance / Overpayment Guardrail */}
          {patient && paymentValidation.totalAmount > 0 && method !== 'CHEQUE' && (
            <div
              data-testid="payment-balance-preview"
              className={cn(
                'rounded-2xl px-3.5 py-2.5 border text-xs flex items-center justify-between gap-2',
                paymentValidation.overpaymentAmount > 0
                  ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                  : 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200'
              )}
            >
              {paymentValidation.overpaymentAmount > 0 ? (
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span className="font-bold leading-relaxed">
                    هشدار بستانکاری: مبلغ دریافتی از مانده بدهی بیمار{' '}
                    <span className="tabular-nums font-black">
                      {toPersianDigits(paymentValidation.overpaymentAmount.toLocaleString())} تومان
                    </span>{' '}
                    بیشتر است (بستانکار / پیش‌پرداخت).
                  </span>
                </div>
              ) : (
                <>
                  <span className="font-bold">مانده بدهی پس از ثبت این پرداخت:</span>
                  <span data-testid="payment-remaining-after" className="font-black tabular-nums">
                    {toPersianDigits(paymentValidation.remainingDebtAfter.toLocaleString())} تومان
                  </span>
                </>
              )}
            </div>
          )}

          {method === 'CHEQUE' ? (
            <div className="space-y-3 bg-slate-50 dark:bg-slate-800/70 p-4 rounded-2xl border border-slate-200 dark:border-slate-700">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setChequeKind('CLEARING')}
                  className={cn(
                    'py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors',
                    chequeKind === 'CLEARING'
                      ? 'bg-amber-100 dark:bg-amber-900/40 border-amber-500 text-amber-800 dark:text-amber-200'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  <FileCheck2 className="w-3.5 h-3.5" />
                  چک پاس‌شونده
                </button>
                <button
                  type="button"
                  onClick={() => setChequeKind('GUARANTEE')}
                  className={cn(
                    'py-2 px-2.5 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border transition-colors',
                    chequeKind === 'GUARANTEE'
                      ? 'bg-indigo-100 dark:bg-indigo-900/40 border-indigo-500 text-indigo-800 dark:text-indigo-200'
                      : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  )}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  چک ضمانت
                </button>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                {chequeKind === 'CLEARING'
                  ? 'چک پاس‌شونده در تاریخ سررسید یادآوری می‌شود و پس از تایید «پاس شد»، مبلغ آن به دریافتی صندوق اضافه می‌گردد.'
                  : 'چک ضمانت به عنوان امانت ثبت می‌شود، جزو درآمد نقدی حساب نمی‌شود و پس از تسویه بیمار قابل استرداد است.'}
              </p>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">نام بانک</label>
                  <input
                    type="text"
                    value={chequeDetails.bankName}
                    onChange={(e) => setChequeDetails((s) => ({ ...s, bankName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">صادرکننده</label>
                  <input
                    type="text"
                    value={chequeDetails.issuerName}
                    onChange={(e) => setChequeDetails((s) => ({ ...s, issuerName: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">شناسه صیادی ۱۶ رقمی</label>
                <input
                  type="text"
                  dir="ltr"
                  value={chequeDetails.sayadiNumber}
                  onChange={(e) => {
                    setSayadiError(null);
                    setChequeDetails((s) => ({ ...s, sayadiNumber: e.target.value }));
                  }}
                  placeholder="1403123456789012"
                  className={cn(
                    'w-full px-3 py-2 rounded-xl border bg-white dark:bg-slate-900 text-slate-900 dark:text-white font-mono text-left',
                    sayadiError
                      ? 'border-rose-500 ring-1 ring-rose-500'
                      : 'border-slate-200 dark:border-slate-600'
                  )}
                />
                {sayadiError && (
                  <p data-testid="payment-sayadi-error" className="text-[11px] font-bold text-rose-600 dark:text-rose-400 mt-1">
                    {sayadiError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 block mb-1">
                    {chequeKind === 'CLEARING' ? 'تاریخ سررسید' : 'تاریخ بررسی'} ({formatJalaliShort(chequeDetails.dueDate)})
                  </label>
                  <input
                    type="date"
                    value={chequeDetails.dueDate}
                    onChange={(e) => setChequeDetails((s) => ({ ...s, dueDate: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1 mb-1">
                    <Bell className="w-3 h-3 text-teal-600" />
                    یادآوری (روز قبل)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={chequeDetails.reminderDaysBefore}
                    onChange={(e) =>
                      setChequeDetails((s) => ({
                        ...s,
                        reminderDaysBefore: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white tabular-nums"
                  />
                </div>
              </div>
            </div>
          ) : (
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">بابت / توضیحات</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="مثلاً: پیش‌پرداخت ایمپلنت یا تسویه ترمیم"
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
            </div>
          )}

          {submitError && (
            <div
              role="alert"
              data-testid="payment-submit-error"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 px-3 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{submitError}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 shrink-0">
          <button
            data-testid="payment-submit-btn"
            onClick={handleSubmit}
            disabled={!selectedPatientId || parsedAmount <= 0 || isSubmitting}
            className="w-full bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white py-3.5 rounded-xl font-bold transition-all shadow-lg shadow-emerald-600/20 text-sm"
          >
            {isSubmitting
              ? 'در حال ثبت...'
              : method === 'CHEQUE'
                ? chequeKind === 'CLEARING'
                  ? 'ثبت چک پاس‌شونده و اتصال به یادآوری'
                  : 'ثبت چک ضمانت در امانت مطب'
                : enableSplit && paymentValidation.valid
                  ? `ثبت دریافت ترکیبی (${toPersianDigits(paymentValidation.totalAmount.toLocaleString())} تومان)`
                  : 'ثبت قطعی دریافت وجه'}
          </button>
        </div>
      </div>
    </div>
  );
}


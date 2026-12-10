import React, { useState, useEffect, useRef } from 'react';
import { X, DollarSign, CreditCard, Wallet, FileText, ShieldCheck, FileCheck2, Bell, Hash } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { useAppStore } from '../store';
import { ChequeKind } from '../types';
import { formatJalaliShort, parseNumericInput, validateSayadiNumber } from '../utils/financeEngine';

interface PaymentModalProps {
  patientId?: string;
  defaultAmount?: number;
  onClose: () => void;
}

export function PaymentModal({ patientId, defaultAmount = 0, onClose }: PaymentModalProps) {
  const { patients, addFinanceTransaction, addCheque, reminderSettings } = useAppStore();

  const [selectedPatientId, setSelectedPatientId] = useState<string>(patientId || patients[0]?.id || '');
  const patient = patients.find((p) => p.id === selectedPatientId);

  const [amount, setAmount] = useState<string>(defaultAmount ? defaultAmount.toString() : '');
  const [method, setMethod] = useState<'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE'>('CARD');
  const [description, setDescription] = useState('');
  const [isSuccess, setIsSuccess] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');
  const [receiptTrackingCode, setReceiptTrackingCode] = useState('');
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

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [sayadiError, setSayadiError] = useState<string | null>(null);

  const parsedAmount = parseNumericInput(amount);

  const handleSubmit = async () => {
    if (!selectedPatientId || parsedAmount <= 0 || submitLockRef.current || isSubmitting) return;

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
          amount: parsedAmount,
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
            ? `چک پاس‌شونده به مبلغ ${toPersianDigits(parsedAmount.toLocaleString())} تومان ثبت و به یادآوری هوشمند متصل شد.`
            : `چک ضمانت به مبلغ ${toPersianDigits(parsedAmount.toLocaleString())} تومان در امانت مطب ثبت شد (خارج از درآمد نقدی).`
        );
      } else {
        const savedTx = await addFinanceTransaction({
          patientId: selectedPatientId,
          amount: parsedAmount,
          type: 'PAYMENT',
          method,
          description: description.trim() || 'دریافت وجه درمان',
          date: new Date().toISOString(),
          status: 'COMPLETED',
          idempotencyKey: idempotencyKeyRef.current,
        });

        setReceiptTrackingCode(savedTx.trackingCode || '');
        setSuccessMessage(
          `مبلغ ${toPersianDigits(parsedAmount.toLocaleString())} تومان با موفقیت در صندوق کلینیک ثبت شد.`
        );
      }

      triggerHaptic('success');
      setIsSuccess(true);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  if (isSuccess) {
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" dir="rtl">
        <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl shadow-2xl p-7 flex flex-col items-center text-center animate-in zoom-in-95 duration-200">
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
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm" dir="rtl">
      <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl flex flex-col max-h-[92dvh] animate-in slide-in-from-bottom-full sm:zoom-in-95 duration-200 overflow-hidden">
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
            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">انتخاب بیمار</label>
              <select
                value={selectedPatientId}
                onChange={(e) => {
                  const newId = e.target.value;
                  setSelectedPatientId(newId);
                  const found = patients.find((p) => p.id === newId);
                  if (found) {
                    setChequeDetails((s) => ({ ...s, issuerName: `${found.firstName} ${found.lastName}` }));
                  }
                }}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.firstName} {p.lastName} — پرونده {toPersianDigits(p.fileNumber)}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1.5">مبلغ (تومان)</label>
            <input
              type="text"
              dir="ltr"
              value={formatAmount(amount)}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl text-lg focus:ring-2 focus:ring-teal-500 font-bold text-right text-slate-900 dark:text-white tabular-nums"
              placeholder="0"
            />
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-2">روش دریافت</label>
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
        </div>

        {/* Footer Actions */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900 shrink-0">
          <button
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
                : 'ثبت قطعی دریافت وجه'}
          </button>
        </div>
      </div>
    </div>
  );
}

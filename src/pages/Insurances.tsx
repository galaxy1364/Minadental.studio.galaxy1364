import React, { useState, useRef } from 'react';
import { useAppStore } from '../store';
import { Shield, Plus, Trash2, Phone, Calculator, X, Lock, Printer } from 'lucide-react';
import { toPersianDigits, triggerHaptic } from '../utils';
import { parseNumericInput } from '../utils/financeEngine';
import { printOfficialClinicReport } from '../utils/exportPrint';

export default function Insurances() {
  const {
    insurances,
    patients,
    currentUser,
    canEditPrices,
    addInsuranceProvider,
    deleteInsuranceProvider,
  } = useAppStore();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [calcInsuranceId, setCalcInsuranceId] = useState(insurances[0]?.id || '');
  const [calcGrossFee, setCalcGrossFee] = useState('6000000');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const submittingRef = useRef(false);

  const [form, setForm] = useState({
    name: '',
    coveragePercent: '70',
    annualCeiling: '25000000',
    contractNumber: '',
    contactPhone: '',
    notes: '',
  });

  const selectedIns = insurances.find((i) => i.id === calcInsuranceId) || insurances[0];
  const gross = parseNumericInput(calcGrossFee);
  const insurerShare = selectedIns
    ? Math.min(selectedIns.annualCeiling || gross, Math.round((gross * selectedIns.coveragePercent) / 100))
    : 0;
  const patientShare = Math.max(0, gross - insurerShare);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPrices || submittingRef.current) return;
    if (!form.name.trim()) return;
    submittingRef.current = true;
    try {
      triggerHaptic('success');
      const parsedCoverage =
        form.coveragePercent.trim() === ''
          ? 70
          : Math.min(100, Math.max(0, parseNumericInput(form.coveragePercent)));
      await addInsuranceProvider({
        name: form.name.trim(),
        coveragePercent: parsedCoverage,
        annualCeiling: parseNumericInput(form.annualCeiling),
        contractNumber: form.contractNumber.trim() || undefined,
        contactPhone: form.contactPhone.trim() || undefined,
        notes: form.notes.trim() || undefined,
        active: true,
      });
      setIsAddOpen(false);
      setForm({ name: '', coveragePercent: '70', annualCeiling: '25000000', contractNumber: '', contactPhone: '', notes: '' });
    } finally {
      submittingRef.current = false;
    }
  };

  const handlePrintInsurances = () => {
    triggerHaptic('light');
    printOfficialClinicReport({
      title: 'فهرست قراردادهای بیمه پایه و تکمیلی کلینیک',
      subtitle: `تنظیم‌شده توسط ${currentUser?.name || 'کاربر کلینیک'}`,
      dateIso: new Date().toISOString(),
      summaryItems: [
        { label: 'تعداد بیمه‌های طرف قرارداد', value: `${toPersianDigits(insurances.length)} شرکت` },
        {
          label: 'بیماران دارای بیمه ثبت‌شده',
          value: `${toPersianDigits(patients.filter((p) => Boolean(p.insuranceId)).length)} نفر`,
        },
      ],
      sections: [
        {
          heading: 'مشخصات شرکت‌های بیمه و سقف تعهدات',
          columns: ['نام شرکت بیمه', 'شماره قرارداد', 'درصد پوشش', 'سقف سالانه (تومان)', 'بیماران تحت پوشش', 'تماس کارشناس'],
          rows: insurances.map((ins) => [
            ins.name,
            ins.contractNumber || '—',
            `${toPersianDigits(ins.coveragePercent)}٪`,
            toPersianDigits(ins.annualCeiling.toLocaleString()),
            `${toPersianDigits(patients.filter((p) => p.insuranceId === ins.id).length)} نفر`,
            ins.contactPhone ? toPersianDigits(ins.contactPhone) : '—',
          ]),
          emptyText: 'بیمه طرف قراردادی ثبت نشده است.',
        },
      ],
      footerNote: 'سامانه مدیریت کلینیک دندانپزشکی مینادنتال',
    });
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-300 flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            مدیریت بیمه‌های پایه و تکمیلی
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            تعریف درصد پوشش و سقف تعهدات شرکت‌های بیمه و محاسبه‌گر سهم بیمه و فرانشیز بیمار
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="insurances-print-btn"
            onClick={handlePrintInsurances}
            className="flex items-center gap-1.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 px-3.5 py-2.5 rounded-xl text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-700"
          >
            <Printer className="w-4 h-4" />
            چاپ فهرست بیمه‌ها
          </button>
          {canEditPrices && (
            <button
              type="button"
              onClick={() => setIsAddOpen(true)}
              className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-blue-600/20"
            >
              <Plus className="w-4 h-4" />
              افزودن بیمه طرف قرارداد
            </button>
          )}
        </div>
      </div>

      {!canEditPrices && (
        <div
          data-testid="insurances-rbac-readonly"
          className="flex items-center gap-2.5 px-4 py-3 rounded-2xl bg-amber-50 dark:bg-amber-900/25 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-bold"
        >
          <Lock className="w-4 h-4 shrink-0" />
          <span>حالت مشاهده و محاسبه: افزودن یا حذف قراردادهای بیمه فقط با دسترسی مدیر کلینیک مجاز است.</span>
        </div>
      )}

      {/* Live Coverage Calculator */}
      <div className="bg-gradient-to-l from-blue-600 to-indigo-600 rounded-3xl p-5 text-white shadow-lg space-y-3">
        <h2 className="font-black text-sm flex items-center gap-2">
          <Calculator className="w-4 h-4" /> محاسبه‌گر آنی سهم بیمه و فرانشیز بیمار
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <select
            value={calcInsuranceId}
            onChange={(e) => setCalcInsuranceId(e.target.value)}
            className="px-3 py-2.5 rounded-xl bg-white/15 border border-white/20 text-white text-sm font-bold outline-none"
          >
            {insurances.map((ins) => (
              <option key={ins.id} value={ins.id} className="text-slate-900">
                {ins.name} ({toPersianDigits(ins.coveragePercent)}٪ پوشش)
              </option>
            ))}
          </select>
          <input
            type="text"
            dir="ltr"
            value={calcGrossFee}
            onChange={(e) => setCalcGrossFee(e.target.value)}
            placeholder="مبلغ کل درمان (تومان)"
            className="px-3 py-2.5 rounded-xl bg-white/15 border border-white/20 text-white text-sm font-bold outline-none placeholder:text-blue-200"
          />
        </div>
        <div className="grid grid-cols-2 gap-3 pt-1">
          <div className="bg-white/10 rounded-2xl p-3">
            <span className="text-[11px] text-blue-100">سهم پرداختی بیمه</span>
            <p className="text-lg font-black tabular-nums mt-0.5">{toPersianDigits(insurerShare.toLocaleString())} تومان</p>
          </div>
          <div className="bg-white/10 rounded-2xl p-3">
            <span className="text-[11px] text-blue-100">فرانشیز (سهم بیمار)</span>
            <p className="text-lg font-black tabular-nums mt-0.5">{toPersianDigits(patientShare.toLocaleString())} تومان</p>
          </div>
        </div>
      </div>

      {/* Providers List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {insurances.map((ins) => {
          const coveredPatients = patients.filter((p) => p.insuranceId === ins.id).length;
          const isConfirming = confirmDeleteId === ins.id;
          return (
            <div key={ins.id} className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="font-black text-sm text-slate-900 dark:text-white">{ins.name}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    پوشش: <strong className="text-blue-600">{toPersianDigits(ins.coveragePercent)}٪</strong> • سقف سالانه: {toPersianDigits(ins.annualCeiling.toLocaleString())} تومان
                  </p>
                </div>
                {canEditPrices && (
                  isConfirming ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        data-testid="insurance-confirm-delete-btn"
                        onClick={() => {
                          triggerHaptic('warning');
                          deleteInsuranceProvider(ins.id);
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
                      data-testid="insurance-delete-btn"
                      aria-label="حذف قرارداد بیمه"
                      onClick={() => setConfirmDeleteId(ins.id)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 pt-2 border-t border-slate-100 dark:border-slate-700">
                <span>بیماران تحت پوشش: <strong>{toPersianDigits(coveredPatients)}</strong> نفر</span>
                {ins.contactPhone && (
                  <a href={`tel:${ins.contactPhone}`} className="text-blue-600 font-bold flex items-center gap-1" dir="ltr">
                    <Phone className="w-3.5 h-3.5" /> {toPersianDigits(ins.contactPhone)}
                  </a>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Modal */}
      {isAddOpen && canEditPrices && (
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
              <h3 className="font-black text-base">افزودن شرکت بیمه جدید</h3>
              <button type="button" onClick={() => setIsAddOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAdd} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3">
              <input
                required
                placeholder="نام بیمه (مثال: بیمه تکمیلی سامان)"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">درصد پوشش (٪)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    data-testid="insurance-coverage-input"
                    value={form.coveragePercent}
                    onChange={(e) => setForm((p) => ({ ...p, coveragePercent: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-center"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">سقف سالانه (تومان)</label>
                  <input
                    dir="ltr"
                    value={form.annualCeiling}
                    onChange={(e) => setForm((p) => ({ ...p, annualCeiling: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
              </div>
              <input
                placeholder="شماره تماس کارشناس بیمه"
                dir="ltr"
                value={form.contactPhone}
                onChange={(e) => setForm((p) => ({ ...p, contactPhone: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <button type="submit" className="w-full py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-sm">
                ذخیره بیمه
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

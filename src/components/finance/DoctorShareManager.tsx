import React, { useMemo, useRef, useState } from 'react';
import {
  Stethoscope,
  SlidersHorizontal,
  Plus,
  Wallet,
  CheckCircle2,
  Info,
  X,
  UserPlus,
  Calculator,
  Printer,
} from 'lucide-react';
import { useAppStore } from '../../store';
import { DoctorShareModel } from '../../types';
import { cn, toPersianDigits, triggerHaptic } from '../../utils';
import {
  calculateDoctorShare,
  formatJalaliShort,
  getPatientFinancialSummary,
  getShareModelLabel,
  parseNumericInput,
} from '../../utils/financeEngine';
import { printOfficialClinicReport } from '../../utils/exportPrint';

interface DoctorShareManagerProps {
  searchQuery?: string;
}

export function DoctorShareManager({ searchQuery = '' }: DoctorShareManagerProps) {
  const {
    doctors,
    treatmentRecords,
    doctorPayouts,
    patients,
    financeTransactions,
    cheques,
    installmentPlans,
    updateDoctorProfile,
    addDoctorProfile,
    addTreatmentRecord,
    addDoctorPayout,
  } = useAppStore();

  const [selectedDoctorId, setSelectedDoctorId] = useState<string>('ALL');
  const [isConfigOpen, setIsConfigOpen] = useState(false);
  const [isAddProductionOpen, setIsAddProductionOpen] = useState(false);
  const [isAddPayoutOpen, setIsAddPayoutOpen] = useState(false);
  const [isAddDoctorOpen, setIsAddDoctorOpen] = useState(false);
  const [isSubmittingPayout, setIsSubmittingPayout] = useState(false);
  const submitPayoutLockRef = useRef(false);
  const payoutIdemKeyRef = useRef(`dpo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  // Selected doctor for config edit
  const activeDoctor = useMemo(
    () => (selectedDoctorId === 'ALL' ? null : doctors.find((d) => d.id === selectedDoctorId) || null),
    [doctors, selectedDoctorId]
  );

  // Add Production Form
  const [prodForm, setProdForm] = useState({
    patientId: patients[0]?.id || '',
    doctorId: doctors[1]?.id || doctors[0]?.id || '',
    toothNumber: 'UR6',
    title: '',
    category: 'RESTORATION' as 'GENERAL' | 'RESTORATION' | 'ENDO' | 'IMPLANT' | 'PROSTHESIS' | 'SURGERY',
    fee: '',
    labCost: '',
    useCustomFixedFee: false,
    fixedDoctorFee: '',
    alsoAddPatientDebt: true,
    notes: '',
  });

  // Add Payout Form
  const [payoutForm, setPayoutForm] = useState({
    doctorId: doctors[1]?.id || doctors[0]?.id || '',
    amount: '',
    method: 'TRANSFER' as 'TRANSFER' | 'CASH' | 'CHEQUE',
    notes: '',
  });

  // Add New Doctor Form
  const [newDocForm, setNewDocForm] = useState({
    name: '',
    specialty: '',
    shareModel: 'NET_AFTER_LAB_HALF' as DoctorShareModel,
    sharePercent: 50,
    deductLabCost: true,
    defaultFixedFee: '',
    mobile: '',
  });

  // Filter production records
  const visibleRecords = useMemo(() => {
    return treatmentRecords
      .filter((tr) => selectedDoctorId === 'ALL' || tr.doctorId === selectedDoctorId)
      .filter((tr) => {
        if (!searchQuery.trim()) return true;
        const p = patients.find((x) => x.id === tr.patientId);
        const doc = doctors.find((x) => x.id === tr.doctorId);
        const q = searchQuery.toLowerCase();
        return (
          tr.title.toLowerCase().includes(q) ||
          (p && `${p.firstName} ${p.lastName}`.toLowerCase().includes(q)) ||
          (doc && doc.name.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [treatmentRecords, selectedDoctorId, searchQuery, patients, doctors]);

  const visiblePayouts = useMemo(() => {
    return doctorPayouts
      .filter((p) => selectedDoctorId === 'ALL' || p.doctorId === selectedDoctorId)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
  }, [doctorPayouts, selectedDoctorId]);

  const summary = useMemo(() => {
    const grossProduction = visibleRecords.reduce((s, r) => s + r.fee, 0);
    const totalLabCost = visibleRecords.reduce((s, r) => s + r.labCost, 0);
    const totalDoctorShare = visibleRecords.reduce((s, r) => s + r.calculatedDoctorShare, 0);
    const totalPaidToDoctor = visiblePayouts.reduce((s, p) => s + p.amount, 0);
    const remainingPayableToDoctor = Math.max(0, totalDoctorShare - totalPaidToDoctor);
    const clinicNetShare = Math.max(0, grossProduction - totalLabCost - totalDoctorShare);

    return {
      grossProduction,
      totalLabCost,
      totalDoctorShare,
      totalPaidToDoctor,
      remainingPayableToDoctor,
      clinicNetShare,
    };
  }, [visibleRecords, visiblePayouts]);

  // Live preview of calculated share in Add Production modal
  const livePreviewShare = useMemo(() => {
    const doc = doctors.find((d) => d.id === prodForm.doctorId);
    if (!doc) return 0;
    const fee = parseNumericInput(prodForm.fee);
    const lab = parseNumericInput(prodForm.labCost);
    const fixed = parseNumericInput(prodForm.fixedDoctorFee);
    return calculateDoctorShare(
      fee,
      lab,
      doc,
      prodForm.useCustomFixedFee ? 'FIXED_PER_PROCEDURE' : undefined,
      prodForm.useCustomFixedFee ? fixed : undefined
    );
  }, [prodForm, doctors]);

  const handleAddProduction = async (e: React.FormEvent) => {
    e.preventDefault();
    const fee = parseNumericInput(prodForm.fee);
    const labCost = parseNumericInput(prodForm.labCost);
    if (!prodForm.patientId || !prodForm.doctorId || !prodForm.title.trim() || fee <= 0) return;

    triggerHaptic('success');
    await addTreatmentRecord(
      {
        patientId: prodForm.patientId,
        doctorId: prodForm.doctorId,
        toothNumber: prodForm.toothNumber.trim() || undefined,
        title: prodForm.title.trim(),
        category: prodForm.category,
        date: new Date().toISOString(),
        fee,
        labCost,
        overrideShareModel: prodForm.useCustomFixedFee ? 'FIXED_PER_PROCEDURE' : undefined,
        fixedDoctorFee: prodForm.useCustomFixedFee ? parseNumericInput(prodForm.fixedDoctorFee) : undefined,
        notes: prodForm.notes.trim() || undefined,
      },
      prodForm.alsoAddPatientDebt
    );

    setIsAddProductionOpen(false);
    setProdForm((p) => ({
      ...p,
      title: '',
      fee: '',
      labCost: '',
      fixedDoctorFee: '',
      notes: '',
    }));
  };

  const handleAddPayout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitPayoutLockRef.current) return;
    const amount = parseNumericInput(payoutForm.amount);
    if (!payoutForm.doctorId || amount <= 0) return;

    submitPayoutLockRef.current = true;
    setIsSubmittingPayout(true);
    try {
      triggerHaptic('success');
      await addDoctorPayout({
        doctorId: payoutForm.doctorId,
        amount,
        date: new Date().toISOString(),
        method: payoutForm.method,
        notes: payoutForm.notes.trim() || undefined,
        idempotencyKey: payoutIdemKeyRef.current,
      });
      payoutIdemKeyRef.current = `dpo-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setIsAddPayoutOpen(false);
      setPayoutForm((p) => ({ ...p, amount: '', notes: '' }));
    } finally {
      submitPayoutLockRef.current = false;
      setIsSubmittingPayout(false);
    }
  };

  const handlePrintDoctorSettlement = () => {
    triggerHaptic('light');
    const title = activeDoctor
      ? `صورت‌حساب سهم پزشک — ${activeDoctor.name}`
      : 'صورت‌حساب سهم پزشکان کلینیک (تجمیعی)';
    const subtitle = activeDoctor
      ? `${activeDoctor.specialty} | مدل محاسبه: ${getShareModelLabel(
          activeDoctor.shareModel,
          activeDoctor.sharePercent,
          activeDoctor.deductLabCost
        )}`
      : 'مبنای محاسبه: کارکرد واقعی انجام‌شده (مستقل از بدهی بیماران)';

    printOfficialClinicReport({
      title,
      subtitle,
      periodLabel: 'کل کارکرد ثبت‌شده',
      summaryItems: [
        {
          label: 'کل کارکرد انجام‌شده',
          value: `${toPersianDigits(summary.grossProduction.toLocaleString())} تومان`,
          accent: 'slate',
        },
        {
          label: 'هزینه لابراتوار کسرشده',
          value: `${toPersianDigits(summary.totalLabCost.toLocaleString())} تومان`,
          accent: 'amber',
        },
        {
          label: 'سهم قطعی پزشک (از کارکرد)',
          value: `${toPersianDigits(summary.totalDoctorShare.toLocaleString())} تومان`,
          accent: 'teal',
        },
        {
          label: 'جمع پرداختی به پزشک',
          value: `${toPersianDigits(summary.totalPaidToDoctor.toLocaleString())} تومان`,
          accent: 'emerald',
        },
        {
          label: 'مانده قابل پرداخت به پزشک',
          value: `${toPersianDigits(summary.remainingPayableToDoctor.toLocaleString())} تومان`,
          accent: 'rose',
        },
        {
          label: 'سهم خالص کلینیک',
          value: `${toPersianDigits(summary.clinicNetShare.toLocaleString())} تومان`,
          accent: 'slate',
        },
      ],
      sections: [
        {
          heading: 'ریز کارکرد و درمان‌های محاسبه‌شده',
          columns: ['کد پیگیری', 'تاریخ', 'بیمار', 'درمان / دندان', 'کارکرد', 'لابراتوار', 'سهم پزشک'],
          rows: visibleRecords.map((rec) => {
            const p = patients.find((x) => x.id === rec.patientId);
            return [
              rec.trackingCode || '—',
              formatJalaliShort(rec.date),
              p ? `${p.firstName} ${p.lastName}` : 'ناشناس',
              `${rec.title}${rec.toothNumber ? ` (${rec.toothNumber})` : ''}`,
              toPersianDigits(rec.fee.toLocaleString()),
              toPersianDigits(rec.labCost.toLocaleString()),
              toPersianDigits(rec.calculatedDoctorShare.toLocaleString()),
            ];
          }),
          emptyText: 'کارکردی برای این پزشک ثبت نشده است.',
        },
        {
          heading: 'ریز پرداخت‌ها و تسویه‌ها با پزشک',
          columns: ['کد پیگیری', 'تاریخ', 'پزشک', 'روش پرداخت', 'مبلغ (تومان)', 'توضیحات'],
          rows: visiblePayouts.map((po) => {
            const doc = doctors.find((d) => d.id === po.doctorId);
            return [
              po.trackingCode || '—',
              formatJalaliShort(po.date),
              doc?.name || 'پزشک',
              po.method === 'TRANSFER' ? 'واریز بانکی' : po.method === 'CASH' ? 'نقدی' : 'چک',
              toPersianDigits(po.amount.toLocaleString()),
              po.notes || '—',
            ];
          }),
          emptyText: 'پرداختی ثبت نشده است.',
        },
      ],
      rightSignatureLabel: 'تأیید و امضای مدیر کلینیک',
      leftSignatureLabel: activeDoctor ? `تأیید و امضای ${activeDoctor.name}` : 'تأیید و امضای پزشک / حسابداری',
    });
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDocForm.name.trim()) return;
    triggerHaptic('success');
    const created = await addDoctorProfile({
      name: newDocForm.name.trim(),
      specialty: newDocForm.specialty.trim() || 'دندانپزشک',
      shareModel: newDocForm.shareModel,
      sharePercent: newDocForm.shareModel === 'FIXED_PER_PROCEDURE' ? 0 : newDocForm.sharePercent,
      deductLabCost: newDocForm.deductLabCost,
      defaultFixedFee: parseNumericInput(newDocForm.defaultFixedFee) || undefined,
      mobile: newDocForm.mobile.trim() || undefined,
    });
    setSelectedDoctorId(created.id);
    setIsAddDoctorOpen(false);
    setNewDocForm({
      name: '',
      specialty: '',
      shareModel: 'NET_AFTER_LAB_HALF',
      sharePercent: 50,
      deductLabCost: true,
      defaultFixedFee: '',
      mobile: '',
    });
  };

  return (
    <div className="space-y-4 pb-20">
      {/* Core Accounting Rule Banner (Clean hairline border — no thick left bar) */}
      <div className="bg-teal-50/70 dark:bg-teal-900/20 border border-teal-200/80 dark:border-teal-800/60 rounded-2xl p-3.5 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
        <div className="text-xs text-teal-900 dark:text-teal-200 leading-relaxed">
          <strong>مبنای قطعی سهم پزشک: کارکرد انجام‌شده (مستقل از بدهی بیمار).</strong> سهم پزشکان مستقیماً از روی کارکرد ثبت‌شده (پس از کسر لابراتوار یا دستمزد ثابت / درصدی) محاسبه می‌شود و بدهی، چک یا اقساط بیمار به مطب هیچ تأثیری بر سهم پزشک ندارد.
        </div>
      </div>

      {/* Doctor Filter Chips */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          <button
            onClick={() => {
              triggerHaptic('light');
              setSelectedDoctorId('ALL');
              setIsConfigOpen(false);
            }}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0',
              selectedDoctorId === 'ALL'
                ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
            )}
          >
            همه پزشکان ({toPersianDigits(doctors.length)})
          </button>

          {doctors.map((doc) => (
            <button
              key={doc.id}
              onClick={() => {
                triggerHaptic('light');
                setSelectedDoctorId(doc.id);
              }}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold transition-colors whitespace-nowrap shrink-0 flex items-center gap-1.5',
                selectedDoctorId === doc.id
                  ? 'bg-teal-600 text-white'
                  : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              )}
            >
              <span>{doc.name}</span>
              {doc.isManager && <span className="text-[10px] opacity-80">(مدیر)</span>}
            </button>
          ))}

          <button
            onClick={() => {
              triggerHaptic('light');
              setIsAddDoctorOpen(true);
            }}
            className="px-3 py-2 rounded-xl text-xs font-bold border border-dashed border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:border-teal-500 hover:text-teal-600 transition-colors whitespace-nowrap shrink-0 flex items-center gap-1"
          >
            <UserPlus className="w-3.5 h-3.5" />
            پزشک جدید
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeDoctor && (
            <button
              onClick={() => {
                triggerHaptic('light');
                setIsConfigOpen((v) => !v);
              }}
              className="flex items-center gap-1.5 px-3 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-bold whitespace-nowrap"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              تنظیم درصد/فرمول
            </button>
          )}
          <button
            onClick={() => {
              triggerHaptic('light');
              if (activeDoctor) {
                setProdForm((f) => ({ ...f, doctorId: activeDoctor.id }));
              }
              setIsAddProductionOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            ثبت کارکرد
          </button>
          <button
            type="button"
            data-testid="doctor-share-print-btn"
            onClick={handlePrintDoctorSettlement}
            className="flex items-center gap-1.5 px-3 py-2 bg-indigo-50 dark:bg-indigo-900/30 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold whitespace-nowrap"
          >
            <Printer className="w-3.5 h-3.5" />
            چاپ صورت‌حساب
          </button>
          <button
            onClick={() => {
              triggerHaptic('light');
              if (activeDoctor) {
                setPayoutForm((f) => ({ ...f, doctorId: activeDoctor.id }));
              }
              setIsAddPayoutOpen(true);
            }}
            className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold whitespace-nowrap"
          >
            <Wallet className="w-3.5 h-3.5" />
            تسویه پزشک
          </button>
        </div>
      </div>

      {/* Active Doctor Formula Configurator */}
      {activeDoctor && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 p-4 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div>
              <h4 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                {activeDoctor.name}
                <span className="text-xs font-normal text-slate-500">· {activeDoctor.specialty}</span>
              </h4>
              <p className="text-xs text-teal-700 dark:text-teal-400 mt-0.5 font-medium">
                مدل محاسبه فعلی: {getShareModelLabel(activeDoctor.shareModel, activeDoctor.sharePercent, activeDoctor.deductLabCost)}
                {activeDoctor.shareModel === 'FIXED_PER_PROCEDURE' && activeDoctor.defaultFixedFee
                  ? ` (${toPersianDigits(activeDoctor.defaultFixedFee.toLocaleString())} تومان پیش‌فرض)`
                  : ''}
              </p>
            </div>
            {!isConfigOpen && (
              <button
                onClick={() => setIsConfigOpen(true)}
                className="text-xs font-bold text-teal-600 hover:underline"
              >
                ویرایش مدل سهم‌بندی
              </button>
            )}
          </div>

          {isConfigOpen && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-700/60 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">مدل محاسبه</label>
                <select
                  value={activeDoctor.shareModel}
                  onChange={(e) => {
                    const model = e.target.value as DoctorShareModel;
                    updateDoctorProfile(activeDoctor.id, {
                      shareModel: model,
                      ...(model === 'NET_AFTER_LAB_HALF' ? { sharePercent: 50, deductLabCost: true } : {}),
                    });
                    triggerHaptic('light');
                  }}
                  className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-bold"
                >
                  <option value="NET_AFTER_LAB_HALF">(کل کارکرد − لابراتوار) ÷ ۲</option>
                  <option value="PERCENTAGE">درصد اختصاصی از کارکرد</option>
                  <option value="FIXED_PER_PROCEDURE">دستمزد ثابت هر درمان/جراحی</option>
                </select>
              </div>

              {activeDoctor.shareModel !== 'FIXED_PER_PROCEDURE' ? (
                <>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      درصد سهم پزشک ({toPersianDigits(activeDoctor.sharePercent)}٪)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={activeDoctor.sharePercent}
                      onChange={(e) =>
                        updateDoctorProfile(activeDoctor.id, {
                          sharePercent: Math.max(0, Math.min(100, Number(e.target.value) || 0)),
                        })
                      }
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-left"
                      dir="ltr"
                    />
                  </div>
                  <div className="flex items-end">
                    <label className="flex items-center gap-2 p-2.5 w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl cursor-pointer text-xs font-bold">
                      <input
                        type="checkbox"
                        checked={activeDoctor.deductLabCost}
                        onChange={(e) =>
                          updateDoctorProfile(activeDoctor.id, { deductLabCost: e.target.checked })
                        }
                        className="w-4 h-4 text-teal-600 rounded"
                      />
                      کسر هزینه لابراتوار پیش از درصد
                    </label>
                  </div>
                </>
              ) : (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                    دستمزد ثابت پیش‌فرض هر جراحی/درمان (تومان)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={activeDoctor.defaultFixedFee ? activeDoctor.defaultFixedFee.toLocaleString() : ''}
                    onChange={(e) =>
                      updateDoctorProfile(activeDoctor.id, {
                        defaultFixedFee: parseNumericInput(e.target.value),
                      })
                    }
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-left"
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">کل کارکرد انجام‌شده</p>
          <p className="text-base sm:text-lg font-bold text-slate-900 dark:text-white mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(summary.grossProduction.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {toPersianDigits(visibleRecords.length)} مورد درمان ثبت‌شده
          </p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">هزینه لابراتوار کسرشده</p>
          <p className="text-base sm:text-lg font-bold text-amber-700 dark:text-amber-400 mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(summary.totalLabCost.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">کسر از مبنای کارکرد</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-teal-200 dark:border-teal-800/70">
          <p className="text-[11px] font-bold text-teal-700 dark:text-teal-400">سهم قطعی پزشک (از کارکرد)</p>
          <p className="text-base sm:text-lg font-black text-teal-700 dark:text-teal-300 mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(summary.totalDoctorShare.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1">مستقل از بدهی بیماران</p>
        </div>

        <div className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-200/80 dark:border-slate-700/70">
          <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">مانده قابل پرداخت به پزشک</p>
          <p className="text-base sm:text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums" dir="ltr">
            {toPersianDigits(summary.remainingPayableToDoctor.toLocaleString())}
            <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
          </p>
          <p className="text-[11px] text-slate-500 mt-1 tabular-nums">
            پرداخت‌شده: {toPersianDigits(summary.totalPaidToDoctor.toLocaleString())} تومان
          </p>
        </div>
      </div>

      {/* Production Breakdown List */}
      <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
          <h3 className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Calculator className="w-4 h-4 text-teal-600" />
            ریز کارکرد و سهم پزشکان
          </h3>
          <span className="text-xs text-slate-500">
            سهم کلینیک: <strong className="tabular-nums">{toPersianDigits(summary.clinicNetShare.toLocaleString())}</strong> تومان
          </span>
        </div>

        {visibleRecords.length === 0 ? (
          <div className="p-8 text-center text-slate-500 text-xs">
            هنوز کارکردی برای این پزشک ثبت نشده است.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
            {visibleRecords.map((rec) => {
              const patient = patients.find((p) => p.id === rec.patientId);
              const doctor = doctors.find((d) => d.id === rec.doctorId);
              const pLedger = getPatientFinancialSummary(
                rec.patientId,
                treatmentRecords,
                financeTransactions,
                cheques,
                installmentPlans
              );

              return (
                <div key={rec.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <div className="flex items-center flex-wrap gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">{rec.title}</span>
                      {rec.toothNumber && (
                        <>
                          <span className="text-slate-300">·</span>
                          <span className="font-mono text-xs font-bold text-teal-700 dark:text-teal-400" dir="ltr">
                            دندان {rec.toothNumber}
                          </span>
                        </>
                      )}
                    </div>

                    <div className="flex items-center flex-wrap gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                      <span>بیمار: {patient ? `${patient.firstName} ${patient.lastName}` : 'ناشناس'}</span>
                      <span aria-hidden="true">·</span>
                      <span>پزشک: {doctor?.name || 'نامشخص'}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatJalaliShort(rec.date)}</span>
                    </div>

                    <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px]">
                      <span className="text-slate-600 dark:text-slate-300 tabular-nums">
                        کارکرد: <strong>{toPersianDigits(rec.fee.toLocaleString())}</strong>
                      </span>
                      <span className="text-amber-700 dark:text-amber-400 tabular-nums">
                        لابراتوار: <strong>{toPersianDigits(rec.labCost.toLocaleString())}</strong>
                      </span>
                      {pLedger.remainingDebt > 0 ? (
                        <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                          مانده بدهی بیمار به مطب: {toPersianDigits(pLedger.remainingDebt.toLocaleString())} تومان (بی‌تأثیر در سهم پزشک)
                        </span>
                      ) : (
                        <span className="text-emerald-600 dark:text-emerald-400">حساب بیمار با مطب تسویه است</span>
                      )}
                    </div>
                  </div>

                  <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-700/60">
                    <span className="text-[11px] text-slate-500">سهم خالص پزشک</span>
                    <span className="text-base font-black text-teal-700 dark:text-teal-300 tabular-nums" dir="ltr">
                      {toPersianDigits(rec.calculatedDoctorShare.toLocaleString())}
                      <span className="text-[10px] font-normal text-slate-400 mr-1">تومان</span>
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Payout History */}
      {visiblePayouts.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200/80 dark:border-slate-700/70 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-700/60">
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">تاریخچه پرداخت‌ها و تسویه با پزشکان</h3>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
            {visiblePayouts.map((po) => {
              const doc = doctors.find((d) => d.id === po.doctorId);
              return (
                <div key={po.id} className="px-4 py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center flex-wrap gap-1.5">
                      <p className="text-xs font-bold text-slate-900 dark:text-white">{doc?.name || 'پزشک'}</p>
                      {po.trackingCode && (
                        <span
                          dir="ltr"
                          className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 select-all"
                        >
                          {po.trackingCode}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {formatJalaliShort(po.date)} ·{' '}
                      {po.method === 'TRANSFER' ? 'واریز بانکی' : po.method === 'CASH' ? 'نقدی' : 'چک'}
                      {po.notes ? ` · ${po.notes}` : ''}
                    </p>
                  </div>
                  <span className="text-sm font-bold text-emerald-700 dark:text-emerald-400 tabular-nums" dir="ltr">
                    {toPersianDigits(po.amount.toLocaleString())} تومان
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Add Production Modal */}
      {isAddProductionOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setIsAddProductionOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl shadow-2xl max-h-[92dvh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">ثبت کارکرد درمان و محاسبه سهم پزشک</h3>
                <p className="text-[11px] text-slate-500">سهم پزشک بلافاصله از همین کارکرد محاسبه و ثبت می‌شود</p>
              </div>
              <button onClick={() => setIsAddProductionOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleAddProduction} className="p-5 overflow-y-auto space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">پزشک معالج</label>
                  <select
                    value={prodForm.doctorId}
                    onChange={(e) => setProdForm((f) => ({ ...f, doctorId: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">بیمار</label>
                  <select
                    value={prodForm.patientId}
                    onChange={(e) => setProdForm((f) => ({ ...f, patientId: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  >
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.firstName} {p.lastName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">عنوان درمان</label>
                  <input
                    required
                    type="text"
                    placeholder="مثلاً روکش زیرکونیا / جراحی ایمپلنت"
                    value={prodForm.title}
                    onChange={(e) => setProdForm((f) => ({ ...f, title: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">دندان (پالمر)</label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="UR6"
                    value={prodForm.toothNumber}
                    onChange={(e) => setProdForm((f) => ({ ...f, toothNumber: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-center text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">مبلغ کارکرد (تومان)</label>
                  <input
                    required
                    type="text"
                    dir="ltr"
                    placeholder="10,000,000"
                    value={prodForm.fee ? parseNumericInput(prodForm.fee).toLocaleString() : ''}
                    onChange={(e) => setProdForm((f) => ({ ...f, fee: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-left text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">هزینه لابراتوار (تومان)</label>
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="0"
                    value={prodForm.labCost ? parseNumericInput(prodForm.labCost).toLocaleString() : ''}
                    onChange={(e) => setProdForm((f) => ({ ...f, labCost: e.target.value }))}
                    className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-left text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 space-y-2.5">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">
                  <input
                    type="checkbox"
                    checked={prodForm.useCustomFixedFee}
                    onChange={(e) => setProdForm((f) => ({ ...f, useCustomFixedFee: e.target.checked }))}
                    className="w-4 h-4 text-teal-600 rounded"
                  />
                  ثبت دستمزد ثابت دستی برای این درمان/جراحی
                </label>
                {prodForm.useCustomFixedFee && (
                  <input
                    type="text"
                    dir="ltr"
                    placeholder="مبلغ ثابت دستمزد پزشک (تومان)"
                    value={prodForm.fixedDoctorFee ? parseNumericInput(prodForm.fixedDoctorFee).toLocaleString() : ''}
                    onChange={(e) => setProdForm((f) => ({ ...f, fixedDoctorFee: e.target.value }))}
                    className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-left"
                  />
                )}
              </div>

              {/* Live Calculated Share Preview */}
              <div className="p-3.5 rounded-2xl bg-teal-50 dark:bg-teal-900/25 border border-teal-200 dark:border-teal-800 flex items-center justify-between">
                <span className="text-xs font-bold text-teal-800 dark:text-teal-300">سهم قطعی محاسبه‌شده پزشک:</span>
                <span className="text-base font-black text-teal-700 dark:text-teal-300 tabular-nums" dir="ltr">
                  {toPersianDigits(livePreviewShare.toLocaleString())} تومان
                </span>
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={prodForm.alsoAddPatientDebt}
                  onChange={(e) => setProdForm((f) => ({ ...f, alsoAddPatientDebt: e.target.checked }))}
                  className="w-4 h-4 text-teal-600 rounded"
                />
                ثبت هزینه درمان در حساب بدهی بیمار به مطب (جدا از سهم پزشک)
              </label>

              <button
                type="submit"
                className="w-full py-3.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm rounded-xl transition-colors"
              >
                ثبت کارکرد و اعمال سهم پزشک
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Doctor Payout Modal */}
      {isAddPayoutOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setIsAddPayoutOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">ثبت پرداخت / تسویه به پزشک</h3>
              <button onClick={() => setIsAddPayoutOpen(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddPayout} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">پزشک</label>
                <select
                  value={payoutForm.doctorId}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, doctorId: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">مبلغ پرداختی (تومان)</label>
                <input
                  required
                  type="text"
                  dir="ltr"
                  placeholder="3,500,000"
                  value={payoutForm.amount ? parseNumericInput(payoutForm.amount).toLocaleString() : ''}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, amount: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono font-bold text-left text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">روش پرداخت</label>
                <select
                  value={payoutForm.method}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, method: e.target.value as any }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                >
                  <option value="TRANSFER">واریز بانکی / پایا / ساتنا</option>
                  <option value="CASH">نقدی</option>
                  <option value="CHEQUE">چک</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">توضیحات</label>
                <input
                  type="text"
                  placeholder="مثلاً تسویه کارکرد نیمه اول ماه"
                  value={payoutForm.notes}
                  onChange={(e) => setPayoutForm((f) => ({ ...f, notes: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmittingPayout}
                className="w-full py-3.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm rounded-xl transition-colors"
              >
                {isSubmittingPayout ? 'در حال ثبت تسویه...' : 'ثبت تسویه با پزشک'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add New Doctor Modal */}
      {isAddDoctorOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center bg-slate-900/60 backdrop-blur-sm p-0 sm:p-4"
          onClick={() => setIsAddDoctorOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">افزودن پزشک جدید و مدل سهم‌بندی</h3>
              <button onClick={() => setIsAddDoctorOpen(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateDoctor} className="space-y-3.5">
              <input
                required
                type="text"
                placeholder="نام و نام خانوادگی پزشک"
                value={newDocForm.name}
                onChange={(e) => setNewDocForm((f) => ({ ...f, name: e.target.value }))}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
              <input
                type="text"
                placeholder="تخصص (مثلاً متخصص ارتودنسی)"
                value={newDocForm.specialty}
                onChange={(e) => setNewDocForm((f) => ({ ...f, specialty: e.target.value }))}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              />
              <select
                value={newDocForm.shareModel}
                onChange={(e) => setNewDocForm((f) => ({ ...f, shareModel: e.target.value as DoctorShareModel }))}
                className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white"
              >
                <option value="NET_AFTER_LAB_HALF">(کارکرد − لابراتوار) ÷ ۲</option>
                <option value="PERCENTAGE">درصدی از کارکرد</option>
                <option value="FIXED_PER_PROCEDURE">دستمزد ثابت هر درمان</option>
              </select>
              {newDocForm.shareModel !== 'FIXED_PER_PROCEDURE' ? (
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    min={0}
                    max={100}
                    placeholder="درصد سهم"
                    value={newDocForm.sharePercent}
                    onChange={(e) => setNewDocForm((f) => ({ ...f, sharePercent: Number(e.target.value) || 0 }))}
                    className="px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-left"
                    dir="ltr"
                  />
                  <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={newDocForm.deductLabCost}
                      onChange={(e) => setNewDocForm((f) => ({ ...f, deductLabCost: e.target.checked }))}
                      className="w-4 h-4 text-teal-600 rounded"
                    />
                    کسر لابراتوار
                  </label>
                </div>
              ) : (
                <input
                  type="text"
                  dir="ltr"
                  placeholder="دستمزد ثابت پیش‌فرض (تومان)"
                  value={newDocForm.defaultFixedFee ? parseNumericInput(newDocForm.defaultFixedFee).toLocaleString() : ''}
                  onChange={(e) => setNewDocForm((f) => ({ ...f, defaultFixedFee: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl font-mono text-left"
                />
              )}
              <button
                type="submit"
                className="w-full py-3.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm rounded-xl transition-colors"
              >
                ذخیره پزشک
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

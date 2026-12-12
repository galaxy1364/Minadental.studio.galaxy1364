import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  Wrench,
  Plus,
  Search,
  AlertTriangle,
  Calendar,
  CheckCircle2,
  X,
  Stethoscope,
  Clock,
  ChevronDown,
  ChevronUp,
  BellPlus,
  FlaskConical,
  Printer,
  Sliders,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { formatJalaliShort, parseNumericInput } from '../utils/financeEngine';
import { formatPalmerUnicode, printOfficialClinicReport } from '../utils/exportPrint';
import { ImplantLifecycle } from '../types';
import { PalmerToothBadge } from '../components/PalmerToothBadge';
import { PatientSelectorField } from '../components/PatientSelectorField';

const STAGES: { id: ImplantLifecycle['stage']; label: string }[] = [
  { id: 'SURGERY', label: 'جراحی فیکسچر' },
  { id: 'HEALING', label: 'هیلینگ' },
  { id: 'IMPRESSION', label: 'قالب‌گیری' },
  { id: 'ABUTMENT', label: 'اباتمنت' },
  { id: 'CROWN', label: 'روکش نهایی' },
  { id: 'COMPLETED', label: 'تحویل و تکمیل' },
];

export default function Implants() {
  const {
    implantCases,
    patients,
    doctors,
    labDirectory,
    labOrders,
    addImplantCase,
    updateImplantStage,
    updateImplantCase,
    addCustomReminder,
    addLabOrder,
  } = useAppStore();

  const [searchParams] = useSearchParams();
  const [stageFilter, setStageFilter] = useState<'ALL' | 'SETTINGS' | ImplantLifecycle['stage']>('ALL');
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [isSearchOpen, setIsSearchOpen] = useState(() => Boolean(searchParams.get('q')));
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isSubmittingCase, setIsSubmittingCase] = useState(false);
  const [collapsedCases, setCollapsedCases] = useState<Record<string, boolean>>({});
  const [confirmedReminders, setConfirmedReminders] = useState<Record<string, boolean>>({});
  const [linkedLabOrders, setLinkedLabOrders] = useState<Record<string, string>>({});
  const [protocolSettings, setProtocolSettings] = useState({
    upperJawHealingDays: 90,
    lowerJawHealingDays: 60,
    impressionToCrownDays: 14,
    reminderDaysBefore: 3,
  });

  const submitCaseLockRef = useRef(false);
  const reminderLockRef = useRef<Record<string, boolean>>({});
  const labOrderLockRef = useRef<Record<string, boolean>>({});
  const caseIdemKeyRef = useRef(`imp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const [complicationCase, setComplicationCase] = useState<ImplantLifecycle | null>(null);
  const [complicationText, setComplicationText] = useState('');

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam) {
      setSearchQuery(qParam);
      setIsSearchOpen(true);
    }
  }, [searchParams]);

  const [form, setForm] = useState({
    patientId: patients[0]?.id || '',
    doctorId: doctors[0]?.id || '',
    toothNumber: 'UR6',
    brand: 'Straumann',
    model: 'BLX 4.1 x 10mm',
    stage: 'SURGERY' as ImplantLifecycle['stage'],
    nextDays: '60',
    notes: '',
  });

  const filteredCases = useMemo(() => {
    return implantCases.filter((item) => {
      if (stageFilter !== 'ALL' && stageFilter !== 'SETTINGS' && item.stage !== stageFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const p = patients.find((x) => x.id === item.patientId);
        const pName = p ? `${p.firstName} ${p.lastName}`.toLowerCase() : '';
        return (
          pName.includes(q) ||
          item.brand.toLowerCase().includes(q) ||
          item.toothNumber.toLowerCase().includes(q) ||
          (item.trackingCode || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [implantCases, stageFilter, searchQuery, patients]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitCaseLockRef.current) return;
    if (!form.patientId || !form.toothNumber.trim() || !form.brand.trim()) return;
    submitCaseLockRef.current = true;
    setIsSubmittingCase(true);
    try {
      triggerHaptic('success');
      const nextDays = Math.max(1, parseNumericInput(form.nextDays) || 60);
      await addImplantCase({
        patientId: form.patientId,
        doctorId: form.doctorId || doctors[0]?.id,
        toothNumber: form.toothNumber.trim().toUpperCase(),
        brand: form.brand.trim(),
        model: form.model.trim() || undefined,
        stage: form.stage,
        surgeryDate: new Date().toISOString(),
        nextStageDate: new Date(Date.now() + nextDays * 86400000).toISOString(),
        notes: form.notes.trim() || undefined,
        idempotencyKey: caseIdemKeyRef.current,
      });
      caseIdemKeyRef.current = `imp-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setIsAddModalOpen(false);
      setForm((prev) => ({ ...prev, notes: '' }));
    } finally {
      submitCaseLockRef.current = false;
      setIsSubmittingCase(false);
    }
  };

  const handleScheduleStageReminder = async (imp: ImplantLifecycle) => {
    if (reminderLockRef.current[imp.id]) return;
    reminderLockRef.current[imp.id] = true;
    try {
      triggerHaptic('success');
      const patient = patients.find((p) => p.id === imp.patientId);
      const pName = patient ? `${patient.firstName} ${patient.lastName}` : 'بیمار';
      const stLabel = STAGES.find((s) => s.id === imp.stage)?.label || imp.stage;
      const dueDate = imp.nextStageDate || new Date(Date.now() + 14 * 86400000).toISOString();
      setConfirmedReminders((prev) => ({ ...prev, [imp.id]: true }));
      await addCustomReminder({
        title: `یادآوری مرحله ایمپلنت (${stLabel}) — ${pName} • دندان ${imp.toothNumber}`,
        description: `برند ${imp.brand} ${imp.model || ''} | کد کیس: ${imp.trackingCode || imp.id}`,
        dueDate,
        category: 'FOLLOW_UP',
        patientId: imp.patientId,
        daysBefore: protocolSettings.reminderDaysBefore,
        priority: 'HIGH',
      });
    } finally {
      reminderLockRef.current[imp.id] = false;
    }
  };

  const handleCreateLinkedLabOrder = async (imp: ImplantLifecycle) => {
    if (labOrderLockRef.current[imp.id]) return;
    labOrderLockRef.current[imp.id] = true;
    try {
      triggerHaptic('success');
      const defaultLab = labDirectory[0];
      const nowIso = new Date().toISOString();
      const expectedIso = new Date(Date.now() + protocolSettings.impressionToCrownDays * 86400000).toISOString();
      const created = await addLabOrder({
        patientId: imp.patientId,
        doctorId: imp.doctorId || doctors[0]?.id || '',
        toothNumber: imp.toothNumber,
        labName: defaultLab?.name || 'لابراتوار نجداکی (Najdaki)',
        labPhone: defaultLab?.phone || '02122334455',
        type: 'FIXED',
        sentDate: nowIso,
        expectedDate: expectedIso,
        cost: 3800000,
        status: 'SENT',
        notes: `سفارش روکش ایمپلنت ${imp.brand} (${imp.model || 'فیکسچر'}) — کیس ${imp.trackingCode || imp.id}`,
        idempotencyKey: `imp-lab-${imp.id}`,
      });
      setLinkedLabOrders((prev) => ({ ...prev, [imp.id]: created.trackingCode || created.id }));
    } finally {
      labOrderLockRef.current[imp.id] = false;
    }
  };

  const handlePrintImplantReport = () => {
    triggerHaptic('light');
    printOfficialClinicReport({
      title: 'گزارش رسمی پرونده‌های ایمپلنت و خط روند جراحی تا پروتز',
      subtitle: `کل کیس‌های ثبت‌شده: ${toPersianDigits(implantCases.length)}`,
      summaryItems: [
        { label: 'کل کیس‌های ایمپلنت', value: `${toPersianDigits(implantCases.length)} کیس`, accent: 'teal' },
        {
          label: 'در مرحله جراحی/هیلینگ',
          value: `${toPersianDigits(implantCases.filter((x) => x.stage === 'SURGERY' || x.stage === 'HEALING').length)} کیس`,
          accent: 'amber',
        },
        {
          label: 'تحویل و تکمیل شده',
          value: `${toPersianDigits(implantCases.filter((x) => x.stage === 'COMPLETED').length)} کیس`,
          accent: 'emerald',
        },
      ],
      sections: [
        {
          heading: 'فهرست پرونده‌های ایمپلنت',
          columns: ['کد پیگیری', 'بیمار', 'دندان', 'برند / مدل', 'جراح', 'مرحله فعلی', 'تاریخ جراحی', 'موعد مرحله بعد'],
          rows: implantCases.map((imp) => {
            const p = patients.find((x) => x.id === imp.patientId);
            const d = doctors.find((x) => x.id === imp.doctorId);
            const stLabel = STAGES.find((s) => s.id === imp.stage)?.label || imp.stage;
            return [
              imp.trackingCode || imp.id,
              p ? `${p.firstName} ${p.lastName}` : '—',
              formatPalmerUnicode(imp.toothNumber),
              `${imp.brand}${imp.model ? ` (${imp.model})` : ''}`,
              d?.name || '—',
              stLabel,
              imp.surgeryDate ? formatJalaliShort(imp.surgeryDate) : '—',
              imp.nextStageDate ? formatJalaliShort(imp.nextStageDate) : '—',
            ];
          }),
        },
      ],
    });
  };

  const handleSaveComplication = (e: React.FormEvent) => {
    e.preventDefault();
    if (!complicationCase) return;
    triggerHaptic('medium');
    updateImplantCase(complicationCase.id, {
      complication: complicationText.trim() || undefined,
    });
    setComplicationCase(null);
    setComplicationText('');
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-6xl mx-auto" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-300 flex items-center justify-center">
              <Wrench className="w-5 h-5" />
            </div>
            چرخه درمان ایمپلنت
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            پیگیری مرحله‌به‌مرحله جراحی تا تحویل روکش، سفارش یک‌کلیکی لابراتوار و یادآوری هوشمند مراجعات
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsSearchOpen((v) => !v)}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              triggerHaptic('light');
              setIsAddModalOpen(true);
            }}
            className="flex items-center gap-2 bg-sky-600 hover:bg-sky-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-sky-600/20"
          >
            <Plus className="w-4 h-4" />
            ثبت کیس جدید ایمپلنت
          </button>
        </div>
      </div>

      {/* Stage Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          onClick={() => setStageFilter('ALL')}
          className={cn(
            'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border',
            stageFilter === 'ALL'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          )}
        >
          همه کیس‌ها ({toPersianDigits(implantCases.length)})
        </button>
        {STAGES.map((st) => (
          <button
            key={st.id}
            onClick={() => setStageFilter(st.id)}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border',
              stageFilter === st.id
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {st.label}
          </button>
        ))}
        <button
          data-testid="implant-tab-settings"
          onClick={() => setStageFilter('SETTINGS')}
          className={cn(
            'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border',
            stageFilter === 'SETTINGS'
              ? 'bg-sky-600 text-white border-sky-600'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          )}
        >
          پروتکل و تنظیمات یادآوری
        </button>
      </div>

      {isSearchOpen && (
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی بیمار، کد پیگیری (IMP-)، برند ایمپلنت یا شماره دندان..."
            className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-sky-500"
          />
        </div>
      )}

      {stageFilter === 'SETTINGS' ? (
        <div
          data-testid="implant-protocol-settings-panel"
          className="bg-white dark:bg-slate-800 rounded-3xl p-5 border border-slate-100 dark:border-slate-700 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/40 text-sky-600 flex items-center justify-center">
                <Sliders className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  پروتکل زمان‌بندی مراحل ایمپلنت و یادآوری هوشمند
                </h2>
                <p className="text-xs text-slate-500">
                  تنظیم فواصل استاندارد استئواینتگریشن (جوش خوردن فیکسچر)، قالب‌گیری و یادآوری خودکار بیمار
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="implant-print-report-btn"
              onClick={handlePrintImplantReport}
              className="px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" /> چاپ رسمی گزارش ایمپلنت (A4)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                هیلینگ فک بالا (روز)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={protocolSettings.upperJawHealingDays}
                onChange={(e) =>
                  setProtocolSettings((p) => ({ ...p, upperJawHealingDays: Math.max(14, parseNumericInput(e.target.value) || 90) }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-center"
              />
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                هیلینگ فک پایین (روز)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={protocolSettings.lowerJawHealingDays}
                onChange={(e) =>
                  setProtocolSettings((p) => ({ ...p, lowerJawHealingDays: Math.max(14, parseNumericInput(e.target.value) || 60) }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-center"
              />
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                فاصله قالب‌گیری تا روکش (روز)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={protocolSettings.impressionToCrownDays}
                onChange={(e) =>
                  setProtocolSettings((p) => ({ ...p, impressionToCrownDays: Math.max(3, parseNumericInput(e.target.value) || 14) }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-center"
              />
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                یادآوری پیش از موعد (روز قبل)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={protocolSettings.reminderDaysBefore}
                onChange={(e) =>
                  setProtocolSettings((p) => ({ ...p, reminderDaysBefore: Math.max(1, parseNumericInput(e.target.value) || 3) }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-center"
              />
            </div>
          </div>
        </div>
      ) : (
        /* Implant Cards */
        <div className="space-y-4">
          {filteredCases.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-10 text-center border border-dashed border-slate-200 dark:border-slate-700">
              <Wrench className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">کیس ایمپلنتی در این مرحله وجود ندارد</p>
            </div>
          ) : (
            filteredCases.map((imp) => {
              const patient = patients.find((p) => p.id === imp.patientId);
              const doctor = doctors.find((d) => d.id === imp.doctorId);
              const currentStageIdx = Math.max(0, STAGES.findIndex((s) => s.id === imp.stage));
              const stageStepNumber = currentStageIdx + 1;
              const progressPercent = Math.round((stageStepNumber / STAGES.length) * 100);
              const isCollapsed = Boolean(collapsedCases[imp.id]);
              const existingLinkedLab =
                linkedLabOrders[imp.id] ||
                labOrders.find((l) => l.patientId === imp.patientId && l.toothNumber === imp.toothNumber)?.trackingCode;

              return (
                <div
                  key={imp.id}
                  data-testid={`implant-card-${imp.id}`}
                  className="bg-white dark:bg-slate-800 rounded-3xl p-5 border border-slate-100 dark:border-slate-700 shadow-sm space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-base text-slate-900 dark:text-white">
                          {patient ? `${patient.firstName} ${patient.lastName}` : 'بیمار نامشخص'}
                        </h3>
                        <PalmerToothBadge toothCode={imp.toothNumber} />
                        <span className="px-2.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold">
                          {imp.brand} {imp.model ? `• ${imp.model}` : ''}
                        </span>
                        {imp.trackingCode && (
                          <span
                            dir="ltr"
                            className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 select-all"
                          >
                            {imp.trackingCode}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {confirmedReminders[imp.id] ? (
                        <span
                          data-testid={`implant-reminder-confirmed-${imp.id}`}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> یادآوری ثبت شد
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid={`implant-schedule-reminder-btn-${imp.id}`}
                          onClick={() => handleScheduleStageReminder(imp)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800 text-[11px] font-bold flex items-center gap-1 hover:bg-amber-100"
                        >
                          <BellPlus className="w-3.5 h-3.5" /> یادآوری مرحله بعد
                        </button>
                      )}

                      {existingLinkedLab ? (
                        <span
                          data-testid={`implant-lab-order-linked-${imp.id}`}
                          className="px-2.5 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[11px] font-bold flex items-center gap-1"
                        >
                          <FlaskConical className="w-3.5 h-3.5" /> سفارش لابراتوار: {existingLinkedLab}
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid={`implant-create-lab-order-btn-${imp.id}`}
                          onClick={() => handleCreateLinkedLabOrder(imp)}
                          className="px-2.5 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 border border-violet-200/70 dark:border-violet-800 text-[11px] font-bold flex items-center gap-1 hover:bg-violet-100"
                        >
                          <FlaskConical className="w-3.5 h-3.5" /> ثبت سفارش روکش در لابراتوار
                        </button>
                      )}

                      <button
                        onClick={() => {
                          setComplicationCase(imp);
                          setComplicationText(imp.complication || '');
                        }}
                        className={cn(
                          'px-3 py-1.5 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors',
                          imp.complication
                            ? 'bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300'
                            : 'bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-red-50 hover:text-red-600'
                        )}
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        {imp.complication ? 'ویرایش عارضه' : 'ثبت عارضه'}
                      </button>

                      <button
                        type="button"
                        data-testid={`implant-card-collapse-btn-${imp.id}`}
                        onClick={() => {
                          triggerHaptic('light');
                          setCollapsedCases((prev) => ({ ...prev, [imp.id]: !prev[imp.id] }));
                        }}
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                        title={isCollapsed ? 'باز کردن جزئیات کیس' : 'جمع کردن کارت'}
                      >
                        {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Stage Progress Bar */}
                  <div data-testid={`implant-progress-bar-${imp.id}`} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      <span>
                        پیشرفت خط روند ایمپلنت: مرحله {toPersianDigits(stageStepNumber)} از {toPersianDigits(STAGES.length)} (
                        {STAGES[currentStageIdx]?.label})
                      </span>
                      <span className="text-sky-600 dark:text-sky-400">{toPersianDigits(progressPercent)}٪</span>
                    </div>
                    <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-l from-sky-500 to-teal-500 rounded-full transition-all duration-300"
                        style={{ width: `${progressPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* 6-Stage Interactive Stepper */}
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                    {STAGES.map((st, idx) => {
                      const isDone = idx <= currentStageIdx;
                      const isCurrent = idx === currentStageIdx;
                      return (
                        <button
                          key={st.id}
                          onClick={() => {
                            triggerHaptic('light');
                            const nextDate =
                              st.id === 'COMPLETED'
                                ? undefined
                                : new Date(Date.now() + 21 * 86400000).toISOString();
                            updateImplantStage(imp.id, st.id, nextDate);
                          }}
                          className={cn(
                            'p-2.5 rounded-2xl text-center transition-all border text-[11px] font-bold flex flex-col items-center gap-1',
                            isCurrent
                              ? 'bg-sky-600 text-white border-sky-600 shadow-md shadow-sky-600/20'
                              : isDone
                                ? 'bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800'
                                : 'bg-slate-50 dark:bg-slate-900/50 text-slate-400 border-slate-200 dark:border-slate-700 hover:border-sky-300'
                          )}
                        >
                          <CheckCircle2 className={cn('w-4 h-4', isDone ? 'opacity-100' : 'opacity-30')} />
                          <span>{st.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Collapsible Details Section */}
                  {!isCollapsed && (
                    <div
                      data-testid={`implant-card-details-${imp.id}`}
                      className="pt-2 border-t border-slate-100 dark:border-slate-700/70 space-y-2"
                    >
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500">
                        {doctor && (
                          <span className="flex items-center gap-1">
                            <Stethoscope className="w-3.5 h-3.5" /> {doctor.name}
                          </span>
                        )}
                        {imp.surgeryDate && (
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5" /> جراحی: {formatJalaliShort(imp.surgeryDate)}
                          </span>
                        )}
                        {imp.nextStageDate && imp.stage !== 'COMPLETED' && (
                          <span className="flex items-center gap-1 font-bold text-amber-600 dark:text-amber-400">
                            <Clock className="w-3.5 h-3.5" /> موعد مرحله بعد: {formatJalaliShort(imp.nextStageDate)}
                          </span>
                        )}
                      </div>

                      {imp.notes && (
                        <p className="text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 px-3 py-2 rounded-xl">
                          {imp.notes}
                        </p>
                      )}

                      {imp.complication && (
                        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800/50 text-xs text-red-700 dark:text-red-300 font-bold flex items-start gap-2">
                          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                          <div>
                            <span className="block text-[11px] opacity-80">عارضه / نکته بالینی ثبت‌شده:</span>
                            <span>{imp.complication}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Add Case Modal */}
      {isAddModalOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsAddModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-base text-slate-900 dark:text-white">ثبت پرونده جدید ایمپلنت</h3>
              <button onClick={() => setIsAddModalOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3.5">
              <PatientSelectorField
                label="بیمار"
                accent="cyan"
                testId="implant-patient-selector"
                value={form.patientId}
                onChange={(id) => setForm((p) => ({ ...p, patientId: id }))}
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">جراح</label>
                  <select
                    value={form.doctorId}
                    onChange={(e) => setForm((p) => ({ ...p, doctorId: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">دندان (پالمر)</label>
                  <input
                    required
                    type="text"
                    value={form.toothNumber}
                    onChange={(e) => setForm((p) => ({ ...p, toothNumber: e.target.value }))}
                    dir="ltr"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">برند فیکسچر</label>
                  <input
                    required
                    type="text"
                    value={form.brand}
                    onChange={(e) => setForm((p) => ({ ...p, brand: e.target.value }))}
                    placeholder="Straumann / Osstem / Dio"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">سایز / مدل</label>
                  <input
                    type="text"
                    value={form.model}
                    onChange={(e) => setForm((p) => ({ ...p, model: e.target.value }))}
                    placeholder="BLX 4.1 x 10mm"
                    dir="ltr"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">مرحله فعلی</label>
                  <select
                    value={form.stage}
                    onChange={(e) => setForm((p) => ({ ...p, stage: e.target.value as any }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    {STAGES.map((st) => (
                      <option key={st.id} value={st.id}>{st.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">یادآوری مرحله بعد (روز)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={form.nextDays}
                    onChange={(e) => setForm((p) => ({ ...p, nextDays: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-center"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={isSubmittingCase}
                className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-sky-600/20"
              >
                {isSubmittingCase ? 'در حال ثبت کیس...' : 'ثبت کیس ایمپلنت'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Complication Modal */}
      {complicationCase && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setComplicationCase(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-sm rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-base text-slate-900 dark:text-white">ثبت عارضه / یادداشت بالینی</h3>
              <button onClick={() => setComplicationCase(null)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveComplication} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3">
              <textarea
                rows={4}
                value={complicationText}
                onChange={(e) => setComplicationText(e.target.value)}
                placeholder="مثال: تورم خفیف لثه، تجویز آنتی‌بیوتیک و معاینه مجدد ۵ روز بعد..."
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-red-500"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    updateImplantCase(complicationCase.id, { complication: undefined });
                    setComplicationCase(null);
                  }}
                  className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold"
                >
                  پاک کردن
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs"
                >
                  ثبت در پرونده ایمپلنت
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

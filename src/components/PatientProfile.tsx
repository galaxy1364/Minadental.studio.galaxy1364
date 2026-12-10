import React, { useState, useMemo } from 'react';
import {
  X,
  Phone,
  Activity,
  PlayCircle,
  Edit3,
  Printer,
  Pill,
  FlaskConical,
  Wrench,
  CreditCard,
  Image as ImageIcon,
  Shield,
  Lock,
  Stethoscope,
  Mic,
  Sparkles,
  MapPin,
  FileText,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { Patient, Appointment, LabOrder, ImplantLifecycle } from '../types';
import { useAppStore } from '../store';
import { SessionModal } from './SessionModal';
import { PatientTimeline } from './PatientTimeline';
import { formatJalaliShort, getPatientFinancialSummary } from '../utils/financeEngine';
import { printClinicDocument } from '../utils/exportPrint';
import { parsePersianPatientVoiceTranscript, startPersianSpeechRecognition } from '../utils/voiceIntakeParser';

interface Props {
  patient: Patient;
  appointments: Appointment[];
  onClose: () => void;
}

type ProfileTab = 'TIMELINE' | 'FINANCE' | 'LAB_IMPLANT' | 'IMAGES';

const IMPLANT_STAGE_LABELS: Record<ImplantLifecycle['stage'], string> = {
  SURGERY: 'جراحی فیکسچر',
  HEALING: 'هیلینگ',
  IMPRESSION: 'قالب‌گیری',
  ABUTMENT: 'اباتمنت',
  CROWN: 'روکش نهایی',
  COMPLETED: 'تحویل و تکمیل',
};

const LAB_STATUS_LABELS: Record<LabOrder['status'], string> = {
  SENT: 'ارسال شده',
  DELAYED: 'دارای تأخیر',
  RECEIVED: 'دریافت از لابراتوار',
  QC: 'کنترل کیفیت (QC)',
  REWORK: 'عودت جهت اصلاح',
  DELIVERED: 'تحویل به بیمار',
};

export function PatientProfile({ patient, appointments, onClose }: Props) {
  const {
    patients,
    treatmentRecords,
    financeTransactions,
    cheques,
    installmentPlans,
    labOrders,
    implantCases,
    patientImages,
    insurances,
    doctors,
    canViewFinance,
    updatePatient,
    updateLabOrderStatus,
    updateImplantStage,
  } = useAppStore();

  const livePatient = patients.find((p) => p.id === patient.id) || patient;

  const [activeTab, setActiveTab] = useState<ProfileTab>('TIMELINE');
  const [selectedSessionAppointmentId, setSelectedSessionAppointmentId] = useState<string | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isRxOpen, setIsRxOpen] = useState(false);
  const [rxText, setRxText] = useState(
    'کپسول آموکسی‌سیلین ۵۰۰ میلی‌گرم — هر ۸ ساعت یک عدد (۲۱ عدد)\nقرص ایبوپروفن ۴۰۰ میلی‌گرم — در صورت درد هر ۸ ساعت (۱۰ عدد)\nدهانشویه کلرهگزیدین ۰.۱۲٪ — روزی دو بار به مدت یک هفته'
  );

  const [editForm, setEditForm] = useState({
    firstName: livePatient.firstName,
    lastName: livePatient.lastName,
    mobile: livePatient.mobile,
    secondaryPhone: livePatient.secondaryPhone || '',
    fileNumber: livePatient.fileNumber,
    nationalId: livePatient.nationalId || '',
    address: livePatient.address || '',
    medications: livePatient.medications || '',
    allergies: livePatient.allergies || '',
    medicalHistory: typeof livePatient.medicalHistory === 'string' ? livePatient.medicalHistory : '',
    notes: livePatient.notes || '',
    insuranceId: livePatient.insuranceId || '',
    diabetic: Boolean(livePatient.diabetic),
    bloodPressure: Boolean(livePatient.bloodPressure),
  });

  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceStatusMsg, setVoiceStatusMsg] = useState<string | null>(null);

  const applyVoiceTranscriptToEditForm = (rawText: string) => {
    const parsed = parsePersianPatientVoiceTranscript(rawText);
    setEditForm((prev) => ({
      ...prev,
      fileNumber: parsed.fileNumber || prev.fileNumber,
      firstName: parsed.firstName || prev.firstName,
      lastName: parsed.lastName || prev.lastName,
      nationalId: parsed.nationalId || prev.nationalId,
      mobile: parsed.mobile || prev.mobile,
      secondaryPhone: parsed.secondaryPhone || prev.secondaryPhone,
      address: parsed.address || prev.address,
      medications: parsed.medications || prev.medications,
      allergies: parsed.allergies || prev.allergies,
      medicalHistory: parsed.medicalHistory || prev.medicalHistory,
      notes: parsed.notes || prev.notes,
      diabetic: parsed.diabetic !== undefined ? parsed.diabetic : prev.diabetic,
      bloodPressure: parsed.bloodPressure !== undefined ? parsed.bloodPressure : prev.bloodPressure,
    }));
    setVoiceStatusMsg('فیلدهای شناسایی‌شده با هوش مصنوعی در فرم قرار گرفتند. لطفاً بررسی و ذخیره کنید.');
  };

  const handleStartLiveVoiceIntake = (targetField?: 'address' | 'full') => {
    triggerHaptic('light');
    setIsListeningVoice(true);
    setVoiceStatusMsg('در حال گوش دادن به صدای شما (فارسی)...');
    startPersianSpeechRecognition({
      onResult: (spoken) => {
        if (targetField === 'address') {
          const extracted = parsePersianPatientVoiceTranscript(spoken);
          setEditForm((prev) => ({
            ...prev,
            address: extracted.address || spoken,
          }));
          setVoiceStatusMsg('آدرس صوتی با موفقیت تبدیل و درج شد.');
        } else {
          setVoiceTranscript(spoken);
          applyVoiceTranscriptToEditForm(spoken);
        }
      },
      onError: (msg) => {
        setVoiceStatusMsg(msg);
      },
      onEnd: () => {
        setIsListeningVoice(false);
      },
    });
  };

  const patientAppointments = useMemo(
    () =>
      appointments
        .filter((a) => a.patientId === livePatient.id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [appointments, livePatient.id]
  );

  const patientTreatments = useMemo(
    () =>
      treatmentRecords
        .filter((t) => t.patientId === livePatient.id)
        .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [treatmentRecords, livePatient.id]
  );

  const finSummary = useMemo(
    () =>
      getPatientFinancialSummary(
        livePatient.id,
        treatmentRecords,
        financeTransactions,
        cheques,
        installmentPlans
      ),
    [livePatient.id, treatmentRecords, financeTransactions, cheques, installmentPlans]
  );

  const patientCheques = cheques.filter((c) => c.patientId === livePatient.id);
  const patientPlans = installmentPlans.filter((p) => p.patientId === livePatient.id);
  const patientLabs = labOrders.filter((l) => l.patientId === livePatient.id);
  const patientImplants = implantCases.filter((i) => i.patientId === livePatient.id);
  const images = patientImages.filter((img) => img.patientId === livePatient.id);
  const insurance = insurances.find((ins) => ins.id === livePatient.insuranceId);

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic('success');
    updatePatient(livePatient.id, {
      firstName: editForm.firstName.trim() || livePatient.firstName,
      lastName: editForm.lastName.trim() || livePatient.lastName,
      mobile: editForm.mobile.trim() || livePatient.mobile,
      secondaryPhone: editForm.secondaryPhone.trim() || undefined,
      fileNumber: editForm.fileNumber.trim() || livePatient.fileNumber,
      nationalId: editForm.nationalId.trim() || undefined,
      address: editForm.address.trim() || undefined,
      medications: editForm.medications.trim() || undefined,
      allergies: editForm.allergies.trim() || undefined,
      medicalHistory: editForm.medicalHistory.trim() || undefined,
      notes: editForm.notes.trim() || undefined,
      insuranceId: editForm.insuranceId || undefined,
      diabetic: editForm.diabetic,
      bloodPressure: editForm.bloodPressure,
    });
    setIsEditOpen(false);
  };

  const handlePrintBillingStatement = () => {
    if (!canViewFinance) return;
    triggerHaptic('light');
    printClinicDocument({
      title: 'صورت‌حساب و رسید پرداخت بیمار',
      subtitle: insurance ? `بیمه پایه/تکمیلی: ${insurance.name}` : undefined,
      patientName: `${patient.firstName} ${patient.lastName}`,
      fileNumber: patient.fileNumber,
      mobile: patient.mobile,
      lines: [
        ...patientTreatments.map((t) => ({
          label: `${t.title}${t.toothNumber ? ` (دندان ${t.toothNumber})` : ''}${t.trackingCode ? ` [${t.trackingCode}]` : ''} — ${formatJalaliShort(t.date)}`,
          value: `${toPersianDigits(Math.max(0, t.fee - (t.discount || 0)).toLocaleString())} تومان`,
        })),
        { label: 'جمع کل هزینه درمان‌ها', value: `${toPersianDigits(finSummary.totalBilled.toLocaleString())} تومان` },
        { label: 'جمع پرداختی‌های وصول‌شده', value: `${toPersianDigits(finSummary.totalPaid.toLocaleString())} تومان` },
        { label: 'مانده بدهی فعلی بیمار', value: `${toPersianDigits(finSummary.remainingDebt.toLocaleString())} تومان` },
      ],
    });
  };

  const handlePrintPrescription = () => {
    triggerHaptic('light');
    const lines = rxText
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean)
      .map((line, idx) => ({ label: `دارو ${toPersianDigits(idx + 1)}`, value: line }));
    printClinicDocument({
      title: 'نسخه دارویی دندانپزشکی',
      subtitle: 'کلینیک دندانپزشکی مینادنتال',
      patientName: `${patient.firstName} ${patient.lastName}`,
      fileNumber: patient.fileNumber,
      mobile: patient.mobile,
      lines: lines.length > 0 ? lines : [{ label: 'تجویز', value: 'دارویی وارد نشده است' }],
      footerNote: 'مهر و امضای پزشک معالج — نظام پزشکی',
    });
    setIsRxOpen(false);
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex flex-col h-[100dvh] max-h-[100dvh] bg-gray-50 dark:bg-gray-900 animate-in slide-in-from-bottom-full duration-300 overflow-hidden"
      dir="rtl"
    >
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 px-4 py-3.5 flex flex-wrap items-center justify-between gap-2 shadow-sm z-10 shrink-0 sticky top-0 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-3">
          <button
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            className="p-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-gray-700 dark:text-gray-300" />
          </button>
          <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-teal-700 text-white rounded-xl flex items-center justify-center font-bold text-lg">
            {patient.firstName[0]}
          </div>
          <div>
            <h2 className="font-bold text-gray-900 dark:text-white leading-tight">
              {patient.firstName} {patient.lastName}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              پرونده: {toPersianDigits(patient.fileNumber)} {insurance ? `• ${insurance.name}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setIsEditOpen(true)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1"
          >
            <Edit3 className="w-3.5 h-3.5" /> ویرایش
          </button>
          <button
            onClick={() => setIsRxOpen(true)}
            className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1"
          >
            <Pill className="w-3.5 h-3.5" /> چاپ نسخه
          </button>
          {canViewFinance && (
            <button
              onClick={handlePrintBillingStatement}
              className="px-2.5 py-1.5 rounded-xl bg-teal-600 text-white text-xs font-bold flex items-center gap-1"
            >
              <Printer className="w-3.5 h-3.5" /> چاپ قبض
            </button>
          )}
        </div>
      </div>

      {/* Horizontal Chips */}
      <div className="px-4 py-2 bg-white/80 dark:bg-gray-800/80 border-b border-gray-100 dark:border-gray-700 flex items-center gap-2 overflow-x-auto no-scrollbar shrink-0">
        {[
          { id: 'TIMELINE', label: 'پرونده و تایم‌لاین' },
          {
            id: 'FINANCE',
            label: canViewFinance
              ? `مالی، چک و اقساط (${toPersianDigits(patientCheques.length + patientPlans.length)})`
              : 'مالی (محدود به واحد مالی)',
          },
          {
            id: 'LAB_IMPLANT',
            label: `لابراتوار و ایمپلنت (${toPersianDigits(patientLabs.length + patientImplants.length)})`,
          },
          { id: 'IMAGES', label: `رادیوگرافی و تصاویر (${toPersianDigits(images.length)})` },
        ].map((t) => (
          <button
            key={t.id}
            data-testid={`profile-tab-${t.id}`}
            onClick={() => setActiveTab(t.id as ProfileTab)}
            className={cn(
              'px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition-all',
              activeTab === t.id
                ? 'bg-teal-600 text-white shadow-sm'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-5 min-h-0">
        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <a
            href={`tel:${patient.mobile}`}
            className="bg-white dark:bg-gray-800 p-3.5 rounded-2xl shadow-sm ring-1 ring-gray-900/5"
          >
            <Phone className="w-4 h-4 text-teal-500 mb-1.5" />
            <p className="text-sm font-bold text-gray-900 dark:text-white" dir="ltr">
              {toPersianDigits(patient.mobile)}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">تماس مستقیم</p>
          </a>
          {canViewFinance ? (
            <div
              data-testid="patient-profile-debt-kpi"
              className="bg-white dark:bg-gray-800 p-3.5 rounded-2xl shadow-sm ring-1 ring-gray-900/5"
            >
              <CreditCard className="w-4 h-4 text-rose-500 mb-1.5" />
              <p className="text-sm font-black text-rose-600 dark:text-rose-400 tabular-nums">
                {toPersianDigits(finSummary.remainingDebt.toLocaleString())}{' '}
                <span className="text-[10px] font-normal">تومان</span>
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">مانده بدهی</p>
            </div>
          ) : (
            <div className="bg-white dark:bg-gray-800 p-3.5 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
              <Stethoscope className="w-4 h-4 text-teal-500 mb-1.5" />
              <p className="text-sm font-black text-teal-600 dark:text-teal-400 tabular-nums">
                {toPersianDigits(patientTreatments.length)} <span className="text-[10px] font-normal">مورد</span>
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">درمان‌های ثبت‌شده</p>
            </div>
          )}
          <div className="bg-white dark:bg-gray-800 p-3.5 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
            <Shield className="w-4 h-4 text-indigo-500 mb-1.5" />
            <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
              {insurance ? `${insurance.name} (${toPersianDigits(insurance.coveragePercent)}٪)` : 'آزاد (بدون بیمه)'}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">وضعیت بیمه</p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-3.5 rounded-2xl shadow-sm ring-1 ring-gray-900/5 flex flex-col justify-center gap-1.5">
            <div className="flex items-center gap-2">
              <div className={cn('w-2 h-2 rounded-full', patient.diabetic ? 'bg-red-500' : 'bg-gray-300 dark:bg-gray-600')} />
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                دیابت: {patient.diabetic ? 'دارد' : 'خیر'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div
                className={cn('w-2 h-2 rounded-full', patient.bloodPressure ? 'bg-red-500' : 'bg-gray-300 dark:bg-gray-600')}
              />
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                فشار خون: {patient.bloodPressure ? 'دارد' : 'خیر'}
              </span>
            </div>
          </div>
        </div>

        {/* Live End-to-End Care Pipeline Banner */}
        <div
          data-testid="patient-profile-live-pipeline"
          className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-teal-100 dark:border-teal-900/40 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-teal-600" /> خط روند زنده کارهای بیمار (Live Care Pipeline)
            </h3>
            <span className="text-[10px] font-bold text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-900/30 px-2 py-0.5 rounded-md">
              به‌روزرسانی آنی
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            {/* Latest Treatments Track */}
            <div className="p-3 rounded-xl bg-teal-50/60 dark:bg-teal-900/20 border border-teal-100 dark:border-teal-800/50 space-y-1">
              <span className="text-[10px] font-bold text-teal-700 dark:text-teal-300">
                درمان‌های ثبت‌شده ({toPersianDigits(patientTreatments.length)})
              </span>
              {patientTreatments[0] ? (
                <p className="font-bold text-gray-900 dark:text-white">
                  {patientTreatments[0].title}{' '}
                  {patientTreatments[0].toothNumber ? `• دندان ${patientTreatments[0].toothNumber}` : ''}
                </p>
              ) : (
                <p className="text-gray-500">درمانی ثبت نشده</p>
              )}
            </div>

            {/* Active Lab Track */}
            <div className="p-3 rounded-xl bg-violet-50/60 dark:bg-violet-900/20 border border-violet-100 dark:border-violet-800/50 space-y-1">
              <span className="text-[10px] font-bold text-violet-700 dark:text-violet-300">
                خط روند لابراتوار ({toPersianDigits(patientLabs.length)})
              </span>
              {patientLabs[0] ? (
                <p className="font-bold text-gray-900 dark:text-white">
                  {patientLabs[0].labName} {patientLabs[0].toothNumber ? `(${patientLabs[0].toothNumber})` : ''} —{' '}
                  {LAB_STATUS_LABELS[patientLabs[0].status] || patientLabs[0].status}
                </p>
              ) : (
                <p className="text-gray-500">سفارش فعالی ندارد</p>
              )}
            </div>

            {/* Active Implant Track */}
            <div className="p-3 rounded-xl bg-sky-50/60 dark:bg-sky-900/20 border border-sky-100 dark:border-sky-800/50 space-y-1">
              <span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                خط روند ایمپلنت ({toPersianDigits(patientImplants.length)})
              </span>
              {patientImplants[0] ? (
                <p className="font-bold text-gray-900 dark:text-white">
                  دندان {patientImplants[0].toothNumber} ({patientImplants[0].brand}) — مرحله:{' '}
                  {IMPLANT_STAGE_LABELS[patientImplants[0].stage] || patientImplants[0].stage}
                </p>
              ) : (
                <p className="text-gray-500">کیس ایمپلنتی ندارد</p>
              )}
            </div>
          </div>
        </div>

        {/* Complete Clinical & Demographic Details Card */}
        {(livePatient.nationalId ||
          livePatient.secondaryPhone ||
          livePatient.address ||
          livePatient.medications ||
          livePatient.notes) && (
          <div
            data-testid="patient-profile-demographics-card"
            className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm space-y-2.5 text-xs"
          >
            <h3 className="font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-teal-600" /> مشخصات کامل هویتی، تماس، دارو و آدرس پرونده
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-gray-700 dark:text-gray-300">
              {livePatient.nationalId && (
                <div>
                  <span className="text-gray-500">کد ملی: </span>
                  <strong className="font-mono">{toPersianDigits(livePatient.nationalId)}</strong>
                </div>
              )}
              {livePatient.secondaryPhone && (
                <div>
                  <span className="text-gray-500">شماره تماس دوم: </span>
                  <strong className="font-mono" dir="ltr">
                    {toPersianDigits(livePatient.secondaryPhone)}
                  </strong>
                </div>
              )}
              {livePatient.medications && (
                <div className="sm:col-span-2">
                  <span className="text-gray-500">داروهای مصرفی: </span>
                  <strong>{livePatient.medications}</strong>
                </div>
              )}
              {livePatient.address && (
                <div className="sm:col-span-2 flex items-start gap-1">
                  <MapPin className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                  <span>
                    <span className="text-gray-500">آدرس: </span>
                    <strong>{livePatient.address}</strong>
                  </span>
                </div>
              )}
              {livePatient.notes && (
                <div className="sm:col-span-2">
                  <span className="text-gray-500">توضیحات پرونده: </span>
                  <strong>{livePatient.notes}</strong>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Medical Warning */}
        {(livePatient.allergies || livePatient.medicalHistory || livePatient.medications) && (
          <div className="bg-red-50 dark:bg-red-900/15 p-4 rounded-2xl border border-red-200 dark:border-red-900/40">
            <h3 className="font-bold text-red-700 dark:text-red-400 text-xs mb-2 flex items-center gap-1.5">
              <Activity className="w-4 h-4" /> هشدار پزشکی، داروها و حساسیت‌ها
            </h3>
            {livePatient.allergies && (
              <p className="text-xs text-red-800 dark:text-red-300">
                <strong>آلرژی:</strong> {livePatient.allergies}
              </p>
            )}
            {livePatient.medications && (
              <p className="text-xs text-red-800 dark:text-red-300 mt-1">
                <strong>داروهای مصرفی:</strong> {livePatient.medications}
              </p>
            )}
            {livePatient.medicalHistory && (
              <p className="text-xs text-red-800 dark:text-red-300 mt-1">
                <strong>سابقه پزشکی:</strong>{' '}
                {typeof livePatient.medicalHistory === 'string'
                  ? livePatient.medicalHistory
                  : JSON.stringify(livePatient.medicalHistory)}
              </p>
            )}
          </div>
        )}

        {/* TAB 1: TIMELINE */}
        {activeTab === 'TIMELINE' && (
          <div className="space-y-4">
            {patientAppointments[0] &&
              !['COMPLETED', 'CANCELLED', 'NO_SHOW'].includes(patientAppointments[0].status) && (
                <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm border border-gray-100 dark:border-gray-700 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs text-gray-500">نوبت فعال بیمار</p>
                    <p className="text-sm font-black text-gray-900 dark:text-white mt-0.5">
                      {patientAppointments[0].type} — {formatJalaliShort(patientAppointments[0].date)}
                    </p>
                  </div>
                  <button
                    onClick={() => setSelectedSessionAppointmentId(patientAppointments[0].id)}
                    className="px-3.5 py-2 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5"
                  >
                    <PlayCircle className="w-4 h-4" /> شروع جلسه درمان
                  </button>
                </div>
              )}

            {/* Complete Recorded Treatments List on Patient Card */}
            {patientTreatments.length > 0 && (
              <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm border border-gray-100 dark:border-gray-700 space-y-2.5">
                <h3 className="font-black text-sm text-gray-900 dark:text-white">
                  لیست درمان‌های انجام‌شده ({toPersianDigits(patientTreatments.length)})
                </h3>
                {patientTreatments.map((t) => {
                  const doc = doctors.find((d) => d.id === t.doctorId);
                  return (
                    <div
                      key={t.id}
                      className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-bold text-gray-900 dark:text-white">{t.title}</span>
                          {t.toothNumber && (
                            <span
                              dir="ltr"
                              className="px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 font-mono text-[10px] font-bold"
                            >
                              {t.toothNumber}
                            </span>
                          )}
                          {t.trackingCode && (
                            <span
                              dir="ltr"
                              className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-700 dark:text-slate-300 select-all"
                            >
                              {t.trackingCode}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-gray-500">
                          پزشک: {doc?.name || 'پزشک کلینیک'} • تاریخ: {formatJalaliShort(t.date)}
                        </p>
                      </div>
                      {canViewFinance && (
                        <span className="font-black text-teal-700 dark:text-teal-300 tabular-nums">
                          {toPersianDigits(Math.max(0, t.fee - (t.discount || 0)).toLocaleString())} تومان
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            <PatientTimeline
              patientId={livePatient.id}
              onOpenSession={(id) => {
                triggerHaptic('light');
                setSelectedSessionAppointmentId(id);
              }}
            />
          </div>
        )}

        {/* TAB 2: FINANCE, CHEQUES & INSTALLMENTS */}
        {activeTab === 'FINANCE' && (
          !canViewFinance ? (
            <div
              data-testid="patient-profile-finance-locked"
              className="bg-white dark:bg-gray-800 p-8 rounded-2xl border border-amber-200 dark:border-amber-900/40 text-center space-y-2"
            >
              <Lock className="w-8 h-8 text-amber-500 mx-auto" />
              <h3 className="font-black text-sm text-gray-900 dark:text-white">
                دسترسی به اطلاعات مالی و چک/اقساط بیمار محدود است
              </h3>
              <p className="text-xs text-gray-500">
                مشاهده صورت‌حساب، چک‌های صیادی و طرح‌های اقساط فقط برای نقش‌های دارای مجوز مالی (مدیر، حسابدار و پذیرش) مجاز است.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 grid grid-cols-3 gap-3 text-center">
                <div>
                  <span className="text-[11px] text-gray-500">کل صورت‌حساب</span>
                  <p className="text-sm font-black text-gray-900 dark:text-white tabular-nums mt-0.5">
                    {toPersianDigits(finSummary.totalBilled.toLocaleString())}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-emerald-600">پرداخت‌شده</span>
                  <p className="text-sm font-black text-emerald-600 tabular-nums mt-0.5">
                    {toPersianDigits(finSummary.totalPaid.toLocaleString())}
                  </p>
                </div>
                <div>
                  <span className="text-[11px] text-rose-600">مانده بدهی</span>
                  <p className="text-sm font-black text-rose-600 tabular-nums mt-0.5">
                    {toPersianDigits(finSummary.remainingDebt.toLocaleString())}
                  </p>
                </div>
              </div>

              <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-2.5">
                <h3 className="font-black text-sm text-gray-900 dark:text-white">
                  تراکنش‌ها و کدهای پیگیری (
                  {toPersianDigits(financeTransactions.filter((t) => t.patientId === livePatient.id).length)})
                </h3>
                {financeTransactions.filter((t) => t.patientId === livePatient.id).length === 0 ? (
                  <p className="text-xs text-gray-500">تراکنش مالی ثبت نشده است.</p>
                ) : (
                  financeTransactions
                    .filter((t) => t.patientId === livePatient.id)
                    .map((tx) => (
                      <div
                        key={tx.id}
                        className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-gray-900 dark:text-white truncate">
                            {tx.description || (tx.type === 'PAYMENT' ? 'دریافت وجه' : 'ثبت بدهی')}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px] text-gray-500">
                            <span>{formatJalaliShort(tx.date)}</span>
                            {tx.trackingCode && (
                              <span
                                dir="ltr"
                                className="font-mono font-bold px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 select-all"
                              >
                                {tx.trackingCode}
                              </span>
                            )}
                          </div>
                        </div>
                        <span
                          className={cn(
                            'font-black tabular-nums shrink-0',
                            tx.type === 'PAYMENT' ? 'text-emerald-600' : 'text-rose-600'
                          )}
                        >
                          {toPersianDigits(tx.amount.toLocaleString())} تومان
                        </span>
                      </div>
                    ))
                )}
              </div>

              <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-2.5">
                <h3 className="font-black text-sm text-gray-900 dark:text-white">
                  چک‌های ثبت‌شده ({toPersianDigits(patientCheques.length)})
                </h3>
                {patientCheques.length === 0 ? (
                  <p className="text-xs text-gray-500">چکی برای این بیمار ثبت نشده است.</p>
                ) : (
                  patientCheques.map((c) => (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900 flex items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <div className="flex items-center flex-wrap gap-1.5">
                          <p className="font-bold text-gray-900 dark:text-white">
                            {c.chequeKind === 'GUARANTEE' ? 'چک ضمانت' : 'چک پاس‌شونده'} • {c.bankName}
                          </p>
                          {c.trackingCode && (
                            <span
                              dir="ltr"
                              className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 select-all"
                            >
                              {c.trackingCode}
                            </span>
                          )}
                        </div>
                        <p className="text-gray-500 mt-0.5">
                          صیادی {toPersianDigits(c.sayadiNumber)} • سررسید: {formatJalaliShort(c.dueDate)}
                        </p>
                      </div>
                      <div className="text-left">
                        <p className="font-black text-gray-900 dark:text-white tabular-nums">
                          {toPersianDigits(c.amount.toLocaleString())} تومان
                        </p>
                        <span className="text-[10px] font-bold text-teal-600">{c.status}</span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-2.5">
                <h3 className="font-black text-sm text-gray-900 dark:text-white">
                  طرح‌های اقساط ({toPersianDigits(patientPlans.length)})
                </h3>
                {patientPlans.length === 0 ? (
                  <p className="text-xs text-gray-500">طرح اقساطی برای این بیمار ثبت نشده است.</p>
                ) : (
                  patientPlans.map((pl) => (
                    <div key={pl.id} className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900 space-y-1.5 text-xs">
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <div className="flex items-center flex-wrap gap-1.5">
                          <span>{pl.title}</span>
                          {pl.trackingCode && (
                            <span
                              dir="ltr"
                              className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 select-all"
                            >
                              {pl.trackingCode}
                            </span>
                          )}
                        </div>
                        <span className="tabular-nums shrink-0">{toPersianDigits(pl.totalAmount.toLocaleString())} تومان</span>
                      </div>
                      <p className="text-gray-500">
                        {toPersianDigits(pl.items.filter((i) => i.status === 'PAID').length)} از{' '}
                        {toPersianDigits(pl.installmentCount)} قسط پرداخت شده
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )
        )}

        {/* TAB 3: LAB & IMPLANT (Interactive Stage Control on Patient Profile) */}
        {activeTab === 'LAB_IMPLANT' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-2.5">
              <h3 className="font-black text-sm text-gray-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-violet-600" /> سفارش‌های لابراتوار ({toPersianDigits(patientLabs.length)})
              </h3>
              {patientLabs.length === 0 ? (
                <p className="text-xs text-gray-500">سفارشی ثبت نشده است.</p>
              ) : (
                patientLabs.map((l) => (
                  <div
                    key={l.id}
                    className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900 flex flex-wrap justify-between items-center gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center flex-wrap gap-1.5">
                        <p className="font-bold">
                          {l.labName} {l.toothNumber ? `(${l.toothNumber})` : ''}
                        </p>
                        {l.trackingCode && (
                          <span
                            dir="ltr"
                            className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 select-all"
                          >
                            {l.trackingCode}
                          </span>
                        )}
                      </div>
                      <p className="text-gray-500 mt-0.5">تحویل موردانتظار: {formatJalaliShort(l.expectedDate)}</p>
                    </div>
                    <select
                      data-testid={`profile-lab-status-select-${l.id}`}
                      value={l.status}
                      onChange={(e) => {
                        triggerHaptic('light');
                        updateLabOrderStatus(l.id, e.target.value as LabOrder['status']);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-200 border border-violet-200 dark:border-violet-800 text-xs font-bold outline-none"
                    >
                      <option value="SENT">ارسال شده</option>
                      <option value="DELAYED">دارای تأخیر</option>
                      <option value="RECEIVED">دریافت از لابراتوار</option>
                      <option value="QC">کنترل کیفیت (QC)</option>
                      <option value="REWORK">عودت جهت اصلاح</option>
                      <option value="DELIVERED">تحویل به بیمار</option>
                    </select>
                  </div>
                ))
              )}
            </div>

            <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-2.5">
              <h3 className="font-black text-sm text-gray-900 dark:text-white flex items-center gap-2">
                <Wrench className="w-4 h-4 text-sky-600" /> ایمپلنت‌های ثبت‌شده ({toPersianDigits(patientImplants.length)})
              </h3>
              {patientImplants.length === 0 ? (
                <p className="text-xs text-gray-500">ایمپلنتی ثبت نشده است.</p>
              ) : (
                patientImplants.map((imp) => (
                  <div
                    key={imp.id}
                    className="p-3 rounded-xl bg-gray-50 dark:bg-gray-900 flex flex-wrap justify-between items-center gap-2 text-xs"
                  >
                    <div>
                      <div className="flex items-center flex-wrap gap-1.5">
                        <p className="font-bold">
                          دندان {imp.toothNumber} • {imp.brand} {imp.model || ''}
                        </p>
                        {imp.trackingCode && (
                          <span
                            dir="ltr"
                            className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 select-all"
                          >
                            {imp.trackingCode}
                          </span>
                        )}
                      </div>
                      {imp.nextStageDate && (
                        <p className="text-gray-500 mt-0.5">موعد مرحله بعد: {formatJalaliShort(imp.nextStageDate)}</p>
                      )}
                    </div>
                    <select
                      data-testid={`profile-implant-stage-select-${imp.id}`}
                      value={imp.stage}
                      onChange={(e) => {
                        triggerHaptic('light');
                        updateImplantStage(imp.id, e.target.value as ImplantLifecycle['stage']);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-200 border border-sky-200 dark:border-sky-800 text-xs font-bold outline-none"
                    >
                      <option value="SURGERY">جراحی فیکسچر</option>
                      <option value="HEALING">هیلینگ</option>
                      <option value="IMPRESSION">قالب‌گیری</option>
                      <option value="ABUTMENT">اباتمنت</option>
                      <option value="CROWN">روکش نهایی</option>
                      <option value="COMPLETED">تحویل و تکمیل</option>
                    </select>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* TAB 4: IMAGES */}
        {activeTab === 'IMAGES' && (
          <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700">
            <h3 className="font-black text-sm text-gray-900 dark:text-white flex items-center gap-2 mb-3">
              <ImageIcon className="w-4 h-4 text-teal-600" /> تصاویر رادیوگرافی و مدارک ({toPersianDigits(images.length)})
            </h3>
            {images.length === 0 ? (
              <p className="text-xs text-gray-500">
                تصویری ثبت نشده است. از بخش «تصویربرداری (PACS)» می‌توانید OPG و PA بارگذاری کنید.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {images.map((img) => (
                  <div key={img.id} className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700">
                    <img src={img.dataUrl} alt={img.title} className="w-full h-32 object-cover bg-slate-900" />
                    <div className="p-2 text-xs">
                      <p className="font-bold truncate">{img.title}</p>
                      <p className="text-[10px] text-gray-500">
                        {img.modality} • {formatJalaliShort(img.date)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Patient Modal — Complete Clinical & Demographic Schema + AI Voice Smart Auto-Fill */}
      {isEditOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-sm text-slate-900 dark:text-white">ویرایش مشخصات بیمار و تکمیل پرونده</h3>
              <button onClick={() => setIsEditOpen(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="p-4 sm:p-5 space-y-3 overflow-y-auto">
              {/* AI Voice Smart Auto-Fill Assistant Bar */}
              <div
                data-testid="patient-ai-voice-intake-box"
                className="p-3 rounded-2xl bg-gradient-to-l from-teal-50 via-sky-50 to-indigo-50 dark:from-teal-950/40 dark:via-sky-950/30 dark:to-indigo-950/30 border border-teal-200/80 dark:border-teal-800/60 space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-black text-teal-900 dark:text-teal-200 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-teal-600" />
                    تکمیل صوتی هوشمند پرونده و آدرس با هوش مصنوعی
                  </span>
                  <button
                    type="button"
                    data-testid="patient-ai-voice-mic-btn"
                    onClick={() => handleStartLiveVoiceIntake('full')}
                    className={cn(
                      'px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all',
                      isListeningVoice
                        ? 'bg-rose-600 text-white animate-pulse'
                        : 'bg-teal-600 hover:bg-teal-700 text-white shadow-sm'
                    )}
                  >
                    <Mic className="w-3.5 h-3.5" />
                    {isListeningVoice ? 'در حال ضبط...' : 'ضبط وویس'}
                  </button>
                </div>
                <div className="flex gap-1.5">
                  <input
                    data-testid="patient-ai-voice-transcript-input"
                    value={voiceTranscript}
                    onChange={(e) => setVoiceTranscript(e.target.value)}
                    placeholder="بگویید یا بنویسید: کد ملی ... شماره دوم ... آدرس ... دارو ... توضیحات ..."
                    className="flex-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-teal-200 dark:border-teal-800 text-xs"
                  />
                  <button
                    type="button"
                    data-testid="patient-ai-voice-apply-btn"
                    onClick={() => {
                      triggerHaptic('success');
                      applyVoiceTranscriptToEditForm(voiceTranscript);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0"
                  >
                    استخراج هوشمند
                  </button>
                </div>
                {voiceStatusMsg && (
                  <p className="text-[11px] font-bold text-teal-700 dark:text-teal-300">{voiceStatusMsg}</p>
                )}
              </div>

              {/* Row 1: File Number & National ID */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    شماره پرونده *
                  </label>
                  <input
                    required
                    data-testid="patient-input-fileNumber"
                    value={editForm.fileNumber}
                    onChange={(e) => setEditForm((p) => ({ ...p, fileNumber: e.target.value }))}
                    placeholder="شماره پرونده (MD-1000)"
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    کد ملی (۱۰ رقمی) *
                  </label>
                  <input
                    data-testid="patient-input-nationalId"
                    value={editForm.nationalId}
                    onChange={(e) => setEditForm((p) => ({ ...p, nationalId: e.target.value }))}
                    placeholder="کد ملی ۱۰ رقمی"
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Row 2: First Name & Last Name */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">نام *</label>
                  <input
                    required
                    data-testid="patient-input-firstName"
                    value={editForm.firstName}
                    onChange={(e) => setEditForm((p) => ({ ...p, firstName: e.target.value }))}
                    placeholder="نام"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    نام خانوادگی *
                  </label>
                  <input
                    required
                    data-testid="patient-input-lastName"
                    value={editForm.lastName}
                    onChange={(e) => setEditForm((p) => ({ ...p, lastName: e.target.value }))}
                    placeholder="نام خانوادگی"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              {/* Row 3: Primary Mobile & Secondary Phone */}
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    موبایل اصلی *
                  </label>
                  <input
                    required
                    data-testid="patient-input-mobile"
                    value={editForm.mobile}
                    onChange={(e) => setEditForm((p) => ({ ...p, mobile: e.target.value }))}
                    placeholder="0912..."
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    شماره تماس دوم / اضطراری
                  </label>
                  <input
                    data-testid="patient-input-secondaryPhone"
                    value={editForm.secondaryPhone}
                    onChange={(e) => setEditForm((p) => ({ ...p, secondaryPhone: e.target.value }))}
                    placeholder="021... یا همراه دوم"
                    dir="ltr"
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                  />
                </div>
              </div>

              {/* Row 4: Full Address with Direct Voice Dictation */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    آدرس کامل محل سکونت
                  </label>
                  <button
                    type="button"
                    data-testid="patient-voice-address-btn"
                    onClick={() => handleStartLiveVoiceIntake('address')}
                    className="px-2 py-0.5 rounded-lg bg-teal-50 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300 text-[10px] font-bold flex items-center gap-1 hover:bg-teal-100"
                  >
                    <Mic className="w-3 h-3" /> تکمیل صوتی آدرس با وویس
                  </button>
                </div>
                <textarea
                  rows={2}
                  data-testid="patient-input-address"
                  value={editForm.address}
                  onChange={(e) => setEditForm((p) => ({ ...p, address: e.target.value }))}
                  placeholder="شهر، منطقه، خیابان، کوچه، پلاک، واحد..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              {/* Row 5: Insurance & Current Medications */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    بیمه پایه / تکمیلی
                  </label>
                  <select
                    value={editForm.insuranceId}
                    onChange={(e) => setEditForm((p) => ({ ...p, insuranceId: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="">آزاد (بدون بیمه)</option>
                    {insurances.map((ins) => (
                      <option key={ins.id} value={ins.id}>
                        {ins.name} ({toPersianDigits(ins.coveragePercent)}٪)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    داروهای مصرفی فعلی
                  </label>
                  <input
                    data-testid="patient-input-medications"
                    value={editForm.medications}
                    onChange={(e) => setEditForm((p) => ({ ...p, medications: e.target.value }))}
                    placeholder="مثال: متفورمین، آسپرین، لوزارتان..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              {/* Row 6: Allergies & Medical History */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-rose-600 dark:text-rose-400 mb-1">
                    آلرژی و حساسیت دارویی
                  </label>
                  <input
                    data-testid="patient-input-allergies"
                    value={editForm.allergies}
                    onChange={(e) => setEditForm((p) => ({ ...p, allergies: e.target.value }))}
                    placeholder="پنی‌سیلین، لیدوکائین، لاتکس..."
                    className="w-full px-3 py-2 rounded-xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200 dark:border-rose-800 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                    سوابق پزشکی و بیماری زمینه‌ای
                  </label>
                  <input
                    data-testid="patient-input-medicalHistory"
                    value={editForm.medicalHistory}
                    onChange={(e) => setEditForm((p) => ({ ...p, medicalHistory: e.target.value }))}
                    placeholder="سابقه جراحی، قلبی، تیروئید..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>

              {/* Row 7: Clinical Notes / Description */}
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  توضیحات تکمیلی پرونده
                </label>
                <textarea
                  rows={2}
                  data-testid="patient-input-clinicalNotes"
                  value={editForm.notes}
                  onChange={(e) => setEditForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="توضیحات پذیرش، ترجیح ساعت نوبت، ملاحظات بالینی..."
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                />
              </div>

              <div className="flex gap-4 text-xs font-bold pt-1">
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editForm.diabetic}
                    onChange={(e) => setEditForm((p) => ({ ...p, diabetic: e.target.checked }))}
                  />
                  دیابت
                </label>
                <label className="flex items-center gap-1.5">
                  <input
                    type="checkbox"
                    checked={editForm.bloodPressure}
                    onChange={(e) => setEditForm((p) => ({ ...p, bloodPressure: e.target.checked }))}
                  />
                  فشار خون
                </label>
              </div>
              <button type="submit" className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm">
                ذخیره تغییرات
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Print Prescription Modal */}
      {isRxOpen && (
        <div className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-black text-sm flex items-center gap-2">
                <Pill className="w-4 h-4 text-indigo-600" /> صدور و چاپ نسخه دارویی
              </h3>
              <button onClick={() => setIsRxOpen(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <textarea
                rows={5}
                value={rxText}
                onChange={(e) => setRxText(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <button
                onClick={handlePrintPrescription}
                className="w-full py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" /> چاپ نسخه رسمی
              </button>
            </div>
          </div>
        </div>
      )}

      {selectedSessionAppointmentId && (
        <SessionModal
          appointment={appointments.find((a) => a.id === selectedSessionAppointmentId)!}
          onClose={() => setSelectedSessionAppointmentId(null)}
        />
      )}
    </div>
  );
}

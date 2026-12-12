import React, { useState, useMemo, useEffect, useRef } from 'react';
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
  Plus,
  CalendarPlus,
  Banknote,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Trash2,
  GitMerge,
  Upload,
  PenTool,
  MessageSquare,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  cn,
  toPersianDigits,
  toEnglishDigits,
  normalizePersianSearch,
  triggerHaptic,
  getPatientMedicalFlags,
} from '../utils';
import { Patient, Appointment, LabOrder, ImplantLifecycle, TreatmentPlanItem, PatientImage } from '../types';
import { useAppStore } from '../store';
import { SessionModal } from './SessionModal';
import { PatientTimeline } from './PatientTimeline';
import { PaymentModal } from './PaymentModal';
import { AddAppointmentModal } from './AddAppointmentModal';
import { PalmerToothBadge } from './PalmerToothBadge';
import { DentalChart } from './DentalChart';
import { SignaturePad } from './SignaturePad';
import { formatJalaliShort, getPatientFinancialSummary } from '../utils/financeEngine';
import { printClinicDocument, toWhatsAppHref, toSmsHref } from '../utils/exportPrint';
import { parsePersianPatientVoiceTranscript, startPersianSpeechRecognition } from '../utils/voiceIntakeParser';
import {
  ALL_PALMER_QUADRANTS,
  calculateJalaliAge,
  parsePalmerTooth,
  validateIranianNationalId,
} from '../utils/palmer';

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

const BASIC_INSURANCES = [
  'آزاد (بدون بیمه پایه)',
  'بیمه تأمین اجتماعی',
  'بیمه سلامت ایران',
  'بیمه نیروهای مسلح',
  'بیمه خدمات درمانی',
];

const FALLBACK_PROCEDURES = [
  { title: 'ترمیم کامپوزیت و زیبایی', category: 'RESTORATION' as const, defaultFee: 3500000 },
  { title: 'عصب‌کشی و پر کردن کانال', category: 'ENDO' as const, defaultFee: 5200000 },
  { title: 'پست و روکش زیرکونیا', category: 'PROSTHESIS' as const, defaultFee: 7500000 },
  { title: 'جراحی و کاشت فیکسچر ایمپلنت', category: 'IMPLANT' as const, defaultFee: 18500000 },
  { title: 'کشیدن دندان / جراحی دندان عقل', category: 'SURGERY' as const, defaultFee: 4200000 },
  { title: 'جرم‌گیری و بروساژ دو فک', category: 'GENERAL' as const, defaultFee: 2100000 },
];

export function PatientProfile({ patient, appointments, onClose }: Props) {
  const {
    currentUser,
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
    services,
    canViewFinance,
    canRecordTreatments,
    canEditPrices,
    canManageStaff,
    updatePatient,
    deletePatient,
    mergeDuplicatePatients,
    addTreatmentRecord,
    updatePatientToothState,
    updateLabOrderStatus,
    updateImplantStage,
    addPatientImage,
    deletePatientImage,
  } = useAppStore();

  const livePatient = patients.find((p) => p.id === patient.id) || patient;

  const loggedInDoctor = useMemo(() => {
    if (!currentUser) return null;
    const emailLower = (currentUser.email || '').toLowerCase();
    return (
      doctors.find((d) => emailLower && d.email && d.email.toLowerCase() === emailLower) ||
      doctors.find((d) => d.name === currentUser.name) ||
      doctors.find((d) => d.id === currentUser.id) ||
      (currentUser.role === 'DOCTOR' ? doctors.find((d) => d.id === 'doc-mina') || doctors[0] : null) ||
      null
    );
  }, [currentUser, doctors]);

  const [activeTab, setActiveTab] = useState<ProfileTab>('TIMELINE');
  const [selectedSessionAppointmentId, setSelectedSessionAppointmentId] = useState<string | null>(null);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isRxOpen, setIsRxOpen] = useState(false);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [isApptModalOpen, setIsApptModalOpen] = useState(false);
  const [isConsentModalOpen, setIsConsentModalOpen] = useState(false);
  const [consentSignature, setConsentSignature] = useState('');
  const [consentType, setConsentType] = useState<'GENERAL' | 'IMPLANT'>('GENERAL');

  const [isQuickTreatmentOpen, setIsQuickTreatmentOpen] = useState(false);
  const [selectedProfileTooth, setSelectedProfileTooth] = useState<{ quadrant: string; number: string | number } | null>({
    quadrant: 'UR',
    number: 6,
  });
  const [quickToothNumber, setQuickToothNumber] = useState('UR6');
  const [quickProcedureTitle, setQuickProcedureTitle] = useState('ترمیم کامپوزیت و زیبایی');
  const [quickDoctorId, setQuickDoctorId] = useState(
    () => (currentUser?.role === 'DOCTOR' && loggedInDoctor ? loggedInDoctor.id : doctors[0]?.id || 'doc-mehdi')
  );
  const [quickFee, setQuickFee] = useState('3500000');
  const [isSavingQuickTreatment, setIsSavingQuickTreatment] = useState(false);

  // Proposed Treatment Plan state
  const [isPlanFormOpen, setIsPlanFormOpen] = useState(false);
  const [planTooth, setPlanTooth] = useState('UR6');
  const [planTitle, setPlanTitle] = useState('پست و روکش زیرکونیا');
  const [planFee, setPlanFee] = useState('7500000');

  // Direct Image Upload inside Profile
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [imageModality, setImageModality] = useState<PatientImage['modality']>('OPG');
  const [imageTitleInput, setImageTitleInput] = useState('');
  const [imageUploadError, setImageUploadError] = useState<string | null>(null);
  const [convertingPlanId, setConvertingPlanId] = useState<string | null>(null);

  // Manager two-step delete state
  const [confirmDeleteStep, setConfirmDeleteStep] = useState(false);

  const [rxText, setRxText] = useState(
    'کپسول آموکسی‌سیلین ۵۰۰ میلی‌گرم — هر ۸ ساعت یک عدد (۲۱ عدد)\nقرص ایبوپروفن ۴۰۰ میلی‌گرم — در صورت درد هر ۸ ساعت (۱۰ عدد)\nدهانشویه کلرهگزیدین ۰.۱۲٪ — روزی دو بار به مدت یک هفته'
  );

  useEffect(() => {
    if (currentUser?.role === 'DOCTOR' && loggedInDoctor) {
      setQuickDoctorId(loggedInDoctor.id);
    }
  }, [currentUser?.role, loggedInDoctor]);

  const procedureOptions = useMemo(() => {
    const activeServices = services.filter((s) => s.active);
    const seen = new Set<string>();
    const list: { title: string; category: TreatmentPlanItem['category']; defaultFee: number }[] = [];
    for (const s of activeServices) {
      if (!seen.has(s.title)) {
        seen.add(s.title);
        list.push({ title: s.title, category: s.category, defaultFee: s.defaultFee });
      }
    }
    for (const f of FALLBACK_PROCEDURES) {
      if (!seen.has(f.title)) {
        seen.add(f.title);
        list.push(f);
      }
    }
    return list;
  }, [services]);

  const buildEditState = (p: Patient) => ({
    firstName: p.firstName,
    lastName: p.lastName,
    fatherName: p.fatherName || '',
    mobile: p.mobile,
    secondaryPhone: p.secondaryPhone || '',
    fileNumber: p.fileNumber,
    nationalId: p.nationalId || '',
    birthDate: p.birthDate || '',
    gender: (p.gender || 'MALE') as 'MALE' | 'FEMALE' | 'OTHER',
    bloodType: p.bloodType || '',
    address: p.address || '',
    medications: p.medications || '',
    allergies: p.allergies || '',
    medicalHistory: typeof p.medicalHistory === 'string' ? p.medicalHistory : '',
    notes: p.notes || '',
    basicInsuranceName: p.basicInsuranceName || '',
    insuranceId: p.insuranceId || '',
    insurancePolicyNumber: p.insurancePolicyNumber || '',
    insuranceReferralCode: p.insuranceReferralCode || '',
    referralSource: p.referralSource || '',
    patientTagsText: (p.patientTags || []).join('، '),
    diabetic: Boolean(p.diabetic),
    bloodPressure: Boolean(p.bloodPressure),
    anticoagulant: Boolean(p.anticoagulant),
    pregnantOrNursing: Boolean(p.pregnantOrNursing),
    cardiacProphylaxis: Boolean(p.cardiacProphylaxis),
    infectiousRisk: Boolean(p.infectiousRisk),
    bisphosphonate: Boolean(p.bisphosphonate),
  });

  const [editForm, setEditForm] = useState(() => buildEditState(livePatient));

  useEffect(() => {
    setEditForm(buildEditState(livePatient));
  }, [livePatient.id, isEditOpen]);

  const isEditNationalIdInvalid =
    editForm.nationalId.trim().length > 0 && !validateIranianNationalId(editForm.nationalId);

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
  const medicalFlags = useMemo(() => getPatientMedicalFlags(livePatient), [livePatient]);
  const jalaliAgeInfo = useMemo(() => calculateJalaliAge(livePatient.birthDate), [livePatient.birthDate]);
  const treatmentPlans = livePatient.treatmentPlans || [];

  const duplicateCandidates = useMemo(() => {
    const cleanPhone = toEnglishDigits(livePatient.mobile || '').replace(/\D/g, '').slice(-9);
    const cleanNat = toEnglishDigits(livePatient.nationalId || '').replace(/\D/g, '');
    const normFirst = normalizePersianSearch(livePatient.firstName || '');
    const normLast = normalizePersianSearch(livePatient.lastName || '');
    return patients
      .filter((other) => {
        if (other.id === livePatient.id) return false;
        const otherPhone = toEnglishDigits(other.mobile || '').replace(/\D/g, '').slice(-9);
        const otherNat = toEnglishDigits(other.nationalId || '').replace(/\D/g, '');
        if (cleanPhone.length === 9 && otherPhone === cleanPhone) return true;
        if (cleanNat.length === 10 && otherNat === cleanNat) return true;
        if (
          normFirst.length >= 2 &&
          normLast.length >= 2 &&
          normalizePersianSearch(other.lastName || '') === normLast &&
          normalizePersianSearch(other.firstName || '').includes(normFirst)
        ) {
          return true;
        }
        return false;
      })
      .slice(0, 4);
  }, [patients, livePatient]);

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEditNationalIdInvalid) {
      triggerHaptic('error');
      return;
    }
    if (!editForm.firstName.trim() || !editForm.lastName.trim() || !editForm.mobile.trim() || !editForm.fileNumber.trim()) {
      triggerHaptic('error');
      return;
    }
    triggerHaptic('success');
    const tags = editForm.patientTagsText
      .split(/[،,]/)
      .map((s) => s.trim())
      .filter(Boolean);

    updatePatient(livePatient.id, {
      firstName: editForm.firstName.trim() || livePatient.firstName,
      lastName: editForm.lastName.trim() || livePatient.lastName,
      fatherName: editForm.fatherName.trim() || undefined,
      mobile: editForm.mobile.trim() || livePatient.mobile,
      secondaryPhone: editForm.secondaryPhone.trim() || undefined,
      fileNumber: editForm.fileNumber.trim() || livePatient.fileNumber,
      nationalId: editForm.nationalId.trim() || undefined,
      birthDate: editForm.birthDate.trim() || undefined,
      gender: editForm.gender,
      bloodType: editForm.bloodType || undefined,
      address: editForm.address.trim() || undefined,
      medications: editForm.medications.trim() || undefined,
      allergies: editForm.allergies.trim() || undefined,
      medicalHistory: editForm.medicalHistory.trim() || undefined,
      notes: editForm.notes.trim() || undefined,
      basicInsuranceName: editForm.basicInsuranceName.trim() || undefined,
      insuranceId: editForm.insuranceId || undefined,
      insurancePolicyNumber: editForm.insurancePolicyNumber.trim() || undefined,
      insuranceReferralCode: editForm.insuranceReferralCode.trim() || undefined,
      referralSource: editForm.referralSource.trim() || undefined,
      patientTags: tags,
      diabetic: editForm.diabetic,
      bloodPressure: editForm.bloodPressure,
      anticoagulant: editForm.anticoagulant,
      pregnantOrNursing: editForm.pregnantOrNursing,
      cardiacProphylaxis: editForm.cardiacProphylaxis,
      infectiousRisk: editForm.infectiousRisk,
      bisphosphonate: editForm.bisphosphonate,
    });
    setIsEditOpen(false);
  };

  const handlePrintBillingStatement = () => {
    if (!canViewFinance) return;
    triggerHaptic('light');
    printClinicDocument({
      title: 'صورت‌حساب و رسید پرداخت بیمار',
      subtitle: [livePatient.basicInsuranceName, insurance?.name].filter(Boolean).join(' + ') || undefined,
      patientName: `${livePatient.firstName} ${livePatient.lastName}`,
      fileNumber: livePatient.fileNumber,
      mobile: livePatient.mobile,
      lines: [
        ...patientTreatments.map((t) => ({
          label: `${t.title}${t.trackingCode ? ` [${t.trackingCode}]` : ''} — ${formatJalaliShort(t.date)}`,
          toothCode: t.toothNumber,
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
      patientName: `${livePatient.firstName} ${livePatient.lastName}`,
      fileNumber: livePatient.fileNumber,
      mobile: livePatient.mobile,
      lines: lines.length > 0 ? lines : [{ label: 'تجویز', value: 'دارویی وارد نشده است' }],
      footerNote: 'مهر و امضای پزشک معالج — نظام پزشکی',
    });
    setIsRxOpen(false);
  };

  const handleSaveAndPrintConsent = () => {
    triggerHaptic('success');
    const newConsent = {
      type: consentType,
      date: new Date().toISOString(),
      signatureValid: Boolean(consentSignature),
      signatureDataUrl: consentSignature || undefined,
    };
    updatePatient(livePatient.id, {
      consents: [...(livePatient.consents || []), newConsent],
    });
    printClinicDocument({
      title: consentType === 'IMPLANT' ? 'رضایت‌نامه تخصصی جراحی ایمپلنت' : 'رضایت‌نامه عمومی درمان دندانپزشکی',
      subtitle: `کد ملی: ${livePatient.nationalId || '—'}`,
      patientName: `${livePatient.firstName} ${livePatient.lastName}`,
      fileNumber: livePatient.fileNumber,
      mobile: livePatient.mobile,
      lines: [
        {
          label: 'متن رضایت‌نامه آگاهانه',
          value:
            'اینجانب با آگاهی کامل از طرح درمان، مراحل، عوارض احتمالی و برآورد هزینه، رضایت خود را جهت انجام درمان اعلام می‌نمایم.',
        },
        ...(medicalFlags.length > 0
          ? [{ label: 'موارد پزشکی اظهارشده', value: medicalFlags.join(' • ') }]
          : []),
      ],
      signatureDataUrl: consentSignature || undefined,
      footerNote: 'سند رضایت‌نامه رسمی کلینیک دندانپزشکی مینادنتال',
    });
    setIsConsentModalOpen(false);
  };

  const treatedTeethList = useMemo(() => {
    const set = new Set<string>();
    patientTreatments.forEach((t) => {
      if (t.toothNumber) set.add(t.toothNumber);
    });
    patientLabs.forEach((l) => {
      if (l.toothNumber) set.add(l.toothNumber);
    });
    patientImplants.forEach((i) => {
      if (i.toothNumber) set.add(i.toothNumber);
    });
    return Array.from(set);
  }, [patientTreatments, patientLabs, patientImplants]);

  const patientToothCounts = useMemo(() => {
    const map: Record<string, number> = {};
    patientTreatments.forEach((t) => {
      const parsed = parsePalmerTooth(t.toothNumber);
      const code = parsed ? parsed.canonical : t.toothNumber;
      if (code) map[code] = (map[code] || 0) + 1;
    });
    return map;
  }, [patientTreatments]);

  const handleQuickAddTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickToothNumber.trim() || !quickProcedureTitle.trim() || !quickDoctorId || isSavingQuickTreatment) return;
    setIsSavingQuickTreatment(true);
    triggerHaptic('success');
    try {
      const numericFee = Number(quickFee.replace(/\D/g, '')) || 3500000;
      const matchedService = procedureOptions.find((p) => p.title === quickProcedureTitle.trim());
      await addTreatmentRecord(
        {
          patientId: livePatient.id,
          doctorId: quickDoctorId,
          title: quickProcedureTitle.trim(),
          category: matchedService?.category || 'RESTORATION',
          toothNumber: quickToothNumber.trim(),
          fee: numericFee,
          labCost: 0,
          date: new Date().toISOString(),
        },
        true
      );
      const parsedTooth = parsePalmerTooth(quickToothNumber.trim());
      if (parsedTooth) {
        const nextStatus =
          matchedService?.category === 'ENDO'
            ? 'ROOT_CANAL'
            : matchedService?.category === 'IMPLANT'
              ? 'IMPLANT'
              : matchedService?.category === 'PROSTHESIS'
                ? 'CROWN'
                : matchedService?.category === 'SURGERY' && /کشید|extraction/i.test(quickProcedureTitle)
                  ? 'EXTRACTED'
                  : 'HEALTHY';
        updatePatientToothState(livePatient.id, parsedTooth.canonical, nextStatus);
      }
      setIsQuickTreatmentOpen(false);
    } finally {
      setIsSavingQuickTreatment(false);
    }
  };

  const handleAddTreatmentPlan = (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTitle.trim()) return;
    triggerHaptic('success');
    const matchedService = procedureOptions.find((p) => p.title === planTitle.trim());
    const item: TreatmentPlanItem = {
      id: `plan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      toothNumber: planTooth,
      title: planTitle.trim(),
      category: matchedService?.category || 'PROSTHESIS',
      estimatedFee: Number(planFee.replace(/\D/g, '')) || matchedService?.defaultFee || 3500000,
      doctorId: quickDoctorId || doctors[0]?.id,
      status: 'PROPOSED',
      createdAt: new Date().toISOString(),
    };
    updatePatient(livePatient.id, {
      treatmentPlans: [...treatmentPlans, item],
    });
    setIsPlanFormOpen(false);
  };

  const handleConvertPlanToTreatment = async (plan: TreatmentPlanItem) => {
    if (plan.status === 'COMPLETED' || convertingPlanId === plan.id) return;
    setConvertingPlanId(plan.id);
    triggerHaptic('success');
    try {
      const docId = plan.doctorId || quickDoctorId || doctors[0]?.id || 'doc-mehdi';
      await addTreatmentRecord(
        {
          patientId: livePatient.id,
          doctorId: docId,
          toothNumber: plan.toothNumber,
          title: plan.title,
          category: plan.category,
          fee: plan.estimatedFee,
          labCost: 0,
          date: new Date().toISOString(),
        },
        true
      );
      const parsedTooth = parsePalmerTooth(plan.toothNumber);
      if (parsedTooth) {
        const nextStatus =
          plan.category === 'ENDO'
            ? 'ROOT_CANAL'
            : plan.category === 'IMPLANT'
              ? 'IMPLANT'
              : plan.category === 'PROSTHESIS'
                ? 'CROWN'
                : plan.category === 'SURGERY' && /کشید|extraction/i.test(plan.title)
                  ? 'EXTRACTED'
                  : 'HEALTHY';
        updatePatientToothState(livePatient.id, parsedTooth.canonical, nextStatus);
      }
      updatePatient(livePatient.id, {
        treatmentPlans: treatmentPlans.map((p) => (p.id === plan.id ? { ...p, status: 'COMPLETED' } : p)),
      });
    } finally {
      setConvertingPlanId(null);
    }
  };

  const handleDirectImageFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setImageUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      triggerHaptic('error');
      setImageUploadError('فقط فایل‌های تصویری (JPG, PNG, WebP) قابل بارگذاری هستند.');
      e.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      triggerHaptic('error');
      setImageUploadError('حجم تصویر نباید بیشتر از ۵ مگابایت باشد.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl || !dataUrl.startsWith('data:image/')) return;
      triggerHaptic('success');
      await addPatientImage({
        patientId: livePatient.id,
        title: imageTitleInput.trim() || file.name.replace(/\.[^.]+$/, '') || 'تصویر رادیوگرافی',
        modality: imageModality,
        toothNumber: quickToothNumber || undefined,
        date: new Date().toISOString(),
        dataUrl,
      });
      setImageTitleInput('');
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePrintFullDossier = () => {
    triggerHaptic('light');
    printClinicDocument({
      title: 'پرونده جامع بالینی و درمانی بیمار',
      subtitle: `کد ملی: ${livePatient.nationalId || '—'} • بیمه: ${
        [livePatient.basicInsuranceName, insurance?.name].filter(Boolean).join(' + ') || 'آزاد'
      }`,
      patientName: `${livePatient.firstName} ${livePatient.lastName}`,
      fileNumber: livePatient.fileNumber,
      mobile: livePatient.mobile,
      lines: [
        { label: 'شماره تماس دوم / اضطراری', value: livePatient.secondaryPhone || '—' },
        { label: 'آدرس محل سکونت', value: livePatient.address || '—' },
        {
          label: 'سوابق پزشکی، دارو و حساسیت',
          value: medicalFlags.length > 0 ? medicalFlags.join(' | ') : 'بدون هشدار ثبت‌شده',
        },
        {
          label: 'دندان‌های دارای سابقه درمان در پرونده',
          value: treatedTeethList.length > 0 ? treatedTeethList.join(' ، ') : '—',
        },
        ...patientTreatments.map((t) => {
          const doc = doctors.find((d) => d.id === t.doctorId);
          return {
            label: `درمان: ${t.title} (${doc?.name || 'پزشک'}) — ${formatJalaliShort(t.date)}`,
            toothCode: t.toothNumber,
            value: canViewFinance
              ? `${toPersianDigits(Math.max(0, t.fee - (t.discount || 0)).toLocaleString())} تومان`
              : t.trackingCode || 'ثبت‌شده',
          };
        }),
      ],
      signatureDataUrl: livePatient.consents?.[livePatient.consents.length - 1]?.signatureDataUrl,
      footerNote: 'پرونده رسمی کلینیک دندانپزشکی مینادنتال',
    });
  };

  return (
    <div
      data-overlay-mode="fullscreen-mobile"
      className="fixed inset-0 z-[100] flex flex-col h-[100dvh] max-h-[100dvh] bg-gray-50 dark:bg-gray-900 animate-in slide-in-from-bottom-full duration-200 overflow-hidden"
      dir="rtl"
    >
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 px-3 sm:px-4 py-3 flex flex-wrap items-center justify-between gap-2 shadow-sm z-10 shrink-0 sticky top-0 border-b border-gray-100 dark:border-gray-700">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            data-testid="patient-profile-close-btn"
            onClick={() => {
              triggerHaptic('light');
              onClose();
            }}
            className="p-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 rounded-full transition-colors"
          >
            <X className="w-5 h-5 text-gray-700 dark:text-gray-300" />
          </button>
          <div className="w-9 h-9 bg-gradient-to-br from-indigo-500 to-indigo-700 text-white rounded-xl flex items-center justify-center font-bold text-base">
            {livePatient.firstName?.trim()?.[0] || livePatient.lastName?.trim()?.[0] || 'ب'}
          </div>
          <div>
            <div className="flex items-center gap-1.5 flex-wrap">
              <h2 className="font-bold text-sm sm:text-base text-gray-900 dark:text-white leading-tight">
                {livePatient.firstName} {livePatient.lastName}
              </h2>
              {jalaliAgeInfo?.isPediatric && (
                <span className="px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[10px] font-black">
                  اطفال
                </span>
              )}
            </div>
            <p className="text-[11px] text-gray-500 mt-0.5">
              پرونده: {toPersianDigits(livePatient.fileNumber)}{' '}
              {livePatient.basicInsuranceName || insurance?.name
                ? `• ${[livePatient.basicInsuranceName, insurance?.name].filter(Boolean).join(' + ')}`
                : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Link
            to={`/treatments?patientId=${livePatient.id}`}
            data-testid="patient-profile-open-chart-btn"
            onClick={() => triggerHaptic('light')}
            className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-xs font-bold flex items-center gap-1"
          >
            <Stethoscope className="w-3.5 h-3.5" /> چارت پالمر
          </Link>
          <button
            type="button"
            data-testid="profile-open-appt-btn"
            onClick={() => {
              triggerHaptic('light');
              setIsApptModalOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 text-xs font-bold flex items-center gap-1"
          >
            <CalendarPlus className="w-3.5 h-3.5" /> ثبت نوبت
          </button>
          {canViewFinance && (
            <button
              type="button"
              data-testid="profile-open-payment-btn"
              onClick={() => {
                triggerHaptic('light');
                setIsPaymentModalOpen(true);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1"
            >
              <Banknote className="w-3.5 h-3.5" /> دریافت وجه
            </button>
          )}
          <button
            type="button"
            data-testid="patient-profile-edit-btn"
            onClick={() => setIsEditOpen(true)}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1"
          >
            <Edit3 className="w-3.5 h-3.5" /> ویرایش
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setIsConsentModalOpen(true);
            }}
            className="px-2.5 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 text-xs font-bold flex items-center gap-1"
          >
            <PenTool className="w-3.5 h-3.5" /> رضایت‌نامه
          </button>
          <button
            type="button"
            data-testid="patient-profile-print-dossier-btn"
            onClick={handlePrintFullDossier}
            className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1"
          >
            <FileText className="w-3.5 h-3.5" /> چاپ پرونده
          </button>
          <button
            type="button"
            onClick={() => setIsRxOpen(true)}
            className="px-2.5 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1"
          >
            <Pill className="w-3.5 h-3.5" /> نسخه
          </button>
          {canViewFinance && (
            <button
              type="button"
              onClick={handlePrintBillingStatement}
              className="px-2.5 py-1.5 rounded-xl bg-indigo-600 text-white text-xs font-bold flex items-center gap-1"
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
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {/* Clinical Safety Alert Banner */}
        {medicalFlags.length > 0 && (
          <div
            data-testid="patient-profile-safety-banner"
            className="bg-rose-50 dark:bg-rose-950/40 p-3.5 rounded-2xl border border-rose-200 dark:border-rose-800/70 space-y-2"
          >
            <div className="flex items-center gap-2 text-rose-700 dark:text-rose-300 text-xs font-black">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              هشدار ایمنی بالینی بیمار پیش از تزریق و درمان:
            </div>
            <div className="flex flex-wrap gap-1.5">
              {medicalFlags.map((flag) => (
                <span
                  key={flag}
                  className="px-2.5 py-1 rounded-lg bg-white/90 dark:bg-rose-900/50 text-rose-800 dark:text-rose-200 border border-rose-200 dark:border-rose-800 text-[11px] font-bold"
                >
                  {flag}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-gray-800 p-3.5 rounded-2xl shadow-sm ring-1 ring-gray-900/5 space-y-1.5">
            <a href={`tel:${livePatient.mobile}`} className="block">
              <Phone className="w-4 h-4 text-indigo-500 mb-1" />
              <p className="text-sm font-bold text-gray-900 dark:text-white" dir="ltr">
                {toPersianDigits(livePatient.mobile)}
              </p>
              <p className="text-[11px] text-gray-500">تماس مستقیم</p>
            </a>
            <div className="flex items-center gap-1.5 pt-1">
              <a
                href={toWhatsAppHref(livePatient.mobile, `سلام ${livePatient.firstName} عزیز، کلینیک مینادنتال`)}
                target="_blank"
                rel="noreferrer"
                className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[10px] font-bold"
              >
                واتساپ
              </a>
              <a
                href={toSmsHref(livePatient.mobile, `سلام ${livePatient.firstName} عزیز، کلینیک مینادنتال`)}
                className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 text-[10px] font-bold flex items-center gap-0.5"
              >
                <MessageSquare className="w-2.5 h-2.5" /> پیامک
              </a>
            </div>
          </div>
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
              <Stethoscope className="w-4 h-4 text-indigo-500 mb-1.5" />
              <p className="text-sm font-black text-indigo-600 dark:text-indigo-400 tabular-nums">
                {toPersianDigits(patientTreatments.length)} <span className="text-[10px] font-normal">مورد</span>
              </p>
              <p className="text-[11px] text-gray-500 mt-0.5">درمان‌های ثبت‌شده</p>
            </div>
          )}
          <div className="bg-white dark:bg-gray-800 p-3.5 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
            <Shield className="w-4 h-4 text-indigo-500 mb-1.5" />
            <p className="text-sm font-bold text-gray-900 dark:text-white truncate">
              {[livePatient.basicInsuranceName, insurance ? `${insurance.name} (${toPersianDigits(insurance.coveragePercent)}٪)` : '']
                .filter(Boolean)
                .join(' + ') || 'آزاد (بدون بیمه)'}
            </p>
            <p className="text-[11px] text-gray-500 mt-0.5">
              {livePatient.insurancePolicyNumber
                ? `بیمه‌نامه: ${toPersianDigits(livePatient.insurancePolicyNumber)}`
                : 'وضعیت بیمه'}
            </p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-3.5 rounded-2xl shadow-sm ring-1 ring-gray-900/5 flex flex-col justify-center gap-1.5">
            <div className="flex items-center gap-2">
              <div className={cn('w-2 h-2 rounded-full', livePatient.diabetic ? 'bg-red-500' : 'bg-gray-300 dark:bg-gray-600')} />
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                دیابت: {livePatient.diabetic ? 'دارد' : 'خیر'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div
                className={cn('w-2 h-2 rounded-full', livePatient.bloodPressure ? 'bg-red-500' : 'bg-gray-300 dark:bg-gray-600')}
              />
              <span className="text-xs font-bold text-gray-700 dark:text-gray-300">
                فشار خون: {livePatient.bloodPressure ? 'دارد' : 'خیر'}
              </span>
            </div>
          </div>
        </div>

        {/* Live End-to-End Care Pipeline Banner */}
        <div
          data-testid="patient-profile-live-pipeline"
          className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-indigo-100 dark:border-indigo-900/40 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-indigo-600" /> خط روند زنده کارهای بیمار (Live Care Pipeline)
            </h3>
            <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300 bg-indigo-50 dark:bg-indigo-900/30 px-2 py-0.5 rounded-md">
              به‌روزرسانی آنی
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-indigo-50/60 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/50 space-y-1">
              <span className="text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                درمان‌های ثبت‌شده ({toPersianDigits(patientTreatments.length)})
              </span>
              {patientTreatments[0] ? (
                <div className="flex items-center flex-wrap gap-1.5 font-bold text-gray-900 dark:text-white">
                  <span>{patientTreatments[0].title}</span>
                  {patientTreatments[0].toothNumber && (
                    <PalmerToothBadge toothCode={patientTreatments[0].toothNumber} size="xs" tone="indigo" />
                  )}
                </div>
              ) : (
                <p className="text-gray-500">درمانی ثبت نشده</p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-fuchsia-50/60 dark:bg-fuchsia-900/20 border border-fuchsia-100 dark:border-fuchsia-800/50 space-y-1">
              <span className="text-[10px] font-bold text-fuchsia-700 dark:text-fuchsia-300">
                خط روند لابراتوار ({toPersianDigits(patientLabs.length)})
              </span>
              {patientLabs[0] ? (
                <div className="flex items-center flex-wrap gap-1.5 font-bold text-gray-900 dark:text-white">
                  <span>{patientLabs[0].labName}</span>
                  {patientLabs[0].toothNumber && (
                    <PalmerToothBadge toothCode={patientLabs[0].toothNumber} size="xs" tone="violet" />
                  )}
                  <span>— {LAB_STATUS_LABELS[patientLabs[0].status] || patientLabs[0].status}</span>
                </div>
              ) : (
                <p className="text-gray-500">سفارش فعالی ندارد</p>
              )}
            </div>

            <div className="p-3 rounded-xl bg-cyan-50/60 dark:bg-cyan-900/20 border border-cyan-100 dark:border-cyan-800/50 space-y-1">
              <span className="text-[10px] font-bold text-cyan-700 dark:text-cyan-300">
                خط روند ایمپلنت ({toPersianDigits(patientImplants.length)})
              </span>
              {patientImplants[0] ? (
                <div className="flex items-center flex-wrap gap-1.5 font-bold text-gray-900 dark:text-white">
                  <PalmerToothBadge toothCode={patientImplants[0].toothNumber} size="xs" tone="sky" />
                  <span>({patientImplants[0].brand})</span>
                  <span>— {IMPLANT_STAGE_LABELS[patientImplants[0].stage] || patientImplants[0].stage}</span>
                </div>
              ) : (
                <p className="text-gray-500">کیس ایمپلنتی ندارد</p>
              )}
            </div>
          </div>
        </div>

        {/* Treated Tooth Numbers (L-Palmer) & Inline Quick Clinical Treatment Entry */}
        <div
          data-testid="patient-profile-teeth-summary"
          className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-emerald-200/80 dark:border-emerald-900/40 shadow-sm space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
                <Stethoscope className="w-4 h-4 text-emerald-600" /> شماره دندان‌ها (نماد L پالمر) و امور درمانی در پرونده
              </h3>
              <p className="text-[11px] text-gray-500 mt-0.5">
                {treatedTeethList.length > 0
                  ? `${toPersianDigits(treatedTeethList.length)} دندان دارای سابقه ثبت‌شده در پرونده`
                  : 'هنوز شماره دندانی در پرونده ثبت نشده است'}
              </p>
            </div>
            {canRecordTreatments && (
              <button
                type="button"
                data-testid="profile-toggle-quick-treatment-btn"
                onClick={() => {
                  triggerHaptic('light');
                  setIsQuickTreatmentOpen((v) => !v);
                }}
                className="tactile-key px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1 shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>ثبت سریع شماره دندان و درمان در پرونده</span>
              </button>
            )}
          </div>

          {treatedTeethList.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {treatedTeethList.map((tooth) => (
                <React.Fragment key={tooth}>
                  <PalmerToothBadge toothCode={tooth} tone="emerald" showDescription />
                </React.Fragment>
              ))}
            </div>
          )}

          {/* Live Patient Anatomical Palmer Odontogram */}
          <div data-testid="patient-profile-live-dental-chart">
            <DentalChart
              compact
              selectedTooth={selectedProfileTooth}
              toothStates={livePatient.toothStates}
              toothTreatmentCounts={patientToothCounts}
              treatmentRecords={patientTreatments}
              treatmentPlans={treatmentPlans}
              implantCases={patientImplants}
              labOrders={patientLabs}
              isPediatric={jalaliAgeInfo?.isPediatric}
              onToothClick={(quadrant, number, surface) => {
                const code = `${quadrant}${number}`;
                setSelectedProfileTooth({ quadrant, number });
                setQuickToothNumber(code);
                setPlanTooth(code);
                if (surface && canRecordTreatments) {
                  const mapKey: Record<string, 'mesial' | 'distal' | 'occlusal' | 'buccal' | 'lingual'> = {
                    M: 'mesial',
                    D: 'distal',
                    O: 'occlusal',
                    B: 'buccal',
                    L: 'lingual',
                  };
                  const sKey = mapKey[surface.toUpperCase()];
                  if (sKey) {
                    const existingState = livePatient.toothStates?.find((ts) => ts.toothNumber === code) || {
                      toothNumber: code,
                      status: 'DECAYED' as const,
                      surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false },
                    };
                    updatePatientToothState(livePatient.id, {
                      ...existingState,
                      status: existingState.status === 'HEALTHY' ? 'DECAYED' : existingState.status,
                      surfaces: {
                        ...existingState.surfaces,
                        [sKey]: !existingState.surfaces[sKey],
                      },
                    });
                    return;
                  }
                }
                if (canRecordTreatments && !surface) {
                  setIsQuickTreatmentOpen(true);
                }
              }}
            />
          </div>

          {isQuickTreatmentOpen && (
            <form
              data-testid="profile-quick-treatment-form"
              onSubmit={handleQuickAddTreatment}
              className="p-3 rounded-xl bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/60 space-y-3"
            >
              {/* 1-Tap L-Palmer Cross Picker */}
              <div
                data-testid="profile-quick-palmer-picker"
                className="p-2.5 rounded-xl bg-white dark:bg-gray-900 border border-emerald-200/80 dark:border-emerald-800/60 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  <span>انتخاب سریع یک‌لمسی دندان (چارت L پالمر):</span>
                  <PalmerToothBadge toothCode={quickToothNumber} size="xs" tone="emerald" showDescription />
                </div>
                <div dir="ltr" className="grid grid-cols-2 gap-1.5">
                  {ALL_PALMER_QUADRANTS.map((quad) => (
                    <div
                      key={quad.id}
                      className={cn(
                        'p-1.5 rounded-lg bg-slate-50 dark:bg-slate-800/80 flex flex-wrap gap-1 justify-center',
                        quad.id === 'UR' && 'border-r-2 border-b-2 border-emerald-500/60',
                        quad.id === 'UL' && 'border-l-2 border-b-2 border-emerald-500/60',
                        quad.id === 'LR' && 'border-r-2 border-t-2 border-emerald-500/60',
                        quad.id === 'LL' && 'border-l-2 border-t-2 border-emerald-500/60'
                      )}
                    >
                      {quad.permanent.map((num) => {
                        const code = `${quad.id}${num}`;
                        const active = parsePalmerTooth(quickToothNumber)?.canonical === code;
                        return (
                          <button
                            key={code}
                            type="button"
                            onClick={() => {
                              triggerHaptic('light');
                              setQuickToothNumber(code);
                            }}
                            className={cn(
                              'w-6 h-6 rounded text-[10px] font-black transition-all',
                              active
                                ? 'bg-emerald-600 text-white shadow-xs'
                                : 'bg-white dark:bg-gray-700 text-gray-700 dark:text-gray-200 hover:bg-emerald-100'
                            )}
                          >
                            {toPersianDigits(num)}
                          </button>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 dark:text-gray-300 mb-1">
                    شماره دندان (پالمر / ناحیه) *
                  </label>
                  <input
                    required
                    data-testid="profile-quick-tooth-input"
                    value={quickToothNumber}
                    onChange={(e) => setQuickToothNumber(e.target.value)}
                    placeholder="مثال: UR6 یا ۶ بالا راست"
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-emerald-200 dark:border-gray-700 text-xs font-bold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 dark:text-gray-300 mb-1">
                    نوع درمان / اقدام بالینی (تعرفه کلینیک) *
                  </label>
                  <select
                    data-testid="profile-quick-procedure-select"
                    value={quickProcedureTitle}
                    onChange={(e) => {
                      const val = e.target.value;
                      setQuickProcedureTitle(val);
                      const matched = procedureOptions.find((p) => p.title === val);
                      if (matched) setQuickFee(String(matched.defaultFee));
                    }}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-emerald-200 dark:border-gray-700 text-xs font-bold"
                  >
                    {procedureOptions.map((opt) => (
                      <option key={opt.title} value={opt.title}>
                        {opt.title} ({toPersianDigits(opt.defaultFee.toLocaleString())} ت)
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 dark:text-gray-300 mb-1">
                    پزشک معالج *
                  </label>
                  <select
                    data-testid="profile-quick-doctor-select"
                    value={quickDoctorId}
                    onChange={(e) => setQuickDoctorId(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-emerald-200 dark:border-gray-700 text-xs font-bold"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-gray-600 dark:text-gray-300 mb-1">
                    هزینه درمان (تومان) {!canEditPrices && '• قفل تعرفه'}
                  </label>
                  <input
                    data-testid="profile-quick-fee-input"
                    value={quickFee}
                    readOnly={!canEditPrices}
                    onChange={(e) => canEditPrices && setQuickFee(e.target.value)}
                    dir="ltr"
                    className={cn(
                      'w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-emerald-200 dark:border-gray-700 text-xs font-mono',
                      !canEditPrices && 'opacity-75 cursor-not-allowed'
                    )}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsQuickTreatmentOpen(false)}
                  className="px-3 py-1.5 rounded-lg bg-white dark:bg-gray-800 text-gray-600 text-xs font-bold"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  data-testid="profile-quick-treatment-submit-btn"
                  disabled={isSavingQuickTreatment}
                  className="px-4 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm"
                >
                  {isSavingQuickTreatment ? 'در حال ثبت...' : 'ثبت دندان و درمان در پرونده'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Proposed Treatment Plan Section */}
        <div
          data-testid="patient-profile-treatment-plans"
          className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-indigo-100 dark:border-indigo-900/40 shadow-sm space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <ClipboardList className="w-4 h-4 text-indigo-600" />
              طرح درمان پیشنهادی بیمار ({toPersianDigits(treatmentPlans.length)})
            </h3>
            {canRecordTreatments && (
              <button
                type="button"
                data-testid="profile-add-plan-toggle-btn"
                onClick={() => {
                  triggerHaptic('light');
                  setIsPlanFormOpen((v) => !v);
                }}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" /> افزودن به طرح درمان
              </button>
            )}
          </div>

          {isPlanFormOpen && (
            <form
              onSubmit={handleAddTreatmentPlan}
              className="p-3 rounded-xl bg-indigo-50/50 dark:bg-indigo-950/30 border border-indigo-200/80 dark:border-indigo-800/60 grid grid-cols-1 sm:grid-cols-4 gap-2 items-end"
            >
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  دندان (پالمر)
                </label>
                <select
                  data-testid="profile-plan-tooth-select"
                  value={planTooth}
                  onChange={(e) => setPlanTooth(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-indigo-200 dark:border-gray-700 text-xs font-bold"
                >
                  {ALL_PALMER_QUADRANTS.flatMap((q) =>
                    q.permanent.map((num) => (
                      <option key={`${q.id}${num}`} value={`${q.id}${num}`}>
                        {toPersianDigits(num)} {q.label} ({q.id}
                        {num})
                      </option>
                    ))
                  )}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  درمان پیشنهادی
                </label>
                <select
                  value={planTitle}
                  onChange={(e) => {
                    setPlanTitle(e.target.value);
                    const m = procedureOptions.find((o) => o.title === e.target.value);
                    if (m) setPlanFee(String(m.defaultFee));
                  }}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-indigo-200 dark:border-gray-700 text-xs font-bold"
                >
                  {procedureOptions.map((o) => (
                    <option key={o.title} value={o.title}>
                      {o.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  برآورد هزینه (تومان)
                </label>
                <input
                  value={planFee}
                  readOnly={!canEditPrices}
                  onChange={(e) => canEditPrices && setPlanFee(e.target.value)}
                  dir="ltr"
                  className="w-full px-2.5 py-1.5 rounded-lg bg-white dark:bg-gray-800 border border-indigo-200 dark:border-gray-700 text-xs font-mono"
                />
              </div>
              <button
                type="submit"
                data-testid="profile-plan-submit-btn"
                className="px-3 py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
              >
                ثبت در طرح درمان
              </button>
            </form>
          )}

          {treatmentPlans.length > 0 && (
            <div className="space-y-2">
              {treatmentPlans.map((plan) => (
                <div
                  key={plan.id}
                  className="p-2.5 rounded-xl bg-gray-50 dark:bg-gray-900 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center flex-wrap gap-2">
                    <PalmerToothBadge toothCode={plan.toothNumber} size="sm" tone="indigo" showDescription />
                    <span className="font-bold text-gray-900 dark:text-white">{plan.title}</span>
                    {canViewFinance && (
                      <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 tabular-nums">
                        {toPersianDigits(plan.estimatedFee.toLocaleString())} تومان
                      </span>
                    )}
                  </div>
                  {plan.status === 'COMPLETED' ? (
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-black flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> انجام شده
                    </span>
                  ) : (
                    canRecordTreatments && (
                      <button
                        type="button"
                        data-testid={`convert-plan-to-treatment-${plan.id}`}
                        onClick={() => handleConvertPlanToTreatment(plan)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold"
                      >
                        تبدیل به درمان انجام‌شده
                      </button>
                    )
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Complete Clinical & Demographic Details Card */}
        <div
          data-testid="patient-profile-demographics-card"
          className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 shadow-sm space-y-2.5 text-xs"
        >
          <h3 className="font-black text-gray-900 dark:text-white flex items-center gap-1.5">
            <FileText className="w-4 h-4 text-indigo-600" /> مشخصات کامل هویتی، تماس، بیمه دوگانه و آدرس پرونده
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-gray-700 dark:text-gray-300">
            <div>
              <span className="text-gray-500">کد ملی: </span>
              <strong className="font-mono">{livePatient.nationalId ? toPersianDigits(livePatient.nationalId) : '—'}</strong>
            </div>
            <div>
              <span className="text-gray-500">شماره تماس دوم: </span>
              {livePatient.secondaryPhone ? (
                <a
                  href={`tel:${livePatient.secondaryPhone}`}
                  data-testid="patient-profile-secondary-phone-link"
                  dir="ltr"
                  className="font-mono font-bold text-indigo-600 dark:text-indigo-400 underline"
                >
                  {toPersianDigits(livePatient.secondaryPhone)}
                </a>
              ) : (
                <strong>—</strong>
              )}
            </div>
            {(livePatient.basicInsuranceName || insurance) && (
              <div className="sm:col-span-2">
                <span className="text-gray-500">پوشش بیمه: </span>
                <strong>
                  {[livePatient.basicInsuranceName, insurance?.name].filter(Boolean).join(' + ')}
                  {livePatient.insurancePolicyNumber ? ` • شماره بیمه‌نامه: ${toPersianDigits(livePatient.insurancePolicyNumber)}` : ''}
                  {livePatient.insuranceReferralCode ? ` • معرفی‌نامه: ${toPersianDigits(livePatient.insuranceReferralCode)}` : ''}
                </strong>
              </div>
            )}
            {(livePatient.birthDate || jalaliAgeInfo) && (
              <div>
                <span className="text-gray-500">تاریخ تولد / سن: </span>
                <strong>
                  {livePatient.birthDate ? toPersianDigits(livePatient.birthDate) : ''}
                  {jalaliAgeInfo ? ` (${jalaliAgeInfo.label})` : ''}
                </strong>
              </div>
            )}
            {livePatient.fatherName && (
              <div>
                <span className="text-gray-500">نام پدر: </span>
                <strong>{livePatient.fatherName}</strong>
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
                <MapPin className="w-3.5 h-3.5 text-indigo-600 shrink-0 mt-0.5" />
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
            {livePatient.patientTags && livePatient.patientTags.length > 0 && (
              <div className="sm:col-span-2 flex flex-wrap gap-1 pt-1">
                {livePatient.patientTags.map((tag) => (
                  <span
                    key={tag}
                    className="px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        </div>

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
                    className="px-3.5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-bold text-xs flex items-center gap-1.5"
                  >
                    <PlayCircle className="w-4 h-4" /> شروع جلسه درمان
                  </button>
                </div>
              )}

            {/* Complete Recorded Treatments List on Patient Card with L-Palmer */}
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
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-bold text-gray-900 dark:text-white">{t.title}</span>
                          {t.toothNumber && <PalmerToothBadge toothCode={t.toothNumber} size="xs" tone="indigo" showDescription />}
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
                        <span className="font-black text-indigo-700 dark:text-indigo-300 tabular-nums">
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

            {/* Manager-Only Governance: Merge Duplicate Files & Delete Patient */}
            {canManageStaff && (
              <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-3 text-xs">
                <h3 className="font-black text-slate-800 dark:text-slate-100">ابزار مدیریتی پرونده (ویژه مدیر)</h3>
                {duplicateCandidates.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      پرونده‌های مشکوک به تکرار ({toPersianDigits(duplicateCandidates.length)} مورد):
                    </p>
                    {duplicateCandidates.map((dup) => (
                      <div
                        key={dup.id}
                        className="p-2 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 flex items-center justify-between gap-2"
                      >
                        <div>
                          <span className="font-bold text-slate-900 dark:text-white">
                            {dup.firstName} {dup.lastName}
                          </span>
                          <span className="text-[10px] text-slate-500 mr-2 font-mono">
                            {toPersianDigits(dup.fileNumber)} • {toPersianDigits(dup.mobile)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            triggerHaptic('medium');
                            await mergeDuplicatePatients(livePatient.id, dup.id);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-bold flex items-center gap-1"
                        >
                          <GitMerge className="w-3 h-3" /> ادغام در این پرونده
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="pt-1 flex items-center justify-between">
                  <span className="text-[11px] text-slate-500">حذف کامل پرونده فقط با تایید مدیر کلینیک</span>
                  {!confirmDeleteStep ? (
                    <button
                      type="button"
                      data-testid="profile-delete-patient-btn"
                      onClick={() => setConfirmDeleteStep(true)}
                      className="px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-bold flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> حذف پرونده
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteStep(false)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold"
                      >
                        لغو
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          triggerHaptic('warning');
                          const ok = await deletePatient(livePatient.id);
                          if (ok) onClose();
                        }}
                        className="px-3 py-1 rounded-lg bg-rose-600 text-white font-bold"
                      >
                        تایید حذف قطعی
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: FINANCE, CHEQUES & INSTALLMENTS */}
        {activeTab === 'FINANCE' &&
          (!canViewFinance ? (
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
                                className="font-mono font-bold px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 select-all"
                              >
                                {tx.trackingCode}
                              </span>
                            )}
                          </div>
                        </div>
                        <span
                          className={cn(
                            'font-black tabular-nums shrink-0',
                            tx.type === 'PAYMENT'
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : tx.type === 'DEBT'
                              ? 'text-rose-600 dark:text-rose-400'
                              : tx.type === 'INSTALLMENT'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-violet-600 dark:text-violet-400'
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
                              className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 select-all"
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
                        <span className="text-[10px] font-bold text-indigo-600">{c.status}</span>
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
                              className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 select-all"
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
          ))}

        {/* TAB 3: LAB & IMPLANT */}
        {activeTab === 'LAB_IMPLANT' && (
          <div className="space-y-4">
            <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-2.5">
              <h3 className="font-black text-sm text-gray-900 dark:text-white flex items-center gap-2">
                <FlaskConical className="w-4 h-4 text-fuchsia-600" /> سفارش‌های لابراتوار ({toPersianDigits(patientLabs.length)})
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
                        <p className="font-bold">{l.labName}</p>
                        {l.toothNumber && <PalmerToothBadge toothCode={l.toothNumber} size="xs" tone="violet" />}
                        {l.trackingCode && (
                          <span
                            dir="ltr"
                            className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 select-all"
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
                      className="px-2.5 py-1.5 rounded-xl bg-fuchsia-50 dark:bg-fuchsia-900/30 text-fuchsia-700 dark:text-fuchsia-200 border border-fuchsia-200 dark:border-fuchsia-800 text-xs font-bold outline-none"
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
                        <PalmerToothBadge toothCode={imp.toothNumber} size="xs" tone="sky" showDescription />
                        <p className="font-bold">
                          • {imp.brand} {imp.model || ''}
                        </p>
                        {imp.trackingCode && (
                          <span
                            dir="ltr"
                            className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 select-all"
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

        {/* TAB 4: IMAGES & DIRECT UPLOAD */}
        {activeTab === 'IMAGES' && (
          <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-black text-sm text-gray-900 dark:text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-indigo-600" /> تصاویر رادیوگرافی و مدارک ({toPersianDigits(images.length)})
              </h3>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={imageModality}
                  onChange={(e) => setImageModality(e.target.value as PatientImage['modality'])}
                  className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-xs font-bold"
                >
                  <option value="OPG">OPG</option>
                  <option value="PA">PA تک‌دندان</option>
                  <option value="CBCT">CBCT</option>
                  <option value="INTRAORAL">فوتوگرافی داخل دهانی</option>
                  <option value="DOCUMENT">مدرک / بیمه‌نامه</option>
                </select>
                <input
                  value={imageTitleInput}
                  onChange={(e) => setImageTitleInput(e.target.value)}
                  placeholder="عنوان تصویر (اختیاری)"
                  className="px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                />
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleDirectImageFileChange}
                  className="hidden"
                />
                <button
                  type="button"
                  data-testid="profile-direct-image-upload-btn"
                  onClick={() => imageInputRef.current?.click()}
                  className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center gap-1"
                >
                  <Upload className="w-3.5 h-3.5" /> بارگذاری مستقیم عکس / رادیوگرافی
                </button>
              </div>
            </div>
            {imageUploadError && (
              <p
                role="alert"
                data-testid="profile-image-upload-error"
                className="text-xs font-bold text-rose-600 bg-rose-50 dark:bg-rose-950/40 px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-800"
              >
                {imageUploadError}
              </p>
            )}
            {images.length === 0 ? (
              <p className="text-xs text-gray-500">
                تصویری ثبت نشده است. با دکمه بالا می‌توانید مستقیماً OPG، PA یا مدارک بیمار را بارگذاری کنید.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {images.map((img) => (
                  <div key={img.id} className="rounded-2xl overflow-hidden border border-gray-200 dark:border-gray-700 relative group">
                    <img src={img.dataUrl} alt={img.title} className="w-full h-32 object-cover bg-slate-900" />
                    <div className="p-2 text-xs flex items-center justify-between gap-1">
                      <div className="min-w-0">
                        <p className="font-bold truncate">{img.title}</p>
                        <p className="text-[10px] text-gray-500">
                          {img.modality} • {formatJalaliShort(img.date)}
                        </p>
                      </div>
                      {canManageStaff && (
                        <button
                          type="button"
                          data-testid={`profile-delete-image-${img.id}`}
                          onClick={() => {
                            triggerHaptic('warning');
                            deletePatientImage(img.id);
                          }}
                          title="حذف تصویر"
                          className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Edit Patient Modal — 100dvh Full-Screen on Mobile with Sticky Thumb-Zone Footer */}
      {isEditOpen && (
        <div
          data-testid="patient-edit-modal"
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-none sm:rounded-3xl shadow-2xl overflow-hidden h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col">
            <div className="px-5 py-3.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0 sticky top-0 bg-white dark:bg-slate-900 z-10">
              <h3 className="font-black text-sm text-slate-900 dark:text-white">ویرایش مشخصات بیمار و تکمیل پرونده</h3>
              <button
                type="button"
                onClick={() => setIsEditOpen(false)}
                className="p-2 rounded-full bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="flex-1 flex flex-col min-h-0 overflow-hidden">
              <div className="flex-1 p-4 sm:p-5 space-y-3 overflow-y-auto min-h-0">
                {/* AI Voice Smart Auto-Fill Assistant Bar */}
                <div
                  data-testid="patient-ai-voice-intake-box"
                  className="p-3 rounded-2xl bg-gradient-to-l from-indigo-50 via-sky-50 to-teal-50 dark:from-indigo-950/40 dark:via-sky-950/30 dark:to-teal-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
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
                          : 'bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm'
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
                      className="flex-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-800 border border-indigo-200 dark:border-indigo-800 text-xs"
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
                    <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">{voiceStatusMsg}</p>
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
                      کد ملی (۱۰ رقمی)
                    </label>
                    <input
                      data-testid="patient-input-nationalId"
                      value={editForm.nationalId}
                      onChange={(e) => setEditForm((p) => ({ ...p, nationalId: e.target.value }))}
                      placeholder="کد ملی ۱۰ رقمی"
                      dir="ltr"
                      className={cn(
                        'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border text-xs font-mono',
                        isEditNationalIdInvalid
                          ? 'border-rose-400 focus:ring-1 focus:ring-rose-500'
                          : 'border-slate-200 dark:border-slate-700'
                      )}
                    />
                    {isEditNationalIdInvalid && (
                      <p data-testid="patient-nationalId-error" className="text-[10px] font-bold text-rose-600 mt-1">
                        کد ملی با رقم کنترل ایران مطابقت ندارد.
                      </p>
                    )}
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

                {/* Row 2B: Father Name, BirthDate & BloodType */}
                <div className="grid grid-cols-3 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">نام پدر</label>
                    <input
                      value={editForm.fatherName}
                      onChange={(e) => setEditForm((p) => ({ ...p, fatherName: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">تولد شمسی</label>
                    <input
                      value={editForm.birthDate}
                      onChange={(e) => setEditForm((p) => ({ ...p, birthDate: e.target.value }))}
                      placeholder="1370/01/01"
                      dir="ltr"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">گروه خونی</label>
                    <select
                      value={editForm.bloodType}
                      onChange={(e) => setEditForm((p) => ({ ...p, bloodType: e.target.value }))}
                      dir="ltr"
                      className="w-full px-2 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    >
                      <option value="">—</option>
                      {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bt) => (
                        <option key={bt} value={bt}>
                          {bt}
                        </option>
                      ))}
                    </select>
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
                      className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold flex items-center gap-1 hover:bg-indigo-100"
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

                {/* Row 5: Dual Insurance (Basic + Supplementary + Policy + Referral Code) */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      بیمه پایه (تأمین/سلامت/مسلح)
                    </label>
                    <input
                      list="edit-basic-insurances"
                      data-testid="patient-input-basicInsurance"
                      value={editForm.basicInsuranceName}
                      onChange={(e) => setEditForm((p) => ({ ...p, basicInsuranceName: e.target.value }))}
                      placeholder="مثال: بیمه تأمین اجتماعی"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                    />
                    <datalist id="edit-basic-insurances">
                      {BASIC_INSURANCES.map((b) => (
                        <option key={b} value={b} />
                      ))}
                    </datalist>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      بیمه تکمیلی
                    </label>
                    <select
                      value={editForm.insuranceId}
                      onChange={(e) => setEditForm((p) => ({ ...p, insuranceId: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                    >
                      <option value="">آزاد (بدون بیمه تکمیلی)</option>
                      {insurances.map((ins) => (
                        <option key={ins.id} value={ins.id}>
                          {ins.name} ({toPersianDigits(ins.coveragePercent)}٪)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      شماره بیمه‌نامه
                    </label>
                    <input
                      data-testid="patient-input-insurancePolicyNumber"
                      value={editForm.insurancePolicyNumber}
                      onChange={(e) => setEditForm((p) => ({ ...p, insurancePolicyNumber: e.target.value }))}
                      dir="ltr"
                      placeholder="POL-..."
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      کد معرفی‌نامه بیمه
                    </label>
                    <input
                      data-testid="patient-input-insuranceReferralCode"
                      value={editForm.insuranceReferralCode}
                      onChange={(e) => setEditForm((p) => ({ ...p, insuranceReferralCode: e.target.value }))}
                      dir="ltr"
                      placeholder="کد معرفی‌نامه"
                      className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                  </div>
                </div>

                {/* Row 5B: Current Medications & Tags */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
                  <div>
                    <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                      برچسب‌های بیمار (با ویرگول جدا کنید)
                    </label>
                    <input
                      value={editForm.patientTagsText}
                      onChange={(e) => setEditForm((p) => ({ ...p, patientTagsText: e.target.value }))}
                      placeholder="VIP، ایمپلنت، اطفال..."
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

                {/* Expanded 7-Item Clinical Safety Checklist */}
                <div className="grid grid-cols-2 gap-2 text-[11px] font-bold pt-1">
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
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      data-testid="patient-flag-anticoagulant"
                      checked={editForm.anticoagulant}
                      onChange={(e) => setEditForm((p) => ({ ...p, anticoagulant: e.target.checked }))}
                    />
                    رقیق‌کننده خون (وارفارین/آسپرین)
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      data-testid="patient-flag-pregnantOrNursing"
                      checked={editForm.pregnantOrNursing}
                      onChange={(e) => setEditForm((p) => ({ ...p, pregnantOrNursing: e.target.checked }))}
                    />
                    بارداری / شیردهی
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      data-testid="patient-flag-cardiacProphylaxis"
                      checked={editForm.cardiacProphylaxis}
                      onChange={(e) => setEditForm((p) => ({ ...p, cardiacProphylaxis: e.target.checked }))}
                    />
                    قلبی / پروفیلاکسی آنتی‌بیوتیک
                  </label>
                  <label className="flex items-center gap-1.5">
                    <input
                      type="checkbox"
                      data-testid="patient-flag-infectiousRisk"
                      checked={editForm.infectiousRisk}
                      onChange={(e) => setEditForm((p) => ({ ...p, infectiousRisk: e.target.checked }))}
                    />
                    احتیاط بیماری‌های عفونی
                  </label>
                  <label className="flex items-center gap-1.5 col-span-2">
                    <input
                      type="checkbox"
                      data-testid="patient-flag-bisphosphonate"
                      checked={editForm.bisphosphonate}
                      onChange={(e) => setEditForm((p) => ({ ...p, bisphosphonate: e.target.checked }))}
                    />
                    مصرف بیس‌فسفونات / پوکی استخوان
                  </label>
                </div>
              </div>

              {/* Sticky Thumb-Zone Footer Action Bar */}
              <div
                data-testid="patient-edit-sticky-footer"
                className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0"
              >
                <button
                  type="submit"
                  data-testid="patient-edit-save-btn"
                  className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm shadow-md shadow-indigo-600/20"
                >
                  ذخیره تغییرات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Digital Consent Signature Modal */}
      {isConsentModalOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-sm flex items-center gap-2">
                <PenTool className="w-4 h-4 text-violet-600" /> رضایت‌نامه آگاهانه و امضای دیجیتال
              </h3>
              <button
                onClick={() => setIsConsentModalOpen(false)}
                className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4 flex-1 overflow-y-auto">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setConsentType('GENERAL')}
                  className={cn(
                    'flex-1 py-2 text-xs font-bold rounded-xl border',
                    consentType === 'GENERAL'
                      ? 'bg-indigo-50 border-indigo-600 text-indigo-700'
                      : 'border-slate-200 text-slate-500'
                  )}
                >
                  درمان عمومی
                </button>
                <button
                  type="button"
                  onClick={() => setConsentType('IMPLANT')}
                  className={cn(
                    'flex-1 py-2 text-xs font-bold rounded-xl border',
                    consentType === 'IMPLANT'
                      ? 'bg-indigo-50 border-indigo-600 text-indigo-700'
                      : 'border-slate-200 text-slate-500'
                  )}
                >
                  جراحی ایمپلنت
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                اینجانب {livePatient.firstName} {livePatient.lastName} با کد ملی {livePatient.nationalId || '—'} پس از دریافت توضیحات پزشک معالج، رضایت کامل خود را جهت شروع درمان اعلام می‌نمایم.
              </p>
              <SignaturePad value={consentSignature} onChange={setConsentSignature} />
            </div>
            <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 shrink-0">
              <button
                type="button"
                onClick={handleSaveAndPrintConsent}
                className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm flex items-center justify-center gap-2"
              >
                <Printer className="w-4 h-4" /> ثبت امضا و چاپ رضایت‌نامه رسمی A4
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Print Prescription Modal — 100dvh Full-Screen on Mobile */}
      {isRxOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[120] bg-slate-900/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-sm flex items-center gap-2">
                <Pill className="w-4 h-4 text-indigo-600" /> صدور و چاپ نسخه دارویی
              </h3>
              <button onClick={() => setIsRxOpen(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3 flex-1 overflow-y-auto">
              <textarea
                rows={7}
                value={rxText}
                onChange={(e) => setRxText(e.target.value)}
                className="w-full p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
            </div>
            <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 shrink-0">
              <button
                onClick={handlePrintPrescription}
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center justify-center gap-2"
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

      {isPaymentModalOpen && canViewFinance && (
        <PaymentModal
          patientId={livePatient.id}
          defaultAmount={finSummary.remainingDebt > 0 ? finSummary.remainingDebt : 0}
          onClose={() => setIsPaymentModalOpen(false)}
        />
      )}

      {isApptModalOpen && (
        <AddAppointmentModal
          initialPatientId={livePatient.id}
          initialDate={new Date()}
          onClose={() => setIsApptModalOpen(false)}
        />
      )}
    </div>
  );
}

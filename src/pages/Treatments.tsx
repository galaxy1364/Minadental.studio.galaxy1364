import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Stethoscope,
  User,
  Search,
  ChevronLeft,
  Plus,
  Check,
  Pill,
  FileText,
  Beaker,
  Banknote,
  ShieldAlert,
  AlertTriangle,
  Info,
  Hash,
  Mic,
  Sparkles,
  Clock,
  Layers,
  X,
  CreditCard,
} from 'lucide-react';
import { useAppStore } from '../store';
import { DentalChart } from '../components/DentalChart';
import { PalmerToothBadge } from '../components/PalmerToothBadge';
import { PaymentModal } from '../components/PaymentModal';
import { cn, toPersianDigits, triggerHaptic, getPatientMedicalFlags, searchPatients } from '../utils';
import { calculateJalaliAge } from '../utils/palmer';
import { isSameDay, format } from 'date-fns-jalali';
import { useRecentPatients } from '../components/PatientSelectorField';

import {
  calculateBatchTreatmentTotals,
  calculateDoctorShare,
  getMonthlyDoctorProductionBefore,
  getShareModelLabel,
  parseNumericInput,
  getPatientFinancialSummary,
} from '../utils/financeEngine';

type WizardStep = 'PATIENT' | 'CHART' | 'TREATMENT_DETAILS' | 'PREVIEW' | 'CONFIRMATION';

const WIZARD_STEPS = [
  { id: 'PATIENT', label: 'انتخاب بیمار', icon: User },
  { id: 'CHART', label: 'نقشه دندان', icon: Stethoscope },
  { id: 'TREATMENT_DETAILS', label: 'جزئیات درمان', icon: FileText },
  { id: 'PREVIEW', label: 'تایید و ثبت', icon: Check }
];

export default function Treatments() {
  const {
    currentUser,
    patients,
    doctors,
    appointments,
    services,
    treatmentRecords,
    implantCases,
    labOrders,
    financeTransactions,
    cheques,
    installmentPlans,
    canEditPrices,
    canRecordTreatments,
    canViewFinance,
    updatePatientToothState,
    addTreatmentRecord,
    addLabOrder,
    addImplantCase,
  } = useAppStore();
  const [searchParams] = useSearchParams();
  const initialPatientParam = searchParams.get('patientId');

  const [search, setSearch] = useState('');
  const [step, setStep] = useState<WizardStep>(() =>
    initialPatientParam && patients.some((p) => p.id === initialPatientParam) ? 'CHART' : 'PATIENT'
  );
  const patientsById = React.useMemo(() => {
    const map = new Map<string, (typeof patients)[number]>();
    for (let i = 0; i < patients.length; i++) {
      map.set(patients[i].id, patients[i]);
    }
    return map;
  }, [patients]);

  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(() =>
    initialPatientParam && patients.some((p) => p.id === initialPatientParam) ? initialPatientParam : null
  );

  const patientFinSummary = useMemo(() => {
    if (!selectedPatientId) return null;
    return getPatientFinancialSummary(
      selectedPatientId,
      treatmentRecords,
      financeTransactions,
      cheques,
      installmentPlans
    );
  }, [selectedPatientId, treatmentRecords, financeTransactions, cheques, installmentPlans]);
  const [selectedTooth, setSelectedTooth] = useState<{quadrant: string, number: string | number} | null>(null);
  const [isBatchMode, setIsBatchMode] = useState(false);
  const [selectedTeeth, setSelectedTeeth] = useState<Array<{ quadrant: string; number: string | number }>>([]);
  const [batchPricingMode, setBatchPricingMode] = useState<'PER_TOOTH' | 'SPLIT_TOTAL'>('PER_TOOTH');
  const [shareOnDiscountedFee, setShareOnDiscountedFee] = useState(false);
  const [treatmentTab, setTreatmentTab] = useState<'GENERAL' | 'IMPLANT' | 'ENDO' | 'RESTORATION' | 'PROSTHESIS' | 'SURGERY'>('GENERAL');
  const [isChairsideFastMode, setIsChairsideFastMode] = useState(false);
  const [selectedFastServiceId, setSelectedFastServiceId] = useState<string | null>(null);
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isListeningVoiceNote, setIsListeningVoiceNote] = useState(false);
  const [submissionIdempotencyKey, setSubmissionIdempotencyKey] = useState<string>('');
  const [lastTrackingCode, setLastTrackingCode] = useState<string>('');
  const [lastBatchTrackingCodes, setLastBatchTrackingCodes] = useState<string[]>([]);
  const [lastSubmittedNetAmount, setLastSubmittedNetAmount] = useState<number>(0);
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [validationError, setValidationError] = useState<{ doctor?: string; permission?: string; submit?: string }>({});
  const submitLockRef = useRef(false);

  const loggedInDoctor = React.useMemo(() => {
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

  useEffect(() => {
    const pid = searchParams.get('patientId');
    if (pid && patientsById.has(pid) && selectedPatientId !== pid) {
      setSelectedPatientId(pid);
      setStep('CHART');
    } else if (selectedPatientId && !patientsById.has(selectedPatientId)) {
      setSelectedPatientId(null);
      setStep('PATIENT');
    }
  }, [searchParams, patientsById, selectedPatientId]);

  const [treatmentForm, setTreatmentForm] = useState({
    title: '',
    price: '',
    labCost: '',
    discount: '',
    notes: '',
    addToLab: false,
    addToImplant: false,
    addToFinance: true,
    doctorId: '',
  });

  // Auto-select logged-in doctor ONLY when role is DOCTOR (preserves explicit selection requirement for MANAGER)
  useEffect(() => {
    if (currentUser?.role === 'DOCTOR' && loggedInDoctor && !treatmentForm.doctorId) {
      setTreatmentForm((prev) => ({ ...prev, doctorId: loggedInDoctor.id }));
    }
  }, [currentUser?.role, loggedInDoctor, treatmentForm.doctorId]);

  const todayChairsideQueue = React.useMemo(() => {
    const today = new Date();
    return appointments
      .filter((a) => {
        if (a.status === 'CANCELLED' || a.status === 'NO_SHOW') return false;
        const d = new Date(a.date);
        if (Number.isNaN(d.getTime()) || !isSameDay(d, today)) return false;
        if (currentUser?.role === 'DOCTOR' && loggedInDoctor) {
          return a.doctorId === loggedInDoctor.id || a.status === 'IN_UNIT' || a.status === 'ARRIVED';
        }
        return true;
      })
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(0, 6);
  }, [appointments, currentUser?.role, loggedInDoctor]);

  const recentPatients = useRecentPatients(6);

  const filteredPatients = search.trim()
    ? searchPatients(patients, search).slice(0, 15)
    : [];

  const selectedPatient = selectedPatientId ? patientsById.get(selectedPatientId) : undefined;
  const selectedPatientMedicalFlags = getPatientMedicalFlags(selectedPatient);
  const selectedPatientAge = React.useMemo(
    () => calculateJalaliAge(selectedPatient?.birthDate),
    [selectedPatient?.birthDate]
  );

  const selectedPatientTreatments = React.useMemo(
    () => (selectedPatientId ? treatmentRecords.filter((t) => t.patientId === selectedPatientId) : []),
    [treatmentRecords, selectedPatientId]
  );

  const selectedPatientImplants = React.useMemo(
    () => (selectedPatientId ? implantCases.filter((i) => i.patientId === selectedPatientId) : []),
    [implantCases, selectedPatientId]
  );

  const selectedPatientLabs = React.useMemo(
    () => (selectedPatientId ? labOrders.filter((l) => l.patientId === selectedPatientId) : []),
    [labOrders, selectedPatientId]
  );

  const toothTreatmentCounts = React.useMemo(() => {
    const map: Record<string, number> = {};
    if (!selectedPatientId) return map;
    for (const tr of selectedPatientTreatments) {
      if (tr.toothNumber) {
        map[tr.toothNumber] = (map[tr.toothNumber] || 0) + 1;
      }
    }
    return map;
  }, [selectedPatientTreatments, selectedPatientId]);

  const selectedToothCode = selectedTooth ? `${selectedTooth.quadrant}${selectedTooth.number}` : null;
  const selectedToothHistory = React.useMemo(() => {
    if (!selectedPatientId || !selectedToothCode) return [];
    return treatmentRecords.filter(
      (tr) => tr.patientId === selectedPatientId && tr.toothNumber === selectedToothCode
    );
  }, [treatmentRecords, selectedPatientId, selectedToothCode]);

  const activeTargetTeeth = useMemo(() => {
    if (isBatchMode && selectedTeeth.length > 0) return selectedTeeth;
    if (selectedTooth) return [selectedTooth];
    return [];
  }, [isBatchMode, selectedTeeth, selectedTooth]);

  const isMultiToothBatch = isBatchMode && activeTargetTeeth.length > 1;
  const effectiveToothCount = Math.max(1, activeTargetTeeth.length);

  const selectedDoctor = doctors.find(d => d.id === treatmentForm.doctorId) || null;
  const parsedFee = parseNumericInput(treatmentForm.price);
  const parsedLabCost = parseNumericInput(treatmentForm.labCost);
  const rawParsedDiscount = canEditPrices ? parseNumericInput(treatmentForm.discount) : 0;

  const monthlyProductionBefore = React.useMemo(
    () =>
      selectedDoctor
        ? getMonthlyDoctorProductionBefore(treatmentRecords, selectedDoctor.id, new Date().toISOString())
        : 0,
    [treatmentRecords, selectedDoctor]
  );

  const batchSummary = useMemo(
    () =>
      calculateBatchTreatmentTotals({
        toothCount: effectiveToothCount,
        feeInput: parsedFee,
        pricingMode: isMultiToothBatch ? batchPricingMode : 'PER_TOOTH',
        totalDiscountInput: rawParsedDiscount,
        totalLabCostInput: parsedLabCost,
        doctor: selectedDoctor,
        category: treatmentTab,
        monthlyProductionBefore,
        shareOnDiscountedFee,
      }),
    [
      effectiveToothCount,
      parsedFee,
      isMultiToothBatch,
      batchPricingMode,
      rawParsedDiscount,
      parsedLabCost,
      selectedDoctor,
      treatmentTab,
      monthlyProductionBefore,
      shareOnDiscountedFee,
    ]
  );

  const parsedDiscount = batchSummary.totalDiscount;
  const netPatientCharge = batchSummary.totalNetPatientCharge;
  const estimatedDoctorShare =
    effectiveToothCount === 1 && !shareOnDiscountedFee && selectedDoctor
      ? calculateDoctorShare(parsedFee, parsedLabCost, selectedDoctor, undefined, undefined, {
          category: treatmentTab,
          monthlyProductionBefore,
        })
      : batchSummary.totalDoctorShare;

  const resetWizard = () => {
    setStep('PATIENT');
    setSelectedPatientId(null);
    setSelectedTooth(null);
    setIsBatchMode(false);
    setSelectedTeeth([]);
    setBatchPricingMode('PER_TOOTH');
    setSearch('');
    setValidationError({});
    setLastTrackingCode('');
    setLastBatchTrackingCodes([]);
    setLastSubmittedNetAmount(0);
    setSubmissionIdempotencyKey('');
    setTreatmentForm({
      title: '',
      price: '',
      labCost: '',
      discount: '',
      notes: '',
      addToLab: false,
      addToImplant: false,
      addToFinance: true,
      doctorId: currentUser?.role === 'DOCTOR' && loggedInDoctor ? loggedInDoctor.id : '',
    });
  };

  const mapCategoryToStatus = (
    category: string
  ): 'HEALTHY' | 'DECAYED' | 'ROOT_CANAL' | 'CROWN' | 'IMPLANT' | 'EXTRACTED' | 'MISSING' =>
    category === 'ENDO'
      ? 'ROOT_CANAL'
      : category === 'IMPLANT'
        ? 'IMPLANT'
        : category === 'PROSTHESIS'
          ? 'CROWN'
          : category === 'SURGERY'
            ? 'EXTRACTED'
            : 'HEALTHY';

  const handleToggleArchSelection = (arch: 'UPPER' | 'LOWER') => {
    triggerHaptic('light');
    const isPed = Boolean(selectedPatientAge?.isPediatric);
    const nums: (string | number)[] = isPed ? ['E', 'D', 'C', 'B', 'A'] : [8, 7, 6, 5, 4, 3, 2, 1];
    const quads = arch === 'UPPER' ? ['UR', 'UL'] : ['LR', 'LL'];
    const archTeeth = quads.flatMap((q) =>
      (q.endsWith('L') ? [...nums].reverse() : nums).map((num) => ({ quadrant: q, number: num }))
    );
    setSelectedTeeth((prev) => {
      const existing = new Set(prev.map((t) => `${t.quadrant}${t.number}`));
      const allPresent = archTeeth.every((t) => existing.has(`${t.quadrant}${t.number}`));
      if (allPresent) {
        const removeSet = new Set(archTeeth.map((t) => `${t.quadrant}${t.number}`));
        return prev.filter((t) => !removeSet.has(`${t.quadrant}${t.number}`));
      }
      const merged = [...prev];
      for (const t of archTeeth) {
        if (!existing.has(`${t.quadrant}${t.number}`)) {
          merged.push(t);
        }
      }
      return merged;
    });
  };

  const handleProceedBatchFromChart = () => {
    if (selectedTeeth.length === 0) return;
    triggerHaptic('medium');
    setSelectedTooth(selectedTeeth[0]);
    if (isChairsideFastMode && selectedFastServiceId) {
      const fastSrv = services.find((s) => s.id === selectedFastServiceId);
      if (fastSrv) {
        setTreatmentTab(fastSrv.category);
        selectTreatmentAndProceed(
          fastSrv.title,
          fastSrv.defaultFee.toLocaleString(),
          mapCategoryToStatus(fastSrv.category),
          fastSrv.defaultLabCost,
          selectedTeeth[0]
        );
        return;
      }
    }
    setStep('TREATMENT_DETAILS');
  };

  const handleSelectTooth = (quadrant: string, number: string | number) => {
    const targetTooth = { quadrant, number };
    if (isBatchMode) {
      triggerHaptic('light');
      const code = `${quadrant}${number}`;
      setSelectedTeeth((prev) => {
        const exists = prev.some((t) => `${t.quadrant}${t.number}` === code);
        const next = exists
          ? prev.filter((t) => `${t.quadrant}${t.number}` !== code)
          : [...prev, targetTooth];
        setSelectedTooth(next[0] || null);
        return next;
      });
      return;
    }

    setSelectedTooth(targetTooth);
    if (isChairsideFastMode && selectedFastServiceId) {
      const fastSrv = services.find((s) => s.id === selectedFastServiceId);
      if (fastSrv) {
        setTreatmentTab(fastSrv.category);
        selectTreatmentAndProceed(
          fastSrv.title,
          fastSrv.defaultFee.toLocaleString(),
          mapCategoryToStatus(fastSrv.category),
          fastSrv.defaultLabCost,
          targetTooth
        );
        return;
      }
    }
    setStep('TREATMENT_DETAILS');
  };

  const handleToggleSurface = (surface: 'mesial' | 'distal' | 'occlusal' | 'buccal' | 'lingual') => {
    if (!selectedPatientId || activeTargetTeeth.length === 0) return;
    triggerHaptic('light');

    const primaryRef = activeTargetTeeth[0];
    const primaryCode = `${primaryRef.quadrant}${primaryRef.number}`;
    const primaryExisting = selectedPatient?.toothStates?.find(ts => ts.toothNumber === primaryCode);
    const nextSurfaceVal = !(primaryExisting?.surfaces[surface] || false);

    for (const toothRef of activeTargetTeeth) {
      const toothNumber = `${toothRef.quadrant}${toothRef.number}`;
      const existingState = selectedPatient?.toothStates?.find(ts => ts.toothNumber === toothNumber) || {
        toothNumber,
        status: 'DECAYED',
        surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false }
      };

      updatePatientToothState(selectedPatientId, {
        ...existingState,
        status: existingState.status === 'HEALTHY' ? 'DECAYED' : existingState.status,
        surfaces: {
          ...existingState.surfaces,
          [surface]: nextSurfaceVal
        }
      });
    }
  };

  const getToothSurface = (surface: 'mesial' | 'distal' | 'occlusal' | 'buccal' | 'lingual') => {
    if (!selectedPatient || activeTargetTeeth.length === 0) return false;
    const primaryRef = activeTargetTeeth[0];
    const toothNumber = `${primaryRef.quadrant}${primaryRef.number}`;
    const existingState = selectedPatient?.toothStates?.find(ts => ts.toothNumber === toothNumber);
    return existingState?.surfaces[surface] || false;
  };

  const selectTreatmentAndProceed = (
    title: string,
    defaultPrice: string,
    status: 'HEALTHY' | 'DECAYED' | 'ROOT_CANAL' | 'CROWN' | 'IMPLANT' | 'EXTRACTED' | 'MISSING',
    defaultLabCost?: number,
    explicitTooth?: { quadrant: string; number: string | number }
  ) => {
    triggerHaptic('medium');
    setTreatmentForm(prev => ({
      ...prev,
      title,
      price: defaultPrice,
      labCost: defaultLabCost ? defaultLabCost.toLocaleString() : prev.labCost,
      discount: '',
    }));

    const targets = isBatchMode && selectedTeeth.length > 0
      ? selectedTeeth
      : explicitTooth
        ? [explicitTooth]
        : selectedTooth
          ? [selectedTooth]
          : [];

    if (selectedPatientId && targets.length > 0) {
      for (const toothRef of targets) {
        const toothNumber = `${toothRef.quadrant}${toothRef.number}`;
        const existingState = selectedPatient?.toothStates?.find(ts => ts.toothNumber === toothNumber) || {
          toothNumber,
          status: 'HEALTHY',
          surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false }
        };
        updatePatientToothState(selectedPatientId, {
          ...existingState,
          status
        });
      }
    }

    setSubmissionIdempotencyKey(`trt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`);
    setValidationError({});
    setLastTrackingCode('');
    setLastBatchTrackingCodes([]);
    setStep('PREVIEW');
  };

  const handleFinalConfirm = () => {
    triggerHaptic('light');
    if (!canRecordTreatments) {
      setValidationError({
        permission: 'ثبت درمان بالینی فقط برای پزشک یا مدیر مجاز است.',
      });
      return;
    }
    if (!selectedDoctor) {
      setValidationError({
        doctor: 'لطفاً پزشک معالج را انتخاب کنید.',
      });
      return;
    }
    setValidationError({});
    setIsConfirmModalOpen(true);
  };

  const executeFinalSubmit = async () => {
    if (submitLockRef.current || isSubmitting) return;
    if (!canRecordTreatments) {
      setValidationError({ permission: 'ثبت درمان بالینی فقط برای پزشک یا مدیر مجاز است.' });
      setIsConfirmModalOpen(false);
      return;
    }
    if (!selectedDoctor || !selectedPatientId || !treatmentForm.title) {
      setValidationError({ doctor: 'لطفاً پزشک معالج را انتخاب کنید.' });
      setIsConfirmModalOpen(false);
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    triggerHaptic('success');

    try {
      const docId = selectedDoctor.id;
      const idemKey = submissionIdempotencyKey || `trt-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      const targetList = activeTargetTeeth.length > 0 ? activeTargetTeeth : [null];
      const savedTrackingCodes: string[] = [];
      let totalBilledNet = 0;

      for (let idx = 0; idx < targetList.length; idx++) {
        const toothItem = targetList[idx];
        const toothNum = toothItem ? `${toothItem.quadrant}${toothItem.number}` : undefined;
        const breakdown = batchSummary.items[idx] || batchSummary.items[0];
        const itemFee = targetList.length > 1 ? breakdown.fee : parsedFee;
        const itemDiscount = targetList.length > 1 ? breakdown.discount : parsedDiscount;
        const itemLabCost = targetList.length > 1 ? breakdown.labCost : parsedLabCost;
        const itemIdemKey = targetList.length > 1 ? `${idemKey}:batch:${idx}` : idemKey;
        const nowIso = new Date().toISOString();

        const savedTreatment = await addTreatmentRecord(
          {
            patientId: selectedPatientId,
            doctorId: docId,
            toothNumber: toothNum,
            title: treatmentForm.title,
            category: treatmentTab,
            date: nowIso,
            fee: itemFee,
            labCost: itemLabCost,
            discount: itemDiscount,
            shareOnDiscountedFee: shareOnDiscountedFee || undefined,
            notes: treatmentForm.notes.trim() || undefined,
            idempotencyKey: itemIdemKey,
          },
          treatmentForm.addToFinance
        );

        if (savedTreatment.trackingCode) {
          savedTrackingCodes.push(savedTreatment.trackingCode);
        }
        totalBilledNet += Math.max(0, itemFee - itemDiscount);

        if (treatmentForm.addToLab) {
          const expected = new Date(Date.now() + 7 * 86400000).toISOString();
          await addLabOrder({
            patientId: selectedPatientId,
            doctorId: docId,
            toothNumber: toothNum,
            labName: 'لابراتوار دیجیتال پارس دنتال',
            type: 'FIXED',
            sentDate: nowIso,
            expectedDate: expected,
            cost: itemLabCost,
            status: 'SENT',
            idempotencyKey: targetList.length > 1 ? `${idemKey}:lab:${idx}` : `${idemKey}:lab`,
          });
        }

        if (treatmentForm.addToImplant) {
          const nextStage = new Date(Date.now() + 90 * 86400000).toISOString();
          await addImplantCase({
            patientId: selectedPatientId,
            doctorId: docId,
            toothNumber: toothNum || 'UR6',
            brand: 'Straumann / Osstem',
            stage: 'SURGERY',
            surgeryDate: nowIso,
            nextStageDate: nextStage,
            idempotencyKey: targetList.length > 1 ? `${idemKey}:implant:${idx}` : `${idemKey}:implant`,
          });
        }
      }

      setLastTrackingCode(savedTrackingCodes[0] || '');
      setLastBatchTrackingCodes(savedTrackingCodes);
      setLastSubmittedNetAmount(treatmentForm.addToFinance ? totalBilledNet : 0);
      setIsConfirmModalOpen(false);
      setStep('CONFIRMATION');
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'خطا در ثبت درمان. مجدداً تلاش کنید.';
      setValidationError({ submit: msg });
      setIsConfirmModalOpen(false);
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const startVoiceClinicalNote = () => {
    const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SpeechRecognition) return;
    triggerHaptic('light');
    const recognition = new SpeechRecognition();
    recognition.lang = 'fa-IR';
    recognition.continuous = false;
    setIsListeningVoiceNote(true);
    recognition.onresult = (event: any) => {
      const text = event.results?.[0]?.[0]?.transcript || '';
      if (text) {
        setTreatmentForm((p) => ({ ...p, notes: p.notes ? `${p.notes} ${text}` : text }));
      }
      setIsListeningVoiceNote(false);
    };
    recognition.onerror = () => setIsListeningVoiceNote(false);
    recognition.onend = () => setIsListeningVoiceNote(false);
    recognition.start();
  };

  return (
    <div
      data-layout-mode="full-viewport-calm"
      className="min-h-full pb-4 pt-2 px-2 max-w-7xl mx-auto flex flex-col gap-3"
    >
      {/* Mobile Doctor Self-Platform Chairside Workspace */}
      {currentUser?.role === 'DOCTOR' && (
        <div
          data-testid="doctor-mobile-workspace"
          className="rounded-2xl bg-gradient-to-l from-teal-600/10 via-sky-500/5 to-transparent border border-teal-200/80 dark:border-teal-800/60 p-3 space-y-2"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </div>
              <div>
                <p className="text-xs font-black text-slate-900 dark:text-white">
                  میز کار همراه پزشک · {loggedInDoctor?.name || currentUser.name}
                </p>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  انتخاب خودکار پزشک فعال · دسترسی فوری موبایل به بیماران امروز و چارت L-شکل پالمر
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setIsChairsideFastMode(true);
                if (!selectedFastServiceId && services[0]) setSelectedFastServiceId(services[0].id);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-teal-600 text-white text-[11px] font-bold whitespace-nowrap"
            >
              حالت سریع کنار یونیت
            </button>
          </div>
          {todayChairsideQueue.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              {todayChairsideQueue.map((appt) => {
                const pt = appt.patientId ? patientsById.get(appt.patientId) : undefined;
                if (!pt) return null;
                const isActivePt = selectedPatientId === pt.id;
                return (
                  <button
                    key={appt.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedPatientId(pt.id);
                      setStep('CHART');
                    }}
                    className={cn(
                      'px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap border flex items-center gap-1.5 shrink-0',
                      isActivePt
                        ? 'bg-teal-600 text-white border-teal-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                    )}
                  >
                    <Clock className="w-3 h-3 opacity-70" />
                    <span>{pt.firstName} {pt.lastName}</span>
                    <span className="font-mono text-[10px] opacity-80">
                      {toPersianDigits(format(new Date(appt.date), 'HH:mm'))}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Wizard Header */}
      <div className="flex items-center justify-between mb-1">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-900/30 text-teal-600 flex items-center justify-center">
            <Stethoscope className="w-4 h-4" />
          </div>
          <div>
            <h1 className="font-black text-slate-900 dark:text-white text-sm">ثبت درمان</h1>
            <p className="text-[10px] text-slate-500 font-medium">ثبت بالینی با چارت L-شکل پالمر</p>
          </div>
        </div>
        {step !== 'PATIENT' && step !== 'CONFIRMATION' && (
          <button 
            onClick={() => {
              if (step === 'PREVIEW') setStep('TREATMENT_DETAILS');
              else if (step === 'TREATMENT_DETAILS') setStep('CHART');
              else if (step === 'CHART') resetWizard();
            }}
            className="text-[10px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg flex items-center gap-1"
          >
            بازگشت
            <ChevronLeft className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Progress Bar (Interactive Stepper) */}
      {step !== 'CONFIRMATION' && (
        <div className="mb-6 relative">
          <div className="absolute top-1/2 left-4 right-4 h-0.5 bg-slate-200 dark:bg-slate-800 -translate-y-1/2 z-0"></div>
          <div className="relative z-10 flex justify-between">
            {WIZARD_STEPS.map((s, idx) => {
              const currentIndex = WIZARD_STEPS.findIndex(x => x.id === step);
              const isActive = idx <= currentIndex;
              const isCurrent = idx === currentIndex;
              const Icon = s.icon;
              
              return (
                <button
                  key={s.id}
                  disabled={idx > currentIndex}
                  onClick={() => {
                    if (idx < currentIndex) {
                      triggerHaptic('light');
                      setStep(s.id as WizardStep);
                    }
                  }}
                  className="flex flex-col items-center gap-1.5 disabled:cursor-not-allowed group"
                >
                  <div className={cn(
                    "w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm",
                    isActive 
                      ? "bg-teal-600 text-white shadow-teal-500/30" 
                      : "bg-white dark:bg-slate-900 text-slate-400 border border-slate-200 dark:border-slate-800",
                    (idx < currentIndex) && "cursor-pointer hover:bg-teal-700"
                  )}>
                    <Icon className={cn("w-4 h-4 sm:w-5 sm:h-5", isCurrent && "animate-pulse")} />
                  </div>
                  <span className={cn(
                    "text-[9px] sm:text-[10px] font-bold transition-colors",
                    isActive ? "text-teal-700 dark:text-teal-400" : "text-slate-400"
                  )}>
                    {s.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* High-Visibility Patient Medical Safety Alert Banner */}
      {selectedPatient && selectedPatientMedicalFlags.length > 0 && step !== 'PATIENT' && (
        <div
          data-testid="treatments-medical-alert"
          className="rounded-2xl bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 px-4 py-3 flex items-start gap-2.5 text-rose-800 dark:text-rose-200"
        >
          <ShieldAlert className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-xs font-black">
              هشدار پزشکی بیمار ({selectedPatient.firstName} {selectedPatient.lastName})
            </p>
            <p className="text-xs font-medium mt-0.5 leading-relaxed">
              {selectedPatientMedicalFlags.join(' · ')}
            </p>
          </div>
        </div>
      )}

      {/* STEP 1: PATIENT SELECTION */}
      {step === 'PATIENT' && (
        <div className="animate-in fade-in slide-in-from-bottom-4 space-y-3">
          <div className="relative">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-violet-500" />
            <input
              type="text"
              placeholder="جستجو و انتخاب بیمار..."
              className="w-full pl-3 pr-9 py-2.5 bg-white dark:bg-slate-800 border-none rounded-xl text-base focus:ring-2 focus:ring-violet-600 shadow-sm ring-1 ring-violet-200/70 dark:ring-slate-100/10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              dir="rtl"
            />
          </div>

          {search && filteredPatients.length > 0 && (
            <div className="bg-white dark:bg-slate-800 rounded-2xl shadow-sm ring-1 ring-violet-200/70 dark:ring-slate-700 overflow-hidden">
              {filteredPatients.map((p, index) => (
                <button
                  key={p.id}
                  onClick={() => {
                    triggerHaptic('light');
                    setSelectedPatientId(p.id);
                    setSearch('');
                    setStep('CHART');
                  }}
                  className={cn(
                    'w-full flex items-center justify-between gap-3 p-3.5 hover:bg-violet-50/70 dark:hover:bg-slate-700/50 transition-colors text-right',
                    index !== filteredPatients.length - 1 && 'border-b border-slate-100 dark:border-slate-700/50'
                  )}
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-300 flex items-center justify-center font-bold text-xs shrink-0">
                      {p.firstName[0]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="font-black text-sm text-slate-900 dark:text-white leading-snug break-words">
                        {p.firstName} {p.lastName}
                      </div>
                      <div className="text-[11px] text-slate-500 mt-0.5 font-mono">
                        {toPersianDigits(p.mobile)}
                      </div>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-900/30 px-2 py-1 rounded-md shrink-0">
                    {toPersianDigits(p.fileNumber)}
                  </div>
                </button>
              ))}
            </div>
          )}

          {!search && (
            <div className="space-y-2.5">
              {todayChairsideQueue.length > 0 && (
                <div className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-violet-100 dark:border-slate-700 space-y-2">
                  <p className="text-[11px] font-black text-slate-700 dark:text-slate-200">
                    بیماران نوبت امروز (انتخاب یک‌لمسی):
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {todayChairsideQueue.map((appt) => {
                      const pt = appt.patientId ? patientsById.get(appt.patientId) : undefined;
                      if (!pt) return null;
                      return (
                        <button
                          key={appt.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic('light');
                            setSelectedPatientId(pt.id);
                            setStep('CHART');
                          }}
                          className="px-3 py-2 rounded-xl bg-violet-50 dark:bg-violet-900/30 text-violet-800 dark:text-violet-200 text-xs font-bold border border-violet-200/70 dark:border-violet-800 flex items-center gap-1.5"
                        >
                          <span>{pt.firstName} {pt.lastName}</span>
                          <span className="font-mono text-[10px] opacity-75">
                            ({toPersianDigits(pt.fileNumber)})
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {recentPatients.length > 0 && (
                <div
                  data-testid="treatments-recent-patients"
                  className="bg-white dark:bg-slate-800 rounded-2xl p-3 border border-slate-200/80 dark:border-slate-700 space-y-2"
                >
                  <p className="text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-violet-600" />
                    بیماران اخیر کلینیک
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {recentPatients.map((rp) => (
                      <button
                        key={rp.id}
                        type="button"
                        onClick={() => {
                          triggerHaptic('light');
                          setSelectedPatientId(rp.id);
                          setStep('CHART');
                        }}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-slate-50/90 dark:bg-slate-900/60 hover:bg-violet-50 dark:hover:bg-violet-950/30 border border-slate-200/70 dark:border-slate-700 text-right transition-colors"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-black text-slate-900 dark:text-white leading-snug break-words">
                            {rp.firstName} {rp.lastName}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono mt-0.5">
                            {toPersianDigits(rp.mobile)}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono font-bold text-violet-700 dark:text-violet-300 bg-violet-50 dark:bg-violet-900/30 px-1.5 py-0.5 rounded shrink-0">
                          {toPersianDigits(rp.fileNumber)}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* STEP 2: DENTAL CHART */}
      {step === 'CHART' && selectedPatientId && (
        <div className="animate-in fade-in slide-in-from-right-4 flex flex-col gap-3">
          <div className="bg-white dark:bg-slate-800 p-3 rounded-xl shadow-sm ring-1 ring-slate-900/5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-[11px]">
                {selectedPatient?.firstName[0]}
              </div>
              <div>
                <h3 className="font-bold text-xs text-slate-900 dark:text-white">{selectedPatient?.firstName} {selectedPatient?.lastName}</h3>
                <p className="text-[10px] text-slate-500 font-mono">{toPersianDigits(selectedPatient?.fileNumber || '')}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="treatments-batch-mode-toggle"
                onClick={() => {
                  triggerHaptic('light');
                  setIsBatchMode((prev) => {
                    const next = !prev;
                    if (!next) {
                      setSelectedTeeth([]);
                    } else if (selectedTooth && selectedTeeth.length === 0) {
                      setSelectedTeeth([selectedTooth]);
                    }
                    return next;
                  });
                }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-bold transition-all border whitespace-nowrap flex items-center gap-1.5",
                  isBatchMode
                    ? "bg-indigo-600 text-white border-indigo-600 shadow-sm"
                    : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                )}
              >
                <Layers className="w-3.5 h-3.5" />
                {isBatchMode ? 'ثبت گروهی دندان‌ها (فعال)' : 'ثبت گروهی دندان‌ها'}
              </button>

              <button
                type="button"
                data-testid="treatments-chairside-mode-toggle"
                onClick={() => {
                  triggerHaptic('light');
                  setIsChairsideFastMode((prev) => {
                    const next = !prev;
                    if (next && !selectedFastServiceId) {
                      const firstActive = services.find((s) => s.active);
                      if (firstActive) setSelectedFastServiceId(firstActive.id);
                    }
                    return next;
                  });
                }}
                className={cn(
                  "px-3 py-1.5 rounded-xl text-xs font-bold transition-all border whitespace-nowrap",
                  isChairsideFastMode
                    ? "bg-teal-600 text-white border-teal-600 shadow-sm"
                    : "bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100"
                )}
              >
                {isChairsideFastMode ? 'ثبت سریع ۳ کلیکی صندلی (فعال)' : 'ثبت سریع ۳ کلیکی صندلی'}
              </button>
            </div>
          </div>

          {isBatchMode && (
            <div
              data-testid="treatments-batch-selection-bar"
              className="bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800 rounded-2xl p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-black text-indigo-900 dark:text-indigo-200">
                    انتخاب گروهی دندان‌ها ({toPersianDigits(selectedTeeth.length)} دندان)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    data-testid="batch-select-upper-arch"
                    onClick={() => handleToggleArchSelection('UPPER')}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300"
                  >
                    فک بالا
                  </button>
                  <button
                    type="button"
                    data-testid="batch-select-lower-arch"
                    onClick={() => handleToggleArchSelection('LOWER')}
                    className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700 text-[11px] font-bold text-indigo-700 dark:text-indigo-300"
                  >
                    فک پایین
                  </button>
                  {selectedTeeth.length > 0 && (
                    <button
                      type="button"
                      data-testid="batch-clear-selection"
                      onClick={() => {
                        setSelectedTeeth([]);
                        setSelectedTooth(null);
                      }}
                      className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-[11px] font-bold text-rose-700 dark:text-rose-300"
                    >
                      پاک کردن
                    </button>
                  )}
                </div>
              </div>

              {selectedTeeth.length > 0 ? (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {selectedTeeth.map((t) => {
                      const code = `${t.quadrant}${t.number}`;
                      return (
                        <button
                          key={code}
                          type="button"
                          onClick={() => handleSelectTooth(t.quadrant, t.number)}
                          className="inline-flex items-center gap-1 pl-1.5 pr-1 py-0.5 rounded-lg bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-700"
                          title="حذف از انتخاب گروهی"
                        >
                          <PalmerToothBadge toothCode={code} />
                          <X className="w-3 h-3 text-slate-400 hover:text-rose-500" />
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    data-testid="treatments-batch-proceed-btn"
                    onClick={handleProceedBatchFromChart}
                    className="px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-black shadow-sm flex items-center gap-1.5 shrink-0"
                  >
                    <span>ادامه ثبت گروهی ({toPersianDigits(selectedTeeth.length)} دندان)</span>
                    <ChevronLeft className="w-3.5 h-3.5" />
                  </button>
                </div>
              ) : (
                <p className="text-[11px] text-indigo-700/80 dark:text-indigo-300/80">
                  روی چارت زیر، دندان‌های موردنظر را یکی‌یکی لمس کنید یا فک بالا/پایین را انتخاب نمایید، سپس دکمه «ادامه ثبت گروهی» را بزنید.
                </p>
              )}
            </div>
          )}

          {isChairsideFastMode && (
            <div
              data-testid="treatments-fast-procedures"
              className="bg-teal-50/70 dark:bg-teal-950/30 border border-teal-200 dark:border-teal-800/60 rounded-2xl p-3 space-y-2"
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-black text-teal-900 dark:text-teal-200">
                  {isBatchMode
                    ? 'گام ۱: خدمت را انتخاب کنید · گام ۲: دندان‌ها را انتخاب کرده و «ادامه ثبت گروهی» را بزنید'
                    : 'گام ۱: خدمت پرکاربرد را انتخاب کنید · گام ۲: روی دندان در چارت بزنید'}
                </span>
              </div>
              <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                {services
                  .filter((s) => s.active)
                  .map((srv, idx) => {
                    const isSelected = selectedFastServiceId === srv.id;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        data-testid={`fast-proc-btn-${idx}`}
                        onClick={() => {
                          triggerHaptic('light');
                          setSelectedFastServiceId(srv.id);
                        }}
                        className={cn(
                          "px-3 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 transition-all border",
                          isSelected
                            ? "bg-teal-700 text-white border-teal-700 shadow-sm"
                            : "bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-teal-500"
                        )}
                      >
                        {srv.title} · {toPersianDigits(srv.defaultFee.toLocaleString())} ت
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
          
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm ring-1 ring-slate-900/5 p-2 overflow-hidden">
            <p className="text-center text-[10px] font-bold text-slate-500 mb-2 mt-1">
              {isBatchMode
                ? 'روی هر دندان کلیک کنید تا به لیست انتخاب گروهی اضافه یا کم شود'
                : isChairsideFastMode && selectedFastServiceId
                  ? 'اکنون روی دندان هدف بزنید تا مستقیماً به پیش‌نمایش ثبت نهایی بروید'
                  : 'یک دندان را برای درمان انتخاب کنید'}
            </p>
            <DentalChart 
              onToothClick={(quadrant, number, surface) => {
                if (surface && selectedPatientId) {
                  const mapKey: Record<string, 'mesial' | 'distal' | 'occlusal' | 'buccal' | 'lingual'> = {
                    M: 'mesial',
                    D: 'distal',
                    O: 'occlusal',
                    B: 'buccal',
                    L: 'lingual',
                  };
                  const sKey = mapKey[surface.toUpperCase()];
                  if (sKey) {
                    const toothNumber = `${quadrant}${number}`;
                    const existingState = selectedPatient?.toothStates?.find(ts => ts.toothNumber === toothNumber) || {
                      toothNumber,
                      status: 'DECAYED' as const,
                      surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false },
                    };
                    updatePatientToothState(selectedPatientId, {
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
                handleSelectTooth(quadrant, number);
              }}
              selectedTooth={isBatchMode ? null : selectedTooth}
              selectedTeeth={isBatchMode ? selectedTeeth : []}
              toothStates={selectedPatient?.toothStates}
              toothTreatmentCounts={toothTreatmentCounts}
              treatmentRecords={selectedPatientTreatments}
              treatmentPlans={selectedPatient?.treatmentPlans}
              implantCases={selectedPatientImplants}
              labOrders={selectedPatientLabs}
              isPediatric={selectedPatientAge?.isPediatric}
            />
          </div>
        </div>
      )}

      {/* STEP 3: TREATMENT DETAILS */}
      {step === 'TREATMENT_DETAILS' && activeTargetTeeth.length > 0 && (
        <div className="animate-in fade-in slide-in-from-right-4">
          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm ring-1 ring-slate-900/5 mb-3">
            <div className="flex items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-black text-slate-900 dark:text-white mb-0.5 flex flex-wrap items-center gap-2">
                  <span>{isMultiToothBatch ? `دندان‌های گروهی (${toPersianDigits(activeTargetTeeth.length)} دندان):` : 'دندان انتخاب‌شده:'}</span>
                  {isMultiToothBatch ? (
                    activeTargetTeeth.map((t) => (
                      <React.Fragment key={`${t.quadrant}${t.number}`}>
                        <PalmerToothBadge toothCode={`${t.quadrant}${t.number}`} />
                      </React.Fragment>
                    ))
                  ) : (
                    <PalmerToothBadge
                      toothCode={`${activeTargetTeeth[0].quadrant}${activeTargetTeeth[0].number}`}
                      showDescription
                      size="md"
                    />
                  )}
                </h3>
                <p className="text-[10px] text-slate-500">نوع درمان و سطوح درگیر را انتخاب کنید</p>
              </div>
            </div>

            {/* Per-Tooth Clinical History Box */}
            <div
              data-testid="treatments-tooth-history"
              className="mb-4 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-700/70"
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-black text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                  <span>سابقه بالینی ثبت‌شده روی دندان</span>
                  {activeTargetTeeth[0] && (
                    <PalmerToothBadge toothCode={`${activeTargetTeeth[0].quadrant}${activeTargetTeeth[0].number}`} />
                  )}
                </span>
                <span className="text-[10px] font-bold text-teal-600 dark:text-teal-400 tabular-nums">
                  {toPersianDigits(selectedToothHistory.length)} مورد
                </span>
              </div>
              {selectedToothHistory.length === 0 ? (
                <p className="text-[11px] text-slate-500">تاکنون درمانی برای این دندان در پرونده ثبت نشده است.</p>
              ) : (
                <div className="space-y-1.5">
                  {selectedToothHistory.map((tr) => {
                    const doc = doctors.find((d) => d.id === tr.doctorId);
                    return (
                      <div
                        key={tr.id}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs bg-white dark:bg-slate-800 px-3 py-2 rounded-xl border border-slate-100 dark:border-slate-700"
                      >
                        <div className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                          <span>{tr.title}</span>
                          {doc && <span className="text-[10px] text-slate-500">· {doc.name}</span>}
                        </div>
                        <div className="flex items-center gap-2 text-[11px] tabular-nums">
                          <span className="font-bold text-teal-600 dark:text-teal-400">
                            {toPersianDigits(tr.fee.toLocaleString())} تومان
                          </span>
                          {tr.trackingCode && (
                            <span dir="ltr" className="font-mono text-[10px] text-slate-500">
                              {tr.trackingCode}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex gap-1.5 mb-4 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: 'GENERAL', label: 'عمومی' },
                { id: 'RESTORATION', label: 'ترمیم' },
                { id: 'ENDO', label: 'عصب‌کشی' },
                { id: 'IMPLANT', label: 'ایمپلنت' },
                { id: 'PROSTHESIS', label: 'پروتز' },
                { id: 'SURGERY', label: 'جراحی' },
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => {
                    triggerHaptic('light');
                    setTreatmentTab(tab.id as any);
                  }}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap",
                    treatmentTab === tab.id 
                      ? "bg-teal-600 text-white shadow-md shadow-teal-500/20" 
                      : "bg-slate-50 dark:bg-slate-900/50 text-slate-600 hover:bg-slate-100 dark:text-slate-300"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {treatmentTab === 'RESTORATION' && (
                <div className="mb-4">
                  <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-2">انتخاب سطوح (الزامی برای ترمیم)</p>
                  <div className="flex gap-2 justify-center flex-wrap">
                    {[
                      { id: 'mesial', label: 'M' },
                      { id: 'distal', label: 'D' },
                      { id: 'occlusal', label: 'O' },
                      { id: 'buccal', label: 'B' },
                      { id: 'lingual', label: 'L' }
                    ].map(surface => {
                      const isActive = getToothSurface(surface.id as any);
                      return (
                        <button 
                          key={surface.id} 
                          onClick={() => handleToggleSurface(surface.id as any)} 
                          className={cn(
                            "w-10 h-10 rounded-xl text-xs font-bold border transition-colors shadow-sm flex items-center justify-center",
                            isActive 
                              ? "bg-teal-50 dark:bg-teal-900/20 border-teal-500 text-teal-700 dark:text-teal-400"
                              : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-400"
                          )}
                        >
                          {surface.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {services
                .filter((s) => s.active && s.category === treatmentTab)
                .map((srv) => {
                  const mappedStatus =
                    srv.category === 'ENDO'
                      ? 'ROOT_CANAL'
                      : srv.category === 'IMPLANT'
                        ? 'IMPLANT'
                        : srv.category === 'PROSTHESIS'
                          ? 'CROWN'
                          : srv.category === 'SURGERY'
                            ? 'EXTRACTED'
                            : srv.category === 'RESTORATION'
                              ? 'DECAYED'
                              : 'HEALTHY';
                  return (
                    <button
                      key={srv.id}
                      onClick={() =>
                        selectTreatmentAndProceed(
                          srv.title,
                          srv.defaultFee.toLocaleString(),
                          mappedStatus,
                          srv.defaultLabCost
                        )
                      }
                      className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-right flex justify-between items-center gap-2"
                    >
                      <span>{srv.title}</span>
                      <span className="flex items-center gap-2 shrink-0">
                        <span className="text-[11px] font-black text-teal-600 dark:text-teal-400 tabular-nums">
                          {toPersianDigits(srv.defaultFee.toLocaleString())} تومان
                        </span>
                        <Plus className="w-4 h-4 text-slate-400" />
                      </span>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: PREVIEW & CONFIRMATION */}
      {step === 'PREVIEW' && (
        <div className="animate-in fade-in slide-in-from-right-4 flex flex-col gap-3">
          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm ring-1 ring-slate-900/5">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4">پیش‌نمایش و جزئیات نهایی</h3>
            
            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 mb-4 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[11px] text-slate-500">بیمار:</span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">{selectedPatient?.firstName} {selectedPatient?.lastName}</span>
              </div>
              {isMultiToothBatch ? (
                <div className="flex justify-between items-start gap-2">
                  <span className="text-[11px] text-slate-500 shrink-0">دندان‌های انتخاب‌شده:</span>
                  <div className="flex flex-wrap justify-end gap-1" data-testid="preview-batch-teeth-list">
                    {activeTargetTeeth.map((t) => (
                      <React.Fragment key={`${t.quadrant}${t.number}`}>
                        <PalmerToothBadge toothCode={`${t.quadrant}${t.number}`} />
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              ) : selectedTooth ? (
                <div className="flex justify-between items-center">
                  <span className="text-[11px] text-slate-500">دندان:</span>
                  <PalmerToothBadge toothCode={`${selectedTooth.quadrant}${selectedTooth.number}`} showDescription />
                </div>
              ) : null}
              <div className="flex justify-between items-center">
                <span className="text-[11px] text-slate-500">عنوان درمان:</span>
                <span className="text-xs font-bold text-teal-600">
                  {treatmentForm.title || 'ثبت نشده'}
                  {isMultiToothBatch ? ` (${toPersianDigits(effectiveToothCount)} دندان)` : ''}
                </span>
              </div>
            </div>

            {isMultiToothBatch && (
              <div
                data-testid="batch-pricing-mode-box"
                className="mb-4 p-3 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200 dark:border-indigo-800 space-y-2"
              >
                <p className="text-[11px] font-black text-indigo-900 dark:text-indigo-200">
                  نحوه محاسبه تعرفه گروهی ({toPersianDigits(effectiveToothCount)} دندان):
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    data-testid="batch-pricing-per-tooth"
                    onClick={() => setBatchPricingMode('PER_TOOTH')}
                    className={cn(
                      'py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-colors',
                      batchPricingMode === 'PER_TOOTH'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-indigo-200 dark:border-indigo-700'
                    )}
                  >
                    تعرفه برای هر دندان (×{toPersianDigits(effectiveToothCount)})
                  </button>
                  <button
                    type="button"
                    data-testid="batch-pricing-split-total"
                    onClick={() => setBatchPricingMode('SPLIT_TOTAL')}
                    className={cn(
                      'py-2 px-2.5 rounded-xl text-[11px] font-bold border transition-colors',
                      batchPricingMode === 'SPLIT_TOTAL'
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-indigo-200 dark:border-indigo-700'
                    )}
                  >
                    مبلغ کل پکیج (سرشکن دقیق)
                  </button>
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-900 dark:text-indigo-200 pt-1">
                  <span>جمع کل گروهی:</span>
                  <span data-testid="batch-total-fee-preview" className="font-black tabular-nums">
                    {toPersianDigits(batchSummary.totalFee.toLocaleString())} تومان
                  </span>
                </div>
              </div>
            )}

            <div className="space-y-4">
              {(!canRecordTreatments || validationError.permission) && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 dark:bg-rose-900/20 border border-rose-200 dark:border-rose-800 flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300"
                >
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>{validationError.permission || 'ثبت درمان بالینی فقط برای پزشک یا مدیر مجاز است.'}</span>
                </div>
              )}

              {validationError.submit && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300"
                >
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  <span>{validationError.submit}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label
                    htmlFor="treatment-doctor-select"
                    className="block text-[11px] font-bold text-slate-700 dark:text-slate-300"
                  >
                    پزشک معالج <span className="text-rose-500">*</span>
                  </label>
                  {loggedInDoctor && treatmentForm.doctorId !== loggedInDoctor.id && (
                    <button
                      type="button"
                      data-testid="quick-self-doctor-btn"
                      onClick={() => {
                        triggerHaptic('light');
                        setTreatmentForm((p) => ({ ...p, doctorId: loggedInDoctor.id }));
                        setValidationError((v) => ({ ...v, doctor: undefined }));
                      }}
                      className="text-[10px] font-black text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-900/30 px-2 py-0.5 rounded-lg border border-teal-200 dark:border-teal-800"
                    >
                      انتخاب سریع من ({loggedInDoctor.name})
                    </button>
                  )}
                </div>
                <select
                  id="treatment-doctor-select"
                  aria-invalid={Boolean(validationError.doctor)}
                  value={treatmentForm.doctorId}
                  onChange={e => {
                    setTreatmentForm(p => ({ ...p, doctorId: e.target.value }));
                    if (e.target.value) {
                      setValidationError(v => ({ ...v, doctor: undefined }));
                    }
                  }}
                  className={cn(
                    "w-full px-3 py-2.5 bg-white dark:bg-slate-900 border rounded-xl text-slate-900 dark:text-white font-bold",
                    validationError.doctor
                      ? "border-rose-500 ring-2 ring-rose-500/20"
                      : "border-slate-200 dark:border-slate-700"
                  )}
                >
                  <option value="">انتخاب پزشک معالج (الزامی)...</option>
                  {doctors.map(doc => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} — {getShareModelLabel(doc.shareModel, doc.sharePercent, doc.deductLabCost)}
                    </option>
                  ))}
                </select>
                {validationError.doctor && (
                  <p role="alert" className="mt-1.5 text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <span>{validationError.doctor}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="treatment-price-input"
                    className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    تعرفه درمان (تومان) {!canEditPrices && '• قفل'}
                  </label>
                  <input
                    id="treatment-price-input"
                    type="text"
                    disabled={!canEditPrices}
                    value={toPersianDigits(treatmentForm.price)}
                    onChange={e => setTreatmentForm(p => ({...p, price: e.target.value}))}
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 disabled:opacity-60 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-bold text-left focus:ring-2 focus:ring-teal-500 tabular-nums"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label
                    htmlFor="treatment-discount-input"
                    className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    تخفیف (تومان) {!canEditPrices && '• ویژه مدیر'}
                  </label>
                  <input
                    id="treatment-discount-input"
                    type="text"
                    disabled={!canEditPrices}
                    value={toPersianDigits(treatmentForm.discount)}
                    onChange={e => setTreatmentForm(p => ({...p, discount: e.target.value}))}
                    placeholder="۰"
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 disabled:opacity-60 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-bold text-left focus:ring-2 focus:ring-teal-500 tabular-nums"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label
                    htmlFor="treatment-lab-input"
                    className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1"
                  >
                    هزینه لابراتوار (تومان)
                  </label>
                  <input
                    id="treatment-lab-input"
                    type="text"
                    value={toPersianDigits(treatmentForm.labCost)}
                    onChange={e => setTreatmentForm(p => ({...p, labCost: e.target.value}))}
                    placeholder="۰"
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-bold text-left focus:ring-2 focus:ring-teal-500 tabular-nums"
                    dir="ltr"
                  />
                </div>
              </div>

              {selectedDoctor && (parsedFee > 0 || batchSummary.totalFee > 0) && (
                <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/40 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-indigo-800 dark:text-indigo-200">
                        سهم {selectedDoctor.name} از {isMultiToothBatch ? `کارکرد گروهی (${toPersianDigits(effectiveToothCount)} دندان)` : 'این کارکرد'} • مبلغ خالص بیمار: {toPersianDigits(netPatientCharge.toLocaleString())} تومان
                      </p>
                      <p className="text-[10px] text-indigo-600/80 dark:text-indigo-300/80">
                        مستقل از بدهی یا نحوه پرداخت بیمار محاسبه می‌شود
                      </p>
                    </div>
                    <p data-testid="preview-doctor-share-total" className="text-sm font-black text-indigo-700 dark:text-indigo-300 tabular-nums shrink-0">
                      {toPersianDigits(estimatedDoctorShare.toLocaleString())} تومان
                    </p>
                  </div>
                  {parsedDiscount > 0 && (
                    <label className="flex items-center gap-2 text-[11px] font-bold text-indigo-800 dark:text-indigo-200 pt-1 border-t border-indigo-200/60 dark:border-indigo-800/50 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={shareOnDiscountedFee}
                        onChange={(e) => setShareOnDiscountedFee(e.target.checked)}
                        className="w-3.5 h-3.5 rounded text-indigo-600"
                      />
                      محاسبه سهم پزشک از مبلغ پس از کسر تخفیف ({toPersianDigits(netPatientCharge.toLocaleString())} تومان)
                    </label>
                  )}
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    شرح بالینی / یادداشت پزشک
                  </label>
                  <button
                    type="button"
                    onClick={startVoiceClinicalNote}
                    className={cn(
                      'px-2 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1',
                      isListeningVoiceNote
                        ? 'bg-rose-100 text-rose-700 animate-pulse'
                        : 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300'
                    )}
                  >
                    <Mic className="w-3 h-3" />
                    {isListeningVoiceNote ? 'در حال شنیدن...' : 'تکمیل صوتی'}
                  </button>
                </div>
                <textarea
                  rows={2}
                  value={treatmentForm.notes}
                  onChange={(e) => setTreatmentForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="مثال: بی‌حسی لیدوکائین، پالپ‌کتومی ۳ کانال، پانسمان موقت و ارجاع برای روکش..."
                  className="w-full px-3 py-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-2">اقدامات هوشمند متصل</label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={treatmentForm.addToFinance}
                      onChange={e => setTreatmentForm(p => ({...p, addToFinance: e.target.checked}))}
                      className="w-4 h-4 text-teal-600 rounded border-slate-300 focus:ring-teal-500"
                    />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5"><Banknote className="w-3.5 h-3.5" /> ثبت در پرونده مالی</div>
                      <div className="text-[10px] text-slate-500">مبلغ درمان مستقیماً به بدهی بیمار اضافه می‌شود</div>
                    </div>
                  </label>
                  
                  <label className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={treatmentForm.addToLab}
                      onChange={e => setTreatmentForm(p => ({...p, addToLab: e.target.checked}))}
                      className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                    />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5"><Beaker className="w-3.5 h-3.5 text-purple-500" /> ارجاع به لابراتوار</div>
                      <div className="text-[10px] text-slate-500">ایجاد فرم قالب‌گیری و پیگیری تأخیرات لابراتوار</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={treatmentForm.addToImplant}
                      onChange={e => setTreatmentForm(p => ({...p, addToImplant: e.target.checked}))}
                      className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                    />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5"><Pill className="w-3.5 h-3.5 text-blue-500" /> تشکیل پرونده ایمپلنت</div>
                      <div className="text-[10px] text-slate-500">ردیابی قطعات، گارانتی و موعد هیلینگ</div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>
          
          <button
            onClick={handleFinalConfirm}
            className="w-full bg-teal-600 hover:bg-teal-700 text-white p-4 rounded-xl font-bold text-xs shadow-lg shadow-teal-500/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          >
            تأیید نهایی و ثبت درمان
            <Check className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 5: SUCCESS CONFIRMATION */}
      {step === 'CONFIRMATION' && (
        <div className="flex-1 flex flex-col items-center justify-center animate-in zoom-in-95 duration-500">
          <div className="w-16 h-16 bg-teal-100 dark:bg-teal-900/40 text-teal-600 rounded-full flex items-center justify-center mb-4">
            <Check className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white mb-2">
            {lastBatchTrackingCodes.length > 1
              ? `${toPersianDigits(lastBatchTrackingCodes.length)} درمان گروهی با موفقیت ثبت شد`
              : 'درمان با موفقیت ثبت شد'}
          </h2>
          {lastTrackingCode && (
            <div className="mb-3 px-4 py-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 flex items-center gap-2">
              <Hash className="w-4 h-4 text-teal-600 shrink-0" />
              <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">کد پیگیری عملیات:</span>
              <span
                data-testid="treatment-tracking-code"
                dir="ltr"
                className="font-mono text-xs font-black text-teal-700 dark:text-teal-300 tracking-wider select-all"
              >
                {lastTrackingCode}
              </span>
            </div>
          )}
          {lastBatchTrackingCodes.length > 1 && (
            <div
              data-testid="batch-tracking-codes-list"
              className="mb-3 flex flex-wrap justify-center gap-1.5 max-w-sm"
              dir="ltr"
            >
              {lastBatchTrackingCodes.map((code) => (
                <span
                  key={code}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-[10px] font-bold text-slate-600 dark:text-slate-300"
                >
                  {code}
                </span>
              ))}
            </div>
          )}
          <p className="text-xs text-slate-500 mb-5 text-center max-w-xs">
            اطلاعات درمانی با موفقیت ذخیره شد.
            {treatmentForm.addToFinance && ' مبلغ خالص به پرونده مالی افزوده شد.'}
            {treatmentForm.addToLab && ' پرونده لابراتوار در لیست قرار گرفت.'}
            {treatmentForm.addToImplant && ' پیگیری ایمپلنت فعال شد.'}
          </p>

          {canViewFinance && selectedPatientId && (
            patientFinSummary && patientFinSummary.remainingDebt > 0 ? (
              <button
                type="button"
                data-testid="treatments-open-payment-btn"
                onClick={() => setIsPaymentModalOpen(true)}
                className="w-full max-w-xs mb-2.5 px-4 py-3 bg-emerald-600 hover:bg-emerald-700 text-white font-black text-xs rounded-xl shadow-md shadow-emerald-600/20 flex items-center justify-center gap-2 transition-colors"
              >
                <CreditCard className="w-4 h-4" />
                دریافت الباقی وجه ({toPersianDigits(patientFinSummary.remainingDebt.toLocaleString())} تومان)
              </button>
            ) : (
              <div
                data-testid="treatment-settled-badge"
                className="w-full max-w-xs mb-2.5 px-4 py-3 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 font-black text-xs rounded-xl border border-emerald-200 dark:border-emerald-800 flex items-center justify-center gap-2"
              >
                <Check className="w-4 h-4" />
                تسویه حساب کامل (بدهی ندارد — جلوگیری از پرداخت تکراری)
              </div>
            )
          )}
          
          <div className="flex gap-2 w-full max-w-xs">
            <button
              onClick={() => {
                setValidationError({});
                setLastTrackingCode('');
                setLastBatchTrackingCodes([]);
                setSubmissionIdempotencyKey('');
                setStep('CHART');
              }}
              className="flex-1 px-4 py-3 bg-teal-50 dark:bg-teal-900/20 text-teal-700 dark:text-teal-400 font-bold text-xs rounded-xl hover:bg-teal-100 transition-colors"
            >
              درمان بعدی
            </button>
            <button
              onClick={resetWizard}
              className="flex-1 px-4 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl hover:bg-slate-200 transition-colors"
            >
              بیمار جدید
            </button>
          </div>
        </div>
      )}

      {/* SMART CONFIRMATION MODAL */}
      {isConfirmModalOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4"
        >
          <div
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => !isSubmitting && setIsConfirmModalOpen(false)}
          />
          <div className="relative bg-white dark:bg-slate-900 w-full sm:max-w-sm rounded-none sm:rounded-3xl shadow-2xl overflow-hidden h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col animate-in zoom-in-95 duration-200">
            <div className="flex-1 min-h-0 overflow-y-auto p-5 text-center flex flex-col justify-center">
              <div className="w-14 h-14 bg-teal-100 dark:bg-teal-900/30 text-teal-600 mx-auto rounded-full flex items-center justify-center mb-4">
                <Info className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">تاییدیه نهایی هوشمند</h3>
              <p className="text-xs text-slate-500 mb-5">
                آیا از ثبت این درمان و اعمال تمامی فرآیندهای متصل به آن اطمینان دارید؟
              </p>

              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 text-right space-y-3 border border-slate-100 dark:border-slate-800">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">عنوان:</span>
                  <span className="font-bold text-teal-600">{treatmentForm.title}</span>
                </div>
                <div className="flex justify-between items-center text-xs gap-2">
                  <span className="text-slate-500">دندان:</span>
                  {isMultiToothBatch ? (
                    <span className="font-bold text-indigo-600 dark:text-indigo-300">
                      {toPersianDigits(effectiveToothCount)} دندان ({activeTargetTeeth.map((t) => `${t.quadrant}${t.number}`).join('، ')})
                    </span>
                  ) : selectedTooth ? (
                    <PalmerToothBadge toothCode={`${selectedTooth.quadrant}${selectedTooth.number}`} showDescription />
                  ) : (
                    <span>—</span>
                  )}
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">پزشک معالج:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedDoctor?.name}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">سهم پزشک (از کارکرد):</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">{toPersianDigits(estimatedDoctorShare.toLocaleString())} تومان</span>
                </div>
                <div className="h-px bg-slate-200 dark:bg-slate-700 w-full my-2"></div>
                {parsedDiscount > 0 && (
                  <div className="flex justify-between items-center text-xs">
                    <span className="text-slate-500">تخفیف اعمال‌شده:</span>
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {toPersianDigits(parsedDiscount.toLocaleString())} تومان
                    </span>
                  </div>
                )}
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">بدهی بیمار:</span>
                  <span
                    data-testid="confirm-modal-patient-debt"
                    className="font-bold text-slate-900 dark:text-white tabular-nums"
                  >
                    {treatmentForm.addToFinance ? toPersianDigits(netPatientCharge.toLocaleString()) + ' تومان' : 'ثبت نشود'}
                  </span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">لابراتوار:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{treatmentForm.addToLab ? 'ارجاع می‌شود' : 'ندارد'}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">ایمپلنت:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{treatmentForm.addToImplant ? 'تشکیل پرونده' : 'ندارد'}</span>
                </div>
              </div>
            </div>

            <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 shrink-0 flex gap-3">
              <button
                disabled={isSubmitting}
                onClick={() => {
                  triggerHaptic('light');
                  setIsConfirmModalOpen(false);
                }}
                className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 disabled:opacity-50 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl transition-colors"
              >
                انصراف و اصلاح
              </button>
              <button
                disabled={isSubmitting}
                onClick={executeFinalSubmit}
                className="flex-1 py-3.5 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg shadow-teal-500/30 transition-colors"
              >
                {isSubmitting ? 'در حال ثبت...' : 'تایید قطعی'}
              </button>
            </div>
          </div>
        </div>
      )}

      {isPaymentModalOpen && selectedPatientId && (
        <PaymentModal
          patientId={selectedPatientId}
          defaultAmount={lastSubmittedNetAmount}
          onClose={() => setIsPaymentModalOpen(false)}
        />
      )}
    </div>
  );
}


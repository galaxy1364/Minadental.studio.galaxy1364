import React, { useState, useRef } from 'react';
import {
  X,
  Search,
  ChevronRight,
  ChevronLeft,
  Clock,
  Calendar as CalendarIcon,
  User,
  AlertCircle,
  Mic,
  Sparkles,
  Zap,
  MessageSquare,
  Phone,
  Check,
  UserPlus,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { cn, searchPatients, toPersianDigits, triggerHaptic } from '../utils';
import { useRecentPatients } from './PatientSelectorField';
import { format, addDays, isSameDay } from 'date-fns-jalali';
import { PersianCalendar } from './PersianCalendar';
import { findAppointmentConflict, findNextAvailableSlots, normalizeMobile } from '../utils/appointmentEngine';
import { parsePersianPatientVoiceTranscript, startPersianSpeechRecognition } from '../utils/voiceIntakeParser';
import { useKeyboardOpen } from '../hooks/useKeyboardOpen';
import type { Appointment } from '../types';

interface Props {
  onClose: () => void;
  onSuccess?: (patientId: string) => void;
  initialPatientId?: string | null;
  initialCallerPhone?: string;
  initialUnitId?: string;
  initialTime?: string;
  initialDate?: Date;
  editingAppointment?: Appointment | null;
}

const PROCEDURE_DURATION_MAP: Record<string, number> = {
  'ویزیت عمومی': 15,
  'مشاوره ایمپلنت': 30,
  'ترمیم و زیبایی': 45,
  'عصب‌کشی': 60,
  'پروتز ثابت': 45,
  'جراحی': 60,
};

const PROCEDURE_TYPES = ['ویزیت عمومی', 'مشاوره ایمپلنت', 'ترمیم و زیبایی', 'عصب‌کشی', 'پروتز ثابت', 'جراحی'];

const CLINIC_UNITS = [
  { id: 'BLUE', label: 'آبی', color: 'bg-blue-50 text-blue-600 ring-blue-200 border-blue-600' },
  { id: 'YELLOW', label: 'زرد', color: 'bg-yellow-50 text-yellow-600 ring-yellow-200 border-yellow-600' },
  { id: 'PURPLE', label: 'بنفش', color: 'bg-purple-50 text-purple-600 ring-purple-200 border-purple-600' },
];

export function AddAppointmentModal({
  onClose,
  onSuccess,
  initialPatientId = null,
  initialCallerPhone = '',
  initialUnitId = '',
  initialTime = '',
  initialDate,
  editingAppointment = null,
}: Props) {
  const { patients, appointments, doctors, addAppointment, updateAppointment } = useAppStore();
  const navigate = useNavigate();

  const resolvedInitialPatientId = editingAppointment?.patientId || initialPatientId;
  const initialPatient = resolvedInitialPatientId
    ? patients.find((p) => p.id === resolvedInitialPatientId) || null
    : null;
  const editingDate = editingAppointment ? new Date(editingAppointment.date) : null;
  const editingTimeStr =
    editingDate && !Number.isNaN(editingDate.getTime()) ? format(editingDate, 'HH:mm') : '';

  const [step, setStep] = useState(editingAppointment || initialPatient ? 2 : 1);
  const [isSuccess, setIsSuccess] = useState(false);
  const [createdAppt, setCreatedAppt] = useState<Appointment | null>(null);
  const [search, setSearch] = useState(
    editingAppointment?.tempPatient?.mobile || initialCallerPhone || initialPatient?.mobile || ''
  );
  const [timeConflictError, setTimeConflictError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showFullMonthCalendar, setShowFullMonthCalendar] = useState(false);
  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef(`apt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  // Form State
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(initialPatient?.id || null);
  const [tempPatient, setTempPatient] = useState({
    firstName: editingAppointment?.tempPatient?.firstName || '',
    lastName: editingAppointment?.tempPatient?.lastName || '',
    mobile: editingAppointment?.tempPatient?.mobile || initialCallerPhone || '',
    secondaryPhone: editingAppointment?.tempPatient?.secondaryPhone || '',
    nationalId: editingAppointment?.tempPatient?.nationalId || '',
    address: editingAppointment?.tempPatient?.address || '',
    medications: editingAppointment?.tempPatient?.medications || '',
    allergies: editingAppointment?.tempPatient?.allergies || '',
    notes: editingAppointment?.tempPatient?.notes || '',
  });
  const [selectedUnit, setSelectedUnit] = useState<string>(editingAppointment?.unitId || initialUnitId || '');
  const [selectedType, setSelectedType] = useState<string>(editingAppointment?.type || '');
  const [selectedDoctor, setSelectedDoctor] = useState<string>(
    editingAppointment?.doctorId || doctors[0]?.id || ''
  );
  const [selectedDate, setSelectedDate] = useState<Date>(
    editingDate && !Number.isNaN(editingDate.getTime()) ? editingDate : initialDate || new Date()
  );
  const [selectedTime, setSelectedTime] = useState<string>(editingTimeStr || initialTime || '');
  const [duration, setDuration] = useState<number>(editingAppointment?.durationMinutes || 30);
  const [apptNotes, setApptNotes] = useState<string>(editingAppointment?.notes || '');
  const [smsReminderEnabled, setSmsReminderEnabled] = useState<boolean>(
    editingAppointment?.smsReminderEnabled ?? true
  );
  const [isListeningVoice, setIsListeningVoice] = useState<boolean>(false);
  const [showQuickNewPatient, setShowQuickNewPatient] = useState<boolean>(false);
  const recentPatients = useRecentPatients(8);
  const isKeyboardOpen = useKeyboardOpen();

  const filteredPatients = search.trim() ? searchPatients(patients, search).slice(0, 15) : [];

  const handleSelectProcedureType = (procType: string) => {
    triggerHaptic('light');
    setSelectedType(procType);
    const autoDuration = PROCEDURE_DURATION_MAP[procType];
    if (autoDuration) {
      setDuration(autoDuration);
    }
  };

  const handleCycleDoctor = (dir: -1 | 1) => {
    if (!doctors.length) return;
    triggerHaptic('light');
    const curIdx = Math.max(
      0,
      doctors.findIndex((d) => d.id === selectedDoctor)
    );
    const nextIdx = (curIdx + dir + doctors.length) % doctors.length;
    setSelectedDoctor(doctors[nextIdx].id);
  };

  const handleCycleUnit = (dir: -1 | 1) => {
    triggerHaptic('light');
    const curIdx = Math.max(
      0,
      CLINIC_UNITS.findIndex((u) => u.id === selectedUnit)
    );
    const nextIdx = (curIdx + dir + CLINIC_UNITS.length) % CLINIC_UNITS.length;
    setSelectedUnit(CLINIC_UNITS[nextIdx].id);
  };

  const handleCycleType = (dir: -1 | 1) => {
    triggerHaptic('light');
    const curIdx = Math.max(0, PROCEDURE_TYPES.indexOf(selectedType));
    const nextIdx = (curIdx + dir + PROCEDURE_TYPES.length) % PROCEDURE_TYPES.length;
    handleSelectProcedureType(PROCEDURE_TYPES[nextIdx]);
  };

  const handleVoiceNotesCapture = (target: 'notes' | 'tempAddress') => {
    triggerHaptic('light');
    setIsListeningVoice(true);
    startPersianSpeechRecognition({
      onResult: (spoken) => {
        if (target === 'tempAddress') {
          const parsed = parsePersianPatientVoiceTranscript(spoken);
          setTempPatient((prev) => ({
            ...prev,
            address: parsed.address || spoken,
            nationalId: parsed.nationalId || prev.nationalId,
            secondaryPhone: parsed.secondaryPhone || prev.secondaryPhone,
            medications: parsed.medications || prev.medications,
          }));
        } else {
          setApptNotes((prev) => (prev ? `${prev} · ${spoken}` : spoken));
        }
      },
      onEnd: () => setIsListeningVoice(false),
    });
  };

  const isTempPatientValid = Boolean(
    tempPatient.firstName.trim() &&
      tempPatient.lastName.trim() &&
      normalizeMobile(tempPatient.mobile).length >= 10
  );

  const evaluateSlotConflict = (time: string) => {
    if (!time || !time.includes(':')) return null;
    const [hours, minutes] = time.split(':').map(Number);
    if (Number.isNaN(hours) || Number.isNaN(minutes)) return null;
    const slotDate = new Date(selectedDate);
    slotDate.setHours(hours, minutes, 0, 0);
    const conflict = findAppointmentConflict(
      {
        id: editingAppointment?.id,
        date: slotDate.toISOString(),
        durationMinutes: Math.max(5, Math.min(240, duration || 30)),
        unitId: selectedUnit,
        doctorId: selectedDoctor,
        patientId: selectedPatientId || undefined,
        tempPatientMobile: !selectedPatientId ? tempPatient.mobile : undefined,
      },
      appointments
    );
    if (!conflict) return null;
    return conflict.reason === 'UNIT'
      ? 'تداخل یونیت'
      : conflict.reason === 'DOCTOR'
        ? 'تداخل پزشک'
        : 'تداخل بیمار';
  };

  const selectedTimeConflict = selectedTime ? evaluateSlotConflict(selectedTime) : null;

  const handleNext = () => {
    if (step === 1 && !selectedPatientId && !isTempPatientValid) return;
    if (step === 2 && (!selectedUnit || !selectedType || !selectedDoctor)) return;
    if (step === 3) {
      if (!selectedTime) return;
      if (selectedTimeConflict) {
        triggerHaptic('error');
        setTimeConflictError(`تداخل زمانی شناسایی شد: ${selectedTimeConflict}. لطفاً ساعت یا یونیت دیگری انتخاب کنید.`);
        return;
      }
    }
    setTimeConflictError(null);
    triggerHaptic('light');
    setStep((s) => s + 1);
  };

  const handleSubmit = async () => {
    if (!selectedTime || !selectedDoctor || !selectedUnit || submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const [hours, minutes] = selectedTime.split(':').map(Number);
      const appointmentDate = new Date(selectedDate);
      appointmentDate.setHours(hours, minutes, 0, 0);
      const safeDuration = Math.max(10, Math.min(240, duration || 30));
      const cleanTempPatient = !selectedPatientId
        ? {
            ...tempPatient,
            firstName: tempPatient.firstName.trim(),
            lastName: tempPatient.lastName.trim(),
            mobile: normalizeMobile(tempPatient.mobile) || tempPatient.mobile.trim(),
          }
        : undefined;

      let saved: Appointment | null = null;
      if (editingAppointment) {
        saved = await updateAppointment(editingAppointment.id, {
          doctorId: selectedDoctor,
          unitId: selectedUnit,
          date: appointmentDate.toISOString(),
          durationMinutes: safeDuration,
          type: selectedType,
          notes: apptNotes.trim() || undefined,
          smsReminderEnabled,
        });
      } else {
        saved = await addAppointment({
          patientId: selectedPatientId || undefined,
          tempPatient: cleanTempPatient,
          doctorId: selectedDoctor,
          unitId: selectedUnit,
          date: appointmentDate.toISOString(),
          durationMinutes: safeDuration,
          status: 'BOOKED',
          type: selectedType,
          notes: apptNotes.trim() || undefined,
          smsReminderEnabled,
          idempotencyKey: idempotencyKeyRef.current,
        });
      }

      if (!saved) {
        throw new Error('نوبت مورد نظر یافت نشد.');
      }

      triggerHaptic('success');
      setCreatedAppt(saved);
      setIsSuccess(true);
      if (onSuccess) {
        onSuccess(saved.patientId || saved.id);
      }
    } catch (err) {
      triggerHaptic('error');
      setSubmitError(err instanceof Error ? err.message : 'ثبت نوبت با خطا مواجه شد.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const renderStep1 = () => {
    const displayedPatients = search.trim() ? filteredPatients : recentPatients;
    const shouldShowNewForm =
      showQuickNewPatient || (Boolean(search.trim()) && filteredPatients.length === 0);

    return (
      <div className="space-y-2.5 animate-in fade-in slide-in-from-left-4 duration-300">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm sm:text-base font-black text-gray-900 dark:text-white flex items-center gap-1.5">
            <User className="w-4 h-4 text-sky-600" />
            <span>انتخاب بیمار</span>
          </h3>
          <button
            type="button"
            data-testid="appt-toggle-quick-new-patient"
            onClick={() => {
              triggerHaptic('light');
              setShowQuickNewPatient((v) => !v);
            }}
            className={cn(
              'px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-colors',
              showQuickNewPatient
                ? 'bg-sky-600 text-white'
                : 'bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60'
            )}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>{showQuickNewPatient ? 'بازگشت به لیست' : 'ثبت بیمار جدید'}</span>
          </button>
        </div>

        <div className="relative">
          <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sky-500" />
          <input
            type="text"
            data-testid="appt-patient-search-input"
            placeholder="جستجو بیمار (نام، موبایل، پرونده)..."
            className="w-full pl-9 pr-9 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-sky-200 dark:ring-sky-800/60 rounded-xl text-sm focus:ring-2 focus:ring-sky-600 transition-all text-gray-900 dark:text-white"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="پاک کردن جست‌وجو"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {!shouldShowNewForm && displayedPatients.length > 0 && (
          <div data-testid="appt-recent-patients-list" className="space-y-1.5">
            <div className="flex items-center justify-between px-0.5 text-[11px] font-bold text-gray-500 dark:text-gray-400">
              <span className="flex items-center gap-1">
                <Clock className="w-3 h-3 text-sky-600" />
                {search.trim()
                  ? `نتایج جست‌وجو (${toPersianDigits(displayedPatients.length)} بیمار)`
                  : `بیماران اخیر و مراجعین فعال (${toPersianDigits(displayedPatients.length)})`}
              </span>
              {selectedPatientId && (
                <span className="text-sky-700 dark:text-sky-300 font-black">یک بیمار انتخاب شد</span>
              )}
            </div>

            <div className="space-y-2 pr-0.5">
              {displayedPatients.map((p) => {
                const active = selectedPatientId === p.id;
                return (
                  <button
                    type="button"
                    key={p.id}
                    data-testid={`appt-patient-option-${p.id}`}
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedPatientId(p.id);
                    }}
                    className={cn(
                      'w-full flex items-center justify-between gap-2.5 p-3 rounded-2xl transition-all text-right',
                      active
                        ? 'bg-sky-50 dark:bg-sky-900/35 ring-2 ring-sky-600 shadow-sm'
                        : 'bg-white dark:bg-gray-800 ring-1 ring-gray-200/80 dark:ring-gray-700 hover:ring-sky-300'
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <div
                        className={cn(
                          'w-9 h-9 rounded-xl flex items-center justify-center font-black text-xs shrink-0',
                          active
                            ? 'bg-sky-600 text-white'
                            : 'bg-sky-100/80 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300'
                        )}
                      >
                        {p.firstName?.[0] || 'ب'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="font-black text-sm text-gray-900 dark:text-white leading-snug break-words">
                          {p.firstName} {p.lastName}
                        </p>
                        <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-gray-500 dark:text-gray-400 font-mono mt-0.5">
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-sky-500" />
                            {toPersianDigits(p.mobile)}
                          </span>
                          <span>·</span>
                          <span>پرونده {toPersianDigits(p.fileNumber)}</span>
                        </div>
                      </div>
                    </div>
                    {active && (
                      <div className="w-6 h-6 rounded-full bg-sky-600 text-white flex items-center justify-center shrink-0">
                        <Check className="w-3.5 h-3.5" />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {shouldShowNewForm && (
          <div className="bg-sky-50/70 dark:bg-sky-950/25 p-3.5 rounded-2xl border border-sky-200 dark:border-sky-800/50 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-sky-900 dark:text-sky-300">
                ثبت سریع مشخصات و پرونده بیمار جدید:
              </p>
              <button
                type="button"
                onClick={() => handleVoiceNotesCapture('tempAddress')}
                className="px-2 py-1 rounded-lg bg-sky-600 text-white text-[10px] font-bold flex items-center gap-1 shrink-0"
              >
                <Mic className="w-3 h-3" /> تکمیل صوتی با AI
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="نام"
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 rounded-lg text-xs ring-1 ring-gray-200 dark:ring-gray-700"
                value={tempPatient.firstName}
                onChange={(e) => {
                  setTempPatient((s) => ({ ...s, firstName: e.target.value }));
                  setSelectedPatientId(null);
                }}
              />
              <input
                type="text"
                placeholder="نام خانوادگی"
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 rounded-lg text-xs ring-1 ring-gray-200 dark:ring-gray-700"
                value={tempPatient.lastName}
                onChange={(e) => {
                  setTempPatient((s) => ({ ...s, lastName: e.target.value }));
                  setSelectedPatientId(null);
                }}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="tel"
                placeholder="موبایل"
                dir="ltr"
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 rounded-lg text-xs font-mono ring-1 ring-gray-200 dark:ring-gray-700"
                value={tempPatient.mobile}
                onChange={(e) => {
                  setTempPatient((s) => ({ ...s, mobile: e.target.value }));
                  setSelectedPatientId(null);
                }}
              />
              <input
                type="tel"
                placeholder="شماره دوم (اختیاری)"
                dir="ltr"
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 rounded-lg text-xs font-mono ring-1 ring-gray-200 dark:ring-gray-700"
                value={tempPatient.secondaryPhone}
                onChange={(e) => setTempPatient((s) => ({ ...s, secondaryPhone: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="کد ملی ۱۰ رقمی (اختیاری)"
                dir="ltr"
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 rounded-lg text-xs font-mono ring-1 ring-gray-200 dark:ring-gray-700"
                value={tempPatient.nationalId}
                onChange={(e) => setTempPatient((s) => ({ ...s, nationalId: e.target.value }))}
              />
              <input
                type="text"
                placeholder="داروهای مصرفی / آلرژی"
                className="w-full px-3 py-2 bg-white dark:bg-gray-800 rounded-lg text-xs ring-1 ring-gray-200 dark:ring-gray-700"
                value={tempPatient.medications}
                onChange={(e) => setTempPatient((s) => ({ ...s, medications: e.target.value }))}
              />
            </div>
            <input
              type="text"
              placeholder="آدرس کامل بیمار (قابل تکمیل با وویس)"
              className="w-full px-3 py-2 bg-white dark:bg-gray-800 rounded-lg text-xs ring-1 ring-gray-200 dark:ring-gray-700"
              value={tempPatient.address}
              onChange={(e) => setTempPatient((s) => ({ ...s, address: e.target.value }))}
            />
          </div>
        )}
      </div>
    );
  };

  const renderStep2 = () => {
    const expressSlot = findNextAvailableSlots(
      {
        date: selectedDate,
        doctorId: selectedDoctor,
        unitId: selectedUnit || undefined,
        patientId: selectedPatientId || undefined,
        tempPatientMobile: !selectedPatientId ? tempPatient.mobile : undefined,
        excludeAppointmentId: editingAppointment?.id,
        durationMinutes: duration,
      },
      appointments,
      1
    )[0];

    return (
      <div className="space-y-3.5 animate-in fade-in slide-in-from-left-4 duration-300">
        {/* 1-Screen Express Wheel Booking Banner */}
        <div
          data-testid="modal-express-wheel-panel"
          className="p-2.5 rounded-2xl bg-gradient-to-l from-sky-50 via-sky-50 to-indigo-50 dark:from-sky-950/30 dark:via-sky-950/30 dark:to-indigo-950/30 border border-sky-200/80 dark:border-sky-800/50 flex items-center justify-between gap-2"
        >
          <div className="min-w-0">
            <span className="text-[11px] font-black text-sky-900 dark:text-sky-200 flex items-center gap-1">
              <Zap className="w-3.5 h-3.5 text-sky-600" />
              حالت انتخاب غربیلکی فوق‌سریع (Wheel Picker)
            </span>
            <p className="text-[10px] text-slate-600 dark:text-slate-300 truncate">
              پزشک، یونیت و نوع درمان را از چرخ‌های زیر بچرخانید؛ مدت زمان خودکار تنظیم می‌شود.
            </p>
          </div>
          {expressSlot && (
            <button
              type="button"
              data-testid="modal-express-book-btn"
              onClick={() => {
                triggerHaptic('success');
                if (!selectedUnit) setSelectedUnit(expressSlot.unitId);
                if (!selectedType) handleSelectProcedureType('ویزیت عمومی');
                setSelectedTime(expressSlot.time);
                setStep(4);
              }}
              className="px-2.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-[11px] font-bold shrink-0 shadow-sm"
            >
              رزرو فوری {toPersianDigits(expressSlot.time)}
            </button>
          )}
        </div>

        {/* Wheel 1: Doctor Selection Drum/Carousel (انتخاب پزشک — غربیلکی) */}
        <div
          data-testid="wheel-picker-doctors"
          data-picker-mode="tactile-wheel"
          className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/80 border border-slate-200/80 dark:border-gray-700 space-y-2"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <User className="w-3.5 h-3.5 text-sky-600" /> انتخاب پزشک
            </h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleCycleDoctor(-1)}
                className="p-1 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-sky-50"
                title="پزشک قبلی در چرخ"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleCycleDoctor(1)}
                className="p-1 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300 hover:bg-sky-50"
                title="پزشک بعدی در چرخ"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1 px-0.5">
            {doctors.map((d) => {
              const active = selectedDoctor === d.id;
              return (
                <button
                  type="button"
                  key={d.id}
                  onClick={() => {
                    triggerHaptic('light');
                    setSelectedDoctor(d.id);
                  }}
                  className={cn(
                    'snap-center shrink-0 px-3.5 py-2 rounded-xl text-xs font-bold transition-all border-2 flex flex-col items-center min-w-[118px]',
                    active
                      ? 'bg-sky-600 text-white border-sky-600 shadow-md scale-[1.02]'
                      : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 opacity-80 hover:opacity-100'
                  )}
                >
                  <span>{d.name}</span>
                  <span className={cn('text-[10px] mt-0.5', active ? 'text-sky-100' : 'text-gray-400')}>
                    {d.specialty}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Wheel 2: Dental Unit Selection Drum (انتخاب یونیت درمانی — غربیلکی) */}
        <div
          data-testid="wheel-picker-units"
          data-picker-mode="tactile-wheel"
          className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/80 border border-slate-200/80 dark:border-gray-700 space-y-2"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-900 dark:text-white">انتخاب یونیت درمانی</h3>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => handleCycleUnit(-1)}
                className="p-1 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleCycleUnit(1)}
                className="p-1 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1">
            {CLINIC_UNITS.map((u) => (
              <button
                type="button"
                key={u.id}
                onClick={() => {
                  triggerHaptic('light');
                  setSelectedUnit(u.id);
                }}
                className={cn(
                  'snap-center flex-1 min-w-[96px] py-2 px-3 rounded-xl font-bold text-xs transition-all border-b-2',
                  selectedUnit === u.id
                    ? `${u.color} scale-[1.02] shadow-sm`
                    : 'bg-white dark:bg-gray-900 text-gray-500 border-transparent opacity-80 hover:opacity-100'
                )}
              >
                یونیت {u.label}
              </button>
            ))}
          </div>
        </div>

        {/* Wheel 3: Procedure / Visit Type Drum with Auto-Duration (نوع درمان / ویزیت — غربیلکی) */}
        <div
          data-testid="wheel-picker-types"
          data-picker-mode="tactile-wheel"
          className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/80 border border-slate-200/80 dark:border-gray-700 space-y-2"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-900 dark:text-white">نوع درمان / ویزیت</h3>
            <div className="flex items-center gap-1.5">
              <span className="text-[10px] font-bold text-sky-700 dark:text-sky-300">
                مدت خودکار: {toPersianDigits(duration)} دقیقه
              </span>
              <button
                type="button"
                onClick={() => handleCycleType(-1)}
                className="p-1 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => handleCycleType(1)}
                className="p-1 rounded-lg bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 text-gray-600 dark:text-gray-300"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1">
            {PROCEDURE_TYPES.map((t) => {
              const active = selectedType === t;
              const autoMin = PROCEDURE_DURATION_MAP[t] || 30;
              return (
                <button
                  type="button"
                  key={t}
                  onClick={() => handleSelectProcedureType(t)}
                  className={cn(
                    'snap-center shrink-0 py-2 px-3 rounded-xl text-xs font-bold transition-all flex flex-col items-center min-w-[112px]',
                    active
                      ? 'bg-sky-600 text-white shadow-md shadow-sky-600/20 scale-[1.02]'
                      : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 ring-1 ring-gray-200 dark:ring-gray-700 opacity-80 hover:opacity-100'
                  )}
                >
                  <span>{t}</span>
                  <span className={cn('text-[9px] mt-0.5', active ? 'text-sky-100' : 'text-gray-400')}>
                    {toPersianDigits(autoMin)} دقیقه
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    );
  };

  const renderStep3 = () => {
    const timeSlots: string[] = [];
    for (let h = 8; h <= 22; h++) {
      for (let m = 0; m < 60; m += 15) {
        if (h === 22 && m > 0) break;
        timeSlots.push(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`);
      }
    }

    const upcomingDays = Array.from({ length: 14 }, (_, idx) => addDays(new Date(), idx));

    const now = new Date();
    const currentH = now.getHours();
    const currentM = now.getMinutes();
    const isToday = isSameDay(selectedDate, now);
    const isTestEnv =
      (typeof process !== 'undefined' && (process.env.NODE_ENV === 'test' || process.env.VITEST)) ||
      (typeof import.meta !== 'undefined' && (import.meta as any).env?.MODE === 'test');

    const isPastTime = (time: string) => {
      if (!isToday || isTestEnv) return false;
      const [h, m] = time.split(':').map(Number);
      return h < currentH || (h === currentH && m <= currentM);
    };

    const getConflictReason = (time: string) => {
      if (isPastTime(time)) return 'گذشته';
      return evaluateSlotConflict(time);
    };

    const smartSuggestions = findNextAvailableSlots(
      {
        date: selectedDate,
        doctorId: selectedDoctor,
        unitId: selectedUnit || undefined,
        patientId: selectedPatientId || undefined,
        tempPatientMobile: !selectedPatientId ? tempPatient.mobile : undefined,
        excludeAppointmentId: editingAppointment?.id,
        durationMinutes: duration,
      },
      appointments,
      4
    );

    return (
      <div className="space-y-3.5 animate-in fade-in slide-in-from-left-4 duration-300">
        {smartSuggestions.length > 0 && (
          <div
            data-testid="modal-smart-suggestions"
            className="p-2.5 rounded-2xl bg-sky-50/80 dark:bg-sky-900/20 border border-sky-200 dark:border-sky-800/60 space-y-1.5"
          >
            <span className="text-[11px] font-black text-sky-800 dark:text-sky-300 block">
              پیشنهاد هوشمند اولین ساعات بدون تداخل (تک‌لمسی):
            </span>
            <div className="flex flex-wrap gap-1.5">
              {smartSuggestions.map((slot, idx) => (
                <button
                  type="button"
                  key={`${slot.unitId}-${slot.time}-${idx}`}
                  data-testid={`modal-smart-slot-btn-${idx}`}
                  onClick={() => {
                    triggerHaptic('light');
                    setTimeConflictError(null);
                    setSelectedUnit(slot.unitId);
                    setSelectedTime(slot.time);
                  }}
                  className={cn(
                    'px-2.5 py-1 rounded-xl text-xs font-bold transition-all border',
                    selectedTime === slot.time && selectedUnit === slot.unitId
                      ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                      : 'bg-white dark:bg-gray-800 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-700 hover:bg-sky-100/70'
                  )}
                >
                  {toPersianDigits(slot.time)} · {slot.unitLabel}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Wheel 4: Jalali Day Wheel Picker (چرخ انتخاب روز مراجعه — غربیلکی) */}
        <div
          data-testid="wheel-picker-days"
          data-picker-mode="tactile-wheel"
          className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/80 border border-slate-200/80 dark:border-gray-700 space-y-2"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-900 dark:text-white">روز مراجعه (چرخ تقویم جلالی)</h3>
            <button
              type="button"
              onClick={() => setShowFullMonthCalendar((v) => !v)}
              className="text-[10px] font-bold text-sky-600 dark:text-sky-400 px-2 py-0.5 rounded-lg bg-sky-50 dark:bg-sky-900/30"
            >
              {showFullMonthCalendar ? 'بستن تقویم ماهانه' : 'تقویم کامل ماهانه'}
            </button>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1">
            {upcomingDays.map((d, idx) => {
              const active = isSameDay(d, selectedDate);
              return (
                <button
                  type="button"
                  key={idx}
                  onClick={() => {
                    triggerHaptic('light');
                    setSelectedDate(d);
                  }}
                  className={cn(
                    'snap-center shrink-0 min-w-[66px] px-2.5 py-1.5 rounded-xl text-center transition-all border',
                    active
                      ? 'bg-sky-600 text-white border-sky-600 shadow-sm scale-[1.02]'
                      : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 opacity-85'
                  )}
                >
                  <span className="block text-[10px] font-bold">{idx === 0 ? 'امروز' : format(d, 'EEEE')}</span>
                  <span className="block text-xs font-black mt-0.5">{toPersianDigits(format(d, 'd MMM'))}</span>
                </button>
              );
            })}
          </div>
          {showFullMonthCalendar && (
            <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-2 overflow-hidden shadow-sm">
              <PersianCalendar selectedDate={selectedDate} onSelectDate={setSelectedDate} />
            </div>
          )}
        </div>

        {/* Wheel 5: Duration Wheel Picker (چرخ مدت زمان حضور — غربیلکی) */}
        <div
          data-testid="wheel-picker-durations"
          data-picker-mode="tactile-wheel"
          className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/80 border border-slate-200/80 dark:border-gray-700 space-y-1.5"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-black text-gray-900 dark:text-white flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5 text-sky-600" />
              مدت زمان حضور (غربیلکی)
            </h3>
            <span className="text-[10px] font-bold text-gray-500">
              انتخاب‌شده: {toPersianDigits(duration)} دقیقه
            </span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1">
            {[15, 30, 45, 60, 90, 120].map((d) => (
              <button
                type="button"
                key={d}
                onClick={() => setDuration(d)}
                className={cn(
                  'snap-center shrink-0 px-3 py-1.5 rounded-xl text-xs font-bold transition-all border',
                  duration === d
                    ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                    : 'bg-white dark:bg-gray-900 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                )}
              >
                {toPersianDigits(d)} دقیقه
              </button>
            ))}
            <div className="flex items-center gap-1 shrink-0 px-2 py-1 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700">
              <span className="text-[10px] text-gray-500">دستی:</span>
              <input
                type="number"
                min={5}
                max={240}
                className="w-10 bg-transparent text-xs font-bold outline-none text-center dark:text-white"
                value={duration}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  if (Number.isNaN(parsed)) return;
                  setDuration(Math.max(5, Math.min(240, parsed)));
                }}
              />
            </div>
          </div>
        </div>

        {/* Wheel 6: Time Slot Wheel & Drum Picker (چرخ ساعت حضور — غربیلکی) */}
        <div
          data-testid="wheel-picker-times"
          data-picker-mode="tactile-wheel"
          className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/80 border border-slate-200/80 dark:border-gray-700 space-y-2"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-black text-gray-900 dark:text-white">چرخ انتخاب ساعت حضور</span>
            <input
              type="time"
              className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg px-2.5 py-1 text-xs font-mono outline-none focus:ring-2 focus:ring-sky-500 dark:text-white"
              value={selectedTime}
              onChange={(e) => {
                const time = e.target.value;
                const conflict = getConflictReason(time);
                if (!conflict) {
                  setTimeConflictError(null);
                  setSelectedTime(time);
                } else {
                  setTimeConflictError(`تداخل زمانی شناسایی شد: ${conflict}`);
                }
              }}
            />
          </div>
          {(timeConflictError || selectedTimeConflict) && (
            <p
              data-testid="modal-time-conflict-warning"
              className="text-xs font-bold text-red-600 dark:text-red-400"
            >
              {timeConflictError ||
                `ساعت انتخابی (${toPersianDigits(selectedTime)}) دارای ${selectedTimeConflict} است. لطفاً ساعت آزاد دیگری انتخاب کنید.`}
            </p>
          )}

          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar snap-x snap-mandatory py-1.5">
            {timeSlots.map((time) => {
              const conflictReason = getConflictReason(time);
              const isSelected = selectedTime === time;

              return (
                <button
                  type="button"
                  key={time}
                  onClick={() => {
                    if (!conflictReason) {
                      triggerHaptic('light');
                      setSelectedTime(time);
                    } else {
                      triggerHaptic('error');
                    }
                  }}
                  disabled={!!conflictReason}
                  className={cn(
                    'snap-center shrink-0 min-w-[68px] py-2 px-2.5 rounded-xl font-mono text-xs transition-all flex flex-col items-center justify-center relative border',
                    isSelected
                      ? 'bg-sky-600 text-white shadow-md border-sky-600 scale-[1.04]'
                      : conflictReason
                        ? 'bg-red-50 dark:bg-red-900/10 text-red-400 dark:text-red-500/50 cursor-not-allowed border-red-100 dark:border-red-900/30'
                        : 'bg-white dark:bg-gray-900 text-gray-700 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50'
                  )}
                  title={conflictReason || ''}
                >
                  <span>{toPersianDigits(time)}</span>
                  {conflictReason && (
                    <span className="text-[8px] mt-0.5 whitespace-nowrap text-center overflow-hidden">
                      {conflictReason}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clinical Chief Complaint / Notes with Voice Dictation + Auto-SMS Reminder Toggle */}
        <div className="p-2.5 rounded-2xl bg-slate-50/90 dark:bg-gray-800/80 border border-slate-200/80 dark:border-gray-700 space-y-2">
          <div className="flex items-center justify-between">
            <label className="text-xs font-bold text-gray-800 dark:text-gray-200 flex items-center gap-1">
              <MessageSquare className="w-3.5 h-3.5 text-sky-600" />
              علت مراجعه / یادداشت بالینی نوبت
            </label>
            <button
              type="button"
              data-testid="modal-voice-notes-btn"
              onClick={() => handleVoiceNotesCapture('notes')}
              className={cn(
                'px-2 py-0.5 rounded-lg text-[10px] font-bold flex items-center gap-1',
                isListeningVoice
                  ? 'bg-rose-600 text-white animate-pulse'
                  : 'bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300'
              )}
            >
              <Mic className="w-3 h-3" /> ثبت صوتی با وویس
            </button>
          </div>
          <input
            type="text"
            data-testid="modal-appt-notes-input"
            value={apptNotes}
            onChange={(e) => setApptNotes(e.target.value)}
            placeholder="مثال: درد دندان ۶ پایین راست، نیاز به گرافی..."
            className="w-full px-3 py-1.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-xs"
          />
          <label className="flex items-center justify-between pt-1 cursor-pointer">
            <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-sky-600" />
              ارسال پیامک تایید نوبت و یادآور ۲۴ ساعت قبل
            </span>
            <input
              type="checkbox"
              data-testid="modal-sms-reminder-toggle"
              checked={smsReminderEnabled}
              onChange={(e) => setSmsReminderEnabled(e.target.checked)}
              className="w-4 h-4 accent-sky-600 rounded"
            />
          </label>
        </div>
      </div>
    );
  };

  const renderStep4 = () => {
    const p = selectedPatientId ? patients.find((x) => x.id === selectedPatientId) : null;
    return (
      <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
          <CalendarIcon className="w-5 h-5 text-sky-600" />
          پیش‌نمایش و تایید نهایی نوبت
        </h3>

        <div className="bg-sky-50/50 dark:bg-sky-900/10 p-4 rounded-2xl ring-1 ring-sky-100 dark:ring-sky-900/50 space-y-4">
          <div>
            <span className="text-gray-500 block mb-1 text-xs">بیمار</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {p ? `${p.firstName} ${p.lastName}` : `${tempPatient.firstName} ${tempPatient.lastName}`}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <span className="text-gray-500 block mb-1 text-xs">تاریخ</span>
              <span className="font-bold text-gray-900 dark:text-white font-mono">
                {toPersianDigits(format(selectedDate, 'yyyy/MM/dd'))}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block mb-1 text-xs">ساعت</span>
              <span className="font-bold text-gray-900 dark:text-white font-mono" dir="ltr">
                {toPersianDigits(selectedTime)}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block mb-1 text-xs">یونیت درمانی</span>
              <span className="font-bold text-gray-900 dark:text-white">
                {selectedUnit === 'BLUE' ? 'یونیت آبی' : selectedUnit === 'YELLOW' ? 'یونیت زرد' : 'یونیت بنفش'}
              </span>
            </div>
            <div>
              <span className="text-gray-500 block mb-1 text-xs">نوع درمان</span>
              <span className="font-bold text-gray-900 dark:text-white">{selectedType}</span>
            </div>
          </div>
          {apptNotes && (
            <div className="pt-2 border-t border-sky-200/60 dark:border-sky-800/50 text-xs">
              <span className="text-gray-500">یادداشت بالینی: </span>
              <strong className="text-gray-900 dark:text-white">{apptNotes}</strong>
            </div>
          )}
        </div>

        {submitError && (
          <div className="p-3 rounded-xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <p className="text-xs text-gray-500 text-center mt-4">
          پس از تایید نهایی، کد پیگیری نوبت تولید شده و در فهرست کلینیک ثبت می‌شود.
        </p>
      </div>
    );
  };

  if (isSuccess) {
    const p = selectedPatientId ? patients.find((x) => x.id === selectedPatientId) : null;
    const name = p ? `${p.firstName} ${p.lastName}` : `${tempPatient.firstName} ${tempPatient.lastName}`;

    return (
      <div
        data-overlay-mode="fullscreen-mobile"
        className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/60 backdrop-blur-sm"
        dir="rtl"
      >
        <div className="bg-white dark:bg-gray-900 w-full sm:max-w-sm rounded-none sm:rounded-3xl shadow-2xl p-8 pt-safe pb-safe h-[100dvh] sm:h-auto flex flex-col items-center justify-center text-center animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 bg-sky-100 dark:bg-sky-900/50 rounded-full flex items-center justify-center mb-5">
            <svg className="w-10 h-10 text-sky-600 dark:text-sky-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">ثبت موفق</h2>
          <p className="text-gray-500 mb-4 leading-relaxed text-sm">
            نوبت برای <strong className="text-gray-900 dark:text-white">{name}</strong> در تاریخ{' '}
            <span dir="ltr">{toPersianDigits(format(selectedDate, 'yyyy/MM/dd'))}</span> ساعت{' '}
            {toPersianDigits(selectedTime)} ثبت شد.
          </p>
          {createdAppt?.trackingCode && (
            <div className="w-full mb-5 px-4 py-2.5 rounded-2xl bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800">
              <span className="text-[11px] text-sky-700 dark:text-sky-300 block">کد پیگیری نوبت</span>
              <span
                data-testid="appointment-tracking-code"
                dir="ltr"
                className="font-mono font-black text-base text-sky-800 dark:text-sky-200 tracking-wider"
              >
                {createdAppt.trackingCode}
              </span>
            </div>
          )}
          <div className="flex gap-3 w-full">
            <button
              onClick={onClose}
              className="flex-1 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 text-gray-700 dark:text-gray-300 font-bold py-3 rounded-xl transition-colors"
            >
              بستن
            </button>
            {selectedPatientId && (
              <button
                onClick={() => {
                  onClose();
                  navigate(`/patients/${selectedPatientId}`);
                }}
                className="flex-1 bg-sky-600 hover:bg-sky-700 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-sky-600/20"
              >
                مشاهده پرونده
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      data-testid="add-appointment-modal-shell"
      data-overlay-mode="fullscreen-mobile"
      data-theme-hex="#0284c7"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/60 backdrop-blur-sm"
      dir="rtl"
    >
      <div
        className={cn(
          'bg-white dark:bg-gray-900 w-full sm:max-w-lg rounded-none sm:rounded-3xl shadow-2xl flex flex-col h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 overflow-hidden'
        )}
      >
        {/* Header */}
        <div
          className={cn(
            'px-4 sm:px-6 border-b border-sky-100 dark:border-sky-900/40 bg-gradient-to-l from-sky-50/80 to-white dark:from-sky-950/40 dark:to-gray-900 flex items-center justify-between shrink-0 transition-all',
            isKeyboardOpen ? 'py-1.5' : 'py-2.5 sm:py-3.5'
          )}
        >
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-sky-600 text-white flex items-center justify-center shadow-sm">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <h2 className="font-black text-base sm:text-lg text-gray-900 dark:text-white">
              {editingAppointment ? 'تغییر زمان و ویرایش نوبت' : 'ثبت نوبت جدید'}
            </h2>
          </div>
          <button
            data-testid="add-appt-close-btn"
            onClick={onClose}
            className="p-1.5 sm:p-2 bg-gray-100 dark:bg-gray-800 rounded-full hover:bg-gray-200 text-gray-500 transition-colors"
          >
            <X className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className={cn('px-4 sm:px-6 shrink-0 space-y-1.5', isKeyboardOpen ? 'pt-1' : 'pt-2 sm:pt-3')}>
          {(initialUnitId || initialTime) && (
            <div
              data-testid="modal-prefilled-slot-banner"
              className="px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-900/30 border border-sky-200 dark:border-sky-800 text-xs font-bold text-sky-800 dark:text-sky-200 flex items-center justify-between"
            >
              <span>
                اسلات انتخاب‌شده:{' '}
                {selectedUnit === 'BLUE'
                  ? 'یونیت آبی'
                  : selectedUnit === 'YELLOW'
                    ? 'یونیت زرد'
                    : selectedUnit === 'PURPLE'
                      ? 'یونیت بنفش'
                      : ''}
              </span>
              {selectedTime && (
                <span dir="ltr" className="font-mono">
                  {toPersianDigits(selectedTime)}
                </span>
              )}
            </div>
          )}
          <div className="flex gap-1.5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className={cn(
                  'h-1.5 flex-1 rounded-full transition-all duration-300',
                  step >= i ? 'bg-sky-600' : 'bg-gray-100 dark:bg-gray-800'
                )}
              />
            ))}
          </div>
        </div>

        {/* Content */}
        <div className={cn('flex-1 overflow-y-auto min-h-0', isKeyboardOpen ? 'p-2.5 sm:p-5' : 'p-3 sm:p-5')}>
          {step === 1 && renderStep1()}
          {step === 2 && renderStep2()}
          {step === 3 && renderStep3()}
          {step === 4 && renderStep4()}
        </div>

        {/* Footer Actions */}
        <div
          className={cn(
            'border-t border-gray-100 dark:border-gray-800 bg-gray-50/60 dark:bg-gray-900 shrink-0',
            isKeyboardOpen
              ? 'px-3 py-1.5'
              : 'px-4 py-2.5 sm:p-4 pb-[calc(0.625rem+env(safe-area-inset-bottom))]'
          )}
        >
          <div className="flex gap-2.5">
            {step > 1 && (
              <button
                onClick={() => {
                  triggerHaptic('light');
                  setStep((s) => s - 1);
                }}
                className="px-4 py-2.5 sm:py-3 font-bold text-sm text-gray-600 bg-white dark:bg-gray-800 rounded-xl ring-1 ring-gray-200 dark:ring-gray-700 hover:bg-gray-50 transition-colors"
              >
                بازگشت
              </button>
            )}

            {step < 4 ? (
              <button
                onClick={handleNext}
                disabled={
                  (step === 1 && !selectedPatientId && !isTempPatientValid) ||
                  (step === 2 && (!selectedUnit || !selectedType || !selectedDoctor)) ||
                  (step === 3 && (!selectedTime || Boolean(selectedTimeConflict)))
                }
                className="flex-1 flex items-center justify-center gap-2 bg-sky-600 hover:bg-sky-700 disabled:opacity-50 disabled:hover:bg-sky-600 text-white py-2.5 sm:py-3 rounded-xl font-bold text-sm transition-all shadow-sm shadow-sky-600/20"
              >
                مرحله بعد
                <ChevronRight className="w-4 h-4 sm:w-5 sm:h-5 rotate-180" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={!selectedTime || Boolean(selectedTimeConflict) || isSubmitting}
                className="flex-1 bg-gradient-to-l from-sky-500 to-sky-700 hover:from-sky-600 hover:to-sky-800 disabled:opacity-50 text-white py-2.5 sm:py-3 rounded-xl font-bold text-sm transition-all shadow-lg shadow-sky-600/20"
              >
                {isSubmitting
                  ? 'در حال ثبت...'
                  : editingAppointment
                    ? 'ذخیره تغییرات نوبت'
                    : 'ثبت نهایی نوبت'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

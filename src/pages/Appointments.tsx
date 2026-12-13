import React, { useState, useMemo, useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useAppStore } from '../store';
import {
  Calendar as CalendarIcon,
  Plus,
  ChevronRight,
  ChevronLeft,
  Clock,
  Globe,
  User,
  List,
  LayoutGrid,
  Search,
  UserPlus,
  CheckCircle2,
  Share2,
  Sparkles,
  Printer,
  Stethoscope,
  AlertTriangle,
  Zap,
  ArrowLeft,
  X,
} from 'lucide-react';
import { format, addDays, subDays } from 'date-fns-jalali';
import { cn, toPersianDigits, triggerHaptic, getPatientMedicalFlags, normalizePersianSearch, toEnglishDigits } from '../utils';
import { getPatientFinancialSummary } from '../utils/financeEngine';
import { findNextAvailableSlots, getNextClinicalAppointmentStatus } from '../utils/appointmentEngine';
import type { Appointment } from '../types';
import { printOfficialClinicReport } from '../utils/exportPrint';
import { MODULE_THEMES } from '../config/moduleThemes';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { WaitlistModal } from '../components/WaitlistModal';
import { PersianCalendar } from '../components/PersianCalendar';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';

export default function Appointments() {
  const {
    appointments,
    patients,
    doctors,
    waitlist,
    treatmentRecords,
    financeTransactions,
    cheques,
    installmentPlans,
    updateAppointmentStatus,
    updateWaitlistStatus,
    convertTempAppointmentToPatient,
    canManageAppointments,
    canViewFinance,
  } = useAppStore();

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const apptTheme = MODULE_THEMES.appointments;

  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const param = searchParams.get('date');
    if (param) {
      const ymdMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(param.trim());
      if (ymdMatch) {
        const localDate = new Date(Number(ymdMatch[1]), Number(ymdMatch[2]) - 1, Number(ymdMatch[3]), 12, 0, 0);
        if (!Number.isNaN(localDate.getTime())) return localDate;
      }
      const parsed = new Date(param);
      if (!Number.isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
  });

  const initialPatientIdParam = searchParams.get('patientId');
  const initialCallerPhoneParam = searchParams.get('callerPhone') || '';
  const [modalInitialPatientId, setModalInitialPatientId] = useState<string | null>(initialPatientIdParam);
  const [modalInitialCallerPhone, setModalInitialCallerPhone] = useState<string>(initialCallerPhoneParam);
  const [isModalOpen, setIsModalOpen] = useState(() => Boolean(initialPatientIdParam || initialCallerPhoneParam));
  const [prefilledSlot, setPrefilledSlot] = useState<{ unitId?: string; time?: string } | null>(null);
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null);
  const [pendingWaitlistId, setPendingWaitlistId] = useState<string | null>(null);
  const [isWaitlistOpen, setIsWaitlistOpen] = useState(false);

  const [viewMode, setViewMode] = useState<'LIST' | 'UNIT' | 'TIMELINE' | 'WEEK'>('LIST');
  const [doctorFilter, setDoctorFilter] = useState<string>('ALL');
  const [isCalendarExpanded, setIsCalendarExpanded] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [isSearchOpen, setIsSearchOpen] = useState(() => Boolean(searchParams.get('q')));
  const [activeFilter, setActiveFilter] = useState<
    'ALL' | 'BOOKED' | 'ARRIVED' | 'IN_UNIT' | 'TREATED' | 'PENDING_PAYMENT' | 'COMPLETED' | 'CANCELLED_NO_SHOW'
  >('ALL');
  const [expandedApptId, setExpandedApptId] = useState<string | null>(null);
  const [convertingApptId, setConvertingApptId] = useState<string | null>(null);
  const busyStatusIdsRef = useRef<Set<string>>(new Set());

  const handlePrevDay = () => setSelectedDate(subDays(selectedDate, 1));
  const handleNextDay = () => setSelectedDate(addDays(selectedDate, 1));
  const handleToday = () => setSelectedDate(new Date());

  useEffect(() => {
    if (!isCalendarExpanded) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsCalendarExpanded(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isCalendarExpanded]);

  const handleShareAppointment = async (appt: any, patient: any) => {
    triggerHaptic('light');
    const time = format(new Date(appt.date), 'HH:mm');
    const dateStr = format(new Date(appt.date), 'yyyy/MM/dd');
    const pName = patient
      ? `${patient.firstName} ${patient.lastName}`
      : appt.tempPatient
        ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
        : 'ناشناس';
    const trackingLine = appt.trackingCode ? `\nکد پیگیری: ${appt.trackingCode}` : '';
    const text = `نوبت دندانپزشکی مینادنتال\nبیمار: ${pName}\nتاریخ: ${dateStr}\nساعت: ${time}${trackingLine}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: 'نوبت دندانپزشکی',
          text,
        });
      } catch (err) {
        console.error('Error sharing', err);
      }
    } else if (navigator.clipboard) {
      await navigator.clipboard.writeText(text).catch(() => {});
    }
  };

  // All appointments on selectedDate (before status/search filtering) for accurate KPIs
  const selectedDayAllAppointments = useMemo(() => {
    return appointments.filter((a) => {
      const apptDate = new Date(a.date);
      const sameDay =
        apptDate.getDate() === selectedDate.getDate() &&
        apptDate.getMonth() === selectedDate.getMonth() &&
        apptDate.getFullYear() === selectedDate.getFullYear();
      if (!sameDay) return false;
      if (doctorFilter !== 'ALL' && a.doctorId !== doctorFilter) return false;
      return true;
    });
  }, [appointments, selectedDate, doctorFilter]);

  const patientsById = useMemo(() => new Map(patients.map((p) => [p.id, p])), [patients]);
  const doctorsById = useMemo(() => new Map(doctors.map((d) => [d.id, d])), [doctors]);

  const todayAppointments = useMemo(() => {
    let filtered = [...selectedDayAllAppointments];

    if (activeFilter !== 'ALL') {
      if (activeFilter === 'CANCELLED_NO_SHOW') {
        filtered = filtered.filter((a) => a.status === 'CANCELLED' || a.status === 'NO_SHOW');
      } else {
        filtered = filtered.filter((a) => a.status === activeFilter);
      }
    }

    if (searchQuery.trim()) {
      const normalizedQuery = normalizePersianSearch(searchQuery);
      const digitQuery = toEnglishDigits(searchQuery).replace(/\D/g, '');
      const isAlphanumericCode = /^(apt|trt|pay|chq|ins|lab|imp|dpo|md)-/i.test(normalizedQuery) || /[a-z\u0600-\u06FF]/i.test(normalizedQuery.replace(/^\+/, ''));
      filtered = filtered.filter((a) => {
        const patient = a.patientId ? patientsById.get(a.patientId) : undefined;
        const doctor = a.doctorId ? doctorsById.get(a.doctorId) : undefined;
        const fullName = patient
          ? normalizePersianSearch(`${patient.firstName} ${patient.lastName}`)
          : a.tempPatient
            ? normalizePersianSearch(`${a.tempPatient.firstName} ${a.tempPatient.lastName}`)
            : '';
        const nameMatch = fullName.includes(normalizedQuery);
        const rawMobile = toEnglishDigits(patient?.mobile || a.tempPatient?.mobile || '').replace(/\D/g, '');
        const phoneMatch = Boolean(
          !isAlphanumericCode &&
            digitQuery.length >= 3 &&
            rawMobile.includes(digitQuery)
        );
        const fileMatch = Boolean(
          patient?.fileNumber && normalizePersianSearch(patient.fileNumber).includes(normalizedQuery)
        );
        const trackingMatch = Boolean(
          a.trackingCode && normalizePersianSearch(a.trackingCode).includes(normalizedQuery)
        );
        const doctorMatch = Boolean(doctor && normalizePersianSearch(doctor.name).includes(normalizedQuery));
        const typeMatch = Boolean(a.type && normalizePersianSearch(a.type).includes(normalizedQuery));
        const notesMatch = Boolean(a.notes && normalizePersianSearch(a.notes).includes(normalizedQuery));
        return nameMatch || phoneMatch || fileMatch || trackingMatch || doctorMatch || typeMatch || notesMatch;
      });
    }

    return filtered.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  }, [selectedDayAllAppointments, activeFilter, searchQuery, patientsById, doctorsById]);

  // Smart Next-Available Slot Finder (Section 80 MD-SCHEDULING-001)
  const smartNextSlots = useMemo(() => {
    return findNextAvailableSlots(
      {
        date: selectedDate,
        doctorId: doctorFilter !== 'ALL' ? doctorFilter : undefined,
        durationMinutes: 30,
      },
      appointments,
      6
    );
  }, [selectedDate, doctorFilter, appointments]);

  // Total open slots count for the day across 3 units
  const openSlotsCountToday = useMemo(() => {
    return findNextAvailableSlots(
      {
        date: selectedDate,
        doctorId: doctorFilter !== 'ALL' ? doctorFilter : undefined,
        durationMinutes: 30,
      },
      appointments,
      66
    ).length;
  }, [selectedDate, doctorFilter, appointments]);

  const waitingCount = useMemo(() => waitlist.filter((w) => w.status === 'WAITING').length, [waitlist]);

  // Precomputed O(1) patient financial debt map (gated by canViewFinance)
  const patientDebtMap = useMemo(() => {
    const map = new Map<string, number>();
    if (!canViewFinance) return map;
    for (const p of patients) {
      const summary = getPatientFinancialSummary(
        p.id,
        treatmentRecords,
        financeTransactions,
        cheques,
        installmentPlans
      );
      map.set(p.id, summary.remainingDebt);
    }
    return map;
  }, [canViewFinance, patients, treatmentRecords, financeTransactions, cheques, installmentPlans]);

  const timelineHours = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20];

  // 7-Day Jalali quick strip centered from selectedDate (or starting today)
  const jalaliSevenDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const dayDate = addDays(selectedDate, idx - 1);
      const count = appointments.filter((a) => {
        const d = new Date(a.date);
        return (
          d.getDate() === dayDate.getDate() &&
          d.getMonth() === dayDate.getMonth() &&
          d.getFullYear() === dayDate.getFullYear() &&
          a.status !== 'CANCELLED' &&
          a.status !== 'NO_SHOW' &&
          (doctorFilter === 'ALL' || a.doctorId === doctorFilter)
        );
      }).length;
      const isSelected =
        dayDate.getDate() === selectedDate.getDate() &&
        dayDate.getMonth() === selectedDate.getMonth() &&
        dayDate.getFullYear() === selectedDate.getFullYear();
      return { idx, date: dayDate, count, isSelected };
    });
  }, [selectedDate, appointments, doctorFilter]);

  const weekDays = useMemo(() => {
    return Array.from({ length: 7 }, (_, idx) => {
      const dayDate = addDays(selectedDate, idx);
      const dayAppts = appointments
        .filter((a) => {
          const d = new Date(a.date);
          return (
            d.getDate() === dayDate.getDate() &&
            d.getMonth() === dayDate.getMonth() &&
            d.getFullYear() === dayDate.getFullYear() &&
            (doctorFilter === 'ALL' || a.doctorId === doctorFilter)
          );
        })
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
      return { offset: idx, date: dayDate, appointments: dayAppts };
    });
  }, [selectedDate, appointments, doctorFilter]);

  const units = ['BLUE', 'YELLOW', 'PURPLE'];
  const unitNames: Record<string, string> = {
    BLUE: 'یونیت آبی',
    YELLOW: 'یونیت زرد',
    PURPLE: 'یونیت بنفش',
    NONE: 'بدون یونیت',
  };

  const getUnitAppointments = (unitId: string) => {
    return todayAppointments.filter((a) => a.unitId === unitId);
  };

  const calendarEvents = appointments.map((a) => {
    let type: 'normal' | 'warning' | 'success' = 'normal';
    if (a.status === 'NO_SHOW' || a.status === 'CANCELLED') type = 'warning';
    if (a.status === 'COMPLETED' || a.status === 'TREATED') type = 'success';
    return {
      date: new Date(a.date).toISOString().split('T')[0],
      type,
    };
  });

  const handleCreatePatient = async (appt: any) => {
    if (!appt.tempPatient || convertingApptId === appt.id) return;
    setConvertingApptId(appt.id);
    triggerHaptic('success');
    try {
      const createdPatient = await convertTempAppointmentToPatient(appt.id);
      if (createdPatient) {
        navigate(`/patients/${createdPatient.id}`);
      }
    } catch (error) {
      console.error('Failed to create patient:', error);
    } finally {
      setConvertingApptId(null);
    }
  };

  const handleAdvanceStatus = (apptId: string, nextStatus: any) => {
    if (busyStatusIdsRef.current.has(apptId)) return;
    busyStatusIdsRef.current.add(apptId);
    triggerHaptic('success');
    updateAppointmentStatus(apptId, nextStatus);
    setTimeout(() => {
      busyStatusIdsRef.current.delete(apptId);
    }, 250);
  };

  const handleEmergencyWalkIn = () => {
    triggerHaptic('warning');
    const firstSlot = smartNextSlots[0] || { unitId: 'BLUE' as const, time: '09:00' };
    setEditingAppointment(null);
    setPendingWaitlistId(null);
    setPrefilledSlot({ unitId: firstSlot.unitId, time: firstSlot.time });
    setModalInitialPatientId(null);
    setModalInitialCallerPhone('');
    setIsModalOpen(true);
  };

  const handlePrintDailySchedule = () => {
    triggerHaptic('light');
    const statusLabels: Record<string, string> = {
      BOOKED: 'در انتظار',
      CONFIRMED: 'تایید شده',
      ARRIVED: 'پذیرش شده',
      IN_UNIT: 'درمانگاه',
      TREATED: 'درمان شده',
      PENDING_PAYMENT: 'صندوق',
      COMPLETED: 'بایگانی',
      CANCELLED: 'کنسل',
      NO_SHOW: 'عدم حضور',
    };

    printOfficialClinicReport({
      title: `برنامه نوبت‌دهی روزانه کلینیک مینادنتال — ${toPersianDigits(format(selectedDate, 'EEEE d MMMM yyyy'))}`,
      subtitle: 'گزارش رسمی تفکیک ساعتی یونیت‌ها، پزشکان معالج و کدهای پیگیری (APT-)',
      summaryItems: [
        { label: 'کل نوبت‌های روز', value: `${toPersianDigits(todayAppointments.length)} نوبت` },
        {
          label: 'پذیرش / در یونیت',
          value: `${toPersianDigits(
            selectedDayAllAppointments.filter((a) => a.status === 'ARRIVED' || a.status === 'IN_UNIT').length
          )} نفر`,
        },
        { label: 'ظرفیت اسلات آزاد', value: `${toPersianDigits(openSlotsCountToday)} اسلات` },
        { label: 'بیماران لیست انتظار', value: `${toPersianDigits(waitingCount)} نفر` },
      ],
      sections: [
        {
          heading: 'جدول نوبت‌های روزانه و وضعیت حضور',
          columns: ['ساعت', 'نام بیمار و موبایل', 'پزشک معالج', 'یونیت', 'نوع خدمت', 'وضعیت', 'کد پیگیری'],
          rows: todayAppointments.map((appt) => {
            const patient = patients.find((p) => p.id === appt.patientId);
            const doctor = doctors.find((d) => d.id === appt.doctorId);
            const pName = patient
              ? `${patient.firstName} ${patient.lastName} (${toPersianDigits(patient.mobile)})`
              : appt.tempPatient
                ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName} (${toPersianDigits(appt.tempPatient.mobile || '')})`
                : 'ناشناس';
            return [
              toPersianDigits(format(new Date(appt.date), 'HH:mm')),
              pName,
              doctor?.name || '—',
              unitNames[appt.unitId] || appt.unitId,
              appt.type,
              statusLabels[appt.status] || appt.status,
              appt.trackingCode || '—',
            ];
          }),
        },
      ],
    });
  };

  const arrivedCount = selectedDayAllAppointments.filter((a) => a.status === 'ARRIVED').length;
  const inUnitCount = selectedDayAllAppointments.filter((a) => a.status === 'IN_UNIT').length;

  return (
    <div
      data-testid="appointments-full-viewport"
      data-layout-mode="full-viewport-calm"
      className="pt-2 px-2 sm:px-4 max-w-6xl mx-auto min-h-full flex flex-col gap-2 pb-4"
      dir="rtl"
    >
      {/* 1. Sky-Cyan Liquid Glass Command Header (#0284c7) */}
      <div
        data-testid="appointments-command-header"
        data-theme-hex={apptTheme.accentHex}
        className={cn(
          'relative rounded-2xl p-2.5 sm:p-3.5 bg-gradient-to-l border border-sky-200/70 dark:border-sky-800/40 shadow-sm backdrop-blur-xl transition-all',
          apptTheme.activeBg
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center justify-between flex-1 gap-2">
            <div className="flex items-center gap-2">
              <div
                className="w-9 h-9 rounded-xl flex items-center justify-center text-white shadow-sm shrink-0"
                style={{ backgroundColor: apptTheme.accentHex }}
              >
                <CalendarIcon className="w-4 h-4" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h1 className="text-sm sm:text-base font-black text-gray-900 dark:text-white">
                    نوبت‌دهی
                  </h1>
                  <span className="text-[11px] font-bold text-sky-700 dark:text-sky-300">
                    · {toPersianDigits(format(selectedDate, 'EEEE d MMMM yyyy'))}
                  </span>
                </div>
              </div>
            </div>
            <button
              type="button"
              data-testid="appointments-search-toggle-btn"
              title="جستجوی نوبت"
              aria-label="جستجوی نوبت"
              onClick={() => {
                triggerHaptic('light');
                setIsSearchOpen(!isSearchOpen);
              }}
              className={cn(
                'tactile-key p-1.5 rounded-xl transition-all border shrink-0',
                isSearchOpen
                  ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                  : 'bg-white/90 hover:bg-sky-50 text-sky-800 border-sky-200/70 dark:bg-gray-800 dark:text-sky-300 dark:border-gray-700'
              )}
            >
              <Search className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap">
            {/* Date Navigator with Jalali Calendar Popover */}
            <div className="relative flex items-center bg-white/90 dark:bg-gray-800/90 rounded-xl p-0.5 ring-1 ring-sky-200/70 dark:ring-sky-800/50">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  handlePrevDay();
                }}
                className="p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition-colors"
                title="روز قبل"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                data-testid="appointments-calendar-toggle-btn"
                aria-expanded={isCalendarExpanded}
                onClick={() => {
                  triggerHaptic('light');
                  setIsCalendarExpanded(!isCalendarExpanded);
                }}
                className="px-2 py-1 text-xs font-black text-sky-900 dark:text-sky-200 hover:bg-sky-50 dark:hover:bg-gray-700 rounded-lg transition-colors flex items-center gap-1"
              >
                {toPersianDigits(format(selectedDate, 'd MMM'))}
                <CalendarIcon className="w-3.5 h-3.5 text-sky-600" />
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  handleNextDay();
                }}
                className="p-1.5 rounded-lg hover:bg-sky-50 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition-colors"
                title="روز بعد"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic('light');
                  handleToday();
                }}
                className="px-2 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:bg-sky-50 dark:hover:bg-gray-700 rounded-lg transition-colors border-r border-sky-100 dark:border-gray-700"
              >
                امروز
              </button>

              {isCalendarExpanded &&
                typeof document !== 'undefined' &&
                createPortal(
                  <div
                    data-testid="appointments-calendar-portal"
                    data-overlay-mode="fullscreen-mobile"
                    dir="rtl"
                    role="dialog"
                    aria-modal="true"
                    aria-label="انتخاب تاریخ از تقویم جلالی"
                    className="fixed inset-0 z-[140] bg-slate-900/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150"
                    onClick={() => setIsCalendarExpanded(false)}
                  >
                    <div
                      className="bg-white dark:bg-gray-900 w-full sm:max-w-sm rounded-none sm:rounded-3xl shadow-2xl ring-1 ring-gray-900/10 dark:ring-gray-100/10 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] flex flex-col gap-3 overflow-y-auto animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-200"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center justify-between gap-2 pb-2 border-b border-gray-100 dark:border-gray-800">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-sky-100 dark:bg-sky-900/40 text-sky-600 dark:text-sky-300 flex items-center justify-center">
                            <CalendarIcon className="w-4 h-4" />
                          </div>
                          <div>
                            <h2 className="text-sm font-black text-gray-900 dark:text-white">
                              انتخاب روز از تقویم جلالی
                            </h2>
                            <p className="text-[11px] text-gray-500 dark:text-gray-400">
                              {toPersianDigits(format(selectedDate, 'EEEE d MMMM yyyy'))}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic('light');
                              handleToday();
                              setIsCalendarExpanded(false);
                            }}
                            className="px-2.5 py-1.5 rounded-xl bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 text-[11px] font-black transition-colors"
                          >
                            برو به امروز
                          </button>
                          <button
                            type="button"
                            data-testid="appointments-calendar-close-btn"
                            onClick={() => setIsCalendarExpanded(false)}
                            aria-label="بستن تقویم"
                            className="p-2 rounded-xl bg-gray-100 hover:bg-gray-200 dark:bg-gray-800 dark:hover:bg-gray-700 text-gray-600 dark:text-gray-300 transition-colors"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      <PersianCalendar
                        selectedDate={selectedDate}
                        onSelectDate={(date) => {
                          triggerHaptic('light');
                          setSelectedDate(date);
                          setIsCalendarExpanded(false);
                        }}
                        events={calendarEvents}
                      />
                    </div>
                  </div>,
                  document.body
                )}
            </div>

            {/* 1-Click Emergency Walk-In Injection */}
            <button
              type="button"
              data-testid="appointments-emergency-walkin-btn"
              onClick={handleEmergencyWalkIn}
              className="tactile-key flex items-center gap-1 bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60 px-2.5 py-1.5 rounded-xl font-bold text-xs transition-all"
              title="تزریق فوری نوبت اورژانسی در اولین اسلات آزاد"
            >
              <Zap className="w-3.5 h-3.5" />
              <span>اورژانسی</span>
            </button>

            {/* Primary Add Appointment Button */}
            <button
              type="button"
              data-testid="appointments-add-btn"
              onClick={() => {
                triggerHaptic('success');
                setEditingAppointment(null);
                setPendingWaitlistId(null);
                setModalInitialPatientId(null);
                setModalInitialCallerPhone('');
                setPrefilledSlot(null);
                setIsModalOpen(true);
              }}
              className="tactile-key flex items-center justify-center bg-sky-600 hover:bg-sky-700 text-white px-2.5 py-1.5 rounded-xl font-bold transition-all shadow-sm text-xs gap-1"
            >
              <Plus className="w-4 h-4" />
              <span>نوبت جدید</span>
            </button>
          </div>
        </div>

        {/* Animated Expandable Search Bar */}
        {isSearchOpen && (
          <div className="relative mt-2.5 animate-in fade-in slide-in-from-top-1 duration-200">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-sky-600" />
            <input
              type="text"
              data-testid="appointments-search-input"
              placeholder="جستجوی نام بیمار، شماره موبایل یا کد پیگیری (APT-)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full bg-white dark:bg-gray-900 rounded-xl py-2 pr-10 pl-9 shadow-sm ring-1 ring-sky-200 dark:ring-sky-800 focus:ring-2 focus:ring-sky-500 text-xs sm:text-sm font-bold text-gray-900 dark:text-white outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 text-gray-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {/* 2. Live Clinical Capacity & Status KPI Strip */}
        <div
          data-testid="appointments-kpi-strip"
          className="grid grid-cols-4 gap-1.5 mt-2.5"
        >
          <div
            data-testid="appointments-kpi-total"
            className="bg-white/85 dark:bg-gray-900/75 rounded-xl px-2.5 py-1.5 border border-sky-100 dark:border-gray-800 flex items-center justify-between"
          >
            <span className="text-[10px] sm:text-xs font-bold text-gray-500 dark:text-gray-400">نوبت‌های روز</span>
            <span className="text-xs sm:text-sm font-black text-sky-700 dark:text-sky-300 tabular-nums">
              {toPersianDigits(selectedDayAllAppointments.length)}
            </span>
          </div>
          <div
            data-testid="appointments-kpi-arrived"
            className="bg-white/85 dark:bg-gray-900/75 rounded-xl px-2.5 py-1.5 border border-teal-100 dark:border-gray-800 flex items-center justify-between"
          >
            <span className="text-[10px] sm:text-xs font-bold text-gray-500 dark:text-gray-400">حاضر در لابی</span>
            <span className="text-xs sm:text-sm font-black text-teal-700 dark:text-teal-300 tabular-nums">
              {toPersianDigits(arrivedCount)}
            </span>
          </div>
          <div
            data-testid="appointments-kpi-in-unit"
            className="bg-white/85 dark:bg-gray-900/75 rounded-xl px-2.5 py-1.5 border border-purple-100 dark:border-gray-800 flex items-center justify-between"
          >
            <span className="text-[10px] sm:text-xs font-bold text-gray-500 dark:text-gray-400">روی یونیت</span>
            <span className="text-xs sm:text-sm font-black text-purple-700 dark:text-purple-300 tabular-nums">
              {toPersianDigits(inUnitCount)}
            </span>
          </div>
          <div
            data-testid="appointments-kpi-open-slots"
            className="bg-white/85 dark:bg-gray-900/75 rounded-xl px-2.5 py-1.5 border border-emerald-100 dark:border-gray-800 flex items-center justify-between"
          >
            <span className="text-[10px] sm:text-xs font-bold text-gray-500 dark:text-gray-400">اسلات آزاد</span>
            <span className="text-xs sm:text-sm font-black text-emerald-700 dark:text-emerald-300 tabular-nums">
              {toPersianDigits(openSlotsCountToday)}
            </span>
          </div>
        </div>
      </div>

      {/* 3. 7-Day Jalali Non-Overlapping Horizontal Strip */}
      <div
        data-testid="appointments-jalali-strip"
        className="flex items-center flex-nowrap overflow-x-auto no-scrollbar gap-1.5 py-0.5"
      >
        {jalaliSevenDays.map((day) => (
          <button
            type="button"
            key={day.idx}
            data-testid={`appointments-jalali-day-${day.idx}`}
            aria-pressed={day.isSelected}
            onClick={() => {
              triggerHaptic('light');
              setSelectedDate(day.date);
            }}
            className={cn(
              'tactile-key shrink-0 min-w-[74px] px-2.5 py-1.5 rounded-xl border text-center transition-all flex items-center justify-between gap-1.5',
              day.isSelected
                ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                : 'bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border-gray-200/80 dark:border-gray-700 hover:border-sky-400'
            )}
          >
            <div className="text-right">
              <div className="text-[10px] font-bold opacity-85">{format(day.date, 'EEEE')}</div>
              <div className="text-xs font-black tabular-nums">{toPersianDigits(format(day.date, 'd MMM'))}</div>
            </div>
            <span
              className={cn(
                'text-[10px] font-black px-1.5 py-0.5 rounded-md tabular-nums',
                day.isSelected
                  ? 'bg-white/20 text-white'
                  : 'bg-sky-50 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300'
              )}
            >
              {toPersianDigits(day.count)}
            </span>
          </button>
        ))}
      </div>

      {/* 4. Unified Horizontal Sliding Module Chip Bar (All Scheduling Views, Filters, Waitlist, Print & Online Config) */}
      <div
        data-testid="appointments-module-chips"
        className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar py-0.5"
      >
        <div className="flex bg-gray-100 dark:bg-gray-800 p-0.5 rounded-xl shrink-0 gap-0.5">
          <button
            type="button"
            data-testid="appointments-view-list"
            onClick={() => {
              triggerHaptic('light');
              setViewMode('LIST');
            }}
            className={cn(
              'px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap',
              viewMode === 'LIST'
                ? 'bg-white dark:bg-gray-700 shadow-sm text-sky-600 dark:text-sky-300'
                : 'text-gray-500'
            )}
          >
            <List className="w-3.5 h-3.5" />
            <span>لیست</span>
          </button>
          <button
            type="button"
            data-testid="appointments-view-timeline"
            onClick={() => {
              triggerHaptic('light');
              setViewMode('TIMELINE');
            }}
            className={cn(
              'px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap',
              viewMode === 'TIMELINE'
                ? 'bg-white dark:bg-gray-700 shadow-sm text-sky-600 dark:text-sky-300'
                : 'text-gray-500'
            )}
          >
            <Clock className="w-3.5 h-3.5" />
            <span>تایم‌لاین روز</span>
          </button>
          <button
            type="button"
            data-testid="appointments-view-week"
            onClick={() => {
              triggerHaptic('light');
              setViewMode('WEEK');
            }}
            className={cn(
              'px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap',
              viewMode === 'WEEK'
                ? 'bg-white dark:bg-gray-700 shadow-sm text-sky-600 dark:text-sky-300'
                : 'text-gray-500'
            )}
          >
            <CalendarIcon className="w-3.5 h-3.5" />
            <span>هفتگی</span>
          </button>
          <button
            type="button"
            data-testid="appointments-view-unit"
            onClick={() => {
              triggerHaptic('light');
              setViewMode('UNIT');
            }}
            className={cn(
              'px-2.5 py-1.5 rounded-lg flex items-center gap-1 text-[11px] font-bold transition-all whitespace-nowrap',
              viewMode === 'UNIT'
                ? 'bg-white dark:bg-gray-700 shadow-sm text-sky-600 dark:text-sky-300'
                : 'text-gray-500'
            )}
          >
            <LayoutGrid className="w-3.5 h-3.5" />
            <span>یونیت‌ها</span>
          </button>
        </div>

        {/* Doctor Filter */}
        <select
          data-testid="appointments-doctor-filter"
          value={doctorFilter}
          onChange={(e) => {
            triggerHaptic('light');
            setDoctorFilter(e.target.value);
          }}
          className="px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-200 border border-gray-200 dark:border-gray-700 shrink-0"
          dir="rtl"
        >
          <option value="ALL">همه پزشکان</option>
          {doctors.map((doc) => (
            <option key={doc.id} value={doc.id}>
              {doc.name}
            </option>
          ))}
        </select>

        {/* Smart Waitlist Trigger */}
        <button
          type="button"
          data-testid="appointments-open-waitlist-btn"
          onClick={() => {
            triggerHaptic('light');
            setIsWaitlistOpen(true);
          }}
          className="tactile-key shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 flex items-center gap-1.5 transition-all"
        >
          <Clock className="w-3.5 h-3.5" />
          <span>لیست انتظار هوشمند</span>
          <span className="px-1.5 py-0.2 rounded-md bg-amber-600 text-white text-[10px] font-black tabular-nums">
            {toPersianDigits(waitingCount)}
          </span>
        </button>

        {/* Official A4 Daily Schedule Print */}
        <button
          type="button"
          data-testid="appointments-print-schedule-btn"
          onClick={handlePrintDailySchedule}
          className="tactile-key shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-white hover:bg-sky-50 dark:bg-gray-800 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-gray-700 flex items-center gap-1 transition-all"
        >
          <Printer className="w-3.5 h-3.5" />
          <span>چاپ برنامه A4</span>
        </button>

        {/* Online Booking Config Link */}
        <Link
          to="/online-booking"
          onClick={() => triggerHaptic('light')}
          className="tactile-key shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-bold bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 flex items-center gap-1 transition-all"
        >
          <Globe className="w-3.5 h-3.5" />
          <span>رزرو آنلاین</span>
        </Link>

        {/* Clinical Status Filter Chips */}
        {[
          { id: 'ALL', label: 'همه وضعیت‌ها' },
          { id: 'BOOKED', label: 'در انتظار' },
          { id: 'ARRIVED', label: 'پذیرش لابی' },
          { id: 'IN_UNIT', label: 'درمانگاه' },
          { id: 'TREATED', label: 'درمان شده' },
          { id: 'PENDING_PAYMENT', label: 'صندوق' },
          { id: 'COMPLETED', label: 'بایگانی' },
          { id: 'CANCELLED_NO_SHOW', label: 'کنسل / عدم حضور' },
        ].map((filter) => (
          <button
            type="button"
            key={filter.id}
            onClick={() => {
              triggerHaptic('light');
              setActiveFilter(filter.id as any);
            }}
            className={cn(
              'shrink-0 px-2.5 py-1.5 rounded-xl text-[11px] font-bold whitespace-nowrap transition-colors border',
              activeFilter === filter.id
                ? 'bg-sky-600 text-white border-sky-600 shadow-sm'
                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50 dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700'
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* 5. Smart Next-Available Slot Finder Strip (Section 80 MD-SCHEDULING-001) */}
      <div
        data-testid="appointments-smart-slots-strip"
        className="flex items-center flex-nowrap gap-1.5 overflow-x-auto no-scrollbar bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/50 rounded-xl px-2.5 py-1.5"
      >
        <div className="flex items-center gap-1 text-[11px] font-black text-sky-800 dark:text-sky-300 shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-sky-600" />
          <span>اولین اسلات‌های آزاد بدون تداخل:</span>
        </div>
        {smartNextSlots.length === 0 ? (
          <span className="text-[11px] text-gray-500">تمام اسلات‌های این روز پر است.</span>
        ) : (
          smartNextSlots.map((slot, idx) => (
            <button
              type="button"
              key={`${slot.unitId}-${slot.time}-${idx}`}
              data-testid={`appointments-smart-slot-btn-${idx}`}
              onClick={() => {
                triggerHaptic('light');
                setEditingAppointment(null);
                setPendingWaitlistId(null);
                setPrefilledSlot({ unitId: slot.unitId, time: slot.time });
                setModalInitialPatientId(null);
                setModalInitialCallerPhone('');
                setIsModalOpen(true);
              }}
              className="tactile-key shrink-0 px-2.5 py-1 rounded-lg bg-white dark:bg-gray-800 hover:bg-sky-600 hover:text-white text-sky-800 dark:text-sky-200 border border-sky-200 dark:border-sky-700 text-[11px] font-bold transition-all flex items-center gap-1 shadow-2xs"
            >
              <Plus className="w-3 h-3" />
              <span className="font-mono tabular-nums">{toPersianDigits(slot.time)}</span>
              <span>· {slot.unitLabel}</span>
            </button>
          ))
        )}
      </div>

      {/* 6. Main Scheduling Viewport (LIST / TIMELINE / WEEK / UNIT) — Full Viewport down to BottomDock */}
      <div className="flex-1 min-h-0">
        {viewMode === 'LIST' ? (
          <div className="space-y-2 pb-8">
            {todayAppointments.length === 0 ? (
              <div className="text-center py-14 bg-white/70 dark:bg-gray-800/50 rounded-3xl border border-dashed border-sky-200 dark:border-gray-700">
                <div className="w-14 h-14 bg-sky-50 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-3">
                  <CalendarIcon className="w-7 h-7 text-sky-500" />
                </div>
                <p className="text-base font-black text-gray-900 dark:text-white mb-1">نوبتی در این فیلتر یافت نشد</p>
                <p className="text-xs text-gray-500 mb-4">
                  می‌توانید از نوار اسلات‌های آزاد بالا با یک لمس نوبت جدید ثبت کنید یا لیست انتظار را بررسی نمایید.
                </p>
                <div className="flex items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setEditingAppointment(null);
                      setPendingWaitlistId(null);
                      setModalInitialPatientId(null);
                      setModalInitialCallerPhone('');
                      const slot = smartNextSlots[0];
                      setPrefilledSlot(slot ? { unitId: slot.unitId, time: slot.time } : null);
                      setIsModalOpen(true);
                    }}
                    className="px-3.5 py-2 rounded-xl bg-sky-600 text-white text-xs font-bold shadow-sm"
                  >
                    رزرو اولین اسلات آزاد امروز
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsWaitlistOpen(true)}
                    className="px-3.5 py-2 rounded-xl bg-amber-50 text-amber-800 border border-amber-200 text-xs font-bold"
                  >
                    فراخوان از لیست انتظار ({toPersianDigits(waitingCount)})
                  </button>
                </div>
              </div>
            ) : (
              todayAppointments.map((appt) => {
                const patient = patients.find((p) => p.id === appt.patientId);
                const doctor = doctors.find((d) => d.id === appt.doctorId);
                const time = format(new Date(appt.date), 'HH:mm');
                const isExpanded = expandedApptId === appt.id;
                const medicalFlags = getPatientMedicalFlags(patient);
                const patientDebt = patient && canViewFinance ? patientDebtMap.get(patient.id) || 0 : 0;
                const nextTransition = getNextClinicalAppointmentStatus(appt.status, canManageAppointments);

                return (
                  <div
                    key={appt.id}
                    data-testid={`appointment-card-${appt.id}`}
                    className="group flex flex-col bg-white dark:bg-gray-800 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md transition-all cursor-pointer overflow-hidden relative border-r-4"
                    style={{
                      borderRightColor: appt.unitId === 'BLUE' ? '#3b82f6' : appt.unitId === 'YELLOW' ? '#eab308' : appt.unitId === 'PURPLE' ? '#a855f7' : '#94a3b8'
                    }}
                    onClick={() => {
                      triggerHaptic('light');
                      setExpandedApptId(isExpanded ? null : appt.id);
                    }}
                  >
                    {/* Top Header Row of Card: Time & Tracking Code (Right) vs Status & Unit (Left) */}
                    <div className="flex items-center justify-between px-3.5 pt-3 pb-2 border-b border-gray-100 dark:border-gray-700/60 bg-gray-50/50 dark:bg-gray-900/30">
                      <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1 bg-sky-50 dark:bg-sky-950/50 text-sky-700 dark:text-sky-300 px-2.5 py-1 rounded-xl text-xs font-black font-mono">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{toPersianDigits(time)}</span>
                          <span className="text-[10px] opacity-75">({toPersianDigits(appt.durationMinutes)} دقیقه)</span>
                        </div>
                        {appt.trackingCode && (
                          <span dir="ltr" className="text-[11px] font-mono font-bold text-gray-500 dark:text-gray-400 bg-gray-100 dark:bg-gray-800 px-2 py-0.5 rounded-md">
                            {appt.trackingCode}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="text-[11px] font-bold text-gray-600 dark:text-gray-300 bg-white dark:bg-gray-800 px-2.5 py-1 rounded-xl border border-gray-200/80 dark:border-gray-700">
                          {unitNames[appt.unitId] || appt.unitId}
                        </span>
                        <span
                          className={cn(
                            'px-2.5 py-1 text-[11px] font-black rounded-xl flex items-center gap-1 shadow-2xs',
                            appt.status === 'BOOKED'
                              ? 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-200'
                              : appt.status === 'CONFIRMED'
                                ? 'bg-blue-100 text-blue-900 dark:bg-blue-950/60 dark:text-blue-200'
                                : appt.status === 'ARRIVED'
                                  ? 'bg-teal-100 text-teal-900 dark:bg-teal-950/60 dark:text-teal-200'
                                  : appt.status === 'IN_UNIT'
                                    ? 'bg-purple-100 text-purple-900 dark:bg-purple-950/60 dark:text-purple-200'
                                    : appt.status === 'TREATED'
                                      ? 'bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-200'
                                      : appt.status === 'PENDING_PAYMENT'
                                        ? 'bg-orange-100 text-orange-900 dark:bg-orange-950/60 dark:text-orange-200'
                                        : appt.status === 'COMPLETED'
                                          ? 'bg-gray-200 text-gray-800 dark:bg-gray-700 dark:text-gray-200'
                                          : 'bg-rose-100 text-rose-900 dark:bg-rose-950/60 dark:text-rose-200'
                          )}
                        >
                          {appt.status === 'COMPLETED' && <CheckCircle2 className="w-3.5 h-3.5" />}
                          {appt.status === 'BOOKED'
                            ? 'در انتظار'
                            : appt.status === 'CONFIRMED'
                              ? 'تایید شده'
                              : appt.status === 'ARRIVED'
                                ? 'پذیرش شده'
                                : appt.status === 'IN_UNIT'
                                  ? 'درمانگاه'
                                  : appt.status === 'TREATED'
                                    ? 'درمان شده'
                                    : appt.status === 'PENDING_PAYMENT'
                                      ? 'صندوق'
                                      : appt.status === 'COMPLETED'
                                        ? 'بایگانی'
                                        : appt.status === 'CANCELLED'
                                          ? 'کنسل'
                                          : appt.status === 'NO_SHOW'
                                            ? 'عدم حضور'
                                            : appt.status}
                        </span>
                      </div>
                    </div>

                    {/* Card Body: Patient Info & Doctor / Service */}
                    <div className="p-3.5 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 flex items-center justify-center font-bold text-xs shrink-0">
                            <User className="w-4 h-4" />
                          </div>
                          <div>
                            <Link
                              to={patient ? `/patients/${patient.id}` : '#'}
                              onClick={(e) => e.stopPropagation()}
                              className="font-black text-sm text-gray-900 dark:text-white hover:text-sky-600 transition-colors flex items-center gap-1.5"
                            >
                              {patient
                                ? `${patient.firstName} ${patient.lastName}`
                                : appt.tempPatient
                                  ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName} (مهمان)`
                                  : 'بیمار ناشناس'}
                            </Link>
                            <p className="text-[11px] text-gray-500 font-mono mt-0.5">
                              {toPersianDigits(patient?.mobile || appt.tempPatient?.mobile || '')}
                              {patient?.fileNumber && ` · پرونده: ${toPersianDigits(patient.fileNumber)}`}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {medicalFlags.length > 0 && (
                            <span
                              data-testid={`appt-medical-alert-${appt.id}`}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 px-2 py-1 rounded-xl border border-rose-200 dark:border-rose-800/50"
                              title={`هشدار پزشکی: ${medicalFlags.join('، ')}`}
                            >
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />
                              <span>هشدار پزشکی</span>
                            </span>
                          )}

                          {canViewFinance && patientDebt > 0 && (
                            <span
                              data-testid={`appt-debt-badge-${appt.id}`}
                              className="text-[11px] font-black text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/50 px-2 py-1 rounded-xl border border-rose-200 dark:border-rose-800/50 tabular-nums"
                            >
                              بدهی: {toPersianDigits(patientDebt.toLocaleString())} ت
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Doctor & Service Row */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 border-t border-gray-100 dark:border-gray-700/50 text-xs">
                        <div className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                          <Stethoscope className="w-4 h-4 text-sky-600 shrink-0" />
                          <span className="font-bold">خدمت:</span>
                          <span className="font-black text-gray-900 dark:text-white">{appt.type}</span>
                        </div>
                        <div className="flex items-center gap-1.5 text-gray-700 dark:text-gray-300">
                          <User className="w-4 h-4 text-teal-600 shrink-0" />
                          <span className="font-bold">پزشک معالج:</span>
                          <span data-testid={`appt-doctor-badge-${appt.id}`} className="font-black text-sky-700 dark:text-sky-300">
                            {doctor?.name || 'پزشک شیفت'}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Card Footer Actions Row */}
                    <div
                      className="px-3 py-2.5 bg-gray-50 dark:bg-gray-900/50 border-t border-gray-100 dark:border-gray-700/60 flex items-center justify-between gap-2"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          data-testid={`appt-reschedule-btn-${appt.id}`}
                          onClick={() => {
                            triggerHaptic('light');
                            setPendingWaitlistId(null);
                            setEditingAppointment(appt);
                            setModalInitialPatientId(appt.patientId || null);
                            setModalInitialCallerPhone(appt.tempPatient?.mobile || '');
                            setPrefilledSlot({ unitId: appt.unitId, time });
                            setIsModalOpen(true);
                          }}
                          className="tactile-key inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-800 hover:bg-sky-50 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-200 text-xs font-bold border border-gray-200 dark:border-gray-700 transition-colors"
                          title="تغییر ساعت یا روز"
                        >
                          <Clock className="w-3.5 h-3.5 text-sky-600" />
                          <span>تغییر ساعت</span>
                        </button>

                        {patient && (
                          <Link
                            to={`/treatments?patientId=${patient.id}`}
                            data-testid={`appt-chart-link-${appt.id}`}
                            onClick={() => triggerHaptic('light')}
                            className="tactile-key inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-xs font-bold border border-indigo-200 dark:border-indigo-800 transition-colors"
                            title="چارت پالمر"
                          >
                            <Stethoscope className="w-3.5 h-3.5" />
                            <span>چارت پالمر</span>
                          </Link>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        {nextTransition && (
                          <button
                            type="button"
                            data-testid={`appt-next-stage-btn-${appt.id}`}
                            onClick={() => handleAdvanceStatus(appt.id, nextTransition.nextStatus)}
                            className="tactile-key inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-black shadow-sm transition-all"
                          >
                            <span>{nextTransition.label}</span>
                            <ArrowLeft className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Expanded Extra Actions */}
                    {isExpanded && (
                      <div
                        className="bg-sky-50/50 dark:bg-gray-900/80 p-3 border-t border-sky-100 dark:border-gray-700 flex flex-wrap items-center justify-between gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleShareAppointment(appt, patient);
                          }}
                          className="flex items-center justify-center gap-1 bg-white dark:bg-gray-800 hover:bg-gray-100 text-gray-700 dark:text-gray-200 px-3 py-1.5 rounded-xl text-xs font-bold border border-gray-200 dark:border-gray-700 transition-colors"
                        >
                          <Share2 className="w-3.5 h-3.5" />
                          <span>ارسال کارت نوبت</span>
                        </button>

                        {!patient && appt.tempPatient && (
                          <button
                            type="button"
                            disabled={convertingApptId === appt.id}
                            onClick={() => handleCreatePatient(appt)}
                            className="flex items-center justify-center gap-1 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white px-3 py-1.5 rounded-xl text-xs font-bold transition-colors"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            {convertingApptId === appt.id ? 'در حال ثبت...' : 'تشکیل پرونده بیمار'}
                          </button>
                        )}

                        <div className="relative">
                          <select
                            data-testid={`appt-status-select-${appt.id}`}
                            className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                            value={appt.status}
                            onChange={(e) => {
                              triggerHaptic('light');
                              updateAppointmentStatus(appt.id, e.target.value as any);
                            }}
                            dir="rtl"
                          >
                            <option value="BOOKED">در انتظار</option>
                            <option value="CONFIRMED">تایید شده</option>
                            <option value="ARRIVED">پذیرش شده (لابی)</option>
                            <option value="IN_UNIT">درمانگاه (روی یونیت)</option>
                            <option value="CONSULTATION_ONLY">فقط مشاوره</option>
                            <option value="TREATED">درمان انجام شد</option>
                            {canManageAppointments && <option value="PENDING_PAYMENT">ارجاع به صندوق</option>}
                            {canManageAppointments && <option value="COMPLETED">تسویه و بایگانی</option>}
                            {canManageAppointments && <option value="CANCELLED">کنسل شده</option>}
                            <option value="NO_SHOW">عدم حضور</option>
                          </select>
                          <button
                            type="button"
                            className="flex items-center justify-center gap-1 text-sky-700 bg-white dark:bg-gray-800 px-3 py-1.5 rounded-xl hover:bg-sky-50 transition-colors text-xs font-bold border border-sky-200 dark:border-gray-700"
                          >
                            تغییر دستی وضعیت
                            <ChevronLeft className="w-3.5 h-3.5 -rotate-90" />
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        ) : viewMode === 'TIMELINE' ? (
          <div
            data-testid="appointments-day-timeline"
            className="bg-white dark:bg-gray-800 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 overflow-hidden mb-8"
          >
            <div className="grid grid-cols-4 border-b border-gray-100 dark:border-gray-700 bg-sky-50/70 dark:bg-gray-900/50 text-xs font-black text-gray-700 dark:text-gray-200">
              <div className="p-2.5 text-center border-l border-gray-100 dark:border-gray-700">ساعت</div>
              {units.map((unitId) => (
                <div
                  key={unitId}
                  className={cn(
                    'p-2.5 text-center border-l last:border-l-0 border-gray-100 dark:border-gray-700',
                    unitId === 'BLUE'
                      ? 'text-blue-700 dark:text-blue-300'
                      : unitId === 'YELLOW'
                        ? 'text-amber-700 dark:text-amber-300'
                        : 'text-purple-700 dark:text-purple-300'
                  )}
                >
                  {unitNames[unitId]}
                </div>
              ))}
            </div>

            <div className="divide-y divide-gray-100 dark:divide-gray-700/70">
              {timelineHours.map((hour) => {
                const timeLabel = `${String(hour).padStart(2, '0')}:00`;
                return (
                  <div key={hour} className="grid grid-cols-4 min-h-[64px]">
                    <div className="p-2 flex items-center justify-center font-mono text-xs font-bold text-gray-500 dark:text-gray-400 bg-gray-50/40 dark:bg-gray-900/20 border-l border-gray-100 dark:border-gray-700/60 tabular-nums">
                      {toPersianDigits(timeLabel)}
                    </div>
                    {units.map((unitId) => {
                      const slotAppts = todayAppointments.filter((a) => {
                        if (a.unitId !== unitId || new Date(a.date).getHours() !== hour) return false;
                        if (activeFilter !== 'CANCELLED_NO_SHOW' && (a.status === 'CANCELLED' || a.status === 'NO_SHOW')) {
                          return false;
                        }
                        return true;
                      });
                      return (
                        <div
                          key={`${unitId}-${hour}`}
                          className="p-1.5 border-l last:border-l-0 border-gray-100 dark:border-gray-700/60 flex flex-col gap-1 justify-center"
                        >
                          {slotAppts.length > 0 ? (
                            slotAppts.map((appt) => {
                              const patient = patients.find((p) => p.id === appt.patientId);
                              const pName = patient
                                ? `${patient.firstName} ${patient.lastName}`
                                : appt.tempPatient
                                  ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                                  : 'بیمار';
                              return (
                                <div
                                  key={appt.id}
                                  className={cn(
                                    'p-2 rounded-xl text-[11px] border transition-all',
                                    unitId === 'BLUE'
                                      ? 'bg-blue-50/80 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800/60'
                                      : unitId === 'YELLOW'
                                        ? 'bg-amber-50/80 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60'
                                        : 'bg-purple-50/80 dark:bg-purple-950/40 border-purple-200 dark:border-purple-800/60'
                                  )}
                                >
                                  <div className="flex items-center justify-between gap-1 font-bold text-gray-900 dark:text-white">
                                    <span className="truncate">{pName}</span>
                                    <span className="font-mono text-[10px] text-gray-500 tabular-nums shrink-0">
                                      {toPersianDigits(format(new Date(appt.date), 'HH:mm'))}
                                    </span>
                                  </div>
                                  <div className="flex items-center justify-between gap-1 mt-1 text-[10px] text-gray-600 dark:text-gray-300">
                                    <span className="truncate">{appt.type}</span>
                                    {patient && (
                                      <Link
                                        to={`/treatments?patientId=${patient.id}`}
                                        className="font-bold text-sky-600 dark:text-sky-400 hover:underline shrink-0"
                                      >
                                        چارت
                                      </Link>
                                    )}
                                  </div>
                                </div>
                              );
                            })
                          ) : (
                            <button
                              type="button"
                              data-testid={`timeline-slot-${unitId}-${hour}`}
                              onClick={() => {
                                triggerHaptic('light');
                                setEditingAppointment(null);
                                setPendingWaitlistId(null);
                                setPrefilledSlot({ unitId, time: timeLabel });
                                setModalInitialPatientId(null);
                                setModalInitialCallerPhone('');
                                setIsModalOpen(true);
                              }}
                              className="w-full h-full min-h-[44px] rounded-xl border border-dashed border-gray-200 dark:border-gray-700 hover:border-sky-500 hover:bg-sky-50/40 dark:hover:bg-sky-950/20 text-[10px] font-bold text-gray-400 hover:text-sky-700 dark:hover:text-sky-300 transition-all flex items-center justify-center gap-1"
                            >
                              <Plus className="w-3 h-3" />
                              <span>رزرو {toPersianDigits(timeLabel)}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                );
              })}
            </div>
          </div>
        ) : viewMode === 'WEEK' ? (
          <div
            data-testid="appointments-week-timeline"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pb-12"
          >
            {weekDays.map((day) => {
              const blueCount = day.appointments.filter((a) => a.unitId === 'BLUE').length;
              const yellowCount = day.appointments.filter((a) => a.unitId === 'YELLOW').length;
              const purpleCount = day.appointments.filter((a) => a.unitId === 'PURPLE').length;
              return (
                <div
                  key={day.offset}
                  data-testid={`week-day-card-${day.offset}`}
                  className="bg-white dark:bg-gray-800 rounded-2xl p-3.5 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-gray-100 dark:border-gray-700">
                      <div>
                        <h3 className="font-black text-xs text-gray-900 dark:text-white">
                          {toPersianDigits(format(day.date, 'EEEE d MMMM'))}
                        </h3>
                        <p className="text-[10px] text-gray-500 mt-0.5 tabular-nums">
                          آبی: {toPersianDigits(blueCount)} · زرد: {toPersianDigits(yellowCount)} · بنفش:{' '}
                          {toPersianDigits(purpleCount)}
                        </p>
                      </div>
                      <span className="text-xs font-black text-sky-600 dark:text-sky-400 tabular-nums">
                        {toPersianDigits(day.appointments.length)} نوبت
                      </span>
                    </div>

                    {day.appointments.length === 0 ? (
                      <p className="text-[11px] text-gray-400 py-4 text-center">بدون نوبت ثبت‌شده</p>
                    ) : (
                      <div className="space-y-1.5 max-h-44 overflow-y-auto no-scrollbar">
                        {day.appointments.map((appt) => {
                          const patient = patients.find((p) => p.id === appt.patientId);
                          const pName = patient
                            ? `${patient.firstName} ${patient.lastName}`
                            : appt.tempPatient
                              ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                              : 'بیمار';
                          return (
                            <div
                              key={appt.id}
                              className="flex items-center justify-between gap-2 text-[11px] px-2.5 py-1.5 rounded-xl bg-gray-50 dark:bg-gray-900/60 border border-gray-100 dark:border-gray-700"
                            >
                              <span className="font-bold text-gray-800 dark:text-gray-200 truncate">{pName}</span>
                              <span className="font-mono text-[10px] text-gray-500 tabular-nums shrink-0">
                                {toPersianDigits(format(new Date(appt.date), 'HH:mm'))}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedDate(day.date);
                      setViewMode('TIMELINE');
                    }}
                    className="w-full py-2 rounded-xl bg-sky-50 dark:bg-sky-900/30 hover:bg-sky-100 text-sky-700 dark:text-sky-300 text-xs font-bold transition-colors"
                  >
                    مشاهده تایم‌لاین این روز
                  </button>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="flex gap-4 h-full overflow-x-auto snap-x snap-mandatory pb-4 pt-2">
            {units.map((unitId) => {
              const unitAppts = getUnitAppointments(unitId);
              return (
                <div
                  key={unitId}
                  className="min-w-[290px] w-full max-w-[360px] snap-center flex flex-col h-full bg-white dark:bg-gray-800 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10"
                >
                  <div
                    className={cn(
                      'p-4 rounded-t-3xl border-b',
                      unitId === 'BLUE'
                        ? 'bg-blue-50/50 border-blue-100 dark:bg-blue-900/10 dark:border-blue-900/30'
                        : unitId === 'YELLOW'
                          ? 'bg-yellow-50/50 border-yellow-100 dark:bg-yellow-900/10 dark:border-yellow-900/30'
                          : 'bg-purple-50/50 border-purple-100 dark:bg-purple-900/10 dark:border-purple-900/30'
                    )}
                  >
                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center justify-between">
                      {unitNames[unitId]}
                      <span className="text-xs px-2 py-1 bg-white dark:bg-gray-800 rounded-lg shadow-sm font-medium">
                        {toPersianDigits(unitAppts.length)} نوبت
                      </span>
                    </h3>
                  </div>
                  <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {unitAppts.length === 0 ? (
                      <p className="text-center text-sm text-gray-500 py-10">نوبتی در این یونیت ثبت نشده است.</p>
                    ) : (
                      unitAppts.map((appt) => {
                        const patient = patients.find((p) => p.id === appt.patientId);
                        const time = format(new Date(appt.date), 'HH:mm');
                        return (
                          <div
                            key={appt.id}
                            className="bg-gray-50 dark:bg-gray-900 p-3 rounded-2xl border border-gray-100 dark:border-gray-800 group hover:shadow-md transition-all"
                          >
                            <div className="flex items-start justify-between mb-2">
                              <span className="font-bold text-lg font-mono text-gray-900 dark:text-white">
                                {toPersianDigits(time)}
                              </span>
                              <span
                                className={cn(
                                  'px-2 py-1 text-[10px] font-bold rounded-md',
                                  appt.status === 'BOOKED'
                                    ? 'bg-amber-100 text-amber-700'
                                    : appt.status === 'CONFIRMED'
                                      ? 'bg-blue-100 text-blue-700'
                                      : appt.status === 'ARRIVED'
                                        ? 'bg-teal-100 text-teal-700'
                                        : appt.status === 'IN_UNIT'
                                          ? 'bg-purple-100 text-purple-700'
                                          : appt.status === 'TREATED'
                                            ? 'bg-green-100 text-green-700'
                                            : appt.status === 'PENDING_PAYMENT'
                                              ? 'bg-orange-100 text-orange-700'
                                              : 'bg-gray-200 text-gray-700'
                                )}
                              >
                                {appt.status === 'BOOKED'
                                  ? 'در انتظار'
                                  : appt.status === 'CONFIRMED'
                                    ? 'تایید شده'
                                    : appt.status === 'ARRIVED'
                                      ? 'پذیرش شده'
                                      : appt.status === 'IN_UNIT'
                                        ? 'درمانگاه'
                                        : appt.status === 'TREATED'
                                          ? 'درمان شده'
                                          : appt.status === 'PENDING_PAYMENT'
                                            ? 'صندوق'
                                            : appt.status}
                              </span>
                            </div>
                            <Link
                              to={patient ? `/patients/${patient.id}` : '#'}
                              className="font-bold text-sm text-gray-900 dark:text-white truncate block hover:text-sky-600 transition-colors mb-1"
                            >
                              {patient
                                ? `${patient.firstName} ${patient.lastName}`
                                : appt.tempPatient
                                  ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
                                  : 'ناشناس'}
                            </Link>
                            <p className="text-xs text-gray-500 mb-3 truncate">{appt.type}</p>

                            <div className="relative">
                              <select
                                data-testid={`unit-status-select-${appt.id}`}
                                className="opacity-0 absolute inset-0 w-full h-full cursor-pointer z-10"
                                value={appt.status}
                                onChange={(e) => {
                                  triggerHaptic('light');
                                  updateAppointmentStatus(appt.id, e.target.value as any);
                                }}
                                dir="rtl"
                              >
                                <option value="BOOKED">در انتظار</option>
                                <option value="CONFIRMED">تایید شده</option>
                                <option value="ARRIVED">پذیرش شده (لابی)</option>
                                <option value="IN_UNIT">درمانگاه (روی یونیت)</option>
                                <option value="CONSULTATION_ONLY">فقط مشاوره</option>
                                <option value="TREATED">درمان انجام شد</option>
                                {canManageAppointments && <option value="PENDING_PAYMENT">ارجاع به صندوق</option>}
                                {canManageAppointments && <option value="COMPLETED">تسویه و بایگانی</option>}
                                {canManageAppointments && <option value="CANCELLED">کنسل شده</option>}
                                <option value="NO_SHOW">عدم حضور</option>
                              </select>
                              <div className="flex gap-2">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleShareAppointment(appt, patient);
                                  }}
                                  className="flex items-center justify-center px-2 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-200 rounded-xl transition-colors"
                                >
                                  <Share2 className="w-4 h-4" />
                                </button>
                                <button
                                  type="button"
                                  className="flex-1 text-center text-xs font-bold text-sky-700 bg-white dark:bg-gray-800 border border-sky-200 dark:border-sky-900/50 py-1.5 rounded-xl hover:bg-sky-50 transition-colors"
                                >
                                  بروزرسانی
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isModalOpen && (
        <AddAppointmentModal
          editingAppointment={editingAppointment}
          initialPatientId={modalInitialPatientId}
          initialCallerPhone={modalInitialCallerPhone}
          initialUnitId={prefilledSlot?.unitId}
          initialTime={prefilledSlot?.time}
          initialDate={selectedDate}
          onSuccess={() => {
            if (pendingWaitlistId) {
              updateWaitlistStatus(pendingWaitlistId, 'SCHEDULED');
              setPendingWaitlistId(null);
            }
          }}
          onClose={() => {
            setIsModalOpen(false);
            setEditingAppointment(null);
            setPendingWaitlistId(null);
            setPrefilledSlot(null);
            setModalInitialPatientId(null);
            setModalInitialCallerPhone('');
          }}
        />
      )}

      {isWaitlistOpen && (
        <WaitlistModal
          onClose={() => setIsWaitlistOpen(false)}
          onSelectForBooking={(payload) => {
            setIsWaitlistOpen(false);
            setEditingAppointment(null);
            setPendingWaitlistId(payload.waitlistId);
            const bestSlot = smartNextSlots[0];
            setPrefilledSlot(bestSlot ? { unitId: bestSlot.unitId, time: bestSlot.time } : null);
            setModalInitialPatientId(payload.patientId || null);
            setModalInitialCallerPhone(payload.tempPhone || '');
            setIsModalOpen(true);
          }}
        />
      )}
    </div>
  );
}

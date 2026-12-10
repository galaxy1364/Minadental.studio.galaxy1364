import React, { useState, useRef } from 'react';
import { X, Search, ChevronRight, Clock, Calendar as CalendarIcon, User, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { format } from 'date-fns-jalali';
import { PersianCalendar } from './PersianCalendar';
import { findAppointmentConflict } from '../utils/appointmentEngine';
import type { Appointment } from '../types';

interface Props {
  onClose: () => void;
  onSuccess?: (patientId: string) => void;
  initialPatientId?: string | null;
  initialCallerPhone?: string;
  initialUnitId?: string;
  initialTime?: string;
  initialDate?: Date;
}

export function AddAppointmentModal({
  onClose,
  onSuccess,
  initialPatientId = null,
  initialCallerPhone = '',
  initialUnitId = '',
  initialTime = '',
  initialDate,
}: Props) {
  const { patients, appointments, doctors, addAppointment } = useAppStore();
  const navigate = useNavigate();

  const initialPatient = initialPatientId ? patients.find((p) => p.id === initialPatientId) || null : null;

  const [step, setStep] = useState(initialPatient ? 2 : 1);
  const [isSuccess, setIsSuccess] = useState(false);
  const [createdAppt, setCreatedAppt] = useState<Appointment | null>(null);
  const [search, setSearch] = useState(initialCallerPhone || initialPatient?.mobile || '');
  const [timeConflictError, setTimeConflictError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef(`apt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  // Form State
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(initialPatient?.id || null);
  const [tempPatient, setTempPatient] = useState({ firstName: '', lastName: '', mobile: initialCallerPhone || '' });
  const [selectedUnit, setSelectedUnit] = useState<string>(initialUnitId || '');
  const [selectedType, setSelectedType] = useState<string>('');
  const [selectedDoctor, setSelectedDoctor] = useState<string>(doctors[0]?.id || '');
  const [selectedDate, setSelectedDate] = useState<Date>(initialDate || new Date());
  const [selectedTime, setSelectedTime] = useState<string>(initialTime || '');
  const [duration, setDuration] = useState<number>(30);

  const filteredPatients = search 
    ? patients.filter(p => 
        p.firstName.includes(search) || 
        p.lastName.includes(search) || 
        p.mobile.includes(search) || 
        p.fileNumber.includes(search)
      ).slice(0, 5)
    : [];

  const handleNext = () => {
    if (step === 1 && !selectedPatientId && (!tempPatient.mobile || !tempPatient.firstName || !tempPatient.lastName)) return;
    if (step === 2 && (!selectedUnit || !selectedType || !selectedDoctor)) return;
    if (step === 3 && !selectedTime) return;
    triggerHaptic('light');
    setStep(s => s + 1);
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

      const saved = await addAppointment({
        patientId: selectedPatientId || undefined,
        tempPatient: !selectedPatientId ? tempPatient : undefined,
        doctorId: selectedDoctor,
        unitId: selectedUnit,
        date: appointmentDate.toISOString(),
        durationMinutes: Math.max(10, duration || 30),
        status: 'BOOKED',
        type: selectedType,
        idempotencyKey: idempotencyKeyRef.current,
      });

      triggerHaptic('success');
      setCreatedAppt(saved);
      setIsSuccess(true);
      if (selectedPatientId && onSuccess) {
        onSuccess(selectedPatientId);
      }
    } catch (err) {
      triggerHaptic('error');
      setSubmitError(err instanceof Error ? err.message : 'ثبت نوبت با خطا مواجه شد.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };
const renderStep1 = () => (
    <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-2">انتخاب بیمار</h3>
      
      <div className="relative">
        <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
        <input
          type="text"
          placeholder="جستجو بیمار (نام، موبایل، پرونده)..."
          className="w-full pl-4 pr-10 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all"
          value={search}
          onChange={e => setSearch(e.target.value)}
        />
      </div>

      {search && filteredPatients.length > 0 && (
        <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
          {filteredPatients.map(p => (
            <button
              key={p.id}
              onClick={() => setSelectedPatientId(p.id)}
              className={cn(
                "w-full flex items-center justify-between p-3 rounded-xl transition-all text-right",
                selectedPatientId === p.id 
                  ? "bg-teal-50 dark:bg-teal-900/30 ring-1 ring-teal-600" 
                  : "bg-white dark:bg-gray-800 ring-1 ring-gray-100 dark:ring-gray-700 hover:shadow-sm"
              )}
            >
              <div>
                <p className="font-bold text-gray-900 dark:text-white">{p.firstName} {p.lastName}</p>
                <p className="text-xs text-gray-500 font-mono mt-1">{toPersianDigits(p.mobile)} - پرونده {toPersianDigits(p.fileNumber)}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {search && filteredPatients.length === 0 && (
        <div className="bg-orange-50 dark:bg-orange-900/20 p-4 rounded-xl border border-orange-200 dark:border-orange-800/50">
          <p className="text-sm font-bold text-orange-800 dark:text-orange-400 mb-3">بیمار یافت نشد. ثبت بیمار جدید:</p>
          <div className="space-y-3">
            <input
              type="text"
              placeholder="نام"
              className="w-full px-4 py-2 bg-white dark:bg-gray-800 rounded-lg text-sm ring-1 ring-gray-200 dark:ring-gray-700"
              value={tempPatient.firstName}
              onChange={e => {
                setTempPatient(s => ({ ...s, firstName: e.target.value }));
                setSelectedPatientId(null);
              }}
            />
            <input
              type="text"
              placeholder="نام خانوادگی"
              className="w-full px-4 py-2 bg-white dark:bg-gray-800 rounded-lg text-sm ring-1 ring-gray-200 dark:ring-gray-700"
              value={tempPatient.lastName}
              onChange={e => {
                setTempPatient(s => ({ ...s, lastName: e.target.value }));
                setSelectedPatientId(null);
              }}
            />
            <input
              type="tel"
              placeholder="موبایل"
              className="w-full px-4 py-2 bg-white dark:bg-gray-800 rounded-lg text-sm ring-1 ring-gray-200 dark:ring-gray-700"
              value={tempPatient.mobile}
              onChange={e => {
                setTempPatient(s => ({ ...s, mobile: e.target.value }));
                setSelectedPatientId(null);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );

  const renderStep2 = () => (
    <div className="space-y-6 animate-in fade-in slide-in-from-left-4 duration-300">
      <div>
        <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3 flex items-center gap-2"><User className="w-4 h-4 text-teal-600"/> انتخاب پزشک</h3>
        <div className="grid grid-cols-2 gap-2">
          {doctors.map(d => (
            <button
              key={d.id}
              onClick={() => setSelectedDoctor(d.id)}
              className={cn(
                "py-3 px-2 rounded-xl text-xs font-bold transition-all text-center border-2",
                selectedDoctor === d.id 
                  ? "bg-teal-50 dark:bg-teal-900/30 text-teal-600 border-teal-600" 
                  : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-100 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"
              )}
            >
              {d.name}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">انتخاب یونیت درمانی</h3>
        <div className="grid grid-cols-3 gap-2">
          {[
            { id: 'BLUE', label: 'آبی', color: 'bg-blue-50 text-blue-600 ring-blue-200 border-blue-600' },
            { id: 'YELLOW', label: 'زرد', color: 'bg-yellow-50 text-yellow-600 ring-yellow-200 border-yellow-600' },
            { id: 'PURPLE', label: 'بنفش', color: 'bg-purple-50 text-purple-600 ring-purple-200 border-purple-600' },
          ].map(u => (
            <button
              key={u.id}
              onClick={() => setSelectedUnit(u.id)}
              className={cn(
                "py-3 rounded-xl font-bold text-sm transition-all border-b-2",
                selectedUnit === u.id ? u.color : "bg-gray-50 text-gray-500 border-transparent hover:bg-gray-100"
              )}
            >
              یونیت {u.label}
            </button>
          ))}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">نوع درمان / ویزیت</h3>
        <div className="grid grid-cols-2 gap-2">
          {['ویزیت عمومی', 'مشاوره ایمپلنت', 'ترمیم و زیبایی', 'عصب‌کشی', 'پروتز ثابت', 'جراحی'].map(t => (
            <button
              key={t}
              onClick={() => setSelectedType(t)}
              className={cn(
                "py-3 px-2 rounded-xl text-xs font-bold transition-all text-center",
                selectedType === t 
                  ? "bg-teal-600 text-white shadow-md shadow-teal-600/20" 
                  : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 ring-1 ring-gray-200 dark:ring-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
    </div>
  );

  const renderStep3 = () => {
    const timeSlots: string[] = [];
    for (let h = 8; h <= 19; h++) {
      for (let m = 0; m < 60; m += 15) {
        timeSlots.push(`${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`);
      }
    }
    
    const getConflictReason = (time: string) => {
      const slotDate = new Date(selectedDate);
      const [hours, minutes] = time.split(':').map(Number);
      slotDate.setHours(hours, minutes, 0, 0);
      const conflict = findAppointmentConflict(
        {
          date: slotDate.toISOString(),
          durationMinutes: duration,
          unitId: selectedUnit,
          doctorId: selectedDoctor,
          patientId: selectedPatientId || undefined,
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

    return (
      <div className="space-y-6 animate-in fade-in slide-in-from-left-4 duration-300">
        <div>
          <h3 className="text-sm font-bold text-gray-900 dark:text-white mb-3">روز مراجعه (تقویم دقیق)</h3>
          <div className="bg-white dark:bg-gray-800 rounded-xl border border-gray-100 dark:border-gray-700 p-2 overflow-hidden shadow-sm">
            <PersianCalendar selectedDate={selectedDate} onSelectDate={setSelectedDate} />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-teal-600" />
              ساعت و مدت زمان حضور
            </h3>
          </div>
          
          <div className="flex gap-2 mb-4 overflow-x-auto pb-2 no-scrollbar">
            {[15, 30, 45, 60, 90, 120].map(d => (
              <button
                key={d}
                onClick={() => setDuration(d)}
                className={cn(
                  "shrink-0 px-3 py-1.5 rounded-lg text-xs font-bold transition-all border",
                  duration === d
                    ? "bg-teal-50 dark:bg-teal-900/30 text-teal-600 border-teal-600"
                    : "bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-100"
                )}
              >
                {toPersianDigits(d)} دقیقه
              </button>
            ))}
            <div className="flex items-center gap-1 shrink-0 px-2 py-1.5 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
               <span className="text-xs text-gray-500">دستی:</span>
               <input
                  type="number"
                  className="w-12 bg-transparent text-xs font-bold outline-none text-center dark:text-white"
                  value={duration}
                  onChange={(e) => setDuration(Number(e.target.value))}
               />
               <span className="text-xs text-gray-500">دقیقه</span>
            </div>
          </div>

          <div className="bg-gray-50 dark:bg-gray-800 p-3 rounded-xl border border-gray-200 dark:border-gray-700 mb-4 space-y-2">
             <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-gray-700 dark:text-gray-300">ساعت دلخواه (گزینه دستی):</span>
                <input 
                   type="time" 
                   className="bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-600 rounded-lg px-3 py-1.5 text-sm font-mono outline-none focus:ring-2 focus:ring-teal-500 dark:text-white"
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
             {timeConflictError && (
               <p className="text-xs font-bold text-red-600 dark:text-red-400">{timeConflictError}</p>
             )}
          </div>

          <div className="grid grid-cols-4 sm:grid-cols-5 gap-2 max-h-48 overflow-y-auto pr-1">
            {timeSlots.map(time => {
              const conflictReason = getConflictReason(time);
              const isSelected = selectedTime === time;
              
              return (
              <button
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
                  "py-2 rounded-lg font-mono text-sm transition-all flex flex-col items-center justify-center relative border",
                  isSelected
                    ? "bg-teal-600 text-white shadow-md border-teal-600"
                    : conflictReason
                      ? "bg-red-50 dark:bg-red-900/10 text-red-400 dark:text-red-500/50 cursor-not-allowed border-red-100 dark:border-red-900/30"
                      : "bg-white dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700 hover:bg-gray-50 dark:hover:bg-gray-700"
                )}
                title={conflictReason || ''}
              >
                <span>{toPersianDigits(time)}</span>
                {conflictReason && (
                  <span className="text-[9px] mt-0.5 whitespace-nowrap text-center px-1 overflow-hidden">{conflictReason}</span>
                )}
              </button>
            )})}
          </div>
        </div>
      </div>
    );
  };
  const renderStep4 = () => {
    const p = selectedPatientId ? patients.find(x => x.id === selectedPatientId) : null;
    return (
      <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
        <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
          <CalendarIcon className="w-5 h-5 text-teal-600" />
          پیش‌نمایش و تایید نهایی نوبت
        </h3>
        
        <div className="bg-teal-50/50 dark:bg-teal-900/10 p-4 rounded-2xl ring-1 ring-teal-100 dark:ring-teal-900/50 space-y-4">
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
    const p = selectedPatientId ? patients.find(x => x.id === selectedPatientId) : null;
    const name = p ? `${p.firstName} ${p.lastName}` : `${tempPatient.firstName} ${tempPatient.lastName}`;

    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm" dir="rtl">
        <div className="bg-white dark:bg-gray-900 w-full max-w-sm rounded-3xl shadow-2xl p-8 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 bg-teal-100 dark:bg-teal-900/50 rounded-full flex items-center justify-center mb-5">
            <svg className="w-10 h-10 text-teal-600 dark:text-teal-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">ثبت موفق</h2>
          <p className="text-gray-500 mb-4 leading-relaxed text-sm">
            نوبت برای <strong className="text-gray-900 dark:text-white">{name}</strong> در تاریخ <span dir="ltr">{toPersianDigits(format(selectedDate, 'yyyy/MM/dd'))}</span> ساعت {toPersianDigits(selectedTime)} ثبت شد.
          </p>
          {createdAppt?.trackingCode && (
            <div className="w-full mb-5 px-4 py-2.5 rounded-2xl bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-800">
              <span className="text-[11px] text-teal-700 dark:text-teal-300 block">کد پیگیری نوبت</span>
              <span
                data-testid="appointment-tracking-code"
                dir="ltr"
                className="font-mono font-black text-base text-teal-800 dark:text-teal-200 tracking-wider"
              >
                {createdAppt.trackingCode}
              </span>
            </div>
          )}
          <div className="flex gap-3 w-full">
            <button onClick={onClose} className="flex-1 bg-gray-100 dark:bg-gray-800 hover:bg-gray-200 text-gray-700 dark:text-gray-300 font-bold py-3 rounded-xl transition-colors">
              بستن
            </button>
            {selectedPatientId && (
              <button
                onClick={() => {
                  onClose();
                  navigate(`/patients/${selectedPatientId}`);
                }}
                className="flex-1 bg-teal-600 hover:bg-teal-700 text-white font-bold py-3 rounded-xl transition-colors shadow-lg shadow-teal-600/20"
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
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/60 backdrop-blur-sm" dir="rtl">
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl flex flex-col h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[90vh] sm:h-auto sm:max-h-[90vh] animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/50 flex items-center justify-center text-teal-600">
              <CalendarIcon className="w-4 h-4" />
            </div>
            <h2 className="font-bold text-lg text-gray-900 dark:text-white">ثبت نوبت جدید</h2>
          </div>
          <button onClick={onClose} className="p-2 bg-gray-50 dark:bg-gray-800 rounded-full hover:bg-gray-100 text-gray-500 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="px-6 pt-4 shrink-0 space-y-2">
          {(initialUnitId || initialTime) && (
            <div
              data-testid="modal-prefilled-slot-banner"
              className="px-3 py-2 rounded-xl bg-teal-50 dark:bg-teal-900/30 border border-teal-200 dark:border-teal-800 text-xs font-bold text-teal-800 dark:text-teal-200 flex items-center justify-between"
            >
              <span>
                اسلات انتخاب‌شده: {selectedUnit === 'BLUE' ? 'یونیت آبی' : selectedUnit === 'YELLOW' ? 'یونیت زرد' : selectedUnit === 'PURPLE' ? 'یونیت بنفش' : ''}
              </span>
              {selectedTime && (
                <span dir="ltr" className="font-mono">
                  {toPersianDigits(selectedTime)}
                </span>
              )}
            </div>
          )}
          <div className="flex gap-2">
            {[1, 2, 3, 4].map(i => (
              <div 
                key={i} 
                className={cn(
                  "h-1.5 flex-1 rounded-full transition-all duration-300",
                  step >= i ? "bg-teal-500" : "bg-gray-100 dark:bg-gray-800"
                )}
              />
            ))}
          </div>
        </div>

        {/* Content */}
        <div className="p-6 flex-1 overflow-y-auto min-h-0">
          {step === 1 && renderStep1()}
          {step === 2 && renderStep2()}
          {step === 3 && renderStep3()}
          {step === 4 && renderStep4()}
        </div>

        {/* Footer Actions */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900 shrink-0">
          <div className="flex gap-3">
            {step > 1 && (
              <button
                onClick={() => {
                  triggerHaptic('light');
                  setStep(s => s - 1);
                }}
                className="px-4 py-3 font-bold text-gray-600 bg-white dark:bg-gray-800 rounded-xl ring-1 ring-gray-200 dark:ring-gray-700 hover:bg-gray-50 transition-colors"
              >
                بازگشت
              </button>
            )}
            
            {step < 4 ? (
              <button
                onClick={handleNext}
                disabled={
                  (step === 1 && !selectedPatientId && (!tempPatient.mobile || !tempPatient.firstName || !tempPatient.lastName)) || 
                  (step === 2 && (!selectedUnit || !selectedType || !selectedDoctor)) ||
                  (step === 3 && !selectedTime)
                }
                className="flex-1 flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:hover:bg-teal-600 text-white py-3 rounded-xl font-bold transition-all"
              >
                مرحله بعد
                <ChevronRight className="w-5 h-5 rotate-180" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={!selectedTime || isSubmitting}
                className="flex-1 bg-gradient-to-l from-teal-500 to-teal-700 hover:from-teal-600 hover:to-teal-800 disabled:opacity-50 text-white py-3 rounded-xl font-bold transition-all shadow-lg shadow-teal-600/20"
              >
                {isSubmitting ? 'در حال ثبت...' : 'ثبت نهایی نوبت'}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

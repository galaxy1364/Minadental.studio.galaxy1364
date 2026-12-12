import React, { useState, useRef } from 'react';
import { Calendar, Clock, User, Phone, CheckCircle, ArrowRight, AlertCircle } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { useAppStore } from '../store';
import { PersianCalendar } from '../components/PersianCalendar';
import { findAppointmentConflict, normalizeMobile } from '../utils/appointmentEngine';
import type { Appointment } from '../types';

export default function PublicBookingFlow() {
  const { addAppointment, patients, doctors, appointments } = useAppStore();
  const [step, setStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedDoctorId, setSelectedDoctorId] = useState<string>(doctors[0]?.id || 'doc-mehdi');
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [formData, setFormData] = useState({ firstName: '', lastName: '', mobile: '' });
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [bookedAppt, setBookedAppt] = useState<Appointment | null>(null);
  const submitLockRef = useRef(false);
  const idempotencyKeyRef = useRef(`pub-apt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  const handleNext = () => {
    triggerHaptic('light');
    if (step < 3) setStep(step + 1);
  };

  const findFreeUnitForSlot = (time: string): 'BLUE' | 'YELLOW' | 'PURPLE' | null => {
    if (!selectedDate) return null;
    const [hours, minutes] = time.split(':').map(Number);
    const slotDate = new Date(selectedDate);
    slotDate.setHours(hours, minutes, 0, 0);
    const dateIso = slotDate.toISOString();
    const candidateUnits: Array<'BLUE' | 'YELLOW' | 'PURPLE'> = ['BLUE', 'YELLOW', 'PURPLE'];

    for (const unitId of candidateUnits) {
      const conflict = findAppointmentConflict(
        {
          date: dateIso,
          durationMinutes: 30,
          unitId,
          doctorId: selectedDoctorId,
        },
        appointments
      );
      if (!conflict) return unitId;
    }
    return null;
  };

  const getSlotConflict = (time: string): string | null => {
    if (!selectedDate) return null;
    const freeUnit = findFreeUnitForSlot(time);
    if (freeUnit) return null;
    return 'تمامی یونیت‌ها یا زمان پزشک در این ساعت تکمیل است.';
  };

  const handleSubmit = async () => {
    if (!selectedDate || !selectedTime || submitLockRef.current) return;
    submitLockRef.current = true;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const assignedUnit = findFreeUnitForSlot(selectedTime);
      if (!assignedUnit) {
        throw new Error('این ساعت به تازگی تکمیل شد. لطفاً ساعت دیگری انتخاب کنید.');
      }

      const normalized = normalizeMobile(formData.mobile);
      const existingPatient = normalized
        ? patients.find((p) => normalizeMobile(p.mobile) === normalized)
        : undefined;

      const [hours, minutes] = selectedTime.split(':').map(Number);
      const apptDate = new Date(selectedDate);
      apptDate.setHours(hours, minutes, 0, 0);

      const saved = await addAppointment({
        patientId: existingPatient?.id,
        tempPatient: existingPatient
          ? undefined
          : {
              firstName: formData.firstName.trim(),
              lastName: formData.lastName.trim(),
              mobile: normalized || formData.mobile.trim(),
            },
        doctorId: selectedDoctorId,
        unitId: assignedUnit,
        date: apptDate.toISOString(),
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ویزیت آنلاین / مشاوره',
        idempotencyKey: idempotencyKeyRef.current,
      });

      triggerHaptic('success');
      setBookedAppt(saved);
      setStep(4);
    } catch (err) {
      triggerHaptic('error');
      setSubmitError(err instanceof Error ? err.message : 'ثبت نوبت با خطا مواجه شد.');
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const times = ['10:00', '10:30', '11:00', '11:30', '16:00', '16:30', '17:00', '18:00'];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 py-12 px-4 flex flex-col items-center" dir="rtl">
      <div className="max-w-md w-full bg-white dark:bg-slate-800 rounded-3xl shadow-xl ring-1 ring-slate-900/5 p-6">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-gradient-to-br from-purple-500 to-teal-500 text-white rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-black shadow-lg">
            M
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">مینادنتال</h1>
          <p className="text-slate-500 mt-1">رزرو آنلاین نوبت دندانپزشکی</p>
        </div>

        {/* Steps */}
        {step < 4 && (
          <div className="flex justify-between mb-8 px-4 relative">
            <div className="absolute top-1/2 left-8 right-8 h-0.5 bg-slate-100 dark:bg-slate-700 -translate-y-1/2 -z-10" />
            <div className={cn('w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-colors', step >= 1 ? 'bg-teal-600 text-white shadow-lg shadow-teal-600/20' : 'bg-slate-100 text-slate-400')}>۱</div>
            <div className={cn('w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-colors', step >= 2 ? 'bg-teal-600 text-white shadow-lg shadow-teal-600/20' : 'bg-slate-100 dark:bg-slate-700 text-slate-400')}>۲</div>
            <div className={cn('w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-colors', step >= 3 ? 'bg-teal-600 text-white shadow-lg shadow-teal-600/20' : 'bg-slate-100 dark:bg-slate-700 text-slate-400')}>۳</div>
          </div>
        )}

        {/* Step 1: Date & Doctor */}
        {step === 1 && (
          <div className="space-y-5 animate-in fade-in slide-in-from-bottom-4">
            <div>
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5 block">انتخاب پزشک</label>
              <select
                data-testid="public-booking-doctor-select"
                value={selectedDoctorId}
                onChange={(e) => {
                  setSelectedDoctorId(e.target.value);
                  setSelectedTime(null);
                }}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name} ({d.specialty})
                  </option>
                ))}
              </select>
            </div>

            <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-teal-600" />
              انتخاب روز مراجعه
            </h3>

            <div className="scale-95 origin-top">
              <PersianCalendar
                selectedDate={selectedDate || undefined}
                onSelectDate={(date) => {
                  triggerHaptic('light');
                  setSelectedDate(date);
                  setSelectedTime(null);
                }}
              />
            </div>

            <button
              disabled={!selectedDate}
              onClick={handleNext}
              className="w-full py-3 bg-teal-600 disabled:bg-slate-200 disabled:text-slate-400 hover:bg-teal-700 text-white rounded-xl font-bold transition-all flex justify-center items-center gap-2"
            >
              مرحله بعد
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Step 2: Time */}
        {step === 2 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-5 h-5 text-teal-600" />
              انتخاب ساعت آزاد
            </h3>

            <div className="grid grid-cols-3 gap-3">
              {times.map((time) => {
                const conflict = getSlotConflict(time);
                return (
                  <button
                    key={time}
                    disabled={Boolean(conflict)}
                    onClick={() => {
                      triggerHaptic('light');
                      setSelectedTime(time);
                    }}
                    title={conflict || ''}
                    className={cn(
                      'py-3 rounded-xl font-bold font-mono transition-all',
                      selectedTime === time
                        ? 'bg-teal-600 text-white shadow-md shadow-teal-600/20'
                        : conflict
                          ? 'bg-rose-50 dark:bg-rose-900/20 text-rose-400 cursor-not-allowed line-through'
                          : 'bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100'
                    )}
                  >
                    {toPersianDigits(time)}
                  </button>
                );
              })}
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setStep(1)}
                className="w-1/3 py-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all"
              >
                بازگشت
              </button>
              <button
                disabled={!selectedTime}
                onClick={handleNext}
                className="flex-1 py-3 bg-teal-600 disabled:bg-slate-200 disabled:text-slate-400 hover:bg-teal-700 text-white rounded-xl font-bold transition-all flex justify-center items-center gap-2"
              >
                مرحله بعد
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Info */}
        {step === 3 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <User className="w-5 h-5 text-teal-600" />
              مشخصات شما
            </h3>

            <div className="space-y-4">
              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 block">نام</label>
                <div className="relative">
                  <User className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={formData.firstName}
                    onChange={(e) => setFormData({ ...formData, firstName: e.target.value })}
                    className="w-full pl-3 pr-10 py-3 bg-slate-50 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-teal-500"
                    placeholder="مثال: علی"
                  />
                </div>
              </div>

              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 block">نام خانوادگی</label>
                <div className="relative">
                  <User className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    value={formData.lastName}
                    onChange={(e) => setFormData({ ...formData, lastName: e.target.value })}
                    className="w-full pl-3 pr-10 py-3 bg-slate-50 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-teal-500"
                    placeholder="مثال: محمدی"
                  />
                </div>
              </div>

              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 block">شماره موبایل</label>
                <div className="relative">
                  <Phone className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    dir="ltr"
                    value={formData.mobile}
                    onChange={(e) => setFormData({ ...formData, mobile: e.target.value })}
                    className="w-full pl-3 pr-10 py-3 bg-slate-50 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-teal-500"
                    placeholder="09123456789"
                  />
                </div>
              </div>
            </div>

            {submitError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => setStep(2)}
                className="w-1/3 py-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all"
              >
                بازگشت
              </button>
              <button
                disabled={isSubmitting || !formData.firstName.trim() || !formData.lastName.trim() || normalizeMobile(formData.mobile).length < 10}
                onClick={handleSubmit}
                className="flex-1 py-3 bg-teal-600 disabled:bg-slate-200 disabled:text-slate-400 hover:bg-teal-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-teal-600/20"
              >
                {isSubmitting ? 'در حال ثبت...' : 'ثبت قطعی نوبت'}
              </button>
            </div>
          </div>
        )}

        {/* Step 4: Success */}
        {step === 4 && (
          <div className="py-8 flex flex-col items-center text-center animate-in zoom-in-95 duration-500">
            <div className="w-20 h-20 bg-green-100 text-green-500 rounded-full flex items-center justify-center mb-6">
              <CheckCircle className="w-10 h-10" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white mb-2">نوبت شما ثبت شد!</h2>
            <p className="text-slate-500 mb-6 leading-relaxed text-sm">
              لطفاً کد پیگیری زیر را برای مراجعه به پذیرش کلینیک مینادنتال نگه دارید.
            </p>

            <div className="w-full p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl mb-8 text-right space-y-3">
              {bookedAppt?.trackingCode && (
                <div className="flex justify-between items-center border-b border-slate-200 dark:border-slate-700 pb-2.5">
                  <span className="text-slate-500 text-sm">کد پیگیری</span>
                  <span dir="ltr" className="font-mono font-black text-teal-600 dark:text-teal-400">
                    {bookedAppt.trackingCode}
                  </span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-slate-500 text-sm">بیمار</span>
                <span className="font-bold text-slate-900 dark:text-white">{formData.firstName} {formData.lastName}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 text-sm">تاریخ</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {selectedDate?.toLocaleDateString('fa-IR')}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 text-sm">ساعت</span>
                <span className="font-bold font-mono text-slate-900 dark:text-white">{selectedTime ? toPersianDigits(selectedTime) : ''}</span>
              </div>
            </div>

            <button
              onClick={() => {
                idempotencyKeyRef.current = `pub-apt-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
                setStep(1);
                setFormData({ firstName: '', lastName: '', mobile: '' });
                setSelectedDate(null);
                setSelectedTime(null);
                setBookedAppt(null);
                setSubmitError(null);
              }}
              className="w-full py-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all"
            >
              ثبت نوبت جدید
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

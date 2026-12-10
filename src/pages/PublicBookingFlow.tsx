import React, { useState } from 'react';
import { Calendar, Clock, User, Phone, CheckCircle, ArrowRight } from 'lucide-react';
import { cn, triggerHaptic } from '../utils';
import { useAppStore } from '../store';
import { useNavigate } from 'react-router-dom';
import { PersianCalendar } from '../components/PersianCalendar';

export default function PublicBookingFlow() {
  const [step, setStep] = useState(1);
  const [selectedDate, setSelectedDate] = useState<Date | null>(null);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [formData, setFormData] = useState({ firstName: '', lastName: '', mobile: '' });
  
  const { addAppointment, addPatient, patients } = useAppStore();
  const navigate = useNavigate();

  const handleNext = () => {
    triggerHaptic('light');
    if (step < 3) setStep(step + 1);
  };

  const handleSubmit = async () => {
    triggerHaptic('success');
    
    // Find or create patient
    let patient = patients.find(p => p.mobile === formData.mobile);
    if (!patient) {
      patient = await addPatient({
        firstName: formData.firstName,
        lastName: formData.lastName,
        mobile: formData.mobile,
      });
    }

    if (selectedDate && selectedTime) {
      const [hours, minutes] = selectedTime.split(':');
      const apptDate = new Date(selectedDate);
      apptDate.setHours(parseInt(hours), parseInt(minutes));

      await addAppointment({
        patientId: patient.id,
        doctorId: '1',
        unitId: 'BLUE', // Default or unassigned
        date: apptDate.toISOString(),
        durationMinutes: 30,
        status: 'BOOKED',
        type: 'ویزیت اولیه / مشاوره',
      });
    }

    setStep(4);
  };

  const times = [
    '10:00', '10:30', '11:00', '11:30', '16:00', '16:30', '17:00', '18:00'
  ];

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-900 py-12 px-4 flex flex-col items-center" dir="rtl">
      
      <div className="max-w-md w-full bg-white dark:bg-slate-800 rounded-3xl shadow-xl ring-1 ring-slate-900/5 p-6">
        
        {/* Header */}
        <div className="text-center mb-8">
          <div className="w-16 h-16 bg-teal-100 dark:bg-teal-900/30 text-teal-600 rounded-2xl flex items-center justify-center mx-auto mb-4 text-2xl font-bold">
            M
          </div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">مینادنت</h1>
          <p className="text-slate-500 mt-1">رزرو آنلاین نوبت دندانپزشکی</p>
        </div>

        {/* Steps */}
        {step < 4 && (
          <div className="flex justify-between mb-8 px-4 relative">
            <div className="absolute top-1/2 left-8 right-8 h-0.5 bg-slate-100 dark:bg-slate-700 -translate-y-1/2 -z-10" />
            
            <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-colors", step >= 1 ? "bg-teal-600 text-white shadow-lg shadow-teal-600/20" : "bg-slate-100 text-slate-400")}>1</div>
            <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-colors", step >= 2 ? "bg-teal-600 text-white shadow-lg shadow-teal-600/20" : "bg-slate-100 dark:bg-slate-700 text-slate-400")}>2</div>
            <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm transition-colors", step >= 3 ? "bg-teal-600 text-white shadow-lg shadow-teal-600/20" : "bg-slate-100 dark:bg-slate-700 text-slate-400")}>3</div>
          </div>
        )}

        {/* Step 1: Date */}
        {step === 1 && (
          <div className="space-y-6 animate-in fade-in slide-in-from-bottom-4">
            <h3 className="font-bold text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-teal-600" />
              انتخاب روز مراجعه
            </h3>
            
            <div className="scale-90 origin-top">
              <PersianCalendar
                selectedDate={selectedDate || undefined}
                onSelectDate={(date) => {
                  triggerHaptic('light');
                  setSelectedDate(date);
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
              انتخاب ساعت
            </h3>

            <div className="grid grid-cols-3 gap-3">
              {times.map(time => (
                <button
                  key={time}
                  onClick={() => { triggerHaptic('light'); setSelectedTime(time); }}
                  className={cn(
                    "py-3 rounded-xl font-bold font-mono transition-all",
                    selectedTime === time 
                      ? "bg-teal-600 text-white shadow-md shadow-teal-600/20" 
                      : "bg-slate-50 dark:bg-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100"
                  )}
                >
                  {time}
                </button>
              ))}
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
                    onChange={(e) => setFormData({...formData, firstName: e.target.value})}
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
                    onChange={(e) => setFormData({...formData, lastName: e.target.value})}
                    className="w-full pl-3 pr-10 py-3 bg-slate-50 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-teal-500"
                    placeholder="مثال: محمدی"
                  />
                </div>
              </div>

              <div>
                <label className="text-sm font-bold text-slate-700 dark:text-slate-300 mb-1 block">شماره موبایل (جهت دریافت پیامک)</label>
                <div className="relative">
                  <Phone className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    dir="ltr"
                    value={formData.mobile}
                    onChange={(e) => setFormData({...formData, mobile: e.target.value})}
                    className="w-full pl-3 pr-10 py-3 bg-slate-50 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-teal-500"
                    placeholder="0912 345 6789"
                  />
                </div>
              </div>
            </div>

            <div className="flex gap-3">
              <button
                onClick={() => setStep(2)}
                className="w-1/3 py-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all"
              >
                بازگشت
              </button>
              <button
                disabled={!formData.firstName || !formData.lastName || formData.mobile.length < 10}
                onClick={handleSubmit}
                className="flex-1 py-3 bg-teal-600 disabled:bg-slate-200 disabled:text-slate-400 hover:bg-teal-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-teal-600/20"
              >
                ثبت قطعی نوبت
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
            <p className="text-slate-500 mb-8 leading-relaxed">
              منتظر دیدار شما در کلینیک مینادنت هستیم. پیامک تایید به همراه جزئیات تا دقایقی دیگر برای شما ارسال خواهد شد.
            </p>
            
            <div className="w-full p-4 bg-slate-50 dark:bg-slate-900 rounded-2xl mb-8 text-right">
              <div className="flex justify-between items-center mb-3">
                <span className="text-slate-500 text-sm">بیمار</span>
                <span className="font-bold text-slate-900 dark:text-white">{formData.firstName} {formData.lastName}</span>
              </div>
              <div className="flex justify-between items-center mb-3">
                <span className="text-slate-500 text-sm">تاریخ</span>
                <span className="font-bold text-slate-900 dark:text-white">
                  {selectedDate?.toLocaleDateString('fa-IR')}
                </span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-500 text-sm">ساعت</span>
                <span className="font-bold font-mono text-slate-900 dark:text-white">{selectedTime}</span>
              </div>
            </div>

            <button
              onClick={() => {
                setStep(1);
                setFormData({firstName: '', lastName: '', mobile: ''});
                setSelectedDate(null);
                setSelectedTime(null);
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

import React, { useState } from 'react';
import { X, User, Phone, FileText, Calendar, Activity, ChevronRight, Stethoscope, Wallet, Building2, CheckCircle2, PlayCircle } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { Patient, Appointment } from '../types';
import { format } from 'date-fns-jalali';
import { SessionModal } from './SessionModal';
import { PatientTimeline } from './PatientTimeline';

interface Props {
  patient: Patient;
  appointments: Appointment[];
  onClose: () => void;
}

export function PatientProfile({ patient, appointments, onClose }: Props) {
  const [selectedSessionAppointmentId, setSelectedSessionAppointmentId] = useState<string | null>(null);
  const patientAppointments = appointments.filter(a => a.patientId === patient.id).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

  const getStatusColor = (status: Appointment['status']) => {
    switch (status) {
      case 'BOOKED': return 'bg-blue-100 text-blue-700 border-blue-200';
      case 'CONFIRMED': return 'bg-blue-200 text-blue-800 border-blue-300';
      case 'ARRIVED': return 'bg-amber-100 text-amber-700 border-amber-200';
      case 'IN_UNIT': return 'bg-teal-100 text-teal-700 border-teal-200';
      case 'TREATED': return 'bg-purple-100 text-purple-700 border-purple-200';
      case 'CONSULTATION_ONLY': return 'bg-purple-50 text-purple-600 border-purple-100';
      case 'PENDING_PAYMENT': return 'bg-orange-100 text-orange-700 border-orange-200';
      case 'COMPLETED': return 'bg-green-100 text-green-700 border-green-200';
      case 'CANCELLED': return 'bg-red-100 text-red-700 border-red-200';
      case 'NO_SHOW': return 'bg-red-50 text-red-600 border-red-100';
      default: return 'bg-gray-100 text-gray-700 border-gray-200';
    }
  };

  const getStatusLabel = (status: Appointment['status']) => {
    switch (status) {
      case 'BOOKED': return 'نوبت گرفته';
      case 'CONFIRMED': return 'تایید شده';
      case 'ARRIVED': return 'پذیرش شده';
      case 'IN_UNIT': return 'در یونیت';
      case 'TREATED': return 'درمان شده';
      case 'CONSULTATION_ONLY': return 'فقط مشاوره';
      case 'PENDING_PAYMENT': return 'منتظر پرداخت';
      case 'COMPLETED': return 'تسویه و بایگانی';
      case 'CANCELLED': return 'کنسل شده';
      case 'NO_SHOW': return 'عدم حضور';
      default: return 'نامشخص';
    }
  };

  return (
    <div className="fixed inset-0 z-[100] flex flex-col h-[100dvh] max-h-[100dvh] bg-gray-50 dark:bg-gray-900 animate-in slide-in-from-bottom-full duration-300 overflow-hidden" dir="rtl">
      
      {/* Header */}
      <div className="bg-white dark:bg-gray-800 px-4 py-4 flex items-center gap-4 shadow-sm z-10 shrink-0 sticky top-0">
        <button 
          onClick={() => {
            triggerHaptic('light');
            onClose();
          }}
          className="p-2 -mr-2 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 rounded-full transition-colors"
        >
          <X className="w-5 h-5 text-gray-700 dark:text-gray-300" />
        </button>
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-gradient-to-br from-teal-500 to-teal-700 text-white rounded-xl flex items-center justify-center font-bold text-lg">
            {patient.firstName[0]}
          </div>
          <div>
            <h2 className="font-bold text-gray-900 dark:text-white leading-tight">
              {patient.firstName} {patient.lastName}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              پرونده: {toPersianDigits(patient.fileNumber)}
            </p>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-y-auto p-4 space-y-6 min-h-0">
        
        {/* Info Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
          <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
            <Phone className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-sm font-medium text-gray-900 dark:text-white" dir="ltr">{toPersianDigits(patient.mobile)}</p>
            <p className="text-xs text-gray-500 mt-1">شماره تماس</p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5">
            <User className="w-5 h-5 text-gray-400 mb-2" />
            <p className="text-sm font-medium text-gray-900 dark:text-white">
              {patient.gender === 'MALE' ? 'مرد' : patient.gender === 'FEMALE' ? 'زن' : 'نامشخص'}
              {patient.birthDate ? ` (${toPersianDigits(patient.birthDate)})` : ''}
            </p>
            <p className="text-xs text-gray-500 mt-1">جنسیت و تولد</p>
          </div>
          <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5 flex flex-col justify-between">
             <div className="flex justify-between items-start">
               <p className="text-sm font-bold text-gray-900 dark:text-white">گروه خونی: <span className="text-teal-600 font-mono" dir="ltr">{patient.bloodType || '-'}</span></p>
             </div>
             <div className="flex justify-between items-start mt-2">
               <p className="text-sm font-bold text-gray-900 dark:text-white">BMI: <span className="text-teal-600 font-mono" dir="ltr">{patient.bmi || '-'}</span></p>
             </div>
          </div>
          <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5 flex flex-col justify-center gap-2">
             <div className="flex items-center gap-2">
               <div className={cn("w-2 h-2 rounded-full", patient.diabetic ? "bg-red-500" : "bg-gray-300 dark:bg-gray-600")}></div>
               <span className="text-xs font-bold text-gray-700 dark:text-gray-300">دیابت</span>
             </div>
             <div className="flex items-center gap-2">
               <div className={cn("w-2 h-2 rounded-full", patient.bloodPressure ? "bg-red-500" : "bg-gray-300 dark:bg-gray-600")}></div>
               <span className="text-xs font-bold text-gray-700 dark:text-gray-300">فشار خون</span>
             </div>
          </div>
        </div>

        {/* Medical History & Allergies (If Any) */}
        {(patient.allergies || patient.medicalHistory) && (
          <div className="bg-red-50 dark:bg-red-900/10 p-5 rounded-3xl shadow-sm ring-1 ring-red-100 dark:ring-red-900/30">
            <h3 className="font-bold text-red-700 dark:text-red-400 mb-4 flex items-center gap-2">
              <Activity className="w-5 h-5" />
              هشدار پزشکی
            </h3>
            <div className="space-y-3">
              {patient.allergies && (
                <div>
                  <span className="text-red-600 dark:text-red-400 block mb-1 text-xs font-bold">حساسیت‌ها و آلرژی:</span>
                  <span className="font-medium text-red-800 dark:text-red-300 text-sm">{patient.allergies}</span>
                </div>
              )}
              {patient.medicalHistory && (
                <div>
                  <span className="text-red-600 dark:text-red-400 block mb-1 text-xs font-bold">سوابق پزشکی:</span>
                  <span className="font-medium text-red-800 dark:text-red-300 text-sm">
                    {typeof patient.medicalHistory === 'string' ? patient.medicalHistory : JSON.stringify(patient.medicalHistory)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Consents Section */}
        <div className="bg-white dark:bg-gray-800 p-5 rounded-3xl shadow-sm ring-1 ring-gray-900/5">
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <FileText className="w-5 h-5 text-teal-600" />
              رضایت‌نامه‌ها و اسناد
            </h3>
            <button className="text-xs font-bold text-teal-600 bg-teal-50 dark:bg-teal-900/30 px-3 py-1.5 rounded-lg hover:bg-teal-100 transition-colors">
              ثبت رضایت جدید
            </button>
          </div>
          {patient.consents && patient.consents.length > 0 ? (
            <div className="space-y-2">
              {patient.consents.map((consent, idx) => (
                <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 dark:bg-gray-900 rounded-xl border border-gray-100 dark:border-gray-800">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-full bg-green-100 text-green-600 flex items-center justify-center">
                      <CheckCircle2 className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-gray-900 dark:text-white">
                        {consent.type === 'GENERAL' ? 'رضایت درمان عمومی' : consent.type === 'IMPLANT' ? 'رضایت جراحی ایمپلنت' : 'رضایت‌نامه'}
                      </p>
                      <p className="text-xs text-gray-500 font-mono mt-0.5">{format(new Date(consent.date), 'yyyy/MM/dd - HH:mm')}</p>
                    </div>
                  </div>
                  <button className="text-xs font-medium text-teal-600 border border-teal-200 dark:border-teal-800 rounded px-2 py-1">مشاهده سند</button>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6 bg-gray-50 dark:bg-gray-900 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
              <FileText className="w-8 h-8 text-gray-300 mx-auto mb-2" />
              <p className="text-sm text-gray-500">هیچ رضایت‌نامه‌ای ثبت نشده است.</p>
            </div>
          )}
        </div>

        {/* Current Journey Tracker */}
        {patientAppointments.length > 0 && patientAppointments[0].status !== 'COMPLETED' && patientAppointments[0].status !== 'CANCELLED' && patientAppointments[0].status !== 'NO_SHOW' && (
          <div className="bg-white dark:bg-gray-800 rounded-3xl p-5 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
            <h3 className="font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-2">
              <Activity className="w-5 h-5 text-teal-600" />
              وضعیت فعلی بیمار
            </h3>
            
            <div className="relative flex justify-between items-center w-full">
              <div className="absolute left-0 top-1/2 -translate-y-1/2 w-full h-1 bg-gray-100 dark:bg-gray-700 rounded-full z-0"></div>
              
              {/* Step 1: Nobat */}
              <div className="relative z-10 flex flex-col items-center gap-2">
                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm", 
                  ['BOOKED', 'CONFIRMED', 'ARRIVED', 'IN_UNIT', 'CONSULTATION_ONLY', 'TREATED', 'PENDING_PAYMENT'].includes(patientAppointments[0].status) 
                  ? "bg-teal-500 text-white shadow-md shadow-teal-500/30" : "bg-gray-200 text-gray-400 dark:bg-gray-700")}>
                  1
                </div>
                <span className="text-[10px] font-bold text-gray-600 dark:text-gray-300">نوبت</span>
              </div>

              {/* Step 2: Paziresh */}
              <div className="relative z-10 flex flex-col items-center gap-2">
                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm", 
                  ['ARRIVED', 'IN_UNIT', 'CONSULTATION_ONLY', 'TREATED', 'PENDING_PAYMENT'].includes(patientAppointments[0].status) 
                  ? "bg-teal-500 text-white shadow-md shadow-teal-500/30" : "bg-gray-200 text-gray-400 dark:bg-gray-700")}>
                  2
                </div>
                <span className="text-[10px] font-bold text-gray-600 dark:text-gray-300">پذیرش</span>
              </div>

              {/* Step 3: Darman */}
              <div className="relative z-10 flex flex-col items-center gap-2">
                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm", 
                  ['IN_UNIT', 'CONSULTATION_ONLY', 'TREATED', 'PENDING_PAYMENT'].includes(patientAppointments[0].status) 
                  ? "bg-teal-500 text-white shadow-md shadow-teal-500/30" : "bg-gray-200 text-gray-400 dark:bg-gray-700")}>
                  3
                </div>
                <span className="text-[10px] font-bold text-gray-600 dark:text-gray-300">درمان</span>
              </div>

              {/* Step 4: Mali */}
              <div className="relative z-10 flex flex-col items-center gap-2">
                <div className={cn("w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm", 
                  ['PENDING_PAYMENT'].includes(patientAppointments[0].status) 
                  ? "bg-teal-500 text-white shadow-md shadow-teal-500/30" : "bg-gray-200 text-gray-400 dark:bg-gray-700")}>
                  4
                </div>
                <span className="text-[10px] font-bold text-gray-600 dark:text-gray-300">مالی</span>
              </div>
            </div>
            
            <div className="mt-6 flex flex-col gap-3">
              <div className="flex justify-between bg-teal-50 dark:bg-teal-900/20 p-3 rounded-xl border border-teal-100 dark:border-teal-900/50">
                <span className="text-xs font-bold text-teal-800 dark:text-teal-300">وضعیت فعلی:</span>
                <span className="text-xs font-bold text-teal-700 dark:text-teal-400">{getStatusLabel(patientAppointments[0].status)}</span>
              </div>
              <button
                onClick={() => { triggerHaptic('light'); setSelectedSessionAppointmentId(patientAppointments[0].id); }}
                className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-teal-600/20 flex items-center justify-center gap-2"
              >
                <PlayCircle className="w-5 h-5" />
                شروع جلسه درمان / ثبت اقدامات
              </button>
            </div>
          </div>
        )}

        {/* Timeline */}
        <PatientTimeline 
          patientId={patient.id} 
          onOpenSession={(id) => { triggerHaptic('light'); setSelectedSessionAppointmentId(id); }} 
        />
      </div>
      
      {selectedSessionAppointmentId && (
        <SessionModal 
          appointment={appointments.find(a => a.id === selectedSessionAppointmentId)!} 
          onClose={() => setSelectedSessionAppointmentId(null)} 
        />
      )}
    </div>
  );
}

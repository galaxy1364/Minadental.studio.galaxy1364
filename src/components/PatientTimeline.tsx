import React, { useState } from 'react';
import { Calendar, Clock, DollarSign, Activity, FileText, Stethoscope, CheckCircle, XCircle, UserCheck, ArrowLeft } from 'lucide-react';
import { useAppStore } from '../store';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { format } from 'date-fns-jalali';
import { PaymentModal } from './PaymentModal';
import { PalmerToothBadge } from './PalmerToothBadge';

interface PatientTimelineProps {
  patientId: string;
  onOpenSession?: (appointmentId: string) => void;
}

const safeDate = (value?: string | Date | null): Date => {
  if (!value) return new Date();
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? new Date() : d;
};

const safeFormatJalali = (date: Date): string => {
  try {
    if (isNaN(date.getTime())) return '—';
    return toPersianDigits(format(date, 'yyyy/MM/dd HH:mm'));
  } catch {
    return '—';
  }
};

export function PatientTimeline({ patientId, onOpenSession }: PatientTimelineProps) {
  const {
    appointments,
    labOrders,
    implantCases,
    financeTransactions,
    treatmentRecords,
    updateAppointmentStatus,
    canViewFinance,
    canManageAppointments,
  } = useAppStore();
  
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  
  const patientAppointments = appointments.filter(a => a.patientId === patientId);
  const patientLabOrders = labOrders?.filter(l => l.patientId === patientId) || [];
  const patientImplants = implantCases?.filter(i => i.patientId === patientId) || [];
  const patientFinances = financeTransactions?.filter(f => f.patientId === patientId) || [];
  const patientTreatments = treatmentRecords?.filter(t => t.patientId === patientId) || [];

  // Create an array of events
  const events: any[] = [];
  
  patientAppointments.forEach(appt => {
    events.push({
      id: `appt-${appt.id}`,
      originalId: appt.id,
      date: safeDate(appt.date),
      type: 'appointment',
      status: appt.status,
      title: 'نوبت درمانی',
      description: `نوع: ${appt.type} - وضعیت: ${
        appt.status === 'COMPLETED' ? 'پایان یافته' :
        appt.status === 'NO_SHOW' ? 'عدم حضور' :
        appt.status === 'CANCELLED' ? 'لغو شده' :
        appt.status === 'ARRIVED' ? 'حضور یافته' :
        'در جریان'
      }`,
      icon: <Calendar className="w-4 h-4 text-white" />,
      color: appt.status === 'COMPLETED' ? 'bg-green-500' : appt.status === 'CANCELLED' ? 'bg-red-500' : 'bg-blue-500'
    });
  });

  patientTreatments.forEach(tr => {
    events.push({
      id: `tr-${tr.id}`,
      originalId: tr.id,
      date: safeDate(tr.date || tr.createdAt),
      type: 'treatment',
      status: tr.category,
      title: tr.title,
      toothNumber: tr.toothNumber,
      trackingCode: tr.trackingCode,
      description: canViewFinance
        ? `تعرفه: ${toPersianDigits(tr.fee.toLocaleString())} تومان`
        : 'درمان ثبت‌شده در پرونده بالینی',
      icon: <Stethoscope className="w-4 h-4 text-white" />,
      color: 'bg-teal-500'
    });
  });

  patientLabOrders.forEach(lab => {
    events.push({
      id: `lab-${lab.id}`,
      originalId: lab.id,
      date: safeDate(lab.sentDate),
      type: 'lab',
      status: lab.status,
      title: 'ارسال به لابراتوار',
      description: `${lab.labName} - نوع: ${lab.type}`,
      icon: <FileText className="w-4 h-4 text-white" />,
      color: 'bg-amber-500'
    });
  });

  patientImplants.forEach(imp => {
    const stageLabels: Record<string, string> = {
      SURGERY: 'جراحی فیکسچر',
      HEALING: 'دوره هیلینگ',
      IMPRESSION: 'قالب‌گیری',
      ABUTMENT: 'نصب اباتمنت',
      CROWN: 'روکش نهایی',
      COMPLETED: 'تکمیل شده',
    };
    events.push({
      id: `imp-${imp.id}`,
      originalId: imp.id,
      date: safeDate(imp.nextStageDate),
      type: 'implant',
      status: imp.stage,
      title: 'روند ایمپلنت',
      toothNumber: imp.toothNumber,
      description: `برند: ${imp.brand} - مرحله: ${stageLabels[imp.stage] || imp.stage}`,
      icon: <Stethoscope className="w-4 h-4 text-white" />,
      color: 'bg-purple-500'
    });
  });

  if (canViewFinance) {
    patientFinances.forEach(fin => {
      events.push({
        id: `fin-${fin.id}`,
        originalId: fin.id,
        date: safeDate(fin.date),
        type: 'finance',
        status: fin.type,
        title: fin.type === 'PAYMENT' ? 'پرداخت' : fin.type === 'DEBT' ? 'ثبت بدهی' : fin.type === 'INSTALLMENT' ? 'قسط' : 'چک',
        trackingCode: fin.trackingCode,
        description: `مبلغ: ${toPersianDigits(fin.amount.toLocaleString())} تومان - روش: ${
          fin.method === 'CASH' ? 'نقدی' :
          fin.method === 'CARD' ? 'کارت‌خوان' :
          fin.method === 'TRANSFER' ? 'کارت به کارت' :
          fin.method === 'CHEQUE' ? 'چک' : 'بیمه'
        }`,
        icon: <DollarSign className="w-4 h-4 text-white" />,
        color: fin.type === 'PAYMENT' ? 'bg-green-500' : 'bg-red-500'
      });
    });
  }

  // Sort events by date descending
  events.sort((a, b) => b.date.getTime() - a.date.getTime());

  if (events.length === 0) {
    return (
      <div className="text-center py-8 bg-gray-50 dark:bg-gray-800/50 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
        <Activity className="w-8 h-8 text-gray-300 dark:text-gray-600 mx-auto mb-2" />
        <p className="text-sm text-gray-500">هیچ رویدادی برای این بیمار ثبت نشده است.</p>
      </div>
    );
  }

  const handleAction = (type: string, id: string, action: string) => {
    triggerHaptic('success');
    if (type === 'appointment') {
      if (action === 'arrived') {
        updateAppointmentStatus(id, 'ARRIVED');
      } else if (action === 'completed') {
        updateAppointmentStatus(id, 'COMPLETED');
      } else if (action === 'cancelled') {
        updateAppointmentStatus(id, 'CANCELLED');
      }
    }
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-3xl p-5 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
      <h3 className="font-bold text-gray-900 dark:text-white mb-6 flex items-center gap-2">
        <Clock className="w-5 h-5 text-teal-600" />
        تایم‌لاین صفر تا صد روند بیمار
      </h3>
      
      <div className="relative border-r-2 border-gray-100 dark:border-gray-700 mr-4 pr-6 space-y-8">
        {events.map((event) => (
          <div key={event.id} className="relative">
            {/* Timeline dot */}
            <div className={cn(
              "absolute w-8 h-8 rounded-full flex items-center justify-center -right-[42px] top-0 shadow-sm border-2 border-white dark:border-gray-800 z-10",
              event.color
            )}>
              {event.icon}
            </div>
            
            <div className="bg-gray-50 dark:bg-gray-900/50 rounded-2xl p-4 ring-1 ring-gray-900/5 dark:ring-white/5 hover:shadow-md transition-shadow">
              <div className="flex justify-between items-start gap-2 mb-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <h4 className="font-bold text-sm text-gray-900 dark:text-white">{event.title}</h4>
                  {event.toothNumber && <PalmerToothBadge toothCode={event.toothNumber} />}
                  {event.trackingCode && (
                    <span
                      dir="ltr"
                      className="font-mono text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 select-all"
                    >
                      {event.trackingCode}
                    </span>
                  )}
                </div>
                <span className="text-xs text-gray-500 font-mono bg-white dark:bg-gray-800 px-2 py-1 rounded-md border border-gray-100 dark:border-gray-700 shrink-0" dir="ltr">
                  {safeFormatJalali(event.date)}
                </span>
              </div>
              <p className="text-xs text-gray-600 dark:text-gray-400 leading-relaxed mb-3">
                {event.description}
              </p>

              {/* Action Buttons based on state & RBAC */}
              {event.type === 'appointment' && event.status === 'BOOKED' && canManageAppointments && (
                <div className="flex gap-2 mt-3 pt-3 border-t border-gray-200 dark:border-gray-800">
                   <button 
                     onClick={() => handleAction('appointment', event.originalId, 'arrived')}
                     className="flex-1 flex items-center justify-center gap-1 bg-teal-50 dark:bg-teal-900/20 text-teal-600 hover:bg-teal-100 dark:hover:bg-teal-900/40 py-2 rounded-lg text-xs font-bold transition-colors"
                   >
                     <UserCheck className="w-3.5 h-3.5" />
                     ثبت حضور بیمار
                   </button>
                   <button 
                     onClick={() => handleAction('appointment', event.originalId, 'cancelled')}
                     className="flex items-center justify-center gap-1 bg-red-50 dark:bg-red-900/20 text-red-600 hover:bg-red-100 dark:hover:bg-red-900/40 px-3 py-2 rounded-lg text-xs font-bold transition-colors"
                   >
                     <XCircle className="w-3.5 h-3.5" />
                     لغو
                   </button>
                </div>
              )}
              {event.type === 'appointment' && event.status === 'ARRIVED' && (
                <div className="flex flex-col gap-2 mt-3 pt-3 border-t border-gray-200 dark:border-gray-800">
                   <button 
                     onClick={() => onOpenSession && onOpenSession(event.originalId)}
                     className="w-full flex items-center justify-center gap-1 bg-teal-50 dark:bg-teal-900/20 text-teal-600 hover:bg-teal-100 dark:hover:bg-teal-900/40 py-2.5 rounded-lg text-sm font-bold transition-colors"
                   >
                     <Stethoscope className="w-4 h-4" />
                     ورود به فرم درمان و کارها (دیتا کارها)
                   </button>
                   {(canManageAppointments || canViewFinance) && (
                     <div className="flex gap-2">
                       {canManageAppointments && (
                         <button 
                           onClick={() => handleAction('appointment', event.originalId, 'completed')}
                           className="flex-1 flex items-center justify-center gap-1 bg-blue-50 dark:bg-blue-900/20 text-blue-600 hover:bg-blue-100 dark:hover:bg-blue-900/40 py-2 rounded-lg text-xs font-bold transition-colors"
                         >
                           <CheckCircle className="w-3.5 h-3.5" />
                           پایان ویزیت
                         </button>
                       )}
                       {canViewFinance && (
                         <button 
                           onClick={() => setShowPaymentModal(true)}
                           className="flex-1 flex items-center justify-center gap-1 bg-green-50 dark:bg-green-900/20 text-green-600 hover:bg-green-100 dark:hover:bg-green-900/40 py-2 rounded-lg text-xs font-bold transition-colors"
                         >
                           <DollarSign className="w-3.5 h-3.5" />
                           ثبت مالی
                         </button>
                       )}
                     </div>
                   )}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {showPaymentModal && canViewFinance && (
        <PaymentModal 
          patientId={patientId}
          onClose={() => setShowPaymentModal(false)}
        />
      )}
    </div>
  );
}

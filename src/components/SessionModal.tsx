import React, { useState } from 'react';
import { X, User, Stethoscope, Beaker, Drill, CreditCard, ChevronDown, FileText } from 'lucide-react';
import { cn, triggerHaptic, toPersianDigits } from '../utils';
import { parseNumericInput } from '../utils/financeEngine';
import { useAppStore } from '../store';
import { Appointment } from '../types';
import { PrescriptionModal } from './PrescriptionModal';

interface SessionModalProps {
  appointment: Appointment;
  onClose: () => void;
}

export function SessionModal({ appointment, onClose }: SessionModalProps) {
  const { patients, addLabOrder, addFinanceTransaction } = useAppStore();
  const patient = patients.find(p => p.id === appointment.patientId);
  
  const [doctorId, setDoctorId] = useState(appointment.doctorId);
  const [notes, setNotes] = useState('');
  const [needsLab, setNeedsLab] = useState(false);
  const [needsImplant, setNeedsImplant] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [isPrescriptionModalOpen, setIsPrescriptionModalOpen] = useState(false);
  const [prescriptions, setPrescriptions] = useState<any[]>([]);
  
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSave = async () => {
    triggerHaptic('success');
    setIsSubmitting(true);
    try {
      if (needsLab) {
        await addLabOrder({
          patientId: patient!.id,
          doctorId: doctorId,
          labName: 'لابراتوار پیش‌فرض',
          type: 'FIXED',
          sentDate: new Date().toISOString(),
          expectedDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString(),
          status: 'SENT'
        });
      }

      if (paymentAmount) {
        const parsedAmount = parseNumericInput(paymentAmount);
        if (parsedAmount > 0) {
          await addFinanceTransaction({
            patientId: patient!.id,
            doctorId: doctorId,
            description: 'پرداخت ثبت‌شده در جلسه درمان',
            amount: parsedAmount,
            type: 'PAYMENT',
            method: 'CARD',
            date: new Date().toISOString(),
            status: 'COMPLETED',
          });
        }
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!patient) return null;

  return (
    <div
      data-overlay-mode="fullscreen-mobile"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
    >
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      
      <div className="bg-white dark:bg-slate-800 w-full sm:max-w-lg rounded-none sm:rounded-3xl shadow-2xl relative z-10 animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-300 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[90vh] pt-safe sm:pt-0 pb-safe sm:pb-0 flex flex-col" dir="rtl">
        
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-700/50 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-teal-50 dark:bg-teal-900/30 text-teal-600 rounded-xl flex items-center justify-center">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 dark:text-white">ثبت جلسه درمان</h2>
              <p className="text-xs text-slate-500">{patient.firstName} {patient.lastName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 bg-slate-50 hover:bg-slate-100 dark:bg-slate-700 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 overflow-y-auto space-y-6 min-h-0 flex-1">
          
          {/* Doctor Selection */}
          <div className="space-y-2">
            <label className="text-sm font-bold text-slate-700 dark:text-slate-300 block">پزشک معالج (قابل تغییر)</label>
            <div className="relative">
              <User className="w-5 h-5 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <select 
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="w-full pl-3 pr-10 py-3 bg-slate-50 dark:bg-slate-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-teal-500 appearance-none font-medium"
              >
                <option value="1">دکتر مینا مازندرانی</option>
                <option value="2">دکتر مهدی رضایی</option>
              </select>
              <ChevronDown className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            </div>
          </div>

          {/* Treatment Notes */}
          <div className="space-y-3">
            <label className="text-sm font-bold text-slate-700 dark:text-slate-300 block">ثبت دیتا کارها و شرح درمان</label>
            <div className="flex flex-wrap gap-2 mb-2">
              {['ترمیم کامپوزیت', 'عصب‌کشی', 'جرم‌گیری', 'کشیدن دندان', 'قالب‌گیری', 'مشاوره'].map(tag => (
                <button
                  key={tag}
                  onClick={() => {
                    triggerHaptic('light');
                    setNotes(prev => prev ? `${prev}\n- ${tag}` : `- ${tag}`);
                  }}
                  className="px-3 py-1.5 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-lg hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
                >
                  + {tag}
                </button>
              ))}
            </div>
            <textarea 
              rows={4}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="شرح جزئیات کارها و درمان‌های انجام شده را اینجا بنویسید..."
              className="w-full p-4 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl text-sm focus:ring-2 focus:ring-teal-500 resize-none font-mono"
            />
          </div>

          {/* Special Connections */}
          <div className="space-y-3">
            <label className="text-sm font-bold text-slate-700 dark:text-slate-300 block">اتصالات چرخه درمان</label>
            
            <label className={cn(
              "flex items-center gap-3 p-4 rounded-2xl cursor-pointer transition-all border",
              needsLab ? "bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
            )}>
              <input type="checkbox" checked={needsLab} onChange={(e) => { triggerHaptic('light'); setNeedsLab(e.target.checked); }} className="w-5 h-5 text-blue-600 rounded-md border-slate-300 focus:ring-blue-500" />
              <div className="flex items-center gap-3 flex-1">
                <div className={cn("p-2 rounded-xl", needsLab ? "bg-blue-100 text-blue-600" : "bg-slate-100 text-slate-500")}>
                  <Beaker className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">ارجاع به لابراتوار</p>
                  <p className="text-xs text-slate-500">ایجاد فرم قالب‌گیری و پیگیری ساخت</p>
                </div>
              </div>
            </label>

            <label className={cn(
              "flex items-center gap-3 p-4 rounded-2xl cursor-pointer transition-all border",
              needsImplant ? "bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
            )}>
              <input type="checkbox" checked={needsImplant} onChange={(e) => { triggerHaptic('light'); setNeedsImplant(e.target.checked); }} className="w-5 h-5 text-purple-600 rounded-md border-slate-300 focus:ring-purple-500" />
              <div className="flex items-center gap-3 flex-1">
                <div className={cn("p-2 rounded-xl", needsImplant ? "bg-purple-100 text-purple-600" : "bg-slate-100 text-slate-500")}>
                  <Drill className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">پرونده ایمپلنت</p>
                  <p className="text-xs text-slate-500">ثبت قطعات، فیکسچر و مراحل جراحی</p>
                </div>
              </div>
            </label>
            
            <div className={cn(
              "flex items-center justify-between p-4 rounded-2xl transition-all border",
              prescriptions.length > 0 ? "bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800" : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700"
            )}>
              <div className="flex items-center gap-3 flex-1">
                <div className={cn("p-2 rounded-xl", prescriptions.length > 0 ? "bg-orange-100 text-orange-600" : "bg-slate-100 text-slate-500")}>
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <p className="font-bold text-sm text-slate-900 dark:text-white">نسخه دیجیتال (الکترونیک)</p>
                  <p className="text-xs text-slate-500">
                    {prescriptions.length > 0 ? `${toPersianDigits(prescriptions.length)} قلم دارو تجویز شد` : 'ثبت و تجویز داروی جدید'}
                  </p>
                </div>
              </div>
              <button 
                onClick={() => setIsPrescriptionModalOpen(true)}
                className={cn(
                  "px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-sm",
                  prescriptions.length > 0 ? "bg-orange-600 text-white hover:bg-orange-700" : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                )}
              >
                {prescriptions.length > 0 ? 'ویرایش نسخه' : 'ثبت نسخه'}
              </button>
            </div>
          </div>

          {/* Payment Link */}
          <div className="bg-slate-50 dark:bg-slate-900 p-4 rounded-2xl space-y-4 border border-slate-100 dark:border-slate-800">
            <div className="flex items-center gap-3">
              <CreditCard className="w-5 h-5 text-slate-400" />
              <h3 className="font-bold text-sm text-slate-900 dark:text-white">ارتباط با ماژول مالی</h3>
            </div>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 text-xs font-bold">تومان</span>
              <input 
                type="text" 
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value.replace(/\D/g, ''))}
                className="w-full pr-3 pl-12 py-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500 font-mono text-left"
                placeholder="مبلغ دریافتی این جلسه..."
              />
            </div>
          </div>
          
        </div>

        {/* Footer */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-700/50 flex gap-3 bg-white dark:bg-slate-800 rounded-b-3xl shrink-0">
          <button 
            onClick={onClose}
            className="w-1/3 py-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all"
          >
            انصراف
          </button>
          <button 
            onClick={handleSave}
            disabled={isSubmitting}
            className="flex-1 py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-xl font-bold transition-all shadow-lg shadow-teal-600/20"
          >
            {isSubmitting ? 'در حال ثبت...' : 'ثبت و انتقال به مرحله بعد'}
          </button>
        </div>

      </div>
      
      {isPrescriptionModalOpen && (
        <PrescriptionModal 
          patientName={`${patient.firstName} ${patient.lastName}`}
          onClose={() => setIsPrescriptionModalOpen(false)}
          onSave={(drugs) => setPrescriptions(drugs)}
        />
      )}
    </div>
  );
}

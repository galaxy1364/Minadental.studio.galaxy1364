import React, { useState, useEffect, useMemo } from 'react';
import { X, User, Phone, FileText, Activity, AlertTriangle, ChevronRight, Calendar, UserPlus, Check, Users } from 'lucide-react';
import { useAppStore } from '../store';
import { cn, triggerHaptic, toPersianDigits, searchPatients, normalizePhone } from '../utils';

interface Props {
  onClose: () => void;
}

export function AddPatientModal({ onClose }: Props) {
  const { patients, addPatient } = useAppStore();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showConsentForm, setShowConsentForm] = useState(false);
  const [consentType, setConsentType] = useState<'GENERAL' | 'IMPLANT'>('GENERAL');

  // Auto-generate file number based on highest existing
  const getNextFileNumber = () => {
    let maxNum = 1000;
    patients.forEach(p => {
      if (p.fileNumber) {
        const num = parseInt(p.fileNumber.replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });
    return (maxNum + 1).toString();
  };

  // Form State
  const [formData, setFormData] = useState({
    fileNumber: getNextFileNumber(),
    firstName: '',
    lastName: '',
    fatherName: '',
    mobile: '',
    nationalCode: '',
    birthDate: '',
    gender: 'MALE' as 'MALE' | 'FEMALE' | 'OTHER',
    medicalHistory: '',
    allergies: '',
    diabetic: false,
    bloodPressure: false,
    bloodType: '',
    bmi: '',
    notes: '',
  });

  const duplicates = useMemo(() => {
    if (!formData.mobile && !formData.nationalCode && (!formData.firstName || !formData.lastName)) return [];
    
    // Create a query based on available identifying fields
    const queries = [];
    if (formData.mobile) queries.push(normalizePhone(formData.mobile));
    if (formData.nationalCode) queries.push(formData.nationalCode);
    if (formData.firstName && formData.lastName) queries.push(`${formData.firstName} ${formData.lastName}`);

    if (queries.length === 0) return [];

    // Search and combine, then deduplicate
    const results = new Map();
    queries.forEach(q => {
      if (q.length > 2) {
        searchPatients(patients, q).forEach(p => results.set(p.id, p));
      }
    });

    return Array.from(results.values());
  }, [patients, formData.mobile, formData.nationalCode, formData.firstName, formData.lastName]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const [overrideDuplicate, setOverrideDuplicate] = useState(false);

  const handleNext = () => {
    if (step === 1) {
      if (!formData.firstName || !formData.lastName || !formData.mobile || !formData.fatherName || !formData.nationalCode || !formData.birthDate) {
        triggerHaptic('error');
        alert('لطفا تمامی فیلدهای ستاره‌دار را پر کنید.');
        return; // Basic validation
      }
      if (duplicates.length > 0 && !overrideDuplicate) {
        triggerHaptic('warning');
        return; // Block unless user explicitly overrides
      }
    }
    triggerHaptic('light');
    setStep(s => s + 1);
  };

  const handleSubmit = async () => {
    setIsSubmitting(true);
    triggerHaptic('medium');
    await addPatient({
      fileNumber: formData.fileNumber || undefined,
      firstName: formData.firstName,
      lastName: formData.lastName,
      fatherName: formData.fatherName,
      mobile: formData.mobile,
      gender: formData.gender,
      birthDate: formData.birthDate,
      medicalHistory: formData.medicalHistory,
      allergies: formData.allergies,
      diabetic: formData.diabetic,
      bloodPressure: formData.bloodPressure,
      bloodType: formData.bloodType || undefined,
      bmi: formData.bmi ? parseFloat(formData.bmi.toString()) : undefined,
      notes: formData.notes,
      consents: showConsentForm ? [{ type: consentType, date: new Date().toISOString(), signatureValid: true }] : undefined,
    });
    triggerHaptic('success');
    setIsSubmitting(false);
    onClose();
  };

  const renderStep1 = () => (
    <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
        <User className="w-5 h-5 text-teal-600" />
        اطلاعات هویتی و پایه
      </h3>
      
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">شماره پرونده (اختیاری)</label>
          <input
            type="text"
            name="fileNumber"
            value={formData.fileNumber}
            onChange={handleChange}
            dir="ltr"
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm font-mono text-right"
            placeholder="تولید خودکار"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">کد ملی <span className="text-red-500">*</span></label>
          <input
            type="text"
            name="nationalCode"
            value={formData.nationalCode}
            onChange={handleChange}
            dir="ltr"
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm font-mono text-right"
            placeholder="الزامی"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">نام <span className="text-red-500">*</span></label>
          <input
            type="text"
            name="firstName"
            value={formData.firstName}
            onChange={handleChange}
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm"
            placeholder="مثال: علی"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">نام خانوادگی <span className="text-red-500">*</span></label>
          <input
            type="text"
            name="lastName"
            value={formData.lastName}
            onChange={handleChange}
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm"
            placeholder="مثال: رضایی"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">موبایل <span className="text-red-500">*</span></label>
        <div className="relative">
          <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <input
            type="tel"
            name="mobile"
            value={formData.mobile}
            onChange={handleChange}
            dir="ltr"
            className="w-full pl-4 pr-10 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm text-right font-mono"
            placeholder="0912..."
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">نام پدر <span className="text-red-500">*</span></label>
          <input
            type="text"
            name="fatherName"
            value={formData.fatherName}
            onChange={handleChange}
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm"
            placeholder="الزامی"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">تاریخ تولد <span className="text-red-500">*</span></label>
          <div className="relative">
            <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              name="birthDate"
              value={formData.birthDate}
              onChange={handleChange}
              dir="ltr"
              className="w-full pl-4 pr-10 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm text-right font-mono"
              placeholder="1370/01/01"
            />
          </div>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-2">جنسیت</label>
        <div className="flex gap-2">
          {['MALE', 'FEMALE'].map(g => (
            <button
              key={g}
              onClick={() => setFormData(prev => ({ ...prev, gender: g as any }))}
              className={cn(
                "flex-1 py-2 rounded-xl text-sm font-bold transition-all border",
                formData.gender === g 
                  ? "bg-teal-50 dark:bg-teal-900/30 text-teal-600 border-teal-600" 
                  : "bg-white dark:bg-gray-800 text-gray-500 border-gray-200 dark:border-gray-700"
              )}
            >
              {g === 'MALE' ? 'مرد' : 'زن'}
            </button>
          ))}
        </div>
      </div>

      {duplicates.length > 0 && (
        <div className="mt-6 bg-orange-50 dark:bg-orange-900/20 p-4 rounded-xl border border-orange-200 dark:border-orange-800/50">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-600 dark:text-orange-400 mt-0.5 shrink-0" />
            <div className="flex-1">
              <h4 className="text-sm font-bold text-orange-800 dark:text-orange-300 mb-2">
                احتمال پرونده تکراری ({duplicates.length} مورد یافت شد)
              </h4>
              <p className="text-xs text-orange-700 dark:text-orange-400 mb-3 leading-relaxed">
                بیمارانی با اطلاعات مشابه در سیستم یافت شدند. لطفاً بررسی کنید که آیا این بیمار قبلاً ثبت‌نام کرده است یا خیر.
              </p>
              
              <div className="space-y-2 mb-4">
                {duplicates.slice(0, 3).map(dup => (
                  <div key={dup.id} className="flex items-center justify-between bg-white dark:bg-gray-800 p-2.5 rounded-lg border border-orange-100 dark:border-orange-800/30">
                    <div>
                      <div className="text-sm font-bold text-gray-900 dark:text-white">
                        {dup.firstName} {dup.lastName}
                      </div>
                      <div className="text-xs text-gray-500 font-mono mt-0.5">
                        {toPersianDigits(dup.mobile)} • {dup.fileNumber}
                      </div>
                    </div>
                    <button 
                      onClick={() => {
                        // In a real flow, this would redirect or set active patient
                        alert(`هدایت به پرونده: ${dup.firstName} ${dup.lastName}`);
                        onClose();
                      }}
                      className="px-3 py-1.5 text-xs font-bold text-orange-700 bg-orange-100 hover:bg-orange-200 dark:bg-orange-900/50 dark:hover:bg-orange-800 dark:text-orange-300 rounded-lg transition-colors"
                    >
                      مشاهده پرونده
                    </button>
                  </div>
                ))}
                {duplicates.length > 3 && (
                  <div className="text-xs text-orange-600 text-center mt-2 font-medium">
                    + {duplicates.length - 3} مورد دیگر
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input 
                  type="checkbox"
                  checked={overrideDuplicate}
                  onChange={e => setOverrideDuplicate(e.target.checked)}
                  className="w-4 h-4 text-orange-600 rounded border-orange-300 focus:ring-orange-500"
                />
                <span className="text-xs font-bold text-orange-800 dark:text-orange-300">
                  اطمینان دارم این یک بیمار جدید است، ادامه بده
                </span>
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderStep2 = () => (
    <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
        <Activity className="w-5 h-5 text-teal-600" />
        سابقه پزشکی و آلرژی
      </h3>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">گروه خونی</label>
          <select
            name="bloodType"
            value={formData.bloodType}
            onChange={handleChange}
            dir="ltr"
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm font-mono text-center"
          >
            <option value="">نامشخص</option>
            <option value="A+">A+</option>
            <option value="A-">A-</option>
            <option value="B+">B+</option>
            <option value="B-">B-</option>
            <option value="AB+">AB+</option>
            <option value="AB-">AB-</option>
            <option value="O+">O+</option>
            <option value="O-">O-</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">BMI (شاخص توده بدنی)</label>
          <input
            type="number"
            name="bmi"
            value={formData.bmi}
            onChange={handleChange}
            dir="ltr"
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm font-mono text-center"
            placeholder="مثال: 24.5"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 dark:border-gray-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
          <input 
            type="checkbox" 
            name="diabetic"
            checked={formData.diabetic}
            onChange={(e) => setFormData(prev => ({ ...prev, diabetic: e.target.checked }))}
            className="w-4 h-4 text-teal-600 rounded border-gray-300"
          />
          <span className="text-sm font-bold text-gray-700 dark:text-gray-300">دیابت دارد</span>
        </label>
        
        <label className="flex items-center gap-3 p-3 rounded-xl border border-gray-200 dark:border-gray-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors">
          <input 
            type="checkbox"
            name="bloodPressure"
            checked={formData.bloodPressure}
            onChange={(e) => setFormData(prev => ({ ...prev, bloodPressure: e.target.checked }))}
            className="w-4 h-4 text-teal-600 rounded border-gray-300"
          />
          <span className="text-sm font-bold text-gray-700 dark:text-gray-300">فشار خون دارد</span>
        </label>
      </div>

      <div>
        <label className="block text-xs font-bold text-red-600 dark:text-red-400 mb-1 flex items-center gap-1">
          <AlertTriangle className="w-4 h-4" />
          حساسیت‌های دارویی و آلرژی
        </label>
        <textarea
          name="allergies"
          value={formData.allergies}
          onChange={handleChange}
          rows={3}
          className="w-full px-4 py-3 bg-red-50/50 dark:bg-red-900/10 border-none ring-1 ring-red-200 dark:ring-red-900/50 rounded-xl focus:ring-2 focus:ring-red-500 transition-all text-sm"
          placeholder="در صورت عدم وجود حساسیت خالی بگذارید..."
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
          بیماری‌های زمینه‌ای / داروهای مصرفی
        </label>
        <textarea
          name="medicalHistory"
          value={formData.medicalHistory}
          onChange={handleChange}
          rows={4}
          className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm"
          placeholder="دیابت، فشار خون، بیماری قلبی، داروهای رقیق‌کننده خون و..."
        />
      </div>
      
      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
          یادداشت پذیرش
        </label>
        <textarea
          name="notes"
          value={formData.notes}
          onChange={handleChange}
          rows={2}
          className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-teal-600 transition-all text-sm"
          placeholder="توضیحات تکمیلی..."
        />
      </div>
    </div>
  );

  const renderStep3 = () => (
    <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
        <FileText className="w-5 h-5 text-teal-600" />
        پیش‌نمایش و تایید نهایی
      </h3>
      
      <div className="bg-teal-50/50 dark:bg-teal-900/10 p-4 rounded-2xl ring-1 ring-teal-100 dark:ring-teal-900/50 space-y-3">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500 block mb-1 text-xs">نام و نام خانوادگی</span>
            <span className="font-bold text-gray-900 dark:text-white">{formData.firstName} {formData.lastName}</span>
          </div>
          <div>
            <span className="text-gray-500 block mb-1 text-xs">موبایل</span>
            <span className="font-bold text-gray-900 dark:text-white font-mono" dir="ltr">{toPersianDigits(formData.mobile)}</span>
          </div>
          <div>
            <span className="text-gray-500 block mb-1 text-xs">جنسیت</span>
            <span className="font-bold text-gray-900 dark:text-white">{formData.gender === 'MALE' ? 'مرد' : 'زن'}</span>
          </div>
          {formData.birthDate && (
            <div>
              <span className="text-gray-500 block mb-1 text-xs">تاریخ تولد</span>
              <span className="font-bold text-gray-900 dark:text-white font-mono">{toPersianDigits(formData.birthDate)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="mt-6 border-t border-gray-100 dark:border-gray-800 pt-4">
        <label className="flex items-center gap-3 cursor-pointer group mb-4">
          <div className={cn(
            "w-5 h-5 rounded border flex items-center justify-center transition-colors",
            showConsentForm ? "bg-teal-600 border-teal-600 text-white" : "border-gray-300 dark:border-gray-600 group-hover:border-teal-500"
          )}>
            {showConsentForm && <Check className="w-3.5 h-3.5" />}
          </div>
          <span className="text-sm font-bold text-gray-900 dark:text-white">تکمیل فرم رضایت‌نامه (اختیاری)</span>
          <input type="checkbox" className="hidden" checked={showConsentForm} onChange={(e) => setShowConsentForm(e.target.checked)} />
        </label>
        
        {showConsentForm && (
          <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
            <div className="flex gap-2 mb-4">
              <button 
                onClick={() => setConsentType('GENERAL')} 
                className={cn("flex-1 py-2 text-xs font-bold rounded-lg border transition-colors", consentType === 'GENERAL' ? "bg-teal-50 dark:bg-teal-900/30 border-teal-600 text-teal-600" : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500")}
              >
                درمان عمومی
              </button>
              <button 
                onClick={() => setConsentType('IMPLANT')} 
                className={cn("flex-1 py-2 text-xs font-bold rounded-lg border transition-colors", consentType === 'IMPLANT' ? "bg-teal-50 dark:bg-teal-900/30 border-teal-600 text-teal-600" : "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500")}
              >
                ایمپلنت
              </button>
            </div>
            
            <div className="h-32 overflow-y-auto p-3 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 text-xs text-gray-600 dark:text-gray-400 leading-relaxed text-justify mb-4">
              {consentType === 'GENERAL' ? 
                "اینجانب با آگاهی کامل از مراحل درمان عمومی، ترمیم، کشیدن دندان و سایر موارد مرتبط، رضایت خود را جهت انجام مراحل درمانی اعلام می‌دارم و مسئولیت عواقب ناشی از عدم رعایت دستورات پزشک را می‌پذیرم." :
                "اینجانب با آگاهی کامل از مراحل جراحی ایمپلنت، عوارض احتمالی نظیر تورم، خونریزی، درد و احتمال عدم جوش خوردن فیکسچر (پس زدن ایمپلنت) رضایت کامل خود را برای انجام جراحی اعلام می‌دارم."
              }
            </div>
            
            <div className="flex justify-between items-end gap-4">
              <div className="flex-1">
                <p className="text-[10px] font-bold text-gray-500 mb-2">امضای دیجیتال (با انگشت/قلم):</p>
                <div className="h-24 bg-white dark:bg-gray-800 rounded-xl border border-dashed border-gray-300 dark:border-gray-600 flex items-center justify-center text-gray-400 cursor-crosshair">
                  <span className="text-xs">محل امضا</span>
                </div>
              </div>
              <div className="w-20 shrink-0 flex flex-col items-center">
                <div className="w-16 h-20 bg-white dark:bg-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 flex flex-col items-center justify-center text-gray-400 shadow-sm gap-2">
                  <span className="text-[10px] font-bold">اثر انگشت</span>
                  <div className="w-8 h-8 rounded-full border border-dashed border-gray-300"></div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {(formData.allergies || formData.medicalHistory) && (
        <div className="bg-red-50/50 dark:bg-red-900/10 p-4 rounded-2xl ring-1 ring-red-100 dark:ring-red-900/50 space-y-3">
          {formData.allergies && (
            <div>
              <span className="text-red-500 block mb-1 text-xs font-bold">حساسیت‌ها</span>
              <span className="font-medium text-red-700 dark:text-red-400 text-sm">{formData.allergies}</span>
            </div>
          )}
          {formData.medicalHistory && (
            <div>
              <span className="text-gray-500 block mb-1 text-xs font-bold">سوابق پزشکی</span>
              <span className="font-medium text-gray-700 dark:text-gray-300 text-sm">
                {typeof formData.medicalHistory === 'string' ? formData.medicalHistory : JSON.stringify(formData.medicalHistory)}
              </span>
            </div>
          )}
        </div>
      )}
      
      <p className="text-xs text-gray-500 text-center mt-6">
        لطفاً اطلاعات فوق را با دقت بررسی نمایید. پس از تایید، پرونده ایجاد خواهد شد.
      </p>
    </div>
  );

  return (
    <div className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/60 backdrop-blur-sm" dir="rtl">
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl flex flex-col h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[90vh] animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 overflow-hidden">
        
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-teal-100 dark:bg-teal-900/50 flex items-center justify-center text-teal-600">
              <UserPlus className="w-4 h-4" />
            </div>
            <h2 className="font-bold text-lg text-gray-900 dark:text-white">تشکیل پرونده جدید</h2>
          </div>
          <button onClick={onClose} className="p-2 bg-gray-50 dark:bg-gray-800 rounded-full hover:bg-gray-100 text-gray-500 transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="px-6 pt-4 shrink-0">
          <div className="flex gap-2">
            {[1, 2, 3].map(i => (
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
            
            {step < 3 ? (
              <button
                onClick={handleNext}
                disabled={!formData.firstName || !formData.lastName || !formData.mobile || !formData.nationalCode || !formData.fatherName || !formData.birthDate}
                className="flex-1 flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white py-3 rounded-xl font-bold transition-all"
              >
                مرحله بعد
                <ChevronRight className="w-5 h-5 rotate-180" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-l from-teal-500 to-teal-700 hover:from-teal-600 hover:to-teal-800 disabled:opacity-50 text-white py-3 rounded-xl font-bold transition-all shadow-lg shadow-teal-600/20"
              >
                {isSubmitting ? 'در حال ثبت...' : 'تایید نهایی و ثبت'}
              </button>
            )}
          </div>
        </div>

      </div>
    </div>
  );
}

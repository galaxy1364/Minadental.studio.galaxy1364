import React, { useState, useMemo } from 'react';
import {
  X,
  User,
  Phone,
  FileText,
  Activity,
  AlertTriangle,
  ChevronRight,
  Calendar,
  UserPlus,
  Check,
  Mic,
  Sparkles,
  MapPin,
  Shield,
  Tag,
} from 'lucide-react';
import { useAppStore } from '../store';
import { cn, triggerHaptic, toPersianDigits, toEnglishDigits, searchPatients, normalizePhone } from '../utils';
import { validateIranianNationalId, calculateJalaliAge } from '../utils/palmer';
import { parsePersianPatientVoiceTranscript, startPersianSpeechRecognition } from '../utils/voiceIntakeParser';
import { SignaturePad } from './SignaturePad';

interface Props {
  onClose: () => void;
  onSelectExistingPatient?: (patientId: string) => void;
}

const BASIC_INSURANCES = [
  'آزاد (بدون بیمه پایه)',
  'بیمه تأمین اجتماعی',
  'بیمه سلامت ایران',
  'بیمه نیروهای مسلح',
  'بیمه خدمات درمانی',
];

const SUGGESTED_TAGS = ['VIP', 'ایمپلنت', 'ارتودنسی', 'اطفال', 'همکار', 'اولویت پیگیری'];
const REFERRAL_SOURCES = ['مراجعه حضوری', 'اینستاگرام', 'گوگل مپ', 'معرفی بیمار قبلی', 'بیمه طرف قرارداد', 'سایر'];

export function AddPatientModal({ onClose, onSelectExistingPatient }: Props) {
  const { patients, insurances, addPatient } = useAppStore();
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [stepError, setStepError] = useState<string | null>(null);
  const [showConsentForm, setShowConsentForm] = useState(false);
  const [consentType, setConsentType] = useState<'GENERAL' | 'IMPLANT'>('GENERAL');
  const [consentSignature, setConsentSignature] = useState('');

  const getNextFileNumber = () => {
    let maxNum = 1000;
    patients.forEach((p) => {
      if (p.fileNumber) {
        const num = parseInt(toEnglishDigits(p.fileNumber).replace(/\D/g, ''), 10);
        if (!isNaN(num) && num > maxNum) maxNum = num;
      }
    });
    return `MD-${maxNum + 1}`;
  };

  const [formData, setFormData] = useState({
    fileNumber: getNextFileNumber(),
    firstName: '',
    lastName: '',
    fatherName: '',
    mobile: '',
    secondaryPhone: '',
    nationalCode: '',
    address: '',
    medications: '',
    birthDate: '',
    gender: 'MALE' as 'MALE' | 'FEMALE' | 'OTHER',
    medicalHistory: '',
    allergies: '',
    diabetic: false,
    bloodPressure: false,
    anticoagulant: false,
    pregnantOrNursing: false,
    cardiacProphylaxis: false,
    infectiousRisk: false,
    bisphosphonate: false,
    bloodType: '',
    bmi: '',
    notes: '',
    basicInsuranceName: '',
    insuranceId: '',
    insurancePolicyNumber: '',
    insuranceReferralCode: '',
    referralSource: '',
    patientTags: [] as string[],
  });

  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [isListeningVoice, setIsListeningVoice] = useState(false);
  const [voiceStatusMsg, setVoiceStatusMsg] = useState<string | null>(null);

  const jalaliAge = useMemo(() => calculateJalaliAge(formData.birthDate), [formData.birthDate]);
  const isNationalIdInvalid =
    formData.nationalCode.trim().length > 0 && !validateIranianNationalId(formData.nationalCode);
  const isMobileInvalid =
    formData.mobile.trim().length > 0 && normalizePhone(formData.mobile) === null;

  const applyVoiceTranscript = (rawText: string) => {
    const parsed = parsePersianPatientVoiceTranscript(rawText);
    setFormData((prev) => ({
      ...prev,
      fileNumber: parsed.fileNumber || prev.fileNumber,
      firstName: parsed.firstName || prev.firstName,
      lastName: parsed.lastName || prev.lastName,
      nationalCode: parsed.nationalId || prev.nationalCode,
      mobile: parsed.mobile || prev.mobile,
      secondaryPhone: parsed.secondaryPhone || prev.secondaryPhone,
      address: parsed.address || prev.address,
      medications: parsed.medications || prev.medications,
      allergies: parsed.allergies || prev.allergies,
      medicalHistory: parsed.medicalHistory || prev.medicalHistory,
      notes: parsed.notes || prev.notes,
      diabetic: parsed.diabetic !== undefined ? parsed.diabetic : prev.diabetic,
      bloodPressure: parsed.bloodPressure !== undefined ? parsed.bloodPressure : prev.bloodPressure,
    }));
    setVoiceStatusMsg('اطلاعات صوتی با هوش مصنوعی استخراج و در فرم قرار گرفت.');
  };

  const handleVoiceCapture = (targetField?: 'address' | 'full') => {
    triggerHaptic('light');
    setIsListeningVoice(true);
    setVoiceStatusMsg('در حال گوش دادن به صدای شما (فارسی)...');
    startPersianSpeechRecognition({
      onResult: (spoken) => {
        if (targetField === 'address') {
          const parsed = parsePersianPatientVoiceTranscript(spoken);
          setFormData((prev) => ({ ...prev, address: parsed.address || spoken }));
          setVoiceStatusMsg('آدرس صوتی با موفقیت درج شد.');
        } else {
          setVoiceTranscript(spoken);
          applyVoiceTranscript(spoken);
        }
      },
      onError: (msg) => setVoiceStatusMsg(msg),
      onEnd: () => setIsListeningVoice(false),
    });
  };

  const duplicates = useMemo(() => {
    if (!formData.mobile && !formData.nationalCode && (!formData.firstName || !formData.lastName)) return [];

    const queries = [];
    const normMob = normalizePhone(formData.mobile);
    if (normMob) queries.push(normMob);
    if (formData.nationalCode) queries.push(formData.nationalCode);
    if (formData.firstName && formData.lastName) queries.push(`${formData.firstName} ${formData.lastName}`);

    if (queries.length === 0) return [];

    const results = new Map();
    queries.forEach((q) => {
      if (q.length > 2) {
        searchPatients(patients, q).forEach((p) => results.set(p.id, p));
      }
    });

    return Array.from(results.values());
  }, [patients, formData.mobile, formData.nationalCode, formData.firstName, formData.lastName]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const toggleTag = (tag: string) => {
    triggerHaptic('light');
    setFormData((prev) => ({
      ...prev,
      patientTags: prev.patientTags.includes(tag)
        ? prev.patientTags.filter((t) => t !== tag)
        : [...prev.patientTags, tag],
    }));
  };

  const [overrideDuplicate, setOverrideDuplicate] = useState(false);

  const handleNext = () => {
    setStepError(null);
    if (step === 1) {
      if (
        !formData.firstName.trim() ||
        !formData.lastName.trim() ||
        !formData.mobile.trim() ||
        !formData.nationalCode.trim()
      ) {
        triggerHaptic('error');
        setStepError('لطفاً نام، نام خانوادگی، موبایل و کد ملی بیمار را کامل وارد کنید.');
        return;
      }
      if (normalizePhone(formData.mobile) === null) {
        triggerHaptic('error');
        setStepError('شماره موبایل واردشده معتبر نیست (فرمت صحیح مانند ۰۹۱۲۳۴۵۶۷۸۹).');
        return;
      }
      if (!validateIranianNationalId(formData.nationalCode)) {
        triggerHaptic('error');
        setStepError('کد ملی ۱۰ رقمی معتبر نیست و با رقم کنترل استاندارد ایران هم‌خوانی ندارد.');
        return;
      }
      if (duplicates.length > 0 && !overrideDuplicate) {
        triggerHaptic('warning');
        setStepError('پرونده مشابه یافت شد؛ برای ثبت بیمار جدید تیک تأیید را فعال کنید.');
        return;
      }
    }
    triggerHaptic('light');
    setStep((s) => s + 1);
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    triggerHaptic('medium');
    try {
      const parsedBmi = formData.bmi ? parseFloat(formData.bmi.toString()) : NaN;
      const safeBmi = Number.isFinite(parsedBmi) && parsedBmi > 0 && parsedBmi < 100 ? parsedBmi : undefined;
      await addPatient({
        fileNumber: formData.fileNumber.trim() || undefined,
        nationalId: formData.nationalCode.trim() || undefined,
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        fatherName: formData.fatherName.trim() || undefined,
        mobile: normalizePhone(formData.mobile) || formData.mobile.trim(),
        secondaryPhone: formData.secondaryPhone.trim() || undefined,
        address: formData.address.trim() || undefined,
        medications: formData.medications.trim() || undefined,
        gender: formData.gender,
        birthDate: formData.birthDate.trim() || undefined,
        medicalHistory: formData.medicalHistory.trim() || undefined,
        allergies: formData.allergies.trim() || undefined,
        diabetic: formData.diabetic,
        bloodPressure: formData.bloodPressure,
        anticoagulant: formData.anticoagulant,
        pregnantOrNursing: formData.pregnantOrNursing,
        cardiacProphylaxis: formData.cardiacProphylaxis,
        infectiousRisk: formData.infectiousRisk,
        bisphosphonate: formData.bisphosphonate,
        bloodType: formData.bloodType || undefined,
        bmi: safeBmi,
        notes: formData.notes.trim() || undefined,
        basicInsuranceName: formData.basicInsuranceName.trim() || undefined,
        insuranceId: formData.insuranceId || undefined,
        insurancePolicyNumber: formData.insurancePolicyNumber.trim() || undefined,
        insuranceReferralCode: formData.insuranceReferralCode.trim() || undefined,
        referralSource: formData.referralSource || undefined,
        patientTags: formData.patientTags.length > 0 ? formData.patientTags : undefined,
        consents: showConsentForm
          ? [
              {
                type: consentType,
                date: new Date().toISOString(),
                signatureValid: Boolean(consentSignature),
                signatureDataUrl: consentSignature || undefined,
              },
            ]
          : undefined,
      });
      triggerHaptic('success');
      onClose();
    } catch (err) {
      triggerHaptic('error');
      setStepError(err instanceof Error ? err.message : 'خطا در ثبت پرونده بیمار');
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderStep1 = () => (
    <div className="space-y-3.5 animate-in fade-in slide-in-from-left-4 duration-300">
      <h3 className="text-base font-bold text-gray-900 dark:text-white flex items-center gap-2">
        <User className="w-5 h-5 text-indigo-600" />
        اطلاعات هویتی، تماس، بیمه و آدرس بیمار
      </h3>

      {/* AI Voice Smart Auto-Fill Bar */}
      <div
        data-testid="add-patient-ai-voice-box"
        className="p-3 rounded-2xl bg-gradient-to-l from-indigo-50 via-sky-50 to-teal-50 dark:from-indigo-950/40 dark:via-sky-950/30 dark:to-teal-950/30 border border-indigo-200/80 dark:border-indigo-800/60 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-black text-indigo-900 dark:text-indigo-200 flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
            تکمیل صوتی هوشمند پرونده با هوش مصنوعی
          </span>
          <button
            type="button"
            onClick={() => handleVoiceCapture('full')}
            className={cn(
              'px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all',
              isListeningVoice ? 'bg-rose-600 text-white animate-pulse' : 'bg-indigo-600 hover:bg-indigo-700 text-white'
            )}
          >
            <Mic className="w-3.5 h-3.5" />
            {isListeningVoice ? 'در حال ضبط...' : 'ضبط وویس'}
          </button>
        </div>
        <div className="flex gap-1.5">
          <input
            value={voiceTranscript}
            onChange={(e) => setVoiceTranscript(e.target.value)}
            placeholder="بگویید یا بنویسید: بیمار ... کد ملی ... موبایل ... شماره دوم ... آدرس ... دارو ..."
            className="flex-1 px-2.5 py-1.5 rounded-xl bg-white dark:bg-gray-800 border border-indigo-200 dark:border-indigo-800 text-xs"
          />
          <button
            type="button"
            onClick={() => {
              triggerHaptic('success');
              applyVoiceTranscript(voiceTranscript);
            }}
            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold shrink-0"
          >
            اعمال هوشمند
          </button>
        </div>
        {voiceStatusMsg && <p className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300">{voiceStatusMsg}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">شماره پرونده</label>
          <input
            type="text"
            name="fileNumber"
            value={formData.fileNumber}
            onChange={handleChange}
            dir="ltr"
            className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm font-mono text-right"
            placeholder="MD-1001"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            کد ملی <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="nationalCode"
            value={formData.nationalCode}
            onChange={handleChange}
            dir="ltr"
            className={cn(
              'w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 rounded-xl focus:ring-2 transition-all text-sm font-mono text-right',
              isNationalIdInvalid
                ? 'ring-rose-400 focus:ring-rose-500'
                : 'ring-gray-200 dark:ring-gray-700 focus:ring-indigo-600'
            )}
            placeholder="۱۰ رقمی"
          />
          {isNationalIdInvalid && (
            <p className="text-[10px] font-bold text-rose-600 mt-1">
              کد ملی واردشده با رقم کنترل استاندارد ایران هم‌خوانی ندارد.
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            نام <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="firstName"
            value={formData.firstName}
            onChange={handleChange}
            className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm"
            placeholder="مثال: علی"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            نام خانوادگی <span className="text-red-500">*</span>
          </label>
          <input
            type="text"
            name="lastName"
            value={formData.lastName}
            onChange={handleChange}
            className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm"
            placeholder="مثال: رضایی"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            موبایل اصلی <span className="text-red-500">*</span>
          </label>
          <div className="relative">
            <Phone className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="tel"
              name="mobile"
              value={formData.mobile}
              onChange={handleChange}
              dir="ltr"
              className={cn(
                'w-full pl-3 pr-9 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 rounded-xl focus:ring-2 transition-all text-sm text-right font-mono',
                isMobileInvalid
                  ? 'ring-rose-400 focus:ring-rose-500'
                  : 'ring-gray-200 dark:ring-gray-700 focus:ring-indigo-600'
              )}
              placeholder="0912..."
            />
          </div>
          {isMobileInvalid && (
            <p data-testid="add-patient-mobile-error" className="text-[10px] font-bold text-rose-600 mt-1">
              فرمت موبایل ایران معتبر نیست.
            </p>
          )}
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
            شماره تماس دوم / اضطراری
          </label>
          <input
            type="tel"
            name="secondaryPhone"
            data-testid="add-patient-input-secondaryPhone"
            value={formData.secondaryPhone}
            onChange={handleChange}
            dir="ltr"
            className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm text-right font-mono"
            placeholder="021... یا همراه دوم"
          />
        </div>
      </div>

      {/* Full Address with Direct Voice Dictation */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <label className="text-xs font-bold text-gray-700 dark:text-gray-300 flex items-center gap-1">
            <MapPin className="w-3.5 h-3.5 text-indigo-600" /> آدرس کامل محل سکونت
          </label>
          <button
            type="button"
            data-testid="add-patient-voice-address-btn"
            onClick={() => handleVoiceCapture('address')}
            className="px-2 py-0.5 rounded-lg bg-indigo-50 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold flex items-center gap-1 hover:bg-indigo-100"
          >
            <Mic className="w-3 h-3" /> تکمیل آدرس با وویس
          </button>
        </div>
        <textarea
          name="address"
          data-testid="add-patient-input-address"
          rows={2}
          value={formData.address}
          onChange={handleChange}
          placeholder="شهر، منطقه، خیابان، کوچه، پلاک، واحد..."
          className="w-full px-3.5 py-2 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-xs"
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">نام پدر</label>
          <input
            type="text"
            name="fatherName"
            value={formData.fatherName}
            onChange={handleChange}
            className="w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm"
            placeholder="اختیاری"
          />
        </div>
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">تاریخ تولد (شمسی)</label>
          <div className="relative">
            <Calendar className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              name="birthDate"
              value={formData.birthDate}
              onChange={handleChange}
              dir="ltr"
              className="w-full pl-3 pr-9 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm text-right font-mono"
              placeholder="1370/01/01"
            />
          </div>
          {jalaliAge && (
            <p className={cn('text-[10px] font-bold mt-1', jalaliAge.isPediatric ? 'text-amber-600' : 'text-indigo-600')}>
              سن محاسبه‌شده: {jalaliAge.label}
            </p>
          )}
        </div>
      </div>

      {/* Dual Insurance & Referral */}
      <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/60 space-y-2.5">
        <p className="text-[11px] font-black text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
          <Shield className="w-3.5 h-3.5 text-indigo-600" />
          بیمه پایه، بیمه تکمیلی و معرف بیمار
        </p>
        <div className="grid grid-cols-2 gap-2.5">
          <div>
            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">بیمه پایه</label>
            <input
              type="text"
              list="add-patient-basic-insurances"
              name="basicInsuranceName"
              value={formData.basicInsuranceName}
              onChange={handleChange}
              placeholder="تأمین اجتماعی / سلامت / آزاد"
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            />
            <datalist id="add-patient-basic-insurances">
              {BASIC_INSURANCES.map((b) => (
                <option key={b} value={b} />
              ))}
            </datalist>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 mb-1">بیمه تکمیلی</label>
            <select
              name="insuranceId"
              value={formData.insuranceId}
              onChange={handleChange}
              className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
            >
              <option value="">ندارد / آزاد</option>
              {insurances.map((ins) => (
                <option key={ins.id} value={ins.id}>
                  {ins.name} ({toPersianDigits(ins.coveragePercent)}٪)
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <input
            type="text"
            name="insurancePolicyNumber"
            value={formData.insurancePolicyNumber}
            onChange={handleChange}
            dir="ltr"
            placeholder="شماره بیمه‌نامه"
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-right"
          />
          <input
            type="text"
            name="insuranceReferralCode"
            value={formData.insuranceReferralCode}
            onChange={handleChange}
            dir="ltr"
            placeholder="کد معرفی‌نامه"
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-mono text-right"
          />
          <select
            name="referralSource"
            value={formData.referralSource}
            onChange={handleChange}
            className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] font-bold"
          >
            <option value="">نحوه آشنایی...</option>
            {REFERRAL_SOURCES.map((r) => (
              <option key={r} value={r}>
                {r}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5">جنسیت</label>
        <div className="flex gap-2">
          {['MALE', 'FEMALE'].map((g) => (
            <button
              type="button"
              key={g}
              onClick={() => setFormData((prev) => ({ ...prev, gender: g as any }))}
              className={cn(
                'flex-1 py-2 rounded-xl text-sm font-bold transition-all border',
                formData.gender === g
                  ? 'bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 border-indigo-600'
                  : 'bg-white dark:bg-gray-800 text-gray-500 border-gray-200 dark:border-gray-700'
              )}
            >
              {g === 'MALE' ? 'مرد' : 'زن'}
            </button>
          ))}
        </div>
      </div>

      {duplicates.length > 0 && (
        <div className="mt-4 bg-orange-50 dark:bg-orange-900/20 p-4 rounded-xl border border-orange-200 dark:border-orange-800/50">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-orange-600 dark:text-orange-400 mt-0.5 shrink-0" />
            <div className="flex-1">
              <h4 className="text-sm font-bold text-orange-800 dark:text-orange-300 mb-2">
                احتمال پرونده تکراری ({toPersianDigits(duplicates.length)} مورد یافت شد)
              </h4>
              <p className="text-xs text-orange-700 dark:text-orange-400 mb-3 leading-relaxed">
                بیمارانی با اطلاعات مشابه در سیستم یافت شدند. لطفاً بررسی کنید که آیا این بیمار قبلاً ثبت‌نام کرده است یا خیر.
              </p>

              <div className="space-y-2 mb-4">
                {duplicates.slice(0, 3).map((dup) => (
                  <div
                    key={dup.id}
                    className="flex items-center justify-between bg-white dark:bg-gray-800 p-2.5 rounded-lg border border-orange-100 dark:border-orange-800/30"
                  >
                    <div>
                      <div className="text-sm font-bold text-gray-900 dark:text-white">
                        {dup.firstName} {dup.lastName}
                      </div>
                      <div className="text-xs text-gray-500 font-mono mt-0.5">
                        {toPersianDigits(dup.mobile)} • {dup.fileNumber}
                      </div>
                    </div>
                    <button
                      type="button"
                      data-testid={`add-patient-open-duplicate-${dup.id}`}
                      onClick={() => {
                        if (onSelectExistingPatient) {
                          onSelectExistingPatient(dup.id);
                        } else {
                          onClose();
                        }
                      }}
                      className="px-3 py-1.5 text-xs font-bold text-orange-700 bg-orange-100 hover:bg-orange-200 dark:bg-orange-900/50 dark:hover:bg-orange-800 dark:text-orange-300 rounded-lg transition-colors"
                    >
                      مشاهده پرونده
                    </button>
                  </div>
                ))}
              </div>

              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={overrideDuplicate}
                  onChange={(e) => setOverrideDuplicate(e.target.checked)}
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
        <Activity className="w-5 h-5 text-indigo-600" />
        چک‌لیست ایمنی پزشکی، داروها و برچسب‌های بیمار
      </h3>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">گروه خونی</label>
          <select
            name="bloodType"
            value={formData.bloodType}
            onChange={handleChange}
            dir="ltr"
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm font-mono text-center"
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
            className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm font-mono text-center"
            placeholder="مثال: 24.5"
          />
        </div>
      </div>

      {/* Expanded 7-Item Clinical Safety Checklist */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {[
          { key: 'diabetic', label: 'دیابت دارد' },
          { key: 'bloodPressure', label: 'فشار خون بالا دارد' },
          { key: 'anticoagulant', label: 'مصرف رقیق‌کننده خون (وارفارین/آسپرین)' },
          { key: 'pregnantOrNursing', label: 'بارداری / شیردهی' },
          { key: 'cardiacProphylaxis', label: 'قلبی / نیازمند پروفیلاکسی آنتی‌بیوتیک' },
          { key: 'infectiousRisk', label: 'احتیاط بیماری‌های عفونی (هپاتیت/HIV)' },
          { key: 'bisphosphonate', label: 'مصرف بیس‌فسفونات / پوکی استخوان' },
        ].map((item) => (
          <label
            key={item.key}
            className="flex items-center gap-2.5 p-2.5 rounded-xl border border-gray-200 dark:border-gray-700 cursor-pointer hover:bg-gray-50 dark:hover:bg-gray-800 transition-colors"
          >
            <input
              type="checkbox"
              checked={Boolean((formData as any)[item.key])}
              onChange={(e) => setFormData((prev) => ({ ...prev, [item.key]: e.target.checked }))}
              className="w-4 h-4 text-indigo-600 rounded border-gray-300"
            />
            <span className="text-xs font-bold text-gray-700 dark:text-gray-300">{item.label}</span>
          </label>
        ))}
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
          rows={2}
          className="w-full px-4 py-3 bg-red-50/50 dark:bg-red-900/10 border-none ring-1 ring-red-200 dark:ring-red-900/50 rounded-xl focus:ring-2 focus:ring-red-500 transition-all text-sm"
          placeholder="در صورت عدم وجود حساسیت خالی بگذارید..."
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
          داروهای مصرفی فعلی
        </label>
        <input
          type="text"
          name="medications"
          data-testid="add-patient-input-medications"
          value={formData.medications}
          onChange={handleChange}
          className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm"
          placeholder="مثال: متفورمین، آسپرین، لوزارتان، وارفارین..."
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
          بیماری‌های زمینه‌ای و سوابق پزشکی
        </label>
        <textarea
          name="medicalHistory"
          value={formData.medicalHistory}
          onChange={handleChange}
          rows={2}
          className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm"
          placeholder="دیابت، فشار خون، بیماری قلبی، تیروئید و..."
        />
      </div>

      {/* Patient Classification Tags */}
      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1.5 flex items-center gap-1">
          <Tag className="w-3.5 h-3.5 text-indigo-600" /> برچسب‌های دسته‌بندی بیمار
        </label>
        <div className="flex flex-wrap gap-1.5">
          {SUGGESTED_TAGS.map((tag) => {
            const active = formData.patientTags.includes(tag);
            return (
              <button
                key={tag}
                type="button"
                onClick={() => toggleTag(tag)}
                className={cn(
                  'px-2.5 py-1 rounded-full text-[11px] font-bold transition-all border',
                  active
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-gray-50 dark:bg-gray-800 text-gray-600 dark:text-gray-300 border-gray-200 dark:border-gray-700'
                )}
              >
                {tag}
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-gray-700 dark:text-gray-300 mb-1">
          یادداشت پذیرش و توضیحات تکمیلی
        </label>
        <textarea
          name="notes"
          value={formData.notes}
          onChange={handleChange}
          rows={2}
          className="w-full px-4 py-3 bg-gray-50 dark:bg-gray-800 border-none ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl focus:ring-2 focus:ring-indigo-600 transition-all text-sm"
          placeholder="توضیحات تکمیلی..."
        />
      </div>
    </div>
  );

  const renderStep3 = () => (
    <div className="space-y-4 animate-in fade-in slide-in-from-left-4 duration-300">
      <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-4 flex items-center gap-2">
        <FileText className="w-5 h-5 text-indigo-600" />
        پیش‌نمایش، امضای دیجیتال و تایید نهایی
      </h3>

      <div className="bg-indigo-50/50 dark:bg-indigo-900/10 p-4 rounded-2xl ring-1 ring-indigo-100 dark:ring-indigo-900/50 space-y-3">
        <div className="grid grid-cols-2 gap-4 text-sm">
          <div>
            <span className="text-gray-500 block mb-1 text-xs">نام و نام خانوادگی</span>
            <span className="font-bold text-gray-900 dark:text-white">
              {formData.firstName} {formData.lastName}
            </span>
          </div>
          <div>
            <span className="text-gray-500 block mb-1 text-xs">موبایل</span>
            <span className="font-bold text-gray-900 dark:text-white font-mono" dir="ltr">
              {toPersianDigits(formData.mobile)}
            </span>
          </div>
          <div>
            <span className="text-gray-500 block mb-1 text-xs">شماره پرونده</span>
            <span className="font-bold text-gray-900 dark:text-white font-mono" dir="ltr">
              {toPersianDigits(formData.fileNumber)}
            </span>
          </div>
          <div>
            <span className="text-gray-500 block mb-1 text-xs">کد ملی</span>
            <span className="font-bold text-gray-900 dark:text-white font-mono" dir="ltr">
              {toPersianDigits(formData.nationalCode)}
            </span>
          </div>
        </div>
        {(formData.basicInsuranceName || formData.insuranceId) && (
          <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/50 text-xs">
            <span className="text-gray-500">پوشش بیمه: </span>
            <strong className="text-gray-900 dark:text-white">
              {[
                formData.basicInsuranceName,
                insurances.find((i) => i.id === formData.insuranceId)?.name,
              ]
                .filter(Boolean)
                .join(' + ')}
            </strong>
          </div>
        )}
        {formData.address && (
          <div className="pt-2 border-t border-indigo-200/60 dark:border-indigo-800/50 text-xs">
            <span className="text-gray-500">آدرس: </span>
            <strong className="text-gray-900 dark:text-white">{formData.address}</strong>
          </div>
        )}
      </div>

      <div className="mt-6 border-t border-gray-100 dark:border-gray-800 pt-4">
        <label className="flex items-center gap-3 cursor-pointer group mb-4">
          <div
            className={cn(
              'w-5 h-5 rounded border flex items-center justify-center transition-colors',
              showConsentForm
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : 'border-gray-300 dark:border-gray-600 group-hover:border-indigo-500'
            )}
          >
            {showConsentForm && <Check className="w-3.5 h-3.5" />}
          </div>
          <span className="text-sm font-bold text-gray-900 dark:text-white">تکمیل فرم رضایت‌نامه (اختیاری)</span>
          <input
            type="checkbox"
            className="hidden"
            checked={showConsentForm}
            onChange={(e) => setShowConsentForm(e.target.checked)}
          />
        </label>

        {showConsentForm && (
          <div className="bg-gray-50 dark:bg-gray-900 p-4 rounded-2xl border border-gray-200 dark:border-gray-700 animate-in fade-in zoom-in-95 duration-200 overflow-hidden space-y-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConsentType('GENERAL')}
                className={cn(
                  'flex-1 py-2 text-xs font-bold rounded-lg border transition-colors',
                  consentType === 'GENERAL'
                    ? 'bg-indigo-50 dark:bg-indigo-900/30 border-indigo-600 text-indigo-600'
                    : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500'
                )}
              >
                درمان عمومی
              </button>
              <button
                type="button"
                onClick={() => setConsentType('IMPLANT')}
                className={cn(
                  'flex-1 py-2 text-xs font-bold rounded-lg border transition-colors',
                  consentType === 'IMPLANT'
                    ? 'bg-indigo-50 dark:bg-indigo-900/30 border-indigo-600 text-indigo-600'
                    : 'bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-700 text-gray-500'
                )}
              >
                ایمپلنت
              </button>
            </div>
            <p className="text-[11px] text-gray-600 dark:text-gray-300 leading-relaxed">
              اینجانب {formData.firstName} {formData.lastName} با آگاهی کامل از طرح درمان، خطرات احتمالی و هزینه‌ها، رضایت خود را جهت شروع درمان اعلام می‌دارم.
            </p>
            <SignaturePad value={consentSignature} onChange={setConsentSignature} />
          </div>
        )}
      </div>

      {(formData.allergies || formData.medicalHistory || formData.medications) && (
        <div className="bg-red-50/50 dark:bg-red-900/10 p-4 rounded-2xl ring-1 ring-red-100 dark:ring-red-900/50 space-y-3">
          {formData.allergies && (
            <div>
              <span className="text-red-500 block mb-1 text-xs font-bold">حساسیت‌ها</span>
              <span className="font-medium text-red-700 dark:text-red-400 text-sm">{formData.allergies}</span>
            </div>
          )}
          {formData.medications && (
            <div>
              <span className="text-gray-500 block mb-1 text-xs font-bold">داروهای مصرفی</span>
              <span className="font-medium text-gray-700 dark:text-gray-300 text-sm">{formData.medications}</span>
            </div>
          )}
          {formData.medicalHistory && (
            <div>
              <span className="text-gray-500 block mb-1 text-xs font-bold">سوابق پزشکی</span>
              <span className="font-medium text-gray-700 dark:text-gray-300 text-sm">
                {typeof formData.medicalHistory === 'string'
                  ? formData.medicalHistory
                  : JSON.stringify(formData.medicalHistory)}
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
    <div
      data-testid="add-patient-modal-shell"
      data-overlay-mode="fullscreen-mobile"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/60 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-lg rounded-none sm:rounded-3xl shadow-2xl flex flex-col h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-full bg-indigo-100 dark:bg-indigo-900/50 flex items-center justify-center text-indigo-600">
              <UserPlus className="w-4 h-4" />
            </div>
            <h2 className="font-bold text-lg text-gray-900 dark:text-white">تشکیل پرونده جدید</h2>
          </div>
          <button
            onClick={onClose}
            className="p-2 bg-gray-50 dark:bg-gray-800 rounded-full hover:bg-gray-100 text-gray-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="px-6 pt-4 shrink-0">
          <div className="flex gap-2">
            {[1, 2, 3].map((i) => (
              <div
                key={i}
                className={cn(
                  'h-1.5 flex-1 rounded-full transition-all duration-300',
                  step >= i ? 'bg-indigo-600' : 'bg-gray-100 dark:bg-gray-800'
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
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-gray-100 dark:border-gray-800 bg-gray-50/50 dark:bg-gray-900 shrink-0 space-y-2">
          {stepError && (
            <div
              role="alert"
              data-testid="add-patient-validation-error"
              className="px-3 py-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300"
            >
              {stepError}
            </div>
          )}
          <div className="flex gap-3">
            {step > 1 && (
              <button
                onClick={() => {
                  triggerHaptic('light');
                  setStepError(null);
                  setStep((s) => s - 1);
                }}
                className="px-4 py-3 font-bold text-gray-600 bg-white dark:bg-gray-800 rounded-xl ring-1 ring-gray-200 dark:ring-gray-700 hover:bg-gray-50 transition-colors"
              >
                بازگشت
              </button>
            )}

            {step < 3 ? (
              <button
                onClick={handleNext}
                disabled={
                  !formData.firstName.trim() ||
                  !formData.lastName.trim() ||
                  !formData.mobile.trim() ||
                  !formData.nationalCode.trim()
                }
                className="flex-1 flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white py-3 rounded-xl font-bold transition-all"
              >
                مرحله بعد
                <ChevronRight className="w-5 h-5 rotate-180" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={isSubmitting}
                className="flex-1 flex items-center justify-center gap-2 bg-gradient-to-l from-indigo-600 to-indigo-700 hover:from-indigo-700 hover:to-indigo-800 disabled:opacity-50 text-white py-3 rounded-xl font-bold transition-all shadow-lg shadow-indigo-600/20"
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

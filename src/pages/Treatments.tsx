import React, { useState } from 'react';
import { Stethoscope, User, Search, ChevronLeft, Plus, Check, Pill, FileText, Beaker, Banknote, ShieldAlert, AlertTriangle, Info } from 'lucide-react';
import { useAppStore } from '../store';
import { DentalChart } from '../components/DentalChart';
import { cn, toPersianDigits, triggerHaptic } from '../utils';

import { calculateDoctorShare, getShareModelLabel, parseNumericInput } from '../utils/financeEngine';

type WizardStep = 'PATIENT' | 'CHART' | 'TREATMENT_DETAILS' | 'PREVIEW' | 'CONFIRMATION';

const WIZARD_STEPS = [
  { id: 'PATIENT', label: 'انتخاب بیمار', icon: User },
  { id: 'CHART', label: 'نقشه دندان', icon: Stethoscope },
  { id: 'TREATMENT_DETAILS', label: 'جزئیات درمان', icon: FileText },
  { id: 'PREVIEW', label: 'تایید و ثبت', icon: Check }
];

export default function Treatments() {
  const {
    patients,
    doctors,
    updatePatientToothState,
    addTreatmentRecord,
    addLabOrder,
    addImplantCase,
  } = useAppStore();
  const [search, setSearch] = useState('');
  const [step, setStep] = useState<WizardStep>('PATIENT');
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [selectedTooth, setSelectedTooth] = useState<{quadrant: string, number: string | number} | null>(null);
  const [treatmentTab, setTreatmentTab] = useState<'GENERAL' | 'IMPLANT' | 'ENDO' | 'RESTORATION' | 'PROSTHESIS'>('GENERAL');
  const [isConfirmModalOpen, setIsConfirmModalOpen] = useState(false);
  
  const [treatmentForm, setTreatmentForm] = useState({
    title: '',
    price: '',
    labCost: '',
    addToLab: false,
    addToImplant: false,
    addToFinance: true,
    doctorId: doctors[0]?.id || 'doc-1',
  });

  const filteredPatients = search 
    ? patients.filter(p => p.firstName.includes(search) || p.lastName.includes(search) || p.fileNumber.includes(search))
    : [];

  const selectedPatient = patients.find(p => p.id === selectedPatientId);

  const selectedDoctor = doctors.find(d => d.id === treatmentForm.doctorId) || doctors[0];
  const parsedFee = parseNumericInput(treatmentForm.price);
  const parsedLabCost = parseNumericInput(treatmentForm.labCost);
  const estimatedDoctorShare = selectedDoctor
    ? calculateDoctorShare(parsedFee, parsedLabCost, selectedDoctor)
    : 0;

  const resetWizard = () => {
    setStep('PATIENT');
    setSelectedPatientId(null);
    setSelectedTooth(null);
    setSearch('');
    setTreatmentForm({
      title: '',
      price: '',
      labCost: '',
      addToLab: false,
      addToImplant: false,
      addToFinance: true,
      doctorId: doctors[0]?.id || 'doc-1',
    });
  };

  const handleSelectTooth = (quadrant: string, number: string | number) => {
    setSelectedTooth({ quadrant, number });
    setStep('TREATMENT_DETAILS');
  };

  const handleToggleSurface = (surface: 'mesial' | 'distal' | 'occlusal' | 'buccal' | 'lingual') => {
    if (!selectedPatientId || !selectedTooth) return;
    triggerHaptic('light');

    const toothNumber = `${selectedTooth.quadrant}${selectedTooth.number}`;
    const existingState = selectedPatient?.toothStates?.find(ts => ts.toothNumber === toothNumber) || {
      toothNumber,
      status: 'DECAYED', 
      surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false }
    };

    updatePatientToothState(selectedPatientId, {
      ...existingState,
      status: existingState.status === 'HEALTHY' ? 'DECAYED' : existingState.status,
      surfaces: {
        ...existingState.surfaces,
        [surface]: !existingState.surfaces[surface]
      }
    });
  };

  const getToothSurface = (surface: 'mesial' | 'distal' | 'occlusal' | 'buccal' | 'lingual') => {
    if (!selectedPatient || !selectedTooth) return false;
    const toothNumber = `${selectedTooth.quadrant}${selectedTooth.number}`;
    const existingState = selectedPatient?.toothStates?.find(ts => ts.toothNumber === toothNumber);
    return existingState?.surfaces[surface] || false;
  };

  const selectTreatmentAndProceed = (title: string, defaultPrice: string, status: 'HEALTHY' | 'DECAYED' | 'ROOT_CANAL' | 'CROWN' | 'IMPLANT' | 'EXTRACTED' | 'MISSING') => {
    triggerHaptic('medium');
    setTreatmentForm(prev => ({
      ...prev,
      title,
      price: defaultPrice,
    }));
    
    // Optimistically update tooth status
    if (selectedPatientId && selectedTooth) {
      const toothNumber = `${selectedTooth.quadrant}${selectedTooth.number}`;
      const existingState = selectedPatient?.toothStates?.find(ts => ts.toothNumber === toothNumber) || {
        toothNumber,
        status: 'HEALTHY',
        surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false }
      };
      updatePatientToothState(selectedPatientId, {
        ...existingState,
        status
      });
    }

    setStep('PREVIEW');
  };

  const handleFinalConfirm = () => {
    triggerHaptic('light');
    setIsConfirmModalOpen(true);
  };

  const executeFinalSubmit = async () => {
    triggerHaptic('success');

    if (selectedPatientId && treatmentForm.title) {
      const toothNum = selectedTooth ? `${selectedTooth.quadrant}${selectedTooth.number}` : undefined;
      const docId = selectedDoctor?.id || treatmentForm.doctorId;

      // 1. Always record clinical production -> computes Doctor Share independently of patient debt!
      await addTreatmentRecord(
        {
          patientId: selectedPatientId,
          doctorId: docId,
          toothNumber: toothNum,
          title: treatmentForm.title,
          category: treatmentTab,
          date: new Date().toISOString(),
          fee: parsedFee,
          labCost: parsedLabCost,
        },
        treatmentForm.addToFinance
      );

      // 2. Optionally create Lab Order
      if (treatmentForm.addToLab) {
        const expected = new Date(Date.now() + 7 * 86400000).toISOString();
        await addLabOrder({
          patientId: selectedPatientId,
          doctorId: docId,
          labName: 'لابراتوار پارس دنتال',
          type: 'FIXED',
          sentDate: new Date().toISOString(),
          expectedDate: expected,
          cost: parsedLabCost,
          status: 'SENT',
        });
      }

      // 3. Optionally create Implant Lifecycle case
      if (treatmentForm.addToImplant) {
        const nextStage = new Date(Date.now() + 90 * 86400000).toISOString();
        await addImplantCase({
          patientId: selectedPatientId,
          toothNumber: toothNum || 'UR6',
          brand: 'Osstem / Straumann',
          stage: 'SURGERY',
          nextStageDate: nextStage,
        });
      }
    }

    setIsConfirmModalOpen(false);
    setStep('CONFIRMATION');
  };

  return (
    <div className="pb-20 pt-2 px-2 max-w-7xl mx-auto h-full flex flex-col gap-3">
      
      {/* Wizard Header */}
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-900/30 text-teal-600 flex items-center justify-center">
            <Stethoscope className="w-4 h-4" />
          </div>
          <div>
            <h1 className="font-black text-slate-900 dark:text-white text-sm">ثبت درمان</h1>
            <p className="text-[10px] text-slate-500 font-medium">مراحل فوق هوشمند درمان</p>
          </div>
        </div>
        {step !== 'PATIENT' && step !== 'CONFIRMATION' && (
          <button 
            onClick={() => {
              if (step === 'PREVIEW') setStep('TREATMENT_DETAILS');
              else if (step === 'TREATMENT_DETAILS') setStep('CHART');
              else if (step === 'CHART') resetWizard();
            }}
            className="text-[10px] font-bold text-slate-500 bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-lg flex items-center gap-1"
          >
            بازگشت
            <ChevronLeft className="w-3 h-3" />
          </button>
        )}
      </div>

      {/* Progress Bar (Interactive Stepper) */}
      {step !== 'CONFIRMATION' && (
        <div className="mb-6 relative">
          <div className="absolute top-1/2 left-4 right-4 h-0.5 bg-slate-200 dark:bg-slate-800 -translate-y-1/2 z-0"></div>
          <div className="relative z-10 flex justify-between">
            {WIZARD_STEPS.map((s, idx) => {
              const currentIndex = WIZARD_STEPS.findIndex(x => x.id === step);
              const isActive = idx <= currentIndex;
              const isCurrent = idx === currentIndex;
              const Icon = s.icon;
              
              return (
                <button
                  key={s.id}
                  disabled={idx > currentIndex}
                  onClick={() => {
                    if (idx < currentIndex) {
                      triggerHaptic('light');
                      setStep(s.id as WizardStep);
                    }
                  }}
                  className="flex flex-col items-center gap-1.5 disabled:cursor-not-allowed group"
                >
                  <div className={cn(
                    "w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center transition-all duration-300 shadow-sm",
                    isActive 
                      ? "bg-teal-600 text-white shadow-teal-500/30" 
                      : "bg-white dark:bg-slate-900 text-slate-400 border border-slate-200 dark:border-slate-800",
                    (idx < currentIndex) && "cursor-pointer hover:bg-teal-700"
                  )}>
                    <Icon className={cn("w-4 h-4 sm:w-5 sm:h-5", isCurrent && "animate-pulse")} />
                  </div>
                  <span className={cn(
                    "text-[9px] sm:text-[10px] font-bold transition-colors",
                    isActive ? "text-teal-700 dark:text-teal-400" : "text-slate-400"
                  )}>
                    {s.label}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* STEP 1: PATIENT SELECTION */}
      {step === 'PATIENT' && (
        <div className="animate-in fade-in slide-in-from-bottom-4">
          <div className="relative mb-4">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="جستجو و انتخاب بیمار..."
              className="w-full pl-3 pr-9 py-2.5 bg-white dark:bg-slate-800 border-none rounded-xl text-base focus:ring-2 focus:ring-teal-500 shadow-sm ring-1 ring-slate-900/5 dark:ring-slate-100/10"
              value={search}
              onChange={e => setSearch(e.target.value)}
              dir="rtl"
            />
          </div>

          {search && filteredPatients.length > 0 && (
            <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm ring-1 ring-slate-900/5 overflow-hidden">
              {filteredPatients.map((p, index) => (
                <button 
                  key={p.id}
                  onClick={() => {
                    triggerHaptic('light');
                    setSelectedPatientId(p.id);
                    setSearch('');
                    setStep('CHART');
                  }}
                  className={cn(
                    "w-full flex items-center justify-between p-3 hover:bg-slate-50 dark:hover:bg-slate-700/50 transition-colors text-right",
                    index !== filteredPatients.length - 1 && "border-b border-slate-100 dark:border-slate-700/50"
                  )}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-xs">
                      {p.firstName[0]}
                    </div>
                    <div>
                      <div className="font-bold text-xs text-slate-900 dark:text-white">{p.firstName} {p.lastName}</div>
                      <div className="text-[10px] text-slate-500 mt-0.5">{toPersianDigits(p.mobile)}</div>
                    </div>
                  </div>
                  <div className="text-[10px] font-mono text-slate-400 bg-slate-50 dark:bg-slate-800 px-2 py-1 rounded-md">
                    {toPersianDigits(p.fileNumber)}
                  </div>
                </button>
              ))}
            </div>
          )}
          
          {!search && (
            <div className="flex flex-col items-center justify-center py-10 opacity-50">
              <User className="w-12 h-12 text-slate-300 mb-2" />
              <p className="text-xs font-medium text-slate-500">برای شروع درمان، بیمار را جستجو کنید</p>
            </div>
          )}
        </div>
      )}

      {/* STEP 2: DENTAL CHART */}
      {step === 'CHART' && selectedPatientId && (
        <div className="animate-in fade-in slide-in-from-right-4 flex flex-col gap-3">
          <div className="bg-white dark:bg-slate-800 p-3 rounded-xl shadow-sm ring-1 ring-slate-900/5 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center font-bold text-[11px]">
                {selectedPatient?.firstName[0]}
              </div>
              <div>
                <h3 className="font-bold text-xs text-slate-900 dark:text-white">{selectedPatient?.firstName} {selectedPatient?.lastName}</h3>
                <p className="text-[10px] text-slate-500 font-mono">{toPersianDigits(selectedPatient?.fileNumber || '')}</p>
              </div>
            </div>
          </div>
          
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-sm ring-1 ring-slate-900/5 p-2 overflow-hidden">
            <p className="text-center text-[10px] font-bold text-slate-500 mb-2 mt-1">یک دندان را برای درمان انتخاب کنید</p>
            <DentalChart 
              onToothClick={(quadrant, number, surface) => {
                handleSelectTooth(quadrant, number);
              }}
              selectedTooth={selectedTooth}
              toothStates={selectedPatient?.toothStates}
            />
          </div>
        </div>
      )}

      {/* STEP 3: TREATMENT DETAILS */}
      {step === 'TREATMENT_DETAILS' && selectedTooth && (
        <div className="animate-in fade-in slide-in-from-right-4">
          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm ring-1 ring-slate-900/5 mb-3">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-1">
              دندان <span className="text-teal-600 font-mono mx-1" dir="ltr">{selectedTooth.quadrant}{toPersianDigits(selectedTooth.number)}</span>
            </h3>
            <p className="text-[10px] text-slate-500 mb-4">نوع درمان را انتخاب کنید</p>

            <div className="flex gap-1.5 mb-4 overflow-x-auto pb-1 no-scrollbar">
              {[
                { id: 'GENERAL', label: 'عمومی' },
                { id: 'RESTORATION', label: 'ترمیم' },
                { id: 'ENDO', label: 'عصب‌کشی' },
                { id: 'IMPLANT', label: 'ایمپلنت' },
                { id: 'PROSTHESIS', label: 'پروتز' }
              ].map(tab => (
                <button
                  key={tab.id}
                  onClick={() => {
                    triggerHaptic('light');
                    setTreatmentTab(tab.id as any);
                  }}
                  className={cn(
                    "px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap",
                    treatmentTab === tab.id 
                      ? "bg-teal-600 text-white shadow-md shadow-teal-500/20"
                      : "bg-slate-50 dark:bg-slate-900/50 text-slate-600 hover:bg-slate-100 dark:text-slate-300"
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              {treatmentTab === 'GENERAL' && (
                <>
                  <button onClick={() => selectTreatmentAndProceed('کشیدن دندان (Extract)', '800,000', 'EXTRACTED')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center">
                    کشیدن دندان (Extract)
                    <Plus className="w-4 h-4 text-slate-400" />
                  </button>
                  <button onClick={() => selectTreatmentAndProceed('جرم‌گیری بروساژ', '1,200,000', 'HEALTHY')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center">
                    جرم‌گیری
                    <Plus className="w-4 h-4 text-slate-400" />
                  </button>
                </>
              )}
              {treatmentTab === 'RESTORATION' && (
                <>
                  <div className="mb-4">
                    <p className="text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-2">انتخاب سطوح (الزامی)</p>
                    <div className="flex gap-2 justify-center flex-wrap">
                      {[
                        { id: 'mesial', label: 'M' },
                        { id: 'distal', label: 'D' },
                        { id: 'occlusal', label: 'O' },
                        { id: 'buccal', label: 'B' },
                        { id: 'lingual', label: 'L' }
                      ].map(surface => {
                        const isActive = getToothSurface(surface.id as any);
                        return (
                          <button 
                            key={surface.id} 
                            onClick={() => handleToggleSurface(surface.id as any)} 
                            className={cn(
                              "w-10 h-10 rounded-xl text-xs font-bold border transition-colors shadow-sm flex items-center justify-center",
                              isActive 
                                ? "bg-teal-50 dark:bg-teal-900/20 border-teal-500 text-teal-700 dark:text-teal-400"
                                : "bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-slate-400"
                            )}
                          >
                            {surface.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <button onClick={() => selectTreatmentAndProceed('ترمیم کامپوزیت', '1,500,000', 'DECAYED')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center">
                    ترمیم کامپوزیت
                    <Plus className="w-4 h-4 text-slate-400" />
                  </button>
                  <button onClick={() => selectTreatmentAndProceed('ترمیم آمالگام', '1,000,000', 'DECAYED')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center">
                    ترمیم آمالگام
                    <Plus className="w-4 h-4 text-slate-400" />
                  </button>
                </>
              )}
              {treatmentTab === 'ENDO' && (
                <>
                  <button onClick={() => selectTreatmentAndProceed('درمان ریشه (RCT) یک کاناله', '2,500,000', 'ROOT_CANAL')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center">
                    عصب‌کشی یک کانال
                    <Plus className="w-4 h-4 text-slate-400" />
                  </button>
                  <button onClick={() => selectTreatmentAndProceed('درمان ریشه (RCT) دو کاناله', '3,500,000', 'ROOT_CANAL')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center">
                    عصب‌کشی دو کانال
                    <Plus className="w-4 h-4 text-slate-400" />
                  </button>
                </>
              )}
              {treatmentTab === 'IMPLANT' && (
                <>
                  <button onClick={() => selectTreatmentAndProceed('جراحی فیکسچر ایمپلنت', '15,000,000', 'IMPLANT')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center border border-teal-100 dark:border-teal-900">
                    <span className="flex items-center gap-2"><Pill className="w-4 h-4 text-teal-600" /> کاشت فیکسچر</span>
                    <Plus className="w-4 h-4 text-teal-600" />
                  </button>
                  <button onClick={() => selectTreatmentAndProceed('هیلینگ و قالب‌گیری', '2,000,000', 'IMPLANT')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center">
                    هیلینگ و آنالوگ
                    <Plus className="w-4 h-4 text-slate-400" />
                  </button>
                </>
              )}
              {treatmentTab === 'PROSTHESIS' && (
                <>
                  <button onClick={() => selectTreatmentAndProceed('روکش PFM', '4,500,000', 'CROWN')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center border border-purple-100 dark:border-purple-900/30">
                    <span className="flex items-center gap-2"><Beaker className="w-4 h-4 text-purple-500" /> قالب‌گیری و روکش</span>
                    <Plus className="w-4 h-4 text-purple-500" />
                  </button>
                  <button onClick={() => selectTreatmentAndProceed('روکش زیرکونیا', '6,500,000', 'CROWN')} className="w-full p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl font-bold text-xs text-slate-700 dark:text-slate-300 hover:bg-slate-100 text-right flex justify-between items-center">
                    روکش زیرکونیا تمام سرامیک
                    <Plus className="w-4 h-4 text-slate-400" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* STEP 4: PREVIEW & CONFIRMATION */}
      {step === 'PREVIEW' && (
        <div className="animate-in fade-in slide-in-from-right-4 flex flex-col gap-3">
          <div className="bg-white dark:bg-slate-800 p-4 rounded-xl shadow-sm ring-1 ring-slate-900/5">
            <h3 className="text-sm font-black text-slate-900 dark:text-white mb-4">پیش‌نمایش و جزئیات نهایی</h3>
            
            <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl p-3 mb-4 space-y-2">
              <div className="flex justify-between items-center">
                <span className="text-[11px] text-slate-500">بیمار:</span>
                <span className="text-xs font-bold text-slate-900 dark:text-white">{selectedPatient?.firstName} {selectedPatient?.lastName}</span>
              </div>
              {selectedTooth && (
                <div className="flex justify-between items-center">
                  <span className="text-[11px] text-slate-500">دندان:</span>
                  <span className="text-xs font-bold font-mono text-slate-900 dark:text-white" dir="ltr">{selectedTooth.quadrant}{selectedTooth.number}</span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-[11px] text-slate-500">عنوان درمان:</span>
                <span className="text-xs font-bold text-teal-600">{treatmentForm.title || 'ثبت نشده'}</span>
              </div>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">پزشک معالج</label>
                <select
                  value={treatmentForm.doctorId}
                  onChange={e => setTreatmentForm(p => ({ ...p, doctorId: e.target.value }))}
                  className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-white font-bold"
                >
                  {doctors.map(doc => (
                    <option key={doc.id} value={doc.id}>
                      {doc.name} — {getShareModelLabel(doc.shareModel, doc.sharePercent, doc.deductLabCost)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">تعرفه درمان / کارکرد (تومان)</label>
                  <input
                    type="text"
                    value={toPersianDigits(treatmentForm.price)}
                    onChange={e => setTreatmentForm(p => ({...p, price: e.target.value}))}
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-bold text-left focus:ring-2 focus:ring-teal-500 tabular-nums"
                    dir="ltr"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">هزینه لابراتوار (تومان - اختیاری)</label>
                  <input
                    type="text"
                    value={toPersianDigits(treatmentForm.labCost)}
                    onChange={e => setTreatmentForm(p => ({...p, labCost: e.target.value}))}
                    placeholder="۰"
                    className="w-full px-3 py-2.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-base font-bold text-left focus:ring-2 focus:ring-teal-500 tabular-nums"
                    dir="ltr"
                  />
                </div>
              </div>

              {selectedDoctor && parsedFee > 0 && (
                <div className="p-3 rounded-xl bg-indigo-50/70 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-800/40 flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-indigo-800 dark:text-indigo-200">
                      سهم {selectedDoctor.name} از این کارکرد
                    </p>
                    <p className="text-[10px] text-indigo-600/80 dark:text-indigo-300/80">
                      مستقل از بدهی یا نحوه پرداخت بیمار محاسبه می‌شود
                    </p>
                  </div>
                  <p className="text-sm font-black text-indigo-700 dark:text-indigo-300 tabular-nums shrink-0">
                    {toPersianDigits(estimatedDoctorShare.toLocaleString())} تومان
                  </p>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-2">اقدامات هوشمند متصل</label>
                <div className="space-y-2">
                  <label className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={treatmentForm.addToFinance}
                      onChange={e => setTreatmentForm(p => ({...p, addToFinance: e.target.checked}))}
                      className="w-4 h-4 text-teal-600 rounded border-slate-300 focus:ring-teal-500"
                    />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5"><Banknote className="w-3.5 h-3.5" /> ثبت در پرونده مالی</div>
                      <div className="text-[10px] text-slate-500">مبلغ درمان مستقیماً به بدهی بیمار اضافه می‌شود</div>
                    </div>
                  </label>
                  
                  <label className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={treatmentForm.addToLab}
                      onChange={e => setTreatmentForm(p => ({...p, addToLab: e.target.checked}))}
                      className="w-4 h-4 text-purple-600 rounded border-slate-300 focus:ring-purple-500"
                    />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5"><Beaker className="w-3.5 h-3.5 text-purple-500" /> ارجاع به لابراتوار</div>
                      <div className="text-[10px] text-slate-500">ایجاد فرم قالب‌گیری و پیگیری تأخیرات لابراتوار</div>
                    </div>
                  </label>

                  <label className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800 cursor-pointer">
                    <input 
                      type="checkbox" 
                      checked={treatmentForm.addToImplant}
                      onChange={e => setTreatmentForm(p => ({...p, addToImplant: e.target.checked}))}
                      className="w-4 h-4 text-blue-600 rounded border-slate-300 focus:ring-blue-500"
                    />
                    <div className="flex-1">
                      <div className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5"><Pill className="w-3.5 h-3.5 text-blue-500" /> تشکیل پرونده ایمپلنت</div>
                      <div className="text-[10px] text-slate-500">ردیابی قطعات، گارانتی و موعد هیلینگ</div>
                    </div>
                  </label>
                </div>
              </div>
            </div>
          </div>
          
          <button
            onClick={handleFinalConfirm}
            className="w-full bg-teal-600 hover:bg-teal-700 text-white p-4 rounded-xl font-bold text-xs shadow-lg shadow-teal-500/30 flex items-center justify-center gap-2 transition-all active:scale-[0.98]"
          >
            تأیید نهایی و ثبت درمان
            <Check className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* STEP 5: SUCCESS CONFIRMATION */}
      {step === 'CONFIRMATION' && (
        <div className="flex-1 flex flex-col items-center justify-center animate-in zoom-in-95 duration-500">
          <div className="w-16 h-16 bg-teal-100 dark:bg-teal-900/40 text-teal-600 rounded-full flex items-center justify-center mb-4">
            <Check className="w-8 h-8" />
          </div>
          <h2 className="text-lg font-black text-slate-900 dark:text-white mb-2">درمان با موفقیت ثبت شد</h2>
          <p className="text-xs text-slate-500 mb-6 text-center max-w-xs">
            اطلاعات درمانی با موفقیت ذخیره شد.
            {treatmentForm.addToFinance && ' مبلغ به پرونده مالی افزوده شد.'}
            {treatmentForm.addToLab && ' پرونده لابراتوار در لیست قرار گرفت.'}
            {treatmentForm.addToImplant && ' پیگیری ایمپلنت فعال شد.'}
          </p>
          
          <div className="flex gap-2 w-full max-w-xs">
            <button
              onClick={() => setStep('CHART')}
              className="flex-1 px-4 py-3 bg-teal-50 dark:bg-teal-900/20 text-teal-700 dark:text-teal-400 font-bold text-xs rounded-xl hover:bg-teal-100 transition-colors"
            >
              درمان بعدی
            </button>
            <button
              onClick={resetWizard}
              className="flex-1 px-4 py-3 bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl hover:bg-slate-200 transition-colors"
            >
              بیمار جدید
            </button>
          </div>
        </div>
      )}

      {/* SMART CONFIRMATION MODAL */}
      {isConfirmModalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4">
          <div 
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            onClick={() => setIsConfirmModalOpen(false)}
          />
          <div className="relative bg-white dark:bg-slate-900 w-full max-w-sm rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
            <div className="p-5 text-center">
              <div className="w-14 h-14 bg-teal-100 dark:bg-teal-900/30 text-teal-600 mx-auto rounded-full flex items-center justify-center mb-4">
                <Info className="w-7 h-7" />
              </div>
              <h3 className="text-lg font-black text-slate-900 dark:text-white mb-2">تاییدیه نهایی هوشمند</h3>
              <p className="text-xs text-slate-500 mb-5">
                آیا از ثبت این درمان و اعمال تمامی فرآیندهای متصل به آن اطمینان دارید؟
              </p>

              <div className="bg-slate-50 dark:bg-slate-800/50 rounded-2xl p-4 text-right space-y-3 mb-6 border border-slate-100 dark:border-slate-800">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">عنوان:</span>
                  <span className="font-bold text-teal-600">{treatmentForm.title}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">دندان:</span>
                  <span className="font-bold text-slate-900 dark:text-white" dir="ltr">{selectedTooth?.quadrant}{selectedTooth?.number}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">پزشک معالج:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedDoctor?.name}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">سهم پزشک (از کارکرد):</span>
                  <span className="font-bold text-indigo-600 dark:text-indigo-400 tabular-nums">{toPersianDigits(estimatedDoctorShare.toLocaleString())} تومان</span>
                </div>
                <div className="h-px bg-slate-200 dark:bg-slate-700 w-full my-2"></div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">بدهی بیمار:</span>
                  <span className="font-bold text-slate-900 dark:text-white tabular-nums">{treatmentForm.addToFinance ? toPersianDigits(parsedFee.toLocaleString()) + ' تومان' : 'ثبت نشود'}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">لابراتوار:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{treatmentForm.addToLab ? 'ارجاع می‌شود' : 'ندارد'}</span>
                </div>
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-500">ایمپلنت:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{treatmentForm.addToImplant ? 'تشکیل پرونده' : 'ندارد'}</span>
                </div>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => {
                    triggerHaptic('light');
                    setIsConfirmModalOpen(false);
                  }}
                  className="flex-1 py-3.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs rounded-xl transition-colors"
                >
                  انصراف و اصلاح
                </button>
                <button
                  onClick={executeFinalSubmit}
                  className="flex-1 py-3.5 bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs rounded-xl shadow-lg shadow-teal-500/30 transition-colors"
                >
                  تایید قطعی
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}


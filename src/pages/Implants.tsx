import React, { useState } from 'react';
import { useAppStore } from '../store';
import { toPersianDigits, triggerHaptic, cn } from '../utils';
import { Search, Plus, Stethoscope, ChevronRight, CheckCircle2, Circle, Clock, Activity, Settings2, Package, ShieldCheck, TriangleAlert, BarChart3, X } from 'lucide-react';
import { format, differenceInDays } from 'date-fns-jalali';

const STAGES = [
  { id: 'SURGERY', label: 'جراحی فیکسچر' },
  { id: 'HEALING', label: 'استئواینتگریشن' },
  { id: 'IMPRESSION', label: 'قالب‌گیری' },
  { id: 'ABUTMENT', label: 'بستن اباتمنت' },
  { id: 'CROWN', label: 'تحویل روکش' },
  { id: 'COMPLETED', label: 'پایان درمان' }
];

export default function Implants() {
  const { implantCases, patients, updateImplantStage } = useAppStore();
  const [search, setSearch] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isKpiModalOpen, setIsKpiModalOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'ACTIVE' | 'COMPLETED'>('ACTIVE');
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  const filteredCases = implantCases.filter(ic => {
    const p = patients.find(p => p.id === ic.patientId);
    const searchMatch = p ? (p.firstName.includes(search) || p.lastName.includes(search) || p.fileNumber.includes(search)) : false;
    const tabMatch = activeTab === 'ACTIVE' ? ic.stage !== 'COMPLETED' : ic.stage === 'COMPLETED';
    return (!search || searchMatch) && tabMatch;
  });

  const selectedCase = implantCases.find(c => c.id === selectedCaseId);
  const selectedPatient = selectedCase ? patients.find(p => p.id === selectedCase.patientId) : null;

  return (
    <div className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto h-full flex flex-col gap-1.5" dir="rtl">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        {!isSearchExpanded ? (
          <>
            <div className="flex items-center gap-1">
              <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white shrink-0 mr-1">ایمپلنت</h2>
              <button 
                onClick={() => {
                  triggerHaptic('light');
                  setIsSearchExpanded(true);
                }}
                className="p-1.5 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            </div>
            
            <div className="flex items-center gap-1.5">
              <button 
                onClick={() => {
                  triggerHaptic('light');
                  setIsKpiModalOpen(true);
                }}
                className="flex items-center justify-center bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 p-1.5 sm:px-2 sm:py-1.5 rounded-lg font-medium transition-all text-xs shrink-0"
              >
                <BarChart3 className="w-4 h-4 sm:mr-1" />
                <span className="hidden sm:inline">آمار</span>
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-1.5 w-full">
            <div className="relative flex-1">
              <input
                type="text"
                autoFocus
                className="block w-full pl-2 pr-8 py-1.5 bg-white dark:bg-gray-800 border-none rounded-lg text-base font-medium text-gray-900 dark:text-white placeholder-gray-400 focus:ring-1 focus:ring-teal-500 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10"
                placeholder="جستجوی بیمار..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button 
                onClick={() => {
                  triggerHaptic('light');
                  setIsSearchExpanded(false);
                  setSearch('');
                }}
                className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Chips Row */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide shrink-0">
        {[
          { id: 'ACTIVE', label: 'جاری' },
          { id: 'COMPLETED', label: 'تکمیل‌شده' }
        ].map((filter) => (
          <button
            key={filter.id}
            onClick={() => {
              triggerHaptic('light');
              setActiveTab(filter.id as any);
            }}
            className={cn(
              "px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors",
              activeTab === filter.id
                ? "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400"
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col md:flex-row gap-6 flex-1 min-h-0 overflow-hidden pb-16">
        
        {/* Cases List */}
        <div className={cn(
          "flex-1 overflow-y-auto space-y-2",
          selectedCaseId ? "hidden md:block" : "block"
        )}>
          {filteredCases.map(ic => {
            const p = patients.find(p => p.id === ic.patientId);
            const isSelected = selectedCaseId === ic.id;
            
            return (
              <button
                key={ic.id}
                onClick={() => {
                  triggerHaptic('light');
                  setSelectedCaseId(ic.id);
                }}
                className={cn(
                  "w-full text-right p-3 rounded-xl transition-all flex items-center justify-between border-r-4",
                  isSelected 
                    ? "bg-teal-50 dark:bg-teal-900/20 shadow-sm ring-1 ring-teal-200 border-teal-500"
                    : "bg-white dark:bg-slate-800 shadow-sm ring-1 ring-slate-900/5 hover:ring-slate-900/10 border-transparent"
                )}
              >
                <div>
                  <h3 className="font-bold text-[13px] text-slate-900 dark:text-white">
                    {p?.firstName} {p?.lastName}
                  </h3>
                  <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                    <span className="font-mono bg-slate-100 dark:bg-slate-700 px-1.5 py-0.5 rounded-md">دندان {toPersianDigits(ic.toothNumber)}</span>
                    <span>{ic.brand} {ic.model}</span>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <span className="text-[10px] font-bold text-teal-600 bg-teal-50 dark:bg-teal-900/50 px-2 py-0.5 rounded-md">
                    {STAGES.find(s => s.id === ic.stage)?.label}
                  </span>
                  {ic.nextStageDate && (
                    <span className="text-[9px] text-slate-400 font-mono">
                      مرحله بعد: {toPersianDigits(format(new Date(ic.nextStageDate), 'yyyy/MM/dd'))}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
          
          {filteredCases.length === 0 && (
            <div className="text-center py-12 bg-white/50 dark:bg-slate-800/50 rounded-2xl border border-dashed border-slate-200 dark:border-slate-700">
              <Stethoscope className="w-8 h-8 text-slate-300 mx-auto mb-3" />
              <p className="text-slate-500 font-bold">کیسی یافت نشد</p>
            </div>
          )}
        </div>

        {/* Case Details (Timeline) */}
        {selectedCase && selectedPatient && (
          <div className="flex-[1.5] bg-white dark:bg-slate-800 p-4 sm:p-6 rounded-3xl shadow-sm ring-1 ring-slate-900/5 h-full overflow-y-auto animate-in fade-in slide-in-from-left-4">
            <div className="flex items-start justify-between mb-8">
              <div>
                <h3 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-white">
                  مدیریت کیس: {selectedPatient.firstName} {selectedPatient.lastName}
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  دندان <span className="font-mono">{toPersianDigits(selectedCase.toothNumber)}</span> | {selectedCase.brand}
                </p>
              </div>
              <button 
                onClick={() => setSelectedCaseId(null)}
                className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-full text-slate-500 dark:text-slate-300 transition-colors md:hidden"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Timeline UI */}
            <div className="relative border-r-2 border-slate-100 dark:border-slate-700 pr-6 space-y-8">
              {STAGES.map((stage, idx) => {
                const stageIndex = STAGES.findIndex(s => s.id === selectedCase.stage);
                const isCompleted = idx < stageIndex;
                const isCurrent = idx === stageIndex;
                const isUpcoming = idx > stageIndex;

                return (
                  <div key={stage.id} className="relative">
                    {/* Timeline Node */}
                    <div className={cn(
                      "absolute -right-[33px] w-4 h-4 rounded-full border-4 ring-4 ring-white dark:ring-slate-800 transition-colors",
                      isCompleted ? "bg-teal-500 border-teal-500" :
                      isCurrent ? "bg-white dark:bg-slate-800 border-amber-500" :
                      "bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600"
                    )} />
                    
                    <div className={cn(
                      "p-4 rounded-2xl transition-all",
                      isCurrent ? "bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800/50 shadow-sm" :
                      isUpcoming ? "opacity-50" : ""
                    )}>
                      <h4 className={cn(
                        "font-bold text-sm",
                        isCompleted ? "text-teal-700 dark:text-teal-400" :
                        isCurrent ? "text-amber-700 dark:text-amber-400" :
                        "text-slate-600 dark:text-slate-400"
                      )}>
                        {toPersianDigits(idx + 1)}. {stage.label}
                      </h4>
                      
                      {isCurrent && (
                        <div className="mt-4 flex gap-3">
                          <button
                            onClick={() => {
                              triggerHaptic('success');
                              if (idx + 1 < STAGES.length) {
                                updateImplantStage(selectedCase.id, STAGES[idx + 1].id as any);
                              } else {
                                updateImplantStage(selectedCase.id, 'COMPLETED');
                              }
                            }}
                            className="bg-teal-600 hover:bg-teal-700 text-white px-4 py-2 rounded-xl text-xs font-bold transition-colors shadow-sm flex items-center gap-1"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            تکمیل و رفتن به مرحله بعد
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Complication / Incident Report */}
            <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-700">
              <button className="w-full flex items-center justify-between p-4 bg-red-50 dark:bg-red-900/10 text-red-600 dark:text-red-400 rounded-2xl font-bold text-sm hover:bg-red-100 transition-colors border border-red-100 dark:border-red-900/30">
                <div className="flex items-center gap-2">
                  <TriangleAlert className="w-5 h-5" />
                  ثبت عارضه / شکست ایمپلنت (Complication)
                </div>
                <ChevronRight className="w-5 h-5 rotate-180" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* KPI Modal */}
      {isKpiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-slate-900 w-full max-w-sm rounded-[2rem] shadow-2xl p-6 relative animate-in slide-in-from-bottom-8">
            <button 
              onClick={() => setIsKpiModalOpen(false)}
              className="absolute top-4 left-4 p-2 bg-slate-100 dark:bg-slate-800 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-slate-900 dark:text-white mb-6">آمار ایمپلنت</h3>
            
            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-teal-50/50 dark:bg-teal-900/10 p-4 rounded-2xl border border-teal-100 dark:border-teal-800">
                <p className="text-xs font-bold text-teal-600 mb-1 flex items-center gap-1"><Activity className="w-3.5 h-3.5" /> جاری</p>
                <p className="text-2xl font-black text-teal-700" dir="ltr">
                  {toPersianDigits(implantCases.filter(c => c.stage !== 'COMPLETED').length)}
                </p>
              </div>
              <div className="bg-amber-50/50 dark:bg-amber-900/10 p-4 rounded-2xl border border-amber-200">
                <p className="text-xs font-bold text-amber-600 mb-1 flex items-center gap-1"><Clock className="w-3.5 h-3.5" /> هیلینگ</p>
                <p className="text-2xl font-black text-amber-700" dir="ltr">
                  {toPersianDigits(implantCases.filter(c => c.stage === 'HEALING').length)}
                </p>
              </div>
              <div className="bg-indigo-50/50 dark:bg-indigo-900/10 p-4 rounded-2xl border border-indigo-100 dark:border-indigo-800">
                <p className="text-xs font-bold text-indigo-600 mb-1 flex items-center gap-1"><Package className="w-3.5 h-3.5" /> قالب‌گیری</p>
                <p className="text-2xl font-black text-indigo-700" dir="ltr">
                  {toPersianDigits(implantCases.filter(c => ['IMPRESSION', 'ABUTMENT'].includes(c.stage)).length)}
                </p>
              </div>
              <div className="bg-emerald-50/50 dark:bg-emerald-900/10 p-4 rounded-2xl border border-emerald-100 dark:border-emerald-800">
                <p className="text-xs font-bold text-emerald-600 mb-1 flex items-center gap-1"><ShieldCheck className="w-3.5 h-3.5" /> تکمیل‌شده</p>
                <p className="text-2xl font-black text-emerald-700" dir="ltr">
                  {toPersianDigits(implantCases.filter(c => c.stage === 'COMPLETED').length)}
                </p>
              </div>
            </div>

            <button 
              onClick={() => setIsKpiModalOpen(false)}
              className="w-full py-3 bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white rounded-xl font-bold transition-all"
            >
              بستن
            </button>
          </div>
        </div>
      )}

    </div>
  );
}

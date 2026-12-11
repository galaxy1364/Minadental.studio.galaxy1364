import React, { useState } from 'react';
import { X, Search, FileText, Pill, Plus, Printer, Trash2 } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';

interface PrescriptionModalProps {
  patientName: string;
  onClose: () => void;
  onSave: (prescription: any) => void;
}

const COMMON_DRUGS = [
  { name: 'آموکسی سیلین 500', type: 'کپسول', dosage: 'هر ۸ ساعت' },
  { name: 'ایبوپروفن 400', type: 'قرص', dosage: 'هر ۸ ساعت در صورت درد' },
  { name: 'ژلوفن 400', type: 'کپسول', dosage: 'هر ۸ ساعت در صورت درد' },
  { name: 'مترونیدازول 250', type: 'قرص', dosage: 'هر ۸ ساعت' },
  { name: 'کلرهگزیدین', type: 'دهانشویه', dosage: 'روزی دو بار' },
  { name: 'نوافن', type: 'کپسول', dosage: 'هر ۸ ساعت' },
  { name: 'سفکسیم 400', type: 'کپسول', dosage: 'روزانه یک عدد' },
  { name: 'دگزامتازون', type: 'آمپول', dosage: 'تزریق عضلانی' },
];

const TEMPLATES = [
  { name: 'پس از جراحی/کشیدن', drugs: ['آموکسی سیلین 500', 'ژلوفن 400', 'کلرهگزیدین'] },
  { name: 'عفونت حاد', drugs: ['آموکسی سیلین 500', 'مترونیدازول 250'] },
  { name: 'تسکین درد ساده', drugs: ['ایبوپروفن 400'] },
];

export function PrescriptionModal({ patientName, onClose, onSave }: PrescriptionModalProps) {
  const [search, setSearch] = useState('');
  const [selectedDrugs, setSelectedDrugs] = useState<any[]>([]);

  const filteredDrugs = COMMON_DRUGS.filter(d => d.name.includes(search));

  const handleAddDrug = (drug: any) => {
    triggerHaptic('light');
    if (!selectedDrugs.find(d => d.name === drug.name)) {
      setSelectedDrugs([...selectedDrugs, { ...drug, count: 10 }]);
    }
  };

  const handleApplyTemplate = (template: any) => {
    triggerHaptic('success');
    const newDrugs = template.drugs.map((dName: string) => {
      const baseDrug = COMMON_DRUGS.find(d => d.name === dName);
      return { ...baseDrug, count: 10 };
    });
    setSelectedDrugs(newDrugs);
  };

  return (
    <div
      data-overlay-mode="fullscreen-mobile"
      className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4"
      dir="rtl"
    >
      <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm" onClick={onClose} />
      
      <div className="bg-white dark:bg-slate-900 w-full max-w-3xl rounded-none sm:rounded-3xl shadow-2xl relative z-10 flex flex-col h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[90vh] pt-safe sm:pt-0 pb-safe sm:pb-0 animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 overflow-hidden">
        
        {/* Header */}
        <div className="p-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-teal-50 dark:bg-teal-900/30 text-teal-600 rounded-xl flex items-center justify-center">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-slate-900 dark:text-white">نسخه دیجیتال</h2>
              <p className="text-xs text-slate-500">بیمار: {patientName}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 text-slate-400 hover:text-slate-600 bg-slate-50 hover:bg-slate-800 rounded-full transition-colors">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
          
          {/* Left/Right Sidebar: Search & Templates */}
          <div className="w-full md:w-1/3 border-l border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 p-4 flex flex-col gap-4 overflow-y-auto min-h-0">
            
            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input 
                type="text" 
                placeholder="جستجوی دارو..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full pl-3 pr-9 py-2.5 bg-white dark:bg-slate-800 border-none ring-1 ring-slate-200 dark:ring-slate-700 rounded-xl text-sm focus:ring-2 focus:ring-teal-500"
              />
            </div>

            {/* Templates */}
            {!search && (
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-500 mb-2">قالب‌های آماده تجویز</h3>
                {TEMPLATES.map(t => (
                  <button 
                    key={t.name}
                    onClick={() => handleApplyTemplate(t)}
                    className="w-full text-right p-3 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-teal-500 transition-colors"
                  >
                    <p className="font-bold text-sm text-slate-900 dark:text-white">{t.name}</p>
                    <p className="text-[10px] text-slate-500 mt-1 truncate">{t.drugs.join('، ')}</p>
                  </button>
                ))}
              </div>
            )}

            {/* Drug List */}
            <div className="flex-1">
              <h3 className="text-xs font-bold text-slate-500 mb-2">لیست داروها</h3>
              <div className="space-y-2">
                {filteredDrugs.map(drug => (
                  <button
                    key={drug.name}
                    onClick={() => handleAddDrug(drug)}
                    className="w-full flex items-center justify-between p-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl hover:border-teal-500 transition-colors group"
                  >
                    <div className="text-right">
                      <p className="font-bold text-sm text-slate-900 dark:text-white">{drug.name}</p>
                      <p className="text-[10px] text-slate-500">{drug.type} - {drug.dosage}</p>
                    </div>
                    <Plus className="w-4 h-4 text-slate-400 group-hover:text-teal-600" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Main Content: Prescription Paper */}
          <div className="flex-1 p-4 bg-slate-100 dark:bg-slate-950 overflow-y-auto min-h-0">
            <div className="bg-white dark:bg-slate-900 shadow-sm ring-1 ring-slate-900/5 dark:ring-white/10 rounded-2xl p-6 min-h-[400px]">
              
              {/* Prescription Header */}
              <div className="flex justify-between items-center border-b-2 border-slate-900 dark:border-white pb-4 mb-4">
                <div className="flex flex-col">
                  <h1 className="text-xl font-bold text-slate-900 dark:text-white">دکتر مینا مازندرانی</h1>
                  <span className="text-sm text-slate-600 dark:text-slate-400">جراح - دندانپزشک</span>
                  <span className="text-xs text-slate-500 mt-1">نظام پزشکی: ۱۲۳۴۵</span>
                </div>
                <div className="text-left text-xs font-mono text-slate-500">
                  <p>Date: {toPersianDigits(new Date().toLocaleDateString('fa-IR'))}</p>
                </div>
              </div>

              {/* Patient Info */}
              <div className="mb-6 flex gap-4 text-sm font-bold text-slate-900 dark:text-white">
                <p>بیمار: <span className="font-normal border-b border-dashed border-slate-300 dark:border-slate-700 pb-1">{patientName}</span></p>
              </div>

              {/* Rx Icon */}
              <div className="mb-4">
                <span className="text-4xl font-serif italic font-bold text-slate-900 dark:text-white pr-2">Rx</span>
              </div>

              {/* Drug Items */}
              <div className="space-y-4 px-4">
                {selectedDrugs.length === 0 ? (
                  <p className="text-center text-slate-400 text-sm py-10">دارویی برای تجویز انتخاب نشده است.</p>
                ) : (
                  selectedDrugs.map((drug, index) => (
                    <div key={index} className="group flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 dark:text-white text-sm" dir="ltr">{drug.name}</span>
                          <span className="text-xs text-slate-500 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">{drug.type}</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400 mt-2">دستور مصرف: {drug.dosage}</p>
                      </div>
                      <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-slate-500">تعداد:</span>
                          <input 
                            type="number" 
                            value={drug.count}
                            onChange={e => {
                              const newDrugs = [...selectedDrugs];
                              newDrugs[index].count = e.target.value;
                              setSelectedDrugs(newDrugs);
                            }}
                            className="w-16 px-2 py-1 bg-slate-50 dark:bg-slate-800 border-none rounded text-center text-sm"
                            dir="ltr"
                          />
                        </div>
                        <button 
                          onClick={() => {
                            triggerHaptic('warning');
                            setSelectedDrugs(selectedDrugs.filter((_, i) => i !== index));
                          }}
                          className="p-1.5 text-slate-300 hover:text-red-500 transition-colors opacity-0 group-hover:opacity-100"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 pb-[calc(1rem+env(safe-area-inset-bottom))] border-t border-slate-100 dark:border-slate-800 flex gap-3 bg-white dark:bg-slate-900 rounded-b-3xl shrink-0">
          <button 
            onClick={() => {
              triggerHaptic('success');
              // Would ideally trigger print dialog
            }}
            className="px-6 py-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all flex items-center gap-2"
          >
            <Printer className="w-4 h-4" />
            چاپ PDF
          </button>
          <button 
            onClick={() => {
              triggerHaptic('success');
              onSave(selectedDrugs);
              onClose();
            }}
            disabled={selectedDrugs.length === 0}
            className="flex-1 py-3 bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white rounded-xl font-bold transition-all shadow-lg shadow-teal-600/20"
          >
            ثبت در پرونده بیمار
          </button>
        </div>

      </div>
    </div>
  );
}

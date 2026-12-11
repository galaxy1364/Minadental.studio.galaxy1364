import React from 'react';
import { cn } from '../../utils';
import { Sparkles, AlertCircle, ShieldAlert, Zap, Scissors, Disc, CheckCircle2 } from 'lucide-react';

export interface ClinicalSymbolItem {
  id: string;
  label: string;
  category: 'CONDITION' | 'TREATMENT' | 'PROSTHESIS';
  color: string;
  icon: React.ReactNode;
}

const CLINICAL_SYMBOLS: ClinicalSymbolItem[] = [
  // Conditions
  { id: 'CARIES', label: 'پوسیدگی (Caries)', category: 'CONDITION', color: 'bg-rose-500', icon: <AlertCircle className="w-3 h-3 text-white" /> },
  { id: 'SARRO', label: 'جرم دندان (Sarro)', category: 'CONDITION', color: 'bg-amber-500', icon: <Sparkles className="w-3 h-3 text-white" /> },
  { id: 'FRACTURE', label: 'شکستگی (Fractura)', category: 'CONDITION', color: 'bg-orange-600', icon: <Zap className="w-3 h-3 text-white" /> },
  { id: 'NECROSIS', label: 'نکروز پالپ (Necrosis)', category: 'CONDITION', color: 'bg-purple-600', icon: <ShieldAlert className="w-3 h-3 text-white" /> },
  { id: 'ABSCESS', label: 'آبسه (Absceso)', category: 'CONDITION', color: 'bg-red-600', icon: <AlertCircle className="w-3 h-3 text-white" /> },
  { id: 'MOBILITY', label: 'لقی دندان (Movilidad)', category: 'CONDITION', color: 'bg-yellow-600', icon: <Sparkles className="w-3 h-3 text-white" /> },

  // Treatments
  { id: 'ENDO', label: 'عصب‌کشی (Conducto)', category: 'TREATMENT', color: 'bg-indigo-600', icon: <Zap className="w-3 h-3 text-white" /> },
  { id: 'FILLING', label: 'ترمیم (Obturación)', category: 'TREATMENT', color: 'bg-sky-600', icon: <CheckCircle2 className="w-3 h-3 text-white" /> },
  { id: 'SEALANT', label: 'فیشور سیلانت (Sellanto)', category: 'TREATMENT', color: 'bg-teal-600', icon: <Sparkles className="w-3 h-3 text-white" /> },
  { id: 'EXTRACTION', label: 'کشیدن (Extracción)', category: 'TREATMENT', color: 'bg-gray-700', icon: <Scissors className="w-3 h-3 text-white" /> },

  // Prosthesis & Restorations
  { id: 'CROWN', label: 'روکش (Corona)', category: 'PROSTHESIS', color: 'bg-violet-600', icon: <Disc className="w-3 h-3 text-white" /> },
  { id: 'IMPLANT', label: 'ایمپلنت (Implant)', category: 'PROSTHESIS', color: 'bg-cyan-600', icon: <Disc className="w-3 h-3 text-white" /> },
  { id: 'INLAY', label: 'اینکری/آنلای (Incrustación)', category: 'PROSTHESIS', color: 'bg-blue-600', icon: <Sparkles className="w-3 h-3 text-white" /> },
  { id: 'VENEER', label: 'لمینت/کاریا (Carilla)', category: 'PROSTHESIS', color: 'bg-fuchsia-600', icon: <Sparkles className="w-3 h-3 text-white" /> },
];

interface ClinicalLegendToolbarProps {
  onSelectSymbol?: (symbolId: string) => void;
  selectedSymbolId?: string | null;
}

export function ClinicalLegendToolbar({ onSelectSymbol, selectedSymbolId }: ClinicalLegendToolbarProps) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-3xl p-4 border border-slate-200 dark:border-slate-800 shadow-sm space-y-3" dir="rtl">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2">
          <div className="w-2.5 h-2.5 rounded-full bg-teal-500 animate-pulse" />
          <h4 className="font-black text-xs sm:text-sm text-slate-900 dark:text-white">
            راهنمای علائم بالینی اودونتگرام (Simbología Clínica)
          </h4>
        </div>
        <span className="text-[10px] text-slate-500 dark:text-slate-400">
          برای اعمال سریع روی دندان انتخابی کلیک کنید
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-2">
        {CLINICAL_SYMBOLS.map((item) => {
          const isSelected = selectedSymbolId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSymbol?.(item.id)}
              className={cn(
                'flex items-center gap-2 p-2 rounded-2xl border text-right transition-all duration-200 tactile-key',
                isSelected
                  ? 'border-teal-500 bg-teal-50 dark:bg-teal-950/40 shadow-md ring-2 ring-teal-500/20'
                  : 'border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-800/40 hover:border-slate-300 dark:hover:border-slate-700'
              )}
            >
              <div className={cn('w-6 h-6 rounded-xl flex items-center justify-center shrink-0 shadow-sm', item.color)}>
                {item.icon}
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-bold text-[11px] text-slate-800 dark:text-slate-200 truncate leading-tight">
                  {item.label.split(' ')[0]}
                </p>
                <span className="text-[9px] text-slate-500 dark:text-slate-400 block truncate">
                  {item.category === 'CONDITION' ? 'عارضه' : item.category === 'TREATMENT' ? 'درمان' : 'پروتز'}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}

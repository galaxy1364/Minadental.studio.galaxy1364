import React from 'react';
import { cn, toPersianDigits } from '../../utils';

export type ClinicalSymbolCategory = 'CONDITION' | 'TREATMENT' | 'PROSTHESIS';

export interface ClinicalSymbolItem {
  id: string;
  labelFa: string;
  labelClinical: string;
  category: ClinicalSymbolCategory;
  glyph: React.ReactNode;
}

export const CLINICAL_SYMBOLS: ClinicalSymbolItem[] = [
  // Conditions (عارضه‌ها)
  {
    id: 'CARIES',
    labelFa: 'پوسیدگی',
    labelClinical: 'Caries',
    category: 'CONDITION',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <circle cx="12" cy="12" r="8" className="fill-rose-500/20 stroke-rose-600" strokeWidth="1.6" />
        <path d="M9,10 C11,8 15,9 15,13 C15,15.5 11.5,16.5 9.5,15 C8,13.8 8,11 9,10 Z" className="fill-rose-600" />
      </svg>
    ),
  },
  {
    id: 'SARRO',
    labelFa: 'جرم دندانی',
    labelClinical: 'Sarro',
    category: 'CONDITION',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M5,16 Q12,11 19,16 L17,19 Q12,15 7,19 Z" className="fill-amber-500 stroke-amber-700" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    id: 'FRACTURE',
    labelFa: 'شکستگی',
    labelClinical: 'Fractura',
    category: 'CONDITION',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M16,4 L9,11 L14,13 L8,20" fill="none" className="stroke-rose-600" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'NECROSIS',
    labelFa: 'نکروز پالپ',
    labelClinical: 'Necrosis',
    category: 'CONDITION',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <circle cx="12" cy="12" r="6" className="fill-slate-700 dark:fill-slate-300" />
        <circle cx="12" cy="12" r="2.5" className="fill-rose-500" />
      </svg>
    ),
  },
  {
    id: 'ABSCESS',
    labelFa: 'آبسه اپیکال',
    labelClinical: 'Absceso',
    category: 'CONDITION',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <circle cx="12" cy="12" r="7" className="fill-red-500/25" />
        <path d="M12,6 V18 M6,12 H18" className="stroke-red-600" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'RESORPTION',
    labelFa: 'تحلیل ریشه',
    labelClinical: 'Reabsorción',
    category: 'CONDITION',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M6,15 Q12,9 18,15" fill="none" className="stroke-rose-600" strokeWidth="2" strokeLinecap="round" />
        <path d="M9,15 V19 M15,15 V19" fill="none" className="stroke-rose-500" strokeWidth="1.6" strokeDasharray="2 2" />
      </svg>
    ),
  },
  {
    id: 'PERIAPICAL',
    labelFa: 'ضایعه پری‌اپیکال',
    labelClinical: 'L. periapical',
    category: 'CONDITION',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <circle cx="12" cy="12" r="5.5" fill="none" className="stroke-rose-600" strokeWidth="2" />
        <circle cx="12" cy="12" r="2" className="fill-rose-500" />
      </svg>
    ),
  },
  {
    id: 'MOBILITY',
    labelFa: 'لقی دندان',
    labelClinical: 'Movilidad',
    category: 'CONDITION',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M4,12 H20 M7,9 L4,12 L7,15 M17,9 L20,12 L17,15" fill="none" className="stroke-amber-600" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },

  // Treatments (درمان‌ها)
  {
    id: 'ENDO',
    labelFa: 'عصب‌کشی',
    labelClinical: 'Conducto',
    category: 'TREATMENT',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M12,4 V20" fill="none" className="stroke-orange-600" strokeWidth="3" strokeLinecap="round" />
        <circle cx="12" cy="7" r="2.8" className="fill-orange-500" />
      </svg>
    ),
  },
  {
    id: 'FILLING',
    labelFa: 'ترمیم',
    labelClinical: 'Obturación',
    category: 'TREATMENT',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <rect x="6" y="7" width="12" height="10" rx="3" className="fill-teal-500 stroke-teal-700" strokeWidth="1.4" />
      </svg>
    ),
  },
  {
    id: 'SEALANT',
    labelFa: 'فیشور سیلانت',
    labelClinical: 'Sellante',
    category: 'TREATMENT',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M5,12 Q12,7 19,12 Q12,17 5,12 Z" className="fill-cyan-500/80 stroke-cyan-700" strokeWidth="1.4" />
      </svg>
    ),
  },
  {
    id: 'EXTRACTION',
    labelFa: 'کشیده‌شده',
    labelClinical: 'Extracción',
    category: 'TREATMENT',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M6,6 L18,18 M18,6 L6,18" fill="none" className="stroke-rose-600" strokeWidth="2.5" strokeLinecap="round" />
      </svg>
    ),
  },

  // Prosthesis & Restorations (پروتز و ترمیم‌های پیشرفته)
  {
    id: 'CROWN',
    labelFa: 'روکش',
    labelClinical: 'Corona',
    category: 'PROSTHESIS',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M6,17 L7,9 L12,12 L17,9 L18,17 Z" className="fill-amber-300 stroke-amber-600" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'IMPLANT',
    labelFa: 'ایمپلنت',
    labelClinical: 'Implante',
    category: 'PROSTHESIS',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <rect x="9" y="5" width="6" height="14" rx="1.5" className="fill-sky-600 stroke-slate-800" strokeWidth="1.2" />
        <path d="M8,9 H16 M8,12 H16 M8,15 H16" className="stroke-white" strokeWidth="1.2" />
      </svg>
    ),
  },
  {
    id: 'INLAY',
    labelFa: 'اینله / آنله',
    labelClinical: 'Incrustación',
    category: 'PROSTHESIS',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M7,8 H17 L15,16 H9 Z" className="fill-amber-200 stroke-amber-600" strokeWidth="1.6" strokeLinejoin="round" />
      </svg>
    ),
  },
  {
    id: 'VENEER',
    labelFa: 'لمینت / ونیر',
    labelClinical: 'Carilla',
    category: 'PROSTHESIS',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <rect x="7" y="5" width="10" height="14" rx="3" className="fill-sky-100 stroke-sky-600" strokeWidth="1.8" />
      </svg>
    ),
  },
  {
    id: 'BRACKET',
    labelFa: 'براکت ارتودنسی',
    labelClinical: 'Bracket',
    category: 'PROSTHESIS',
    glyph: (
      <svg viewBox="0 0 24 24" className="w-4 h-4">
        <path d="M3,12 H21" className="stroke-slate-500" strokeWidth="1.6" />
        <rect x="8.5" y="8.5" width="7" height="7" rx="1.2" className="fill-slate-200 stroke-slate-700" strokeWidth="1.4" />
        <circle cx="12" cy="12" r="1.2" className="fill-sky-600" />
      </svg>
    ),
  },
];

const CATEGORY_TITLES: { key: ClinicalSymbolCategory; title: string }[] = [
  { key: 'CONDITION', title: 'عارضه‌ها (Conditions)' },
  { key: 'TREATMENT', title: 'درمان‌ها (Treatments)' },
  { key: 'PROSTHESIS', title: 'پروتز و ترمیم‌های پیشرفته (Prosthesis)' },
];

interface ClinicalLegendToolbarProps {
  onSelectSymbol?: (symbolId: string) => void;
  selectedSymbolId?: string | null;
}

export function ClinicalLegendToolbar({
  onSelectSymbol,
  selectedSymbolId,
}: ClinicalLegendToolbarProps) {
  return (
    <div
      data-testid="clinical-legend-toolbar"
      className="bg-slate-50/70 dark:bg-slate-900/70 rounded-2xl p-3.5 border border-slate-200/80 dark:border-slate-800 space-y-3"
      dir="rtl"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 dark:border-slate-800 pb-2">
        <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-100">
          <span>راهنمای علائم بالینی اودونتگرام</span>
          <span aria-hidden="true" className="text-slate-400">·</span>
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 tabular-nums">
            {toPersianDigits(CLINICAL_SYMBOLS.length)} نماد استاندارد
          </span>
        </div>
        <span className="text-[11px] text-slate-500 dark:text-slate-400">
          {selectedSymbolId
            ? 'ابزار علامت بالینی فعال است — برای پاک‌کردن دوباره بزنید'
            : 'برای اعمال علامت یا فیلتر دندان‌های مرتبط انتخاب کنید'}
        </span>
      </div>

      <div className="space-y-2.5">
        {CATEGORY_TITLES.map((cat) => {
          const items = CLINICAL_SYMBOLS.filter((s) => s.category === cat.key);
          return (
            <div key={cat.key} className="space-y-1.5">
              <div className="text-[10px] font-black tracking-wide text-slate-500 dark:text-slate-400">
                {cat.title}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8 gap-1.5">
                {items.map((item) => {
                  const isSelected = selectedSymbolId === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`clinical-symbol-${item.id}`}
                      onClick={() => onSelectSymbol?.(isSelected ? '' : item.id)}
                      className={cn(
                        'flex items-center gap-2 px-2.5 py-2 rounded-xl border text-right transition-all duration-150 min-h-[40px]',
                        isSelected
                          ? 'border-teal-600 bg-teal-50 dark:bg-teal-950/50 text-teal-900 dark:text-teal-100 ring-2 ring-teal-500/20'
                          : 'border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900/90 hover:border-slate-300 dark:hover:border-slate-700 text-slate-800 dark:text-slate-200'
                      )}
                    >
                      <span className="w-6 h-6 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center shrink-0">
                        {item.glyph}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-bold text-[11px] truncate leading-tight">
                          {item.labelFa}
                        </span>
                        <span className="block text-[9px] text-slate-400 dark:text-slate-500 font-mono truncate">
                          {item.labelClinical}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

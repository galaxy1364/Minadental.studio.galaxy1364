import React, { useState } from 'react';
import { BellRing, Search, X, ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { RemindersManager } from '../components/finance/RemindersManager';
import { useAppStore } from '../store';
import { toEnglishDigits, triggerHaptic } from '../utils';

export default function Reminders() {
  const { canViewFinance } = useAppStore();
  const [searchQuery, setSearchQuery] = useState('');

  return (
    <div
      data-testid="reminders-command-page"
      className="pb-24 pt-2 px-2.5 sm:px-4 max-w-6xl mx-auto space-y-3"
      dir="rtl"
    >
      {/* Top Module Command Bar */}
      <section className="liquid-glass rounded-3xl border border-slate-200/80 dark:border-slate-800 p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-red-600/12 dark:bg-red-500/20 text-red-700 dark:text-red-300 flex items-center justify-center shrink-0">
              <BellRing className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white truncate">
                مرکز فرماندهی یادآوری‌های هوشمند کلینیک
              </h1>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                {canViewFinance
                  ? 'پایش چندروزقبل چک صیادی، اقساط، نوبت، مراحل ایمپلنت، SLA لابراتوار و موجودی انبار'
                  : 'پایش چندروزقبل نوبت‌ها، مراحل جراحی/هیلینگ ایمپلنت، تحویل لابراتوار و موجودی انبار'}
              </p>
            </div>
          </div>

          <Link
            to="/"
            onClick={() => triggerHaptic('light')}
            className="tactile-key sm:hidden h-8 px-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-[11px] font-bold flex items-center gap-1 shrink-0"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            داشبورد
          </Link>
        </div>

        {/* Search Input with Persian/English Digit Normalization */}
        <div className="flex items-center gap-2">
          <div className="relative flex-1 sm:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              data-testid="reminders-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(toEnglishDigits(e.target.value))}
              placeholder="جست‌وجوی بیمار، چک، لابراتوار یا ایمپلنت..."
              className="w-full h-9 pr-8 pl-7 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-teal-500"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute left-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="پاک کردن جست‌وجو"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <Link
            to="/"
            onClick={() => triggerHaptic('light')}
            className="tactile-key hidden sm:flex h-9 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold items-center gap-1 shrink-0"
          >
            <ArrowRight className="w-3.5 h-3.5" />
            بازگشت به داشبورد
          </Link>
        </div>
      </section>

      <RemindersManager searchQuery={searchQuery} />
    </div>
  );
}

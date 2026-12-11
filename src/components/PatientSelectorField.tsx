import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Search, User, Clock, Check, X, ChevronDown, Phone } from 'lucide-react';
import { useAppStore } from '../store';
import { cn, searchPatients, toPersianDigits, triggerHaptic } from '../utils';
import type { Patient } from '../types';

export type PatientPickerAccent =
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'amber'
  | 'emerald'
  | 'fuchsia'
  | 'cyan'
  | 'teal'
  | 'red';

const ACCENT_MAP: Record<
  PatientPickerAccent,
  {
    ring: string;
    activeCard: string;
    avatarBg: string;
    chipActive: string;
    badge: string;
  }
> = {
  sky: {
    ring: 'focus:ring-sky-500 ring-sky-200 dark:ring-sky-800',
    activeCard: 'bg-sky-50 dark:bg-sky-950/40 ring-2 ring-sky-600 border-sky-600',
    avatarBg: 'bg-sky-100 dark:bg-sky-900/50 text-sky-700 dark:text-sky-300',
    chipActive: 'bg-sky-600 text-white border-sky-600',
    badge: 'bg-sky-100/80 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300',
  },
  indigo: {
    ring: 'focus:ring-indigo-500 ring-indigo-200 dark:ring-indigo-800',
    activeCard: 'bg-indigo-50 dark:bg-indigo-950/40 ring-2 ring-indigo-600 border-indigo-600',
    avatarBg: 'bg-indigo-100 dark:bg-indigo-900/50 text-indigo-700 dark:text-indigo-300',
    chipActive: 'bg-indigo-600 text-white border-indigo-600',
    badge: 'bg-indigo-100/80 dark:bg-indigo-900/40 text-indigo-700 dark:text-indigo-300',
  },
  violet: {
    ring: 'focus:ring-violet-500 ring-violet-200 dark:ring-violet-800',
    activeCard: 'bg-violet-50 dark:bg-violet-950/40 ring-2 ring-violet-600 border-violet-600',
    avatarBg: 'bg-violet-100 dark:bg-violet-900/50 text-violet-700 dark:text-violet-300',
    chipActive: 'bg-violet-600 text-white border-violet-600',
    badge: 'bg-violet-100/80 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300',
  },
  amber: {
    ring: 'focus:ring-amber-500 ring-amber-200 dark:ring-amber-800',
    activeCard: 'bg-amber-50 dark:bg-amber-950/40 ring-2 ring-amber-600 border-amber-600',
    avatarBg: 'bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300',
    chipActive: 'bg-amber-600 text-white border-amber-600',
    badge: 'bg-amber-100/80 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300',
  },
  emerald: {
    ring: 'focus:ring-emerald-500 ring-emerald-200 dark:ring-emerald-800',
    activeCard: 'bg-emerald-50 dark:bg-emerald-950/40 ring-2 ring-emerald-600 border-emerald-600',
    avatarBg: 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-700 dark:text-emerald-300',
    chipActive: 'bg-emerald-600 text-white border-emerald-600',
    badge: 'bg-emerald-100/80 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300',
  },
  fuchsia: {
    ring: 'focus:ring-fuchsia-500 ring-fuchsia-200 dark:ring-fuchsia-800',
    activeCard: 'bg-fuchsia-50 dark:bg-fuchsia-950/40 ring-2 ring-fuchsia-600 border-fuchsia-600',
    avatarBg: 'bg-fuchsia-100 dark:bg-fuchsia-900/50 text-fuchsia-700 dark:text-fuchsia-300',
    chipActive: 'bg-fuchsia-600 text-white border-fuchsia-600',
    badge: 'bg-fuchsia-100/80 dark:bg-fuchsia-900/40 text-fuchsia-700 dark:text-fuchsia-300',
  },
  cyan: {
    ring: 'focus:ring-cyan-500 ring-cyan-200 dark:ring-cyan-800',
    activeCard: 'bg-cyan-50 dark:bg-cyan-950/40 ring-2 ring-cyan-600 border-cyan-600',
    avatarBg: 'bg-cyan-100 dark:bg-cyan-900/50 text-cyan-700 dark:text-cyan-300',
    chipActive: 'bg-cyan-600 text-white border-cyan-600',
    badge: 'bg-cyan-100/80 dark:bg-cyan-900/40 text-cyan-700 dark:text-cyan-300',
  },
  teal: {
    ring: 'focus:ring-teal-500 ring-teal-200 dark:ring-teal-800',
    activeCard: 'bg-teal-50 dark:bg-teal-950/40 ring-2 ring-teal-600 border-teal-600',
    avatarBg: 'bg-teal-100 dark:bg-teal-900/50 text-teal-700 dark:text-teal-300',
    chipActive: 'bg-teal-600 text-white border-teal-600',
    badge: 'bg-teal-100/80 dark:bg-teal-900/40 text-teal-700 dark:text-teal-300',
  },
  red: {
    ring: 'focus:ring-red-500 ring-red-200 dark:ring-red-800',
    activeCard: 'bg-red-50 dark:bg-red-950/40 ring-2 ring-red-600 border-red-600',
    avatarBg: 'bg-red-100 dark:bg-red-900/50 text-red-700 dark:text-red-300',
    chipActive: 'bg-red-600 text-white border-red-600',
    badge: 'bg-red-100/80 dark:bg-red-900/40 text-red-700 dark:text-red-300',
  },
};

export function useRecentPatients(limit = 8): Patient[] {
  const { patients, appointments, treatmentRecords } = useAppStore();

  return useMemo(() => {
    const latestTouch = new Map<string, number>();

    patients.forEach((p) => {
      const ts = p.createdAt ? new Date(p.createdAt).getTime() : 0;
      latestTouch.set(p.id, Number.isFinite(ts) ? ts : 0);
    });

    appointments.forEach((a) => {
      if (!a.patientId) return;
      const ts = new Date(a.date).getTime();
      if (Number.isFinite(ts)) {
        latestTouch.set(a.patientId, Math.max(latestTouch.get(a.patientId) || 0, ts));
      }
    });

    treatmentRecords.forEach((t) => {
      const ts = new Date(t.date).getTime();
      if (Number.isFinite(ts)) {
        latestTouch.set(t.patientId, Math.max(latestTouch.get(t.patientId) || 0, ts));
      }
    });

    return [...patients]
      .sort((a, b) => (latestTouch.get(b.id) || 0) - (latestTouch.get(a.id) || 0))
      .slice(0, limit);
  }, [patients, appointments, treatmentRecords, limit]);
}

interface PatientSelectorFieldProps {
  value: string;
  onChange: (patientId: string, patient?: Patient) => void;
  label?: string;
  placeholder?: string;
  allowEmpty?: boolean;
  emptyLabel?: string;
  accent?: PatientPickerAccent;
  testId?: string;
}

/**
 * Keyboard-safe, spacious RTL Patient Selector with live normalized Persian search
 * and automatic "بیماران اخیر" (Recent Patients) list across all clinic modules.
 */
export function PatientSelectorField({
  value,
  onChange,
  label,
  placeholder = 'انتخاب یا جست‌وجوی بیمار...',
  allowEmpty = false,
  emptyLabel = 'انتخاب نشده (اختیاری)',
  accent = 'sky',
  testId = 'patient-selector-field',
}: PatientSelectorFieldProps) {
  const { patients } = useAppStore();
  const recentPatients = useRecentPatients(8);
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const palette = ACCENT_MAP[accent] || ACCENT_MAP.sky;

  const selectedPatient = useMemo(
    () => (value ? patients.find((p) => p.id === value) || null : null),
    [patients, value]
  );

  const visibleList = useMemo(() => {
    if (!query.trim()) return recentPatients;
    return searchPatients(patients, query).slice(0, 15);
  }, [patients, recentPatients, query]);

  const handleSelect = (patientId: string) => {
    triggerHaptic('light');
    const found = patients.find((p) => p.id === patientId);
    onChange(patientId, found);
    setIsOpen(false);
    setQuery('');
  };

  return (
    <div dir="rtl" className="w-full">
      {label && (
        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1.5">{label}</label>
      )}

      <button
        type="button"
        data-testid={testId}
        onClick={() => {
          triggerHaptic('light');
          setIsOpen(true);
        }}
        className={cn(
          'w-full px-3.5 py-2.5 bg-slate-50 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-xl text-right flex items-center justify-between gap-2 transition-all hover:bg-white dark:hover:bg-slate-800',
          palette.ring
        )}
      >
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center shrink-0 font-black text-xs', palette.avatarBg)}>
            {selectedPatient ? selectedPatient.firstName?.[0] || <User className="w-4 h-4" /> : <Search className="w-4 h-4" />}
          </div>
          {selectedPatient ? (
            <div className="min-w-0 flex-1">
              <p className="text-xs sm:text-sm font-black text-slate-900 dark:text-white leading-snug break-words">
                {selectedPatient.firstName} {selectedPatient.lastName}
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                {toPersianDigits(selectedPatient.mobile)} · پرونده {toPersianDigits(selectedPatient.fileNumber)}
              </p>
            </div>
          ) : (
            <span className="text-xs sm:text-sm font-medium text-slate-500 dark:text-slate-400">{placeholder}</span>
          )}
        </div>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {isOpen &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            data-testid={`${testId}-portal`}
            data-overlay-mode="fullscreen-mobile"
            dir="rtl"
            role="dialog"
            aria-modal="true"
            aria-label="جست‌وجو و انتخاب بیمار"
            className="fixed inset-0 z-[150] bg-slate-900/55 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
            onClick={() => setIsOpen(false)}
          >
            <div
              className="bg-white dark:bg-slate-900 w-full sm:max-w-lg rounded-none sm:rounded-3xl shadow-2xl border border-slate-200/80 dark:border-slate-700 flex flex-col h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[90dvh] pt-safe sm:pt-0 overflow-hidden animate-in slide-in-from-bottom-4 sm:zoom-in-95 duration-150"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2">
                  <div className={cn('w-8 h-8 rounded-xl flex items-center justify-center', palette.avatarBg)}>
                    <User className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-sm font-black text-slate-900 dark:text-white">انتخاب و جست‌وجوی بیمار</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {query.trim()
                        ? `${toPersianDigits(visibleList.length)} نتیجه یافت شد`
                        : `بیماران اخیر (${toPersianDigits(recentPatients.length)} پرونده فعال)`}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsOpen(false)}
                  aria-label="بستن انتخاب بیمار"
                  className="p-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    autoFocus
                    data-testid={`${testId}-search-input`}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="نام کامل بیمار، شماره موبایل، شماره پرونده یا کد ملی..."
                    className={cn(
                      'w-full pr-10 pl-9 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white outline-none focus:ring-2',
                      palette.ring
                    )}
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery('')}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 pb-[calc(1rem+env(safe-area-inset-bottom))] space-y-2 min-h-0">
                {allowEmpty && (
                  <button
                    type="button"
                    onClick={() => handleSelect('')}
                    className={cn(
                      'w-full px-3.5 py-2.5 rounded-xl text-right text-xs font-bold border transition-all',
                      !value
                        ? palette.activeCard
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                    )}
                  >
                    {emptyLabel}
                  </button>
                )}

                {!query.trim() && recentPatients.length > 0 && (
                  <div className="flex items-center gap-1.5 px-1 text-[11px] font-black text-slate-500 dark:text-slate-400">
                    <Clock className="w-3.5 h-3.5" />
                    <span>بیماران اخیر و مراجعین فعال</span>
                  </div>
                )}

                {visibleList.length === 0 ? (
                  <div className="py-10 text-center space-y-1">
                    <p className="text-sm font-bold text-slate-600 dark:text-slate-300">بیماری با این مشخصات یافت نشد</p>
                    <p className="text-xs text-slate-400">نام، موبایل یا شماره پرونده دیگری را امتحان کنید.</p>
                  </div>
                ) : (
                  visibleList.map((p) => {
                    const isSelected = value === p.id;
                    return (
                      <button
                        type="button"
                        key={p.id}
                        data-testid={`${testId}-option-${p.id}`}
                        onClick={() => handleSelect(p.id)}
                        className={cn(
                          'w-full flex items-center justify-between gap-3 p-3 rounded-2xl border text-right transition-all',
                          isSelected
                            ? palette.activeCard
                            : 'bg-white dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700/70 hover:bg-slate-50 dark:hover:bg-slate-800'
                        )}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0', palette.avatarBg)}>
                            {p.firstName?.[0] || 'ب'}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-black text-slate-900 dark:text-white leading-snug break-words">
                              {p.firstName} {p.lastName}
                            </p>
                            <div className="flex items-center flex-wrap gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                              <span className="font-mono flex items-center gap-1">
                                <Phone className="w-3 h-3" />
                                {toPersianDigits(p.mobile)}
                              </span>
                              <span>·</span>
                              <span className={cn('px-1.5 py-0.5 rounded-md font-mono font-bold text-[10px]', palette.badge)}>
                                پرونده {toPersianDigits(p.fileNumber)}
                              </span>
                            </div>
                          </div>
                        </div>
                        {isSelected && <Check className="w-5 h-5 shrink-0 text-current" />}
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

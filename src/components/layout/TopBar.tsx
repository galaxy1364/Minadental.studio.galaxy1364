import React, { useState, useMemo, useRef, useEffect } from 'react';
import {
  UserCircle,
  Search,
  Settings,
  Bot,
  Package,
  WifiOff,
  LogOut,
  UserPlus,
  X,
  Calendar,
  FileText,
  CreditCard,
  PhoneCall,
} from 'lucide-react';
import { useAppStore } from '../../store';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { NotificationsPopover } from '../NotificationsPopover';
import { PWAInstallButton } from '../PWAInstallPrompt';
import { cn, searchPatients, toPersianDigits, triggerHaptic } from '../../utils';
import { useRecentPatients } from '../PatientSelectorField';
import { normalizeMobile } from '../../utils/appointmentEngine';
import { getPatientFinancialSummary } from '../../utils/financeEngine';
import { getModuleThemeByPath } from '../../config/moduleThemes';
import type { Role } from '../../types';

const ROLE_LABELS_FA: Record<Role, string> = {
  MANAGER: 'مدیر کلینیک',
  DOCTOR: 'پزشک معالج',
  SECRETARY: 'منشی و پذیرش',
  ASSISTANT: 'دستیار دندانپزشک',
  ACCOUNTANT: 'حسابدار',
  LAB: 'مسئول لابراتوار',
  INVENTORY: 'انباردار',
};

export function TopBar() {
  const {
    currentUser,
    logout,
    patients,
    appointments,
    cheques,
    installmentPlans,
    treatmentRecords,
    financeTransactions,
    labOrders,
    implantCases,
    doctorPayouts,
  } = useAppStore();
  const isOnline = useNetworkStatus();
  const navigate = useNavigate();
  const location = useLocation();
  const activeTheme = useMemo(() => getModuleThemeByPath(location.pathname), [location.pathname]);

  useEffect(() => {
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', activeTheme.accentHex);
  }, [activeTheme.accentHex]);

  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCallerOpen, setIsCallerOpen] = useState(false);
  const [globalQuery, setGlobalQuery] = useState('');
  const [callerPhone, setCallerPhone] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);
  const callerInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isSearchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 50);
    }
  }, [isSearchOpen]);

  useEffect(() => {
    if (isCallerOpen) {
      setTimeout(() => callerInputRef.current?.focus(), 50);
    }
  }, [isCallerOpen]);

  const normalizedCaller = useMemo(() => normalizeMobile(callerPhone), [callerPhone]);
  const callerMatchedPatient = useMemo(() => {
    if (normalizedCaller.length < 7) return null;
    return (
      patients.find((p) => {
        const pm = normalizeMobile(p.mobile);
        return pm === normalizedCaller || (pm.length >= 10 && normalizedCaller.length >= 10 && pm.slice(-10) === normalizedCaller.slice(-10));
      }) || null
    );
  }, [normalizedCaller, patients]);

  const callerPatientBalance = useMemo(() => {
    if (!callerMatchedPatient) return 0;
    return getPatientFinancialSummary(
      callerMatchedPatient.id,
      treatmentRecords,
      financeTransactions,
      cheques,
      installmentPlans
    ).remainingDebt;
  }, [callerMatchedPatient, treatmentRecords, financeTransactions, cheques, installmentPlans]);

  const recentPatients = useRecentPatients(6);

  const searchResults = useMemo(() => {
    const q = globalQuery.trim().toLowerCase();
    if (!q) return { patients: [], tracking: [] as Array<{ code: string; label: string; to: string; kind: string }> };

    const matchedPatients = searchPatients(patients, globalQuery).slice(0, 8);

    const trackingMatches: Array<{ code: string; label: string; to: string; kind: string }> = [];

    appointments.forEach((a) => {
      if (a.trackingCode?.toLowerCase().includes(q)) {
        trackingMatches.push({
          code: a.trackingCode,
          label: `نوبت: ${a.type}`,
          to: `/appointments?q=${encodeURIComponent(a.trackingCode)}`,
          kind: 'نوبت',
        });
      }
    });
    cheques.forEach((c) => {
      if (c.trackingCode?.toLowerCase().includes(q) || c.sayadiNumber.includes(q)) {
        trackingMatches.push({
          code: c.trackingCode || c.sayadiNumber,
          label: `چک: ${c.issuerName} (${c.bankName})`,
          to: `/finance`,
          kind: 'چک',
        });
      }
    });
    installmentPlans.forEach((pl) => {
      if (pl.trackingCode?.toLowerCase().includes(q)) {
        trackingMatches.push({
          code: pl.trackingCode,
          label: `طرح اقساط: ${pl.title}`,
          to: `/finance`,
          kind: 'اقساط',
        });
      }
    });
    treatmentRecords.forEach((t) => {
      if (t.trackingCode?.toLowerCase().includes(q)) {
        trackingMatches.push({
          code: t.trackingCode,
          label: `درمان: ${t.title}`,
          to: `/patients/${t.patientId}`,
          kind: 'درمان',
        });
      }
    });
    financeTransactions.forEach((tx) => {
      if (tx.trackingCode?.toLowerCase().includes(q)) {
        trackingMatches.push({
          code: tx.trackingCode,
          label: `تراکنش: ${tx.description || 'پرداخت'}`,
          to: `/finance`,
          kind: 'مالی',
        });
      }
    });
    labOrders.forEach((l) => {
      if (l.trackingCode?.toLowerCase().includes(q)) {
        trackingMatches.push({
          code: l.trackingCode,
          label: `لابراتوار: ${l.labName}${l.toothNumber ? ` (${l.toothNumber})` : ''}`,
          to: `/lab?q=${encodeURIComponent(l.trackingCode)}`,
          kind: 'لابراتوار',
        });
      }
    });
    implantCases.forEach((imp) => {
      if (imp.trackingCode?.toLowerCase().includes(q)) {
        trackingMatches.push({
          code: imp.trackingCode,
          label: `ایمپلنت: ${imp.brand} (${imp.toothNumber})`,
          to: `/implants?q=${encodeURIComponent(imp.trackingCode)}`,
          kind: 'ایمپلنت',
        });
      }
    });
    doctorPayouts.forEach((po) => {
      if (po.trackingCode?.toLowerCase().includes(q)) {
        trackingMatches.push({
          code: po.trackingCode,
          label: `تسویه پزشک: ${toPersianDigits(po.amount.toLocaleString())} تومان`,
          to: `/finance?tab=DOCTOR_SHARE`,
          kind: 'تسویه',
        });
      }
    });

    return {
      patients: matchedPatients,
      tracking: trackingMatches.slice(0, 8),
    };
  }, [
    globalQuery,
    patients,
    appointments,
    cheques,
    installmentPlans,
    treatmentRecords,
    financeTransactions,
    labOrders,
    implantCases,
    doctorPayouts,
  ]);

  const roleLabel = currentUser?.role ? ROLE_LABELS_FA[currentUser.role] || 'کاربر کلینیک' : 'مدیر کلینیک';

  return (
    <header className="sticky top-0 z-40 liquid-glass border-x-0 border-t-0 flex flex-col">
      <div className={cn('h-[3px] w-full bg-gradient-to-l transition-colors duration-300', activeTheme.topAccentBar)} />
      {!isOnline && (
        <div className="bg-red-500 text-white text-xs py-1 px-4 text-center flex items-center justify-center gap-2">
          <WifiOff className="w-3 h-3" />
          <span>شما آفلاین هستید. تغییرات در دستگاه ذخیره و پس از اتصال همگام‌سازی خواهند شد.</span>
        </div>
      )}
      <div className="flex items-center justify-between px-2 sm:px-4 py-2 max-w-7xl mx-auto w-full relative">
        <Link to="/" onClick={() => triggerHaptic('light')} className="tactile-key flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-purple-400 via-violet-500 to-teal-500 flex items-center justify-center text-white font-black shadow-md shadow-purple-500/20 text-lg sm:text-xl">
            M
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white leading-tight tracking-tight">مینادنتال</h1>
            <p className={cn('text-[10px] sm:text-xs font-bold transition-colors', activeTheme.activeText)}>
              {activeTheme.label} • سامانه کلینیک
            </p>
          </div>
        </Link>

        <div className="flex items-center gap-1 sm:gap-2">
          <Link
            to="/inventory"
            title="انبار و تجهیزات"
            className="hidden sm:flex p-1.5 text-gray-500 hover:text-orange-600 dark:text-gray-400 dark:hover:text-orange-400 rounded-full hover:bg-orange-50 dark:hover:bg-orange-900/30 transition-colors"
          >
            <Package className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <button
            type="button"
            data-testid="topbar-caller-btn"
            aria-label="تشخیص تماس ورودی و نوبت سریع"
            title="تشخیص تماس ورودی (شماره بیمار)"
            onClick={() => {
              triggerHaptic('light');
              setIsAccountOpen(false);
              setIsSearchOpen(false);
              setIsCallerOpen((v) => !v);
            }}
            className="flex p-1.5 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 rounded-full hover:bg-emerald-50 dark:hover:bg-emerald-900/30 transition-colors"
          >
            <PhoneCall className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <button
            type="button"
            data-testid="topbar-search-btn"
            aria-label="جستجوی سریع سراسری"
            title="جستجوی سریع بیمار یا کد پیگیری"
            onClick={() => {
              triggerHaptic('light');
              setIsAccountOpen(false);
              setIsCallerOpen(false);
              setIsSearchOpen((v) => !v);
            }}
            className="flex p-1.5 text-gray-500 hover:text-teal-600 dark:text-gray-400 dark:hover:text-teal-300 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <Link
            to="/ai-assistant"
            title="دستیار هوشمند"
            className="hidden sm:flex p-1.5 text-violet-600 hover:text-violet-700 dark:text-violet-400 dark:hover:text-violet-300 rounded-full hover:bg-violet-50 dark:hover:bg-violet-900/30 transition-colors bg-violet-50/50 dark:bg-violet-900/10"
          >
            <Bot className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <NotificationsPopover />
          <Link
            to="/settings"
            title="تنظیمات"
            className="hidden sm:flex p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
          >
            <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <div className="h-6 sm:h-8 w-px bg-gray-200 dark:bg-gray-700 mx-0.5 sm:mx-1" />

          {/* User Account Trigger */}
          <div className="relative">
            <button
              type="button"
              data-testid="topbar-account-btn"
              aria-label="حساب کاربری"
              onClick={() => {
                triggerHaptic('light');
                setIsSearchOpen(false);
                setIsCallerOpen(false);
                setIsAccountOpen((v) => !v);
              }}
              className="flex items-center gap-1.5 p-1 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
            >
              <UserCircle className="w-7 h-7 sm:w-8 sm:h-8 text-violet-600 dark:text-violet-400" />
            </button>

            {isAccountOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsAccountOpen(false)} />
                <div
                  data-testid="topbar-account-popover"
                  dir="rtl"
                  className="absolute left-0 top-full mt-2 w-64 z-50 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
                    <div className="min-w-0">
                      <p className="font-black text-sm text-slate-900 dark:text-white truncate">
                        {currentUser?.name || 'دکتر مهدی امیری'}
                      </p>
                      <span className="inline-block mt-1 px-2 py-0.5 rounded-lg bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[10px] font-bold">
                        {roleLabel}
                      </span>
                      {(currentUser?.email || currentUser?.mobile) && (
                        <p className="text-[11px] text-slate-500 mt-1 truncate" dir="ltr">
                          {currentUser.email || toPersianDigits(currentUser.mobile || '')}
                        </p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsAccountOpen(false)}
                      className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <PWAInstallButton compact />
                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountOpen(false);
                        navigate('/hr');
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors"
                    >
                      <UserPlus className="w-4 h-4 text-indigo-600" />
                      افزودن یا تغییر کاربر کلینیک
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic('medium');
                        setIsAccountOpen(false);
                        logout();
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-300 text-xs font-bold transition-colors"
                    >
                      <LogOut className="w-4 h-4" />
                      خروج از حساب
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        {/* Global Quick Search Popover */}
        {isSearchOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsSearchOpen(false)} />
            <div
              dir="rtl"
              className="absolute left-2 right-2 sm:left-4 sm:right-auto sm:w-96 top-full mt-2 z-50 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-700 p-3 space-y-2.5"
            >
              <div className="relative flex items-center">
                <Search className="w-4 h-4 text-slate-400 absolute right-3" />
                <input
                  ref={searchInputRef}
                  data-testid="topbar-global-search-input"
                  type="text"
                  value={globalQuery}
                  onChange={(e) => setGlobalQuery(e.target.value)}
                  placeholder="جستجوی بیمار، پرونده یا کد پیگیری (APT/TRT/CHQ/INS/PAY/LAB/IMP/DPO)..."
                  className="w-full pr-9 pl-8 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 text-xs font-medium outline-none focus:ring-2 focus:ring-teal-500"
                />
                {globalQuery && (
                  <button
                    type="button"
                    onClick={() => setGlobalQuery('')}
                    className="absolute left-2 p-1 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div data-testid="topbar-search-results" className="max-h-80 overflow-y-auto space-y-1.5">
                {!globalQuery.trim() ? (
                  recentPatients.length > 0 ? (
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400 px-1">
                        بیماران اخیر و مراجعین فعال
                      </p>
                      {recentPatients.map((p) => (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => {
                            setIsSearchOpen(false);
                            setGlobalQuery('');
                            navigate(`/patients/${p.id}`);
                          }}
                          className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-sky-900/20 text-right transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <FileText className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                            <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug break-words">
                              {p.firstName} {p.lastName}
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-slate-500 shrink-0">
                            {toPersianDigits(p.fileNumber)}
                          </span>
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="text-[11px] text-slate-400 text-center py-3">
                      نام بیمار، شماره موبایل، شماره پرونده یا کد پیگیری را وارد کنید.
                    </p>
                  )
                ) : searchResults.patients.length === 0 && searchResults.tracking.length === 0 ? (
                  <p className="text-[11px] text-slate-400 text-center py-3">موردی یافت نشد.</p>
                ) : (
                  <>
                    {searchResults.patients.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => {
                          setIsSearchOpen(false);
                          setGlobalQuery('');
                          navigate(`/patients/${p.id}`);
                        }}
                        className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl hover:bg-sky-50 dark:hover:bg-sky-900/20 text-right transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <FileText className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                          <span className="text-xs font-bold text-slate-900 dark:text-white leading-snug break-words">
                            {p.firstName} {p.lastName}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-500 shrink-0">
                          {toPersianDigits(p.fileNumber)}
                        </span>
                      </button>
                    ))}
                    {searchResults.tracking.map((item, idx) => (
                      <button
                        key={`${item.code}-${idx}`}
                        type="button"
                        onClick={() => {
                          setIsSearchOpen(false);
                          setGlobalQuery('');
                          navigate(item.to);
                        }}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-xl hover:bg-violet-50 dark:hover:bg-violet-900/20 text-right transition-colors"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {item.kind === 'نوبت' ? (
                            <Calendar className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                          ) : (
                            <CreditCard className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                          )}
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {item.label}
                          </span>
                        </div>
                        <span dir="ltr" className="text-[10px] font-mono font-bold text-violet-600 shrink-0">
                          {item.code}
                        </span>
                      </button>
                    ))}
                  </>
                )}
              </div>
            </div>
          </>
        )}

        {/* Incoming Call / Quick Caller ID Popover */}
        {isCallerOpen && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setIsCallerOpen(false)} />
            <div
              data-testid="topbar-caller-popover"
              dir="rtl"
              className="absolute left-2 right-2 sm:left-4 sm:right-auto sm:w-96 top-full mt-2 z-50 bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-emerald-200 dark:border-emerald-800 p-4 space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-emerald-100 dark:bg-emerald-900/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <PhoneCall className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-black text-xs text-slate-900 dark:text-white">تشخیص تماس ورودی بیمار</h3>
                    <p className="text-[10px] text-slate-500">شماره تماس‌گیرنده را وارد کنید (پشتیبانی از اعداد فارسی و +98)</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCallerOpen(false)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <input
                ref={callerInputRef}
                data-testid="topbar-caller-input"
                type="tel"
                dir="ltr"
                value={callerPhone}
                onChange={(e) => setCallerPhone(e.target.value)}
                placeholder="09123456789"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold outline-none focus:ring-2 focus:ring-emerald-500 text-center"
              />

              {normalizedCaller.length < 7 ? (
                <p className="text-[11px] text-slate-400 text-center py-2">
                  حداقل ۷ رقم شماره تماس را وارد کنید تا پرونده یا پیشنهاد نوبت نمایش داده شود.
                </p>
              ) : callerMatchedPatient ? (
                <div
                  data-testid="caller-match-card"
                  className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-black text-sm text-slate-900 dark:text-white">
                        {callerMatchedPatient.firstName} {callerMatchedPatient.lastName}
                      </p>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                        پرونده {toPersianDigits(callerMatchedPatient.fileNumber)} •{' '}
                        {callerPatientBalance > 0
                          ? `مانده بدهی: ${toPersianDigits(callerPatientBalance.toLocaleString())} تومان`
                          : 'تسویه کامل'}
                      </p>
                    </div>
                    <span className="px-2 py-0.5 rounded-lg bg-emerald-600 text-white text-[10px] font-bold">
                      پرونده موجود
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setIsCallerOpen(false);
                        setCallerPhone('');
                        navigate(`/appointments?patientId=${encodeURIComponent(callerMatchedPatient.id)}`);
                      }}
                      className="py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <Calendar className="w-3.5 h-3.5" />
                      ثبت نوبت سریع
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setIsCallerOpen(false);
                        setCallerPhone('');
                        navigate(`/patients/${callerMatchedPatient.id}`);
                      }}
                      className="py-2 px-3 rounded-xl bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-emerald-200 dark:border-emerald-700 text-xs font-bold flex items-center justify-center gap-1"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      باز کردن پرونده
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 space-y-2.5">
                  <p className="text-xs font-bold text-amber-800 dark:text-amber-200">
                    پرونده‌ای با شماره <span dir="ltr" className="font-mono">{normalizedCaller}</span> یافت نشد.
                  </p>
                  <button
                    type="button"
                    data-testid="caller-book-new-btn"
                    onClick={() => {
                      const targetPhone = normalizedCaller;
                      setIsCallerOpen(false);
                      setCallerPhone('');
                      navigate(`/appointments?callerPhone=${encodeURIComponent(targetPhone)}`);
                    }}
                    className="w-full py-2.5 px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center justify-center gap-1.5"
                  >
                    <Calendar className="w-4 h-4" />
                    ثبت نوبت سریع (بیمار جدید)
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </header>
  );
}

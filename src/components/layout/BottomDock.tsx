import React, { useMemo, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  Calendar,
  CircleDollarSign,
  FlaskConical,
  Stethoscope,
  Wallet,
  Megaphone,
  Package,
  Globe,
  Bot,
  LayoutGrid,
  X,
  Image,
  UserCog,
  PieChart,
  ShieldPlus,
  TrendingUp,
  ChevronLeft,
  BellRing,
  Settings,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../../utils';
import { useAppStore } from '../../store';
import { MODULE_THEMES } from '../../config/moduleThemes';
import { useKeyboardOpen } from '../../hooks/useKeyboardOpen';
import { buildLiveReminders, isFinancialReminderItem } from '../../utils/financeEngine';

const mainNavItems = [
  { path: '/', icon: LayoutDashboard, label: 'داشبورد', themeKey: 'dashboard' },
  { path: '/appointments', icon: Calendar, label: 'نوبت‌دهی', badge: 'appointments', themeKey: 'appointments' },
  { path: '/patients', icon: Users, label: 'بیماران', themeKey: 'patients' },
  { path: '/treatments', icon: Stethoscope, label: 'درمان', badge: 'treatments', themeKey: 'treatments' },
  { path: '/finance', icon: CircleDollarSign, label: 'مالی', badge: 'finance', themeKey: 'finance', requiresFinance: true },
];

const moreNavItems = [
  { path: '/reminders', icon: BellRing, label: 'مرکز یادآوری', badge: 'reminders', themeKey: 'reminders' },
  { path: '/lab', icon: FlaskConical, label: 'لابراتوار', badge: 'lab', themeKey: 'lab' },
  { path: '/implants', icon: Stethoscope, label: 'ایمپلنت', badge: 'implants', themeKey: 'implants' },
  { path: '/imaging', icon: Image, label: 'رادیوگرافی', themeKey: 'imaging' },
  { path: '/inventory', icon: Package, label: 'انبار', badge: 'inventory', themeKey: 'inventory' },
  { path: '/insurances', icon: ShieldPlus, label: 'بیمه و تعرفه', themeKey: 'insurances' },
  { path: '/hr', icon: UserCog, label: 'پرسنل و پزشکان', themeKey: 'hr' },
  { path: '/reports', icon: PieChart, label: 'گزارش‌ساز', themeKey: 'reports', requiresFinance: true },
  { path: '/personal-finance', icon: Wallet, label: 'مالی شخصی', themeKey: 'personalFinance', requiresFinance: true },
  { path: '/crm', icon: Megaphone, label: 'ارتباطات', themeKey: 'crm' },
  { path: '/marketing', icon: TrendingUp, label: 'بازاریابی', themeKey: 'marketing' },
  { path: '/online-booking', icon: Globe, label: 'نوبت آنلاین', themeKey: 'onlineBooking' },
  { path: '/ai-assistant', icon: Bot, label: 'دستیار هوشمند', themeKey: 'aiAssistant' },
  { path: '/settings', icon: Settings, label: 'تنظیمات', themeKey: 'settings' },
];

export function BottomDock() {
  const {
    appointments,
    labOrders,
    implantCases,
    inventoryItems,
    cheques,
    installmentPlans,
    customReminders,
    patients,
    personalFinance,
    treatmentRecords,
    reminderSettings,
    canViewFinance,
  } = useAppStore();
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const isKeyboardOpen = useKeyboardOpen();

  const visibleMainItems = mainNavItems.filter((item) => !item.requiresFinance || canViewFinance);
  const visibleMoreItems = moreNavItems.filter((item) => !item.requiresFinance || canViewFinance);

  const remindersCount = useMemo(() => {
    const all = buildLiveReminders({
      cheques,
      installmentPlans,
      appointments,
      customReminders,
      patients,
      labOrders,
      implantCases,
      inventoryItems,
      personalFinance,
      treatmentRecords,
      settings: reminderSettings,
    });
    return (canViewFinance ? all : all.filter((r) => !isFinancialReminderItem(r))).length;
  }, [
    cheques,
    installmentPlans,
    appointments,
    customReminders,
    patients,
    labOrders,
    implantCases,
    inventoryItems,
    personalFinance,
    treatmentRecords,
    reminderSettings,
    canViewFinance,
  ]);

  const getBadgeCount = (badgeType?: string) => {
    if (!badgeType) return 0;
    switch (badgeType) {
      case 'reminders':
        return remindersCount;
      case 'treatments':
        return appointments.filter((a) => a.status === 'IN_UNIT').length;
      case 'lab':
        return labOrders.filter((l) => l.status !== 'DELIVERED').length;
      case 'implants':
        return implantCases.filter((i) => i.stage !== 'COMPLETED').length;
      case 'inventory':
        return inventoryItems.filter((i) => i.stock <= i.minStock).length;
      case 'finance':
        return canViewFinance ? appointments.filter((a) => a.status === 'PENDING_PAYMENT').length : 0;
      case 'appointments':
        return appointments.filter((a) => a.status === 'BOOKED' || a.status === 'CONFIRMED').length;
      default:
        return 0;
    }
  };

  return (
    <>
      {/* Full-Screen iPhone-Style Modules Sheet */}
      <div
        data-drawer-mode="fullscreen-iphone"
        aria-hidden={!isMoreOpen}
        className={cn(
          'fixed inset-0 z-[90] h-[100dvh] w-full flex flex-col pt-safe pb-safe bg-white/95 dark:bg-slate-950/95 backdrop-blur-2xl transition-all duration-300 ease-out',
          isMoreOpen
            ? 'translate-y-0 opacity-100'
            : 'translate-y-full opacity-0 pointer-events-none'
        )}
        dir="rtl"
      >
        <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 mb-1 shrink-0" />

        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800/80 flex justify-between items-center max-w-3xl mx-auto w-full shrink-0">
          <div>
            <h3 className="font-black text-base text-slate-900 dark:text-white">ماژول‌های کلینیک</h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              دسترسی یکپارچه به تمام بخش‌های مینادنتال با رنگ اختصاصی
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setIsMoreOpen(false);
            }}
            aria-label="بستن منوی ماژول‌ها"
            className="tactile-key p-2.5 bg-slate-100/90 dark:bg-slate-800 rounded-2xl text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3.5 pb-[calc(5.5rem+env(safe-area-inset-bottom))] no-scrollbar">
          <div data-testid="bottom-dock-more-grid" className="grid grid-cols-2 gap-3 max-w-3xl mx-auto">
            {visibleMoreItems.map((item) => {
              const badgeCount = getBadgeCount(item.badge);
              const theme = MODULE_THEMES[item.themeKey] || MODULE_THEMES.dashboard;
              return (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => {
                    triggerHaptic('medium');
                    setIsMoreOpen(false);
                  }}
                  className={({ isActive }) =>
                    cn(
                      'tactile-key qbank-tile relative flex items-center justify-between gap-2 px-3 py-3.5 border transition-all min-h-[70px]',
                      theme.tileBg,
                      theme.tileBorder,
                      isActive && 'ring-2 ring-offset-1 ring-slate-900/20 dark:ring-white/30'
                    )
                  }
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-1">
                    <div
                      className={cn(
                        'w-10 h-10 rounded-2xl flex items-center justify-center shrink-0',
                        theme.iconBg,
                        theme.iconText
                      )}
                    >
                      <item.icon className="w-5 h-5" strokeWidth={2.2} />
                    </div>
                    <span className="text-[11px] sm:text-xs font-black text-slate-800 dark:text-slate-100 leading-snug break-words">
                      {item.label}
                    </span>
                  </div>

                  {/* Corner Badge / Action Arrow — Never overlaps icon */}
                  <div className="flex items-center gap-1 shrink-0">
                    {badgeCount > 0 && (
                      <span
                        data-testid={item.badge ? `dock-badge-${item.badge}` : undefined}
                        className="min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-[10px] font-black flex items-center justify-center tabular-nums"
                      >
                        {toPersianDigits(badgeCount)}
                      </span>
                    )}
                    <ChevronLeft className={cn('w-4 h-4 opacity-70 qbank-spring-arrow', theme.iconText)} />
                  </div>
                </NavLink>
              );
            })}
          </div>
        </div>
      </div>

      {/* Floating 2026 Liquid-Glass Main Bottom Dock (Automatically sinks while typing on mobile keyboard) */}
      <div
        className={cn(
          'fixed bottom-0 left-0 right-0 z-50 px-2.5 sm:px-4 pb-[calc(0.85rem+env(safe-area-inset-bottom))] pt-2 pointer-events-none transition-all duration-200',
          isKeyboardOpen && !isMoreOpen && 'translate-y-[120%] opacity-0'
        )}
      >
        <nav
          data-testid="bottom-dock-nav"
          className={cn(
            'liquid-dock mx-auto max-w-2xl flex items-center justify-between px-1.5 py-1.5 rounded-[26px] gap-1',
            isKeyboardOpen && !isMoreOpen ? 'pointer-events-none' : 'pointer-events-auto'
          )}
          dir="rtl"
        >
          {visibleMainItems.map((item) => {
            const badgeCount = getBadgeCount(item.badge);
            const theme = MODULE_THEMES[item.themeKey] || MODULE_THEMES.dashboard;
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => triggerHaptic('light')}
                className={({ isActive }) =>
                  cn(
                    'tactile-key relative flex flex-col items-center justify-center py-2 px-1.5 rounded-[20px] flex-1 min-h-[52px]',
                    isActive
                      ? cn(theme.activeBg, theme.activeText, 'shadow-sm')
                      : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {/* Corner Counter Badge — clean top-right corner separation, never touching icon */}
                    {badgeCount > 0 && (
                      <span
                        data-testid={item.badge ? `dock-badge-${item.badge}` : undefined}
                        data-badge-placement="corner-clear"
                        className="absolute top-0.5 right-1.5 min-w-[16px] h-4 px-1 bg-rose-600 text-white text-[9px] font-black rounded-full flex items-center justify-center tabular-nums ring-2 ring-white dark:ring-slate-900"
                      >
                        {toPersianDigits(badgeCount)}
                      </span>
                    )}
                    <item.icon
                      strokeWidth={isActive ? 2.4 : 1.9}
                      className={cn(
                        'w-5 h-5 mb-0.5 transition-transform duration-200',
                        isActive && 'scale-105'
                      )}
                    />
                    <span
                      className={cn(
                        'text-[10px] whitespace-nowrap transition-opacity',
                        isActive ? 'font-black opacity-100' : 'font-semibold opacity-75'
                      )}
                    >
                      {item.label}
                    </span>
                  </>
                )}
              </NavLink>
            );
          })}

          {/* More Button */}
          <button
            type="button"
            onClick={() => {
              triggerHaptic('medium');
              setIsMoreOpen((v) => !v);
            }}
            className={cn(
              'tactile-key relative flex flex-col items-center justify-center py-2 px-1.5 rounded-[20px] flex-1 min-h-[52px]',
              isMoreOpen
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-sm'
                : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
            )}
          >
            <LayoutGrid strokeWidth={isMoreOpen ? 2.4 : 1.9} className="w-5 h-5 mb-0.5" />
            <span className={cn('text-[10px] whitespace-nowrap', isMoreOpen ? 'font-black' : 'font-semibold opacity-75')}>
              بیشتر
            </span>
          </button>
        </nav>
      </div>
    </>
  );
}

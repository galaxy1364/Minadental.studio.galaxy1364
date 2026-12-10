import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, Users, Calendar, CircleDollarSign, FlaskConical, Stethoscope, Wallet, Megaphone, Package, Globe, Bot, LayoutGrid, X, Image, UserCog, PieChart, ShieldPlus, TrendingUp } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../../utils';
import { useAppStore } from '../../store';

const mainNavItems = [
  { path: '/', icon: LayoutDashboard, label: 'داشبورد' },
  { path: '/appointments', icon: Calendar, label: 'نوبت‌دهی', badge: 'appointments' },
  { path: '/patients', icon: Users, label: 'بیماران' },
  { path: '/treatments', icon: Stethoscope, label: 'درمان', badge: 'treatments' },
  { path: '/finance', icon: CircleDollarSign, label: 'مالی', badge: 'finance' },
];

const moreNavItems = [
  { path: '/imaging', icon: Image, label: 'رادیوگرافی' },
  { path: '/insurances', icon: ShieldPlus, label: 'بیمه و تعرفه' },
  { path: '/hr', icon: UserCog, label: 'پرسنل و پزشکان' },
  { path: '/reports', icon: PieChart, label: 'گزارش‌ساز' },
  { path: '/marketing', icon: TrendingUp, label: 'بازاریابی' },
  { path: '/implants', icon: Stethoscope, label: 'ایمپلنت', badge: 'implants' },
  { path: '/lab', icon: FlaskConical, label: 'لابراتوار', badge: 'lab' },
  { path: '/personal-finance', icon: Wallet, label: 'مالی شخصی' },
  { path: '/crm', icon: Megaphone, label: 'ارتباطات' },
  { path: '/inventory', icon: Package, label: 'انبار', badge: 'inventory' },
  { path: '/online-booking', icon: Globe, label: 'نوبت آنلاین' },
  { path: '/ai-assistant', icon: Bot, label: 'دستیار AI' },
];

export function BottomDock() {
  const { appointments, labOrders, implantCases, inventoryItems } = useAppStore();
  const [isMoreOpen, setIsMoreOpen] = useState(false);

  const getBadgeCount = (badgeType?: string) => {
    if (!badgeType) return 0;
    switch (badgeType) {
      case 'treatments':
        return appointments.filter((a) => a.status === 'IN_UNIT').length;
      case 'lab':
        return labOrders.filter((l) => l.status !== 'DELIVERED').length;
      case 'implants':
        return implantCases.filter((i) => i.stage !== 'COMPLETED').length;
      case 'inventory':
        return inventoryItems.filter((i) => i.stock <= i.minStock).length;
      case 'finance':
        return appointments.filter((a) => a.status === 'PENDING_PAYMENT').length;
      case 'appointments':
        return appointments.filter((a) => a.status === 'BOOKED' || a.status === 'CONFIRMED').length;
      default:
        return 0;
    }
  };

  return (
    <>
      {/* More Menu Overlay */}
      {isMoreOpen && (
        <div className="fixed inset-0 z-40 bg-gray-900/40 backdrop-blur-sm animate-in fade-in" onClick={() => setIsMoreOpen(false)} />
      )}

      {/* More Menu Sheet */}
      <div className={cn(
        "fixed bottom-[88px] left-4 right-4 z-40 bg-white dark:bg-gray-800 rounded-3xl shadow-2xl p-4 transition-transform duration-300 transform",
        isMoreOpen ? "translate-y-0 opacity-100" : "translate-y-10 opacity-0 pointer-events-none"
      )} dir="rtl">
        <div className="flex justify-between items-center mb-4">
          <h3 className="font-bold text-gray-900 dark:text-white">سایر بخش‌ها</h3>
          <button onClick={() => { triggerHaptic('light'); setIsMoreOpen(false); }} className="p-2 bg-gray-100 dark:bg-gray-700 rounded-full text-gray-500">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {moreNavItems.map(item => {
            const badgeCount = getBadgeCount(item.badge);
            return (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => { triggerHaptic('light'); setIsMoreOpen(false); }}
                className={({ isActive }) => cn(
                  "flex flex-col items-center justify-center p-2 sm:p-3 rounded-2xl gap-1 sm:gap-2 transition-colors",
                  isActive ? "bg-teal-50 text-teal-600 dark:bg-teal-900/30" : "bg-gray-50 hover:bg-gray-100 dark:bg-gray-700 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300"
                )}
              >
                <div className="relative">
                  <item.icon className="w-6 h-6" />
                  {badgeCount > 0 && (
                    <span
                      data-testid={item.badge ? `dock-badge-${item.badge}` : undefined}
                      className="absolute -top-1.5 -right-2 bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full border-2 border-white dark:border-gray-800"
                    >
                      {toPersianDigits(badgeCount)}
                    </span>
                  )}
                </div>
                <span className="text-xs font-bold text-center">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </div>

      {/* Main Dock */}
      <div className="fixed bottom-0 left-0 right-0 z-50 px-4 pb-[calc(1.5rem+env(safe-area-inset-bottom))] pt-2 bg-gradient-to-t from-white via-white to-transparent dark:from-gray-900 dark:via-gray-900">
        <nav className="mx-auto max-w-full flex items-center justify-between bg-white dark:bg-gray-800 px-2 py-3 rounded-2xl shadow-xl shadow-teal-900/5 ring-1 ring-gray-900/5 dark:ring-gray-100/10" dir="rtl">
          {mainNavItems.map((item) => {
            const badgeCount = getBadgeCount(item.badge);
            return (
            <NavLink
              key={item.path}
              to={item.path}
              className={({ isActive }) =>
                cn(
                  "relative flex flex-col items-center justify-center p-2 rounded-xl transition-all duration-300 ease-out flex-1",
                  isActive 
                    ? "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/20" 
                    : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
                )
              }
            >
              {({ isActive }) => (
                <>
                  <div className="relative">
                    <item.icon 
                      strokeWidth={isActive ? 2.5 : 2} 
                      className={cn(
                        "w-6 h-6 mb-1 transition-transform duration-300",
                        isActive && "-translate-y-0.5"
                      )} 
                    />
                    {badgeCount > 0 && (
                      <span
                        data-testid={item.badge ? `dock-badge-${item.badge}` : undefined}
                        className="absolute -top-1.5 -right-2 bg-red-500 text-white text-[9px] font-bold px-1.5 py-0.5 rounded-full border-2 border-white dark:border-gray-800"
                      >
                        {toPersianDigits(badgeCount)}
                      </span>
                    )}
                  </div>
                  <span className={cn(
                    "text-[10px] font-medium transition-all duration-300 whitespace-nowrap",
                    isActive ? "opacity-100 font-bold" : "opacity-70"
                  )}>
                    {item.label}
                  </span>
                </>
              )}
            </NavLink>
          )})}
          
          {/* More Button */}
          <button
            onClick={() => { triggerHaptic('light'); setIsMoreOpen(!isMoreOpen); }}
            className={cn(
              "relative flex flex-col items-center justify-center p-2 rounded-xl transition-all duration-300 ease-out flex-1",
              isMoreOpen
                ? "text-teal-600 dark:text-teal-400 bg-teal-50 dark:bg-teal-900/20" 
                : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
            )}
          >
            <LayoutGrid strokeWidth={isMoreOpen ? 2.5 : 2} className={cn("w-6 h-6 mb-1 transition-transform duration-300", isMoreOpen && "-translate-y-0.5")} />
            <span className={cn("text-[10px] font-medium transition-all duration-300 whitespace-nowrap", isMoreOpen ? "opacity-100 font-bold" : "opacity-70")}>بیشتر</span>
          </button>
        </nav>
      </div>
    </>
  );
}

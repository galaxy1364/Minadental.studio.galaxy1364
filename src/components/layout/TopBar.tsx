import React from 'react';
import { Bell, UserCircle, Search, Settings, Bot, Package, WifiOff } from 'lucide-react';
import { useAppStore } from '../../store';
import { Link } from 'react-router-dom';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { NotificationsPopover } from '../NotificationsPopover';

export function TopBar() {
  const { currentUser } = useAppStore();
  const isOnline = useNetworkStatus();

  return (
    <header className="sticky top-0 z-40 bg-white/80 dark:bg-gray-900/80 backdrop-blur-md border-b border-gray-200 dark:border-gray-800 flex flex-col">
      {!isOnline && (
        <div className="bg-red-500 text-white text-xs py-1 px-4 text-center flex items-center justify-center gap-2">
          <WifiOff className="w-3 h-3" />
          <span>شما آفلاین هستید. تغییرات در دستگاه ذخیره و پس از اتصال همگام‌سازی خواهند شد.</span>
        </div>
      )}
      <div className="flex items-center justify-between px-2 sm:px-4 py-2 max-w-7xl mx-auto w-full">
        <div className="flex items-center gap-2 sm:gap-3">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-2xl bg-gradient-to-br from-teal-400 to-brand-600 flex items-center justify-center text-white font-black shadow-lg shadow-brand-500/30 text-lg sm:text-xl transform hover:scale-110 hover:rotate-3 transition-all duration-300 animate-pulse-slow">
            M
          </div>
          <div>
            <h1 className="text-base sm:text-lg font-bold text-gray-900 dark:text-white leading-tight tracking-tight">مینادنت</h1>
            <p className="text-[10px] sm:text-xs font-medium text-teal-600 dark:text-teal-400">سامانه مدیریت کلینیک</p>
          </div>
        </div>
        
        <div className="flex items-center gap-1 sm:gap-2">
          <Link to="/inventory" className="hidden sm:flex p-1.5 text-gray-500 hover:text-orange-600 dark:text-gray-400 dark:hover:text-orange-400 rounded-full hover:bg-orange-50 dark:hover:bg-orange-900/30 transition-colors">
            <Package className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <button className="hidden sm:flex p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <Search className="w-4 h-4 sm:w-5 sm:h-5" />
          </button>
          <Link to="/ai-assistant" className="hidden sm:flex p-1.5 text-teal-600 hover:text-teal-700 dark:text-teal-400 dark:hover:text-teal-300 rounded-full hover:bg-teal-50 dark:hover:bg-teal-900/30 transition-colors bg-teal-50/50 dark:bg-teal-900/10">
            <Bot className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <NotificationsPopover />
          <Link to="/settings" className="hidden sm:flex p-1.5 text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <Settings className="w-4 h-4 sm:w-5 sm:h-5" />
          </Link>
          <div className="h-6 sm:h-8 w-px bg-gray-200 dark:bg-gray-700 mx-0.5 sm:mx-1" />
          <button className="flex items-center gap-1.5 sm:gap-2 p-1 pr-2 sm:pr-3 rounded-full hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors">
            <div className="text-right hidden sm:block">
              <p className="text-xs sm:text-sm font-semibold text-gray-900 dark:text-white">{currentUser?.name}</p>
              <p className="text-[10px] sm:text-xs text-gray-500">{currentUser?.role === 'DOCTOR' ? 'پزشک' : currentUser?.role}</p>
            </div>
            <UserCircle className="w-6 h-6 sm:w-8 sm:h-8 text-gray-400" />
          </button>
        </div>
      </div>
    </header>
  );
}

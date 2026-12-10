import React, { useEffect, useState } from 'react';
import { Settings, Shield, Smartphone, Bell, Database, HardDrive, RefreshCw, CheckCircle2, Wallet, Megaphone, Globe, Package, ChevronLeft, Bot, Moon, Sun, User, LogOut } from 'lucide-react';
import { cn, triggerHaptic } from '../utils';
import { Link } from 'react-router-dom';
import { useAppStore } from '../store';
import { auth } from '../lib/firebase';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';

export default function SettingsPage() {
  const [isCheckingUpdate, setIsCheckingUpdate] = React.useState(false);
  const [updateMessage, setUpdateMessage] = React.useState('');
  const [autoUpdate, setAutoUpdate] = React.useState(true);
  const [version, setVersion] = React.useState('1.0.4');
  
  const { theme, setTheme } = useAppStore();
  const [fbUser, setFbUser] = useState<FirebaseUser | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFbUser(user);
    });
    return () => unsubscribe();
  }, []);

  const handleGoogleLogin = async () => {
    const provider = new GoogleAuthProvider();
    try {
      await signInWithPopup(auth, provider);
      triggerHaptic('success');
    } catch (error) {
      console.error("Login failed", error);
      triggerHaptic('error');
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      triggerHaptic('light');
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const toggleTheme = () => {
    triggerHaptic('light');
    setTheme(theme === 'light' ? 'dark' : 'light');
  };

  const handleCheckUpdate = () => {
    triggerHaptic('medium');
    setIsCheckingUpdate(true);
    setUpdateMessage('در حال جستجوی آپدیت...');
    setTimeout(() => {
      triggerHaptic('success');
      setIsCheckingUpdate(false);
      setVersion('1.0.5'); // Simulating a fake update
      setUpdateMessage('با موفقیت به نسخه جدید آپدیت شد.');
      setTimeout(() => setUpdateMessage(''), 3000);
    }, 2000);
  };

  const toggleAutoUpdate = () => {
    triggerHaptic('light');
    setAutoUpdate(!autoUpdate);
  };

  return (
    <div className="pb-24 pt-4 px-4 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">تنظیمات سیستم</h2>
          <p className="text-gray-500 mt-1">پیکربندی نرم‌افزار، آپدیت، تم و پشتیبان‌گیری</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        
        {/* User Profile (Firebase) */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-purple-50 dark:bg-purple-900/30 text-purple-600 rounded-2xl">
                <User className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 dark:text-white">پروفایل ابری فایربیس</h3>
                <p className="text-sm text-gray-500">حساب کاربری متصل به گوگل</p>
              </div>
            </div>
            {fbUser ? (
              <div className="flex items-center justify-between bg-gray-50 dark:bg-gray-700/50 p-4 rounded-xl mb-4">
                <div className="flex items-center gap-3">
                  {fbUser.photoURL ? (
                    <img src={fbUser.photoURL} alt="User" className="w-10 h-10 rounded-full" />
                  ) : (
                    <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 font-bold">
                      {fbUser.displayName?.charAt(0) || fbUser.email?.charAt(0) || 'U'}
                    </div>
                  )}
                  <div className="overflow-hidden">
                    <p className="text-sm font-bold text-gray-900 dark:text-white truncate">{fbUser.displayName || 'بدون نام'}</p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 truncate">{fbUser.email}</p>
                  </div>
                </div>
              </div>
            ) : (
              <p className="text-sm text-gray-500 mb-4">شما وارد حساب ابری نشده‌اید.</p>
            )}
          </div>
          {fbUser ? (
            <button 
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 py-3 bg-red-50 hover:bg-red-100 dark:bg-red-900/20 dark:hover:bg-red-900/40 text-red-600 font-bold text-sm rounded-xl transition-colors"
            >
              <LogOut className="w-4 h-4" /> خروج از حساب
            </button>
          ) : (
            <button 
              onClick={handleGoogleLogin}
              className="w-full flex items-center justify-center gap-2 py-3 bg-teal-50 hover:bg-teal-100 dark:bg-teal-900/20 dark:hover:bg-teal-900/40 text-teal-600 font-bold text-sm rounded-xl transition-colors"
            >
              <User className="w-4 h-4" /> ورود با حساب گوگل
            </button>
          )}
        </div>

        {/* Theme settings */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center gap-3 mb-4">
              <div className="p-3 bg-amber-50 dark:bg-amber-900/30 text-amber-600 rounded-2xl">
                {theme === 'light' ? <Sun className="w-6 h-6" /> : <Moon className="w-6 h-6" />}
              </div>
              <div>
                <h3 className="font-bold text-gray-900 dark:text-white">تم برنامه</h3>
                <p className="text-sm text-gray-500">حالت شب و روز</p>
              </div>
            </div>
            
            <div className="flex items-center justify-between py-3 mb-4">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                حالت فعلی: <span className="font-bold">{theme === 'dark' ? 'تاریک' : 'روشن'}</span>
              </span>
              <button 
                onClick={toggleTheme}
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-amber-500 focus:ring-offset-2",
                  theme === 'dark' ? "bg-amber-500" : "bg-gray-200 dark:bg-gray-700"
                )}
              >
                <span className={cn(
                  "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                  theme === 'dark' ? "-translate-x-5" : "translate-x-0"
                )} />
              </button>
            </div>
          </div>
        </div>

        {/* Version Info */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col justify-between">
          <div>
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-teal-50 dark:bg-teal-900/30 text-teal-600 rounded-2xl">
                  <RefreshCw className={cn("w-6 h-6", isCheckingUpdate && "animate-spin")} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900 dark:text-white">نسخه نرم‌افزار</h3>
                  <p className="text-sm text-gray-500">MinaDent OS v{version}</p>
                </div>
              </div>
              <span className="px-3 py-1 bg-green-50 text-green-700 text-xs font-bold rounded-lg flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> به‌روز
              </span>
            </div>
            
            <div className="flex items-center justify-between py-3 mb-4">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">آپدیت خودکار برنامه</span>
              <button 
                onClick={toggleAutoUpdate}
                className={cn(
                  "relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2",
                  autoUpdate ? "bg-teal-500" : "bg-gray-200 dark:bg-gray-700"
                )}
              >
                <span className={cn(
                  "pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out",
                  autoUpdate ? "-translate-x-5" : "translate-x-0"
                )} />
              </button>
            </div>
            
            {updateMessage && (
              <p className="text-sm text-teal-600 font-medium mb-3 text-center">{updateMessage}</p>
            )}
          </div>
          
          <button 
            onClick={handleCheckUpdate}
            disabled={isCheckingUpdate}
            className="w-full py-3 bg-gray-50 dark:bg-gray-900 hover:bg-gray-100 dark:hover:bg-gray-700 text-gray-700 dark:text-gray-300 font-bold text-sm rounded-xl transition-colors disabled:opacity-50"
          >
            {isCheckingUpdate ? 'در حال بررسی...' : 'بررسی به‌روزرسانی (دستی)'}
          </button>
        </div>

        {/* Sync & Backup */}
        <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
          <div className="flex items-center gap-3 mb-4">
            <div className="p-3 bg-cyan-50 dark:bg-cyan-900/30 text-cyan-600 rounded-2xl">
              <Database className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-bold text-gray-900 dark:text-white">همگام‌سازی و پشتیبان‌گیری</h3>
              <p className="text-sm text-gray-500">آخرین بکاپ: ۲ ساعت پیش</p>
            </div>
          </div>
          <div className="flex gap-2 mt-auto pt-4">
            <button className="flex-1 py-3 bg-cyan-50 hover:bg-cyan-100 text-cyan-700 font-bold text-sm rounded-xl transition-colors">بکاپ ابری</button>
            <button className="flex-1 py-3 bg-gray-50 hover:bg-gray-100 dark:bg-gray-900 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-300 font-bold text-sm rounded-xl transition-colors">بکاپ محلی</button>
          </div>
        </div>

      </div>
    </div>
  );
}

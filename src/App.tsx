/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider, useAppStore } from './store';
import { BottomDock } from './components/layout/BottomDock';
import { TopBar } from './components/layout/TopBar';
import { PWAInstallPrompt, OfflineIndicator } from './components/PWAInstallPrompt';
import { cn } from './utils';
import { getModuleThemeByPath } from './config/moduleThemes';
import { buildLiveReminders } from './utils/financeEngine';
import { dispatchSmartPhoneNotifications } from './utils/phoneNotifications';
import Dashboard from './pages/Dashboard';
import Patients from './pages/Patients';
import PatientDetailPage from './pages/PatientDetailPage';
import Appointments from './pages/Appointments';
import Finance from './pages/Finance';
import Lab from './pages/Lab';
import Treatments from './pages/Treatments';
import Implants from './pages/Implants';
import DesignSystem from './pages/DesignSystem';
import SettingsPage from './pages/Settings';
import PersonalFinance from './pages/PersonalFinance';
import CRM from './pages/CRM';
import Inventory from './pages/Inventory';
import OnlineBooking from './pages/OnlineBooking';
import AIAssistant from './pages/AIAssistant';
import Reports from './pages/Reports';
import HR from './pages/HR';
import Imaging from './pages/Imaging';
import Insurances from './pages/Insurances';
import Reminders from './pages/Reminders';
import PublicBookingFlow from './pages/PublicBookingFlow';

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, login, loginWithGoogleAccount } = useAppStore();
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const handleGoogleLogin = async () => {
    setAuthLoading(true);
    setAuthError(null);
    try {
      const ok = await loginWithGoogleAccount();
      if (!ok) {
        setAuthError('ورود با حساب گوگل تکمیل نشد. می‌توانید مجدداً تلاش کنید یا با ورود سریع وارد شوید.');
      }
    } catch {
      setAuthError('خطا در اتصال به سرویس احراز هویت.');
    } finally {
      setAuthLoading(false);
    }
  };

  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-teal-50/40 to-purple-50/40 dark:from-slate-950 dark:via-slate-900 dark:to-purple-950/30 flex items-center justify-center p-4" dir="rtl">
        <div className="bg-white dark:bg-slate-900 p-8 rounded-3xl shadow-xl border border-slate-100 dark:border-slate-800 max-w-sm w-full text-center space-y-5">
          <div className="w-20 h-20 bg-gradient-to-br from-purple-400 via-violet-500 to-fuchsia-500 text-white rounded-3xl flex items-center justify-center mx-auto text-4xl font-black shadow-xl shadow-purple-500/25">
            M
          </div>
          <div>
            <h1 className="text-2xl font-black text-slate-900 dark:text-white">مینادنتال</h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">سامانه یکپارچه مدیریت کلینیک دندانپزشکی</p>
          </div>

          {authError && (
            <p className="text-xs font-medium text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-900/30 px-3 py-2 rounded-xl">
              {authError}
            </p>
          )}

          <div className="space-y-2.5 pt-2">
            <button
              onClick={handleGoogleLogin}
              disabled={authLoading}
              className="w-full py-3 px-4 bg-gradient-to-l from-purple-600 to-violet-600 hover:from-purple-700 hover:to-violet-700 disabled:opacity-60 text-white rounded-xl font-bold shadow-lg shadow-purple-600/20 transition-all text-sm"
            >
              {authLoading ? 'در حال اتصال...' : 'ورود با حساب گوگل (همگام‌سازی ابری)'}
            </button>

            <button
              onClick={() => login('09120000000', '1234')}
              className="w-full py-3 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 rounded-xl font-bold transition-all text-sm"
            >
              ورود سریع مطب (آفلاین / تست)
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function AppLayout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const activeTheme = useMemo(() => getModuleThemeByPath(location.pathname), [location.pathname]);
  const {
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
  } = useAppStore();

  useEffect(() => {
    const reminders = buildLiveReminders({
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
    void dispatchSmartPhoneNotifications({
      reminders,
      settings: reminderSettings,
      canViewFinance,
    });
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

  return (
    <div
      data-module-theme={activeTheme.id}
      className={cn(
        'h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden bg-gradient-to-br gemini-fluid-backdrop text-gray-900 dark:text-gray-100 font-sans transition-colors duration-700',
        activeTheme.pageGradient
      )}
      dir="rtl"
    >
      <TopBar />
      <main className="flex-1 overflow-y-auto min-h-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6 relative">
        {children}
      </main>
      <OfflineIndicator />
      <PWAInstallPrompt />
      <BottomDock />
    </div>
  );
}

interface AppErrorBoundaryProps {
  children: React.ReactNode;
}

interface AppErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<AppErrorBoundaryProps, AppErrorBoundaryState> {
  declare props: Readonly<AppErrorBoundaryProps>;
  state: AppErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return { hasError: true, message: error?.message || 'خطای غیرمنتظره در بارگذاری برنامه' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-slate-950 p-6"
        >
          <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-3xl p-6 shadow-xl border border-slate-200 dark:border-slate-800 text-center space-y-4">
            <h1 className="text-lg font-black text-slate-900 dark:text-white">
              خطا در بارگذاری مینادنتال
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-sm"
            >
              بارگذاری مجدد برنامه
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AppRouter({ children }: { children: React.ReactNode }) {
  const useHash =
    import.meta.env.VITE_USE_HASH_ROUTER === 'true' ||
    (typeof window !== 'undefined' && window.location.hostname.endsWith('.github.io'));

  if (useHash) {
    return <HashRouter>{children}</HashRouter>;
  }

  const rawBase = import.meta.env.BASE_URL || '/';
  const basename = rawBase.length > 1 ? rawBase.replace(/\/$/, '') : undefined;
  return <BrowserRouter basename={basename}>{children}</BrowserRouter>;
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AppProvider>
        <AppRouter>
          <Routes>
            {/* Public Routes */}
            <Route path="/book" element={<PublicBookingFlow />} />

            {/* Protected Routes */}
            <Route path="/*" element={
              <AuthGuard>
                <AppLayout>
                  <Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/patients" element={<Patients />} />
                    <Route path="/patients/:id" element={<PatientDetailPage />} />
                    <Route path="/appointments" element={<Appointments />} />
                    <Route path="/finance" element={<Finance />} />
                    <Route path="/lab" element={<Lab />} />
                    <Route path="/implants" element={<Implants />} />
                    <Route path="/treatments" element={<Treatments />} />
                    <Route path="/design" element={<DesignSystem />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="/personal-finance" element={<PersonalFinance />} />
                    <Route path="/crm" element={<CRM />} />
                    <Route path="/marketing" element={<CRM />} />
                    <Route path="/inventory" element={<Inventory />} />
                    <Route path="/online-booking" element={<OnlineBooking />} />
                    <Route path="/ai-assistant" element={<AIAssistant />} />
                    <Route path="/imaging" element={<Imaging />} />
                    <Route path="/insurances" element={<Insurances />} />
                    <Route path="/hr" element={<HR />} />
                    <Route path="/reports" element={<Reports />} />
                    <Route path="/reminders" element={<Reminders />} />
                    <Route path="*" element={<Navigate to="/" replace />} />
                  </Routes>
                </AppLayout>
              </AuthGuard>
            } />
          </Routes>
        </AppRouter>
      </AppProvider>
    </AppErrorBoundary>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider, useAppStore } from './store';
import { BottomDock } from './components/layout/BottomDock';
import { TopBar } from './components/layout/TopBar';
import { PWAInstallPrompt } from './components/PWAInstallPrompt';
import Dashboard from './pages/Dashboard';
import Patients from './pages/Patients';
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
import PlaceholderPage from './pages/modules/Placeholder';
import AIAssistant from './pages/AIAssistant';
import Reports from './pages/Reports';

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, login } = useAppStore();
  
  if (!isAuthenticated) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center p-4" dir="rtl">
        <div className="bg-white p-8 rounded-3xl shadow-xl max-w-sm w-full text-center">
          <div className="w-20 h-20 bg-gradient-to-br from-teal-400 to-brand-600 text-white rounded-3xl flex items-center justify-center mx-auto mb-6 text-4xl font-black shadow-xl shadow-brand-500/30 transform hover:scale-110 hover:rotate-6 transition-all duration-300 animate-pulse-slow">
            M
          </div>
          <h1 className="text-2xl font-bold text-gray-900 mb-2">مینادنت</h1>
          <p className="text-gray-500 mb-8">سامانه مدیریت کلینیک دندانپزشکی</p>
          <button 
            onClick={() => login('09120000000', '1234')}
            className="w-full py-3 bg-teal-600 hover:bg-teal-700 text-white rounded-xl font-bold shadow-lg shadow-teal-600/20 transition-all"
          >
            ورود به سیستم
          </button>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="h-[100dvh] max-h-[100dvh] flex flex-col overflow-hidden bg-gradient-to-br from-white via-teal-50/30 to-blue-50/30 dark:from-gray-950 dark:via-teal-900/10 dark:to-blue-900/10 text-gray-900 dark:text-gray-100 font-sans" dir="rtl">
      <TopBar />
      <main className="flex-1 overflow-y-auto min-h-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))] md:pb-6 relative">
        {children}
      </main>
      <PWAInstallPrompt />
      <BottomDock />
    </div>
  );
}

import PublicBookingFlow from './pages/PublicBookingFlow';

export default function App() {
  return (
    <AppProvider>
      <Router>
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
                  <Route path="/appointments" element={<Appointments />} />
                  <Route path="/finance" element={<Finance />} />
                  <Route path="/lab" element={<Lab />} />
                  <Route path="/implants" element={<Implants />} />
                  <Route path="/treatments" element={<Treatments />} />
                  <Route path="/design" element={<DesignSystem />} />
                  <Route path="/settings" element={<SettingsPage />} />
                  <Route path="/personal-finance" element={<PersonalFinance />} />
                  <Route path="/crm" element={<CRM />} />
                  <Route path="/inventory" element={<Inventory />} />
                  <Route path="/online-booking" element={<OnlineBooking />} />
                  <Route path="/ai-assistant" element={<AIAssistant />} />
                  <Route path="/imaging" element={<PlaceholderPage title="رادیوگرافی و تصاویر (Imaging & PACS)" />} />
                  <Route path="/insurances" element={<PlaceholderPage title="بیمه و تعرفه‌ها (Insurances)" />} />
                  <Route path="/hr" element={<PlaceholderPage title="پرسنل و پزشکان (HR & Staff)" />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/marketing" element={<PlaceholderPage title="بازاریابی و پیامک (Marketing & SMS)" />} />
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </AppLayout>
            </AuthGuard>
          } />
        </Routes>
      </Router>
    </AppProvider>
  );
}



import React, { useState, useEffect } from 'react';
import { Download, Smartphone, Share, PlusSquare, WifiOff, X } from 'lucide-react';
import { triggerHaptic } from '../utils';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    const isStandaloneMode =
      (typeof window.matchMedia === 'function' && window.matchMedia('(display-mode: standalone)').matches) ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true;
    setIsInstalled(isStandaloneMode);

    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const install = async () => {
    if (!deferredPrompt) return false;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return true;
    }
    return false;
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    triggerHaptic('medium');
    if (isInstallable) {
      await install();
      return;
    }
    setShowGuide(true);
  };

  return (
    <>
      <button
        type="button"
        data-testid="pwa-install-btn"
        onClick={handleClick}
        className={
          compact
            ? 'w-full flex items-center gap-2 px-3 py-2 rounded-xl bg-teal-50 hover:bg-teal-100 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 text-xs font-bold transition-colors'
            : 'flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-sm transition-colors'
        }
      >
        <Smartphone className="w-4 h-4 shrink-0" />
        <span>
          {isInstallable
            ? 'نصب اپلیکیشن مینادنتال (یک کلیک)'
            : isIOS
              ? 'نصب روی آیفون (Add to Home Screen)'
              : 'راهنمای نصب اپلیکیشن (PWA موبایل)'}
        </span>
      </button>

      {showGuide && (
        <div
          data-testid="pwa-ios-guide-modal"
          dir="rtl"
          className="fixed inset-0 z-[110] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-5 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-teal-600" />
                {isIOS ? 'نصب مینادنتال روی آیفون (iOS)' : 'نصب مینادنتال روی موبایل و دسکتاپ'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <li className="flex items-start gap-2">
                  <Share className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <span>
                    ۱. در نوار پایین مرورگر <strong>Safari</strong> روی دکمه <strong>Share</strong> بزنید.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <PlusSquare className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
                  <span>
                    ۲. صفحه را بالا بکشید و گزینه <strong>Add to Home Screen</strong> را انتخاب و <strong>Add</strong> را بزنید.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <li>۱. در مرورگر Chrome (اندروید یا دسکتاپ) منوی سه نقطه بالا را باز کنید.</li>
                <li>۲. گزینه <strong>Install App</strong> یا <strong>Add to Home screen</strong> را انتخاب کنید.</li>
                <li>۳. آیکون مینادنتال به صفحه اصلی اضافه می‌شود و تمام‌صفحه اجرا خواهد شد.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold"
            >
              متوجه شدم
            </button>
          </div>
        </div>
      )}
    </>
  );
}

export function OfflineIndicator() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  if (isOnline) return null;

  return (
    <div className="fixed top-16 left-1/2 -translate-x-1/2 z-[80] flex items-center gap-2 rounded-2xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-white shadow-lg">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>حالت آفلاین — تغییرات به‌صورت محلی ذخیره می‌شوند.</span>
    </div>
  );
}

export function PWAInstallPrompt() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showPrompt, setShowPrompt] = useState(false);

  useEffect(() => {
    if (isInstalled) {
      setShowPrompt(false);
      return;
    }

    const hasSeenPrompt = localStorage.getItem('minadent_pwa_prompt_dismissed');
    if (hasSeenPrompt) return;

    if (isInstallable) {
      setShowPrompt(true);
      return;
    }

    if (isIOS) {
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [isInstallable, isInstalled, isIOS]);

  const handleInstallClick = async () => {
    triggerHaptic('success');
    const accepted = await install();
    if (accepted) {
      setShowPrompt(false);
    }
  };

  const handleDismiss = () => {
    triggerHaptic('light');
    setShowPrompt(false);
    localStorage.setItem('minadent_pwa_prompt_dismissed', 'true');
  };

  if (!showPrompt || isInstalled) return null;

  return (
    <div className="fixed bottom-24 left-4 right-4 sm:left-auto sm:w-[400px] z-50 animate-in slide-in-from-bottom-5 fade-in duration-300">
      <div className="bg-white dark:bg-gray-800 rounded-3xl p-4 shadow-xl ring-1 ring-gray-900/10 dark:ring-gray-100/10 flex items-start gap-4">
        <div className="p-3 bg-teal-50 dark:bg-teal-900/20 text-teal-600 rounded-2xl shrink-0">
          <Download className="w-6 h-6" />
        </div>

        <div className="flex-1">
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">نصب اپلیکیشن مینادنتال</h3>
          {isIOS ? (
            <p className="text-xs text-gray-500 dark:text-gray-300 mb-3 leading-relaxed">
              برای نصب روی آیفون، دکمه <b>Share</b> را بزنید و سپس <b>Add to Home Screen</b> را انتخاب کنید.
            </p>
          ) : (
            <p className="text-xs text-gray-500 dark:text-gray-300 mb-3">
              برای دسترسی سریع‌تر و کارکرد آفلاین، برنامه را روی گوشی یا سیستم خود نصب کنید.
            </p>
          )}

          <div className="flex gap-2">
            {!isIOS && (
              <button
                onClick={handleInstallClick}
                className="flex-1 bg-teal-600 hover:bg-teal-700 text-white py-2 rounded-xl text-xs font-bold transition-colors shadow-lg shadow-teal-600/20"
              >
                نصب با یک کلیک
              </button>
            )}
            <button
              onClick={handleDismiss}
              className="flex-1 bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600 text-gray-700 dark:text-gray-300 py-2 rounded-xl text-xs font-bold transition-colors"
            >
              بعداً
            </button>
          </div>
        </div>

        <button
          onClick={handleDismiss}
          className="absolute top-4 left-4 p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}

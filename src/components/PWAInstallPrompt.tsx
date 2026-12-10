import React, { useState, useEffect } from 'react';
import { Download, X } from 'lucide-react';
import { triggerHaptic } from '../utils';

export function PWAInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isIOS, setIsIOS] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);

  useEffect(() => {
    // Check if already installed
    const isStandaloneMode = window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone;
    setIsStandalone(isStandaloneMode);

    // Detect iOS
    const userAgent = window.navigator.userAgent.toLowerCase();
    const isIOSDevice = /iphone|ipad|ipod/.test(userAgent);
    setIsIOS(isIOSDevice);

    if (isStandaloneMode) return;

    if (isIOSDevice) {
      // For iOS, just show our custom instructions after a short delay
      const timer = setTimeout(() => {
        const hasSeenPrompt = localStorage.getItem('minadent_pwa_prompt_dismissed');
        if (!hasSeenPrompt) setShowPrompt(true);
      }, 3000);
      return () => clearTimeout(timer);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      const hasSeenPrompt = localStorage.getItem('minadent_pwa_prompt_dismissed');
      if (!hasSeenPrompt) setShowPrompt(true);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    };
  }, []);

  const handleInstallClick = async () => {
    triggerHaptic('success');
    if (deferredPrompt) {
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setShowPrompt(false);
      }
      setDeferredPrompt(null);
    }
  };

  const handleDismiss = () => {
    triggerHaptic('light');
    setShowPrompt(false);
    localStorage.setItem('minadent_pwa_prompt_dismissed', 'true');
  };

  if (!showPrompt || isStandalone) return null;

  return (
    <div className="fixed bottom-24 left-4 right-4 sm:left-auto sm:w-[400px] z-50 animate-in slide-in-from-bottom-5 fade-in duration-300">
      <div className="bg-white dark:bg-gray-800 rounded-3xl p-4 shadow-xl ring-1 ring-gray-900/10 dark:ring-gray-100/10 flex items-start gap-4">
        <div className="p-3 bg-teal-50 dark:bg-teal-900/20 text-teal-600 rounded-2xl shrink-0">
          <Download className="w-6 h-6" />
        </div>
        
        <div className="flex-1">
          <h3 className="font-bold text-gray-900 dark:text-white mb-1">نصب اپلیکیشن مینادنت</h3>
          {isIOS ? (
            <p className="text-xs text-gray-500 mb-3 leading-relaxed">
              برای نصب روی آیفون، دکمه <b>Share</b> را بزنید و سپس <b>Add to Home Screen</b> را انتخاب کنید.
            </p>
          ) : (
            <p className="text-xs text-gray-500 mb-3">
              برای دسترسی سریع‌تر و کارکرد آفلاین، برنامه را روی گوشی خود نصب کنید.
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

import React, { useState, useEffect } from 'react';
import { Globe, QrCode, Copy, Check, Download, UserPlus } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { useAppStore } from '../store';
import { useNavigate } from 'react-router-dom';

interface OnlineBookingPrefs {
  smsOtpEnabled: boolean;
  prepaymentRequired: boolean;
}

const PREFS_KEY = 'minadent_online_booking_prefs';

export default function OnlineBooking() {
  const { appointments, convertTempAppointmentToPatient } = useAppStore();
  const navigate = useNavigate();
  const [copied, setCopied] = useState(false);
  const [convertingId, setConvertingId] = useState<string | null>(null);
  const [prefs, setPrefs] = useState<OnlineBookingPrefs>(() => {
    try {
      const saved = localStorage.getItem(PREFS_KEY);
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore storage error
    }
    return { smsOtpEnabled: true, prepaymentRequired: false };
  });

  useEffect(() => {
    try {
      localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore
    }
  }, [prefs]);

  const bookingUrl =
    typeof window !== 'undefined' && window.location.hostname.endsWith('github.io')
      ? `${window.location.origin}${window.location.pathname}#/book`
      : `${window.location.origin}/book`;
  const tempAppointments = appointments.filter((a) => !a.patientId && a.tempPatient);

  const handleCopy = () => {
    triggerHaptic('success');
    navigator.clipboard?.writeText(bookingUrl).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownloadStandCard = () => {
    triggerHaptic('success');
    const safeUrl = bookingUrl.replace(/[<>&"]/g, '');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="720" viewBox="0 0 600 720">
  <rect width="600" height="720" rx="36" fill="#0f766e"/>
  <rect x="28" y="28" width="544" height="664" rx="28" fill="#ffffff"/>
  <text x="300" y="110" text-anchor="middle" font-family="sans-serif" font-size="36" font-weight="bold" fill="#0f172a">کلینیک دندانپزشکی مینادنتال</text>
  <text x="300" y="158" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#475569">رزرو آنلاین نوبت دندانپزشکی</text>
  <rect x="170" y="210" width="260" height="260" rx="24" fill="#f8fafc" stroke="#0d9488" stroke-width="4"/>
  <text x="300" y="348" text-anchor="middle" font-family="monospace" font-size="26" font-weight="bold" fill="#0f766e">MinaDental QR</text>
  <text x="300" y="545" text-anchor="middle" font-family="monospace" font-size="16" fill="#334155">${safeUrl}</text>
  <text x="300" y="615" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#64748b">جهت دریافت نوبت آنلاین آدرس بالا را باز کنید</text>
</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'minadental-online-booking-stand.svg';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleConvert = async (apptId: string) => {
    if (convertingId === apptId) return;
    setConvertingId(apptId);
    try {
      const created = await convertTempAppointmentToPatient(apptId);
      if (created) {
        triggerHaptic('success');
        navigate(`/patients/${created.id}`);
      }
    } finally {
      setConvertingId(null);
    }
  };

  return (
    <div className="pb-24 pt-4 px-4 max-w-4xl mx-auto space-y-6 h-full flex flex-col" dir="rtl">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">نوبت‌دهی آنلاین</h2>
        <p className="text-gray-500 mt-1">مدیریت لینک رزرو، تنظیمات درگاه و تبدیل نوبت‌های موقت به پرونده دائم</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="md:col-span-2 space-y-6">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-12 h-12 bg-teal-50 dark:bg-teal-900/30 text-teal-600 rounded-2xl flex items-center justify-center">
                <Globe className="w-6 h-6" />
              </div>
              <div>
                <h3 className="font-bold text-gray-900 dark:text-white">لینک رزرو اختصاصی</h3>
                <p className="text-sm text-gray-500">این لینک را در بیو اینستاگرام یا سایت خود قرار دهید</p>
              </div>
            </div>

            <div className="flex items-center gap-2 p-2 bg-gray-50 dark:bg-gray-900 rounded-2xl border border-gray-100 dark:border-gray-700">
              <button
                type="button"
                onClick={handleCopy}
                aria-label="کپی لینک نوبت‌دهی"
                className="flex items-center justify-center w-12 h-12 bg-white dark:bg-gray-800 rounded-xl shadow-sm text-gray-600 hover:text-teal-600 transition-colors"
              >
                {copied ? <Check className="w-5 h-5 text-green-500" /> : <Copy className="w-5 h-5" />}
              </button>
              <input
                type="text"
                readOnly
                value={bookingUrl}
                className="flex-1 bg-transparent border-none text-left font-mono text-sm text-gray-600 dark:text-gray-300 focus:ring-0 px-2"
                dir="ltr"
              />
            </div>
          </div>

          <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
            <h3 className="font-bold text-gray-900 dark:text-white mb-4">تنظیمات درگاه نوبت‌دهی</h3>

            <div className="space-y-4">
              <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/50 rounded-2xl">
                <div>
                  <p className="font-bold text-sm text-gray-900 dark:text-white">تایید پیامکی</p>
                  <p className="text-xs text-gray-500 mt-1">ارسال کد یکبار مصرف (OTP) برای ثبت نوبت</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.smsOtpEnabled}
                  onClick={() => {
                    triggerHaptic('light');
                    setPrefs((p) => ({ ...p, smsOtpEnabled: !p.smsOtpEnabled }));
                  }}
                  className={cn(
                    'w-12 h-6 rounded-full relative transition-colors',
                    prefs.smsOtpEnabled ? 'bg-teal-500' : 'bg-gray-300 dark:bg-gray-700'
                  )}
                >
                  <span
                    className={cn(
                      'block w-4 h-4 bg-white rounded-full transition-transform absolute top-1',
                      prefs.smsOtpEnabled ? 'left-1 translate-x-6' : 'left-1 translate-x-0'
                    )}
                  />
                </button>
              </div>

              <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/50 rounded-2xl">
                <div>
                  <p className="font-bold text-sm text-gray-900 dark:text-white">پیش‌پرداخت اجباری</p>
                  <p className="text-xs text-gray-500 mt-1">اخذ مبلغ ویزیت قبل از قطعی شدن نوبت</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={prefs.prepaymentRequired}
                  onClick={() => {
                    triggerHaptic('light');
                    setPrefs((p) => ({ ...p, prepaymentRequired: !p.prepaymentRequired }));
                  }}
                  className={cn(
                    'w-12 h-6 rounded-full relative transition-colors',
                    prefs.prepaymentRequired ? 'bg-teal-500' : 'bg-gray-300 dark:bg-gray-700'
                  )}
                >
                  <span
                    className={cn(
                      'block w-4 h-4 bg-white rounded-full transition-transform absolute top-1',
                      prefs.prepaymentRequired ? 'left-1 translate-x-6' : 'left-1 translate-x-0'
                    )}
                  />
                </button>
              </div>
            </div>
          </div>

          {tempAppointments.length > 0 && (
            <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 space-y-3">
              <h3 className="font-bold text-gray-900 dark:text-white">
                نوبت‌های موقت بدون پرونده ({toPersianDigits(tempAppointments.length)})
              </h3>
              <div className="space-y-2">
                {tempAppointments.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-2xl bg-indigo-50/60 dark:bg-indigo-900/20 border border-indigo-100 dark:border-indigo-900/40"
                  >
                    <div>
                      <p className="text-xs font-bold text-slate-900 dark:text-white">
                        {a.tempPatient?.firstName} {a.tempPatient?.lastName}
                      </p>
                      <p className="text-[11px] text-slate-500 font-mono" dir="ltr">
                        {a.tempPatient?.mobile ? toPersianDigits(a.tempPatient.mobile) : ''} {a.trackingCode ? `• ${a.trackingCode}` : ''}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={convertingId === a.id}
                      onClick={() => handleConvert(a.id)}
                      className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      {convertingId === a.id ? 'در حال تبدیل...' : 'تشکیل پرونده دائم'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 flex flex-col items-center text-center">
            <h3 className="font-bold text-gray-900 dark:text-white mb-6">کارت استند نوبت‌دهی</h3>
            <div className="w-48 h-48 bg-white p-2 rounded-2xl shadow-sm ring-1 ring-gray-200 mb-6 flex items-center justify-center">
              <QrCode className="w-32 h-32 text-gray-900" strokeWidth={1} />
            </div>
            <p className="text-sm text-gray-500 mb-4">
              مناسب برای چاپ و نصب در استند پذیرش مطب
            </p>
            <button
              type="button"
              onClick={handleDownloadStandCard}
              className="w-full py-3 bg-teal-50 text-teal-700 font-bold rounded-xl hover:bg-teal-100 transition-colors flex items-center justify-center gap-2"
            >
              <Download className="w-4 h-4" />
              دانلود کارت استند (SVG)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

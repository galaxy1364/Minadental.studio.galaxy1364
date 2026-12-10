import React, { useState } from 'react';
import { Globe, Link as LinkIcon, QrCode, Copy, Check, MessageSquare, Plus, Edit } from 'lucide-react';
import { cn, triggerHaptic } from '../utils';

export default function OnlineBooking() {
  const [copied, setCopied] = useState(false);

  const bookingUrl = `${window.location.origin}/book`;

  const handleCopy = () => {
    triggerHaptic('success');
    navigator.clipboard.writeText(bookingUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="pb-24 pt-4 px-4 max-w-4xl mx-auto space-y-6 h-full flex flex-col">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 dark:text-white">نوبت‌دهی آنلاین</h2>
        <p className="text-gray-500 mt-1">مدیریت لینک‌های رزرو و درگاه آنلاین نوبت‌دهی</p>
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
                onClick={handleCopy}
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
                <div className="w-11 h-6 bg-teal-500 rounded-full relative cursor-pointer">
                  <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform transform translate-x-5" />
                </div>
              </div>
              
              <div className="flex items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/50 rounded-2xl">
                <div>
                  <p className="font-bold text-sm text-gray-900 dark:text-white">پیش‌پرداخت اجباری</p>
                  <p className="text-xs text-gray-500 mt-1">اخذ مبلغ ویزیت قبل از قطعی شدن نوبت</p>
                </div>
                <div className="w-11 h-6 bg-gray-300 dark:bg-gray-700 rounded-full relative cursor-pointer">
                  <div className="absolute left-1 top-1 w-4 h-4 bg-white rounded-full transition-transform" />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white dark:bg-gray-800 p-6 rounded-3xl shadow-sm ring-1 ring-gray-900/5 flex flex-col items-center text-center">
            <h3 className="font-bold text-gray-900 dark:text-white mb-6">کد QR نوبت‌دهی</h3>
            <div className="w-48 h-48 bg-white p-2 rounded-2xl shadow-sm ring-1 ring-gray-200 mb-6 flex items-center justify-center">
              <QrCode className="w-32 h-32 text-gray-900" strokeWidth={1} />
            </div>
            <p className="text-sm text-gray-500 mb-4">
              مناسب برای چاپ و نصب در استند پذیرش مطب
            </p>
            <button className="w-full py-3 bg-teal-50 text-teal-600 font-bold rounded-xl hover:bg-teal-100 transition-colors">
              دانلود تصویر با کیفیت
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

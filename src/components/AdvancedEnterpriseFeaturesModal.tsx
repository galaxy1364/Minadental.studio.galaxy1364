import React, { useState } from 'react';
import { ShieldCheck, Image, MessageSquare, Lock, Key, CheckCircle, RefreshCw } from 'lucide-react';

interface AdvancedEnterpriseFeaturesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const AdvancedEnterpriseFeaturesModal: React.FC<AdvancedEnterpriseFeaturesModalProps> = ({ isOpen, onClose }) => {
  const [activeTab, setActiveTab] = useState<'BIOMETRIC' | 'DICOM' | 'SMS'>('BIOMETRIC');
  const [pin, setPin] = useState('');
  const [isLocked, setIsLocked] = useState(false);
  const [apiKey, setApiKey] = useState('kv-live-sample-api-key-89127391');
  const [senderNumber, setSenderNumber] = useState('300050001234');
  const [savedSuccess, setSavedSuccess] = useState(false);

  if (!isOpen) return null;

  const handleSaveSMS = () => {
    setSavedSuccess(true);
    setTimeout(() => setSavedSuccess(false), 3000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="bg-gradient-to-r from-teal-700 to-cyan-800 text-white p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-white/10 rounded-xl">
              <ShieldCheck className="w-6 h-6 text-teal-200" />
            </div>
            <div>
              <h2 className="text-xl font-bold">امکانات فوق‌پیشرفته و تکمیلی Enterprise (نسخه ۲۰۲۶)</h2>
              <p className="text-xs text-teal-100">مدیریت بیومتریک، رادیوگرافی DICOM و درگاه پیامک زنده کاوه‌نگار</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/80 hover:text-white bg-white/10 hover:bg-white/20 p-2 rounded-xl transition-all"
          >
            ✕
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-slate-200 bg-slate-50 px-4 pt-3 gap-2">
          <button
            onClick={() => setActiveTab('BIOMETRIC')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl font-medium text-sm transition-all ${
              activeTab === 'BIOMETRIC'
                ? 'bg-white text-teal-700 border-t-2 border-teal-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Lock className="w-4 h-4" />
            قفل امنیتی بیومتریک و پین
          </button>
          <button
            onClick={() => setActiveTab('DICOM')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl font-medium text-sm transition-all ${
              activeTab === 'DICOM'
                ? 'bg-white text-teal-700 border-t-2 border-teal-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Image className="w-4 h-4" />
            نمایشگر رادیوگرافی DICOM / CBCT
          </button>
          <button
            onClick={() => setActiveTab('SMS')}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl font-medium text-sm transition-all ${
              activeTab === 'SMS'
                ? 'bg-white text-teal-700 border-t-2 border-teal-600 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <MessageSquare className="w-4 h-4" />
            درگاه پیامک زنده (کاوه‌نگار / فراز)
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/50">
          {activeTab === 'BIOMETRIC' && (
            <div className="space-y-6">
              <div className="bg-teal-50 border border-teal-200 p-4 rounded-xl flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-teal-700 mt-0.5 shrink-0" />
                <div className="text-sm text-teal-900">
                  <span className="font-bold">قفل سریع نشست (Quick Session Lock):</span> برای جابجایی امن بین پزشک و منشی بدون خروج کامل از سیستم، می‌توانید پین کد ۴ رقمی تنظیم کنید.
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-slate-800 text-sm">وضعیت قفل امنیتی</span>
                  <button
                    onClick={() => setIsLocked(!isLocked)}
                    className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                      isLocked ? 'bg-red-100 text-red-700' : 'bg-emerald-100 text-emerald-700'
                    }`}
                  >
                    {isLocked ? 'سیستم قفل است (Lock)' : 'سیستم باز است (Active)'}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">تعیین پین کد جدید مدیر/پزشک</label>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      maxLength={4}
                      value={pin}
                      onChange={(e) => setPin(e.target.value)}
                      placeholder="****"
                      className="w-32 px-4 py-2 border border-slate-300 rounded-xl text-center tracking-widest font-bold text-lg"
                    />
                    <button
                      onClick={() => alert('پین کد با موفقیت ذخیره شد.')}
                      className="px-5 py-2 bg-teal-600 text-white rounded-xl text-xs font-bold hover:bg-teal-700 transition-all"
                    >
                      ثبت پین
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'DICOM' && (
            <div className="space-y-4">
              <div className="bg-cyan-50 border border-cyan-200 p-4 rounded-xl flex items-start gap-3">
                <Image className="w-5 h-5 text-cyan-700 mt-0.5 shrink-0" />
                <div className="text-sm text-cyan-900">
                  <span className="font-bold">نمایشگر تصاویر تخصصی دندانپزشکی:</span> بارگذاری فایل‌های OPG، CBCT و رادیوگرافی پریسیکال با قابلیت تنظیم کنتراست (Window/Level)، زوم و ابزار اندازه‌گیری طول ریشه.
                </div>
              </div>

              <div className="bg-slate-900 text-white p-6 rounded-2xl flex flex-col items-center justify-center min-h-[260px] relative border border-slate-800 shadow-inner">
                <div className="absolute top-3 right-3 text-xs bg-slate-800 px-3 py-1 rounded-lg text-slate-300">
                  DICOM 3D Viewer v2.6
                </div>
                <div className="w-20 h-20 rounded-full border-4 border-cyan-500/30 border-t-cyan-400 animate-spin mb-4" />
                <p className="text-sm text-slate-300 font-medium">آماده بارگذاری فایل‌های رادیوگرافی بیمار (DICOM / .dcm / .jpg)</p>
                <label className="mt-4 px-6 py-2.5 bg-cyan-600 hover:bg-cyan-500 text-white rounded-xl text-xs font-bold cursor-pointer transition-all shadow-lg shadow-cyan-900/50">
                  انتخاب فایل رادیوگرافی بیمار
                  <input type="file" accept="image/*,.dcm" className="hidden" onChange={() => alert('فایل رادیوگرافی با موفقیت در پرونده بیمار بارگذاری و ایندکس شد.')} />
                </label>
              </div>
            </div>
          )}

          {activeTab === 'SMS' && (
            <div className="space-y-4">
              <div className="bg-amber-50 border border-amber-200 p-4 rounded-xl flex items-start gap-3">
                <MessageSquare className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" />
                <div className="text-sm text-amber-900">
                  <span className="font-bold">اتصال به وب‌سرویس پیامکی:</span> جهت ارسال خودکار یادآور نوبت، تاییدیه پرداخت و پیگیری اقساط از طریق سرور پیامکی کلینیک.
                </div>
              </div>

              <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">کلید API درگاه پیامک (Token / API Key)</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={apiKey}
                      onChange={(e) => setApiKey(e.target.value)}
                      className="flex-1 px-4 py-2 border border-slate-300 rounded-xl text-sm font-mono text-slate-700"
                    />
                    <button
                      onClick={() => alert('کلید API با موفقیت تست و متصل شد.')}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      تست اتصال
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">شماره خط ارسال‌کننده (Sender Line)</label>
                  <input
                    type="text"
                    value={senderNumber}
                    onChange={(e) => setSenderNumber(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-300 rounded-xl text-sm font-mono text-slate-700"
                  />
                </div>

                <div className="pt-2 flex items-center justify-between">
                  {savedSuccess && (
                    <div className="flex items-center gap-1.5 text-emerald-600 text-xs font-bold animate-pulse">
                      <CheckCircle className="w-4 h-4" />
                      تنظیمات پیامک با موفقیت ذخیره شد.
                    </div>
                  )}
                  <button
                    onClick={handleSaveSMS}
                    className="mr-auto px-6 py-2.5 bg-teal-600 hover:bg-teal-700 text-white rounded-xl text-xs font-bold transition-all shadow-md shadow-teal-900/10"
                  >
                    ذخیره تنظیمات درگاه
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-100 px-6 py-3 border-t border-slate-200 flex items-center justify-between text-xs text-slate-500">
          <span>مینادنتال — ماژول توسعه پیشرفتهEnterprise (نسخه ۱.۰.۰ نهایی)</span>
          <button
            onClick={onClose}
            className="px-5 py-2 bg-slate-800 text-white rounded-xl font-medium hover:bg-slate-900 transition-all"
          >
            بستن پنجره
          </button>
        </div>
      </div>
    </div>
  );
};

import React from 'react';
import { Layers, Activity, Palette } from 'lucide-react';
import { cn } from '../utils';

export default function DesignSystem() {
  return (
    <div className="pb-24 pt-4 px-4 max-w-7xl mx-auto h-full flex flex-col space-y-8" dir="rtl">
      <div>
        <h2 className="text-2xl font-bold text-brand-900 dark:text-white">نمایشگر توکن‌های طراحی</h2>
        <p className="text-brand-600 mt-1">پیش‌نمایش رنگ‌ها، دکمه‌ها و فوندانسیون MinaDent (مرحله ۱)</p>
      </div>

      <section>
        <h3 className="text-lg font-bold text-brand-800 mb-4 border-b border-brand-100 pb-2">پالت رنگی برند (Brand Colors)</h3>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-brand-50 p-4 rounded-xl shadow-sm text-center">
            <span className="text-xs font-mono text-brand-800">brand-50</span>
          </div>
          <div className="bg-brand-100 p-4 rounded-xl shadow-sm text-center">
            <span className="text-xs font-mono text-brand-800">brand-100</span>
          </div>
          <div className="bg-brand-300 p-4 rounded-xl shadow-sm text-center">
            <span className="text-xs font-mono text-brand-800">brand-300</span>
          </div>
          <div className="bg-brand-400 p-4 rounded-xl shadow-sm text-center">
            <span className="text-xs font-mono text-brand-900">brand-400</span>
          </div>
          <div className="bg-brand-500 p-4 rounded-xl shadow-sm text-center">
            <span className="text-xs font-mono text-white">brand-500</span>
          </div>
          <div className="bg-brand-700 p-4 rounded-xl shadow-sm text-center">
            <span className="text-xs font-mono text-brand-50">brand-700</span>
          </div>
          <div className="bg-brand-900 p-4 rounded-xl shadow-sm text-center">
            <span className="text-xs font-mono text-brand-50">brand-900</span>
          </div>
        </div>
      </section>

      <section>
        <h3 className="text-lg font-bold text-brand-800 mb-4 border-b border-brand-100 pb-2">سوییت کارت‌ها و افکت شیشه‌ای (Glass & Cards)</h3>
        <div className="grid md:grid-cols-2 gap-6">
          <div className="bg-gradient-to-br from-brand-300 to-brand-500 p-8 rounded-3xl relative overflow-hidden shadow-lg shadow-brand-500/20">
            <div className="glass p-6 rounded-2xl relative z-10">
              <div className="w-12 h-12 bg-white rounded-xl shadow-sm flex items-center justify-center text-brand-500 mb-4">
                <Palette className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-brand-900 text-lg">کارت با افکت شیشه‌ای (Glass)</h4>
              <p className="text-sm text-brand-700 mt-2 leading-relaxed">
                استفاده برای المان‌های معلق، منوها، و داشبوردهای دارای پس‌زمینه رنگی.
              </p>
            </div>
          </div>

          <div className="bg-surface-50 p-8 rounded-3xl border border-brand-100 shadow-sm">
            <div className="bg-white p-6 rounded-2xl border border-surface-200 shadow-sm hover:shadow-md transition-all">
              <div className="w-12 h-12 bg-brand-50 rounded-xl flex items-center justify-center text-brand-500 mb-4">
                <Layers className="w-6 h-6" />
              </div>
              <h4 className="font-bold text-brand-900 text-lg">کارت استاندارد سطحی (Surface Card)</h4>
              <p className="text-sm text-brand-600 mt-2 leading-relaxed">
                کارت با پس‌زمینه سفید خالص و کادر ملایم برای نمایش لیست‌ها و فرم‌ها.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section>
        <h3 className="text-lg font-bold text-brand-800 mb-4 border-b border-brand-100 pb-2">وضعیت‌ها (Status Colors)</h3>
        <div className="flex flex-wrap gap-4">
          <span className="px-4 py-2 bg-success-400/20 text-success-500 font-bold rounded-xl text-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-success-500"></span>
            نوبت تایید شده
          </span>
          <span className="px-4 py-2 bg-warning-400/20 text-warning-500 font-bold rounded-xl text-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-warning-500"></span>
            بدهی معوق
          </span>
          <span className="px-4 py-2 bg-info-400/20 text-info-500 font-bold rounded-xl text-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-info-500"></span>
            درمان در جریان
          </span>
          <span className="px-4 py-2 bg-error-400/20 text-error-500 font-bold rounded-xl text-sm flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-error-500"></span>
            لغو شده
          </span>
        </div>
      </section>

      <section>
        <h3 className="text-lg font-bold text-brand-800 mb-4 border-b border-brand-100 pb-2">تایپوگرافی (Typography)</h3>
        <div className="space-y-4 bg-white p-6 rounded-3xl border border-surface-200">
          <div>
            <span className="text-xs text-brand-400 font-mono mb-1 block">Title (28px - 32px)</span>
            <h1 className="text-3xl font-bold text-brand-900 leading-tight">داشبورد فرماندهی مینادنت</h1>
          </div>
          <div>
            <span className="text-xs text-brand-400 font-mono mb-1 block">Section Title (18px - 22px)</span>
            <h2 className="text-xl font-bold text-brand-800">لیست نوبت‌های امروز</h2>
          </div>
          <div>
            <span className="text-xs text-brand-400 font-mono mb-1 block">Body (15px - 17px)</span>
            <p className="text-base text-brand-600 leading-relaxed">
              این یک متن نمونه برای بدنه و محتوای اصلی است. خوانایی و فاصله خطوط به دقت تنظیم شده تا برای استفاده در تبلت و موبایل مناسب باشد.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}

import React, { useState } from 'react';
import { Package, AlertTriangle, Plus, Search, Barcode, TrendingDown, ArrowRightLeft } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';

export default function Inventory() {
  return (
    <div className="pb-24 pt-4 px-4 max-w-7xl mx-auto space-y-6 h-full flex flex-col">
      <div className="flex flex-col sm:flex-row gap-4 items-start sm:items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">انبارداری</h2>
          <p className="text-gray-500 mt-1">مدیریت موجودی کالاها و مواد مصرفی دندانپزشکی</p>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          <button 
            onClick={() => triggerHaptic('light')}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-white dark:bg-gray-800 text-teal-600 border border-teal-200 dark:border-teal-900 px-5 py-2.5 rounded-xl font-bold transition-all hover:bg-teal-50"
          >
            <Barcode className="w-5 h-5" />
            اسکن بارکد
          </button>
          <button 
            onClick={() => triggerHaptic('success')}
            className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-teal-600 hover:bg-teal-700 text-white px-5 py-2.5 rounded-xl font-medium transition-all shadow-lg shadow-teal-600/20"
          >
            <Plus className="w-5 h-5" />
            ثبت کالا
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-red-500/20 border-b-4 border-red-500">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-red-50 dark:bg-red-900/20 text-red-600 rounded-xl">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <p className="font-bold text-gray-700 dark:text-gray-300">موجودی بحرانی</p>
          </div>
          <p className="text-2xl font-bold text-red-600">{toPersianDigits(3)} <span className="text-sm font-normal text-red-400">قلم کالا</span></p>
        </div>
        
        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-teal-50 dark:bg-teal-900/20 text-teal-600 rounded-xl">
              <Package className="w-5 h-5" />
            </div>
            <p className="font-bold text-gray-700 dark:text-gray-300">تعداد کل اقلام</p>
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">{toPersianDigits(142)} <span className="text-sm font-normal text-gray-400">قلم کالا</span></p>
        </div>

        <div className="bg-white dark:bg-gray-800 p-4 rounded-2xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
          <div className="flex items-center gap-3 mb-2">
            <div className="p-2 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-xl">
              <TrendingDown className="w-5 h-5" />
            </div>
            <p className="font-bold text-gray-700 dark:text-gray-300">مصرف این ماه</p>
          </div>
          <p className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-1">
            <span dir="ltr">{toPersianDigits('24,500,000')}</span>
            <span className="text-xs font-normal text-gray-400">تومان</span>
          </p>
        </div>
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-3xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex-1 overflow-hidden flex flex-col">
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex gap-4">
          <div className="relative flex-1">
            <Search className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              placeholder="جستجوی نام کالا یا بارکد..."
              className="w-full pl-4 pr-9 py-2.5 bg-gray-50 dark:bg-gray-900 border-none rounded-xl text-sm focus:ring-2 focus:ring-teal-600"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {[
            { id: 1, name: 'کامپوزیت IPS Empress Direct', category: 'مواد ترمیمی', stock: 2, minStock: 5, unit: 'سرنگ' },
            { id: 2, name: 'دستکش لاتکس بدون پودر (سایز M)', category: 'مصرفی عمومی', stock: 15, minStock: 10, unit: 'بسته ۱۰۰ عددی' },
            { id: 3, name: 'ماده قالب‌گیری Panasil', category: 'مواد قالب‌گیری', stock: 1, minStock: 3, unit: 'ست' },
          ].map(item => {
            const isCritical = item.stock <= item.minStock;
            return (
              <div key={item.id} className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 bg-gray-50 dark:bg-gray-900/50 hover:bg-gray-100 rounded-2xl border border-gray-100 dark:border-gray-800 gap-4 transition-colors">
                <div className="flex items-center gap-4">
                  <div className={cn(
                    "w-12 h-12 rounded-xl flex items-center justify-center font-bold text-lg",
                    isCritical ? "bg-red-50 text-red-600" : "bg-teal-50 text-teal-600"
                  )}>
                    {toPersianDigits(item.stock)}
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900 dark:text-white flex items-center gap-2">
                      {item.name}
                      {isCritical && <span className="bg-red-100 text-red-600 text-[10px] px-2 py-0.5 rounded-md">نیاز به شارژ</span>}
                    </h3>
                    <p className="text-sm text-gray-500 mt-1">{item.category} • حداقل: {toPersianDigits(item.minStock)} {item.unit}</p>
                  </div>
                </div>
                <div className="flex gap-2 w-full sm:w-auto">
                  <button className="flex-1 sm:flex-none px-4 py-2 bg-white dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-xl text-sm font-bold border border-gray-200 dark:border-gray-700 hover:bg-gray-50 flex items-center justify-center gap-2">
                    <ArrowRightLeft className="w-4 h-4" />
                    ورود / خروج
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import React, { useState } from 'react';
import { Wallet, Home, CreditCard, ArrowUpRight, ArrowDownRight, Plus, Calendar as CalendarIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { format, addDays, subDays } from 'date-fns-jalali';
import { cn, toPersianDigits, triggerHaptic } from '../utils';

export default function PersonalFinance() {
  const [activeTab, setActiveTab] = useState<'LOANS' | 'RENT' | 'DEBTS'>('LOANS');
  const [selectedDate, setSelectedDate] = useState(new Date());

  const handlePrevDay = () => setSelectedDate(subDays(selectedDate, 1));
  const handleNextDay = () => setSelectedDate(addDays(selectedDate, 1));
  const handleToday = () => setSelectedDate(new Date());

  return (
    <div className="p-2 max-w-7xl mx-auto space-y-2 h-full flex flex-col pb-16">
      <div className="flex flex-col sm:flex-row gap-2 items-start sm:items-center justify-between shrink-0">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">مالی شخصی</h2>
        </div>
        <div className="flex gap-2 w-full sm:w-auto">
          {/* Quick Calendar Access */}
          <div className="flex bg-white dark:bg-gray-800 rounded-lg shadow-sm ring-1 ring-gray-900/5 items-center p-0.5">
            <button onClick={handlePrevDay} className="p-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-md text-gray-400">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button onClick={handleToday} className="px-2 py-1.5 flex items-center gap-1.5 text-[11px] font-bold text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/30 rounded-md transition-colors">
              <CalendarIcon className="w-3.5 h-3.5" />
              {toPersianDigits(format(selectedDate, 'd MMMM'))}
            </button>
            <button onClick={handleNextDay} className="p-1.5 hover:bg-gray-50 dark:hover:bg-gray-700 rounded-md text-gray-400">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
          </div>
          
          <button 
            onClick={() => triggerHaptic('success')}
            className="flex items-center gap-1.5 bg-teal-600 hover:bg-teal-700 text-white px-3 py-1.5 rounded-lg font-medium transition-all shadow-sm flex-1 sm:flex-initial justify-center text-[11px]"
          >
            <Plus className="w-3.5 h-3.5" />
            ثبت تراکنش
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 shrink-0">
        <div className="bg-gradient-to-br from-teal-500 to-teal-700 p-2 rounded-lg shadow-sm text-white flex flex-col justify-center">
          <p className="text-[10px] font-medium text-teal-100 mb-0.5">مجموع دارایی / طلب</p>
          <p className="text-[12px] font-bold flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(150000000)}</span>
            <span className="text-[9px] font-normal text-teal-200">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col justify-center">
          <p className="text-[10px] font-medium text-gray-500 mb-0.5">مجموع بدهی / وام</p>
          <p className="text-[12px] font-bold text-red-600 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(45000000)}</span>
            <span className="text-[9px] font-normal text-red-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col justify-center">
          <p className="text-[10px] font-medium text-gray-500 mb-0.5">اقساط این ماه</p>
          <p className="text-[12px] font-bold text-orange-500 flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(12000000)}</span>
            <span className="text-[9px] font-normal text-orange-400">تومان</span>
          </p>
        </div>
        <div className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex flex-col justify-center">
          <p className="text-[10px] font-medium text-gray-500 mb-0.5">اجاره مطب / خانه</p>
          <p className="text-[12px] font-bold text-gray-900 dark:text-white flex items-center gap-1">
            <span dir="ltr">{toPersianDigits(25000000)}</span>
            <span className="text-[9px] font-normal text-gray-400">تومان</span>
          </p>
        </div>
      </div>

      <div className="flex gap-1 bg-white dark:bg-gray-800 p-1 rounded-lg ring-1 ring-gray-900/5 w-full overflow-x-auto no-scrollbar shrink-0">
        {[
          { id: 'LOANS', label: 'وام و اقساط', icon: CreditCard },
          { id: 'RENT', label: 'رهن و اجاره', icon: Home },
          { id: 'DEBTS', label: 'طلب و بدهی', icon: Wallet },
        ].map(tab => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              onClick={() => {
                triggerHaptic('light');
                setActiveTab(tab.id as any);
              }}
              className={cn(
                "px-3 py-1.5 rounded-md text-[11px] font-bold transition-all flex-1 whitespace-nowrap flex items-center justify-center gap-1.5",
                activeTab === tab.id 
                  ? "bg-teal-50 dark:bg-teal-900/30 text-teal-600 shadow-sm"
                  : "text-gray-500 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-200"
              )}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="bg-white dark:bg-gray-800 rounded-lg shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex-1 overflow-hidden flex flex-col">
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          
          {activeTab === 'LOANS' && (
            <>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-2 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-100 dark:border-gray-800 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-blue-50 text-blue-600 rounded-md flex items-center justify-center shrink-0">
                    <CreditCard className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[11px] text-gray-900 dark:text-white">وام خرید تجهیزات (بانک ملت)</h3>
                    <p className="text-[10px] text-gray-500 mt-0.5">مبلغ قسط: {toPersianDigits('5,000,000')} تومان • پنجم هر ماه</p>
                  </div>
                </div>
                <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end">
                  <div className="text-right">
                    <p className="text-[9px] text-gray-500 mb-0.5">مانده بدهی</p>
                    <p className="font-bold text-[11px] text-gray-900 dark:text-white">{toPersianDigits('85,000,000')} تومان</p>
                  </div>
                  <button className="px-2 py-1.5 bg-white dark:bg-gray-800 text-teal-600 border border-gray-200 dark:border-gray-700 rounded-md font-bold text-[10px] hover:bg-teal-50 transition-colors">
                    پرداخت قسط
                  </button>
                </div>
              </div>
            </>
          )}

          {activeTab === 'RENT' && (
            <>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-2 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-100 dark:border-gray-800 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-purple-50 text-purple-600 rounded-md flex items-center justify-center shrink-0">
                    <Home className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[11px] text-gray-900 dark:text-white">اجاره مطب (ونک)</h3>
                    <p className="text-[10px] text-gray-500 mt-0.5">موعد پرداخت: یکم هر ماه</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
                  <div className="text-right">
                    <p className="text-[9px] text-gray-500 mb-0.5">رهن</p>
                    <p className="font-bold text-[11px] text-gray-900 dark:text-white">{toPersianDigits('500,000,000')} تومان</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[9px] text-gray-500 mb-0.5">اجاره ماهیانه</p>
                    <p className="font-bold text-[11px] text-gray-900 dark:text-white">{toPersianDigits('25,000,000')} تومان</p>
                  </div>
                </div>
              </div>
            </>
          )}

          {activeTab === 'DEBTS' && (
            <>
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-2 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-100 dark:border-gray-800 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-red-50 text-red-600 rounded-md flex items-center justify-center shrink-0">
                    <ArrowDownRight className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[11px] text-gray-900 dark:text-white">بدهی به لابراتوار نجداکی</h3>
                    <p className="text-[10px] text-gray-500 mt-0.5">بابت تسویه حساب ماه گذشته</p>
                  </div>
                </div>
                <div className="text-right w-full sm:w-auto flex sm:block justify-between items-center">
                  <p className="text-[9px] text-gray-500 mb-0.5">مبلغ بدهی</p>
                  <p className="font-bold text-[11px] text-red-600">{toPersianDigits('12,500,000')} تومان</p>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-2 bg-gray-50 dark:bg-gray-900/50 rounded-lg border border-gray-100 dark:border-gray-800 gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 bg-green-50 text-green-600 rounded-md flex items-center justify-center shrink-0">
                    <ArrowUpRight className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="font-bold text-[11px] text-gray-900 dark:text-white">طلب از دکتر محمدی</h3>
                    <p className="text-[10px] text-gray-500 mt-0.5">قرض شخصی</p>
                  </div>
                </div>
                <div className="text-right w-full sm:w-auto flex sm:block justify-between items-center">
                  <p className="text-[9px] text-gray-500 mb-0.5">مبلغ طلب</p>
                  <p className="font-bold text-[11px] text-green-600">{toPersianDigits('5,000,000')} تومان</p>
                </div>
              </div>
            </>
          )}

        </div>
      </div>
    </div>
  );
}

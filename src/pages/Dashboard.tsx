import React, { useState, useEffect } from 'react';
import { useAppStore } from '../store';
import { Users, Calendar, TrendingUp, UserPlus, Clock, Package, Activity, ChevronLeft, CheckCircle2, DollarSign } from 'lucide-react';
import { format } from 'date-fns-jalali';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db, handleFirestoreError, OperationType } from '../lib/firebase';

import { cn, triggerHaptic, toPersianDigits } from '../utils';
import { PersianCalendar } from '../components/PersianCalendar';

function aggregateMonthlyRevenue(transactions: { status?: string; type?: string; amount?: number; date?: string }[]) {
  const monthlyRevenue: Record<string, number> = {};
  transactions.forEach((t) => {
    if (t.status === 'COMPLETED' && t.type === 'PAYMENT' && (t.amount || 0) > 0 && t.date) {
      const dateObj = new Date(t.date);
      if (!isNaN(dateObj.getTime())) {
        const month = format(dateObj, 'MMMM');
        monthlyRevenue[month] = (monthlyRevenue[month] || 0) + (t.amount || 0);
      }
    }
  });
  const chartData = Object.keys(monthlyRevenue).map((month) => ({
    month,
    revenue: monthlyRevenue[month],
  }));
  if (chartData.length === 0) {
    return [
      { month: 'فروردین', revenue: 12000000 },
      { month: 'اردیبهشت', revenue: 15000000 },
      { month: 'خرداد', revenue: 18000000 },
      { month: 'تیر', revenue: 14000000 },
    ];
  }
  return chartData;
}

export default function Dashboard() {
  const { patients, appointments, currentUser, updateAppointmentStatus, financeTransactions } = useAppStore();
  const navigate = useNavigate();
  const today = new Date();
  
  // State for Dashboard Calendar
  const [selectedDate, setSelectedDate] = useState(new Date());
  
  // State for Revenue Chart
  const [revenueData, setRevenueData] = useState<{ month: string; revenue: number }[]>(() =>
    aggregateMonthlyRevenue(financeTransactions)
  );

  useEffect(() => {
    setRevenueData(aggregateMonthlyRevenue(financeTransactions));
  }, [financeTransactions]);

  useEffect(() => {
    let unsubscribeSnapshot: (() => void) | null = null;
    const unsubscribeAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubscribeSnapshot) {
        unsubscribeSnapshot();
        unsubscribeSnapshot = null;
      }
      if (!firebaseUser) return;

      const q = query(collection(db, 'financeTransactions'), limit(200));
      unsubscribeSnapshot = onSnapshot(
        q,
        (snapshot) => {
          const docs = snapshot.docs.map((d) => d.data() as { status?: string; type?: string; amount?: number; date?: string });
          if (docs.length > 0) {
            setRevenueData(aggregateMonthlyRevenue(docs));
          }
        },
        (error) => {
          handleFirestoreError(error, OperationType.LIST, 'financeTransactions');
        }
      );
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeSnapshot) unsubscribeSnapshot();
    };
  }, []);

  const todayAppointments = appointments.filter(a => {
    const apptDate = new Date(a.date);
    return apptDate.getDate() === today.getDate() &&
           apptDate.getMonth() === today.getMonth() &&
           apptDate.getFullYear() === today.getFullYear();
  });

  const bookedCount = todayAppointments.filter(a => a.status === 'BOOKED' || a.status === 'CONFIRMED').length;
  const inProgressCount = todayAppointments.filter(a => a.status === 'ARRIVED' || a.status === 'IN_UNIT' || a.status === 'TREATED').length;
  const paymentCount = todayAppointments.filter(a => a.status === 'PENDING_PAYMENT').length;

  // Calendar Events
  const calendarEvents = appointments.map(a => {
    let type: 'normal' | 'warning' | 'success' = 'normal';
    if (a.status === 'NO_SHOW' || a.status === 'CANCELLED') type = 'warning';
    if (a.status === 'COMPLETED' || a.status === 'TREATED') type = 'success';
    
    return {
      date: new Date(a.date).toISOString().split('T')[0],
      type
    };
  });

  // Navigate to appointments on day select
  const handleSelectDate = (date: Date) => {
    setSelectedDate(date);
  };

  return (
    <div className="pb-20 pt-2 px-2 max-w-7xl mx-auto space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">
            سلام، {currentUser?.name || 'همکار گرامی'}
          </h2>
          <p className="text-[11px] text-gray-500 mt-0.5">
            امروز {format(today, 'EEEE d MMMM yyyy')}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <div className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-medium text-gray-600 dark:text-gray-400">کل بیماران</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{toPersianDigits(patients.length)}</p>
          </div>
          <div className="p-1.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-lg">
            <Users className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-medium text-gray-600 dark:text-gray-400">نوبت‌های امروز</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{toPersianDigits(todayAppointments.length)}</p>
          </div>
          <div className="p-1.5 bg-teal-50 dark:bg-teal-900/20 text-teal-600 rounded-lg">
            <Calendar className="w-4 h-4" />
          </div>
        </div>
        
        <div className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-medium text-gray-600 dark:text-gray-400">در جریان</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{toPersianDigits(inProgressCount)}</p>
          </div>
          <div className="p-1.5 bg-purple-50 dark:bg-purple-900/20 text-purple-600 rounded-lg">
            <Clock className="w-4 h-4" />
          </div>
        </div>

        <div className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex items-center justify-between">
          <div>
            <p className="text-[10px] font-medium text-gray-600 dark:text-gray-400">صندوق</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{toPersianDigits(paymentCount)}</p>
          </div>
          <div className="p-1.5 bg-orange-50 dark:bg-orange-900/20 text-orange-600 rounded-lg">
            <TrendingUp className="w-4 h-4" />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        
        {/* Main Content Area */}
        <div className="xl:col-span-2 space-y-3">
          {/* Critical Inventory */}
          <div className="bg-orange-50 dark:bg-orange-900/10 p-3 rounded-xl border border-orange-100 dark:border-orange-900/50 flex flex-row items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="p-2 bg-white dark:bg-gray-800 text-orange-600 rounded-lg shadow-sm">
                <Package className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-[11px] text-orange-900 dark:text-orange-400">هشدار موجودی بحرانی</h3>
                <p className="text-[10px] text-orange-700 dark:text-orange-300">۳ قلم کالا در انبار به حداقل رسیده‌اند.</p>
              </div>
            </div>
            <Link to="/inventory" className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold rounded-lg transition-colors text-center shadow-sm whitespace-nowrap">
              مشاهده انبار
            </Link>
          </div>

          {/* Patient Pipeline Tracker */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-3 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-[13px] font-bold text-gray-900 dark:text-white">خط روند بیماران (امروز)</h3>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {/* Column 1: Waiting */}
              <div className="bg-gray-50 dark:bg-gray-900/50 p-2 rounded-xl border border-gray-100 dark:border-gray-800">
                <h4 className="font-bold text-[11px] text-gray-700 dark:text-gray-300 mb-2 flex items-center justify-between">
                  در انتظار پذیرش
                  <span className="bg-white dark:bg-gray-800 px-1.5 py-0.5 rounded text-[10px]">{toPersianDigits(bookedCount)}</span>
                </h4>
                <div className="space-y-1.5">
                  {todayAppointments.filter(a => a.status === 'BOOKED' || a.status === 'CONFIRMED').map(appt => {
                    const patient = patients.find(p => p.id === appt.patientId);
                    return (
                      <div key={appt.id} className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm border-r-[3px] border-amber-400 flex flex-col gap-1.5">
                        <div className="flex items-start justify-between">
                          <p className="font-bold text-[11px] text-gray-900 dark:text-white truncate pr-1">
                            {patient ? `${patient.firstName} ${patient.lastName}` : appt.tempPatient?.lastName || 'ناشناس'}
                          </p>
                          <span className="text-[10px] text-gray-500 whitespace-nowrap">{toPersianDigits(format(new Date(appt.date), 'HH:mm'))}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-[10px] text-gray-500 truncate">{appt.type}</span>
                          <button 
                            onClick={() => {
                              triggerHaptic('medium');
                              updateAppointmentStatus(appt.id, 'ARRIVED');
                            }}
                            className="px-2 py-1 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-md text-[10px] font-bold transition-colors"
                          >
                            ثبت پذیرش
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Column 2: In Treatment */}
              <div className="bg-teal-50/50 dark:bg-teal-900/10 p-2 rounded-xl border border-teal-100 dark:border-teal-900/50">
                <h4 className="font-bold text-[11px] text-teal-800 dark:text-teal-400 mb-2 flex items-center justify-between">
                  درمانگاه
                  <span className="bg-white dark:bg-gray-800 px-1.5 py-0.5 rounded text-[10px] text-gray-700">{toPersianDigits(inProgressCount)}</span>
                </h4>
                <div className="space-y-1.5">
                  {todayAppointments.filter(a => a.status === 'ARRIVED' || a.status === 'IN_UNIT' || a.status === 'TREATED').map(appt => {
                    const patient = patients.find(p => p.id === appt.patientId);
                    return (
                      <div key={appt.id} className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm border-r-[3px] border-teal-400 flex flex-col gap-1.5">
                        <div>
                          <p className="font-bold text-[11px] text-gray-900 dark:text-white truncate">
                            {patient ? `${patient.firstName} ${patient.lastName}` : 'ناشناس'}
                          </p>
                          <p className="text-[10px] text-gray-500 mt-0.5">
                            {appt.status === 'ARRIVED' ? 'پذیرش شده' : appt.status === 'IN_UNIT' ? 'روی یونیت' : 'اتمام درمان'}
                          </p>
                        </div>
                        <div className="flex gap-1.5">
                          <button 
                            onClick={() => {
                              triggerHaptic('light');
                              updateAppointmentStatus(appt.id, 'IN_UNIT');
                            }}
                            className="flex-1 py-1 bg-teal-50 hover:bg-teal-100 text-teal-700 rounded-md text-[10px] font-bold transition-colors"
                          >
                            یونیت
                          </button>
                          <button 
                            onClick={() => {
                              triggerHaptic('success');
                              updateAppointmentStatus(appt.id, 'PENDING_PAYMENT');
                            }}
                            className="flex-1 py-1 bg-orange-50 hover:bg-orange-100 text-orange-700 rounded-md text-[10px] font-bold transition-colors"
                          >
                            صندوق
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Column 3: Payment */}
              <div className="bg-orange-50/50 dark:bg-orange-900/10 p-2 rounded-xl border border-orange-100 dark:border-orange-900/50">
                <h4 className="font-bold text-[11px] text-orange-800 dark:text-orange-400 mb-2 flex items-center justify-between">
                  صندوق
                  <span className="bg-white dark:bg-gray-800 px-1.5 py-0.5 rounded text-[10px] text-gray-700">{toPersianDigits(paymentCount)}</span>
                </h4>
                <div className="space-y-1.5">
                  {todayAppointments.filter(a => a.status === 'PENDING_PAYMENT').map(appt => {
                    const patient = patients.find(p => p.id === appt.patientId);
                    return (
                      <div key={appt.id} className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm border-r-[3px] border-orange-400 flex flex-col gap-1.5">
                        <div className="flex justify-between items-start">
                          <p className="font-bold text-[11px] text-gray-900 dark:text-white truncate">
                            {patient ? `${patient.firstName} ${patient.lastName}` : 'ناشناس'}
                          </p>
                          <p className="text-[9px] text-orange-600 bg-orange-50 dark:bg-orange-900/20 px-1 py-0.5 rounded">در انتظار</p>
                        </div>
                        <button 
                          onClick={() => {
                            triggerHaptic('success');
                            updateAppointmentStatus(appt.id, 'COMPLETED');
                          }}
                          className="w-full py-1 bg-green-50 hover:bg-green-100 text-green-700 rounded-md text-[10px] font-bold transition-colors"
                        >
                          تسویه شد
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
        
        {/* Revenue Chart Widget */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 mb-4 animate-in slide-in-from-bottom-2 duration-500">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[13px] font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-green-600" />
              درآمد ماهانه (تومان)
            </h3>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={revenueData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#374151" opacity={0.2} />
                <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#6B7280' }} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#6B7280' }} tickFormatter={(value) => `${value.toLocaleString()}`} />
                <Tooltip
                  cursor={{ fill: 'rgba(0, 0, 0, 0.05)' }}
                  contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
                  formatter={(value: number) => [`${value.toLocaleString()} تومان`, 'درآمد']}
                />
                <Bar dataKey="revenue" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Active Treatments Widget */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 mb-4 animate-in slide-in-from-bottom-2 duration-500">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[13px] font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-teal-600" />
              خلاصه وضعیت درمان‌های جاری (فعال)
            </h3>
            <Link to="/treatments" onClick={() => triggerHaptic('light')} className="text-[10px] font-bold text-teal-600 flex items-center gap-0.5 hover:text-teal-700">
              مدیریت درمان‌ها
              <ChevronLeft className="w-3 h-3" />
            </Link>
          </div>
          
          <div className="space-y-3">
            {/* Treatment Item 1 */}
            <div className="p-3 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h4 className="font-bold text-xs text-gray-900 dark:text-white mb-0.5">ایمپلنت و روکش - فک بالا</h4>
                  <p className="text-[10px] text-gray-500">بیمار: مریم رضایی • دندان: ۱۴</p>
                </div>
                <span className="bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400 text-[9px] font-bold px-2 py-0.5 rounded-full">
                  در حال هیلینگ
                </span>
              </div>
              
              {/* Graphical Stepper for Treatment Status */}
              <div className="relative pt-2">
                <div className="absolute top-1/2 left-2 right-2 h-0.5 bg-gray-200 dark:bg-gray-700 -translate-y-1/2 z-0"></div>
                <div className="relative z-10 flex justify-between">
                  {/* Step 1: Done */}
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-5 h-5 rounded-full bg-teal-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800">
                      <CheckCircle2 className="w-3 h-3" />
                    </div>
                    <span className="text-[8px] font-bold text-teal-600 dark:text-teal-400">جراحی</span>
                  </div>
                  {/* Step 2: Current */}
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800 shadow-lg shadow-blue-500/30 animate-pulse">
                      <Clock className="w-3 h-3" />
                    </div>
                    <span className="text-[8px] font-bold text-blue-600 dark:text-blue-400">هیلینگ</span>
                  </div>
                  {/* Step 3: Pending */}
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-5 h-5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-400 flex items-center justify-center ring-2 ring-white dark:ring-gray-800">
                      <div className="w-1.5 h-1.5 rounded-full bg-gray-400"></div>
                    </div>
                    <span className="text-[8px] font-bold text-gray-400">قالب‌گیری</span>
                  </div>
                  {/* Step 4: Pending */}
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-5 h-5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-400 flex items-center justify-center ring-2 ring-white dark:ring-gray-800">
                      <div className="w-1.5 h-1.5 rounded-full bg-gray-400"></div>
                    </div>
                    <span className="text-[8px] font-bold text-gray-400">روکش</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Treatment Item 2 */}
            <div className="p-3 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800">
              <div className="flex justify-between items-start mb-3">
                <div>
                  <h4 className="font-bold text-xs text-gray-900 dark:text-white mb-0.5">عصب‌کشی و ترمیم</h4>
                  <p className="text-[10px] text-gray-500">بیمار: علی احمدی • دندان: ۳۶</p>
                </div>
                <span className="bg-purple-50 text-purple-700 dark:bg-purple-900/20 dark:text-purple-400 text-[9px] font-bold px-2 py-0.5 rounded-full">
                  لابراتوار (در حال ساخت)
                </span>
              </div>
              
              {/* Graphical Stepper for Treatment Status */}
              <div className="relative pt-2">
                <div className="absolute top-1/2 left-2 right-2 h-0.5 bg-gray-200 dark:bg-gray-700 -translate-y-1/2 z-0"></div>
                <div className="relative z-10 flex justify-between">
                  {/* Step 1: Done */}
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-5 h-5 rounded-full bg-teal-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800">
                      <CheckCircle2 className="w-3 h-3" />
                    </div>
                    <span className="text-[8px] font-bold text-teal-600 dark:text-teal-400">عصب‌کشی</span>
                  </div>
                  {/* Step 2: Done */}
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-5 h-5 rounded-full bg-teal-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800">
                      <CheckCircle2 className="w-3 h-3" />
                    </div>
                    <span className="text-[8px] font-bold text-teal-600 dark:text-teal-400">تراش</span>
                  </div>
                  {/* Step 3: Current */}
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-5 h-5 rounded-full bg-purple-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800 shadow-lg shadow-purple-500/30 animate-pulse">
                      <Clock className="w-3 h-3" />
                    </div>
                    <span className="text-[8px] font-bold text-purple-600 dark:text-purple-400">لابراتوار</span>
                  </div>
                  {/* Step 4: Pending */}
                  <div className="flex flex-col items-center gap-1">
                    <div className="w-5 h-5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-400 flex items-center justify-center ring-2 ring-white dark:ring-gray-800">
                      <div className="w-1.5 h-1.5 rounded-full bg-gray-400"></div>
                    </div>
                    <span className="text-[8px] font-bold text-gray-400">تحویل</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-3">
          <div className="flex justify-between items-center px-1">
            <h3 className="font-bold text-[12px] text-gray-900 dark:text-white">تقویم سریع</h3>
            <Link to="/appointments" className="text-[11px] font-bold text-teal-600 hover:text-teal-700">همه نوبت‌ها</Link>
          </div>
          <PersianCalendar 
            selectedDate={selectedDate}
            onSelectDate={handleSelectDate}
            events={calendarEvents as any}
          />
        </div>
      </div>
    </div>
  );
}

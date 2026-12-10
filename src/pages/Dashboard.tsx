import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store';
import {
  Users,
  Calendar,
  TrendingUp,
  Clock,
  Package,
  Activity,
  ChevronLeft,
  CheckCircle2,
  DollarSign,
  FlaskConical,
  CreditCard,
  AlertTriangle,
} from 'lucide-react';
import { format } from 'date-fns-jalali';
import { Link, useNavigate } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

import { triggerHaptic, toPersianDigits } from '../utils';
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
  return Object.keys(monthlyRevenue).map((month) => ({
    month,
    revenue: monthlyRevenue[month],
  }));
}

const IMPLANT_STAGE_STEPS = [
  { id: 'SURGERY', label: 'جراحی' },
  { id: 'HEALING', label: 'هیلینگ' },
  { id: 'IMPRESSION', label: 'قالب‌گیری' },
  { id: 'CROWN', label: 'روکش' },
] as const;

const IMPLANT_STAGE_ORDER: Record<string, number> = {
  SURGERY: 0,
  HEALING: 1,
  IMPRESSION: 2,
  ABUTMENT: 2,
  CROWN: 3,
  COMPLETED: 4,
};

const LAB_STAGE_STEPS = [
  { id: 'SENT', label: 'ارسال' },
  { id: 'RECEIVED', label: 'دریافت' },
  { id: 'QC', label: 'کنترل کیفی' },
  { id: 'DELIVERED', label: 'تحویل' },
] as const;

const LAB_STAGE_ORDER: Record<string, number> = {
  SENT: 0,
  DELAYED: 0,
  RECEIVED: 1,
  QC: 2,
  REWORK: 1,
  DELIVERED: 3,
};

export default function Dashboard() {
  const {
    patients,
    appointments,
    currentUser,
    updateAppointmentStatus,
    financeTransactions,
    inventoryItems,
    implantCases,
    labOrders,
    cheques,
    installmentPlans,
    canManageAppointments,
  } = useAppStore();
  const navigate = useNavigate();
  const today = new Date();

  const [selectedDate, setSelectedDate] = useState(new Date());
  const revenueData = useMemo(
    () => aggregateMonthlyRevenue(financeTransactions),
    [financeTransactions]
  );

  const todayAppointments = useMemo(
    () =>
      appointments.filter((a) => {
        const apptDate = new Date(a.date);
        return (
          apptDate.getDate() === today.getDate() &&
          apptDate.getMonth() === today.getMonth() &&
          apptDate.getFullYear() === today.getFullYear()
        );
      }),
    [appointments]
  );

  const selectedDateAppointmentsCount = useMemo(
    () =>
      appointments.filter((a) => {
        const d = new Date(a.date);
        return (
          d.getDate() === selectedDate.getDate() &&
          d.getMonth() === selectedDate.getMonth() &&
          d.getFullYear() === selectedDate.getFullYear()
        );
      }).length,
    [appointments, selectedDate]
  );

  const bookedCount = todayAppointments.filter((a) => a.status === 'BOOKED' || a.status === 'CONFIRMED').length;
  const inProgressCount = todayAppointments.filter(
    (a) => a.status === 'ARRIVED' || a.status === 'IN_UNIT' || a.status === 'TREATED'
  ).length;
  const paymentCount = todayAppointments.filter((a) => a.status === 'PENDING_PAYMENT').length;

  // 100% Live operational metrics (zero hardcoded mocks)
  const lowStockItems = useMemo(
    () => inventoryItems.filter((i) => i.stock <= i.minStock),
    [inventoryItems]
  );
  const pendingChequesCount = useMemo(
    () => cheques.filter((c) => c.chequeKind === 'CLEARING' && c.status === 'PENDING').length,
    [cheques]
  );
  const overdueInstallmentsCount = useMemo(
    () =>
      installmentPlans.reduce(
        (sum, pl) =>
          sum + pl.items.filter((i) => i.status !== 'PAID' && new Date(i.dueDate).getTime() < Date.now()).length,
        0
      ),
    [installmentPlans]
  );
  const activeImplants = useMemo(
    () => implantCases.filter((c) => c.stage !== 'COMPLETED').slice(0, 3),
    [implantCases]
  );
  const activeLabs = useMemo(
    () => labOrders.filter((l) => l.status !== 'DELIVERED').slice(0, 3),
    [labOrders]
  );

  const calendarEvents = useMemo(
    () =>
      appointments.map((a) => {
        let type: 'normal' | 'warning' | 'success' = 'normal';
        if (a.status === 'NO_SHOW' || a.status === 'CANCELLED') type = 'warning';
        if (a.status === 'COMPLETED' || a.status === 'TREATED') type = 'success';
        return {
          date: new Date(a.date).toISOString().split('T')[0],
          type,
        };
      }),
    [appointments]
  );

  const handleSelectDate = (date: Date) => {
    setSelectedDate(date);
  };

  return (
    <div className="pb-20 pt-2 px-2 max-w-7xl mx-auto space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-bold text-gray-900 dark:text-white">
            سلام، {currentUser?.name || 'همکار گرامی'}
          </h2>
          <p className="text-[11px] text-gray-500 mt-0.5">
            امروز {format(today, 'EEEE d MMMM yyyy')}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            to="/finance"
            className="px-2.5 py-1 rounded-lg bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[10px] font-bold flex items-center gap-1"
          >
            <CreditCard className="w-3 h-3" />
            {toPersianDigits(pendingChequesCount)} چک در انتظار
          </Link>
          {overdueInstallmentsCount > 0 && (
            <Link
              to="/finance"
              className="px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 text-[10px] font-bold flex items-center gap-1"
            >
              <AlertTriangle className="w-3 h-3" />
              {toPersianDigits(overdueInstallmentsCount)} قسط معوق
            </Link>
          )}
          <Link
            to="/lab"
            className="px-2.5 py-1 rounded-lg bg-cyan-50 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300 text-[10px] font-bold flex items-center gap-1"
          >
            <FlaskConical className="w-3 h-3" />
            {toPersianDigits(activeLabs.length)} لابراتوار فعال
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
        <Link to="/patients" className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex items-center justify-between hover:shadow-md transition-all">
          <div>
            <p className="text-[10px] font-medium text-gray-600 dark:text-gray-400">کل بیماران</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{toPersianDigits(patients.length)}</p>
          </div>
          <div className="p-1.5 bg-blue-50 dark:bg-blue-900/20 text-blue-600 rounded-lg">
            <Users className="w-4 h-4" />
          </div>
        </Link>

        <Link to="/appointments" className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex items-center justify-between hover:shadow-md transition-all">
          <div>
            <p className="text-[10px] font-medium text-gray-600 dark:text-gray-400">نوبت‌های امروز</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{toPersianDigits(todayAppointments.length)}</p>
          </div>
          <div className="p-1.5 bg-teal-50 dark:bg-teal-900/20 text-teal-600 rounded-lg">
            <Calendar className="w-4 h-4" />
          </div>
        </Link>

        <Link to="/treatments" className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex items-center justify-between hover:shadow-md transition-all">
          <div>
            <p className="text-[10px] font-medium text-gray-600 dark:text-gray-400">در جریان</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{toPersianDigits(inProgressCount)}</p>
          </div>
          <div className="p-1.5 bg-purple-50 dark:bg-purple-900/20 text-purple-600 rounded-lg">
            <Clock className="w-4 h-4" />
          </div>
        </Link>

        <Link to="/finance" className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 flex items-center justify-between hover:shadow-md transition-all">
          <div>
            <p className="text-[10px] font-medium text-gray-600 dark:text-gray-400">صندوق</p>
            <p className="text-lg font-bold text-gray-900 dark:text-white mt-0.5">{toPersianDigits(paymentCount)}</p>
          </div>
          <div className="p-1.5 bg-orange-50 dark:bg-orange-900/20 text-orange-600 rounded-lg">
            <TrendingUp className="w-4 h-4" />
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3">
        {/* Main Content Area */}
        <div className="xl:col-span-2 space-y-3">
          {/* Live Critical Inventory Banner */}
          <div
            data-testid="dashboard-low-stock-banner"
            className={
              lowStockItems.length > 0
                ? 'bg-orange-50 dark:bg-orange-900/10 p-3 rounded-xl border border-orange-100 dark:border-orange-900/50 flex flex-row items-center justify-between gap-2'
                : 'bg-emerald-50 dark:bg-emerald-900/10 p-3 rounded-xl border border-emerald-100 dark:border-emerald-900/50 flex flex-row items-center justify-between gap-2'
            }
          >
            <div className="flex items-center gap-2">
              <div className="p-2 bg-white dark:bg-gray-800 text-orange-600 rounded-lg shadow-sm">
                <Package className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-bold text-[11px] text-orange-900 dark:text-orange-400">
                  {lowStockItems.length > 0 ? 'هشدار موجودی بحرانی انبار' : 'وضعیت موجودی انبار'}
                </h3>
                <p className="text-[10px] text-orange-700 dark:text-orange-300">
                  {lowStockItems.length > 0
                    ? `${toPersianDigits(lowStockItems.length)} قلم کالا در انبار به حداقل رسیده‌اند.`
                    : 'تمامی اقلام انبار بالاتر از حداقل موجودی هستند.'}
                </p>
              </div>
            </div>
            <Link
              to="/inventory"
              className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white text-[11px] font-bold rounded-lg transition-colors text-center shadow-sm whitespace-nowrap"
            >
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
                  {todayAppointments.filter((a) => a.status === 'BOOKED' || a.status === 'CONFIRMED').map((appt) => {
                    const patient = patients.find((p) => p.id === appt.patientId);
                    return (
                      <div key={appt.id} className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm border-r-[3px] border-amber-400 flex flex-col gap-1.5">
                        <div className="flex items-start justify-between">
                          <p className="font-bold text-[11px] text-gray-900 dark:text-white truncate pr-1">
                            {patient ? `${patient.firstName} ${patient.lastName}` : appt.tempPatient ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}` : 'ناشناس'}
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
                  {todayAppointments.filter((a) => a.status === 'ARRIVED' || a.status === 'IN_UNIT' || a.status === 'TREATED').map((appt) => {
                    const patient = patients.find((p) => p.id === appt.patientId);
                    return (
                      <div key={appt.id} className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm border-r-[3px] border-teal-400 flex flex-col gap-1.5">
                        <div>
                          <p className="font-bold text-[11px] text-gray-900 dark:text-white truncate">
                            {patient ? `${patient.firstName} ${patient.lastName}` : appt.tempPatient ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}` : 'ناشناس'}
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
                          {canManageAppointments && (
                            <button
                              onClick={() => {
                                triggerHaptic('success');
                                updateAppointmentStatus(appt.id, 'PENDING_PAYMENT');
                              }}
                              className="flex-1 py-1 bg-orange-50 hover:bg-orange-100 text-orange-700 rounded-md text-[10px] font-bold transition-colors"
                            >
                              صندوق
                            </button>
                          )}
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
                  {todayAppointments.filter((a) => a.status === 'PENDING_PAYMENT').map((appt) => {
                    const patient = patients.find((p) => p.id === appt.patientId);
                    return (
                      <div key={appt.id} className="bg-white dark:bg-gray-800 p-2 rounded-lg shadow-sm border-r-[3px] border-orange-400 flex flex-col gap-1.5">
                        <div className="flex justify-between items-start">
                          <p className="font-bold text-[11px] text-gray-900 dark:text-white truncate">
                            {patient ? `${patient.firstName} ${patient.lastName}` : appt.tempPatient ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}` : 'ناشناس'}
                          </p>
                          <p className="text-[9px] text-orange-600 bg-orange-50 dark:bg-orange-900/20 px-1 py-0.5 rounded">در انتظار</p>
                        </div>
                        {canManageAppointments && (
                          <button
                            onClick={() => {
                              triggerHaptic('success');
                              updateAppointmentStatus(appt.id, 'COMPLETED');
                            }}
                            className="w-full py-1 bg-green-50 hover:bg-green-100 text-green-700 rounded-md text-[10px] font-bold transition-colors"
                          >
                            تسویه شد
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Revenue Chart Widget */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 mb-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[13px] font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <DollarSign className="w-4 h-4 text-green-600" />
              درآمد ماهانه واقعی (تومان)
            </h3>
          </div>
          {revenueData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-xs text-gray-400">
              هنوز دریافت نقدی تکمیل‌شده‌ای ثبت نشده است.
            </div>
          ) : (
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
          )}
        </div>

        {/* Live Active Implants & Lab Orders Widget (Zero Mock Patients) */}
        <div className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 mb-4">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-[13px] font-bold text-gray-900 dark:text-white flex items-center gap-1.5">
              <Activity className="w-4 h-4 text-teal-600" />
              پرونده‌های فعال ایمپلنت و لابراتوار
            </h3>
            <Link to="/implants" onClick={() => triggerHaptic('light')} className="text-[10px] font-bold text-teal-600 flex items-center gap-0.5 hover:text-teal-700">
              مشاهده همه
              <ChevronLeft className="w-3 h-3" />
            </Link>
          </div>

          <div className="space-y-3">
            {activeImplants.length === 0 && activeLabs.length === 0 ? (
              <p className="text-xs text-gray-400 text-center py-6">
                مورد فعال ایمپلنت یا لابراتواری در جریان نیست.
              </p>
            ) : (
              <>
                {activeImplants.map((imp) => {
                  const p = patients.find((x) => x.id === imp.patientId);
                  const stepIdx = IMPLANT_STAGE_ORDER[imp.stage] ?? 0;
                  return (
                    <div key={imp.id} className="p-3 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h4 className="font-bold text-xs text-gray-900 dark:text-white mb-0.5">
                            ایمپلنت {imp.brand} {imp.model || ''}
                          </h4>
                          <p className="text-[10px] text-gray-500">
                            بیمار: {p ? `${p.firstName} ${p.lastName}` : imp.patientId} • دندان: {imp.toothNumber}
                          </p>
                        </div>
                        <Link to="/implants" className="bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400 text-[9px] font-bold px-2 py-0.5 rounded-full">
                          {IMPLANT_STAGE_STEPS[Math.min(stepIdx, IMPLANT_STAGE_STEPS.length - 1)].label}
                        </Link>
                      </div>
                      <div className="relative pt-2">
                        <div className="absolute top-1/2 left-2 right-2 h-0.5 bg-gray-200 dark:bg-gray-700 -translate-y-1/2 z-0"></div>
                        <div className="relative z-10 flex justify-between">
                          {IMPLANT_STAGE_STEPS.map((st, idx) => {
                            const done = idx < stepIdx;
                            const current = idx === stepIdx;
                            return (
                              <div key={st.id} className="flex flex-col items-center gap-1">
                                <div
                                  className={
                                    done
                                      ? 'w-5 h-5 rounded-full bg-teal-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800'
                                      : current
                                        ? 'w-5 h-5 rounded-full bg-blue-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800 shadow-lg shadow-blue-500/30'
                                        : 'w-5 h-5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-400 flex items-center justify-center ring-2 ring-white dark:ring-gray-800'
                                  }
                                >
                                  {done ? <CheckCircle2 className="w-3 h-3" /> : current ? <Clock className="w-3 h-3" /> : <div className="w-1.5 h-1.5 rounded-full bg-gray-400" />}
                                </div>
                                <span className="text-[8px] font-bold text-gray-500">{st.label}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}

                {activeLabs.map((lab) => {
                  const p = patients.find((x) => x.id === lab.patientId);
                  const stepIdx = LAB_STAGE_ORDER[lab.status] ?? 0;
                  return (
                    <div key={lab.id} className="p-3 bg-gray-50 dark:bg-gray-900/50 rounded-xl border border-gray-100 dark:border-gray-800">
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <h4 className="font-bold text-xs text-gray-900 dark:text-white mb-0.5">
                            {lab.labName} ({lab.type === 'FIXED' ? 'ثابت' : 'متحرک'})
                          </h4>
                          <p className="text-[10px] text-gray-500">
                            بیمار: {p ? `${p.firstName} ${p.lastName}` : lab.patientId} {lab.toothNumber ? `• دندان: ${lab.toothNumber}` : ''}
                          </p>
                        </div>
                        <Link
                          to="/lab"
                          className={
                            lab.status === 'DELAYED'
                              ? 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300 text-[9px] font-bold px-2 py-0.5 rounded-full'
                              : 'bg-purple-50 text-purple-700 dark:bg-purple-900/20 dark:text-purple-400 text-[9px] font-bold px-2 py-0.5 rounded-full'
                          }
                        >
                          {lab.status === 'DELAYED' ? 'تأخیر لابراتوار' : lab.status === 'SENT' ? 'ارسال شده' : lab.status === 'RECEIVED' ? 'دریافت شده' : 'کنترل کیفی'}
                        </Link>
                      </div>
                      <div className="relative pt-2">
                        <div className="absolute top-1/2 left-2 right-2 h-0.5 bg-gray-200 dark:bg-gray-700 -translate-y-1/2 z-0"></div>
                        <div className="relative z-10 flex justify-between">
                          {LAB_STAGE_STEPS.map((st, idx) => {
                            const done = idx < stepIdx;
                            const current = idx === stepIdx;
                            return (
                              <div key={st.id} className="flex flex-col items-center gap-1">
                                <div
                                  className={
                                    done
                                      ? 'w-5 h-5 rounded-full bg-teal-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800'
                                      : current
                                        ? 'w-5 h-5 rounded-full bg-purple-500 text-white flex items-center justify-center ring-2 ring-white dark:ring-gray-800 shadow-lg shadow-purple-500/30'
                                        : 'w-5 h-5 rounded-full bg-gray-200 dark:bg-gray-700 text-gray-400 flex items-center justify-center ring-2 ring-white dark:ring-gray-800'
                                  }
                                >
                                  {done ? <CheckCircle2 className="w-3 h-3" /> : current ? <Clock className="w-3 h-3" /> : <div className="w-1.5 h-1.5 rounded-full bg-gray-400" />}
                                </div>
                                <span className="text-[8px] font-bold text-gray-500">{st.label}</span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </>
            )}
          </div>
        </div>

        {/* Sidebar: Jalali Quick Calendar with live selected-day link */}
        <div className="space-y-3">
          <div className="flex justify-between items-center px-1">
            <h3 className="font-bold text-[12px] text-gray-900 dark:text-white">تقویم ایرانی سریع</h3>
            <button
              type="button"
              onClick={() => navigate(`/appointments?date=${selectedDate.toISOString().slice(0, 10)}`)}
              className="text-[11px] font-bold text-teal-600 hover:text-teal-700"
            >
              نوبت‌های این روز ({toPersianDigits(selectedDateAppointmentsCount)})
            </button>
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

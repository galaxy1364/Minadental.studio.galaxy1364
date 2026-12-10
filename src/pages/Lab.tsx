import React, { useState } from 'react';
import { FlaskConical, Search, Plus, Calendar, Clock, AlertTriangle, CheckCircle2, MoreVertical, X, Phone, User, FileText, BarChart3 } from 'lucide-react';
import { useAppStore } from '../store';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { format, formatDistanceToNow } from 'date-fns-jalali';

export default function Lab() {
  const { labOrders, patients, addLabOrder, updateLabOrderStatus } = useAppStore();
  const [search, setSearch] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isKpiModalOpen, setIsKpiModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [activeFilter, setActiveFilter] = useState<'all' | 'sent' | 'delayed' | 'qc'>('all');

  const filteredOrders = labOrders.filter(order => {
    const patient = patients.find(p => p.id === order.patientId);
    
    // Check search term
    const matchesSearch = search ? (
      patient?.firstName.includes(search) || 
      patient?.lastName.includes(search) || 
      order.labName.includes(search)
    ) : true;
    
    // Check filter
    let matchesFilter = true;
    if (activeFilter === 'sent') matchesFilter = order.status === 'SENT';
    else if (activeFilter === 'delayed') matchesFilter = order.status === 'DELAYED' || (order.status === 'SENT' && new Date(order.expectedDate) < new Date());
    else if (activeFilter === 'qc') matchesFilter = order.status === 'QC';
    
    return matchesSearch && matchesFilter;
  });

  const getStatusBadge = (status: string) => {
    switch(status) {
      case 'SENT': return <span className="px-2.5 py-1 bg-blue-50 text-blue-700 text-xs font-bold rounded-lg border border-blue-200">ارسال شده</span>;
      case 'DELAYED': return <span className="px-2.5 py-1 bg-red-50 text-red-700 text-xs font-bold rounded-lg border border-red-200">تأخیر در تحویل</span>;
      case 'RECEIVED': return <span className="px-2.5 py-1 bg-green-50 text-green-700 text-xs font-bold rounded-lg border border-green-200">دریافت شده</span>;
      case 'DELIVERED': return <span className="px-2.5 py-1 bg-gray-100 text-gray-700 text-xs font-bold rounded-lg border border-gray-200">تحویل به بیمار</span>;
      case 'QC': return <span className="px-2.5 py-1 bg-amber-50 text-amber-700 text-xs font-bold rounded-lg border border-amber-200">کنترل کیفیت</span>;
      case 'REWORK': return <span className="px-2.5 py-1 bg-rose-50 text-rose-700 text-xs font-bold rounded-lg border border-rose-200">نیاز به اصلاح</span>;
      default: return null;
    }
  };

  return (
    <div className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto h-full flex flex-col gap-1.5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        {!isSearchExpanded ? (
          <>
            <div className="flex items-center gap-1">
              <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white shrink-0 mr-1">لابراتوار</h2>
              <button 
                onClick={() => {
                  triggerHaptic('light');
                  setIsSearchExpanded(true);
                }}
                className="p-1.5 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors"
              >
                <Search className="w-4 h-4" />
              </button>
            </div>
            
            <div className="flex items-center gap-1.5">
              <button 
                onClick={() => {
                  triggerHaptic('light');
                  setIsKpiModalOpen(true);
                }}
                className="flex items-center justify-center bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 p-1.5 sm:px-2 sm:py-1.5 rounded-lg font-medium transition-all text-xs shrink-0"
              >
                <BarChart3 className="w-4 h-4 sm:mr-1" />
                <span className="hidden sm:inline">آمار</span>
              </button>
              <button 
                onClick={() => {
                  triggerHaptic('success');
                  setIsAddModalOpen(true);
                }}
                className="flex items-center justify-center bg-purple-600 hover:bg-purple-700 text-white p-1.5 sm:px-2 sm:py-1.5 rounded-lg font-medium transition-all shadow-md shadow-purple-600/20 text-xs shrink-0"
              >
                <Plus className="w-4 h-4 sm:mr-1" />
                <span className="hidden sm:inline">سفارش جدید</span>
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-1.5 w-full">
            <div className="relative flex-1">
              <input
                type="text"
                autoFocus
                placeholder="جستجوی بیمار یا لابراتوار..."
                className="w-full pl-2 pr-8 py-1.5 bg-white dark:bg-gray-800 border-none rounded-lg text-base font-medium focus:ring-1 focus:ring-purple-500 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10"
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
              <button 
                onClick={() => {
                  triggerHaptic('light');
                  setIsSearchExpanded(false);
                  setSearch('');
                }}
                className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <button 
              onClick={() => {
                triggerHaptic('success');
                setIsAddModalOpen(true);
              }}
              className="flex items-center justify-center bg-purple-600 hover:bg-purple-700 text-white p-1.5 rounded-lg font-medium transition-all shadow-md shadow-purple-600/20 shrink-0"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Chips Row */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide shrink-0">
        {[
          { id: 'all', label: 'همه' },
          { id: 'sent', label: 'در انتظار' },
          { id: 'delayed', label: 'تأخیر' },
          { id: 'qc', label: 'کنترل کیفیت' }
        ].map((filter) => (
          <button
            key={filter.id}
            onClick={() => {
              triggerHaptic('light');
              setActiveFilter(filter.id as any);
            }}
            className={cn(
              "px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors",
              activeFilter === filter.id
                ? "bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300"
                : "bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400"
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="flex-1 overflow-y-auto pb-20 space-y-1.5">
        {filteredOrders.length === 0 ? (
          <div className="text-center text-gray-500 py-10 bg-white/50 dark:bg-gray-800/50 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700">
            <FlaskConical className="w-8 h-8 mx-auto mb-2 text-gray-300 dark:text-gray-600" />
            <p className="text-sm font-bold">سفارشی یافت نشد</p>
          </div>
        ) : (
          filteredOrders.map(order => {
            const patient = patients.find(p => p.id === order.patientId);
            const isDelayed = order.status === 'DELAYED' || (order.status === 'SENT' && new Date(order.expectedDate) < new Date());
            
            return (
              <div key={order.id} className={cn(
                "p-2 bg-white dark:bg-gray-800 rounded-lg shadow-sm ring-1 transition-all flex flex-col gap-2",
                isDelayed ? "ring-red-500/30 bg-red-50/30 dark:bg-red-900/10" : "ring-gray-900/5 dark:ring-gray-100/10 hover:shadow-md"
              )}>
                <div className="flex justify-between items-start">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 bg-purple-100 dark:bg-purple-900/30 text-purple-600 rounded-md flex items-center justify-center font-bold text-xs shrink-0">
                      {patient?.firstName[0]}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-gray-900 dark:text-white text-[12px] truncate">{patient?.firstName} {patient?.lastName}</h3>
                      <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-gray-500">
                        <span className="truncate">{order.labName}</span>
                        <span className="w-1 h-1 rounded-full bg-gray-300 dark:bg-gray-600"></span>
                        <span>{order.type === 'FIXED' ? 'ثابت' : 'متحرک'}</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {getStatusBadge(isDelayed && order.status === 'SENT' ? 'DELAYED' : order.status)}
                  </div>
                </div>
                
                <div className="flex items-center gap-3 text-[10px] bg-gray-50 dark:bg-gray-900/50 p-1.5 rounded-md">
                  <div className="flex items-center gap-1 text-gray-500">
                    <Calendar className="w-3 h-3" />
                    <span>ارسال: {format(new Date(order.sentDate), 'd MMM yyyy')}</span>
                  </div>
                  <div className={cn(
                    "flex items-center gap-1 font-medium",
                    isDelayed ? "text-red-600" : "text-gray-500"
                  )}>
                    <Clock className="w-3 h-3" />
                    <span>موعد: {format(new Date(order.expectedDate), 'd MMM yyyy')}</span>
                  </div>
                </div>

                <div className="flex gap-1.5 mt-0.5">
                  {order.status === 'SENT' || order.status === 'DELAYED' ? (
                    <button 
                      onClick={() => {
                        triggerHaptic('success');
                        updateLabOrderStatus(order.id, 'RECEIVED');
                      }}
                      className="flex-1 py-1.5 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 text-[11px] font-bold rounded-md hover:bg-blue-100 transition-colors"
                    >
                      ثبت دریافت
                    </button>
                  ) : order.status === 'RECEIVED' ? (
                    <>
                      <button 
                        onClick={() => {
                          triggerHaptic('success');
                          updateLabOrderStatus(order.id, 'QC');
                        }}
                        className="flex-1 py-1.5 bg-amber-50 dark:bg-amber-900/20 text-amber-700 dark:text-amber-400 text-[11px] font-bold rounded-md hover:bg-amber-100 transition-colors"
                      >
                        کنترل کیفیت
                      </button>
                      <button 
                        onClick={() => {
                          triggerHaptic('success');
                          updateLabOrderStatus(order.id, 'DELIVERED');
                        }}
                        className="flex-1 py-1.5 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 text-[11px] font-bold rounded-md hover:bg-green-100 transition-colors"
                      >
                        تحویل به بیمار
                      </button>
                    </>
                  ) : order.status === 'QC' ? (
                    <>
                      <button 
                        onClick={() => {
                          triggerHaptic('success');
                          updateLabOrderStatus(order.id, 'DELIVERED');
                        }}
                        className="flex-1 py-1.5 bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 text-[11px] font-bold rounded-md hover:bg-green-100 transition-colors"
                      >
                        تأیید و تحویل
                      </button>
                      <button 
                        onClick={() => {
                          triggerHaptic('success');
                          updateLabOrderStatus(order.id, 'REWORK');
                        }}
                        className="flex-1 py-1.5 bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-400 text-[11px] font-bold rounded-md hover:bg-rose-100 transition-colors"
                      >
                        اصلاح (Rework)
                      </button>
                    </>
                  ) : order.status === 'REWORK' ? (
                    <button 
                      onClick={() => {
                        triggerHaptic('success');
                        updateLabOrderStatus(order.id, 'SENT');
                      }}
                      className="flex-1 py-1.5 bg-blue-50 dark:bg-blue-900/20 text-blue-700 dark:text-blue-400 text-[11px] font-bold rounded-md hover:bg-blue-100 transition-colors"
                    >
                      ارسال مجدد
                    </button>
                  ) : (
                    <div className="flex-1 py-1.5 bg-gray-50 dark:bg-gray-800 text-gray-400 text-[11px] font-bold rounded-md text-center">
                      تکمیل شده
                    </div>
                  )}
                  <button className="px-2.5 py-1.5 bg-gray-50 dark:bg-gray-800 text-gray-500 rounded-md hover:bg-gray-100 transition-colors">
                    <Phone className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
      
      {/* KPI Modal */}
      {isKpiModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-gray-900/40 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-gray-900 w-full max-w-sm rounded-[2rem] shadow-2xl p-6 relative animate-in slide-in-from-bottom-8">
            <button 
              onClick={() => setIsKpiModalOpen(false)}
              className="absolute top-4 left-4 p-2 bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-6">آمار لابراتوار</h3>
            
            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-blue-50/50 dark:bg-blue-900/10 p-4 rounded-2xl border border-blue-100 dark:border-blue-800">
                <p className="text-xs font-bold text-blue-600 mb-1">در انتظار</p>
                <p className="text-2xl font-black text-blue-700" dir="ltr">
                  {toPersianDigits(labOrders.filter(o => o.status === 'SENT').length)}
                </p>
              </div>
              <div className="bg-red-50/50 dark:bg-red-900/10 p-4 rounded-2xl border border-red-200">
                <p className="text-xs font-bold text-red-600 mb-1 flex items-center gap-1"><AlertTriangle className="w-3.5 h-3.5" /> تأخیر</p>
                <p className="text-2xl font-black text-red-700" dir="ltr">
                  {toPersianDigits(labOrders.filter(o => o.status === 'DELAYED' || (o.status === 'SENT' && new Date(o.expectedDate) < new Date())).length)}
                </p>
              </div>
              <div className="bg-green-50/50 dark:bg-green-900/10 p-4 rounded-2xl border border-green-100 dark:border-green-800">
                <p className="text-xs font-bold text-green-600 mb-1">دریافت شده</p>
                <p className="text-2xl font-black text-green-700" dir="ltr">
                  {toPersianDigits(labOrders.filter(o => o.status === 'RECEIVED').length)}
                </p>
              </div>
              <div className="bg-amber-50/50 dark:bg-amber-900/10 p-4 rounded-2xl border border-amber-100 dark:border-amber-800">
                <p className="text-xs font-bold text-amber-600 mb-1">کنترل کیفیت</p>
                <p className="text-2xl font-black text-amber-700" dir="ltr">
                  {toPersianDigits(labOrders.filter(o => o.status === 'QC').length)}
                </p>
              </div>
            </div>

            <button 
              onClick={() => setIsKpiModalOpen(false)}
              className="w-full py-3 bg-gray-100 dark:bg-gray-800 text-gray-900 dark:text-white rounded-xl font-bold transition-all"
            >
              بستن
            </button>
          </div>
        </div>
      )}

      {/* Add Modal Placeholder */}
      {isAddModalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center bg-gray-900/40 backdrop-blur-sm p-4 animate-in fade-in">
          <div className="bg-white dark:bg-gray-900 w-full max-w-lg rounded-[2rem] shadow-2xl p-6 relative animate-in slide-in-from-bottom-8">
            <button 
              onClick={() => setIsAddModalOpen(false)}
              className="absolute top-4 left-4 p-2 bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
            <h3 className="text-xl font-bold text-gray-900 dark:text-white mb-6">ثبت سفارش جدید لابراتوار</h3>
            <p className="text-gray-500 text-sm mb-6">ابتدا بیمار را از پرونده انتخاب کرده و سپس نوع لابراتوار و موعد تحویل را مشخص کنید.</p>
            <button 
              onClick={() => setIsAddModalOpen(false)}
              className="w-full py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-xl font-bold shadow-lg shadow-purple-600/20 transition-all"
            >
              بستن
            </button>
          </div>
        </div>
      )}

    </div>
  );
}


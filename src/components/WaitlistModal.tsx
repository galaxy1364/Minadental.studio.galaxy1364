import React, { useState, useRef } from 'react';
import { X, Clock, AlertTriangle, User, Calendar as CalendarIcon, Phone, CheckCircle, CalendarPlus } from 'lucide-react';
import { useAppStore } from '../store';
import { cn, toPersianDigits, triggerHaptic } from '../utils';

interface Props {
  onClose: () => void;
  onSelectForBooking?: (payload: { waitlistId: string; patientId?: string; tempPhone?: string }) => void;
}

export function WaitlistModal({ onClose, onSelectForBooking }: Props) {
  const { patients, waitlist, addToWaitlist, updateWaitlistStatus } = useAppStore();
  const [activeTab, setActiveTab] = useState<'LIST' | 'ADD'>('LIST');
  const submitLockRef = useRef(false);

  // Add Form State
  const [selectedPatientId, setSelectedPatientId] = useState<string>('');
  const [urgency, setUrgency] = useState<'HIGH' | 'MEDIUM' | 'LOW'>('MEDIUM');
  const [preferredDays, setPreferredDays] = useState<string>('');
  const [notes, setNotes] = useState<string>('');

  const waitingItems = waitlist
    .filter((w) => w.status === 'WAITING')
    .sort((a, b) => {
      const uMap = { HIGH: 3, MEDIUM: 2, LOW: 1 };
      return uMap[b.urgency] - uMap[a.urgency] || new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    });

  const handleAdd = async () => {
    if (!selectedPatientId || submitLockRef.current) return;
    submitLockRef.current = true;
    triggerHaptic('success');
    try {
      await addToWaitlist({
        patientId: selectedPatientId,
        urgency,
        preferredDays,
        notes,
      });
      setActiveTab('LIST');
      setSelectedPatientId('');
      setUrgency('MEDIUM');
      setPreferredDays('');
      setNotes('');
    } finally {
      submitLockRef.current = false;
    }
  };

  return (
    <div
      data-testid="waitlist-modal"
      data-overlay-mode="fullscreen-mobile"
      className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/60 backdrop-blur-sm"
      dir="rtl"
    >
      <div className="bg-white dark:bg-gray-900 w-full sm:max-w-xl rounded-none sm:rounded-3xl shadow-2xl flex flex-col h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[90vh] sm:h-[85vh] animate-in slide-in-from-bottom-full sm:slide-in-from-bottom-0 sm:zoom-in-95 duration-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0 bg-gradient-to-l from-sky-500/10 via-cyan-500/5 to-transparent">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-sky-100 dark:bg-sky-900/50 flex items-center justify-center text-sky-700 dark:text-sky-300">
              <Clock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="font-black text-base text-gray-900 dark:text-white">لیست انتظار هوشمند (ASAP)</h2>
              <p className="text-[11px] text-gray-500 dark:text-gray-400">
                تخصیص یک‌کلیکی اسلات‌های آزاد و جایگزینی فوری نوبت‌های کنسلی
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 bg-gray-50 dark:bg-gray-800 rounded-full hover:bg-gray-100 text-gray-500 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="p-4 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-xl">
            <button
              type="button"
              data-testid="waitlist-tab-list"
              onClick={() => {
                triggerHaptic('light');
                setActiveTab('LIST');
              }}
              className={cn(
                'flex-1 py-2 text-sm font-bold rounded-lg transition-all',
                activeTab === 'LIST'
                  ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
              )}
            >
              بیماران در انتظار ({toPersianDigits(waitingItems.length)})
            </button>
            <button
              type="button"
              data-testid="waitlist-tab-add"
              onClick={() => {
                triggerHaptic('light');
                setActiveTab('ADD');
              }}
              className={cn(
                'flex-1 py-2 text-sm font-bold rounded-lg transition-all',
                activeTab === 'ADD'
                  ? 'bg-white dark:bg-gray-700 text-gray-900 dark:text-white shadow-sm'
                  : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
              )}
            >
              افزودن به لیست انتظار
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
          {activeTab === 'LIST' ? (
            waitingItems.length === 0 ? (
              <div className="text-center py-20 flex flex-col items-center justify-center">
                <div className="w-16 h-16 bg-gray-50 dark:bg-gray-800 rounded-full flex items-center justify-center mb-4">
                  <CheckCircle className="w-8 h-8 text-sky-500" />
                </div>
                <p className="text-lg font-bold text-gray-900 dark:text-white mb-1">لیست انتظار خالی است</p>
                <p className="text-gray-500 text-sm">همه بیماران لیست انتظار تعیین نوبت شده‌اند.</p>
              </div>
            ) : (
              waitingItems.map((item) => {
                const p = patients.find((x) => x.id === item.patientId);
                return (
                  <div
                    key={item.id}
                    data-testid={`waitlist-item-card-${item.id}`}
                    className="bg-white dark:bg-gray-800 p-4 rounded-2xl ring-1 ring-gray-200 dark:ring-gray-700 flex flex-col gap-3"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-sky-50 dark:bg-sky-900/40 flex items-center justify-center text-sky-600 dark:text-sky-300 shrink-0">
                          <User className="w-5 h-5" />
                        </div>
                        <div>
                          <h4 className="font-bold text-gray-900 dark:text-white">
                            {p ? `${p.firstName} ${p.lastName}` : item.tempPatient?.firstName || 'بیمار منتظر'}
                          </h4>
                          <p className="text-xs text-gray-500 font-mono mt-0.5 flex items-center gap-1">
                            <Phone className="w-3 h-3" />
                            {p ? toPersianDigits(p.mobile) : item.tempPatient?.mobile}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'px-2.5 py-1 text-[10px] font-bold rounded-lg',
                          item.urgency === 'HIGH'
                            ? 'bg-red-100 text-red-700'
                            : item.urgency === 'MEDIUM'
                              ? 'bg-orange-100 text-orange-700'
                              : 'bg-green-100 text-green-700'
                        )}
                      >
                        {item.urgency === 'HIGH' ? 'فوری' : item.urgency === 'MEDIUM' ? 'متوسط' : 'عادی'}
                      </span>
                    </div>

                    <div className="bg-gray-50 dark:bg-gray-900/50 p-3 rounded-xl text-sm flex flex-col gap-2">
                      <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
                        <CalendarIcon className="w-4 h-4 text-sky-600" />
                        <span className="font-medium text-xs">زمان‌های ترجیحی:</span>
                        <span className="font-bold">{item.preferredDays || 'اولین اسلات آزاد'}</span>
                      </div>
                      {item.notes && (
                        <div className="flex items-start gap-2 text-gray-700 dark:text-gray-300 mt-1">
                          <AlertTriangle className="w-4 h-4 text-orange-500 shrink-0 mt-0.5" />
                          <span className="font-medium text-xs">توضیحات:</span>
                          <span>{item.notes}</span>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 mt-2 border-t border-gray-100 dark:border-gray-700 pt-3">
                      <button
                        type="button"
                        data-testid={`waitlist-cancel-btn-${item.id}`}
                        onClick={() => {
                          triggerHaptic('warning');
                          updateWaitlistStatus(item.id, 'CANCELLED');
                        }}
                        className="px-3 py-1.5 text-xs font-bold text-gray-500 hover:text-red-500 transition-colors"
                      >
                        لغو درخواست
                      </button>
                      <button
                        type="button"
                        data-testid={`waitlist-mark-scheduled-btn-${item.id}`}
                        onClick={() => {
                          triggerHaptic('light');
                          updateWaitlistStatus(item.id, 'SCHEDULED');
                        }}
                        className="px-3 py-1.5 bg-gray-100 hover:bg-gray-200 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-lg text-xs font-bold transition-all"
                      >
                        بایگانی
                      </button>
                      <button
                        type="button"
                        data-testid={`waitlist-book-now-btn-${item.id}`}
                        onClick={() => {
                          triggerHaptic('success');
                          updateWaitlistStatus(item.id, 'SCHEDULED');
                          if (onSelectForBooking) {
                            onSelectForBooking({
                              waitlistId: item.id,
                              patientId: item.patientId,
                              tempPhone: item.tempPatient?.mobile,
                            });
                          } else {
                            onClose();
                          }
                        }}
                        className="px-4 py-1.5 bg-sky-600 hover:bg-sky-700 text-white rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1.5"
                      >
                        <CalendarPlus className="w-3.5 h-3.5" />
                        <span>تخصیص اسلات و ثبت نوبت</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : (
            <div className="space-y-5 animate-in fade-in zoom-in-95 duration-200 overflow-hidden">
              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  بیمار (دارای پرونده)
                </label>
                <select
                  data-testid="waitlist-patient-select"
                  value={selectedPatientId}
                  onChange={(e) => setSelectedPatientId(e.target.value)}
                  className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl text-sm focus:ring-2 focus:ring-sky-600"
                >
                  <option value="">انتخاب بیمار...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.firstName} {p.lastName} - {toPersianDigits(p.mobile)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">میزان فوریت</label>
                <div className="flex bg-gray-50 dark:bg-gray-800 p-1 rounded-xl">
                  {[
                    { id: 'LOW', label: 'عادی', color: 'text-green-600', bg: 'bg-green-100 dark:bg-green-900/30' },
                    { id: 'MEDIUM', label: 'متوسط', color: 'text-orange-600', bg: 'bg-orange-100 dark:bg-orange-900/30' },
                    { id: 'HIGH', label: 'فوری', color: 'text-red-600', bg: 'bg-red-100 dark:bg-red-900/30' },
                  ].map((u) => (
                    <button
                      type="button"
                      key={u.id}
                      onClick={() => setUrgency(u.id as any)}
                      className={cn(
                        'flex-1 py-2 text-sm font-bold rounded-lg transition-all',
                        urgency === u.id
                          ? `${u.bg} ${u.color} shadow-sm`
                          : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                      )}
                    >
                      {u.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  زمان‌های ترجیحی (اختیاری)
                </label>
                <input
                  type="text"
                  placeholder="مثال: پنجشنبه‌ها بعد از ظهر"
                  value={preferredDays}
                  onChange={(e) => setPreferredDays(e.target.value)}
                  className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl text-sm focus:ring-2 focus:ring-sky-600"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 dark:text-gray-300 mb-1.5">
                  توضیحات و علت (اختیاری)
                </label>
                <textarea
                  placeholder="علت فوریت یا توضیحات تکمیلی..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  rows={3}
                  className="w-full px-4 py-2.5 bg-gray-50 dark:bg-gray-800 ring-1 ring-gray-200 dark:ring-gray-700 rounded-xl text-sm focus:ring-2 focus:ring-sky-600 resize-none"
                />
              </div>

              <div className="pt-4 border-t border-gray-100 dark:border-gray-800">
                <button
                  type="button"
                  data-testid="waitlist-submit-btn"
                  onClick={handleAdd}
                  disabled={!selectedPatientId}
                  className="w-full bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-sky-600/20"
                >
                  ثبت در لیست انتظار
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

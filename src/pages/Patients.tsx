import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../store';
import {
  Search,
  Plus,
  UserPlus,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Users,
  Megaphone,
  BarChart3,
  X,
  FlaskConical,
  Wrench,
  Stethoscope,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { formatJalaliShort, getPatientFinancialSummary } from '../utils/financeEngine';
import { AddPatientModal } from '../components/AddPatientModal';
import { PatientProfile } from '../components/PatientProfile';
import { Patient } from '../types';
import { Link, useSearchParams } from 'react-router-dom';

const IMPLANT_STAGE_LABELS: Record<string, string> = {
  SURGERY: 'جراحی فیکسچر',
  HEALING: 'هیلینگ',
  IMPRESSION: 'قالب‌گیری',
  ABUTMENT: 'اباتمنت',
  CROWN: 'روکش نهایی',
  COMPLETED: 'تکمیل‌شده',
};

const LAB_STATUS_LABELS: Record<string, string> = {
  SENT: 'ارسال به لابراتوار',
  DELAYED: 'تأخیر لابراتوار',
  RECEIVED: 'دریافت از لابراتوار',
  QC: 'کنترل کیفیت (QC)',
  REWORK: 'اصلاح لابراتوار',
  DELIVERED: 'تحویل بیمار',
};

export default function Patients() {
  const {
    patients,
    appointments,
    treatmentRecords,
    financeTransactions,
    cheques,
    installmentPlans,
    labOrders,
    implantCases,
    doctors,
    canViewFinance,
  } = useAppStore();

  const [search, setSearch] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isKpiModalOpen, setIsKpiModalOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [expandedPatientIds, setExpandedPatientIds] = useState<Record<string, boolean>>({});
  const [searchParams] = useSearchParams();
  const [activeFilter, setActiveFilter] = useState<'all' | 'recent' | 'with-appt'>('all');
  const PAGE_SIZE = 48;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    const id = searchParams.get('id');
    if (id) {
      const p = patients.find((x) => x.id === id);
      if (p) setSelectedPatient(p);
    }
    if (searchParams.get('new') === '1') {
      setIsModalOpen(true);
    }
  }, [searchParams, patients]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, activeFilter]);

  const patientIdsWithAppointments = useMemo(() => {
    const set = new Set<string>();
    appointments.forEach((a) => {
      if (a.patientId) set.add(a.patientId);
    });
    return set;
  }, [appointments]);

  // Pre-index records by patientId for O(1) lookup even with 500+ patients
  const patientClinicalMap = useMemo(() => {
    const map = new Map<
      string,
      {
        treatments: typeof treatmentRecords;
        labs: typeof labOrders;
        implants: typeof implantCases;
      }
    >();
    treatmentRecords.forEach((t) => {
      const entry = map.get(t.patientId) || { treatments: [], labs: [], implants: [] };
      entry.treatments.push(t);
      map.set(t.patientId, entry);
    });
    labOrders.forEach((l) => {
      const entry = map.get(l.patientId) || { treatments: [], labs: [], implants: [] };
      entry.labs.push(l);
      map.set(l.patientId, entry);
    });
    implantCases.forEach((imp) => {
      const entry = map.get(imp.patientId) || { treatments: [], labs: [], implants: [] };
      entry.implants.push(imp);
      map.set(imp.patientId, entry);
    });
    return map;
  }, [treatmentRecords, labOrders, implantCases]);

  const doctorNameMap = useMemo(() => {
    const m = new Map<string, string>();
    doctors.forEach((d) => m.set(d.id, d.name));
    return m;
  }, [doctors]);

  const filteredPatients = useMemo(() => {
    const q = search.trim().toLowerCase();
    const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const list = patients.filter((p) => {
      const matchesSearch = q
        ? `${p.firstName} ${p.lastName}`.toLowerCase().includes(q) ||
          p.mobile.includes(q) ||
          p.fileNumber.toLowerCase().includes(q)
        : true;

      let matchesFilter = true;
      if (activeFilter === 'recent') {
        const createdMs = p.createdAt ? new Date(p.createdAt).getTime() : 0;
        matchesFilter = Number.isFinite(createdMs) && createdMs >= thirtyDaysAgoMs;
      } else if (activeFilter === 'with-appt') {
        matchesFilter = patientIdsWithAppointments.has(p.id);
      }

      return matchesSearch && matchesFilter;
    });

    if (activeFilter === 'recent') {
      return [...list].sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
    }
    return list;
  }, [patients, search, activeFilter, patientIdsWithAppointments]);

  const visiblePatients = useMemo(
    () => filteredPatients.slice(0, visibleCount),
    [filteredPatients, visibleCount]
  );

  return (
    <div className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto h-full flex flex-col gap-1.5">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        {!isSearchExpanded ? (
          <>
            <div className="flex items-center gap-1">
              <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white shrink-0 mr-1">بیماران</h2>
              <span className="bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300 text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0">
                {toPersianDigits(patients.length)}
              </span>
              <button
                onClick={() => {
                  triggerHaptic('light');
                  setIsSearchExpanded(true);
                }}
                title="جستجوی بیمار"
                className="p-1.5 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors shrink-0"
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
              <Link
                to="/crm"
                onClick={() => triggerHaptic('light')}
                className="flex items-center justify-center bg-blue-50 hover:bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400 p-1.5 sm:px-2 sm:py-1.5 rounded-lg transition-colors shrink-0"
                title="ارتباط با بیمار"
              >
                <Megaphone className="w-4 h-4" />
              </Link>
              <button
                onClick={() => {
                  triggerHaptic('success');
                  setIsModalOpen(true);
                }}
                className="flex items-center justify-center bg-teal-600 hover:bg-teal-700 text-white p-1.5 sm:px-2 sm:py-1.5 rounded-lg font-medium transition-all shadow-md shadow-teal-600/20 text-xs shrink-0"
              >
                <UserPlus className="w-4 h-4 sm:mr-1" />
                <span className="hidden sm:inline">جدید</span>
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-1.5 w-full">
            <div className="relative flex-1">
              <input
                type="text"
                autoFocus
                className="block w-full pl-2 pr-8 py-1.5 bg-white dark:bg-gray-800 border-none rounded-lg text-base font-medium text-gray-900 dark:text-white placeholder-gray-400 focus:ring-1 focus:ring-teal-500 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10"
                placeholder="جستجوی نام، موبایل، کد پرونده..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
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
                setIsModalOpen(true);
              }}
              className="flex items-center justify-center bg-teal-600 hover:bg-teal-700 text-white p-1.5 rounded-lg font-medium transition-all shadow-md shadow-teal-600/20 shrink-0"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {/* Chips Row */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide shrink-0">
        {[
          { id: 'all', label: 'همه بیماران' },
          { id: 'recent', label: 'اخیراً افزوده شده' },
          { id: 'with-appt', label: 'دارای نوبت' },
        ].map((filter) => (
          <button
            key={filter.id}
            onClick={() => {
              triggerHaptic('light');
              setActiveFilter(filter.id as any);
            }}
            className={cn(
              'px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors',
              activeFilter === filter.id
                ? 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300'
                : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
            )}
          >
            {filter.label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-auto -mx-2 px-2 pb-20 space-y-1.5">
        {filteredPatients.length === 0 ? (
          <div className="text-center py-10 bg-white/50 dark:bg-gray-800/50 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 mt-2">
            <div className="w-10 h-10 bg-gray-50 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-2">
              <Users className="w-5 h-5 text-gray-400" />
            </div>
            <p className="text-[13px] font-bold text-gray-900 dark:text-white mb-1">بیماری یافت نشد</p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="text-teal-600 font-medium hover:text-teal-700 bg-teal-50 px-3 py-1 rounded-md transition-colors text-[11px] mt-2"
            >
              ثبت پرونده جدید
            </button>
          </div>
        ) : (
          <>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 mt-1.5">
              {visiblePatients.map((patient) => {
                const clinical = patientClinicalMap.get(patient.id) || {
                  treatments: [],
                  labs: [],
                  implants: [],
                };
                const isExpanded = Boolean(expandedPatientIds[patient.id]);
                const activeLab = clinical.labs[0];
                const activeImp = clinical.implants[0];
                const finSummary =
                  isExpanded && canViewFinance
                    ? getPatientFinancialSummary(
                        patient.id,
                        treatmentRecords,
                        financeTransactions,
                        cheques,
                        installmentPlans
                      )
                    : null;

                return (
                  <div
                    key={patient.id}
                    data-testid="patient-card"
                    onClick={() => {
                      triggerHaptic('medium');
                      setSelectedPatient(patient);
                    }}
                    className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow hover:border-teal-200 transition-all cursor-pointer group border border-transparent space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="w-8 h-8 bg-gradient-to-br from-teal-500 to-teal-700 text-white rounded-md flex items-center justify-center font-bold text-[12px] shadow-inner shrink-0">
                          {patient.firstName[0]}
                        </div>
                        <div className="min-w-0">
                          <h3 className="font-bold text-[12px] text-gray-900 dark:text-white group-hover:text-teal-600 transition-colors truncate">
                            {patient.firstName} {patient.lastName}
                          </h3>
                          <div className="flex items-center gap-1.5 mt-0.5 text-[10px] text-gray-500">
                            <span className="flex items-center gap-1 font-mono bg-gray-100 dark:bg-gray-700 px-1 py-0.5 rounded text-gray-600 dark:text-gray-300">
                              {toPersianDigits(patient.fileNumber)}
                            </span>
                            <span className="flex items-center truncate" dir="ltr">
                              {toPersianDigits(patient.mobile)}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-1">
                        <button
                          type="button"
                          data-testid={`patient-card-expand-btn-${patient.id}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerHaptic('light');
                            setExpandedPatientIds((prev) => ({
                              ...prev,
                              [patient.id]: !prev[patient.id],
                            }));
                          }}
                          className="p-1.5 rounded-md bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-teal-50 hover:text-teal-700 transition-colors"
                          title={isExpanded ? 'جمع کردن خلاصه پرونده' : 'باز کردن خلاصه خط روند بیمار'}
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        <div className="flex items-center justify-center w-6 h-6 rounded-md bg-gray-50 dark:bg-gray-700 text-gray-400 group-hover:bg-teal-50 group-hover:text-teal-600 transition-colors">
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </div>

                    {/* Live Care Pipeline Strip on Patient Card */}
                    <div
                      data-testid={`patient-card-pipeline-${patient.id}`}
                      className="flex flex-wrap items-center gap-1 text-[10px] font-bold"
                    >
                      <span className="px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300">
                        درمان‌ها: {toPersianDigits(clinical.treatments.length)}
                      </span>
                      {activeLab && (
                        <span className="px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 flex items-center gap-1">
                          <FlaskConical className="w-3 h-3" />
                          لابراتوار: {LAB_STATUS_LABELS[activeLab.status] || activeLab.status}
                        </span>
                      )}
                      {activeImp && (
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-900/30 text-sky-700 dark:text-sky-300 flex items-center gap-1">
                          <Wrench className="w-3 h-3" />
                          ایمپلنت: {IMPLANT_STAGE_LABELS[activeImp.stage] || activeImp.stage}
                        </span>
                      )}
                    </div>

                    {/* Collapsible Inline Clinical & Financial Summary */}
                    {isExpanded && (
                      <div
                        data-testid={`patient-card-expanded-${patient.id}`}
                        onClick={(e) => e.stopPropagation()}
                        className="pt-2 border-t border-gray-100 dark:border-gray-700 space-y-2 text-[11px]"
                      >
                        {clinical.treatments.length === 0 ? (
                          <p className="text-gray-400 text-[10px]">درمانی برای این بیمار ثبت نشده است.</p>
                        ) : (
                          <div className="space-y-1">
                            <p className="font-bold text-gray-700 dark:text-gray-200 text-[10px]">
                              آخرین درمان‌های ثبت‌شده در پرونده:
                            </p>
                            {clinical.treatments.slice(0, 3).map((tr) => (
                              <div
                                key={tr.id}
                                className="p-1.5 rounded-lg bg-gray-50 dark:bg-gray-900/70 flex flex-wrap items-center justify-between gap-1.5"
                              >
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="font-bold text-gray-900 dark:text-white">{tr.title}</span>
                                  {tr.toothNumber && (
                                    <span
                                      dir="ltr"
                                      className="px-1.5 py-0.5 rounded bg-teal-100 dark:bg-teal-900/40 text-teal-800 dark:text-teal-200 font-mono text-[10px] font-bold"
                                    >
                                      {tr.toothNumber}
                                    </span>
                                  )}
                                  <span className="text-gray-500 flex items-center gap-0.5 text-[10px]">
                                    <Stethoscope className="w-3 h-3" />
                                    {doctorNameMap.get(tr.doctorId) || 'پزشک کلینیک'}
                                  </span>
                                  <span className="text-gray-400 text-[10px]">{formatJalaliShort(tr.date)}</span>
                                </div>
                                {canViewFinance && (
                                  <span className="font-bold text-gray-700 dark:text-gray-300 tabular-nums text-[10px]">
                                    {toPersianDigits(Math.max(0, tr.fee - (tr.discount || 0)).toLocaleString())} تومان
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        {canViewFinance && finSummary && (
                          <div
                            data-testid={`patient-card-debt-badge-${patient.id}`}
                            className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-900/20 text-rose-700 dark:text-rose-300 font-bold text-[11px]"
                          >
                            <span>مانده بدهی پرونده:</span>
                            <span className="tabular-nums">
                              {toPersianDigits(finSummary.remainingDebt.toLocaleString())} تومان
                            </span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            {filteredPatients.length > visibleCount && (
              <div className="pt-2 pb-4 flex justify-center">
                <button
                  onClick={() => {
                    triggerHaptic('light');
                    setVisibleCount((prev) => prev + PAGE_SIZE);
                  }}
                  className="px-4 py-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-bold text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-gray-700 transition-colors shadow-sm"
                >
                  نمایش بیماران بیشتر ({toPersianDigits(filteredPatients.length - visibleCount)} پرونده باقی‌مانده)
                </button>
              </div>
            )}
          </>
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
            <h3 className="text-lg font-bold text-gray-900 dark:text-white mb-6">آمار بیماران</h3>

            <div className="grid grid-cols-2 gap-3 mb-6">
              <div className="bg-teal-50/50 dark:bg-teal-900/10 p-4 rounded-2xl border border-teal-100 dark:border-teal-800">
                <p className="text-xs font-bold text-teal-600 mb-1">کل بیماران</p>
                <p className="text-2xl font-black text-teal-700" dir="ltr">
                  {toPersianDigits(patients.length)}
                </p>
              </div>
              <div className="bg-blue-50/50 dark:bg-blue-900/10 p-4 rounded-2xl border border-blue-100 dark:border-blue-800">
                <p className="text-xs font-bold text-blue-600 mb-1">دارای نوبت</p>
                <p className="text-2xl font-black text-blue-700" dir="ltr">
                  {toPersianDigits(
                    appointments.filter((a, i, self) => self.findIndex((t) => t.patientId === a.patientId) === i).length
                  )}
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

      {/* Floating Action Button (FAB) */}
      <button
        onClick={() => {
          triggerHaptic('success');
          setIsModalOpen(true);
        }}
        className="fixed bottom-20 right-4 sm:right-8 z-40 bg-teal-600 hover:bg-teal-700 text-white w-14 h-14 rounded-full flex items-center justify-center shadow-lg shadow-teal-600/30 transition-transform transform hover:scale-105 active:scale-95"
      >
        <Plus className="w-6 h-6" />
      </button>

      {isModalOpen && <AddPatientModal onClose={() => setIsModalOpen(false)} />}

      {selectedPatient && (
        <PatientProfile
          patient={selectedPatient}
          appointments={appointments}
          onClose={() => setSelectedPatient(null)}
        />
      )}
    </div>
  );
}

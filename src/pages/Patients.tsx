import React, { useState, useEffect, useMemo } from 'react';
import { useAppStore } from '../store';
import {
  Search,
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
  Download,
  Printer,
  AlertTriangle,
} from 'lucide-react';
import {
  cn,
  toPersianDigits,
  toEnglishDigits,
  normalizePersianSearch,
  normalizePhone,
  triggerHaptic,
  getPatientMedicalFlags,
} from '../utils';
import { useRecentPatients } from '../components/PatientSelectorField';
import { formatJalaliShort, getPatientFinancialSummary } from '../utils/financeEngine';
import { downloadCsv, printOfficialClinicReport } from '../utils/exportPrint';
import { calculateJalaliAge } from '../utils/palmer';
import { AddPatientModal } from '../components/AddPatientModal';
import { PatientProfile } from '../components/PatientProfile';
import { PalmerToothBadge } from '../components/PalmerToothBadge';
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

  const recentPatients = useRecentPatients(6);
  const [search, setSearch] = useState('');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [isKpiModalOpen, setIsKpiModalOpen] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);
  const [expandedPatientIds, setExpandedPatientIds] = useState<Record<string, boolean>>({});
  const [searchParams] = useSearchParams();
  const [activeFilter, setActiveFilter] = useState<
    'all' | 'recent' | 'with-appt' | 'with-debt' | 'active-care' | 'high-risk'
  >('all');
  const [sortBy, setSortBy] = useState<'newest' | 'highest-debt' | 'high-risk' | 'name'>('newest');
  const PAGE_SIZE = 48;
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  const selectedPatient = useMemo(
    () => (selectedPatientId ? patients.find((x) => x.id === selectedPatientId) || null : null),
    [selectedPatientId, patients]
  );

  useEffect(() => {
    const id = searchParams.get('id');
    if (id) {
      const p = patients.find((x) => x.id === id);
      if (p) setSelectedPatientId(p.id);
    }
    if (searchParams.get('new') === '1') {
      setIsModalOpen(true);
    }
  }, [searchParams, patients]);

  useEffect(() => {
    if (!canViewFinance) {
      if (activeFilter === 'with-debt') setActiveFilter('all');
      if (sortBy === 'highest-debt') setSortBy('newest');
    }
  }, [canViewFinance, activeFilter, sortBy]);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [search, activeFilter, sortBy]);

  const patientIdsWithAppointments = useMemo(() => {
    const validIds = new Set(patients.map((p) => p.id));
    const set = new Set<string>();
    appointments.forEach((a) => {
      if (
        a.patientId &&
        validIds.has(a.patientId) &&
        a.status !== 'CANCELLED' &&
        a.status !== 'NO_SHOW'
      ) {
        set.add(a.patientId);
      }
    });
    return set;
  }, [appointments, patients]);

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

  const patientDebtMap = useMemo(() => {
    const m = new Map<string, number>();
    if (!canViewFinance) return m;
    patients.forEach((p) => {
      const summary = getPatientFinancialSummary(
        p.id,
        treatmentRecords,
        financeTransactions,
        cheques,
        installmentPlans
      );
      m.set(p.id, summary.remainingDebt);
    });
    return m;
  }, [patients, canViewFinance, treatmentRecords, financeTransactions, cheques, installmentPlans]);

  const filteredPatients = useMemo(() => {
    const normQ = normalizePersianSearch(search);
    const phoneQ = normalizePhone(normQ);
    const digitsQ = normQ.replace(/\D/g, '');
    const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;

    const list = patients.filter((p) => {
      const fullName = normalizePersianSearch(`${p.firstName || ''} ${p.lastName || ''}`);
      const fatherNorm = normalizePersianSearch(p.fatherName || '');
      const normMobile = toEnglishDigits(p.mobile || '').replace(/\D/g, '');
      const canonicalMobile = normalizePhone(p.mobile || '');
      const normSecondary = toEnglishDigits(p.secondaryPhone || '').replace(/\D/g, '');
      const canonicalSecondary = normalizePhone(p.secondaryPhone || '');
      const normNationalId = toEnglishDigits(p.nationalId || '').replace(/\D/g, '');
      const fileNum = normalizePersianSearch(p.fileNumber || '');
      const tagsMatch = (p.patientTags || []).some((t) => normalizePersianSearch(t).includes(normQ));

      const matchesSearch = normQ
        ? fullName.includes(normQ) ||
          (fatherNorm && fatherNorm.includes(normQ)) ||
          (phoneQ && (canonicalMobile === phoneQ || canonicalSecondary === phoneQ)) ||
          (digitsQ.length >= 3 &&
            ((normMobile && normMobile.includes(digitsQ)) ||
              (normSecondary && normSecondary.includes(digitsQ)) ||
              (normNationalId && normNationalId.includes(digitsQ)))) ||
          toEnglishDigits(p.mobile || '').includes(normQ) ||
          toEnglishDigits(p.secondaryPhone || '').includes(normQ) ||
          toEnglishDigits(p.nationalId || '').includes(normQ) ||
          fileNum.includes(normQ) ||
          tagsMatch
        : true;

      let matchesFilter = true;
      if (activeFilter === 'recent') {
        const createdMs = p.createdAt ? new Date(p.createdAt).getTime() : 0;
        matchesFilter = Number.isFinite(createdMs) && createdMs >= thirtyDaysAgoMs;
      } else if (activeFilter === 'with-appt') {
        matchesFilter = patientIdsWithAppointments.has(p.id);
      } else if (activeFilter === 'with-debt') {
        if (!canViewFinance) {
          matchesFilter = false;
        } else {
          matchesFilter = (patientDebtMap.get(p.id) || 0) > 0;
        }
      } else if (activeFilter === 'active-care') {
        const c = patientClinicalMap.get(p.id);
        const hasActiveLab = Boolean(c?.labs.some((l) => l.status !== 'DELIVERED'));
        const hasActiveImp = Boolean(c?.implants.some((i) => i.stage !== 'COMPLETED'));
        matchesFilter = hasActiveLab || hasActiveImp || Boolean(c && c.treatments.length > 0);
      } else if (activeFilter === 'high-risk') {
        matchesFilter = getPatientMedicalFlags(p).length > 0;
      }

      return matchesSearch && matchesFilter;
    });

    const sorted = [...list];
    if (sortBy === 'highest-debt' && canViewFinance) {
      sorted.sort((a, b) => (patientDebtMap.get(b.id) || 0) - (patientDebtMap.get(a.id) || 0));
    } else if (sortBy === 'high-risk') {
      sorted.sort((a, b) => getPatientMedicalFlags(b).length - getPatientMedicalFlags(a).length);
    } else if (sortBy === 'name') {
      sorted.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'fa'));
    } else if (activeFilter === 'recent' || sortBy === 'newest') {
      sorted.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }
    return sorted;
  }, [
    patients,
    search,
    activeFilter,
    sortBy,
    patientIdsWithAppointments,
    canViewFinance,
    patientDebtMap,
    patientClinicalMap,
  ]);

  const visiblePatients = useMemo(
    () => filteredPatients.slice(0, visibleCount),
    [filteredPatients, visibleCount]
  );

  const handleExportPatientsCsv = () => {
    triggerHaptic('light');
    const headers = [
      'شماره پرونده',
      'نام و نام خانوادگی',
      'موبایل',
      'کد ملی',
      'بیمه',
      'هشدار پزشکی',
      ...(canViewFinance ? ['مانده بدهی (تومان)'] : []),
    ];
    const rows = filteredPatients.map((p) => [
      p.fileNumber,
      `${p.firstName} ${p.lastName}`,
      p.mobile,
      p.nationalId || '—',
      p.basicInsuranceName || 'آزاد',
      getPatientMedicalFlags(p).join(' | ') || 'ندارد',
      ...(canViewFinance ? [patientDebtMap.get(p.id) || 0] : []),
    ]);
    const now = new Date();
    const localDateStamp = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
      now.getDate()
    ).padStart(2, '0')}`;
    downloadCsv(`minadental-patients-${localDateStamp}.csv`, headers, rows);
  };

  const handlePrintPatientsDirectory = () => {
    triggerHaptic('light');
    const totalDebt = canViewFinance
      ? filteredPatients.reduce((sum, p) => sum + (patientDebtMap.get(p.id) || 0), 0)
      : 0;

    printOfficialClinicReport({
      title: 'دفترچه و گزارش جامع پرونده بیماران کلینیک',
      subtitle: `تعداد پرونده‌های فیلترشده: ${toPersianDigits(filteredPatients.length)}`,
      summaryItems: [
        { label: 'تعداد بیماران', value: `${toPersianDigits(filteredPatients.length)} پرونده`, accent: 'teal' },
        {
          label: 'بیماران دارای هشدار پزشکی',
          value: `${toPersianDigits(filteredPatients.filter((p) => getPatientMedicalFlags(p).length > 0).length)} بیمار`,
          accent: 'rose',
        },
        ...(canViewFinance
          ? [{ label: 'جمع مانده حساب بیماران', value: `${toPersianDigits(totalDebt.toLocaleString())} تومان`, accent: 'amber' as const }]
          : [{ label: 'دارای نوبت فعال', value: `${toPersianDigits(patientIdsWithAppointments.size)} بیمار`, accent: 'slate' as const }]),
      ],
      sections: [
        {
          heading: 'فهرست بیماران کلینیک مینادنتال',
          columns: [
            'پرونده',
            'نام بیمار',
            'موبایل',
            'کد ملی',
            'بیمه',
            ...(canViewFinance ? ['مانده بدهی'] : ['تعداد درمان']),
          ],
          rows: filteredPatients.slice(0, 120).map((p) => [
            toPersianDigits(p.fileNumber),
            `${p.firstName} ${p.lastName}`,
            toPersianDigits(p.mobile),
            p.nationalId ? toPersianDigits(p.nationalId) : '—',
            p.basicInsuranceName || 'آزاد',
            ...(canViewFinance
              ? [`${toPersianDigits((patientDebtMap.get(p.id) || 0).toLocaleString())} ت`]
              : [toPersianDigits((patientClinicalMap.get(p.id)?.treatments.length || 0))]),
          ]),
        },
      ],
    });
  };

  return (
    <div
      data-testid="patients-full-viewport"
      data-layout-mode="full-viewport-calm"
      data-module-theme="patients"
      className="pt-2 px-2 sm:px-4 max-w-7xl mx-auto min-h-full flex flex-col gap-2 pb-4"
    >
      {/* Header Row */}
      <div className="flex items-center justify-between gap-1.5 shrink-0">
        {!isSearchExpanded ? (
          <>
            <div className="flex items-center gap-1">
              <h2 className="text-sm sm:text-base font-bold text-gray-900 dark:text-white shrink-0 mr-1">بیماران</h2>
              <span className="bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold px-1.5 py-0.5 rounded-md shrink-0">
                {toPersianDigits(patients.length)}
              </span>
              <button
                onClick={() => {
                  triggerHaptic('light');
                  setIsSearchExpanded(true);
                }}
                title="جستجوی بیمار"
                className="p-1.5 text-gray-500 hover:text-indigo-600 dark:hover:text-indigo-300 rounded-full transition-colors shrink-0"
              >
                <Search className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                data-testid="patients-export-csv-btn"
                onClick={handleExportPatientsCsv}
                title="خروجی اکسل / CSV بیماران"
                className="flex items-center justify-center bg-gray-100 dark:bg-gray-800 hover:bg-indigo-50 text-gray-700 dark:text-gray-300 p-1.5 sm:px-2 sm:py-1.5 rounded-lg font-medium transition-all text-xs shrink-0"
              >
                <Download className="w-4 h-4 sm:ml-1" />
                <span className="hidden md:inline">CSV</span>
              </button>
              <button
                type="button"
                data-testid="patients-print-directory-btn"
                onClick={handlePrintPatientsDirectory}
                title="چاپ دفترچه بیماران A4"
                className="flex items-center justify-center bg-gray-100 dark:bg-gray-800 hover:bg-indigo-50 text-gray-700 dark:text-gray-300 p-1.5 sm:px-2 sm:py-1.5 rounded-lg font-medium transition-all text-xs shrink-0"
              >
                <Printer className="w-4 h-4 sm:ml-1" />
                <span className="hidden md:inline">چاپ لیست</span>
              </button>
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
                className="flex items-center justify-center bg-indigo-600 hover:bg-indigo-700 text-white p-1.5 sm:px-2.5 sm:py-1.5 rounded-lg font-bold transition-all shadow-md shadow-indigo-600/20 text-xs shrink-0"
              >
                <UserPlus className="w-4 h-4 sm:ml-1" />
                <span className="hidden sm:inline">پرونده جدید</span>
              </button>
            </div>
          </>
        ) : (
          <div className="flex items-center gap-1.5 w-full">
            <div className="relative flex-1">
              <input
                type="text"
                autoFocus
                className="block w-full pl-2 pr-8 py-1.5 bg-white dark:bg-gray-800 border-none rounded-lg text-base font-medium text-gray-900 dark:text-white placeholder-gray-400 focus:ring-1 focus:ring-indigo-500 shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10"
                placeholder="جستجوی نام، موبایل، کد پرونده..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <button
                type="button"
                aria-label="بستن جستجو"
                data-testid="patients-search-close-btn"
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
              className="flex items-center justify-center bg-indigo-600 hover:bg-indigo-700 text-white p-1.5 rounded-lg font-medium transition-all shadow-md shadow-indigo-600/20 shrink-0"
            >
              <UserPlus className="w-4 h-4" />
            </button>
          </div>
        )}
      </div>

      {isSearchExpanded && !search.trim() && (
        <div
          data-testid="patients-recent-strip"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 shrink-0"
        >
          <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-300 shrink-0">
            بیماران اخیر:
          </span>
          {recentPatients.map((rp) => (
            <button
              key={rp.id}
              type="button"
              onClick={() => {
                triggerHaptic('light');
                setSelectedPatientId(rp.id);
              }}
              className="px-2.5 py-1 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-200 text-[11px] font-bold border border-indigo-200/70 dark:border-indigo-800/60 whitespace-nowrap shrink-0"
            >
              {rp.firstName} {rp.lastName}
            </button>
          ))}
        </div>
      )}

      {/* Chips & Sort Row */}
      <div className="flex items-center justify-between gap-2 shrink-0">
        <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-hide flex-1">
          {[
            { id: 'all', label: 'همه بیماران' },
            { id: 'recent', label: 'اخیراً افزوده شده' },
            { id: 'with-appt', label: 'دارای نوبت' },
            ...(canViewFinance ? [{ id: 'with-debt', label: 'دارای بدهی' }] : []),
            { id: 'active-care', label: 'درمان / لابراتوار فعال' },
            { id: 'high-risk', label: 'هشدار پزشکی' },
          ].map((filter) => (
            <button
              key={filter.id}
              data-testid={`patients-filter-${filter.id}`}
              onClick={() => {
                triggerHaptic('light');
                setActiveFilter(filter.id as any);
              }}
              className={cn(
                'px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap transition-colors',
                activeFilter === filter.id
                  ? 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/50 dark:text-indigo-300'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-gray-800 dark:text-gray-400'
              )}
            >
              {filter.label}
            </button>
          ))}
        </div>

        <select
          data-testid="patients-sort-select"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="px-2 py-1 rounded-lg bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-[11px] font-bold text-gray-700 dark:text-gray-200 shrink-0"
        >
          <option value="newest">جدیدترین</option>
          {canViewFinance && <option value="highest-debt">بیشترین بدهی</option>}
          <option value="high-risk">اولویت هشدار پزشکی</option>
          <option value="name">الفبایی</option>
        </select>
      </div>

      <div className="flex-1 -mx-2 px-2 pb-4 space-y-1.5">
        {filteredPatients.length === 0 ? (
          <div className="text-center py-10 bg-white/50 dark:bg-gray-800/50 rounded-2xl border border-dashed border-gray-200 dark:border-gray-700 mt-2">
            <div className="w-10 h-10 bg-gray-50 dark:bg-gray-800 rounded-full flex items-center justify-center mx-auto mb-2">
              <Users className="w-5 h-5 text-gray-400" />
            </div>
            <p className="text-[13px] font-bold text-gray-900 dark:text-white mb-1">بیماری یافت نشد</p>
            <button
              onClick={() => setIsModalOpen(true)}
              className="text-indigo-600 font-medium hover:text-indigo-700 bg-indigo-50 px-3 py-1 rounded-md transition-colors text-[11px] mt-2"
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
                const medicalFlags = getPatientMedicalFlags(patient);
                const ageInfo = calculateJalaliAge(patient.birthDate);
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

                const uniqueTeeth = Array.from(
                  new Set(clinical.treatments.map((t) => t.toothNumber).filter(Boolean))
                ).slice(0, 3) as string[];

                return (
                  <div
                    key={patient.id}
                    data-testid="patient-card"
                    onClick={() => {
                      triggerHaptic('medium');
                      setSelectedPatientId(patient.id);
                    }}
                    className="bg-white dark:bg-gray-800 p-2.5 rounded-xl shadow-sm ring-1 ring-gray-900/5 dark:ring-gray-100/10 hover:shadow hover:border-indigo-200 transition-all cursor-pointer group border border-transparent space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div className="relative w-8 h-8 bg-gradient-to-br from-indigo-500 to-indigo-700 text-white rounded-md flex items-center justify-center font-bold text-[12px] shadow-inner shrink-0">
                          {patient.firstName?.trim()?.[0] || patient.lastName?.trim()?.[0] || 'ب'}
                          {medicalFlags.length > 0 && (
                            <span
                              title={medicalFlags.join(' • ')}
                              className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-2 ring-white dark:ring-gray-800"
                            />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center flex-wrap gap-1 min-w-0">
                            <h3 className="font-bold text-[13px] text-gray-900 dark:text-white group-hover:text-indigo-600 transition-colors leading-snug break-words">
                              {patient.firstName} {patient.lastName}
                            </h3>
                            {ageInfo?.isPediatric && (
                              <span className="px-1 py-0.2 rounded bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-300 text-[9px] font-black shrink-0">
                                اطفال
                              </span>
                            )}
                          </div>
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
                          className="p-1.5 rounded-md bg-gray-100 dark:bg-gray-700 text-gray-600 dark:text-gray-300 hover:bg-indigo-50 hover:text-indigo-700 transition-colors"
                          title={isExpanded ? 'جمع کردن خلاصه پرونده' : 'باز کردن خلاصه خط روند بیمار'}
                        >
                          {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        </button>
                        <div className="flex items-center justify-center w-6 h-6 rounded-md bg-gray-50 dark:bg-gray-700 text-gray-400 group-hover:bg-indigo-50 group-hover:text-indigo-600 transition-colors">
                          <ChevronLeft className="w-3.5 h-3.5" />
                        </div>
                      </div>
                    </div>

                    {/* Live Care Pipeline Strip, Tags & Treated L-Palmer Teeth on Patient Card */}
                    <div
                      data-testid={`patient-card-pipeline-${patient.id}`}
                      className="flex flex-wrap items-center gap-1 text-[10px] font-bold"
                    >
                      <span className="px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300">
                        درمان‌ها: {toPersianDigits(clinical.treatments.length)}
                      </span>
                      {uniqueTeeth.length > 0 && (
                        <span
                          data-testid={`patient-card-teeth-badge-${patient.id}`}
                          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300"
                        >
                          {uniqueTeeth.map((tooth) => (
                            <React.Fragment key={tooth}>
                              <PalmerToothBadge toothCode={tooth} size="xs" tone="indigo" />
                            </React.Fragment>
                          ))}
                        </span>
                      )}
                      {medicalFlags.length > 0 && (
                        <span className="px-1.5 py-0.5 rounded-md bg-rose-50 dark:bg-rose-900/30 text-rose-700 dark:text-rose-300 flex items-center gap-0.5">
                          <AlertTriangle className="w-2.5 h-2.5" /> احتیاط بالینی
                        </span>
                      )}
                      {activeLab && (
                        <span className="px-2 py-0.5 rounded-md bg-fuchsia-50 dark:bg-fuchsia-900/30 text-fuchsia-700 dark:text-fuchsia-300 flex items-center gap-1">
                          <FlaskConical className="w-3 h-3" />
                          لابراتوار: {LAB_STATUS_LABELS[activeLab.status] || activeLab.status}
                        </span>
                      )}
                      {activeImp && (
                        <span className="px-2 py-0.5 rounded-md bg-cyan-50 dark:bg-cyan-900/30 text-cyan-700 dark:text-cyan-300 flex items-center gap-1">
                          <Wrench className="w-3 h-3" />
                          ایمپلنت: {IMPLANT_STAGE_LABELS[activeImp.stage] || activeImp.stage}
                        </span>
                      )}
                      {(patient.patientTags || []).slice(0, 2).map((tag) => (
                        <span
                          key={tag}
                          className="px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[9px]"
                        >
                          #{tag}
                        </span>
                      ))}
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
                                  {tr.toothNumber && <PalmerToothBadge toothCode={tr.toothNumber} size="xs" tone="indigo" />}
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
                  className="px-4 py-2 rounded-xl bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-xs font-bold text-indigo-700 dark:text-indigo-300 hover:bg-indigo-50 dark:hover:bg-gray-700 transition-colors shadow-sm"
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
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-gray-900/40 backdrop-blur-sm animate-in fade-in"
          onClick={() => setIsKpiModalOpen(false)}
        >
          <div
            className="bg-white dark:bg-gray-900 w-full sm:max-w-sm rounded-none sm:rounded-[2rem] shadow-2xl overflow-hidden h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col animate-in slide-in-from-bottom-8"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between shrink-0">
              <h3 className="text-lg font-bold text-gray-900 dark:text-white">آمار بیماران</h3>
              <button
                onClick={() => setIsKpiModalOpen(false)}
                className="p-2 bg-gray-100 dark:bg-gray-800 text-gray-500 hover:text-gray-900 dark:hover:text-white rounded-full transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto p-6 pb-safe flex flex-col justify-between gap-6">
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-indigo-50/50 dark:bg-indigo-900/10 p-4 rounded-2xl border border-indigo-100 dark:border-indigo-800">
                  <p className="text-xs font-bold text-indigo-600 mb-1">کل بیماران</p>
                  <p className="text-2xl font-black text-indigo-700" dir="ltr">
                    {toPersianDigits(patients.length)}
                  </p>
                </div>
                <div className="bg-blue-50/50 dark:bg-blue-900/10 p-4 rounded-2xl border border-blue-100 dark:border-blue-800">
                  <p className="text-xs font-bold text-blue-600 mb-1">دارای نوبت فعال</p>
                  <p className="text-2xl font-black text-blue-700" data-testid="patients-kpi-with-appt" dir="ltr">
                    {toPersianDigits(patientIdsWithAppointments.size)}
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
        </div>
      )}

      {isModalOpen && (
        <AddPatientModal
          onClose={() => setIsModalOpen(false)}
          onSelectExistingPatient={(existingId) => {
            setIsModalOpen(false);
            setSelectedPatientId(existingId);
          }}
        />
      )}

      {selectedPatient && (
        <PatientProfile
          patient={selectedPatient}
          appointments={appointments}
          onClose={() => setSelectedPatientId(null)}
        />
      )}
    </div>
  );
}

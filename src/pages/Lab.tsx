import React, { useState, useMemo, useRef, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useAppStore } from '../store';
import {
  FlaskConical,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Plus,
  Search,
  Phone,
  X,
  Building2,
  Stethoscope,
  ChevronDown,
  ChevronUp,
  BellPlus,
  Printer,
  Sliders,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { formatJalaliShort, parseNumericInput } from '../utils/financeEngine';
import { formatPalmerUnicode, printOfficialClinicReport } from '../utils/exportPrint';
import { LabOrder } from '../types';
import { PalmerToothBadge } from '../components/PalmerToothBadge';
import { PatientSelectorField } from '../components/PatientSelectorField';

const LAB_PIPELINE_STEPS: { id: LabOrder['status']; label: string }[] = [
  { id: 'SENT', label: 'ارسال قالب' },
  { id: 'RECEIVED', label: 'دریافت از لابراتوار' },
  { id: 'QC', label: 'کنترل کیفیت (QC)' },
  { id: 'REWORK', label: 'اصلاح / عودت' },
  { id: 'DELIVERED', label: 'تحویل بیمار' },
];

export default function Lab() {
  const {
    labOrders,
    labDirectory,
    patients,
    doctors,
    addLabOrder,
    updateLabOrderStatus,
    addLabDirectoryEntry,
    addCustomReminder,
  } = useAppStore();

  const [searchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState<
    'ALL' | 'SENT' | 'DELAYED' | 'RECEIVED' | 'QC' | 'DELIVERED' | 'DIRECTORY' | 'SETTINGS'
  >('ALL');
  const [searchQuery, setSearchQuery] = useState(() => searchParams.get('q') || '');
  const [isSearchOpen, setIsSearchOpen] = useState(() => Boolean(searchParams.get('q')));
  const [isAddOrderOpen, setIsAddOrderOpen] = useState(false);
  const [isAddLabOpen, setIsAddLabOpen] = useState(false);
  const [isSubmittingOrder, setIsSubmittingOrder] = useState(false);
  const [collapsedOrders, setCollapsedOrders] = useState<Record<string, boolean>>({});
  const [confirmedReminders, setConfirmedReminders] = useState<Record<string, boolean>>({});
  const [slaSettings, setSlaSettings] = useState({
    reminderDaysBefore: 2,
    fixedDefaultDays: 7,
    removableDefaultDays: 10,
    autoFlagOverdue: true,
  });

  const submitOrderLockRef = useRef(false);
  const reminderLockRef = useRef<Record<string, boolean>>({});
  const orderIdemKeyRef = useRef(`lab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);

  useEffect(() => {
    const qParam = searchParams.get('q');
    if (qParam) {
      setSearchQuery(qParam);
      setIsSearchOpen(true);
    }
  }, [searchParams]);

  const [orderForm, setOrderForm] = useState({
    patientId: patients[0]?.id || '',
    doctorId: doctors[0]?.id || '',
    toothNumber: 'UR6',
    labName: labDirectory[0]?.name || 'لابراتوار نجداکی (Najdaki)',
    labPhone: labDirectory[0]?.phone || '02122334455',
    type: 'FIXED' as 'FIXED' | 'REMOVABLE',
    expectedDays: '7',
    cost: '3500000',
    notes: '',
  });

  const [labForm, setLabForm] = useState({
    name: '',
    type: 'BOTH' as 'FIXED' | 'REMOVABLE' | 'BOTH',
    phone: '',
    address: '',
  });

  const stats = useMemo(() => {
    const delayed = labOrders.filter(
      (o) => o.status === 'DELAYED' || (o.status === 'SENT' && new Date(o.expectedDate).getTime() < Date.now())
    ).length;
    const sent = labOrders.filter((o) => o.status === 'SENT').length;
    const qcCount = labOrders.filter((o) => o.status === 'QC' || o.status === 'REWORK').length;
    const delivered = labOrders.filter((o) => o.status === 'DELIVERED' || o.status === 'RECEIVED').length;
    const totalCost = labOrders.reduce((s, o) => s + (o.cost || 0), 0);
    return { delayed, sent, qcCount, delivered, totalCost };
  }, [labOrders]);

  const filteredOrders = useMemo(() => {
    return labOrders.filter((order) => {
      if (activeTab !== 'ALL' && activeTab !== 'DIRECTORY' && activeTab !== 'SETTINGS') {
        if (activeTab === 'DELAYED') {
          const overdue =
            order.status === 'DELAYED' ||
            (order.status === 'SENT' && new Date(order.expectedDate).getTime() < Date.now());
          if (!overdue) return false;
        } else if (activeTab === 'QC') {
          if (order.status !== 'QC' && order.status !== 'REWORK') return false;
        } else if (order.status !== activeTab) {
          return false;
        }
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const p = patients.find((x) => x.id === order.patientId);
        const pName = p ? `${p.firstName} ${p.lastName}`.toLowerCase() : '';
        return (
          pName.includes(q) ||
          order.labName.toLowerCase().includes(q) ||
          (order.toothNumber || '').toLowerCase().includes(q) ||
          (order.trackingCode || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [labOrders, activeTab, searchQuery, patients]);

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitOrderLockRef.current) return;
    if (!orderForm.patientId || !orderForm.labName.trim()) return;
    submitOrderLockRef.current = true;
    setIsSubmittingOrder(true);
    try {
      triggerHaptic('success');
      const days = Math.max(1, parseInt(orderForm.expectedDays, 10) || 7);
      const nowIso = new Date().toISOString();
      const expectedIso = new Date(Date.now() + days * 86400000).toISOString();
      await addLabOrder({
        patientId: orderForm.patientId,
        doctorId: orderForm.doctorId || doctors[0]?.id || '',
        toothNumber: orderForm.toothNumber.trim() || undefined,
        labName: orderForm.labName.trim(),
        labPhone: orderForm.labPhone.trim() || undefined,
        type: orderForm.type,
        sentDate: nowIso,
        expectedDate: expectedIso,
        cost: parseNumericInput(orderForm.cost),
        status: 'SENT',
        notes: orderForm.notes.trim() || undefined,
        idempotencyKey: orderIdemKeyRef.current,
      });
      orderIdemKeyRef.current = `lab-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      setIsAddOrderOpen(false);
      setOrderForm((prev) => ({ ...prev, notes: '' }));
    } finally {
      submitOrderLockRef.current = false;
      setIsSubmittingOrder(false);
    }
  };

  const handleCreateOrderReminder = async (order: LabOrder) => {
    if (reminderLockRef.current[order.id]) return;
    reminderLockRef.current[order.id] = true;
    try {
      triggerHaptic('success');
      const patient = patients.find((p) => p.id === order.patientId);
      const pName = patient ? `${patient.firstName} ${patient.lastName}` : 'بیمار';
      setConfirmedReminders((prev) => ({ ...prev, [order.id]: true }));
      await addCustomReminder({
        title: `پیگیری سفارش لابراتوار ${order.labName} (${pName}${order.toothNumber ? ` • دندان ${order.toothNumber}` : ''})`,
        description: `کد پیگیری: ${order.trackingCode || order.id} — تحویل موردانتظار: ${formatJalaliShort(order.expectedDate)}`,
        dueDate: order.expectedDate,
        category: 'FOLLOW_UP',
        patientId: order.patientId,
        daysBefore: slaSettings.reminderDaysBefore,
        priority: 'HIGH',
      });
    } finally {
      reminderLockRef.current[order.id] = false;
    }
  };

  const handlePrintLabReport = () => {
    triggerHaptic('light');
    printOfficialClinicReport({
      title: 'گزارش رسمی سفارش‌های لابراتوار و وضعیت SLA',
      subtitle: `تعداد کل سفارش‌ها: ${toPersianDigits(labOrders.length)} | دارای تأخیر: ${toPersianDigits(stats.delayed)}`,
      summaryItems: [
        { label: 'در انتظار دریافت', value: `${toPersianDigits(stats.sent)} سفارش`, accent: 'teal' },
        { label: 'دارای تأخیر SLA', value: `${toPersianDigits(stats.delayed)} سفارش`, accent: 'rose' },
        { label: 'دریافت و تحویل شده', value: `${toPersianDigits(stats.delivered)} سفارش`, accent: 'emerald' },
      ],
      sections: [
        {
          heading: 'فهرست سفارش‌های لابراتوار',
          columns: ['کد پیگیری', 'بیمار', 'دندان', 'لابراتوار', 'پزشک', 'تاریخ ارسال', 'موعد تحویل', 'وضعیت', 'هزینه (تومان)'],
          rows: labOrders.map((o) => {
            const p = patients.find((x) => x.id === o.patientId);
            const d = doctors.find((x) => x.id === o.doctorId);
            const st = statusLabels[o.status]?.label || o.status;
            return [
              o.trackingCode || o.id,
              p ? `${p.firstName} ${p.lastName}` : '—',
              o.toothNumber ? formatPalmerUnicode(o.toothNumber) : '—',
              o.labName,
              d?.name || '—',
              formatJalaliShort(o.sentDate),
              formatJalaliShort(o.expectedDate),
              st,
              toPersianDigits((o.cost || 0).toLocaleString()),
            ];
          }),
        },
      ],
    });
  };

  const handleSubmitLab = (e: React.FormEvent) => {
    e.preventDefault();
    if (!labForm.name.trim()) return;
    triggerHaptic('success');
    addLabDirectoryEntry({
      name: labForm.name.trim(),
      type: labForm.type,
      phone: labForm.phone.trim() || '02100000000',
      address: labForm.address.trim() || undefined,
    });
    setLabForm({ name: '', type: 'BOTH', phone: '', address: '' });
    setIsAddLabOpen(false);
  };

  const statusLabels: Record<LabOrder['status'], { label: string; cls: string }> = {
    SENT: { label: 'ارسال شده', cls: 'bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300' },
    DELAYED: { label: 'دارای تأخیر', cls: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300' },
    RECEIVED: { label: 'دریافت از لابراتوار', cls: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300' },
    QC: { label: 'کنترل کیفیت (QC)', cls: 'bg-purple-50 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300' },
    REWORK: { label: 'عودت جهت اصلاح', cls: 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300' },
    DELIVERED: { label: 'تحویل به بیمار', cls: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' },
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-6xl mx-auto" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300 flex items-center justify-center">
              <FlaskConical className="w-5 h-5" />
            </div>
            مدیریت لابراتوار (رفت و برگشت)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            خط روند تعاملی پروتز ثابت و متحرک، پیگیری SLA و اتصال مستقیم به یادآوری هوشمند کلینیک
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => {
              triggerHaptic('light');
              setIsSearchOpen((v) => !v);
            }}
            className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50"
            title="جستجو"
          >
            <Search className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              triggerHaptic('light');
              setIsAddOrderOpen(true);
            }}
            className="flex items-center gap-2 bg-violet-600 hover:bg-violet-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-violet-600/20"
          >
            <Plus className="w-4 h-4" />
            سفارش جدید لابراتوار
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500">در انتظار دریافت</span>
          <p className="text-2xl font-black text-blue-600 dark:text-blue-400 mt-1">{toPersianDigits(stats.sent)}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-red-100 dark:border-red-900/40 shadow-sm">
          <span className="text-[11px] font-bold text-red-500 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> دارای تأخیر
          </span>
          <p className="text-2xl font-black text-red-600 dark:text-red-400 mt-1">{toPersianDigits(stats.delayed)}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <span className="text-[11px] font-bold text-emerald-600">دریافت و تحویل شده</span>
          <p className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{toPersianDigits(stats.delivered)}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700/60 shadow-sm">
          <span className="text-[11px] font-bold text-slate-500">جمع هزینه لابراتوار</span>
          <p className="text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {toPersianDigits(stats.totalCost.toLocaleString())} <span className="text-[10px] font-normal text-slate-400">تومان</span>
          </p>
        </div>
      </div>

      {/* Horizontal Chips Bar */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'ALL', label: `همه سفارش‌ها (${toPersianDigits(labOrders.length)})`, testId: 'lab-tab-all' },
          { id: 'SENT', label: 'ارسال‌شده', testId: 'lab-tab-sent' },
          { id: 'DELAYED', label: `تأخیردار (${toPersianDigits(stats.delayed)})`, testId: 'lab-tab-delayed' },
          { id: 'RECEIVED', label: 'دریافت‌شده', testId: 'lab-tab-received' },
          { id: 'QC', label: `کنترل کیفیت و اصلاح (${toPersianDigits(stats.qcCount)})`, testId: 'lab-tab-qc' },
          { id: 'DELIVERED', label: 'تحویل بیمار', testId: 'lab-tab-delivered' },
          { id: 'DIRECTORY', label: `لیست لابراتوارها (${toPersianDigits(labDirectory.length)})`, testId: 'lab-tab-directory' },
          { id: 'SETTINGS', label: 'تنظیمات یادآوری و SLA', testId: 'lab-tab-settings' },
        ].map((tab) => (
          <button
            key={tab.id}
            data-testid={tab.testId}
            onClick={() => {
              triggerHaptic('light');
              setActiveTab(tab.id as any);
            }}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border',
              activeTab === tab.id
                ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isSearchOpen && (
        <div className="relative animate-in fade-in duration-200">
          <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجو بر اساس نام بیمار، کد پیگیری (LAB-)، لابراتوار یا شماره دندان..."
            className="w-full pr-10 pl-4 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm focus:ring-2 focus:ring-violet-500 outline-none"
          />
        </div>
      )}

      {/* SLA & Reminder Settings Tab */}
      {activeTab === 'SETTINGS' ? (
        <div
          data-testid="lab-sla-settings-panel"
          className="bg-white dark:bg-slate-800 rounded-3xl p-5 border border-slate-100 dark:border-slate-700 shadow-sm space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-900/40 text-violet-600 flex items-center justify-center">
                <Sliders className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-black text-slate-900 dark:text-white">
                  تنظیمات یادآوری ارسال و دریافت لابراتوار (SLA)
                </h2>
                <p className="text-xs text-slate-500">
                  تعیین مهلت استاندارد ساخت پروتزهای ثابت و متحرک و هشدار خودکار پیش از موعد تحویل بیمار
                </p>
              </div>
            </div>
            <button
              type="button"
              data-testid="lab-print-report-btn"
              onClick={handlePrintLabReport}
              className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm"
            >
              <Printer className="w-3.5 h-3.5" /> چاپ رسمی گزارش لابراتوار (A4)
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                یادآوری پیش از موعد تحویل (روز قبل)
              </label>
              <input
                type="number"
                min={1}
                max={14}
                value={slaSettings.reminderDaysBefore}
                onChange={(e) =>
                  setSlaSettings((p) => ({ ...p, reminderDaysBefore: Math.max(1, parseInt(e.target.value, 10) || 2) }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-center"
              />
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                زمان استاندارد پروتز ثابت (روز)
              </label>
              <input
                type="number"
                min={1}
                max={30}
                value={slaSettings.fixedDefaultDays}
                onChange={(e) =>
                  setSlaSettings((p) => ({ ...p, fixedDefaultDays: Math.max(1, parseInt(e.target.value, 10) || 7) }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-center"
              />
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-700">
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                زمان استاندارد پروتز متحرک (روز)
              </label>
              <input
                type="number"
                min={1}
                max={45}
                value={slaSettings.removableDefaultDays}
                onChange={(e) =>
                  setSlaSettings((p) => ({ ...p, removableDefaultDays: Math.max(1, parseInt(e.target.value, 10) || 10) }))
                }
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-black text-center"
              />
            </div>
          </div>
        </div>
      ) : activeTab === 'DIRECTORY' ? (
        <div className="space-y-3">
          <div className="flex justify-between items-center">
            <h2 className="text-sm font-black text-slate-800 dark:text-white">لیست لابراتوارهای طرف قرارداد</h2>
            <button
              onClick={() => setIsAddLabOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-violet-100 dark:bg-violet-900/40 text-violet-700 dark:text-violet-300 text-xs font-bold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> افزودن لابراتوار
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {labDirectory.map((lab) => (
              <div
                key={lab.id}
                className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-violet-50 dark:bg-violet-900/30 text-violet-600 flex items-center justify-center">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{lab.name}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {lab.type === 'FIXED' ? 'پروتز ثابت' : lab.type === 'REMOVABLE' ? 'پروتز متحرک' : 'ثابت و متحرک'}
                      {lab.address ? ` • ${lab.address}` : ''}
                    </p>
                  </div>
                </div>
                <a
                  href={`tel:${lab.phone}`}
                  className="px-3 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1.5"
                >
                  <Phone className="w-3.5 h-3.5" />
                  <span dir="ltr">{toPersianDigits(lab.phone)}</span>
                </a>
              </div>
            ))}
          </div>
        </div>
      ) : (
        /* Orders List */
        <div className="space-y-3">
          {filteredOrders.length === 0 ? (
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-10 text-center border border-dashed border-slate-200 dark:border-slate-700">
              <FlaskConical className="w-10 h-10 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-600 dark:text-slate-300">سفارش لابراتواری در این بخش ثبت نشده است</p>
            </div>
          ) : (
            filteredOrders.map((order) => {
              const patient = patients.find((p) => p.id === order.patientId);
              const doctor = doctors.find((d) => d.id === order.doctorId);
              const isOverdue =
                order.status === 'DELAYED' ||
                (order.status === 'SENT' && new Date(order.expectedDate).getTime() < Date.now());
              const st = statusLabels[order.status] || statusLabels.SENT;
              const isCollapsed = Boolean(collapsedOrders[order.id]);
              const currentStepIdx = LAB_PIPELINE_STEPS.findIndex((s) => s.id === order.status);

              return (
                <div
                  key={order.id}
                  data-testid={`lab-order-card-${order.id}`}
                  className={cn(
                    'bg-white dark:bg-slate-800 p-4 rounded-2xl border shadow-sm transition-all space-y-3',
                    isOverdue ? 'border-red-300 dark:border-red-800' : 'border-slate-100 dark:border-slate-700'
                  )}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-black text-sm text-slate-900 dark:text-white">
                          {patient ? `${patient.firstName} ${patient.lastName}` : 'بیمار نامشخص'}
                        </h3>
                        {order.toothNumber && <PalmerToothBadge toothCode={order.toothNumber} />}
                        <span className={cn('px-2.5 py-0.5 rounded-lg text-[11px] font-bold', st.cls)}>
                          {st.label}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 text-[10px] font-bold">
                          {order.type === 'FIXED' ? 'پروتز ثابت' : 'پروتز متحرک'}
                        </span>
                        {order.trackingCode && (
                          <span
                            dir="ltr"
                            className="font-mono font-bold text-[10px] px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 select-all"
                          >
                            {order.trackingCode}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {confirmedReminders[order.id] ? (
                        <span
                          data-testid={`lab-reminder-confirmed-${order.id}`}
                          className="px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> یادآوری ثبت شد
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid={`lab-create-reminder-btn-${order.id}`}
                          onClick={() => handleCreateOrderReminder(order)}
                          className="px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800 text-[11px] font-bold flex items-center gap-1 hover:bg-amber-100"
                        >
                          <BellPlus className="w-3.5 h-3.5" /> ثبت یادآوری پیگیری
                        </button>
                      )}
                      {order.labPhone && (
                        <a
                          href={`tel:${order.labPhone}`}
                          className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center gap-1 hover:bg-slate-200"
                        >
                          <Phone className="w-3.5 h-3.5" /> تماس
                        </a>
                      )}
                      <select
                        value={order.status}
                        onChange={(e) => {
                          triggerHaptic('light');
                          updateLabOrderStatus(order.id, e.target.value as LabOrder['status']);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-200 border border-violet-200 dark:border-violet-800 text-xs font-bold outline-none"
                      >
                        <option value="SENT">ارسال شده</option>
                        <option value="DELAYED">تأخیر دارد</option>
                        <option value="RECEIVED">دریافت از لابراتوار</option>
                        <option value="QC">کنترل کیفیت (QC)</option>
                        <option value="REWORK">عودت جهت اصلاح</option>
                        <option value="DELIVERED">تحویل به بیمار</option>
                      </select>
                      <button
                        type="button"
                        data-testid={`lab-card-collapse-btn-${order.id}`}
                        onClick={() => {
                          triggerHaptic('light');
                          setCollapsedOrders((prev) => ({ ...prev, [order.id]: !prev[order.id] }));
                        }}
                        className="p-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-200"
                        title={isCollapsed ? 'باز کردن جزئیات کارت' : 'جمع کردن کارت'}
                      >
                        {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
                      </button>
                    </div>
                  </div>

                  {/* Interactive 5-Stage Pipeline Stepper on Patient Lab Card */}
                  <div
                    data-testid={`lab-pipeline-stepper-${order.id}`}
                    className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 pt-1"
                  >
                    {LAB_PIPELINE_STEPS.map((step, idx) => {
                      const isActive = order.status === step.id;
                      const isPassed = currentStepIdx >= 0 && idx <= currentStepIdx;
                      return (
                        <button
                          key={step.id}
                          type="button"
                          data-testid={`lab-step-btn-${order.id}-${step.id}`}
                          data-active={isActive ? 'true' : 'false'}
                          onClick={() => {
                            triggerHaptic('light');
                            updateLabOrderStatus(order.id, step.id);
                          }}
                          className={cn(
                            'px-2.5 py-2 rounded-xl text-[11px] font-bold border transition-all flex items-center justify-center gap-1',
                            isActive
                              ? 'bg-violet-600 text-white border-violet-600 shadow-sm'
                              : isPassed
                                ? 'bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 border-violet-200 dark:border-violet-800'
                                : 'bg-slate-50 dark:bg-slate-900/50 text-slate-500 border-slate-200 dark:border-slate-700 hover:border-violet-300'
                          )}
                        >
                          <CheckCircle2 className={cn('w-3.5 h-3.5 shrink-0', isPassed ? 'opacity-100' : 'opacity-30')} />
                          <span className="truncate">{step.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Collapsible Card Details */}
                  {!isCollapsed && (
                    <div
                      data-testid={`lab-card-details-${order.id}`}
                      className="pt-2 border-t border-slate-100 dark:border-slate-700/70 space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-bold text-slate-700 dark:text-slate-200">{order.labName}</span>
                        {doctor && (
                          <span className="flex items-center gap-1">
                            <Stethoscope className="w-3.5 h-3.5" /> {doctor.name}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> ارسال: {formatJalaliShort(order.sentDate)}
                        </span>
                        <span className={cn('font-bold', isOverdue && 'text-red-600 dark:text-red-400')}>
                          تحویل موردانتظار: {formatJalaliShort(order.expectedDate)}
                        </span>
                        {order.cost ? (
                          <span className="font-bold text-slate-800 dark:text-slate-200 tabular-nums">
                            هزینه: {toPersianDigits(order.cost.toLocaleString())} تومان
                          </span>
                        ) : null}
                      </div>
                      {order.notes && (
                        <p className="text-xs text-slate-500 bg-slate-50 dark:bg-slate-900/50 px-2.5 py-1.5 rounded-lg">
                          {order.notes}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Add Order Modal */}
      {isAddOrderOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsAddOrderOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-base text-slate-900 dark:text-white">ثبت سفارش جدید لابراتوار</h3>
              <button onClick={() => setIsAddOrderOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitOrder} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3.5">
              <PatientSelectorField
                label="بیمار"
                accent="fuchsia"
                testId="lab-patient-selector"
                value={orderForm.patientId}
                onChange={(id) => setOrderForm((p) => ({ ...p, patientId: id }))}
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">پزشک معالج</label>
                  <select
                    value={orderForm.doctorId}
                    onChange={(e) => setOrderForm((p) => ({ ...p, doctorId: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>{d.name}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">شماره دندان (پالمر)</label>
                  <input
                    type="text"
                    value={orderForm.toothNumber}
                    onChange={(e) => setOrderForm((p) => ({ ...p, toothNumber: e.target.value }))}
                    placeholder="UR6"
                    dir="ltr"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">انتخاب لابراتوار</label>
                <select
                  value={orderForm.labName}
                  onChange={(e) => {
                    const selected = labDirectory.find((l) => l.name === e.target.value);
                    setOrderForm((p) => ({
                      ...p,
                      labName: e.target.value,
                      labPhone: selected?.phone || p.labPhone,
                    }));
                  }}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                >
                  {labDirectory.map((l) => (
                    <option key={l.id} value={l.name}>{l.name}</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">نوع کار</label>
                  <select
                    value={orderForm.type}
                    onChange={(e) => setOrderForm((p) => ({ ...p, type: e.target.value as any }))}
                    className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                  >
                    <option value="FIXED">ثابت</option>
                    <option value="REMOVABLE">متحرک</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">تحویل (روز)</label>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={orderForm.expectedDays}
                    onChange={(e) => setOrderForm((p) => ({ ...p, expectedDays: e.target.value }))}
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-center"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">هزینه (تومان)</label>
                  <input
                    type="text"
                    value={orderForm.cost}
                    onChange={(e) => setOrderForm((p) => ({ ...p, cost: e.target.value }))}
                    dir="ltr"
                    className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">توضیحات رنگ/فریم</label>
                <input
                  type="text"
                  value={orderForm.notes}
                  onChange={(e) => setOrderForm((p) => ({ ...p, notes: e.target.value }))}
                  placeholder="مثال: زیرکونیا رنگ A2، تحویل فوری"
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={isSubmittingOrder}
                className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-700 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-violet-600/20"
              >
                {isSubmittingOrder ? 'در حال ثبت سفارش...' : 'ثبت سفارش و ارسال به لابراتوار'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add Lab Directory Modal */}
      {isAddLabOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsAddLabOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-sm rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-base text-slate-900 dark:text-white">افزودن لابراتوار جدید</h3>
              <button onClick={() => setIsAddLabOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmitLab} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3">
              <input
                required
                type="text"
                placeholder="نام لابراتوار"
                value={labForm.name}
                onChange={(e) => setLabForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <select
                value={labForm.type}
                onChange={(e) => setLabForm((p) => ({ ...p, type: e.target.value as any }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              >
                <option value="BOTH">ثابت و متحرک</option>
                <option value="FIXED">پروتز ثابت</option>
                <option value="REMOVABLE">پروتز متحرک</option>
              </select>
              <input
                required
                type="tel"
                placeholder="شماره تماس"
                dir="ltr"
                value={labForm.phone}
                onChange={(e) => setLabForm((p) => ({ ...p, phone: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <input
                type="text"
                placeholder="آدرس (اختیاری)"
                value={labForm.address}
                onChange={(e) => setLabForm((p) => ({ ...p, address: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-bold text-sm"
              >
                ذخیره لابراتوار
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

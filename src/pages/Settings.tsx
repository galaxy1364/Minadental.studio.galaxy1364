import React, { useState, useRef, useMemo } from 'react';
import { useAppStore } from '../store';
import {
  Settings as SettingsIcon,
  Sun,
  Moon,
  Download,
  Upload,
  CloudUpload,
  FileSpreadsheet,
  Plus,
  Trash2,
  Lock,
  CheckCircle2,
  AlertCircle,
  Tag,
  LogOut,
  Users,
  Edit3,
  Check,
  X,
  Smartphone,
  BellRing,
  Send,
  ChevronLeft,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { downloadCsv, downloadJsonFile } from '../utils/exportPrint';
import {
  buildLiveReminders,
  formatJalaliShort,
  isFinancialReminderItem,
  parseNumericInput,
} from '../utils/financeEngine';
import {
  getPhoneNotificationStatus,
  sendTestPhoneNotification,
} from '../utils/phoneNotifications';
import { PWAInstallButton } from '../components/PWAInstallPrompt';
import { GoogleDriveBackupPanel } from '../components/GoogleDriveBackupPanel';
import { ServiceTariff } from '../types';

const SERVICE_CATEGORIES: { id: ServiceTariff['category']; label: string }[] = [
  { id: 'GENERAL', label: 'عمومی' },
  { id: 'RESTORATION', label: 'ترمیم و زیبایی' },
  { id: 'ENDO', label: 'عصب‌کشی' },
  { id: 'IMPLANT', label: 'ایمپلنت' },
  { id: 'PROSTHESIS', label: 'پروتز و روکش' },
  { id: 'SURGERY', label: 'جراحی' },
];

export default function Settings() {
  const {
    theme,
    setTheme,
    currentUser,
    canEditPrices,
    canManageStaff,
    canViewFinance,
    logout,
    services,
    addServiceTariff,
    updateServiceTariff,
    deleteServiceTariff,
    exportBackupJson,
    importBackupJson,
    syncAllToCloudSql,
    lastCloudSyncAt,
    financeTransactions,
    cheques,
    treatmentRecords,
    doctors,
    patients,
    cheques: allCheques,
    installmentPlans,
    appointments,
    customReminders,
    labOrders,
    implantCases,
    inventoryItems,
    personalFinance,
    reminderSettings,
    updateReminderSettings,
  } = useAppStore();

  const reminderSummary = useMemo(() => {
    const all = buildLiveReminders({
      cheques: allCheques,
      installmentPlans,
      appointments,
      customReminders,
      patients,
      labOrders,
      implantCases,
      inventoryItems,
      personalFinance,
      treatmentRecords,
      settings: reminderSettings,
    });
    const scoped = canViewFinance ? all : all.filter((r) => !isFinancialReminderItem(r));
    return {
      total: scoped.length,
      urgent: scoped.filter((r) => r.severity === 'URGENT').length,
    };
  }, [
    allCheques,
    installmentPlans,
    appointments,
    customReminders,
    patients,
    labOrders,
    implantCases,
    inventoryItems,
    personalFinance,
    treatmentRecords,
    reminderSettings,
    canViewFinance,
  ]);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [activeTab, setActiveTab] = useState<'GENERAL' | 'TARIFFS' | 'BACKUP_EXPORT'>('GENERAL');
  const [statusMessage, setStatusMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [editingTariffId, setEditingTariffId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState({ defaultFee: '', defaultLabCost: '', durationMinutes: '' });
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const phoneStatus = useMemo(
    () => getPhoneNotificationStatus(),
    [reminderSettings.browserNotificationsEnabled, statusMessage]
  );

  const [newService, setNewService] = useState({
    title: '',
    category: 'RESTORATION' as ServiceTariff['category'],
    defaultFee: '2500000',
    defaultLabCost: '0',
    durationMinutes: '30',
  });

  const handleStartEditTariff = (srv: ServiceTariff) => {
    setEditingTariffId(srv.id);
    setEditDraft({
      defaultFee: String(srv.defaultFee),
      defaultLabCost: String(srv.defaultLabCost || 0),
      durationMinutes: String(srv.durationMinutes || 30),
    });
  };

  const handleSaveEditTariff = (id: string) => {
    if (!canEditPrices) return;
    triggerHaptic('success');
    updateServiceTariff(id, {
      defaultFee: parseNumericInput(editDraft.defaultFee),
      defaultLabCost: parseNumericInput(editDraft.defaultLabCost),
      durationMinutes: Math.max(10, parseNumericInput(editDraft.durationMinutes) || 30),
    });
    setEditingTariffId(null);
    showToast('ok', 'تعرفه خدمت با موفقیت به‌روزرسانی شد.');
  };

  const showToast = (type: 'ok' | 'err', text: string) => {
    setStatusMessage({ type, text });
    setTimeout(() => setStatusMessage(null), 5000);
  };

  const handleAddService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditPrices || !newService.title.trim()) return;
    triggerHaptic('success');
    await addServiceTariff({
      title: newService.title.trim(),
      category: newService.category,
      defaultFee: parseNumericInput(newService.defaultFee),
      defaultLabCost: parseNumericInput(newService.defaultLabCost),
      durationMinutes: Math.max(10, parseNumericInput(newService.durationMinutes) || 30),
      active: true,
    });
    setNewService({ title: '', category: 'RESTORATION', defaultFee: '2500000', defaultLabCost: '0', durationMinutes: '30' });
    showToast('ok', 'تعرفه جدید در فهرست خدمات کلینیک ثبت شد.');
  };

  const handleLocalBackupDownload = () => {
    triggerHaptic('success');
    const json = exportBackupJson();
    const stamp = new Date().toISOString().slice(0, 10);
    downloadJsonFile(`minadental-backup-${stamp}.json`, json);
    showToast('ok', 'فایل پشتیبان کامل (JSON) با موفقیت دانلود شد.');
  };

  const handleLocalBackupRestore = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!canManageStaff) {
      showToast('err', 'بازیابی اطلاعات تنها برای مدیر کلینیک مجاز است.');
      e.target.value = '';
      return;
    }
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = importBackupJson(String(reader.result || ''));
      if (result.ok) {
        triggerHaptic('success');
        showToast('ok', 'بازیابی اطلاعات از فایل پشتیبان با موفقیت انجام شد.');
      } else {
        showToast('err', result.error || 'خطا در بازیابی فایل پشتیبان.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleCloudSync = async () => {
    setSyncing(true);
    try {
      const res = await syncAllToCloudSql();
      if (res.ok) {
        triggerHaptic('success');
        showToast('ok', `${toPersianDigits(res.syncedCount)} رکورد با موفقیت روی پایگاه داده ابری همگام‌سازی شد.`);
      } else {
        showToast('err', res.error || 'همگام‌سازی ابری انجام نشد.');
      }
    } finally {
      setSyncing(false);
    }
  };

  const handleExportFinanceCsv = () => {
    const headers = ['تاریخ', 'نام بیمار', 'شرح', 'نوع', 'روش پرداخت', 'مبلغ (تومان)', 'وضعیت'];
    const rows = financeTransactions.map((tx) => {
      const p = patients.find((x) => x.id === tx.patientId);
      return [
        formatJalaliShort(tx.date),
        p ? `${p.firstName} ${p.lastName}` : tx.patientId,
        tx.description || '',
        tx.type,
        tx.method,
        tx.amount,
        tx.status,
      ];
    });
    downloadCsv(`minadental-finance-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast('ok', 'خروجی اکسل (CSV) تراکنش‌های مالی دانلود شد.');
  };

  const handleExportChequesCsv = () => {
    const headers = ['شناسه صیادی', 'نوع چک', 'بیمار', 'صادرکننده', 'بانک', 'سررسید', 'مبلغ (تومان)', 'وضعیت'];
    const rows = cheques.map((c) => {
      const p = patients.find((x) => x.id === c.patientId);
      return [
        c.sayadiNumber,
        c.chequeKind === 'GUARANTEE' ? 'چک ضمانت' : 'چک پاس‌شونده',
        p ? `${p.firstName} ${p.lastName}` : c.patientId,
        c.issuerName,
        c.bankName,
        formatJalaliShort(c.dueDate),
        c.amount,
        c.status,
      ];
    });
    downloadCsv(`minadental-cheques-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast('ok', 'خروجی اکسل (CSV) چک‌های پاس‌شونده و ضمانت دانلود شد.');
  };

  const handleExportDoctorSharesCsv = () => {
    const headers = ['تاریخ', 'پزشک', 'بیمار', 'درمان', 'کارکرد (تومان)', 'لابراتوار (تومان)', 'سهم پزشک (تومان)'];
    const rows = treatmentRecords.map((tr) => {
      const d = doctors.find((x) => x.id === tr.doctorId);
      const p = patients.find((x) => x.id === tr.patientId);
      return [
        formatJalaliShort(tr.date),
        d?.name || tr.doctorId,
        p ? `${p.firstName} ${p.lastName}` : tr.patientId,
        tr.title,
        tr.fee,
        tr.labCost,
        tr.calculatedDoctorShare,
      ];
    });
    downloadCsv(`minadental-doctor-shares-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    showToast('ok', 'خروجی اکسل (CSV) کارکرد و سهم پزشکان دانلود شد.');
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-5xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 flex items-center justify-center">
              <SettingsIcon className="w-5 h-5" />
            </div>
            تنظیمات کلینیک مینادنتال
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            ظاهر برنامه، تعرفه خدمات دندانپزشکی، پشتیبان‌گیری ابری و خروجی اکسل
          </p>
        </div>
        <Link
          to="/hr"
          className="px-3.5 py-2 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-700 dark:text-indigo-300 text-xs font-bold flex items-center gap-1.5"
        >
          <Users className="w-4 h-4" />
          مدیریت پرسنل و سطوح دسترسی
        </Link>
      </div>

      {statusMessage && (
        <div
          className={cn(
            'p-3.5 rounded-2xl text-xs font-bold flex items-center gap-2 border',
            statusMessage.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-900/20 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
              : 'bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
          )}
        >
          {statusMessage.type === 'ok' ? <CheckCircle2 className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {[
          { id: 'GENERAL', label: 'تنظیمات عمومی و نمایش' },
          { id: 'TARIFFS', label: `تعرفه خدمات (${toPersianDigits(services.length)})` },
          { id: 'BACKUP_EXPORT', label: 'بکاپ، بازیابی و خروجی اکسل' },
        ].map((t) => (
          <button
            key={t.id}
            data-testid={`settings-tab-${t.id.toLowerCase().replace('_', '-')}`}
            onClick={() => setActiveTab(t.id as any)}
            className={cn(
              'px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap border',
              activeTab === t.id
                ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-800 dark:border-slate-100 shadow-sm'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* GENERAL TAB */}
      {activeTab === 'GENERAL' && (
        <div className="space-y-4">
          {/* Theme Toggle */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-amber-50 dark:bg-indigo-900/40 text-amber-600 dark:text-indigo-300 flex items-center justify-center">
                {theme === 'dark' ? <Moon className="w-5 h-5" /> : <Sun className="w-5 h-5" />}
              </div>
              <div>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white">حالت شب / روز (Dark Mode)</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  تغییر ظاهر تمام صفحات به حالت روشن یا تاریک
                </p>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={theme === 'dark'}
              onClick={() => {
                triggerHaptic('light');
                setTheme(theme === 'dark' ? 'light' : 'dark');
              }}
              className={cn(
                'relative inline-flex h-8 w-14 items-center rounded-full transition-colors',
                theme === 'dark' ? 'bg-teal-600' : 'bg-slate-200 dark:bg-slate-700'
              )}
            >
              <span
                className={cn(
                  'inline-block h-6 w-6 transform rounded-full bg-white shadow transition-transform',
                  theme === 'dark' ? '-translate-x-7' : '-translate-x-1'
                )}
              />
            </button>
          </div>

          {/* Smart Reminders & Phone Notifications Hub Card */}
          <div
            data-testid="settings-reminders-hub-card"
            className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300 flex items-center justify-center">
                  <BellRing className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    مرکز یادآوری هوشمند و اعلان‌های گوشی
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    وضعیت: <strong className="text-slate-700 dark:text-slate-200">{phoneStatus.statusLabel}</strong> ·{' '}
                    {toPersianDigits(reminderSummary.total)} یادآوری فعال ({toPersianDigits(reminderSummary.urgent)} فوری)
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    triggerHaptic('medium');
                    if (!reminderSettings.browserNotificationsEnabled) {
                      updateReminderSettings({ browserNotificationsEnabled: true });
                    }
                    const res = await sendTestPhoneNotification(
                      reminderSummary.urgent,
                      reminderSettings.soundAndVibrateEnabled ?? true
                    );
                    showToast(res.ok ? 'ok' : 'err', res.message);
                  }}
                  className="px-3.5 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  تست اعلان گوشی
                </button>
                <Link
                  to="/reminders?tab=SETTINGS"
                  className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-700 text-white text-xs font-bold flex items-center gap-1"
                >
                  تنظیمات کامل یادآوری
                  <ChevronLeft className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {phoneStatus.hint}
            </p>
          </div>

          {/* Unified Mobile Packaging Card (PWA / Android APK / iOS IPA) */}
          <div
            data-testid="settings-mobile-packaging-card"
            className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-teal-50 dark:bg-teal-900/40 text-teal-600 dark:text-teal-300 flex items-center justify-center">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    نسخه موبایل و نصب روی گوشی (PWA / Android APK / iOS IPA)
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    اجرای تمام‌صفحه با میان‌برهای صفحه اصلی، هپتیک بومی و زیرساخت خروجی Capacitor و TWA
                  </p>
                </div>
              </div>
              <PWAInstallButton />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              <div className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/50">
                <p className="text-[11px] font-black text-emerald-800 dark:text-emerald-300">PWA (آیفون و اندروید)</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                  فعال و آماده نصب فوری با ۴ میان‌بر صفحه اصلی و کش آفلاین.
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-200/70 dark:border-sky-800/50">
                <p className="text-[11px] font-black text-sky-800 dark:text-sky-300">Android APK / TWA</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                  پیکربندی <span dir="ltr" className="font-mono">capacitor.config.ts</span> و <span dir="ltr" className="font-mono">assetlinks.json</span> آماده ساخت در Android Studio.
                </p>
              </div>
              <div className="p-3 rounded-2xl bg-violet-50/70 dark:bg-violet-950/30 border border-violet-200/70 dark:border-violet-800/50">
                <p className="text-[11px] font-black text-violet-800 dark:text-violet-300">iOS IPA (آیفون)</p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-1">
                  پیکربندی <span dir="ltr" className="font-mono">ir.minadental.clinic</span> و پل هپتیک آماده آرشیو در Xcode.
                </p>
              </div>
            </div>
          </div>

          {/* Account Card */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs text-slate-500">حساب کاربری فعال</p>
              <h3 className="font-black text-base text-slate-900 dark:text-white mt-0.5">
                {currentUser?.name || 'دکتر مهدی امیری'}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5" dir="ltr">
                {currentUser?.email || currentUser?.mobile || 'galaxy.mehdi1364@gmail.com'}
              </p>
            </div>
            <button
              onClick={logout}
              className="px-4 py-2 rounded-xl bg-red-50 dark:bg-red-900/30 text-red-600 dark:text-red-300 text-xs font-bold flex items-center gap-1.5"
            >
              <LogOut className="w-4 h-4" />
              خروج از حساب
            </button>
          </div>
        </div>
      )}

      {/* TARIFFS TAB */}
      {activeTab === 'TARIFFS' && (
        <div className="space-y-4">
          {!canEditPrices && (
            <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2">
              <Lock className="w-4 h-4 shrink-0" />
              ویرایش تعرفه‌ها تنها برای مدیر کلینیک مجاز است.
            </div>
          )}

          {canEditPrices && (
            <form
              onSubmit={handleAddService}
              className="bg-white dark:bg-slate-800 p-4 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-3"
            >
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <Tag className="w-4 h-4 text-teal-600" />
                افزودن خدمت / تعرفه جدید
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-6 gap-2.5">
                <input
                  required
                  type="text"
                  data-testid="tariff-title-input"
                  placeholder="عنوان درمان (مثال: لمینت سرامیکی)"
                  value={newService.title}
                  onChange={(e) => setNewService((p) => ({ ...p, title: e.target.value }))}
                  className="md:col-span-2 px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm"
                />
                <select
                  value={newService.category}
                  onChange={(e) => setNewService((p) => ({ ...p, category: e.target.value as any }))}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  {SERVICE_CATEGORIES.map((c) => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <input
                  type="text"
                  inputMode="numeric"
                  data-testid="tariff-fee-input"
                  placeholder="تعرفه (تومان)"
                  dir="ltr"
                  value={newService.defaultFee}
                  onChange={(e) => setNewService((p) => ({ ...p, defaultFee: e.target.value }))}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                />
                <input
                  type="text"
                  data-testid="tariff-lab-cost-input"
                  placeholder="هزینه لابراتوار (تومان)"
                  dir="ltr"
                  value={newService.defaultLabCost}
                  onChange={(e) => setNewService((p) => ({ ...p, defaultLabCost: e.target.value }))}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                />
                <input
                  type="text"
                  inputMode="numeric"
                  data-testid="tariff-duration-input"
                  placeholder="مدت (دقیقه)"
                  dir="ltr"
                  value={newService.durationMinutes}
                  onChange={(e) => setNewService((p) => ({ ...p, durationMinutes: e.target.value }))}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                />
              </div>
              <div className="flex justify-end">
                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-100 dark:text-slate-900 text-white text-xs font-bold flex items-center justify-center gap-1"
                >
                  <Plus className="w-4 h-4" /> افزودن تعرفه
                </button>
              </div>
            </form>
          )}

          <div className="space-y-2">
            {services.map((srv) => {
              const isEditing = editingTariffId === srv.id;
              return (
                <div
                  key={srv.id}
                  className="bg-white dark:bg-slate-800 p-3.5 rounded-2xl border border-slate-100 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
                >
                  <div>
                    <h4 className="font-bold text-sm text-slate-900 dark:text-white">{srv.title}</h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {SERVICE_CATEGORIES.find((c) => c.id === srv.category)?.label} • مدت استاندارد: {toPersianDigits(srv.durationMinutes)} دقیقه
                    </p>
                  </div>

                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        type="text"
                        dir="ltr"
                        value={editDraft.defaultFee}
                        onChange={(e) => setEditDraft((d) => ({ ...d, defaultFee: e.target.value }))}
                        placeholder="تعرفه"
                        className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                      />
                      <input
                        type="text"
                        dir="ltr"
                        value={editDraft.defaultLabCost}
                        onChange={(e) => setEditDraft((d) => ({ ...d, defaultLabCost: e.target.value }))}
                        placeholder="لابراتوار"
                        className="w-24 px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                      />
                      <input
                        type="text"
                        inputMode="numeric"
                        dir="ltr"
                        value={editDraft.durationMinutes}
                        onChange={(e) => setEditDraft((d) => ({ ...d, durationMinutes: e.target.value }))}
                        className="w-16 px-2 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                      />
                      <button
                        type="button"
                        data-testid="tariff-edit-save-btn"
                        onClick={() => handleSaveEditTariff(srv.id)}
                        className="p-2 rounded-xl bg-emerald-600 text-white"
                        title="ذخیره تغییر"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingTariffId(null)}
                        className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-500"
                        title="انصراف"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2.5">
                      <div className="text-left">
                        <p className="text-sm font-black text-teal-600 dark:text-teal-400 tabular-nums">
                          {toPersianDigits(srv.defaultFee.toLocaleString())} تومان
                        </p>
                        {srv.defaultLabCost > 0 && (
                          <p className="text-[10px] text-slate-400 tabular-nums">
                            لابراتوار پیش‌فرض: {toPersianDigits(srv.defaultLabCost.toLocaleString())}
                          </p>
                        )}
                      </div>
                      {canEditPrices && (
                        <>
                          <button
                            type="button"
                            data-testid="tariff-edit-btn"
                            onClick={() => handleStartEditTariff(srv)}
                            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-500 hover:text-teal-600"
                            title="ویرایش تعرفه"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          {confirmDeleteId === srv.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  deleteServiceTariff(srv.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-[10px] font-bold"
                              >
                                تأیید حذف
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-500 text-[10px] font-bold"
                              >
                                لغو
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(srv.id)}
                              className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-red-600"
                              title="حذف تعرفه"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* BACKUP & EXPORT TAB */}
      {activeTab === 'BACKUP_EXPORT' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <GoogleDriveBackupPanel onToast={showToast} />
          {/* Backup & Restore */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-3">
            <h3 className="font-black text-sm text-slate-900 dark:text-white">پشتیبان‌گیری و همگام‌سازی</h3>
            <p className="text-xs text-slate-500">
              {lastCloudSyncAt
                ? `آخرین همگام‌سازی ابری: ${formatJalaliShort(lastCloudSyncAt)}`
                : 'نسخه پشتیبان شامل بیماران، درمان‌ها، چک‌ها، اقساط، لابراتوار و انبار است.'}
            </p>
            <div className="space-y-2 pt-1">
              <button
                onClick={handleLocalBackupDownload}
                className="w-full py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-900 dark:bg-slate-100 dark:text-slate-900 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                دانلود بکاپ کامل محلی (JSON)
              </button>
              {canManageStaff ? (
                <>
                  <button
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full py-3 px-4 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold flex items-center justify-center gap-2 hover:bg-slate-200"
                  >
                    <Upload className="w-4 h-4" />
                    بازیابی اطلاعات از فایل بکاپ (JSON)
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleLocalBackupRestore}
                    className="hidden"
                  />
                </>
              ) : (
                <div
                  data-testid="settings-restore-locked"
                  className="p-3 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-[11px] font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2"
                >
                  <Lock className="w-4 h-4 shrink-0" />
                  بازیابی کل پایگاه داده از فایل پشتیبان تنها برای مدیر کلینیک مجاز است.
                </div>
              )}
              <button
                disabled={syncing}
                onClick={handleCloudSync}
                className="w-full py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2"
              >
                <CloudUpload className="w-4 h-4" />
                {syncing ? 'در حال همگام‌سازی با سرور...' : 'همگام‌سازی کامل با پایگاه داده ابری'}
              </button>
            </div>
          </div>

          {/* CSV / Excel Exports */}
          <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-3">
            <h3 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
              خروجی اکسل فارسی (CSV استاندارد)
            </h3>
            <p className="text-xs text-slate-500">
              فایل‌ها با کدگذاری UTF-8 BOM تولید می‌شوند و مستقیم با فونت فارسی در Excel باز می‌شوند.
            </p>
            {canViewFinance ? (
              <div className="space-y-2 pt-1">
                <button
                  onClick={handleExportFinanceCsv}
                  className="w-full py-3 px-4 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 text-xs font-bold flex items-center justify-center gap-2 hover:bg-emerald-100"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  خروجی اکسل تراکنش‌های مالی ({toPersianDigits(financeTransactions.length)})
                </button>
                <button
                  onClick={handleExportChequesCsv}
                  className="w-full py-3 px-4 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs font-bold flex items-center justify-center gap-2 hover:bg-blue-100"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  خروجی اکسل چک‌های پاس‌شونده و ضمانت ({toPersianDigits(cheques.length)})
                </button>
                <button
                  onClick={handleExportDoctorSharesCsv}
                  className="w-full py-3 px-4 rounded-xl bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-xs font-bold flex items-center justify-center gap-2 hover:bg-purple-100"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  خروجی اکسل کارکرد و سهم پزشکان ({toPersianDigits(treatmentRecords.length)})
                </button>
              </div>
            ) : (
              <div
                data-testid="settings-finance-export-locked"
                className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2"
              >
                <Lock className="w-4 h-4 shrink-0" />
                دسترسی به خروجی‌های مالی، چک و سهم پزشکان برای نقش فعلی شما مسدود است.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

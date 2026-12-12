import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store';
import {
  Cloud,
  Lock,
  ShieldCheck,
  RefreshCw,
  UploadCloud,
  History,
  FileCheck2,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Download,
  Sliders,
  Unplug,
  Eye,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { formatJalaliShort } from '../utils/financeEngine';
import { downloadCsv } from '../utils/exportPrint';
import { getPreRestoreSafetySnapshots } from '../lib/googleDriveBackup';
import { GoogleSignInButton } from './GoogleSignInButton';
import type { DriveBackupMode, DriveSnapshotMetadata } from '../types';

interface GoogleDriveBackupPanelProps {
  onToast: (type: 'ok' | 'err', text: string) => void;
}

const ACTION_LABELS: Record<string, string> = {
  DRIVE_AUTH_CONNECT: 'اتصال به گوگل درایو',
  DRIVE_AUTH_DISCONNECT: 'قطع نشست گوگل درایو',
  DRIVE_POLICY_UPDATE: 'سفارشی‌سازی تنظیمات بکاپ',
  DRIVE_BACKUP_UPLOAD: 'ثبت نسخه تغییرناپذیر',
  DRIVE_BACKUP_PRE_RESTORE_SAFETY: 'نسخه ایمنی پیش از بازیابی',
  DRIVE_BACKUP_RESTORE: 'بازیابی تأییدشده کلینیک',
  DRIVE_BACKUP_VERIFY: 'راستی‌آزمایی امضای بکاپ',
  DRIVE_RBAC_DENIED: 'مسدودسازی دسترسی غیرمجاز',
};

export function GoogleDriveBackupPanel({ onToast }: GoogleDriveBackupPanelProps) {
  const {
    canManageStaff,
    driveBackupPolicy,
    driveAuditLogs,
    driveStatus,
    driveSnapshots,
    remoteDriveActivity,
    connectGoogleDriveBackup,
    disconnectGoogleDriveBackup,
    updateDriveBackupPolicy,
    triggerGoogleDriveBackupNow,
    refreshGoogleDriveSnapshots,
    restoreFromGoogleDriveSnapshot,
  } = useAppStore();

  const [connecting, setConnecting] = useState(false);
  const [confirmRestoreTarget, setConfirmRestoreTarget] = useState<DriveSnapshotMetadata | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [auditFilter, setAuditFilter] = useState<'ALL' | 'SUCCESS' | 'DENIED' | 'ERROR'>('ALL');

  const [policyDraft, setPolicyDraft] = useState({
    enabled: driveBackupPolicy.enabled,
    mode: driveBackupPolicy.mode,
    debounceSeconds: String(driveBackupPolicy.debounceSeconds),
    intervalMinutes: String(driveBackupPolicy.intervalMinutes),
    folderName: driveBackupPolicy.folderName,
    preRestoreSafetySnapshot: driveBackupPolicy.preRestoreSafetySnapshot,
    includeAuditLogInSnapshot: driveBackupPolicy.includeAuditLogInSnapshot,
    allowedManagerEmails: driveBackupPolicy.allowedManagerEmails.join(', '),
  });

  const localSafetyCheckpoints = useMemo(
    () => getPreRestoreSafetySnapshots(),
    [driveAuditLogs.length, restoring]
  );

  const filteredAuditLogs = useMemo(() => {
    if (auditFilter === 'ALL') return driveAuditLogs;
    return driveAuditLogs.filter((l) => l.outcome === auditFilter);
  }, [driveAuditLogs, auditFilter]);

  if (!canManageStaff) {
    return (
      <div
        data-testid="drive-backup-rbac-locked"
        className="md:col-span-2 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 p-5 rounded-3xl flex items-start gap-3"
      >
        <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
          <Lock className="w-5 h-5" />
        </div>
        <div className="space-y-1">
          <h3 className="font-black text-sm text-amber-900 dark:text-amber-200">
            پشتیبان‌گیری لحظه‌ای گوگل درایو و ممیزی (مختص مدیر کلینیک)
          </h3>
          <p className="text-xs text-amber-800 dark:text-amber-300 leading-relaxed">
            اتصال حساب گوگل درایو، تنظیم زمان‌بندی بکاپ تغییرناپذیر، مشاهده تاریخچه اسنپ‌شات‌ها، بازیابی کلینیک و گزارش‌های ممیزی امنیتی تنها برای مدیر کلینیک (دکتر مهدی امیری) مجاز است.
          </p>
        </div>
      </div>
    );
  }

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const res = await connectGoogleDriveBackup();
      if (res.ok) {
        triggerHaptic('success');
        onToast('ok', 'اتصال ایمن گوگل درایو برقرار شد و نسخه تاریخچه همگام‌سازی گردید.');
      } else {
        onToast('err', res.error || 'اتصال گوگل درایو برقرار نشد.');
      }
    } finally {
      setConnecting(false);
    }
  };

  const handleSavePolicy = (e: React.FormEvent) => {
    e.preventDefault();
    triggerHaptic('success');
    const emails = policyDraft.allowedManagerEmails
      .split(/[,،\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const res = updateDriveBackupPolicy({
      enabled: policyDraft.enabled,
      mode: policyDraft.mode as DriveBackupMode,
      debounceSeconds: Number(policyDraft.debounceSeconds) || 8,
      intervalMinutes: Number(policyDraft.intervalMinutes) || 15,
      folderName: policyDraft.folderName,
      preRestoreSafetySnapshot: policyDraft.preRestoreSafetySnapshot,
      includeAuditLogInSnapshot: policyDraft.includeAuditLogInSnapshot,
      allowedManagerEmails: emails,
    });
    if (res.ok) {
      onToast('ok', 'تنظیمات بکاپ تغییرناپذیر گوگل درایو با قفل ضدحذف ذخیره شد.');
    } else {
      onToast('err', res.error || 'خطا در ذخیره تنظیمات گوگل درایو.');
    }
  };

  const handleBackupNow = async () => {
    triggerHaptic('medium');
    const res = await triggerGoogleDriveBackupNow('MANUAL');
    if (res.ok && res.snapshot) {
      triggerHaptic('success');
      onToast('ok', `نسخه پشتیبان تغییرناپذیر در گوگل درایو ثبت شد (${res.snapshot.checksum}).`);
    } else {
      onToast('err', res.error || 'بکاپ گوگل درایو انجام نشد.');
    }
  };

  const handleConfirmRestore = async () => {
    if (!confirmRestoreTarget) return;
    setRestoring(true);
    try {
      const res = await restoreFromGoogleDriveSnapshot(confirmRestoreTarget.id);
      if (res.ok) {
        triggerHaptic('success');
        onToast('ok', 'بازیابی تأییدشده از گوگل درایو پس از ذخیره نسخه ایمنی انجام شد.');
        setConfirmRestoreTarget(null);
      } else {
        onToast('err', res.error || 'خطا در بازیابی نسخه گوگل درایو.');
      }
    } finally {
      setRestoring(false);
    }
  };

  const handleExportAuditCsv = () => {
    const headers = ['شناسه ممیزی', 'تاریخ و ساعت', 'اقدام', 'وضعیت', 'عامل', 'نقش', 'هدف', 'امضای یکپارچگی', 'جزئیات'];
    const rows = driveAuditLogs.map((l) => [
      l.id,
      formatJalaliShort(l.timestamp),
      ACTION_LABELS[l.action] || l.action,
      l.outcome,
      l.actorName,
      l.actorRole,
      l.targetId,
      l.checksum || '',
      l.details,
    ]);
    downloadCsv(`minadental-drive-audit-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
    onToast('ok', 'گزارش کامل ممیزی گوگل درایو (CSV) دانلود شد.');
  };

  return (
    <div
      data-testid="drive-backup-manager-panel"
      className="md:col-span-2 space-y-4"
    >
      {/* 1. Connection & Immutable Status Card */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-900/30 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-black text-sm text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                بکاپ لحظه‌ای و تغییرناپذیر گوگل درایو
                <span className="px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 text-[10px] font-black inline-flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  قفل ضدحذف دائم
                </span>
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                تمام تغییرات کلینیک به‌صورت نسخه‌های مجزا با امضای یکپارچگی (MDCHK) در پوشه اختصاصی گوگل درایو ثبت می‌شوند و هیچ فایلی هرگز حذف یا بازنویسی نمی‌شود.
              </p>
            </div>
          </div>

          {!driveStatus.connected ? (
            <GoogleSignInButton
              testId="drive-google-signin-btn"
              disabled={connecting}
              label={connecting ? 'در حال اتصال...' : 'اتصال گوگل درایو با Google'}
              onClick={handleConnect}
            />
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <span
                data-testid="drive-connected-badge"
                className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold"
                dir="ltr"
              >
                {driveStatus.accountEmail || 'Google Drive Connected'}
              </span>
              <button
                type="button"
                data-testid="drive-disconnect-btn"
                onClick={() => {
                  disconnectGoogleDriveBackup();
                  onToast('ok', 'نشست گوگل درایو قطع و توکن حافظه موقت پاک شد.');
                }}
                className="px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-xs font-bold inline-flex items-center gap-1 hover:bg-slate-200"
              >
                <Unplug className="w-3.5 h-3.5" />
                قطع نشست
              </button>
            </div>
          )}
        </div>

        {/* Live Telemetry Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700">
            <p className="text-[10px] text-slate-500 font-bold">وضعیت نشست OAuth</p>
            <p className="text-xs font-black text-slate-800 dark:text-slate-100 mt-1">
              {driveStatus.connected ? 'متصل (حافظه موقت امن)' : 'منتظر اتصال مدیر'}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700">
            <p className="text-[10px] text-slate-500 font-bold">آخرین نسخه گوگل درایو</p>
            <p className="text-xs font-black text-slate-800 dark:text-slate-100 mt-1">
              {driveStatus.lastBackupAt ? formatJalaliShort(driveStatus.lastBackupAt) : 'هنوز ثبت نشده'}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700">
            <p className="text-[10px] text-slate-500 font-bold">امضای یکپارچگی آخرین فایل</p>
            <p className="text-xs font-black text-teal-700 dark:text-teal-300 mt-1 font-mono" dir="ltr">
              {driveStatus.lastChecksum || '—'}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700">
            <p className="text-[10px] text-slate-500 font-bold">صف همگام‌سازی آفلاین</p>
            <p
              className={cn(
                'text-xs font-black mt-1',
                driveStatus.pendingOfflineSnapshot
                  ? 'text-amber-600 dark:text-amber-400'
                  : 'text-emerald-600 dark:text-emerald-400'
              )}
            >
              {driveStatus.pendingOfflineSnapshot ? 'تغییرات در انتظار ارسال' : 'کاملاً همگام'}
            </p>
          </div>
        </div>

        {driveStatus.lastError && (
          <div className="p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800 text-xs font-bold text-rose-700 dark:text-rose-300 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{driveStatus.lastError}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            data-testid="drive-backup-now-btn"
            disabled={driveStatus.syncing || !driveStatus.connected}
            onClick={handleBackupNow}
            className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-1.5"
          >
            <UploadCloud className="w-4 h-4" />
            {driveStatus.syncing ? 'در حال آپلود ایمن...' : 'بکاپ فوری در گوگل درایو'}
          </button>
          <button
            type="button"
            data-testid="drive-refresh-snapshots-btn"
            disabled={driveStatus.syncing || !driveStatus.connected}
            onClick={async () => {
              const res = await refreshGoogleDriveSnapshots();
              if (res.ok) {
                onToast('ok', `${toPersianDigits(res.snapshots.length)} نسخه تغییرناپذیر از گوگل درایو بارگذاری شد.`);
              } else {
                onToast('err', res.error || 'خطا در بروزرسانی تاریخچه گوگل درایو.');
              }
            }}
            className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 disabled:opacity-50 text-slate-700 dark:text-slate-200 text-xs font-bold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={cn('w-4 h-4', driveStatus.syncing && 'animate-spin')} />
            بروزرسانی تاریخچه درایو
          </button>
        </div>
      </div>

      {/* 2. Manager-Only Policy Customization */}
      <form
        data-testid="drive-policy-form"
        onSubmit={handleSavePolicy}
        className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Sliders className="w-4 h-4 text-indigo-600" />
            سفارشی‌سازی سیاست پشتیبان‌گیری (فقط مدیر کلینیک)
          </h4>
          {driveBackupPolicy.lastUpdatedAt && (
            <span className="text-[11px] text-slate-400">
              آخرین تغییر: {formatJalaliShort(driveBackupPolicy.lastUpdatedAt)}
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <label className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
              فعال‌سازی بکاپ خودکار گوگل درایو
            </span>
            <input
              type="checkbox"
              data-testid="drive-policy-enabled-toggle"
              checked={policyDraft.enabled}
              onChange={(e) => setPolicyDraft((p) => ({ ...p, enabled: e.target.checked }))}
              className="w-4 h-4 accent-sky-600"
            />
          </label>

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1">
            <label className="block text-[11px] font-bold text-slate-500">حالت اجرای بکاپ</label>
            <select
              data-testid="drive-policy-mode-select"
              value={policyDraft.mode}
              onChange={(e) => setPolicyDraft((p) => ({ ...p, mode: e.target.value as DriveBackupMode }))}
              className="w-full bg-transparent text-xs font-black text-slate-900 dark:text-white outline-none"
            >
              <option value="REALTIME_DEBOUNCED">لحظه‌ای هوشمند (بلافاصله پس از تغییر)</option>
              <option value="INTERVAL">زمان‌بندی دوره‌ای خودکار</option>
              <option value="MANUAL">فقط دستی توسط مدیر</option>
            </select>
          </div>

          {policyDraft.mode === 'INTERVAL' ? (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1">
              <label className="block text-[11px] font-bold text-slate-500">فاصله زمانی (دقیقه)</label>
              <input
                type="number"
                min={1}
                max={1440}
                dir="ltr"
                value={policyDraft.intervalMinutes}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, intervalMinutes: e.target.value }))}
                className="w-full bg-transparent text-xs font-black text-slate-900 dark:text-white outline-none"
              />
            </div>
          ) : (
            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1">
              <label className="block text-[11px] font-bold text-slate-500">تاخیر تجمیع لحظه‌ای (ثانیه)</label>
              <input
                type="number"
                min={3}
                max={120}
                dir="ltr"
                data-testid="drive-policy-debounce-input"
                value={policyDraft.debounceSeconds}
                onChange={(e) => setPolicyDraft((p) => ({ ...p, debounceSeconds: e.target.value }))}
                className="w-full bg-transparent text-xs font-black text-slate-900 dark:text-white outline-none"
              />
            </div>
          )}

          <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1">
            <label className="block text-[11px] font-bold text-slate-500">نام پوشه در گوگل درایو</label>
            <input
              type="text"
              dir="ltr"
              data-testid="drive-policy-folder-input"
              value={policyDraft.folderName}
              onChange={(e) => setPolicyDraft((p) => ({ ...p, folderName: e.target.value }))}
              className="w-full bg-transparent text-xs font-black text-slate-900 dark:text-white outline-none"
            />
          </div>

          <div className="sm:col-span-2 p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 space-y-1">
            <label className="block text-[11px] font-bold text-slate-500">
              ایمیل‌های مجاز مدیر برای اتصال گوگل درایو (با ویرگول جدا کنید)
            </label>
            <input
              type="text"
              dir="ltr"
              data-testid="drive-policy-emails-input"
              value={policyDraft.allowedManagerEmails}
              onChange={(e) => setPolicyDraft((p) => ({ ...p, allowedManagerEmails: e.target.value }))}
              className="w-full bg-transparent text-xs font-bold text-slate-900 dark:text-white outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <label className="p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between gap-2">
            <span className="text-[11px] font-black text-emerald-800 dark:text-emerald-300">
              قفل ضدحذف تغییرناپذیر (Append-Only)
            </span>
            <input type="checkbox" checked readOnly disabled className="w-4 h-4 accent-emerald-600" />
          </label>

          <label className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
              نسخه ایمنی خودکار پیش از بازیابی
            </span>
            <input
              type="checkbox"
              data-testid="drive-policy-prerestore-toggle"
              checked={policyDraft.preRestoreSafetySnapshot}
              onChange={(e) =>
                setPolicyDraft((p) => ({ ...p, preRestoreSafetySnapshot: e.target.checked }))
              }
              className="w-4 h-4 accent-sky-600"
            />
          </label>

          <label className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex items-center justify-between gap-2 cursor-pointer">
            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
              ذخیره گزارش ممیزی در فایل بکاپ
            </span>
            <input
              type="checkbox"
              checked={policyDraft.includeAuditLogInSnapshot}
              onChange={(e) =>
                setPolicyDraft((p) => ({ ...p, includeAuditLogInSnapshot: e.target.checked }))
              }
              className="w-4 h-4 accent-sky-600"
            />
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            data-testid="drive-policy-save-btn"
            className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 text-white text-xs font-bold"
          >
            ذخیره تنظیمات اختصاصی مدیر
          </button>
        </div>
      </form>

      {/* 3. Immutable Snapshots History */}
      <div className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <History className="w-4 h-4 text-sky-600" />
            نسخه‌های تغییرناپذیر ذخیره شده در گوگل درایو ({toPersianDigits(driveSnapshots.length)})
          </h4>
          {localSafetyCheckpoints.length > 0 && (
            <span className="text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
              {toPersianDigits(localSafetyCheckpoints.length)} نقطه ایمنی پیش‌ازبازیابی آماده
            </span>
          )}
        </div>

        {driveSnapshots.length === 0 ? (
          <p className="text-xs text-slate-500 py-3">
            هنوز اسنپ‌شاتی در این نشست بارگذاری نشده است. پس از اتصال با گوگل، دکمه «بکاپ فوری» یا «بروزرسانی تاریخچه درایو» را بزنید.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {driveSnapshots.map((snap) => (
              <div
                key={snap.id}
                data-testid={`drive-snapshot-row-${snap.id}`}
                className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="space-y-0.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span className="text-xs font-black text-slate-900 dark:text-white font-mono truncate" dir="ltr">
                      {snap.name}
                    </span>
                    <span className="px-2 py-0.5 rounded-md bg-sky-100 dark:bg-sky-900/40 text-sky-700 dark:text-sky-300 text-[10px] font-bold">
                      {snap.mode || 'SNAPSHOT'}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 flex flex-wrap items-center gap-2">
                    <span>{formatJalaliShort(snap.createdTime)}</span>
                    {snap.checksum && <span className="font-mono" dir="ltr">{snap.checksum}</span>}
                    {snap.patientCount !== undefined && (
                      <span>{toPersianDigits(snap.patientCount)} بیمار</span>
                    )}
                    {snap.treatmentCount !== undefined && (
                      <span>{toPersianDigits(snap.treatmentCount)} درمان</span>
                    )}
                  </p>
                </div>

                <button
                  type="button"
                  data-testid={`drive-restore-btn-${snap.id}`}
                  onClick={() => setConfirmRestoreTarget(snap)}
                  className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold"
                >
                  بررسی و بازیابی ایمن
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 4. Full Audit Trail */}
      <div
        data-testid="drive-audit-trail"
        className="bg-white dark:bg-slate-800 p-5 rounded-3xl border border-slate-100 dark:border-slate-700 space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-black text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Eye className="w-4 h-4 text-purple-600" />
            گزارش ممیزی غیرقابل‌حذف گوگل درایو ({toPersianDigits(filteredAuditLogs.length)})
          </h4>
          <div className="flex flex-wrap items-center gap-1.5">
            {(['ALL', 'SUCCESS', 'DENIED', 'ERROR'] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setAuditFilter(f)}
                className={cn(
                  'px-2.5 py-1 rounded-lg text-[11px] font-bold border',
                  auditFilter === f
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                    : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                )}
              >
                {f === 'ALL' ? 'همه' : f === 'SUCCESS' ? 'موفق' : f === 'DENIED' ? 'مسدودشده' : 'خطا'}
              </button>
            ))}
            <button
              type="button"
              data-testid="drive-audit-export-btn"
              onClick={handleExportAuditCsv}
              className="px-3 py-1 rounded-lg bg-purple-50 dark:bg-purple-900/30 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800 text-[11px] font-bold inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              خروجی ممیزی
            </button>
          </div>
        </div>

        {filteredAuditLogs.length === 0 ? (
          <p className="text-xs text-slate-500 py-2">هنوز رویداد ممیزی ثبت نشده است.</p>
        ) : (
          <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
            {filteredAuditLogs.map((log) => (
              <div
                key={log.id}
                className="p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-700 flex flex-wrap items-start justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {log.outcome === 'SUCCESS' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    ) : (
                      <XCircle className="w-3.5 h-3.5 text-rose-600" />
                    )}
                    <span className="font-black text-slate-900 dark:text-white">
                      {ACTION_LABELS[log.action] || log.action}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold">
                      {log.actorName} ({log.actorRole})
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">{log.details}</p>
                </div>
                <div className="text-left text-[10px] text-slate-400 space-y-0.5">
                  <p>{formatJalaliShort(log.timestamp)}</p>
                  {log.checksum && <p className="font-mono" dir="ltr">{log.checksum}</p>}
                </div>
              </div>
            ))}
          </div>
        )}

        {remoteDriveActivity.length > 0 && (
          <div className="pt-2 border-t border-slate-100 dark:border-slate-700">
            <p className="text-[11px] font-black text-slate-600 dark:text-slate-300 mb-1.5">
              فعالیت‌های مستقیم ثبت‌شده در Google Drive Activity API:
            </p>
            <div className="space-y-1 max-h-32 overflow-y-auto">
              {remoteDriveActivity.map((act, idx) => (
                <div key={`${act.timestamp}-${idx}`} className="text-[11px] text-slate-500 flex items-center justify-between gap-2">
                  <span className="truncate">{act.targetTitle} ({act.actionType})</span>
                  <span>{formatJalaliShort(act.timestamp)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Custom In-App Confirmation Modal for Restore (Zero window.confirm) */}
      {confirmRestoreTarget && (
        <div
          data-testid="drive-restore-confirm-modal"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          dir="rtl"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-3xl max-w-md w-full p-5 space-y-4 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center shrink-0">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-black text-sm text-slate-900 dark:text-white">
                  تأیید نهایی بازیابی ایمن از گوگل درایو
                </h3>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  پیش از بازیابی، امضای یکپارچگی بررسی و یک نسخه ایمنی از وضعیت فعلی ذخیره می‌شود تا هیچ داده‌ای از بین نرود.
                </p>
              </div>
            </div>

            <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 space-y-1 text-xs">
              <p className="font-mono font-bold text-slate-800 dark:text-slate-100 break-all" dir="ltr">
                {confirmRestoreTarget.name}
              </p>
              <p className="text-[11px] text-slate-500">
                تاریخ: {formatJalaliShort(confirmRestoreTarget.createdTime)}
              </p>
              {confirmRestoreTarget.checksum && (
                <p className="text-[11px] font-mono text-teal-600 dark:text-teal-400" dir="ltr">
                  {confirmRestoreTarget.checksum}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                data-testid="drive-restore-cancel-btn"
                disabled={restoring}
                onClick={() => setConfirmRestoreTarget(null)}
                className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold"
              >
                انصراف
              </button>
              <button
                type="button"
                data-testid="drive-restore-confirm-btn"
                disabled={restoring}
                onClick={handleConfirmRestore}
                className="px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold"
              >
                {restoring ? 'در حال راستی‌آزمایی و بازیابی...' : 'تأیید و بازیابی ایمن'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

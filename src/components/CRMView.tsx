import React, { useState, useMemo, useRef, useCallback } from 'react';
import { useAppStore } from '../store';
import { cn, toPersianDigits, toEnglishDigits, triggerHaptic } from '../utils';
import { toSmsHref } from '../utils/exportPrint';
import { formatJalaliShort, getPatientFinancialSummary } from '../utils/financeEngine';
import {
  MessageSquare,
  Send,
  Users,
  Smartphone,
  Plus,
  CheckCircle2,
  X,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { MarketingCampaign, Patient } from '../types';

const RECALL_THRESHOLD_MS = 180 * 86400000;

export function CRMView() {
  const {
    patients,
    campaigns,
    appointments,
    treatmentRecords,
    financeTransactions,
    cheques,
    installmentPlans,
    implantCases,
    addCampaign,
    markCampaignSent,
    canViewFinance,
    canManageAppointments,
  } = useAppStore();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(campaigns[0]?.id || null);
  const [recipientQuery, setRecipientQuery] = useState('');
  const creatingRef = useRef(false);

  const [form, setForm] = useState({
    title: '',
    audience: 'ALL' as MarketingCampaign['audience'],
    channel: 'SMS' as 'SMS' | 'SMART_GATEWAY',
    messageTemplate: 'سلام {name} عزیز، از کلینیک دندانپزشکی مینادنتال با شما تماس می‌گیریم. برای هماهنگی نوبت و یادآوری طرح درمان پاسخ دهید.',
  });

  const resolveAudience = useCallback(
    (audience: MarketingCampaign['audience']): Patient[] => {
      if (audience === 'ALL') return patients;
      if (audience === 'RECALL') {
        const cutoffMs = Date.now() - RECALL_THRESHOLD_MS;
        const latestVisitByPatient = new Map<string, number>();

        for (const tr of treatmentRecords) {
          const ts = new Date(tr.date).getTime();
          if (!Number.isNaN(ts)) {
            const prev = latestVisitByPatient.get(tr.patientId) || 0;
            if (ts > prev) latestVisitByPatient.set(tr.patientId, ts);
          }
        }
        for (const apt of appointments) {
          if (apt.status === 'CANCELLED') continue;
          const ts = new Date(apt.date).getTime();
          if (!Number.isNaN(ts)) {
            const prev = latestVisitByPatient.get(apt.patientId) || 0;
            if (ts > prev) latestVisitByPatient.set(apt.patientId, ts);
          }
        }

        return patients.filter((p) => {
          const lastVisit = latestVisitByPatient.get(p.id) || 0;
          return lastVisit === 0 || lastVisit <= cutoffMs;
        });
      }
      if (audience === 'DEBTORS') {
        if (!canViewFinance) return [];
        return patients.filter(
          (p) =>
            getPatientFinancialSummary(p.id, treatmentRecords, financeTransactions, cheques, installmentPlans)
              .remainingDebt > 0
        );
      }
      if (audience === 'OVERDUE_INSTALLMENTS') {
        if (!canViewFinance) return [];
        const ids = new Set(
          installmentPlans
            .filter((pl) => pl.items.some((i) => i.status !== 'PAID' && new Date(i.dueDate).getTime() <= Date.now()))
            .map((pl) => pl.patientId)
        );
        return patients.filter((p) => ids.has(p.id));
      }
      if (audience === 'IMPLANT_FOLLOWUP') {
        const ids = new Set(implantCases.filter((i) => i.stage !== 'COMPLETED').map((i) => i.patientId));
        return patients.filter((p) => ids.has(p.id));
      }
      return patients;
    },
    [patients, appointments, treatmentRecords, financeTransactions, cheques, installmentPlans, implantCases, canViewFinance]
  );

  const selectedCampaign = campaigns.find((c) => c.id === selectedCampaignId) || campaigns[0];
  const allRecipients = useMemo(
    () => (selectedCampaign ? resolveAudience(selectedCampaign.audience) : []),
    [selectedCampaign, resolveAudience]
  );

  const recipients = useMemo(() => {
    const q = toEnglishDigits(recipientQuery.trim().toLowerCase());
    if (!q) return allRecipients;
    return allRecipients.filter((p) =>
      toEnglishDigits(`${p.firstName} ${p.lastName} ${p.mobile} ${p.fileNumber}`.toLowerCase()).includes(q)
    );
  }, [allRecipients, recipientQuery]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManageAppointments) return;
    if ((form.audience === 'DEBTORS' || form.audience === 'OVERDUE_INSTALLMENTS') && !canViewFinance) return;
    if (creatingRef.current) return;
    if (!form.title.trim() || !form.messageTemplate.trim()) return;
    creatingRef.current = true;
    try {
      triggerHaptic('success');
      const targets = resolveAudience(form.audience);
      const created = await addCampaign({
        title: form.title.trim(),
        audience: form.audience,
        channel: form.channel === 'SMART_GATEWAY' ? 'SMS' : 'SMS',
        messageTemplate: form.messageTemplate.trim(),
        targetCount: targets.length,
        status: 'DRAFT',
      });
      setSelectedCampaignId(created.id);
      setIsAddOpen(false);
      setForm((p) => ({ ...p, title: '' }));
    } finally {
      creatingRef.current = false;
    }
  };

  const audienceLabel: Record<MarketingCampaign['audience'], string> = {
    ALL: 'همه بیماران',
    DEBTORS: 'بیماران بدهکار',
    IMPLANT_FOLLOWUP: 'بیماران ایمپلنت فعال',
    OVERDUE_INSTALLMENTS: 'دارندگان اقساط سررسید شده',
    RECALL: 'یادآوری چکاپ ۶ ماهه',
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-pink-100 dark:bg-pink-900/40 text-pink-600 dark:text-pink-300 flex items-center justify-center">
              <Sparkles className="w-5 h-5" />
            </div>
            سیستم پیام‌رسانی هوشمند و کمپین‌های کلینیک
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            مسیریاب پیامکی فوق هوشمند، قالب‌های پویای شخصی‌سازی‌شده و پیگیری خودکار بیماران
          </p>
        </div>
        {canManageAppointments && (
          <button
            type="button"
            onClick={() => setIsAddOpen(true)}
            className="bg-pink-600 hover:bg-pink-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-pink-600/20"
          >
            <Plus className="w-4 h-4" />
            کمپین پیامکی جدید
          </button>
        )}
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-3 gap-3">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Users className="w-3.5 h-3.5 text-teal-600" /> کل مخاطبین پرونده‌دار</span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{toPersianDigits(patients.length)}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-slate-500 flex items-center gap-1"><Send className="w-3.5 h-3.5 text-pink-600" /> کمپین‌های هوشمند</span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{toPersianDigits(campaigns.length)}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-emerald-600 flex items-center gap-1"><CheckCircle2 className="w-3.5 h-3.5" /> ارسال موفق</span>
          <p className="text-2xl font-black text-emerald-600 mt-1">{toPersianDigits(campaigns.filter((c) => c.status === 'SENT').length)}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Campaign List */}
        <div className="lg:col-span-5 space-y-2.5">
          {campaigns.map((cmp) => (
            <button
              key={cmp.id}
              type="button"
              onClick={() => setSelectedCampaignId(cmp.id)}
              className={cn(
                'w-full text-right p-4 rounded-2xl border transition-all space-y-1.5',
                selectedCampaign?.id === cmp.id
                  ? 'bg-pink-50/70 dark:bg-pink-900/20 border-pink-400 dark:border-pink-700'
                  : 'bg-white dark:bg-slate-800 border-slate-100 dark:border-slate-700'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-black text-sm text-slate-900 dark:text-white">{cmp.title}</h3>
                <span
                  className={cn(
                    'px-2 py-0.5 rounded-md text-[10px] font-bold',
                    cmp.status === 'SENT' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
                  )}
                >
                  {cmp.status === 'SENT' ? 'ارسال‌شده' : 'آماده ارسال هوشمند'}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                گروه هدف: {audienceLabel[cmp.audience]} • کانال: پیامک هوشمند ابری
              </p>
              {cmp.sentAt && <p className="text-[10px] text-slate-400">تاریخ ارسال: {formatJalaliShort(cmp.sentAt)}</p>}
            </button>
          ))}
        </div>

        {/* Live Audience Sender Panel */}
        <div className="lg:col-span-7 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700 p-4 space-y-4">
          {selectedCampaign ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700 pb-3">
                <div>
                  <h2 className="font-black text-sm text-slate-900 dark:text-white">{selectedCampaign.title}</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {toPersianDigits(allRecipients.length)} بیمار مطابق فیلتر «{audienceLabel[selectedCampaign.audience]}»
                  </p>
                </div>
                {selectedCampaign.status !== 'SENT' && canManageAppointments && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic('success');
                      markCampaignSent(selectedCampaign.id);
                    }}
                    className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-xs font-bold flex items-center gap-1"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    ارسال آنی گروهی هوشمند
                  </button>
                )}
              </div>
              {!canViewFinance && (selectedCampaign.audience === 'DEBTORS' || selectedCampaign.audience === 'OVERDUE_INSTALLMENTS') && (
                <div
                  data-testid="crm-finance-rbac-locked"
                  className="p-3 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-200"
                >
                  فهرست مخاطبین مالی (بدهکاران و اقساط معوق) تنها برای کاربران دارای مجوز مالی قابل مشاهده است.
                </div>
              )}

              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                {selectedCampaign.messageTemplate}
              </div>

              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  data-testid="crm-recipient-search"
                  value={recipientQuery}
                  onChange={(e) => setRecipientQuery(e.target.value)}
                  placeholder="جستجوی مخاطب با نام یا شماره موبایل..."
                  className="w-full pr-9 pl-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:border-pink-500"
                />
              </div>

              <div className="space-y-2 max-h-80 overflow-y-auto">
                {recipients.length === 0 ? (
                  <p className="text-xs text-slate-500 text-center py-6">بیماری در این گروه هدف یافت نشد.</p>
                ) : (
                  recipients.map((p) => {
                    const personalized = selectedCampaign.messageTemplate.replace(
                      /\{name\}/g,
                      `${p.firstName} ${p.lastName}`
                    );
                    return (
                      <div
                        key={p.id}
                        className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold text-xs text-slate-900 dark:text-white">{p.firstName} {p.lastName}</p>
                          <p className="text-[11px] text-slate-500 font-mono" dir="ltr">{toPersianDigits(p.mobile)}</p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <a
                            href={toSmsHref(p.mobile, personalized)}
                            className="px-3 py-2 rounded-xl bg-pink-50 dark:bg-pink-900/30 text-pink-700 dark:text-pink-300 text-xs font-bold flex items-center gap-1 shadow-sm"
                          >
                            <Smartphone className="w-4 h-4" /> ارسال پیام هوشمند
                          </a>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500 text-center py-10">یک کمپین انتخاب کنید یا کمپین جدید بسازید.</p>
          )}
        </div>
      </div>

      {/* Add Campaign Modal */}
      {isAddOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsAddOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-base">ساخت کمپین پیامک هوشمند</h3>
              <button type="button" onClick={() => setIsAddOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreate} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3">
              <input
                required
                placeholder="عنوان کمپین هوشمند"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={form.audience}
                  onChange={(e) => setForm((p) => ({ ...p, audience: e.target.value as MarketingCampaign['audience'] }))}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  <option value="ALL">همه بیماران</option>
                  {canViewFinance && <option value="DEBTORS">بیماران بدهکار</option>}
                  {canViewFinance && <option value="OVERDUE_INSTALLMENTS">اقساط سررسید شده</option>}
                  <option value="IMPLANT_FOLLOWUP">پیگیری ایمپلنت</option>
                  <option value="RECALL">چکاپ ۶ ماهه</option>
                </select>
                <select
                  disabled
                  value="SMS"
                  className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold opacity-75"
                >
                  <option value="SMS">پیامک هوشمند (SMS Hub)</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] text-slate-500">متن پیام (از {'{name}'} برای درج خودکار نام بیمار استفاده کنید)</label>
                <textarea
                  required
                  rows={4}
                  value={form.messageTemplate}
                  onChange={(e) => setForm((p) => ({ ...p, messageTemplate: e.target.value }))}
                  className="w-full mt-1 p-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <button type="submit" className="w-full py-3 rounded-xl bg-pink-600 hover:bg-pink-700 text-white font-bold text-sm">
                ذخیره و آماده‌سازی ارسال هوشمند
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

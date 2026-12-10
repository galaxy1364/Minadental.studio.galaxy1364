import React, { useState, useMemo, useRef } from 'react';
import {
  Sparkles,
  Send,
  Bot,
  User,
  Loader2,
  LogIn,
  AlertCircle,
  ShieldCheck,
  BellPlus,
  CheckCircle2,
  X,
  Lock,
} from 'lucide-react';
import { useAppStore } from '../store';
import { auth, authFetch } from '../lib/firebase';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { getPatientFinancialSummary } from '../utils/financeEngine';
import { isSameDay } from 'date-fns-jalali';

interface ChatMessage {
  id: string;
  role: 'assistant' | 'user';
  text: string;
}

interface PendingActionDraft {
  kind: 'REMINDER';
  title: string;
  description: string;
  category: 'CHEQUE' | 'INSTALLMENT' | 'DEBT' | 'APPOINTMENT' | 'FOLLOW_UP' | 'OTHER';
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  dueDate: string;
}

const QUICK_PROMPTS = [
  'خلاصه وضعیت مالی، چک‌ها و اقساط معوقه امروز را تحلیل کن',
  'یک متن مؤدبانه یادآوری قسط معوقه برای ارسال در واتس‌اپ بنویس',
  'موارد فوری کلینیک (لابراتوار تأخیردار و کمبود انبار) چیست؟',
  'پیشنهاد افزایش بهره‌وری نوبت‌دهی و تسویه بیماران بدهکار بده',
];

export default function AIAssistant() {
  const {
    patients,
    appointments,
    cheques,
    installmentPlans,
    labOrders,
    inventoryItems,
    financeTransactions,
    treatmentRecords,
    canManageAppointments,
    addCustomReminder,
    loginWithGoogleAccount,
  } = useAppStore();

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'سلام! من دستیار هوشمند مینادنتال هستم و به آمار تجمیعی لحظه‌ای کلینیک (چک‌ها، اقساط، کارکرد پزشکان، لابراتوار و انبار) دسترسی دارم. هر پیشنهادی که تولید شود تنها پس از بررسی و تأیید صریح شما ثبت خواهد شد.',
    },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [pendingDraft, setPendingDraft] = useState<PendingActionDraft | null>(null);
  const [confirmSuccessMsg, setConfirmSuccessMsg] = useState<string | null>(null);
  const [isConfirming, setIsConfirming] = useState(false);
  const confirmLockRef = useRef(false);

  const clinicContext = useMemo(() => {
    const today = new Date();
    const todayAppointmentsCount = appointments.filter(
      (a) => a.status !== 'CANCELLED' && isSameDay(new Date(a.date), today)
    ).length;
    const pendingCheques = cheques.filter((c) => c.chequeKind === 'CLEARING' && c.status === 'PENDING');
    const overdueInstallmentsCount = installmentPlans.reduce(
      (sum, pl) =>
        sum + pl.items.filter((i) => i.status !== 'PAID' && new Date(i.dueDate).getTime() < Date.now()).length,
      0
    );
    const delayedLabsCount = labOrders.filter(
      (l) => l.status === 'DELAYED' || (l.status === 'SENT' && new Date(l.expectedDate).getTime() < Date.now())
    ).length;
    const lowStockCount = inventoryItems.filter((i) => i.stock <= i.minStock).length;
    const totalRevenue = financeTransactions
      .filter((t) => t.type === 'PAYMENT' && t.status === 'COMPLETED')
      .reduce((s, t) => s + t.amount, 0);
    const totalDoctorShare = treatmentRecords.reduce((s, t) => s + t.calculatedDoctorShare, 0);
    const debtors = patients
      .map((p) => ({
        code: p.fileNumber,
        debt: getPatientFinancialSummary(p.id, treatmentRecords, financeTransactions, cheques, installmentPlans)
          .remainingDebt,
      }))
      .filter((d) => d.debt > 0)
      .slice(0, 6)
      .map((d) => `پرونده ${d.code}: ${d.debt.toLocaleString('en-US')} تومان`)
      .join(' | ');

    return {
      patientsCount: patients.length,
      todayAppointmentsCount,
      pendingChequesCount: pendingCheques.length,
      pendingChequesAmount: pendingCheques.reduce((s, c) => s + c.amount, 0),
      overdueInstallmentsCount,
      delayedLabsCount,
      lowStockCount,
      totalRevenue,
      totalDoctorShare,
      activeDebtorsSummary: debtors,
    };
  }, [
    patients,
    appointments,
    cheques,
    installmentPlans,
    labOrders,
    inventoryItems,
    financeTransactions,
    treatmentRecords,
  ]);

  const openReminderDraft = (title: string, description: string, category: PendingActionDraft['category'] = 'FOLLOW_UP') => {
    triggerHaptic('light');
    setConfirmSuccessMsg(null);
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
    setPendingDraft({
      kind: 'REMINDER',
      title,
      description,
      category,
      priority: 'HIGH',
      dueDate: tomorrow,
    });
  };

  const handleConfirmDraft = async () => {
    if (!pendingDraft || !canManageAppointments || confirmLockRef.current) return;
    if (!pendingDraft.title.trim()) return;
    confirmLockRef.current = true;
    setIsConfirming(true);
    try {
      await addCustomReminder({
        title: pendingDraft.title.trim(),
        description: pendingDraft.description.trim() || undefined,
        category: pendingDraft.category,
        priority: pendingDraft.priority,
        dueDate: new Date(pendingDraft.dueDate).toISOString(),
        daysBefore: 1,
      });
      triggerHaptic('success');
      setPendingDraft(null);
      setConfirmSuccessMsg('پیشنهاد هوشمند با تأیید صریح شما در بخش یادآوری‌ها ثبت شد.');
    } finally {
      confirmLockRef.current = false;
      setIsConfirming(false);
    }
  };

  const sendMessage = async (promptText: string) => {
    const clean = promptText.trim();
    if (!clean || loading) return;

    setErrorMsg(null);
    if (!auth.currentUser) {
      setErrorMsg('برای استفاده از دستیار هوشمند ابری، ابتدا با حساب گوگل وارد شوید.');
      return;
    }

    const userMsg: ChatMessage = { id: String(Date.now()), role: 'user', text: clean };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setLoading(true);

    try {
      const res = await authFetch('/api/ai/chat', {
        method: 'POST',
        body: JSON.stringify({ prompt: clean, context: clinicContext }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'خطا در ارتباط با سرویس هوش مصنوعی');
      }
      setMessages((prev) => [
        ...prev,
        { id: `${Date.now()}-ai`, role: 'assistant', text: data.reply || 'پاسخی دریافت نشد.' },
      ]);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'خطا در پردازش درخواست هوش مصنوعی';
      setErrorMsg(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex flex-col h-[calc(100dvh-9rem)] max-w-4xl mx-auto px-3 sm:px-6 pt-2 pb-4 gap-3" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-violet-500 to-fuchsia-600 text-white flex items-center justify-center shadow">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-black text-base text-slate-900 dark:text-white">دستیار هوشمند مینادنتال</h1>
            <p className="text-[11px] text-slate-500">
              آمار تجمیعی مجاز: {toPersianDigits(clinicContext.patientsCount)} بیمار • {toPersianDigits(clinicContext.pendingChequesCount)} چک در انتظار • {toPersianDigits(clinicContext.lowStockCount)} کسری انبار
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-testid="ai-prepare-reminder-draft"
            onClick={() =>
              openReminderDraft(
                `پیگیری موارد فوری کلینیک (${toPersianDigits(clinicContext.overdueInstallmentsCount)} قسط معوق، ${toPersianDigits(clinicContext.delayedLabsCount)} لابراتوار)`,
                `پیش‌نویس پیشنهادی بر اساس آمار لحظه‌ای: ${toPersianDigits(clinicContext.pendingChequesCount)} چک در انتظار، ${toPersianDigits(clinicContext.lowStockCount)} قلم کسری انبار.`,
                clinicContext.overdueInstallmentsCount > 0 ? 'INSTALLMENT' : 'FOLLOW_UP'
              )
            }
            className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 dark:bg-amber-900/30 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800 text-xs font-bold flex items-center gap-1.5"
          >
            <BellPlus className="w-3.5 h-3.5" />
            پیش‌نویس یادآوری فوری
          </button>

          {!auth.currentUser && (
            <button
              onClick={() => loginWithGoogleAccount()}
              className="px-3.5 py-2 rounded-xl bg-violet-600 hover:bg-violet-700 text-white text-xs font-bold flex items-center gap-1.5"
            >
              <LogIn className="w-3.5 h-3.5" />
              ورود با گوگل برای فعال‌سازی AI
            </button>
          )}
        </div>
      </div>

      {/* Explicit Data Source & Confirmation Boundary Disclosure (Rule 20) */}
      <div
        data-testid="ai-data-boundary-banner"
        className="px-3.5 py-2.5 rounded-2xl bg-emerald-50/80 dark:bg-emerald-900/20 border border-emerald-200 dark:border-emerald-800/60 flex items-start gap-2.5 text-[11px] text-emerald-900 dark:text-emerald-200 shrink-0"
      >
        <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          <strong className="font-black">مرز شفاف پیشنهاد و اقدام قطعی:</strong>{' '}
          دستیار هوشمند تنها به آمار تجمیعی مجاز (بدون کد ملی، شماره تماس یا یادداشت پزشکی) دسترسی خواندنی دارد و هیچ پرونده، درمان یا سند مالی را خودکار تغییر نمی‌دهد؛ هر اقدام پیشنهادی فقط پس از بررسی و تأیید کاربر مجاز ثبت می‌شود.
        </p>
      </div>

      {confirmSuccessMsg && (
        <div className="p-3 rounded-2xl bg-teal-50 dark:bg-teal-900/20 border border-teal-200 dark:border-teal-800 text-xs font-bold text-teal-800 dark:text-teal-200 flex items-center justify-between gap-2 shrink-0">
          <span className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {confirmSuccessMsg}
          </span>
          <button onClick={() => setConfirmSuccessMsg(null)} className="p-1 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/50">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Explicit Confirmation Panel before writing any AI-suggested action */}
      {pendingDraft && (
        <div
          data-testid="ai-confirmation-panel"
          className="p-4 rounded-2xl bg-amber-50/90 dark:bg-slate-800 border-2 border-amber-300 dark:border-amber-700 space-y-3 shrink-0 shadow-sm"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-black text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
              <BellPlus className="w-4 h-4" />
              پیش‌نویس پیشنهادی در انتظار تأیید صریح شما (هنوز ثبت نشده است)
            </h2>
            <button
              type="button"
              onClick={() => setPendingDraft(null)}
              className="p-1 rounded-lg bg-white/70 dark:bg-slate-700 text-slate-500"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              value={pendingDraft.title}
              onChange={(e) => setPendingDraft((d) => (d ? { ...d, title: e.target.value } : d))}
              className="sm:col-span-2 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-xs font-bold"
              placeholder="عنوان یادآوری"
            />
            <input
              type="date"
              dir="ltr"
              value={pendingDraft.dueDate}
              onChange={(e) => setPendingDraft((d) => (d ? { ...d, dueDate: e.target.value } : d))}
              className="px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-xs font-mono"
            />
          </div>
          <textarea
            rows={2}
            value={pendingDraft.description}
            onChange={(e) => setPendingDraft((d) => (d ? { ...d, description: e.target.value } : d))}
            className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-amber-200 dark:border-slate-700 text-xs"
            placeholder="توضیحات یادآوری"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            {!canManageAppointments ? (
              <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <Lock className="w-3.5 h-3.5" />
                نقش فعلی مجوز ثبت اقدام عملیاتی ندارد.
              </span>
            ) : (
              <span className="text-[11px] text-amber-800 dark:text-amber-300">
                با کلیک روی «تأیید و ثبت نهایی»، این مورد در فهرست یادآوری‌های کلینیک ذخیره می‌شود.
              </span>
            )}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setPendingDraft(null)}
                className="px-3 py-1.5 rounded-xl bg-white dark:bg-slate-700 text-slate-600 dark:text-slate-200 text-xs font-bold border border-slate-200 dark:border-slate-600"
              >
                انصراف
              </button>
              <button
                type="button"
                data-testid="ai-confirm-draft-btn"
                disabled={!canManageAppointments || isConfirming || !pendingDraft.title.trim()}
                onClick={handleConfirmDraft}
                className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {isConfirming ? 'در حال ثبت...' : 'تأیید و ثبت نهایی'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quick Prompts */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1 shrink-0">
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            onClick={() => sendMessage(q)}
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-violet-50 dark:bg-violet-900/30 text-violet-700 dark:text-violet-300 border border-violet-200 dark:border-violet-800 text-xs font-bold whitespace-nowrap hover:bg-violet-100"
          >
            {q}
          </button>
        ))}
      </div>

      {errorMsg && (
        <div className="p-3 rounded-2xl bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 text-xs font-bold text-red-700 dark:text-red-300 flex items-center gap-2 shrink-0">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto space-y-3 p-3 bg-white dark:bg-slate-800 rounded-3xl border border-slate-100 dark:border-slate-700">
        {messages.map((m) => (
          <div
            key={m.id}
            className={cn('flex items-start gap-2.5', m.role === 'user' ? 'flex-row-reverse' : 'flex-row')}
          >
            <div
              className={cn(
                'w-8 h-8 rounded-xl flex items-center justify-center shrink-0',
                m.role === 'assistant'
                  ? 'bg-violet-100 dark:bg-violet-900/40 text-violet-600 dark:text-violet-300'
                  : 'bg-teal-600 text-white'
              )}
            >
              {m.role === 'assistant' ? <Bot className="w-4 h-4" /> : <User className="w-4 h-4" />}
            </div>
            <div className="max-w-[82%] space-y-1.5">
              <div
                className={cn(
                  'p-3.5 rounded-2xl text-sm leading-relaxed whitespace-pre-wrap',
                  m.role === 'assistant'
                    ? 'bg-slate-50 dark:bg-slate-900 text-slate-800 dark:text-slate-100'
                    : 'bg-teal-600 text-white'
                )}
              >
                {m.text}
              </div>
              {m.role === 'assistant' && m.id !== 'welcome' && (
                <button
                  type="button"
                  onClick={() => openReminderDraft('پیگیری پیشنهاد دستیار هوشمند', m.text.slice(0, 300), 'FOLLOW_UP')}
                  className="text-[11px] font-bold text-violet-600 dark:text-violet-400 hover:underline flex items-center gap-1 px-1"
                >
                  <BellPlus className="w-3 h-3" />
                  تبدیل به پیش‌نویس یادآوری (نیازمند تأیید)
                </button>
              )}
            </div>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 text-xs text-violet-600 font-bold px-2">
            <Loader2 className="w-4 h-4 animate-spin" />
            در حال تحلیل داده‌های کلینیک و تولید پاسخ...
          </div>
        )}
      </div>

      {/* Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          sendMessage(input);
        }}
        className="flex items-center gap-2 shrink-0"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="سؤال مدیریتی، مالی یا متن یادآوری خود را بنویسید..."
          className="flex-1 px-4 py-3 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm outline-none focus:ring-2 focus:ring-violet-500"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          className="px-4 py-3 rounded-2xl bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white font-bold flex items-center gap-1.5"
        >
          <Send className="w-4 h-4" />
        </button>
      </form>
    </div>
  );
}

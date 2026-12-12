import {
  Appointment,
  ChequeRecord,
  CustomReminder,
  DoctorPayout,
  DoctorProfile,
  DoctorShareModel,
  DoctorTierRule,
  FinanceTransaction,
  ImplantLifecycle,
  InstallmentPlan,
  InventoryItem,
  LabOrder,
  Patient,
  PersonalFinanceItem,
  ReminderSettings,
  TreatmentRecord,
} from '../types';
import { differenceInCalendarDays, format, isSameDay, startOfDay } from 'date-fns-jalali';
import { toEnglishDigits, toPersianDigits } from '../utils';

export const DEFAULT_DOCTOR_CATEGORY_RATES: Record<TreatmentRecord['category'], number> = {
  GENERAL: 45,
  RESTORATION: 50,
  ENDO: 50,
  IMPLANT: 45,
  PROSTHESIS: 40,
  SURGERY: 55,
};

export const DEFAULT_DOCTOR_TIERED_RATES: DoctorTierRule[] = [
  { upTo: 50_000_000, percent: 45 },
  { upTo: 120_000_000, percent: 50 },
  { upTo: null, percent: 55 },
];

export const MAX_SAFE_MONEY_TOMAN = 9_999_999_999_999;

/**
 * Safely coerces any numeric/unknown input to a finite non-negative integer in Toman.
 * Prevents NaN, Infinity, -Infinity, and IEEE-754 decimal leakage.
 */
export function safeMoneyInt(val: unknown): number {
  const num = typeof val === 'string' ? parseNumericInput(val) : Number(val);
  if (!Number.isFinite(num) || num <= 0) return 0;
  return Math.min(MAX_SAFE_MONEY_TOMAN, Math.round(num));
}

/**
 * Distributes an integer Toman amount across `count` items without losing or creating a single Toman.
 * Guarantees sum(result) === safeMoneyInt(totalAmount).
 */
export function allocateExactAmountAcrossItems(totalAmount: number, count: number): number[] {
  const safeCount = Math.max(1, Math.min(500, Math.round(Number.isFinite(count) ? count : 1)));
  const safeTotal = safeMoneyInt(totalAmount);
  const base = Math.floor(safeTotal / safeCount);
  const remainder = safeTotal - base * safeCount;
  return Array.from({ length: safeCount }, (_, idx) => (idx < remainder ? base + 1 : base));
}

export function getMonthlyDoctorProductionBefore(
  records: TreatmentRecord[],
  doctorId: string,
  referenceDateIso: string,
  excludeRecordId?: string
): number {
  const refDate = new Date(referenceDateIso);
  if (Number.isNaN(refDate.getTime()) || !doctorId) return 0;
  let refMonthKey = '';
  try {
    refMonthKey = format(refDate, 'yyyy-MM');
  } catch {
    return 0;
  }
  const refTs = refDate.getTime();

  return records.reduce((sum, rec) => {
    if (rec.doctorId !== doctorId) return sum;
    if (excludeRecordId && rec.id === excludeRecordId) return sum;
    const d = new Date(rec.date);
    if (Number.isNaN(d.getTime())) return sum;
    try {
      if (format(d, 'yyyy-MM') !== refMonthKey) return sum;
    } catch {
      return sum;
    }
    if (d.getTime() > refTs) return sum;
    return sum + safeMoneyInt(rec.fee);
  }, 0);
}

/**
 * Computes a doctor's share strictly from clinical production (کارکرد),
 * completely independent of patient payments or patient debt to the clinic.
 */
export function calculateDoctorShare(
  fee: number,
  labCost: number,
  doctor: DoctorProfile,
  overrideModel?: DoctorShareModel,
  fixedDoctorFee?: number,
  context?: {
    category?: TreatmentRecord['category'];
    monthlyProductionBefore?: number;
    discount?: number;
    shareOnDiscountedFee?: boolean;
  }
): number {
  const rawFee = safeMoneyInt(fee);
  const safeDiscount = context?.shareOnDiscountedFee
    ? Math.min(rawFee, safeMoneyInt(context.discount))
    : 0;
  const safeFee = Math.max(0, rawFee - safeDiscount);
  const safeLab = safeMoneyInt(labCost);
  const model = overrideModel || doctor.shareModel;

  if (model === 'FIXED_PER_PROCEDURE') {
    return safeMoneyInt(fixedDoctorFee ?? doctor.defaultFixedFee ?? 0);
  }

  if (model === 'NET_AFTER_LAB_HALF') {
    const netBase = Math.max(0, safeFee - safeLab);
    const rawPct = Number(doctor.sharePercent);
    const pct =
      Number.isFinite(rawPct) && rawPct > 0 ? Math.max(0, Math.min(100, rawPct)) : 50;
    return Math.round((netBase * pct) / 100);
  }

  if (model === 'CATEGORY_PERCENTAGE') {
    const category = context?.category || 'GENERAL';
    const rawPct = Number(
      doctor.categoryRates?.[category] ??
        DEFAULT_DOCTOR_CATEGORY_RATES[category] ??
        doctor.sharePercent ??
        50
    );
    const pct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 50;
    const base = doctor.deductLabCost ? Math.max(0, safeFee - safeLab) : safeFee;
    return Math.round((base * pct) / 100);
  }

  if (model === 'HYBRID_FIXED_PLUS_PERCENT') {
    const base = doctor.deductLabCost ? Math.max(0, safeFee - safeLab) : safeFee;
    if (base <= 0) return 0;
    const fixedFloor = Math.min(base, safeMoneyInt(doctor.hybridBaseFee));
    const excess = Math.max(0, base - fixedFloor);
    const rawPct = Number(doctor.sharePercent);
    const pct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 0;
    return Math.round(fixedFloor + (excess * pct) / 100);
  }

  if (model === 'TIERED_PROGRESSIVE') {
    let remainingBase = doctor.deductLabCost ? Math.max(0, safeFee - safeLab) : safeFee;
    if (remainingBase <= 0) return 0;

    const rawTiers =
      doctor.tieredRates && doctor.tieredRates.length > 0
        ? doctor.tieredRates
        : DEFAULT_DOCTOR_TIERED_RATES;
    const sortedTiers = [...rawTiers].sort((a, b) => {
      if (a.upTo == null && b.upTo == null) return 0;
      if (a.upTo == null) return 1;
      if (b.upTo == null) return -1;
      const aCap = Number.isFinite(a.upTo) ? a.upTo : Number.MAX_SAFE_INTEGER;
      const bCap = Number.isFinite(b.upTo) ? b.upTo : Number.MAX_SAFE_INTEGER;
      return aCap - bCap;
    });

    let cursor = safeMoneyInt(context?.monthlyProductionBefore);
    let share = 0;

    for (const tier of sortedTiers) {
      if (remainingBase <= 0) break;
      const rawPct = Number(tier.percent);
      const pct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 0;
      if (tier.upTo == null) {
        share += (remainingBase * pct) / 100;
        remainingBase = 0;
        break;
      }
      const cap = safeMoneyInt(tier.upTo);
      if (cursor >= cap) continue;
      const room = cap - cursor;
      const slice = Math.min(remainingBase, room);
      share += (slice * pct) / 100;
      cursor += slice;
      remainingBase -= slice;
    }

    if (remainingBase > 0 && sortedTiers.length > 0) {
      const rawLast = Number(sortedTiers[sortedTiers.length - 1].percent);
      const lastPct = Number.isFinite(rawLast) ? Math.max(0, Math.min(100, rawLast)) : 0;
      share += (remainingBase * lastPct) / 100;
    }

    return Math.round(share);
  }

  // PERCENTAGE model
  const base = doctor.deductLabCost ? Math.max(0, safeFee - safeLab) : safeFee;
  const rawPct = Number(doctor.sharePercent);
  const pct = Number.isFinite(rawPct) ? Math.max(0, Math.min(100, rawPct)) : 0;
  return Math.round((base * pct) / 100);
}

export interface BatchTreatmentBreakdownItem {
  index: number;
  fee: number;
  discount: number;
  labCost: number;
  netPatientCharge: number;
  doctorShare: number;
}

export interface BatchTreatmentSummary {
  items: BatchTreatmentBreakdownItem[];
  totalFee: number;
  totalDiscount: number;
  totalLabCost: number;
  totalNetPatientCharge: number;
  totalDoctorShare: number;
}

/**
 * Computes an exact, zero-drift integer breakdown for multi-tooth batch treatment entry.
 * - `PER_TOOTH`: entered fee is applied per tooth; discount & lab cost are distributed across teeth.
 * - `SPLIT_TOTAL`: entered fee is the total package fee and is cleanly split across teeth (sum === total).
 */
export function calculateBatchTreatmentTotals(params: {
  toothCount: number;
  feeInput: number;
  pricingMode: 'PER_TOOTH' | 'SPLIT_TOTAL';
  totalDiscountInput: number;
  totalLabCostInput: number;
  doctor: DoctorProfile | null;
  category: TreatmentRecord['category'];
  monthlyProductionBefore: number;
  shareOnDiscountedFee?: boolean;
}): BatchTreatmentSummary {
  const count = Math.max(1, Math.min(32, Math.round(Number.isFinite(params.toothCount) ? params.toothCount : 1)));
  const rawFee = safeMoneyInt(params.feeInput);
  const totalFee = params.pricingMode === 'PER_TOOTH' ? rawFee * count : rawFee;
  const fees =
    params.pricingMode === 'PER_TOOTH'
      ? Array.from({ length: count }, () => rawFee)
      : allocateExactAmountAcrossItems(totalFee, count);

  const clampedDiscount = Math.min(totalFee, safeMoneyInt(params.totalDiscountInput));
  const discounts = allocateExactAmountAcrossItems(clampedDiscount, count).map((d, i) =>
    Math.min(fees[i], d)
  );
  const labCosts = allocateExactAmountAcrossItems(safeMoneyInt(params.totalLabCostInput), count);

  let runningProduction = safeMoneyInt(params.monthlyProductionBefore);
  const items: BatchTreatmentBreakdownItem[] = [];
  let totalDoctorShare = 0;
  let totalNetPatientCharge = 0;
  let actualTotalDiscount = 0;
  let actualTotalLabCost = 0;

  for (let i = 0; i < count; i++) {
    const fee = fees[i];
    const discount = discounts[i];
    const labCost = labCosts[i];
    const netPatientCharge = Math.max(0, fee - discount);
    const doctorShare = params.doctor
      ? calculateDoctorShare(fee, labCost, params.doctor, undefined, undefined, {
          category: params.category,
          monthlyProductionBefore: runningProduction,
          discount,
          shareOnDiscountedFee: params.shareOnDiscountedFee,
        })
      : 0;
    runningProduction += fee;
    totalDoctorShare += doctorShare;
    totalNetPatientCharge += netPatientCharge;
    actualTotalDiscount += discount;
    actualTotalLabCost += labCost;

    items.push({
      index: i,
      fee,
      discount,
      labCost,
      netPatientCharge,
      doctorShare,
    });
  }

  return {
    items,
    totalFee,
    totalDiscount: actualTotalDiscount,
    totalLabCost: actualTotalLabCost,
    totalNetPatientCharge,
    totalDoctorShare,
  };
}

export interface SplitPaymentValidationResult {
  valid: boolean;
  error: string | null;
  totalAmount: number;
  primaryAmount: number;
  secondaryAmount: number;
  remainingDebtAfter: number;
  overpaymentAmount: number;
}

export function validateSplitPayment(params: {
  primaryAmount: number;
  primaryMethod: 'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE';
  enableSplit: boolean;
  secondaryAmount: number;
  secondaryMethod: 'CASH' | 'CARD' | 'TRANSFER';
  currentRemainingDebt: number;
}): SplitPaymentValidationResult {
  const primary = safeMoneyInt(params.primaryAmount);
  const secondary = params.enableSplit ? safeMoneyInt(params.secondaryAmount) : 0;
  const currentDebt = safeMoneyInt(params.currentRemainingDebt);

  if (primary <= 0) {
    return {
      valid: false,
      error: 'مبلغ اصلی دریافتی باید بزرگ‌تر از صفر باشد.',
      totalAmount: 0,
      primaryAmount: 0,
      secondaryAmount: 0,
      remainingDebtAfter: currentDebt,
      overpaymentAmount: 0,
    };
  }
  if (params.enableSplit && secondary <= 0) {
    return {
      valid: false,
      error: 'در پرداخت ترکیبی، مبلغ بخش دوم نیز باید بزرگ‌تر از صفر باشد.',
      totalAmount: primary,
      primaryAmount: primary,
      secondaryAmount: 0,
      remainingDebtAfter: Math.max(0, currentDebt - primary),
      overpaymentAmount: Math.max(0, primary - currentDebt),
    };
  }
  if (params.enableSplit && params.primaryMethod === 'CHEQUE') {
    return {
      valid: false,
      error: 'پرداخت ترکیبی فقط برای روش‌های نقدی، کارت‌خوان و کارت‌به‌کارت پشتیبانی می‌شود.',
      totalAmount: primary,
      primaryAmount: primary,
      secondaryAmount: 0,
      remainingDebtAfter: currentDebt,
      overpaymentAmount: 0,
    };
  }
  if (params.enableSplit && params.primaryMethod === params.secondaryMethod) {
    return {
      valid: false,
      error: 'برای پرداخت ترکیبی دو روش پرداخت متفاوت انتخاب کنید.',
      totalAmount: primary + secondary,
      primaryAmount: primary,
      secondaryAmount: secondary,
      remainingDebtAfter: Math.max(0, currentDebt - (primary + secondary)),
      overpaymentAmount: Math.max(0, primary + secondary - currentDebt),
    };
  }

  const total = primary + secondary;
  const effectiveImmediateSettlement = params.primaryMethod === 'CHEQUE' ? 0 : total;
  const remainingDebtAfter = Math.max(0, currentDebt - effectiveImmediateSettlement);
  const overpaymentAmount = Math.max(0, effectiveImmediateSettlement - currentDebt);

  return {
    valid: true,
    error: null,
    totalAmount: total,
    primaryAmount: primary,
    secondaryAmount: secondary,
    remainingDebtAfter,
    overpaymentAmount,
  };
}

export function getShareModelLabel(model: DoctorShareModel, percent?: number, deductLab?: boolean): string {
  switch (model) {
    case 'NET_AFTER_LAB_HALF':
      return `(${toPersianDigits(percent ?? 50)}٪ پس از کسر لابراتوار)`;
    case 'PERCENTAGE':
      return `${toPersianDigits(percent ?? 40)}٪ کارکرد ${deductLab ? '(با کسر لابراتوار)' : '(بدون کسر لابراتوار)'}`;
    case 'FIXED_PER_PROCEDURE':
      return 'دستمزد ثابت هر درمان/جراحی';
    case 'CATEGORY_PERCENTAGE':
      return `هوشمند بر اساس نوع درمان ${deductLab !== false ? '(با کسر لابراتوار)' : '(بدون کسر لابراتوار)'}`;
    case 'HYBRID_FIXED_PLUS_PERCENT':
      return `ترکیبی (کف ثابت + ${toPersianDigits(percent ?? 45)}٪ مازاد خالص)`;
    case 'TIERED_PROGRESSIVE':
      return `پلکانی تشویقی ماهانه ${deductLab !== false ? '(با کسر لابراتوار)' : '(ناخالص)'}`;
  }
}

export interface PatientFinancialSummary {
  totalBilled: number;
  totalPaid: number;
  remainingDebt: number;
  pendingClearingCheques: number;
  heldGuaranteeCheques: number;
  activeInstallmentsRemaining: number;
}

export function getPatientFinancialSummary(
  patientId: string,
  treatmentRecords: TreatmentRecord[],
  transactions: FinanceTransaction[],
  cheques: ChequeRecord[],
  installmentPlans: InstallmentPlan[]
): PatientFinancialSummary {
  const patientTreatments = treatmentRecords.filter((t) => t.patientId === patientId);
  const patientTx = transactions.filter((t) => t.patientId === patientId);
  const patientCheques = cheques.filter((c) => c.patientId === patientId);
  const patientPlans = installmentPlans.filter((p) => p.patientId === patientId);

  const treatmentsSum = patientTreatments.reduce((sum, t) => {
    const safeFee = safeMoneyInt(t.fee);
    const safeDiscount = Math.min(safeFee, safeMoneyInt(t.discount));
    return sum + Math.max(0, safeFee - safeDiscount);
  }, 0);
  const standaloneDebts = patientTx
    .filter((t) => t.type === 'DEBT' && !t.treatmentId)
    .reduce((sum, t) => sum + safeMoneyInt(t.amount), 0);
  const totalBilled = treatmentsSum + standaloneDebts;

  const totalPaid = patientTx
    .filter((t) => t.type === 'PAYMENT' && t.status === 'COMPLETED')
    .reduce((sum, t) => sum + safeMoneyInt(t.amount), 0);

  const pendingClearingCheques = patientCheques
    .filter((c) => c.chequeKind === 'CLEARING' && c.status === 'PENDING')
    .reduce((sum, c) => sum + safeMoneyInt(c.amount), 0);

  const heldGuaranteeCheques = patientCheques
    .filter((c) => c.chequeKind === 'GUARANTEE' && c.status === 'HELD')
    .reduce((sum, c) => sum + safeMoneyInt(c.amount), 0);

  const activeInstallmentsRemaining = patientPlans
    .filter((p) => p.status === 'ACTIVE')
    .reduce(
      (sum, plan) =>
        sum +
        plan.items
          .filter((item) => item.status !== 'PAID')
          .reduce((acc, item) => acc + safeMoneyInt(item.amount), 0),
      0
    );

  const remainingDebt = Math.max(0, totalBilled - totalPaid);

  return {
    totalBilled,
    totalPaid,
    remainingDebt,
    pendingClearingCheques,
    heldGuaranteeCheques,
    activeInstallmentsRemaining,
  };
}

export type LiveReminderKind =
  | 'CLEARING_CHEQUE'
  | 'GUARANTEE_CHEQUE'
  | 'INSTALLMENT'
  | 'APPOINTMENT'
  | 'LAB'
  | 'IMPLANT'
  | 'INVENTORY'
  | 'PERSONAL_FINANCE'
  | 'RECALL'
  | 'CUSTOM';

export interface LiveReminderItem {
  id: string;
  kind: LiveReminderKind;
  severity: 'URGENT' | 'WARNING' | 'INFO' | 'SUCCESS';
  title: string;
  subtitle: string;
  dueDate: string;
  daysDiff: number;
  amount?: number;
  patientId?: string;
  patientName?: string;
  patientMobile?: string;
  refId: string;
  secondaryRefId?: string;
  badgeText: string;
  customCategory?: CustomReminder['category'];
  actionRoute?: string;
}

const FINANCIAL_REMINDER_KINDS = new Set<LiveReminderKind>([
  'CLEARING_CHEQUE',
  'GUARANTEE_CHEQUE',
  'INSTALLMENT',
  'PERSONAL_FINANCE',
]);

const FINANCIAL_CUSTOM_CATEGORIES = new Set<CustomReminder['category']>([
  'CHEQUE',
  'INSTALLMENT',
  'DEBT',
]);

export function isFinancialReminderItem(item: LiveReminderItem): boolean {
  if (FINANCIAL_REMINDER_KINDS.has(item.kind)) return true;
  if (item.kind === 'CUSTOM' && item.customCategory && FINANCIAL_CUSTOM_CATEGORIES.has(item.customCategory)) {
    return true;
  }
  return false;
}

function safeValidDate(iso?: string): Date | null {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : d;
}

export function buildLiveReminders(params: {
  cheques: ChequeRecord[];
  installmentPlans: InstallmentPlan[];
  appointments: Appointment[];
  customReminders: CustomReminder[];
  patients: Patient[];
  settings: ReminderSettings;
  labOrders?: LabOrder[];
  implantCases?: ImplantLifecycle[];
  inventoryItems?: InventoryItem[];
  personalFinance?: PersonalFinanceItem[];
  treatmentRecords?: TreatmentRecord[];
  canViewFinance?: boolean;
  now?: Date;
}): LiveReminderItem[] {
  const {
    cheques,
    installmentPlans,
    appointments,
    customReminders,
    patients,
    settings,
    labOrders = [],
    implantCases = [],
    inventoryItems = [],
    personalFinance = [],
    treatmentRecords = [],
    canViewFinance = true,
    now: nowOverride,
  } = params;
  const nowDate = nowOverride || new Date();
  const today = startOfDay(nowDate);
  const results: LiveReminderItem[] = [];

  const labLeadDays = Math.max(0, Number(settings.labDaysBefore ?? 2));
  const implantLeadDays = Math.max(0, Number(settings.implantDaysBefore ?? 7));
  const invExpLeadDays = Math.max(0, Number(settings.inventoryExpiryDaysBefore ?? 30));
  const invLowStockEnabled = settings.inventoryLowStockEnabled ?? true;
  const pfLeadDays = Math.max(0, Number(settings.personalFinanceDaysBefore ?? 5));
  const apptHoursLead = Math.max(1, Number(settings.appointmentHoursBefore ?? 2));
  const recallThresholdDays = Math.max(0, Number(settings.recallDays ?? 180));
  const snoozedMap = settings.snoozedUntilMap || {};

  const patientsById = new Map<string, Patient>();
  for (let i = 0; i < patients.length; i++) {
    patientsById.set(patients[i].id, patients[i]);
  }

  const getPatientInfo = (patientId?: string) => {
    const p = patientId ? patientsById.get(patientId) : undefined;
    return {
      name: p ? `${p.firstName} ${p.lastName}` : 'بیمار ثبت‌نشده',
      mobile: p?.mobile,
    };
  };

  // 1. Cheques (Clearing & Guarantee)
  cheques.forEach((cheque) => {
    const dueRaw = safeValidDate(cheque.dueDate);
    if (!dueRaw) return;
    const pInfo = getPatientInfo(cheque.patientId);
    const due = startOfDay(dueRaw);
    const daysDiff = differenceInCalendarDays(due, today);
    const leadDays =
      cheque.reminderDaysBefore ??
      (cheque.chequeKind === 'CLEARING'
        ? settings.chequeDaysBefore
        : settings.guaranteeReviewDaysBefore);

    if (cheque.chequeKind === 'CLEARING') {
      if (cheque.status === 'BOUNCED') {
        results.push({
          id: `rem-chq-bounced-${cheque.id}`,
          kind: 'CLEARING_CHEQUE',
          severity: 'URGENT',
          title: `چک برگشتی • ${pInfo.name}`,
          subtitle: `صیادی ${toPersianDigits(cheque.sayadiNumber)} • بانک ${cheque.bankName}`,
          dueDate: cheque.dueDate,
          daysDiff,
          amount: cheque.amount,
          patientId: cheque.patientId,
          patientName: pInfo.name,
          patientMobile: pInfo.mobile,
          refId: cheque.id,
          badgeText: 'برگشتی فوری',
          actionRoute: '/finance?tab=CHEQUES',
        });
      } else if (cheque.status === 'PENDING' && cheque.reminderEnabled) {
        if (daysDiff < 0) {
          results.push({
            id: `rem-chq-overdue-${cheque.id}`,
            kind: 'CLEARING_CHEQUE',
            severity: 'URGENT',
            title: `سررسید چک گذشته • ${pInfo.name}`,
            subtitle: `${toPersianDigits(Math.abs(daysDiff))} روز گذشته • بانک ${cheque.bankName}`,
            dueDate: cheque.dueDate,
            daysDiff,
            amount: cheque.amount,
            patientId: cheque.patientId,
            patientName: pInfo.name,
            patientMobile: pInfo.mobile,
            refId: cheque.id,
            badgeText: `${toPersianDigits(Math.abs(daysDiff))} روز تأخیر`,
            actionRoute: '/finance?tab=CHEQUES',
          });
        } else if (daysDiff === 0) {
          results.push({
            id: `rem-chq-today-${cheque.id}`,
            kind: 'CLEARING_CHEQUE',
            severity: 'URGENT',
            title: `سررسید چک پاس‌شونده امروز • ${pInfo.name}`,
            subtitle: `صیادی ${toPersianDigits(cheque.sayadiNumber)} • بانک ${cheque.bankName}`,
            dueDate: cheque.dueDate,
            daysDiff: 0,
            amount: cheque.amount,
            patientId: cheque.patientId,
            patientName: pInfo.name,
            patientMobile: pInfo.mobile,
            refId: cheque.id,
            badgeText: 'سررسید امروز',
            actionRoute: '/finance?tab=CHEQUES',
          });
        } else if (daysDiff <= leadDays) {
          results.push({
            id: `rem-chq-soon-${cheque.id}`,
            kind: 'CLEARING_CHEQUE',
            severity: 'WARNING',
            title: `یادآوری چک پاس‌شونده • ${pInfo.name}`,
            subtitle: `${toPersianDigits(daysDiff)} روز تا سررسید • بانک ${cheque.bankName}`,
            dueDate: cheque.dueDate,
            daysDiff,
            amount: cheque.amount,
            patientId: cheque.patientId,
            patientName: pInfo.name,
            patientMobile: pInfo.mobile,
            refId: cheque.id,
            badgeText: `${toPersianDigits(daysDiff)} روز مانده`,
            actionRoute: '/finance?tab=CHEQUES',
          });
        }
      }
    } else if (cheque.chequeKind === 'GUARANTEE' && cheque.status === 'HELD') {
      const linkedPlan = cheque.linkedInstallmentPlanId
        ? installmentPlans.find((pl) => pl.id === cheque.linkedInstallmentPlanId)
        : undefined;

      if (linkedPlan && linkedPlan.status === 'COMPLETED') {
        results.push({
          id: `rem-guar-return-${cheque.id}`,
          kind: 'GUARANTEE_CHEQUE',
          severity: 'SUCCESS',
          title: `آماده استرداد چک ضمانت • ${pInfo.name}`,
          subtitle: `طرح اقساط «${linkedPlan.title}» کامل تسویه شده است`,
          dueDate: cheque.dueDate,
          daysDiff: 0,
          amount: cheque.amount,
          patientId: cheque.patientId,
          patientName: pInfo.name,
          patientMobile: pInfo.mobile,
          refId: cheque.id,
          badgeText: 'قابل استرداد',
          actionRoute: '/finance?tab=CHEQUES',
        });
      } else if (cheque.reminderEnabled && daysDiff <= leadDays) {
        results.push({
          id: `rem-guar-review-${cheque.id}`,
          kind: 'GUARANTEE_CHEQUE',
          severity: daysDiff <= 0 ? 'WARNING' : 'INFO',
          title: `بررسی چک ضمانت • ${pInfo.name}`,
          subtitle: `بانک ${cheque.bankName} • صیادی ${toPersianDigits(cheque.sayadiNumber)}`,
          dueDate: cheque.dueDate,
          daysDiff,
          amount: cheque.amount,
          patientId: cheque.patientId,
          patientName: pInfo.name,
          patientMobile: pInfo.mobile,
          refId: cheque.id,
          badgeText: daysDiff <= 0 ? 'نیاز به بررسی' : `${toPersianDigits(daysDiff)} روز تا بررسی`,
          actionRoute: '/finance?tab=CHEQUES',
        });
      }
    }
  });

  // 2. Installment Items
  installmentPlans.forEach((plan) => {
    if (plan.status === 'COMPLETED') return;
    const pInfo = getPatientInfo(plan.patientId);

    plan.items.forEach((item) => {
      if (item.status === 'PAID') return;
      const dueRaw = safeValidDate(item.dueDate);
      if (!dueRaw) return;
      const due = startOfDay(dueRaw);
      const daysDiff = differenceInCalendarDays(due, today);
      const leadDays = item.reminderDaysBefore ?? plan.reminderDaysBefore ?? settings.installmentDaysBefore;

      if (daysDiff < 0) {
        results.push({
          id: `rem-inst-overdue-${plan.id}-${item.id}`,
          kind: 'INSTALLMENT',
          severity: 'URGENT',
          title: `قسط معوقه شماره ${toPersianDigits(item.index)} • ${pInfo.name}`,
          subtitle: `${plan.title} • ${toPersianDigits(Math.abs(daysDiff))} روز تأخیر`,
          dueDate: item.dueDate,
          daysDiff,
          amount: item.amount,
          patientId: plan.patientId,
          patientName: pInfo.name,
          patientMobile: pInfo.mobile,
          refId: plan.id,
          secondaryRefId: item.id,
          badgeText: `${toPersianDigits(Math.abs(daysDiff))} روز تأخیر`,
          actionRoute: '/finance?tab=INSTALLMENTS',
        });
      } else if (daysDiff === 0) {
        results.push({
          id: `rem-inst-today-${plan.id}-${item.id}`,
          kind: 'INSTALLMENT',
          severity: 'URGENT',
          title: `موعد قسط شماره ${toPersianDigits(item.index)} امروز • ${pInfo.name}`,
          subtitle: plan.title,
          dueDate: item.dueDate,
          daysDiff: 0,
          amount: item.amount,
          patientId: plan.patientId,
          patientName: pInfo.name,
          patientMobile: pInfo.mobile,
          refId: plan.id,
          secondaryRefId: item.id,
          badgeText: 'سررسید امروز',
          actionRoute: '/finance?tab=INSTALLMENTS',
        });
      } else if (daysDiff <= leadDays) {
        results.push({
          id: `rem-inst-soon-${plan.id}-${item.id}`,
          kind: 'INSTALLMENT',
          severity: 'WARNING',
          title: `یادآوری قسط شماره ${toPersianDigits(item.index)} • ${pInfo.name}`,
          subtitle: `${plan.title} • ${toPersianDigits(daysDiff)} روز تا سررسید`,
          dueDate: item.dueDate,
          daysDiff,
          amount: item.amount,
          patientId: plan.patientId,
          patientName: pInfo.name,
          patientMobile: pInfo.mobile,
          refId: plan.id,
          secondaryRefId: item.id,
          badgeText: `${toPersianDigits(daysDiff)} روز مانده`,
          actionRoute: '/finance?tab=INSTALLMENTS',
        });
      }
    });
  });

  // 3. Today's & Upcoming Window Appointments
  const extraApptDays = apptHoursLead >= 24 ? Math.ceil(apptHoursLead / 24) : 0;
  appointments.forEach((appt) => {
    if (appt.status === 'CANCELLED' || appt.status === 'COMPLETED' || appt.status === 'NO_SHOW') return;
    const apptDate = safeValidDate(appt.date);
    if (!apptDate) return;
    const daysDiff = differenceInCalendarDays(startOfDay(apptDate), today);
    const hoursUntil = (apptDate.getTime() - nowDate.getTime()) / (60 * 60 * 1000);
    const isTodayAppt = isSameDay(apptDate, today);
    const isUpcomingLeadWindow = daysDiff > 0 && daysDiff <= extraApptDays;

    if (isTodayAppt || isUpcomingLeadWindow) {
      const pInfo = appt.patientId
        ? getPatientInfo(appt.patientId)
        : {
            name: appt.tempPatient
              ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
              : 'بیمار موقت',
            mobile: appt.tempPatient?.mobile,
          };
      const isImminent = hoursUntil >= 0 && hoursUntil <= apptHoursLead;
      results.push({
        id: `rem-appt-${appt.id}`,
        kind: 'APPOINTMENT',
        severity: isImminent ? 'WARNING' : 'INFO',
        title: isTodayAppt
          ? `نوبت امروز ساعت ${toPersianDigits(format(apptDate, 'HH:mm'))} • ${pInfo.name}`
          : `نوبت پیش‌رو (${toPersianDigits(daysDiff)} روز دیگر) • ${pInfo.name}`,
        subtitle: `${appt.type}${isTodayAppt ? '' : ` • ساعت ${toPersianDigits(format(apptDate, 'HH:mm'))}`}`,
        dueDate: appt.date,
        daysDiff,
        patientId: appt.patientId,
        patientName: pInfo.name,
        patientMobile: pInfo.mobile,
        refId: appt.id,
        badgeText: isImminent
          ? `تا ${toPersianDigits(Math.max(1, Math.ceil(hoursUntil)))}س آینده`
          : toPersianDigits(format(apptDate, 'HH:mm')),
        actionRoute: '/appointments',
      });
    }
  });

  // 4. Lab Orders (Delayed or Expected Soon)
  labOrders.forEach((order) => {
    if (order.status === 'DELIVERED' || order.status === 'RECEIVED') return;
    const expRaw = safeValidDate(order.expectedDate);
    if (!expRaw) return;
    const daysDiff = differenceInCalendarDays(startOfDay(expRaw), today);
    const pInfo = getPatientInfo(order.patientId);
    if (order.status === 'DELAYED' || daysDiff < 0) {
      results.push({
        id: `rem-lab-delay-${order.id}`,
        kind: 'LAB',
        severity: 'URGENT',
        title: `تأخیر لابراتوار • ${pInfo.name}`,
        subtitle: `${order.labName}${order.toothNumber ? ` (دندان ${order.toothNumber})` : ''}`,
        dueDate: order.expectedDate,
        daysDiff,
        amount: order.cost,
        patientId: order.patientId,
        patientName: pInfo.name,
        patientMobile: order.labPhone || pInfo.mobile,
        refId: order.id,
        badgeText: daysDiff < 0 ? `${toPersianDigits(Math.abs(daysDiff))} روز تأخیر` : 'تأخیر ثبت‌شده',
        actionRoute: '/lab',
      });
    } else if (daysDiff <= labLeadDays) {
      results.push({
        id: `rem-lab-soon-${order.id}`,
        kind: 'LAB',
        severity: 'WARNING',
        title: `تحویل نزدیک لابراتوار • ${pInfo.name}`,
        subtitle: order.labName,
        dueDate: order.expectedDate,
        daysDiff,
        amount: order.cost,
        patientId: order.patientId,
        patientName: pInfo.name,
        patientMobile: order.labPhone || pInfo.mobile,
        refId: order.id,
        badgeText: daysDiff === 0 ? 'تحویل امروز' : `${toPersianDigits(daysDiff)} روز مانده`,
        actionRoute: '/lab',
      });
    }
  });

  // 5. Implant Stage Follow-ups
  implantCases.forEach((imp) => {
    if (imp.stage === 'COMPLETED' || !imp.nextStageDate) return;
    const nextRaw = safeValidDate(imp.nextStageDate);
    if (!nextRaw) return;
    const daysDiff = differenceInCalendarDays(startOfDay(nextRaw), today);
    if (daysDiff <= implantLeadDays) {
      const pInfo = getPatientInfo(imp.patientId);
      results.push({
        id: `rem-imp-${imp.id}`,
        kind: 'IMPLANT',
        severity: daysDiff <= 0 ? 'URGENT' : 'WARNING',
        title: `مرحله بعدی ایمپلنت (${imp.toothNumber}) • ${pInfo.name}`,
        subtitle: `${imp.brand}${imp.model ? ` ${imp.model}` : ''}`,
        dueDate: imp.nextStageDate,
        daysDiff,
        patientId: imp.patientId,
        patientName: pInfo.name,
        patientMobile: pInfo.mobile,
        refId: imp.id,
        badgeText:
          daysDiff < 0
            ? `${toPersianDigits(Math.abs(daysDiff))} روز گذشته`
            : daysDiff === 0
              ? 'موعد امروز'
              : `${toPersianDigits(daysDiff)} روز مانده`,
        actionRoute: '/implants',
      });
    }
  });

  // 6. Inventory Low Stock / Near Expiry
  inventoryItems.forEach((item) => {
    if (invLowStockEnabled && item.stock <= item.minStock) {
      results.push({
        id: `rem-inv-stock-${item.id}`,
        kind: 'INVENTORY',
        severity: item.stock === 0 ? 'URGENT' : 'WARNING',
        title: `کمبود موجودی انبار • ${item.name}`,
        subtitle: `موجودی فعلی: ${toPersianDigits(item.stock)} ${item.unit} (حداقل مجاز: ${toPersianDigits(item.minStock)})`,
        dueDate: item.lastUpdated || nowDate.toISOString(),
        daysDiff: 0,
        refId: item.id,
        badgeText: item.stock === 0 ? 'اتمام موجودی' : 'کسری انبار',
        actionRoute: '/inventory',
      });
    }
    const expRaw = safeValidDate(item.expiryDate);
    if (expRaw) {
      const daysDiff = differenceInCalendarDays(startOfDay(expRaw), today);
      if (daysDiff <= invExpLeadDays) {
        results.push({
          id: `rem-inv-exp-${item.id}`,
          kind: 'INVENTORY',
          severity: daysDiff <= 0 ? 'URGENT' : 'WARNING',
          title: `انقضای نزدیک کالا • ${item.name}`,
          subtitle: `دسته: ${item.category}`,
          dueDate: item.expiryDate!,
          daysDiff,
          refId: item.id,
          badgeText: daysDiff <= 0 ? 'منقضی شده' : `${toPersianDigits(daysDiff)} روز تا انقضا`,
          actionRoute: '/inventory',
        });
      }
    }
  });

  // 7. Personal Finance Obligations
  personalFinance.forEach((pf) => {
    if (pf.status === 'PAID' || pf.remainingAmount <= 0) return;
    const dueRaw = safeValidDate(pf.dueDate);
    if (!dueRaw) return;
    const daysDiff = differenceInCalendarDays(startOfDay(dueRaw), today);
    if (daysDiff <= pfLeadDays) {
      results.push({
        id: `rem-pf-${pf.id}`,
        kind: 'PERSONAL_FINANCE',
        severity: daysDiff <= 0 ? 'URGENT' : 'WARNING',
        title: `موعد مالی شخصی • ${pf.title}`,
        subtitle: `${pf.counterparty}`,
        dueDate: pf.dueDate,
        daysDiff,
        amount: pf.monthlyInstallment || pf.remainingAmount,
        refId: pf.id,
        badgeText: daysDiff <= 0 ? 'سررسید رسیده' : `${toPersianDigits(daysDiff)} روز مانده`,
        actionRoute: '/personal-finance',
      });
    }
  });

  // 8. 6-Month Periodic Checkup Recall — O(P + A + T) pre-indexed linear scan (scales to 10,000+ patients!)
  if (recallThresholdDays > 0 && (treatmentRecords.length > 0 || appointments.length > 0)) {
    const todayMs = today.getTime();
    const hasFutureApptByPatient = new Set<string>();
    const latestVisitByPatient = new Map<string, Date>();

    for (let i = 0; i < appointments.length; i++) {
      const a = appointments[i];
      if (!a.patientId) continue;
      if (a.status === 'CANCELLED' || a.status === 'NO_SHOW') continue;
      const d = safeValidDate(a.date);
      if (!d) continue;
      if (a.status === 'COMPLETED') {
        const prev = latestVisitByPatient.get(a.patientId);
        if (!prev || d.getTime() > prev.getTime()) {
          latestVisitByPatient.set(a.patientId, d);
        }
      } else if (startOfDay(d).getTime() >= todayMs) {
        hasFutureApptByPatient.add(a.patientId);
      }
    }

    for (let i = 0; i < treatmentRecords.length; i++) {
      const tr = treatmentRecords[i];
      if (!tr.patientId) continue;
      const d = safeValidDate(tr.date);
      if (!d) continue;
      const prev = latestVisitByPatient.get(tr.patientId);
      if (!prev || d.getTime() > prev.getTime()) {
        latestVisitByPatient.set(tr.patientId, d);
      }
    }

    for (let i = 0; i < patients.length; i++) {
      const p = patients[i];
      if (hasFutureApptByPatient.has(p.id)) continue;
      const latestVisit = latestVisitByPatient.get(p.id);
      if (!latestVisit) continue;
      const daysSince = differenceInCalendarDays(today, startOfDay(latestVisit));
      if (daysSince >= recallThresholdDays) {
        const monthsSince = Math.max(1, Math.floor(daysSince / 30));
        results.push({
          id: `rem-recall-${p.id}`,
          kind: 'RECALL',
          severity: 'INFO',
          title: `یادآوری چکاپ ${toPersianDigits(monthsSince)} ماهه • ${p.firstName} ${p.lastName}`,
          subtitle: `آخرین مراجعه: ${formatJalaliShort(latestVisit.toISOString())} • دعوت به معاینه و جرم‌گیری`,
          dueDate: latestVisit.toISOString(),
          daysDiff: -daysSince,
          patientId: p.id,
          patientName: `${p.firstName} ${p.lastName}`,
          patientMobile: p.mobile,
          refId: p.id,
          badgeText: `${toPersianDigits(monthsSince)} ماه از ویزیت`,
          actionRoute: `/patients/${p.id}`,
        });
      }
    }
  }

  // 9. Custom Reminders
  customReminders.forEach((rem) => {
    if (rem.isDone) return;
    const dueRaw = safeValidDate(rem.dueDate);
    if (!dueRaw) return;
    const due = startOfDay(dueRaw);
    const daysDiff = differenceInCalendarDays(due, today);
    if (daysDiff <= rem.daysBefore) {
      const pInfo = rem.patientId ? getPatientInfo(rem.patientId) : { name: undefined, mobile: undefined };
      results.push({
        id: `rem-custom-${rem.id}`,
        kind: 'CUSTOM',
        severity: daysDiff <= 0 || rem.priority === 'HIGH' ? 'URGENT' : 'WARNING',
        title: rem.title,
        subtitle: rem.description || (pInfo.name ? `بیمار: ${pInfo.name}` : 'یادآوری سفارشی'),
        dueDate: rem.dueDate,
        daysDiff,
        patientId: rem.patientId,
        patientName: pInfo.name,
        patientMobile: pInfo.mobile,
        refId: rem.id,
        customCategory: rem.category,
        badgeText:
          daysDiff < 0
            ? `${toPersianDigits(Math.abs(daysDiff))} روز گذشته`
            : daysDiff === 0
              ? 'امروز'
              : `${toPersianDigits(daysDiff)} روز مانده`,
        actionRoute: rem.patientId ? `/patients/${rem.patientId}` : '/reminders',
      });
    }
  });

  // Filter out actively snoozed reminders & enforce financial RBAC if canViewFinance === false
  const activeResults = results.filter((item) => {
    if (!canViewFinance && isFinancialReminderItem(item)) return false;
    const snoozeIso = snoozedMap[item.id];
    if (!snoozeIso) return true;
    const snoozeUntil = safeValidDate(snoozeIso);
    if (!snoozeUntil) return true;
    return snoozeUntil.getTime() <= nowDate.getTime();
  });

  const rank: Record<LiveReminderItem['severity'], number> = {
    URGENT: 0,
    WARNING: 1,
    SUCCESS: 2,
    INFO: 3,
  };

  return activeResults.sort((a, b) => {
    if (rank[a.severity] !== rank[b.severity]) return rank[a.severity] - rank[b.severity];
    return a.daysDiff - b.daysDiff;
  });
}

export function detectAppointmentConflict(
  candidate: {
    date: string;
    durationMinutes: number;
    unitId: string;
    doctorId: string;
    patientId?: string;
    excludeId?: string;
  },
  existingAppointments: Appointment[]
): string | null {
  const start = safeValidDate(candidate.date);
  if (!start) return 'تاریخ نوبت نامعتبر است';
  const end = new Date(start.getTime() + Math.max(10, candidate.durationMinutes || 30) * 60000);

  for (const appt of existingAppointments) {
    if (appt.id === candidate.excludeId) continue;
    if (appt.status === 'CANCELLED' || appt.status === 'NO_SHOW') continue;
    const apptStart = safeValidDate(appt.date);
    if (!apptStart) continue;
    const apptEnd = new Date(apptStart.getTime() + (appt.durationMinutes || 30) * 60000);

    const overlaps = start < apptEnd && apptStart < end;
    if (overlaps) {
      if (candidate.unitId && candidate.unitId !== 'NONE' && appt.unitId === candidate.unitId) {
        return 'تداخل زمانی روی همین یونیت درمانی';
      }
      if (candidate.doctorId && appt.doctorId === candidate.doctorId) {
        return 'تداخل زمانی با برنامه همین پزشک';
      }
      if (candidate.patientId && appt.patientId === candidate.patientId) {
        return 'بیمار در همین بازه نوبت دیگری دارد';
      }
    }
  }
  return null;
}

/**
 * Validates an Iranian Central Bank 16-digit Sayadi cheque identifier.
 * Accepts Persian/Arabic/English digits and optional spaces/dashes.
 */
export function validateSayadiNumber(raw: string): {
  valid: boolean;
  normalized: string;
  formatted: string;
  error: string | null;
} {
  const cleaned = toEnglishDigits(raw || '').replace(/[\s\-_]/g, '');
  if (!cleaned) {
    return { valid: false, normalized: '', formatted: '', error: 'شناسه صیادی ۱۶ رقمی الزامی است.' };
  }
  if (!/^\d{16}$/.test(cleaned)) {
    return {
      valid: false,
      normalized: cleaned,
      formatted: cleaned,
      error: `شناسه صیادی باید دقیقاً ۱۶ رقم عددی باشد (ورودی فعلی: ${toPersianDigits(cleaned.length)} رقم).`,
    };
  }
  const formatted = cleaned.replace(/(\d{4})(?=\d)/g, '$1-');
  return { valid: true, normalized: cleaned, formatted, error: null };
}

export interface DailyCashRegisterSummary {
  dateIso: string;
  posCardTotal: number;
  posCardCount: number;
  cashTotal: number;
  cashCount: number;
  transferTotal: number;
  transferCount: number;
  chequeClearedTotal: number;
  chequeClearedCount: number;
  insuranceTotal: number;
  insuranceCount: number;
  grossInflow: number;
  totalPaymentCount: number;
  doctorPayoutsOut: number;
  doctorPayoutsCount: number;
  netCashFlow: number;
}

export function computeDailyCashRegister(
  targetDate: Date | string,
  financeTransactions: FinanceTransaction[],
  doctorPayouts: DoctorPayout[] = []
): DailyCashRegisterSummary {
  const refDate = typeof targetDate === 'string' ? safeValidDate(targetDate) || new Date() : targetDate;
  const summary: DailyCashRegisterSummary = {
    dateIso: refDate.toISOString(),
    posCardTotal: 0,
    posCardCount: 0,
    cashTotal: 0,
    cashCount: 0,
    transferTotal: 0,
    transferCount: 0,
    chequeClearedTotal: 0,
    chequeClearedCount: 0,
    insuranceTotal: 0,
    insuranceCount: 0,
    grossInflow: 0,
    totalPaymentCount: 0,
    doctorPayoutsOut: 0,
    doctorPayoutsCount: 0,
    netCashFlow: 0,
  };

  for (const tx of financeTransactions) {
    if (tx.type !== 'PAYMENT' || tx.status !== 'COMPLETED') continue;
    const d = safeValidDate(tx.date);
    if (!d || !isSameDay(d, refDate)) continue;
    const amt = Math.max(0, Number(tx.amount) || 0);
    summary.grossInflow += amt;
    summary.totalPaymentCount += 1;
    switch (tx.method) {
      case 'CARD':
        summary.posCardTotal += amt;
        summary.posCardCount += 1;
        break;
      case 'CASH':
        summary.cashTotal += amt;
        summary.cashCount += 1;
        break;
      case 'TRANSFER':
        summary.transferTotal += amt;
        summary.transferCount += 1;
        break;
      case 'CHEQUE':
        summary.chequeClearedTotal += amt;
        summary.chequeClearedCount += 1;
        break;
      case 'INSURANCE':
        summary.insuranceTotal += amt;
        summary.insuranceCount += 1;
        break;
    }
  }

  for (const payout of doctorPayouts) {
    const d = safeValidDate(payout.date);
    if (!d || !isSameDay(d, refDate)) continue;
    summary.doctorPayoutsOut += Math.max(0, Number(payout.amount) || 0);
    summary.doctorPayoutsCount += 1;
  }

  summary.netCashFlow = summary.grossInflow - summary.doctorPayoutsOut;
  return summary;
}

export interface LabLedgerRow {
  labName: string;
  orderCount: number;
  activeCount: number;
  deliveredCount: number;
  totalCost: number;
  activeCost: number;
}

export function computeLabFinancialLedger(labOrders: LabOrder[]): {
  totalLabCost: number;
  activeLabCost: number;
  deliveredLabCost: number;
  byLab: LabLedgerRow[];
} {
  const map = new Map<string, LabLedgerRow>();
  let totalLabCost = 0;
  let activeLabCost = 0;
  let deliveredLabCost = 0;

  for (const order of labOrders) {
    const labName = (order.labName || 'لابراتوار ثبت‌نشده').trim();
    const cost = Math.max(0, Number(order.cost) || 0);
    const isDelivered = order.status === 'DELIVERED';

    totalLabCost += cost;
    if (isDelivered) deliveredLabCost += cost;
    else activeLabCost += cost;

    const existing = map.get(labName) || {
      labName,
      orderCount: 0,
      activeCount: 0,
      deliveredCount: 0,
      totalCost: 0,
      activeCost: 0,
    };
    existing.orderCount += 1;
    existing.totalCost += cost;
    if (isDelivered) {
      existing.deliveredCount += 1;
    } else {
      existing.activeCount += 1;
      existing.activeCost += cost;
    }
    map.set(labName, existing);
  }

  const byLab = Array.from(map.values()).sort((a, b) => b.totalCost - a.totalCost);
  return { totalLabCost, activeLabCost, deliveredLabCost, byLab };
}

export function formatJalaliShort(isoDate: string): string {
  try {
    const d = new Date(isoDate);
    if (Number.isNaN(d.getTime())) return '—';
    return toPersianDigits(format(d, 'yyyy/MM/dd'));
  } catch {
    return '—';
  }
}

export function parseNumericInput(value: string): number {
  const farsi = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let clean = String(value || '');
  for (let i = 0; i < 10; i++) {
    clean = clean.replace(new RegExp(farsi[i], 'g'), String(i));
    clean = clean.replace(new RegExp(arabic[i], 'g'), String(i));
  }
  const digits = clean.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const parsed = Number(digits);
  if (!Number.isFinite(parsed) || parsed <= 0) return 0;
  return Math.min(MAX_SAFE_MONEY_TOMAN, Math.round(parsed));
}

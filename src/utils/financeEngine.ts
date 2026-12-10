import {
  Appointment,
  ChequeRecord,
  CustomReminder,
  DoctorProfile,
  DoctorShareModel,
  FinanceTransaction,
  InstallmentPlan,
  Patient,
  ReminderSettings,
  TreatmentRecord,
} from '../types';
import { differenceInCalendarDays, format, isSameDay, startOfDay } from 'date-fns-jalali';
import { toPersianDigits } from '../utils';

/**
 * Computes a doctor's share strictly from clinical production (کارکرد),
 * completely independent of patient payments or patient debt to the clinic.
 */
export function calculateDoctorShare(
  fee: number,
  labCost: number,
  doctor: DoctorProfile,
  overrideModel?: DoctorShareModel,
  fixedDoctorFee?: number
): number {
  const safeFee = Math.max(0, Number(fee) || 0);
  const safeLab = Math.max(0, Number(labCost) || 0);
  const model = overrideModel || doctor.shareModel;

  if (model === 'FIXED_PER_PROCEDURE') {
    return Math.max(0, Math.round(fixedDoctorFee ?? doctor.defaultFixedFee ?? 0));
  }

  if (model === 'NET_AFTER_LAB_HALF') {
    const netBase = Math.max(0, safeFee - safeLab);
    const pct = doctor.sharePercent > 0 ? doctor.sharePercent : 50;
    return Math.round((netBase * pct) / 100);
  }

  // PERCENTAGE model
  const base = doctor.deductLabCost ? Math.max(0, safeFee - safeLab) : safeFee;
  const pct = Math.max(0, Math.min(100, doctor.sharePercent || 0));
  return Math.round((base * pct) / 100);
}

export function getShareModelLabel(model: DoctorShareModel, percent?: number, deductLab?: boolean): string {
  switch (model) {
    case 'NET_AFTER_LAB_HALF':
      return `(${toPersianDigits(percent ?? 50)}٪ پس از کسر لابراتوار)`;
    case 'PERCENTAGE':
      return `${toPersianDigits(percent ?? 40)}٪ کارکرد ${deductLab ? '(با کسر لابراتوار)' : '(بدون کسر لابراتوار)'}`;
    case 'FIXED_PER_PROCEDURE':
      return 'دستمزد ثابت هر درمان/جراحی';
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

  // Total billed = sum of treatments + any standalone DEBT transactions not linked to a treatmentId
  const treatmentsSum = patientTreatments.reduce((sum, t) => sum + Math.max(0, t.fee - (t.discount || 0)), 0);
  const standaloneDebts = patientTx
    .filter((t) => t.type === 'DEBT' && !t.treatmentId)
    .reduce((sum, t) => sum + t.amount, 0);
  const totalBilled = treatmentsSum + standaloneDebts;

  // Total actually paid (completed payments, including cleared cheques logged as payments)
  const totalPaid = patientTx
    .filter((t) => t.type === 'PAYMENT' && t.status === 'COMPLETED')
    .reduce((sum, t) => sum + t.amount, 0);

  const pendingClearingCheques = patientCheques
    .filter((c) => c.chequeKind === 'CLEARING' && c.status === 'PENDING')
    .reduce((sum, c) => sum + c.amount, 0);

  const heldGuaranteeCheques = patientCheques
    .filter((c) => c.chequeKind === 'GUARANTEE' && c.status === 'HELD')
    .reduce((sum, c) => sum + c.amount, 0);

  const activeInstallmentsRemaining = patientPlans
    .filter((p) => p.status === 'ACTIVE')
    .reduce(
      (sum, plan) =>
        sum +
        plan.items
          .filter((item) => item.status !== 'PAID')
          .reduce((acc, item) => acc + item.amount, 0),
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
  | 'CUSTOM';

export interface LiveReminderItem {
  id: string;
  kind: LiveReminderKind;
  severity: 'URGENT' | 'WARNING' | 'INFO' | 'SUCCESS';
  title: string;
  subtitle: string;
  dueDate: string;
  daysDiff: number; // <0 overdue, 0 today, >0 days remaining
  amount?: number;
  patientId?: string;
  patientName?: string;
  patientMobile?: string;
  refId: string;
  secondaryRefId?: string;
  badgeText: string;
}

export function buildLiveReminders(params: {
  cheques: ChequeRecord[];
  installmentPlans: InstallmentPlan[];
  appointments: Appointment[];
  customReminders: CustomReminder[];
  patients: Patient[];
  settings: ReminderSettings;
}): LiveReminderItem[] {
  const { cheques, installmentPlans, appointments, customReminders, patients, settings } = params;
  const today = startOfDay(new Date());
  const results: LiveReminderItem[] = [];

  const getPatientInfo = (patientId?: string) => {
    const p = patientId ? patients.find((x) => x.id === patientId) : undefined;
    return {
      name: p ? `${p.firstName} ${p.lastName}` : 'بیمار ثبت‌نشده',
      mobile: p?.mobile,
    };
  };

  // 1. Cheques (Clearing & Guarantee)
  cheques.forEach((cheque) => {
    const pInfo = getPatientInfo(cheque.patientId);
    const due = startOfDay(new Date(cheque.dueDate));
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
      const due = startOfDay(new Date(item.dueDate));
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
        });
      }
    });
  });

  // 3. Today's Appointments
  appointments.forEach((appt) => {
    if (appt.status === 'CANCELLED' || appt.status === 'COMPLETED' || appt.status === 'NO_SHOW') return;
    const apptDate = new Date(appt.date);
    if (isSameDay(apptDate, today)) {
      const pInfo = appt.patientId
        ? getPatientInfo(appt.patientId)
        : {
            name: appt.tempPatient
              ? `${appt.tempPatient.firstName} ${appt.tempPatient.lastName}`
              : 'بیمار موقت',
            mobile: appt.tempPatient?.mobile,
          };
      results.push({
        id: `rem-appt-${appt.id}`,
        kind: 'APPOINTMENT',
        severity: 'INFO',
        title: `نوبت امروز ساعت ${toPersianDigits(format(apptDate, 'HH:mm'))} • ${pInfo.name}`,
        subtitle: appt.type,
        dueDate: appt.date,
        daysDiff: 0,
        patientId: appt.patientId,
        patientName: pInfo.name,
        patientMobile: pInfo.mobile,
        refId: appt.id,
        badgeText: toPersianDigits(format(apptDate, 'HH:mm')),
      });
    }
  });

  // 4. Custom Reminders
  customReminders.forEach((rem) => {
    if (rem.isDone) return;
    const due = startOfDay(new Date(rem.dueDate));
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
        badgeText:
          daysDiff < 0
            ? `${toPersianDigits(Math.abs(daysDiff))} روز گذشته`
            : daysDiff === 0
              ? 'امروز'
              : `${toPersianDigits(daysDiff)} روز مانده`,
      });
    }
  });

  // Sort: URGENT first, then WARNING, then SUCCESS, then INFO; within same severity by daysDiff ascending
  const rank: Record<LiveReminderItem['severity'], number> = {
    URGENT: 0,
    WARNING: 1,
    SUCCESS: 2,
    INFO: 3,
  };

  return results.sort((a, b) => {
    if (rank[a.severity] !== rank[b.severity]) return rank[a.severity] - rank[b.severity];
    return a.daysDiff - b.daysDiff;
  });
}

export function formatJalaliShort(isoDate: string): string {
  try {
    return toPersianDigits(format(new Date(isoDate), 'yyyy/MM/dd'));
  } catch {
    return '—';
  }
}

export function parseNumericInput(value: string): number {
  const farsi = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabic = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let clean = value || '';
  for (let i = 0; i < 10; i++) {
    clean = clean.replace(new RegExp(farsi[i], 'g'), String(i));
    clean = clean.replace(new RegExp(arabic[i], 'g'), String(i));
  }
  const digits = clean.replace(/[^\d]/g, '');
  return digits ? parseInt(digits, 10) : 0;
}

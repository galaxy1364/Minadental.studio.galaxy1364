import { Appointment } from '../types';

export function normalizeMobile(mobile?: string): string {
  if (!mobile) return '';
  const persianDigits = '۰۱۲۳۴۵۶۷۸۹';
  const arabicDigits = '٠١٢٣٤٥٦٧٨٩';
  const ascii = mobile
    .replace(/[۰-۹]/g, (d) => String(persianDigits.indexOf(d)))
    .replace(/[٠-٩]/g, (d) => String(arabicDigits.indexOf(d)))
    .replace(/\D/g, '');
  if (ascii.startsWith('98') && ascii.length === 12) return `0${ascii.slice(2)}`;
  return ascii;
}

export interface AppointmentConflict {
  reason: 'UNIT' | 'DOCTOR' | 'PATIENT';
  message: string;
  conflictingAppointmentId: string;
}

export function findAppointmentConflict(
  candidate: {
    id?: string;
    date: string;
    durationMinutes?: number;
    unitId: string;
    doctorId: string;
    patientId?: string;
  },
  existingAppointments: Appointment[]
): AppointmentConflict | null {
  const start = new Date(candidate.date).getTime();
  if (Number.isNaN(start)) return null;
  const duration = Math.max(5, candidate.durationMinutes || 30);
  const end = start + duration * 60_000;

  for (const appt of existingAppointments) {
    if (candidate.id && appt.id === candidate.id) continue;
    if (appt.status === 'CANCELLED' || appt.status === 'NO_SHOW') continue;

    const apptStart = new Date(appt.date).getTime();
    if (Number.isNaN(apptStart)) continue;
    const apptEnd = apptStart + Math.max(5, appt.durationMinutes || 30) * 60_000;

    const overlaps = start < apptEnd && apptStart < end;
    if (!overlaps) continue;

    if (candidate.unitId && candidate.unitId !== 'NONE' && appt.unitId === candidate.unitId) {
      return {
        reason: 'UNIT',
        message: 'تداخل زمانی یونیت درمانی در این بازه ثبت شده است.',
        conflictingAppointmentId: appt.id,
      };
    }
    if (candidate.doctorId && appt.doctorId === candidate.doctorId) {
      return {
        reason: 'DOCTOR',
        message: 'تداخل زمانی پزشک معالج در این ساعت وجود دارد.',
        conflictingAppointmentId: appt.id,
      };
    }
    if (candidate.patientId && appt.patientId === candidate.patientId) {
      return {
        reason: 'PATIENT',
        message: 'تداخل زمانی برای این بیمار در همین ساعت ثبت شده است.',
        conflictingAppointmentId: appt.id,
      };
    }
  }

  return null;
}

export interface SuggestedSlot {
  unitId: 'BLUE' | 'YELLOW' | 'PURPLE';
  unitLabel: string;
  time: string;
  dateIso: string;
  durationMinutes: number;
}

const UNIT_LABELS: Record<'BLUE' | 'YELLOW' | 'PURPLE', string> = {
  BLUE: 'یونیت آبی',
  YELLOW: 'یونیت زرد',
  PURPLE: 'یونیت بنفش',
};

export function findNextAvailableSlots(
  options: {
    date: Date;
    doctorId?: string;
    unitId?: string;
    patientId?: string;
    durationMinutes?: number;
  },
  existingAppointments: Appointment[],
  limit = 6
): SuggestedSlot[] {
  const results: SuggestedSlot[] = [];
  const duration = Math.max(15, options.durationMinutes || 30);
  const candidateUnits: Array<'BLUE' | 'YELLOW' | 'PURPLE'> =
    options.unitId && (options.unitId === 'BLUE' || options.unitId === 'YELLOW' || options.unitId === 'PURPLE')
      ? [options.unitId]
      : ['BLUE', 'YELLOW', 'PURPLE'];
  const doctorIdToCheck = options.doctorId && options.doctorId !== 'ALL' ? options.doctorId : '';

  for (let h = 9; h <= 19; h++) {
    for (const m of [0, 30]) {
      const timeStr = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      for (const unitId of candidateUnits) {
        const slotDate = new Date(options.date);
        slotDate.setHours(h, m, 0, 0);
        const dateIso = slotDate.toISOString();

        const conflict = findAppointmentConflict(
          {
            date: dateIso,
            durationMinutes: duration,
            unitId,
            doctorId: doctorIdToCheck,
            patientId: options.patientId,
          },
          existingAppointments
        );

        if (!conflict) {
          results.push({
            unitId,
            unitLabel: UNIT_LABELS[unitId],
            time: timeStr,
            dateIso,
            durationMinutes: duration,
          });
          if (results.length >= limit) {
            return results;
          }
        }
      }
    }
  }

  return results;
}

export function getNextClinicalAppointmentStatus(
  currentStatus: Appointment['status'],
  canManageAppointments: boolean
): { nextStatus: Appointment['status']; label: string } | null {
  switch (currentStatus) {
    case 'BOOKED':
    case 'CONFIRMED':
      return { nextStatus: 'ARRIVED', label: 'پذیرش در لابی' };
    case 'ARRIVED':
      return { nextStatus: 'IN_UNIT', label: 'ورود به یونیت' };
    case 'IN_UNIT':
      return { nextStatus: 'TREATED', label: 'ثبت اتمام درمان' };
    case 'TREATED':
      return canManageAppointments ? { nextStatus: 'PENDING_PAYMENT', label: 'ارجاع به صندوق' } : null;
    case 'PENDING_PAYMENT':
      return canManageAppointments ? { nextStatus: 'COMPLETED', label: 'تسویه و بایگانی' } : null;
    default:
      return null;
  }
}

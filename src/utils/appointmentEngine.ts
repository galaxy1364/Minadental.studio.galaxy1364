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

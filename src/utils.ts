import { type ClassValue, clsx } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// Format currency to Toman
export function formatCurrency(amount: number) {
  return new Intl.NumberFormat('fa-IR').format(amount) + ' تومان';
}

// Convert numbers to Persian digits
export function toPersianDigits(num: string | number) {
  const persianNumbers = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  return num.toString().replace(/\d/g, (x) => persianNumbers[parseInt(x)]);
}

// Convert Persian/Arabic digits to English digits
export function toEnglishDigits(input: string | number): string {
  return String(input)
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632));
}

// Extract clinical medical safety flags for high-visibility chairside & dashboard alerts
export function getPatientMedicalFlags(patient?: {
  allergies?: string;
  medicalHistory?: string;
  medications?: string;
  diabetic?: boolean;
  bloodPressure?: boolean;
  pregnantOrNursing?: boolean;
  anticoagulant?: boolean;
  cardiacProphylaxis?: boolean;
  infectiousRisk?: boolean;
  bisphosphonate?: boolean;
} | null): string[] {
  if (!patient) return [];
  const flags: string[] = [];
  if (patient.allergies && patient.allergies.trim()) {
    flags.push(`آلرژی: ${patient.allergies.trim()}`);
  }
  if (patient.diabetic) {
    flags.push('دیابت');
  }
  if (patient.bloodPressure) {
    flags.push('فشار خون بالا');
  }
  if (patient.anticoagulant) {
    flags.push('مصرف رقیق‌کننده خون (وارفارین/آسپرین)');
  }
  if (patient.pregnantOrNursing) {
    flags.push('بارداری / شیردهی');
  }
  if (patient.cardiacProphylaxis) {
    flags.push('قلبی / پروفیلاکسی آنتی‌بیوتیک');
  }
  if (patient.infectiousRisk) {
    flags.push('احتیاط بیماری‌های عفونی');
  }
  if (patient.bisphosphonate) {
    flags.push('مصرف بیس‌فسفونات / پوکی استخوان');
  }
  if (patient.medications && patient.medications.trim()) {
    flags.push(`دارو: ${patient.medications.trim()}`);
  }
  if (patient.medicalHistory && patient.medicalHistory.trim()) {
    flags.push(`سابقه پزشکی: ${patient.medicalHistory.trim()}`);
  }
  return flags;
}

export function normalizePhone(phone: string): string | null {
  if (!phone) return null;
  // Convert Persian/Arabic digits to English
  const farsiDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  
  let normalized = phone;
  for (let i = 0; i < 10; i++) {
    normalized = normalized.replace(new RegExp(farsiDigits[i], 'g'), i.toString());
    normalized = normalized.replace(new RegExp(arabicDigits[i], 'g'), i.toString());
  }

  // Remove non-digit characters except +
  normalized = normalized.replace(/[^\d+]/g, '');

  if (normalized.startsWith('+98')) {
    normalized = '0' + normalized.substring(3);
  } else if (normalized.startsWith('98') && normalized.length === 12) {
    normalized = '0' + normalized.substring(2);
  } else if (normalized.startsWith('9') && normalized.length === 10) {
    normalized = '0' + normalized;
  }

  const iranianPhoneRegex = /^09\d{9}$/;
  if (iranianPhoneRegex.test(normalized)) {
    return normalized;
  }
  return null;
}

export function isValidNationalId(nationalId: string): boolean {
  if (!nationalId) return false;
  
  // Convert digits to English
  const farsiDigits = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const arabicDigits = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
  let normalized = nationalId;
  for (let i = 0; i < 10; i++) {
    normalized = normalized.replace(new RegExp(farsiDigits[i], 'g'), i.toString());
    normalized = normalized.replace(new RegExp(arabicDigits[i], 'g'), i.toString());
  }

  if (!/^\d{10}$/.test(normalized)) return false;

  const check = parseInt(normalized[9]);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(normalized[i]) * (10 - i);
  }
  
  const remainder = sum % 11;
  return (remainder < 2 && check === remainder) || (remainder >= 2 && check === 11 - remainder);
}

export function normalizePersianSearch(input: string): string {
  return toEnglishDigits(input)
    .replace(/[\u064A\u0649]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/\u0629/g, 'ه')
    .replace(/[\u064B-\u065F\u0670\u200C]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

export function searchPatients(patients: any[], query: string) {
  if (!query) return patients;

  const trimmed = normalizePersianSearch(query);
  if (!trimmed) return patients;
  const normalizedQuery = normalizePhone(trimmed) || trimmed;

  return patients.filter((patient) => {
    const mobileNorm = normalizePhone(patient.mobile || patient.phoneNumber || '');
    const secondaryNorm = normalizePhone(patient.secondaryPhone || '');
    if (mobileNorm && mobileNorm === normalizedQuery) return true;
    if (secondaryNorm && secondaryNorm === normalizedQuery) return true;
    if (patient.mobile && toEnglishDigits(patient.mobile).includes(trimmed)) return true;
    if (patient.secondaryPhone && toEnglishDigits(patient.secondaryPhone).includes(trimmed)) return true;
    if (patient.nationalId && toEnglishDigits(patient.nationalId).includes(trimmed)) return true;
    if (patient.fileNumber && normalizePersianSearch(patient.fileNumber).includes(trimmed)) return true;
    if (patient.id && patient.id === trimmed) return true;

    const fullName = normalizePersianSearch(`${patient.firstName || ''} ${patient.lastName || ''}`);
    if (fullName.includes(trimmed)) return true;

    return false;
  });
}

type HapticStyle = 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error';

interface CapacitorHapticsBridge {
  impact?: (opts: { style: 'LIGHT' | 'MEDIUM' | 'HEAVY' }) => Promise<void>;
  notification?: (opts: { type: 'SUCCESS' | 'WARNING' | 'ERROR' }) => Promise<void>;
  selectionChanged?: () => Promise<void>;
}

export function triggerHaptic(type: HapticStyle = 'light') {
  if (typeof window === 'undefined') return;

  // 1. Native Capacitor Haptics bridge (iOS Taptic Engine / Android Native Haptics in IPA/APK)
  const capPlugins = (
    window as unknown as {
      Capacitor?: { Plugins?: { Haptics?: CapacitorHapticsBridge } };
    }
  ).Capacitor?.Plugins;

  if (capPlugins?.Haptics) {
    try {
      if (type === 'light') void capPlugins.Haptics.impact?.({ style: 'LIGHT' });
      else if (type === 'medium') void capPlugins.Haptics.impact?.({ style: 'MEDIUM' });
      else if (type === 'heavy') void capPlugins.Haptics.impact?.({ style: 'HEAVY' });
      else if (type === 'success') void capPlugins.Haptics.notification?.({ type: 'SUCCESS' });
      else if (type === 'warning') void capPlugins.Haptics.notification?.({ type: 'WARNING' });
      else if (type === 'error') void capPlugins.Haptics.notification?.({ type: 'ERROR' });
      return;
    } catch {
      // Fall through to Web Vibration API
    }
  }

  // 2. Web Vibration API (Android Chrome PWA & supported browsers)
  if (window.navigator && typeof window.navigator.vibrate === 'function') {
    try {
      switch (type) {
        case 'light':
          window.navigator.vibrate(10);
          break;
        case 'medium':
          window.navigator.vibrate(18);
          break;
        case 'heavy':
          window.navigator.vibrate(28);
          break;
        case 'success':
          window.navigator.vibrate([10, 28, 18]);
          break;
        case 'warning':
          window.navigator.vibrate([18, 28, 18]);
          break;
        case 'error':
          window.navigator.vibrate([28, 36, 28, 36, 28]);
          break;
      }
    } catch {
      // Ignore blocked vibration contexts
    }
  }
}

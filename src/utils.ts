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

const PERSIAN_ARABIC_DIGIT_RE = /[۰-۹٠-٩]/g;
const HAS_PERSIAN_ARABIC_DIGIT_RE = /[۰-۹٠-٩]/;
const ARABIC_NORMALIZE_TEST_RE = /[\u064A\u0649\u0643\u0629\u064B-\u065F\u0670\u200C]/;
const ARABIC_YEH_RE = /[\u064A\u0649]/g;
const DIACRITICS_RE = /[\u064B-\u065F\u0670]/g;
const ZWNJ_RE = /\u200C/g;
const MULTI_SPACE_RE = /\s+/g;

// Convert Persian/Arabic digits to English digits
export function toEnglishDigits(input: string | number): string {
  const str = String(input);
  if (!HAS_PERSIAN_ARABIC_DIGIT_RE.test(str)) return str;
  return str.replace(PERSIAN_ARABIC_DIGIT_RE, (d) => {
    const code = d.charCodeAt(0);
    return String(code >= 1776 ? code - 1776 : code - 1632);
  });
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
  let normalized = toEnglishDigits(phone);

  // Remove non-digit characters except +
  normalized = normalized.replace(/[^\d+]/g, '');

  if (normalized.startsWith('+98')) {
    normalized = '0' + normalized.substring(3);
  } else if (normalized.startsWith('0098') && normalized.length === 14) {
    normalized = '0' + normalized.substring(4);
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

  // Convert digits to English and trim spaces/dashes
  const normalized = toEnglishDigits(nationalId).replace(/[\s-]/g, '');

  if (!/^\d{10}$/.test(normalized)) return false;
  if (/^(\d)\1{9}$/.test(normalized)) return false;

  const check = parseInt(normalized[9], 10);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(normalized[i], 10) * (10 - i);
  }

  const remainder = sum % 11;
  return (remainder < 2 && check === remainder) || (remainder >= 2 && check === 11 - remainder);
}

export function normalizePersianSearch(input: string): string {
  if (!input) return '';
  let s = toEnglishDigits(input);
  if (ARABIC_NORMALIZE_TEST_RE.test(s)) {
    s = s
      .replace(ARABIC_YEH_RE, 'ی')
      .replace(/\u0643/g, 'ک')
      .replace(/\u0629/g, 'ه')
      .replace(DIACRITICS_RE, '')
      .replace(ZWNJ_RE, ' ');
  }
  s = s.trim();
  if (s.includes('  ') || s.includes('\t') || s.includes('\n')) {
    s = s.replace(MULTI_SPACE_RE, ' ');
  }
  return s.toLowerCase();
}

export function searchPatients(patients: any[], query: string) {
  if (!query) return patients;

  const trimmed = normalizePersianSearch(query);
  if (!trimmed) return patients;
  const hasSpacesInQuery = trimmed.includes(' ');
  const compactQuery = hasSpacesInQuery ? trimmed.replaceAll(' ', '') : trimmed;
  const normalizedPhoneQuery = normalizePhone(trimmed);
  const digitsQuery = trimmed.replace(/\D/g, '');
  const hasDigits = digitsQuery.length > 0;
  const has3PlusDigits = digitsQuery.length >= 3;
  const isPureNumericQuery = hasDigits && digitsQuery.length === compactQuery.length;
  const useCompactMatch = !isPureNumericQuery && compactQuery.length >= 2;

  return patients.filter((patient) => {
    if (hasDigits) {
      const mobileRaw = patient.mobile || patient.phoneNumber || '';
      const secondaryRaw = patient.secondaryPhone || '';
      const nationalRaw = patient.nationalId || '';

      if (normalizedPhoneQuery) {
        if (mobileRaw && normalizePhone(mobileRaw) === normalizedPhoneQuery) return true;
        if (secondaryRaw && normalizePhone(secondaryRaw) === normalizedPhoneQuery) return true;
      }

      if (mobileRaw) {
        const mobEn = toEnglishDigits(mobileRaw);
        if (mobEn.includes(trimmed)) return true;
        if (has3PlusDigits && mobEn.replace(/\D/g, '').includes(digitsQuery)) return true;
      }

      if (secondaryRaw) {
        const secEn = toEnglishDigits(secondaryRaw);
        if (secEn.includes(trimmed)) return true;
        if (has3PlusDigits && secEn.replace(/\D/g, '').includes(digitsQuery)) return true;
      }

      if (nationalRaw) {
        const natEn = toEnglishDigits(nationalRaw);
        if (natEn.includes(trimmed)) return true;
        if (has3PlusDigits && natEn.replace(/\D/g, '').includes(digitsQuery)) return true;
      }
    }

    if (patient.fileNumber && normalizePersianSearch(patient.fileNumber).includes(trimmed)) return true;
    if (patient.id && patient.id === trimmed) return true;

    if (isPureNumericQuery) return false;

    const first = patient.firstName || '';
    const last = patient.lastName || '';
    if (first || last) {
      const fullNorm = normalizePersianSearch(`${first} ${last}`);
      if (fullNorm.includes(trimmed)) return true;
      if (useCompactMatch && fullNorm.includes(' ') && fullNorm.replaceAll(' ', '').includes(compactQuery)) {
        return true;
      }
    }

    if (patient.fatherName) {
      const fatherNorm = normalizePersianSearch(patient.fatherName);
      if (fatherNorm.includes(trimmed)) return true;
      if (useCompactMatch && fatherNorm.includes(' ') && fatherNorm.replaceAll(' ', '').includes(compactQuery)) {
        return true;
      }
    }
    if (
      Array.isArray(patient.patientTags) &&
      patient.patientTags.length > 0 &&
      patient.patientTags.some((t: string) => normalizePersianSearch(String(t || '')).includes(trimmed))
    ) {
      return true;
    }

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

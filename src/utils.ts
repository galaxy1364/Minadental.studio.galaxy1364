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

export function searchPatients(patients: any[], query: string) {
  if (!query) return patients;
  
  const normalizedQuery = normalizePhone(query) || query.trim().toLowerCase();
  
  return patients.filter(patient => {
    // Exact match for phone or file number
    if (patient.phoneNumber && normalizePhone(patient.phoneNumber) === normalizedQuery) return true;
    if (patient.nationalId && patient.nationalId === normalizedQuery) return true;
    if (patient.id && patient.id === normalizedQuery) return true;
    
    // Fuzzy match for name
    const fullName = `${patient.firstName} ${patient.lastName}`.toLowerCase();
    if (fullName.includes(normalizedQuery)) return true;
    
    return false;
  });
}

export function triggerHaptic(type: 'light' | 'medium' | 'heavy' | 'success' | 'warning' | 'error' = 'light') {
  if (typeof window !== 'undefined' && window.navigator && window.navigator.vibrate) {
    switch (type) {
      case 'light':
        window.navigator.vibrate(10);
        break;
      case 'medium':
        window.navigator.vibrate(20);
        break;
      case 'heavy':
        window.navigator.vibrate(30);
        break;
      case 'success':
        window.navigator.vibrate([10, 30, 20]);
        break;
      case 'warning':
        window.navigator.vibrate([20, 30, 20]);
        break;
      case 'error':
        window.navigator.vibrate([30, 40, 30, 40, 30]);
        break;
    }
  }
}

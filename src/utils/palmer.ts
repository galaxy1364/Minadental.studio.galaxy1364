import { format } from 'date-fns-jalali';
import { toEnglishDigits, toPersianDigits } from '../utils';

export type PalmerQuadrant = 'UR' | 'UL' | 'LR' | 'LL';

export interface PalmerParsed {
  quadrant: PalmerQuadrant;
  tooth: string;
  displayTooth: string;
  isPrimary: boolean;
  canonical: string;
  persianLabel: string;
  unicodeLabel: string;
}

const QUADRANT_PERSIAN: Record<PalmerQuadrant, string> = {
  UR: 'بالا راست',
  UL: 'بالا چپ',
  LR: 'پایین راست',
  LL: 'پایین چپ',
};

const PERMANENT_TOOTH_NUMS = new Set(['1', '2', '3', '4', '5', '6', '7', '8']);
const PRIMARY_TOOTH_LETTERS = new Set(['A', 'B', 'C', 'D', 'E']);

function fdiToPalmer(fdiStr: string): { quadrant: PalmerQuadrant; tooth: string } | null {
  if (!/^[1-8][1-8]$/.test(fdiStr)) return null;
  const qDigit = fdiStr[0];
  const tDigit = parseInt(fdiStr[1], 10);
  if (qDigit === '1') return { quadrant: 'UR', tooth: String(tDigit) };
  if (qDigit === '2') return { quadrant: 'UL', tooth: String(tDigit) };
  if (qDigit === '3') return { quadrant: 'LL', tooth: String(tDigit) };
  if (qDigit === '4') return { quadrant: 'LR', tooth: String(tDigit) };
  const primaryLetters = ['A', 'B', 'C', 'D', 'E'];
  if (tDigit < 1 || tDigit > 5) return null;
  const letter = primaryLetters[tDigit - 1];
  if (qDigit === '5') return { quadrant: 'UR', tooth: letter };
  if (qDigit === '6') return { quadrant: 'UL', tooth: letter };
  if (qDigit === '7') return { quadrant: 'LL', tooth: letter };
  if (qDigit === '8') return { quadrant: 'LR', tooth: letter };
  return null;
}

export function formatPalmerUnicode(
  quadrantOrTooth: PalmerQuadrant | string,
  displayTooth?: string
): string {
  if (displayTooth === undefined) {
    const parsed = parsePalmerTooth(quadrantOrTooth);
    if (parsed) return parsed.unicodeLabel;
    return quadrantOrTooth;
  }
  switch (quadrantOrTooth as PalmerQuadrant) {
    case 'UR':
      return `${displayTooth}┘`;
    case 'UL':
      return `└${displayTooth}`;
    case 'LR':
      return `${displayTooth}┐`;
    case 'LL':
      return `┌${displayTooth}`;
    default:
      return displayTooth;
  }
}

export function parsePalmerTooth(raw?: string | null): PalmerParsed | null {
  if (!raw || typeof raw !== 'string') return null;
  const normalized = toEnglishDigits(raw).trim();
  if (!normalized) return null;

  // 1. Direct or parenthetical Palmer code: UR6, UR-6, UL E, LL6
  const palmerMatch = normalized.match(/\b(UR|UL|LR|LL)[\s-]*([1-8A-Ea-e])\b/i);
  let quadrant: PalmerQuadrant | null = null;
  let toothRaw = '';

  if (palmerMatch) {
    quadrant = palmerMatch[1].toUpperCase() as PalmerQuadrant;
    toothRaw = palmerMatch[2].toUpperCase();
  } else {
    // 2. Direct FDI two-digit or inside parentheses e.g. "(16)" or "24"
    const fdiMatch = normalized.match(/(?:^|\(|[\s-])([1-8][1-8])(?:\)|$|\s)/);
    if (fdiMatch) {
      const mapped = fdiToPalmer(fdiMatch[1]);
      if (mapped) {
        quadrant = mapped.quadrant;
        toothRaw = mapped.tooth;
      }
    }
  }

  // 3. Persian free-text e.g. "۶ بالا راست" or "E پایین چپ"
  if (!quadrant) {
    const isUpper = normalized.includes('بالا') || normalized.includes('فوقانی');
    const isLower = normalized.includes('پایین') || normalized.includes('تحتانی');
    const isRight = normalized.includes('راست');
    const isLeft = normalized.includes('چپ');
    if ((isUpper || isLower) && (isRight || isLeft)) {
      quadrant = `${isUpper ? 'U' : 'L'}${isRight ? 'R' : 'L'}` as PalmerQuadrant;
      const toothToken = normalized.match(/\b([1-8A-Ea-e])\b/);
      if (toothToken) {
        toothRaw = toothToken[1].toUpperCase();
      }
    }
  }

  if (!quadrant || (!PERMANENT_TOOTH_NUMS.has(toothRaw) && !PRIMARY_TOOTH_LETTERS.has(toothRaw))) {
    return null;
  }

  const isPrimary = PRIMARY_TOOTH_LETTERS.has(toothRaw);
  const displayTooth = isPrimary ? toothRaw : toPersianDigits(toothRaw);

  return {
    quadrant,
    tooth: toothRaw,
    displayTooth,
    isPrimary,
    canonical: `${quadrant}${toothRaw}`,
    persianLabel: `${displayTooth} ${QUADRANT_PERSIAN[quadrant]}`,
    unicodeLabel: formatPalmerUnicode(quadrant, displayTooth),
  };
}

export function formatPalmerPrintHtml(toothInput?: string | null): string {
  const parsed = parsePalmerTooth(toothInput);
  if (!parsed) {
    const safeRaw = toothInput
      ? String(toothInput)
          .replace(/&/g, '&amp;')
          .replace(/</g, '&lt;')
          .replace(/>/g, '&gt;')
          .replace(/"/g, '&quot;')
          .replace(/'/g, '&#39;')
      : '';
    return safeRaw ? `<span>${safeRaw}</span>` : '<span>—</span>';
  }
  const borderStyle =
    parsed.quadrant === 'UR'
      ? 'border-right:2px solid #0f766e;border-bottom:2px solid #0f766e;padding:1px 5px 1px 3px;'
      : parsed.quadrant === 'UL'
        ? 'border-left:2px solid #0f766e;border-bottom:2px solid #0f766e;padding:1px 3px 1px 5px;'
        : parsed.quadrant === 'LR'
          ? 'border-right:2px solid #0f766e;border-top:2px solid #0f766e;padding:1px 5px 1px 3px;'
          : 'border-left:2px solid #0f766e;border-top:2px solid #0f766e;padding:1px 3px 1px 5px;';
  return `<span dir="ltr" style="display:inline-block;font-weight:800;font-family:Vazirmatn,Tahoma,sans-serif;${borderStyle}">${parsed.displayTooth}</span>`;
}

export function validateIranianNationalId(raw?: string | null): boolean {
  if (!raw) return false;
  const digits = toEnglishDigits(raw).replace(/\D/g, '');
  if (!/^\d{10}$/.test(digits)) return false;
  if (/^(\d)\1{9}$/.test(digits)) return false;

  const check = parseInt(digits[9], 10);
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    sum += parseInt(digits[i], 10) * (10 - i);
  }
  const rem = sum % 11;
  return (rem < 2 && check === rem) || (rem >= 2 && check === 11 - rem);
}

export const JALALI_MONTHS = [
  'فروردین',
  'اردیبهشت',
  'خرداد',
  'تیر',
  'مرداد',
  'شهریور',
  'مهر',
  'آبان',
  'آذر',
  'دی',
  'بهمن',
  'اسفند',
];

export function calculateJalaliAge(
  birthDateStr?: string | null,
  currentJalaliYearOverride?: number
): { age: number; isPediatric: boolean; label: string } | null {
  if (!birthDateStr || !birthDateStr.trim()) return null;
  const clean = toEnglishDigits(birthDateStr).trim();
  const match = clean.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})/);
  if (!match) return null;

  let birthJalaliYear = parseInt(match[1], 10);
  if (birthJalaliYear > 1800) {
    // Convert Gregorian year to approximate Jalali year
    birthJalaliYear -= 621;
  }
  if (birthJalaliYear < 1280 || birthJalaliYear > 1450) return null;

  const currentJalaliYear =
    currentJalaliYearOverride ?? parseInt(toEnglishDigits(format(new Date(), 'yyyy')), 10);
  const age = Math.max(0, currentJalaliYear - birthJalaliYear);
  const isPediatric = age <= 14;
  return {
    age,
    isPediatric,
    label: `${toPersianDigits(age)} ساله${isPediatric ? ' • اطفال / شیری' : ''}`,
  };
}

export const ALL_PALMER_QUADRANTS: {
  id: PalmerQuadrant;
  label: string;
  shortLabel: string;
  permanent: number[];
  primary: string[];
}[] = [
  { id: 'UR', label: 'بالا راست', shortLabel: 'UR', permanent: [8, 7, 6, 5, 4, 3, 2, 1], primary: ['E', 'D', 'C', 'B', 'A'] },
  { id: 'UL', label: 'بالا چپ', shortLabel: 'UL', permanent: [1, 2, 3, 4, 5, 6, 7, 8], primary: ['A', 'B', 'C', 'D', 'E'] },
  { id: 'LR', label: 'پایین راست', shortLabel: 'LR', permanent: [8, 7, 6, 5, 4, 3, 2, 1], primary: ['E', 'D', 'C', 'B', 'A'] },
  { id: 'LL', label: 'پایین چپ', shortLabel: 'LL', permanent: [1, 2, 3, 4, 5, 6, 7, 8], primary: ['A', 'B', 'C', 'D', 'E'] },
];

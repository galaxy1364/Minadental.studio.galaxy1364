import { useEffect, useRef, useState } from 'react';
import { format } from 'date-fns-jalali';
import { toEnglishDigits, toPersianDigits } from '../utils';

export const TEHRAN_TIMEZONE = 'Asia/Tehran';

export type IranianHolidayCategory = 'NATIONAL' | 'RELIGIOUS' | 'WEEKEND';

export interface IranianHoliday {
  title: string;
  category: IranianHolidayCategory;
  calendar: 'JALALI' | 'HIJRI' | 'WEEKLY';
}

export interface IranianDayInfo {
  jalaliYear: number;
  jalaliMonth: number;
  jalaliDay: number;
  jalaliKey: string; // e.g. '1405/09/20'
  jalaliMonthDay: string; // e.g. '09/20'
  tehranIsoDate: string; // e.g. '2026-12-11'
  isFriday: boolean;
  isHoliday: boolean;
  holidays: IranianHoliday[];
  occasions: string[];
  primaryLabel: string | null;
  hijriLabel?: string;
}

const FIXED_SOLAR_HOLIDAYS: Record<string, IranianHoliday[]> = {
  '01/01': [{ title: 'آغاز نوروز (عید نوروز)', category: 'NATIONAL', calendar: 'JALALI' }],
  '01/02': [{ title: 'عید نوروز', category: 'NATIONAL', calendar: 'JALALI' }],
  '01/03': [{ title: 'عید نوروز', category: 'NATIONAL', calendar: 'JALALI' }],
  '01/04': [{ title: 'عید نوروز', category: 'NATIONAL', calendar: 'JALALI' }],
  '01/12': [{ title: 'روز جمهوری اسلامی ایران', category: 'NATIONAL', calendar: 'JALALI' }],
  '01/13': [{ title: 'روز طبیعت (سیزده‌به‌در)', category: 'NATIONAL', calendar: 'JALALI' }],
  '03/14': [{ title: 'رحلت حضرت امام خمینی (ره)', category: 'NATIONAL', calendar: 'JALALI' }],
  '03/15': [{ title: 'قیام ۱۵ خرداد', category: 'NATIONAL', calendar: 'JALALI' }],
  '11/22': [{ title: 'پیروزی انقلاب اسلامی ایران', category: 'NATIONAL', calendar: 'JALALI' }],
  '12/29': [{ title: 'روز ملی شدن صنعت نفت ایران', category: 'NATIONAL', calendar: 'JALALI' }],
};

// Notable non-holiday Iranian & healthcare occasions for clinical awareness
const FIXED_SOLAR_OCCASIONS: Record<string, string[]> = {
  '01/23': ['روز دندانپزشک'],
  '02/12': ['روز معلم'],
  '06/01': ['روز پزشک (بزرگداشت بوعلی سینا)'],
  '09/30': ['شب یلدا'],
};

/**
 * Verified Official Iranian Lunar Hijri Holidays mapped to Jalali YYYY/MM/DD
 * Source: تقویم رسمی کشور — مرکز تقویم مؤسسه ژئوفیزیک دانشگاه تهران (۱۴۰۴ تا ۱۴۰۶)
 */
const VERIFIED_IRANIAN_LUNAR_HOLIDAYS_BY_JALALI: Record<string, IranianHoliday[]> = {
  // ===== 1404 =====
  '1404/01/02': [{ title: 'شهادت حضرت علی (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/01/11': [{ title: 'عید سعید فطر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/01/12': [{ title: 'تعطیل عید سعید فطر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/02/04': [{ title: 'شهادت امام جعفر صادق (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/03/16': [{ title: 'عید سعید قربان', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/03/24': [{ title: 'عید سعید غدیر خم', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/04/14': [{ title: 'تاسوعای حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/04/15': [{ title: 'عاشورای حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/05/23': [{ title: 'اربعین حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/05/31': [{ title: 'رحلت پیامبر اکرم (ص) و شهادت امام حسن مجتبی (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/06/02': [{ title: 'شهادت امام رضا (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/06/10': [{ title: 'شهادت امام حسن عسکری (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/06/19': [{ title: 'میلاد پیامبر اکرم (ص) و امام جعفر صادق (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/09/03': [{ title: 'شهادت حضرت فاطمه زهرا (س)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/10/13': [{ title: 'ولادت امام علی (ع) و روز پدر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/10/27': [{ title: 'مبعث پیامبر اکرم (ص)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1404/11/15': [{ title: 'ولادت حضرت مهدی (عج) — نیمه شعبان', category: 'RELIGIOUS', calendar: 'HIJRI' }],

  // ===== 1405 =====
  '1405/01/01': [{ title: 'عید سعید فطر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/01/02': [{ title: 'تعطیل عید سعید فطر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/01/25': [{ title: 'شهادت امام جعفر صادق (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/03/06': [{ title: 'عید سعید قربان', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/03/14': [{ title: 'عید سعید غدیر خم', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/04/03': [{ title: 'تاسوعای حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/04/04': [{ title: 'عاشورای حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/05/13': [{ title: 'اربعین حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/05/21': [{ title: 'رحلت پیامبر اکرم (ص) و شهادت امام حسن مجتبی (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/05/22': [{ title: 'شهادت امام رضا (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/05/30': [{ title: 'شهادت امام حسن عسکری (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/06/08': [{ title: 'میلاد پیامبر اکرم (ص) و امام جعفر صادق (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/08/22': [{ title: 'شهادت حضرت فاطمه زهرا (س)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/10/02': [{ title: 'ولادت امام علی (ع) و روز پدر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/10/16': [{ title: 'مبعث پیامبر اکرم (ص)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/11/04': [{ title: 'ولادت حضرت مهدی (عج) — نیمه شعبان', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/12/09': [{ title: 'شهادت حضرت علی (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/12/19': [{ title: 'عید سعید فطر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1405/12/20': [{ title: 'تعطیل عید سعید فطر', category: 'RELIGIOUS', calendar: 'HIJRI' }],

  // ===== 1406 =====
  '1406/01/14': [{ title: 'شهادت امام جعفر صادق (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/02/27': [{ title: 'عید سعید قربان', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/03/04': [{ title: 'عید سعید غدیر خم', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/03/24': [{ title: 'تاسوعای حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/03/25': [{ title: 'عاشورای حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/05/03': [{ title: 'اربعین حسینی', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/05/11': [{ title: 'رحلت پیامبر اکرم (ص) و شهادت امام حسن مجتبی (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/05/12': [{ title: 'شهادت امام رضا (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/05/20': [{ title: 'شهادت امام حسن عسکری (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/05/29': [{ title: 'میلاد پیامبر اکرم (ص) و امام جعفر صادق (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/08/11': [{ title: 'شهادت حضرت فاطمه زهرا (س)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/09/21': [{ title: 'ولادت امام علی (ع) و روز پدر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/10/05': [{ title: 'مبعث پیامبر اکرم (ص)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/10/23': [{ title: 'ولادت حضرت مهدی (عج) — نیمه شعبان', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/11/28': [{ title: 'شهادت حضرت علی (ع)', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/12/08': [{ title: 'عید سعید فطر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
  '1406/12/09': [{ title: 'تعطیل عید سعید فطر', category: 'RELIGIOUS', calendar: 'HIJRI' }],
};

const HIJRI_HOLIDAY_RULES: Record<string, string> = {
  '01/09': 'تاسوعای حسینی',
  '01/10': 'عاشورای حسینی',
  '02/20': 'اربعین حسینی',
  '02/28': 'رحلت پیامبر اکرم (ص) و شهادت امام حسن مجتبی (ع)',
  '03/08': 'شهادت امام حسن عسکری (ع)',
  '03/17': 'میلاد پیامبر اکرم (ص) و امام جعفر صادق (ع)',
  '06/03': 'شهادت حضرت فاطمه زهرا (س)',
  '07/13': 'ولادت امام علی (ع) و روز پدر',
  '07/27': 'مبعث پیامبر اکرم (ص)',
  '08/15': 'ولادت حضرت مهدی (عج) — نیمه شعبان',
  '09/21': 'شهادت حضرت علی (ع)',
  '10/01': 'عید سعید فطر',
  '10/02': 'تعطیل عید سعید فطر',
  '10/25': 'شهادت امام جعفر صادق (ع)',
  '12/10': 'عید سعید قربان',
  '12/18': 'عید سعید غدیر خم',
};

const HIJRI_MONTH_NAMES = [
  'محرم',
  'صفر',
  'ربیع‌الاول',
  'ربیع‌الثانی',
  'جمادی‌الاول',
  'جمادی‌الثانی',
  'رجب',
  'شعبان',
  'رمضان',
  'شوال',
  'ذی‌القعده',
  'ذی‌الحجه',
];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

/**
 * Pure-JS tabular Islamic calendar fallback (for older WebViews without ICU islamic-umalqura)
 */
function gregorianToTabularHijri(gy: number, gm: number, gd: number): { hy: number; hm: number; hd: number } {
  const m = gm > 2 ? gm : gm + 12;
  const y = gm > 2 ? gy : gy - 1;
  const a = Math.floor(y / 100);
  const b = 2 - a + Math.floor(a / 4);
  const jd = Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + gd + b - 1524;
  let l = jd - 1948440 + 10632;
  const n = Math.floor((l - 1) / 10631);
  l = l - 10631 * n + 354;
  const j =
    Math.floor((10985 - l) / 5316) * Math.floor((50 * l) / 17719) +
    Math.floor(l / 5670) * Math.floor((43 * l) / 15238);
  l =
    l -
    Math.floor((30 - j) / 15) * Math.floor((17719 * j) / 50) -
    Math.floor(j / 16) * Math.floor((15238 * j) / 43) +
    29;
  const hm = Math.floor((24 * l) / 709);
  const hd = l - Math.floor((709 * hm) / 24);
  const hy = 30 * n + j - 30;
  return { hy, hm, hd };
}

let cachedHijriFmt: Intl.DateTimeFormat | null | undefined;
function getHijriFormatter(): Intl.DateTimeFormat | null {
  if (cachedHijriFmt !== undefined) return cachedHijriFmt;
  try {
    const fmt = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      timeZone: TEHRAN_TIMEZONE,
    });
    const resolved = fmt.resolvedOptions().calendar;
    if (resolved && resolved.includes('islamic')) {
      cachedHijriFmt = fmt;
      return fmt;
    }
  } catch {
    // Fallback below
  }
  cachedHijriFmt = null;
  return null;
}

export function getHijriParts(date: Date): { hy: number; hm: number; hd: number; label: string } {
  const safeMidday = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
  const fmt = getHijriFormatter();
  if (fmt) {
    try {
      const parts = fmt.formatToParts(safeMidday);
      const hy = parseInt(parts.find((p) => p.type === 'year')?.value || '0', 10);
      const hm = parseInt(parts.find((p) => p.type === 'month')?.value || '0', 10);
      const hd = parseInt(parts.find((p) => p.type === 'day')?.value || '0', 10);
      if (hy > 0 && hm >= 1 && hm <= 12 && hd >= 1 && hd <= 30) {
        return {
          hy,
          hm,
          hd,
          label: `${toPersianDigits(hd)} ${HIJRI_MONTH_NAMES[hm - 1]} ${toPersianDigits(hy)}`,
        };
      }
    } catch {
      // Fall through to algorithmic
    }
  }
  const tab = gregorianToTabularHijri(
    safeMidday.getFullYear(),
    safeMidday.getMonth() + 1,
    safeMidday.getDate()
  );
  return {
    ...tab,
    label: `${toPersianDigits(tab.hd)} ${HIJRI_MONTH_NAMES[Math.max(0, Math.min(11, tab.hm - 1))]} ${toPersianDigits(tab.hy)}`,
  };
}

let cachedTehranPartsFmt: Intl.DateTimeFormat | null | undefined;
function getTehranPartsFormatter(): Intl.DateTimeFormat | null {
  if (cachedTehranPartsFmt !== undefined) return cachedTehranPartsFmt;
  try {
    cachedTehranPartsFmt = new Intl.DateTimeFormat('en-CA', {
      timeZone: TEHRAN_TIMEZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    });
    return cachedTehranPartsFmt;
  } catch {
    cachedTehranPartsFmt = null;
    return null;
  }
}

export function getTehranClockParts(now: Date = new Date()): {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
  isoDate: string;
} {
  const fmt = getTehranPartsFormatter();
  if (fmt) {
    try {
      const parts = fmt.formatToParts(now);
      const getNum = (type: string) =>
        parseInt(toEnglishDigits(parts.find((p) => p.type === type)?.value || '0'), 10);
      const year = getNum('year');
      const month = getNum('month');
      const day = getNum('day');
      const rawHour = getNum('hour');
      const hour = rawHour === 24 ? 0 : rawHour;
      const minute = getNum('minute');
      const second = getNum('second');
      if (year > 1900 && month >= 1 && day >= 1) {
        return {
          year,
          month,
          day,
          hour,
          minute,
          second,
          isoDate: `${year}-${pad2(month)}-${pad2(day)}`,
        };
      }
    } catch {
      // Fallback below
    }
  }
  const year = now.getFullYear();
  const month = now.getMonth() + 1;
  const day = now.getDate();
  return {
    year,
    month,
    day,
    hour: now.getHours(),
    minute: now.getMinutes(),
    second: now.getSeconds(),
    isoDate: `${year}-${pad2(month)}-${pad2(day)}`,
  };
}

/**
 * Returns a Date anchored to the exact current calendar day in Asia/Tehran
 * (safe for date-fns-jalali comparisons & formatting on all devices/timezones).
 */
export function getTehranTodayDate(now: Date = new Date()): Date {
  const { year, month, day } = getTehranClockParts(now);
  return new Date(year, month - 1, day, 12, 0, 0, 0);
}

/**
 * Formats any Date or ISO timestamp into YYYY-MM-DD in Asia/Tehran without UTC midnight drift.
 */
export function formatTehranIsoDate(input: Date | string): string {
  const d = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(d.getTime())) {
    return getTehranClockParts().isoDate;
  }
  return getTehranClockParts(d).isoDate;
}

/**
 * Compares two Dates or ISO strings strictly in Asia/Tehran calendar day
 * so 23:30 Tehran (20:00Z) and 00:15 Tehran (20:45Z) never mis-group on UTC/foreign devices.
 */
export function isSameTehranDay(a: Date | string, b: Date | string): boolean {
  const da = typeof a === 'string' ? new Date(a) : a;
  const db = typeof b === 'string' ? new Date(b) : b;
  if (Number.isNaN(da.getTime()) || Number.isNaN(db.getTime())) return false;
  return formatTehranIsoDate(da) === formatTehranIsoDate(db);
}

/**
 * Parses a YYYY-MM-DD query/param string into a midday local Date safely.
 */
export function parseIsoDateParam(param?: string | null): Date | null {
  if (!param) return null;
  const match = param.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (match) {
    const y = parseInt(match[1], 10);
    const m = parseInt(match[2], 10);
    const d = parseInt(match[3], 10);
    const candidate = new Date(y, m - 1, d, 12, 0, 0, 0);
    if (!Number.isNaN(candidate.getTime())) return candidate;
  }
  const fallback = new Date(param);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

export function getIranianDayInfo(date: Date): IranianDayInfo {
  const safeDate = Number.isNaN(date.getTime()) ? getTehranTodayDate() : date;
  const tehranAnchor = getTehranTodayDate(safeDate);
  const jalaliRaw = toEnglishDigits(format(tehranAnchor, 'yyyy/MM/dd'));
  const [jyStr, jmStr, jdStr] = jalaliRaw.split('/');
  const jalaliYear = parseInt(jyStr, 10);
  const jalaliMonth = parseInt(jmStr, 10);
  const jalaliDay = parseInt(jdStr, 10);
  const jalaliMonthDay = `${pad2(jalaliMonth)}/${pad2(jalaliDay)}`;
  const jalaliKey = `${jalaliYear}/${jalaliMonthDay}`;
  const isFriday = tehranAnchor.getDay() === 5;

  const holidays: IranianHoliday[] = [];

  const solarFixed = FIXED_SOLAR_HOLIDAYS[jalaliMonthDay];
  if (solarFixed) {
    holidays.push(...solarFixed);
  }

  const hijri = getHijriParts(safeDate);
  const verifiedLunar = VERIFIED_IRANIAN_LUNAR_HOLIDAYS_BY_JALALI[jalaliKey];
  if (verifiedLunar) {
    holidays.push(...verifiedLunar);
  } else if (!(jalaliYear >= 1404 && jalaliYear <= 1406)) {
    // Algorithmic Lunar fallback for years outside verified lookup table (e.g. <= 1403 or >= 1407)
    const hijriKey = `${pad2(hijri.hm)}/${pad2(hijri.hd)}`;
    const matchedTitle = HIJRI_HOLIDAY_RULES[hijriKey];
    if (matchedTitle) {
      holidays.push({ title: matchedTitle, category: 'RELIGIOUS', calendar: 'HIJRI' });
    } else if (hijri.hm === 2 && (hijri.hd === 29 || hijri.hd === 30)) {
      // Last day of Safar is Martyrdom of Imam Reza (AS)
      const nextDayHijri = getHijriParts(new Date(safeDate.getTime() + 86400000));
      if (nextDayHijri.hm !== 2) {
        holidays.push({
          title: 'شهادت امام رضا (ع)',
          category: 'RELIGIOUS',
          calendar: 'HIJRI',
        });
      }
    }
  }

  if (isFriday && holidays.length === 0) {
    holidays.push({ title: 'جمعه (تعطیل هفتگی)', category: 'WEEKEND', calendar: 'WEEKLY' });
  }

  const occasions = [...(FIXED_SOLAR_OCCASIONS[jalaliMonthDay] || [])];
  const isHoliday = isFriday || holidays.some((h) => h.category !== 'WEEKEND');
  const nonWeekendHolidays = holidays.filter((h) => h.category !== 'WEEKEND');
  const primaryLabel =
    nonWeekendHolidays.length > 0
      ? nonWeekendHolidays.map((h) => h.title).join(' • ')
      : isFriday
        ? 'جمعه (تعطیل پایان هفته)'
        : occasions[0] || null;

  return {
    jalaliYear,
    jalaliMonth,
    jalaliDay,
    jalaliKey,
    jalaliMonthDay,
    tehranIsoDate: formatTehranIsoDate(safeDate),
    isFriday,
    isHoliday,
    holidays,
    occasions,
    primaryLabel,
    hijriLabel: hijri.label,
  };
}

/**
 * Computes milliseconds remaining until next 00:00:02 Asia/Tehran midnight
 */
export function msUntilNextTehranMidnight(now: Date = new Date()): number {
  const { hour, minute, second } = getTehranClockParts(now);
  const elapsedTodayMs = ((hour * 60 + minute) * 60 + second) * 1000 + now.getMilliseconds();
  const oneDayMs = 24 * 60 * 60 * 1000;
  return Math.max(1500, oneDayMs - elapsedTodayMs + 2000);
}

/**
 * React hook that stays automatically synchronized to the current Tehran calendar day
 * across Web, PWA, Android APK (Capacitor), and iOS IPA (WKWebView / Safari).
 */
export function useLiveTehranToday(): {
  today: Date;
  tehranIsoDate: string;
  jalaliDateKey: string;
} {
  const [tehranIsoDate, setTehranIsoDate] = useState<string>(() => getTehranClockParts().isoDate);
  const lastIsoRef = useRef(tehranIsoDate);

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;
    let capacitorHandle: { remove?: () => Promise<void> | void } | null = null;

    const checkRollover = () => {
      const currentIso = getTehranClockParts().isoDate;
      if (currentIso !== lastIsoRef.current) {
        lastIsoRef.current = currentIso;
        setTehranIsoDate(currentIso);
      }
    };

    const scheduleMidnight = () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      midnightTimer = setTimeout(() => {
        checkRollover();
        scheduleMidnight();
      }, msUntilNextTehranMidnight());
    };

    scheduleMidnight();
    const pollInterval = setInterval(checkRollover, 60_000);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        checkRollover();
        scheduleMidnight();
      }
    };
    const onFocusOrResume = () => {
      checkRollover();
      scheduleMidnight();
    };

    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('resume', onFocusOrResume);
    window.addEventListener('focus', onFocusOrResume);
    window.addEventListener('pageshow', onFocusOrResume);

    // Native Capacitor Android APK / iOS IPA foreground resume listener
    try {
      const capApp = (window as any)?.Capacitor?.Plugins?.App;
      if (capApp && typeof capApp.addListener === 'function') {
        const res = capApp.addListener('appStateChange', (state: { isActive?: boolean }) => {
          if (state?.isActive) onFocusOrResume();
        });
        if (res && typeof res.then === 'function') {
          res.then((h: any) => {
            capacitorHandle = h;
          }).catch(() => {});
        } else if (res && typeof res.remove === 'function') {
          capacitorHandle = res;
        }
      }
    } catch {
      // Ignore if running in standard browser
    }

    return () => {
      if (midnightTimer) clearTimeout(midnightTimer);
      clearInterval(pollInterval);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('resume', onFocusOrResume);
      window.removeEventListener('focus', onFocusOrResume);
      window.removeEventListener('pageshow', onFocusOrResume);
      try {
        capacitorHandle?.remove?.();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const [today, setToday] = useState<Date>(() => getTehranTodayDate());
  useEffect(() => {
    setToday(getTehranTodayDate());
  }, [tehranIsoDate]);

  const jalaliDateKey = toEnglishDigits(format(today, 'yyyy/MM/dd'));
  return { today, tehranIsoDate, jalaliDateKey };
}

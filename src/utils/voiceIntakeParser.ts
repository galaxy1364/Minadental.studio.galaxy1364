export interface ExtractedPatientVoiceFields {
  fileNumber?: string;
  firstName?: string;
  lastName?: string;
  nationalId?: string;
  mobile?: string;
  secondaryPhone?: string;
  address?: string;
  medications?: string;
  allergies?: string;
  medicalHistory?: string;
  notes?: string;
  diabetic?: boolean;
  bloodPressure?: boolean;
}

const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
const ARABIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

export function toEnglishDigits(input: string): string {
  let out = input || '';
  PERSIAN_DIGITS.forEach((d, idx) => {
    out = out.split(d).join(String(idx));
  });
  ARABIC_DIGITS.forEach((d, idx) => {
    out = out.split(d).join(String(idx));
  });
  return out;
}

/**
 * Parses a natural Persian spoken or typed intake transcript into structured clinical patient fields.
 * Supports free-form dictation such as:
 * "بیمار محمد کریمی کد ملی ۰۰۱۲۳۴۵۶۷۸ موبایل ۰۹۱۲۳۴۵۶۷۸۹ شماره دوم ۰۲۱۲۲۳۳۴۴۵۵ آدرس تهران خیابان ولیعصر پلاک ۱۰ دارو متفورمین حساسیت پنی‌سیلین توضیحات مراجعه جهت ایمپلنت"
 */
export function parsePersianPatientVoiceTranscript(rawTranscript: string): ExtractedPatientVoiceFields {
  const normalized = toEnglishDigits((rawTranscript || '').trim()).replace(/\s+/g, ' ');
  const result: ExtractedPatientVoiceFields = {};
  if (!normalized) return result;

  // 1. File Number (شماره پرونده)
  const fileNumMatch = normalized.match(/(?:شماره پرونده|پرونده)\s*[:،-]?\s*(MD-\d+|\d{3,8})/i);
  if (fileNumMatch?.[1]) {
    result.fileNumber = fileNumMatch[1].trim();
  }

  // 2. National ID (کد ملی 10 digits)
  const nationalIdMatch = normalized.match(/(?:کد ملی|شماره ملی)\s*[:،-]?\s*(\d{10})/);
  if (nationalIdMatch?.[1]) {
    result.nationalId = nationalIdMatch[1];
  }

  // 3. Mobile (موبایل 09xxxxxxxxx)
  const mobileExplicit = normalized.match(/(?:شماره موبایل|موبایل|همراه)\s*[:،-]?\s*(09\d{9})/);
  const mobileAny = normalized.match(/\b(09\d{9})\b/);
  if (mobileExplicit?.[1]) {
    result.mobile = mobileExplicit[1];
  } else if (mobileAny?.[1]) {
    result.mobile = mobileAny[1];
  }

  // 4. Secondary Phone (شماره دوم / تلفن ثابت / اضطراری)
  const secondaryMatch = normalized.match(
    /(?:شماره دوم|تلفن دوم|تلفن ثابت|شماره تماس دوم|شماره اضطراری|تلفن منزل)\s*[:،-]?\s*(0\d{9,10})/
  );
  if (secondaryMatch?.[1]) {
    result.secondaryPhone = secondaryMatch[1];
  } else {
    // Any landline 021... or second phone distinct from mobile
    const allPhones = Array.from(normalized.matchAll(/\b(0\d{10})\b/g)).map((m) => m[1]);
    const otherPhone = allPhones.find((p) => p !== result.mobile && p !== result.nationalId);
    if (otherPhone) {
      result.secondaryPhone = otherPhone;
    }
  }

  // 5. Patient Full Name (بیمار / نام و نام خانوادگی)
  const nameMatch = normalized.match(
    /(?:بیمار|نام و نام خانوادگی|نام کامل|اسم)\s*[:،-]?\s*([\u0600-\u06FF]+)\s+([\u0600-\u06FF]+)(?=\s+(?:کد ملی|شماره|موبایل|تلفن|آدرس|دارو|حساسیت|آلرژی|سابقه|توضیحات|$))/
  );
  if (nameMatch?.[1] && nameMatch?.[2]) {
    result.firstName = nameMatch[1].trim();
    result.lastName = nameMatch[2].trim();
  }

  // Boundary keywords for segment extraction
  const boundaryPattern =
    '(?=\\s+(?:کد ملی|شماره ملی|شماره موبایل|موبایل|شماره دوم|تلفن دوم|شماره تماس دوم|آدرس|نشانی|داروهای مصرفی|داروی مصرفی|دارو|حساسیت|آلرژی|سابقه پزشکی|سوابق پزشکی|توضیحات|یادداشت)|$)';

  // 6. Address (آدرس / نشانی)
  const addressRegex = new RegExp(`(?:آدرس|نشانی)(?:\\s+کامل)?\\s*[:،-]?\\s*(.+?)${boundaryPattern}`);
  const addressMatch = normalized.match(addressRegex);
  if (addressMatch?.[1]) {
    result.address = addressMatch[1].trim();
  }

  // 7. Medications (دارو / داروهای مصرفی)
  const medsRegex = new RegExp(`(?:داروهای مصرفی|داروی مصرفی|داروها|دارو)\\s*[:،-]?\\s*(.+?)${boundaryPattern}`);
  const medsMatch = normalized.match(medsRegex);
  if (medsMatch?.[1]) {
    result.medications = medsMatch[1].trim();
  }

  // 8. Allergies (حساسیت / آلرژی)
  const allergyRegex = new RegExp(`(?:حساسیت دارویی|حساسیت|آلرژی)\\s*(?:به)?\\s*[:،-]?\\s*(.+?)${boundaryPattern}`);
  const allergyMatch = normalized.match(allergyRegex);
  if (allergyMatch?.[1]) {
    result.allergies = allergyMatch[1].trim();
  }

  // 9. Medical History (سوابق پزشکی / سابقه پزشکی)
  const historyRegex = new RegExp(`(?:سوابق پزشکی|سابقه پزشکی|بیماری زمینه‌ای)\\s*[:،-]?\\s*(.+?)${boundaryPattern}`);
  const historyMatch = normalized.match(historyRegex);
  if (historyMatch?.[1]) {
    result.medicalHistory = historyMatch[1].trim();
  }

  // 10. Notes / Description (توضیحات / یادداشت)
  const notesRegex = new RegExp(`(?:توضیحات تکمیلی|توضیحات|یادداشت)\\s*[:،-]?\\s*(.+?)${boundaryPattern}`);
  const notesMatch = normalized.match(notesRegex);
  if (notesMatch?.[1]) {
    result.notes = notesMatch[1].trim();
  }

  // 11. Diabetic / Blood Pressure flags
  if (normalized.includes('دیابت')) {
    result.diabetic = true;
  }
  if (normalized.includes('فشار خون')) {
    result.bloodPressure = true;
  }

  // If the user dictated a pure address without keywords (e.g., inside the address voice button)
  if (
    !result.address &&
    !result.firstName &&
    !result.nationalId &&
    !result.mobile &&
    !result.medications &&
    (normalized.includes('خیابان') ||
      normalized.includes('بلوار') ||
      normalized.includes('کوچه') ||
      normalized.includes('پلاک') ||
      normalized.includes('واحد') ||
      normalized.includes('میدان'))
  ) {
    result.address = normalized;
  }

  return result;
}

/**
 * Starts browser Web Speech API (`fa-IR`) if supported; otherwise provides a callback hook.
 */
export function startPersianSpeechRecognition(options: {
  onResult: (transcript: string) => void;
  onError?: (message: string) => void;
  onEnd?: () => void;
}): { stop: () => void; supported: boolean } {
  const SpeechRecognitionCtor =
    typeof window !== 'undefined'
      ? (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
      : null;

  if (!SpeechRecognitionCtor) {
    options.onError?.('مرورگر فعلی از میکروفون زنده پشتیبانی نمی‌کند؛ متن صوتی را در کادر هوشمند وارد یا ویرایش کنید.');
    options.onEnd?.();
    return { stop: () => {}, supported: false };
  }

  try {
    const recognition = new SpeechRecognitionCtor();
    recognition.lang = 'fa-IR';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event: any) => {
      const text = event?.results?.[0]?.[0]?.transcript;
      if (text) {
        options.onResult(text);
      }
    };
    recognition.onerror = () => {
      options.onError?.('تشخیص گفتار متوقف شد. می‌توانید متن را مستقیم اصلاح و اعمال کنید.');
    };
    recognition.onend = () => {
      options.onEnd?.();
    };
    recognition.start();
    return {
      stop: () => {
        try {
          recognition.stop();
        } catch {
          // ignore
        }
      },
      supported: true,
    };
  } catch {
    options.onEnd?.();
    return { stop: () => {}, supported: false };
  }
}

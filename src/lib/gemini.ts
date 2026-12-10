import { GoogleGenAI } from '@google/genai';

export interface ClinicAiContext {
  patientsCount: number;
  todayAppointmentsCount: number;
  pendingChequesCount: number;
  pendingChequesAmount: number;
  overdueInstallmentsCount: number;
  delayedLabsCount: number;
  lowStockCount: number;
  totalRevenue: number;
  totalDoctorShare: number;
  activeDebtorsSummary: string;
}

export async function generateClinicAiResponse(
  prompt: string,
  context: ClinicAiContext
): Promise<string> {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const systemInstruction = `شما «دستیار هوشمند مینادنتال» هستید؛ یک مشاور حرفه‌ای مدیریت کلینیک دندانپزشکی، مالی، نوبت‌دهی و یادآوری در ایران.
همیشه به زبان فارسی روان، دقیق، کاربردی و کوتاه پاسخ دهید.
اعداد را با خوانایی مناسب (تومان) بنویسید و بر اساس آمار واقعی کلینیک که در ادامه می‌آید راهنمایی عملی بدهید.
هرگز آمار جعلی نسازید؛ اگر داده‌ای در خلاصه نیست صریحاً بگویید.
محدودیت الزامی: شما صرفاً نقش مشاوره‌ای و تولید پیش‌نویس دارید و هرگز بدون تأیید صریح کاربر مجاز هیچ پرونده بیمار، درمان، نوبت یا سند مالی را تغییر نمی‌دهید؛ در پاسخ‌های خود نیز هرگز ادعا نکنید تغییری به‌صورت خودکار ثبت شده است.

خلاصه لحظه‌ای کلینیک (فقط آمار تجمیعی مجاز بدون اطلاعات هویتی حساس):
- تعداد کل بیماران: ${context.patientsCount}
- نوبت‌های امروز: ${context.todayAppointmentsCount}
- چک‌های پاس‌شونده در انتظار وصول: ${context.pendingChequesCount} فقره به مبلغ ${context.pendingChequesAmount.toLocaleString('en-US')} تومان
- اقساط معوقه: ${context.overdueInstallmentsCount} قسط
- سفارش‌های لابراتوار دارای تأخیر: ${context.delayedLabsCount} مورد
- اقلام انبار زیر حد مجاز: ${context.lowStockCount} قلم
- کل درآمد وصول‌شده ثبت‌شده: ${context.totalRevenue.toLocaleString('en-US')} تومان
- کل سهم پزشکان از کارکرد: ${context.totalDoctorShare.toLocaleString('en-US')} تومان
- خلاصه بدهکاران و موارد مهم: ${context.activeDebtorsSummary || 'مورد فوری ثبت نشده است'}`;

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: prompt,
    config: {
      systemInstruction,
    },
  });

  return response.text?.trim() || 'پاسخی از سرویس هوشمند دریافت نشد.';
}

# وضعیت جامع پروژه مینادنتال (Master Project State)

- **نام رسمی برنامه:** مینادنت / مینادنتال (`9a2f8d10-94c2-4cda-ad5b-48b6216edb7a`)
- **نسخه سند:** `2.5.0` | **تاریخ تطبیق واقعی با کد:** `2026-12-10`
- **معماری واقعی مستقر:** React 19 + Vite 6 + Tailwind CSS + Express (`server.ts`) + Cloud SQL PostgreSQL (`ai-studio-9a2f8d10`, `us-west1`, 19 جدول Drizzle) + Firebase Auth + Server-Side Gemini 4 AI (`/api/ai/chat`) + PWA (`vite-plugin-pwa`)
- **اثرانگشت فعلی کد (SHA-256):** `ebbe55e66a843b7760682499387ef22eba8ac9076e8769003e59e23ee79ff9ec` (`113` فایل مخزن به‌جز `node_modules`/`dist`/`.git`/`.vite`، `NO_GIT_REPO`)
- **پروتکل اجباری حاکم:** `docs/MINADENT_DELIVERY_PROTOCOL.md` (قفل‌شده — نسخه ۱.۰)
- **دفتر پیگیری شناسه‌ها:** `docs/TRACEABILITY_LEDGER.md`
- **قفل انتشار:** `NO PUSH — NO MERGE — NO RELEASE — NO DEPLOY`

## ۱. وضعیت تأییدشده زیرساخت، اسکلت مشترک و بسته‌های `MD-WP-0001` تا `MD-WP-0005`
- **زیرساخت پایگاه داده:** ۱۹ جدول واقعی در Cloud SQL PostgreSQL به همراه ۱۶ ستون `tracking_code` / `idempotency_key` روی ۸ جدول کلیدی (`appointments`, `treatment_records`, `finance_transactions`, `cheques`, `installment_plans`, `lab_orders`, `implant_cases`, `doctor_payouts`)، با **صفر** شنونده غیرمجاز Firestore `onSnapshot` در کل برنامه.
- **اسکلت مشترک، PWA و ناوبری:** داک بالا/پایین RTL با دکمه‌های واقعی تماس ورودی (`TopBar` Caller ID Lookup)، جست‌وجوی سراسری تمام کدهای پیگیری، حساب کاربری با دکمه دائمی نصب PWA آیفون/اندروید (`PWAInstallButton`)، `viewport-fit=cover` با قابلیت زوم رادیوگرافی، شمارنده‌های زنده `BottomDock` و ۱۶ ماژول فعال بدون صفحه Placeholder.
- **بسته‌های `MD-WP-0001` تا `MD-WP-0004` (تأییدشده):** سخت‌سازی درمان، چک و اقساط، نوبت‌دهی و رزرو آنلاین، هوش مصنوعی با مرز تأیید کاربر، کدهای پیگیری غیرهویتی `TRT-/PAY-/CHQ-/INS-/APT-/LAB-/IMP-/DPO-`، Idempotency کامل در Store و Cloud SQL و گزارش‌های چاپی رسمی A4 امن (`MD-BUG-0001..0011` رفع شد).
- **بسته `MD-WP-0005` (تأییدشده در `MD-RUN-000011`):**
  - حذف آخرین شنونده منسوخ Firestore (`onSnapshot`) از `Dashboard.tsx` و محاسبه ۱۰۰٪ درآمد ماهانه از Store زنده (رفع `MD-BUG-0012`).
  - دکمه نصب دائمی PWA (`PWAInstallButton` + `usePWAInstall` + مودال راهنمای فارسی iOS Safari) در `Settings.tsx` و `TopBar.tsx` + اصلاح `viewport-fit=cover` در `index.html` (رفع `MD-BUG-0013`).
  - حذف امکان ارتقای نقش غیرمجاز در `HR.tsx` و قفل RBAC روی بازیابی JSON و خروجی‌های مالی CSV در `Settings.tsx` (رفع `MD-BUG-0014`).
  - افزودن فیلد هزینه لابراتوار و مدت، ویرایش درجای تعرفه خدمات، تأیید دو مرحله‌ای حذف در تنظیمات/انبار/پرسنل، محافظت موجودی منفی انبار و چاپ رسمی A4 گزارش کسری و انقضای انبار (رفع `MD-BUG-0015`).
  - افزودن تشخیص تماس ورودی (`TopBar` ← `Appointments` ← `AddAppointmentModal`) با پشتیبانی اعداد فارسی/لاتین/`+98` و پیشنهاد یک‌کلیکی ثبت نوبت برای بیمار موجود یا جدید (رفع `MD-BUG-0016`).
  - بازتولید pre-fix (`MD-RUN-000010`: `5/5 FAIL`) و تأیید post-fix (`MD-RUN-000011`: `63/63 PASS` در ۱۱/۱۱ فایل آزمون، 0 skipped، `tsc --noEmit`، `vite build` و 6/6 Live HTTP Smoke شامل آیکون‌ها و manifest).

## ۲. نقطه ادامه و گام پیشنهادی بعدی
- **گام بعدی:** آزمایش میدانی توسط مالک روی گوشی واقعی آیفون (Safari ← Add to Home Screen) و اندروید (Chrome ← Install App) برای تأیید نهایی دستگاه فیزیکی (لمس چارت پالمر، تماس ورودی، ثبت درمان/چک/لابراتوار و چاپ A4) و سپس اعلام مجوز انتشار در صورت تأیید.

## ۳. بررسی‌های خارج از دسترس این محیط (شفافیت بند ۲۸ و ۳۶)
- مخزن Git محلی/راه‌دور، Push، Merge، CI ابری و Deploy در این محیط فعال نیست (`NO_GIT_REPO` + قفل انتشار بند ۳۶).
- تست دستگاه فیزیکی واقعی آیفون (iOS Safari) و اندروید (نصب واقعی PWA، دوربین، میکروفن، اعلان واقعی سیستم‌عامل) نیازمند دستگاه فیزیکی مالک است (`BLOCKED` در محیط ابری).

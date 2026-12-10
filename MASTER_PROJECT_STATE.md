# وضعیت جامع پروژه مینادنتال (Master Project State)

- **نام رسمی برنامه:** مینادنت / مینادنتال (`9a2f8d10-94c2-4cda-ad5b-48b6216edb7a`)
- **نسخه سند:** `2.6.0` | **تاریخ تطبیق واقعی با کد:** `2026-12-10`
- **معماری واقعی مستقر:** React 19 + Vite 6 + Tailwind CSS + Express (`server.ts`) + Cloud SQL PostgreSQL (`ai-studio-9a2f8d10`, `us-west1`, 19 جدول Drizzle) + Firebase Auth + Server-Side Gemini 4 AI (`/api/ai/chat`) + PWA (`vite-plugin-pwa`)
- **اثرانگشت فعلی کد (SHA-256):** `e4716e4927e0add59bf1d43fcaa30f4dffdea6378382717aeb8c324b90b368d8` (`113` فایل مخزن به‌جز `node_modules`/`dist`/`.git`/`.vite`، `NO_GIT_REPO`)
- **پروتکل اجباری حاکم:** `docs/MINADENT_DELIVERY_PROTOCOL.md` (قفل‌شده — نسخه ۱.۰)
- **دفتر پیگیری شناسه‌ها:** `docs/TRACEABILITY_LEDGER.md`
- **قفل انتشار:** `NO PUSH — NO MERGE — NO RELEASE — NO DEPLOY`

## ۱. وضعیت تأییدشده زیرساخت، اسکلت مشترک و بسته‌های `MD-WP-0001` تا `MD-WP-0006`
- **زیرساخت پایگاه داده:** ۱۹ جدول واقعی در Cloud SQL PostgreSQL به همراه ۱۶ ستون `tracking_code` / `idempotency_key` روی ۸ جدول کلیدی (`appointments`, `treatment_records`, `finance_transactions`, `cheques`, `installment_plans`, `lab_orders`, `implant_cases`, `doctor_payouts`)، با **صفر** شنونده غیرمجاز Firestore `onSnapshot` و **صفر** فایل `Placeholder` مرده در کل برنامه.
- **اسکلت مشترک، PWA و ناوبری:** داک بالا/پایین RTL با تماس ورودی (`TopBar` Caller ID Lookup)، کشوی یادآوری هوشمند با جداسازی کامل RBAC مالی و قفل دوبار لمس (`NotificationsPopover`)، جست‌وجوی سراسری تمام کدهای پیگیری، نصب دائمی PWA آیفون/اندروید (`PWAInstallButton`)، `viewport-fit=cover` با قابلیت زوم رادیوگرافی و ۱۶ ماژول فعال واقعی.
- **بسته‌های `MD-WP-0001` تا `MD-WP-0005` (تأییدشده):** سخت‌سازی درمان، چک و اقساط، نوبت‌دهی و رزرو آنلاین، هوش مصنوعی با مرز تأیید کاربر، کدهای پیگیری غیرهویتی `TRT-/PAY-/CHQ-/INS-/APT-/LAB-/IMP-/DPO-`، Idempotency کامل در Store و Cloud SQL، حذف کامل Firestore `onSnapshot`، انطباق PWA، سخت‌سازی `HR`/`Settings`/`Inventory`، تشخیص تماس ورودی و گزارش‌های چاپی رسمی A4 امن (`MD-BUG-0001..0016` رفع شد).
- **بسته `MD-WP-0006` (تأییدشده در `MD-RUN-000013`):**
  - قفل RBAC مالی (`canViewFinance`)، تأیید دو مرحله‌ای حذف، قفل دوبار لمس پرداخت قسط و چاپ رسمی A4 در `PersonalFinance.tsx` (رفع `MD-BUG-0017`).
  - قفل RBAC تغییرات قرارداد (`canEditPrices`) با حفظ محاسبه‌گر سهم بیمه برای پذیرش، تأیید دو مرحله‌ای حذف و چاپ رسمی فهرست قراردادها در `Insurances.tsx` (رفع `MD-BUG-0018`).
  - فیلتر نوع گرافی (`OPG`/`PA`/`CBCT`/`INTRAORAL`/`DOCUMENT`)، جست‌وجوی پرونده/دندان با پشتیبانی اعداد فارسی (`toEnglishDigits`)، تأیید دو مرحله‌ای حذف رادیوگرافی بالینی و زوم/دانلود در Lightbox در `Imaging.tsx` (رفع `MD-BUG-0019`).
  - فیلتر واقعی چکاپ ۶ ماهه (`>= 180` روز بدون ویزیت) بر اساس `treatmentRecords` و `appointments` غیرلغوشده، جست‌وجوی مخاطب و قفل دوبار کلیک ساخت کمپین در `CRMView.tsx` (رفع `MD-BUG-0020`).
  - جداسازی کامل RBAC مالی در `NotificationsPopover.tsx` (حذف اعلان‌ها، تب‌ها و دکمه‌های مالی برای نقش‌های فاقد `canViewFinance`) به همراه قفل دوبار لمس اقدامات سریع و حذف فایل مرده `src/pages/modules/Placeholder.tsx` (رفع `MD-BUG-0021`).
  - بازتولید pre-fix (`MD-RUN-000012`: `5/5 FAIL`) و تأیید post-fix (`MD-RUN-000013`: `68/68 PASS` در ۱۲/۱۲ فایل آزمون، 0 skipped، `tsc --noEmit`، `vite build` و 6/6 Live HTTP Smoke).

## ۲. نقطه ادامه و گام پیشنهادی بعدی
- **گام بعدی:** تمام ۱۶ ماژول بالینی و مدیریتی برنامه اکنون سخت‌سازی و با ۶۸ آزمون خودکار + Cloud SQL زنده تأیید شده‌اند؛ گام نهایی آزمایش میدانی مالک روی گوشی واقعی آیفون (Safari ← Add to Home Screen) و اندروید (Chrome ← Install App) برای تأیید نهایی دستگاه فیزیکی (لمس چارت پالمر، تماس ورودی، ثبت درمان/چک/لابراتوار/رادیوگرافی و چاپ A4) و سپس اعلام مجوز انتشار است.

## ۳. بررسی‌های خارج از دسترس این محیط (شفافیت بند ۲۸ و ۳۶)
- مخزن Git محلی/راه‌دور، Push، Merge، CI ابری و Deploy در این محیط فعال نیست (`NO_GIT_REPO` + قفل انتشار بند ۳۶).
- تست دستگاه فیزیکی واقعی آیفون (iOS Safari) و اندروید (نصب واقعی PWA، دوربین، میکروفن، اعلان واقعی سیستم‌عامل) نیازمند دستگاه فیزیکی مالک است (`BLOCKED` در محیط ابری).

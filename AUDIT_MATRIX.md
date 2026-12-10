# ماتریس ممیزی و پوشش آزمون مینادنتال (Audit Matrix)

- **نسخه:** `2.2.0` | **تاریخ تطبیق با کد واقعی:** `2026-12-10`
- **اثرانگشت فعلی کد:** `SHA-256: 51823670b02cb37cec197de7b97e9f572e4a485995c65100cb2f6c1dc284bd5d` (`109` فایل مخزن)
- **مرجع پیگیری:** `docs/TRACEABILITY_LEDGER.md` | **پروتکل:** `docs/MINADENT_DELIVERY_PROTOCOL.md`

| ماژول / دامنه | وضعیت فعلی | پیاده‌سازی واقعی کد و دیتابیس | پوشش تست (`MD-RUN-000005`) | کارهای باز و شناسه |
| :--- | :--- | :--- | :--- | :--- |
| **زیرساخت و Cloud SQL** | `VERIFIED` | ۱۹ جدول PostgreSQL (`src/db/schema.ts`) + ۱۰ ستون `tracking_code` / `idempotency_key` تأییدشده در `information_schema.columns` | `PASS` (18-table live CRUD + idempotency round-trip روی درمان، تراکنش، چک و اقساط) | ندارد (پایدار) |
| **احراز هویت و RBAC** | `VERIFIED` | Firebase Auth + `ensurePermission` سمت سرور (`EDIT_PRICES`, `MANAGE_STAFF`, `VIEW_FINANCE`, `RECORD_TREATMENTS`) + گارد کلاینت | `PASS` (27 endpoints + RBAC matrix + UI SECRETARY block) | ممیزی تفکیک دسترسی نوبت و مالی منشی در `MD-WP-0003` |
| **پرونده بیماران** | `VERIFIED` | CRUD کامل + بیمه + تایم‌لاین + چاپ قبض/نسخه + نمایش کد پیگیری `TRT-/PAY-/CHQ-/INS-` + فیلتر واقعی ۳۰ روز اخیر + صفحه‌بندی ۴۸تایی | `PASS` (`MD-TC-0001-04`, `MD-TC-0002-02`, `MD-TC-0002-04` روی ۵۰۰ بیمار) | ندارد |
| **چارت دندان و درمان** | `VERIFIED` | چارت پالمر دائمی/شیری + انتخاب اجباری پزشک + قفل دوبار لمس و Idempotency + مبلغ خالص پس از تخفیف + کد پیگیری `TRT-` | `PASS` (`MD-TC-0001-01..05`, رفع `MD-BUG-0001..0003`) | تست لمس واقعی روی موبایل فیزیکی (`BLOCKED` در محیط ابری) |
| **نوبت‌دهی و تقویم ایرانی** | `VERIFIED` | `date-fns-jalali` + تشخیص تداخل یونیت/پزشک/بیمار + پایداری روی ۶۰۰ نوبت | `PASS` (Conflict boundary matrix + `MD-TC-0002-04`) | Idempotency و کد پیگیری نوبت `APT-` (پیشنهاد `MD-WP-0003`) |
| **مالی، چک، اقساط و سهم پزشک** | `VERIFIED` | سهم پزشک مستقل از بدهی + چک پاس‌شونده و ضمانت + Idempotency و قفل دوبار لمس کامل روی ثبت/وصول چک و ثبت/پرداخت اقساط + کد پیگیری `PAY-/CHQ-/INS-` و جست‌وجو | `PASS` (150-loop invariants + `MD-TC-0001-02..04` + `MD-TC-0002-01..05` + live DB) | ندارد |
| **لابراتوار و ایمپلنت** | `VERIFIED` | پایپ‌لاین واقعی + یادآوری خودکار + دایرکتوری + `idempotency_key` جلوگیری از ثبت تکراری | `PASS` (UI + Live Reminders + DB + `MD-TC-0001-02`) | ندارد |
| **انبار، بیمه، تصاویر، CRM، مالی شخصی** | `VERIFIED` | CRUD واقعی + فشرده‌سازی تصاویر + لینک واتساپ/پیامک | `PASS` (UI + DB + Reminders روی حجم داده بالا) | ندارد |
| **هوش مصنوعی کلینیک** | `VERIFIED` | سرورساید `gemini-4-hydrogen` (`/api/ai/chat`) | `PASS` (401 auth gate + UI) | ممیزی مرز پیشنهاد و تایید کاربر در `MD-WP-0003` (بند ۲۰) |
| **PWA و دستگاه فیزیکی** | `PARTIAL_DEVICE_PENDING` | `vite-plugin-pwa` + آیکون‌های iOS/Android + OfflineIndicator + شیم بدون WebSocket در حالت dev | `PASS` (HTTP manifest, `/@vite/client`, `/api/health`) | تست دستگاه واقعی آیفون/اندروید (`BLOCKED` در محیط ابری) |

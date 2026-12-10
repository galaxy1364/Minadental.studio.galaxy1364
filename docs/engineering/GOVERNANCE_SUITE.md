# مجموعه جامع مستندات مهندسی، برابری پلتفرم‌ها و کشف کمبودها (`MD-EXT-DOCS-001`)

این سند مرجع یکپارچه بیست‌ودو دفتر مهندسی موضوع بند ۶۵ قانون اساسی (`MD-GLOBAL-QA-002`) است و مستقیماً به کد واقعی و شواهد اجرایی `docs/TRACEABILITY_LEDGER.md` متصل است.

---

## ۱. معماری چندپلتفرمی و ماتریس ساخت (`MULTIPLATFORM_ARCHITECTURE` & `PLATFORM_BUILD_MATRIX`)

- **هسته مشترک (`Single Source of Truth`):**
  - منطق مالی، سهم پزشک، Z-Report، صیادی ۱۶ رقمی و دفتر لابراتوار: `src/utils/financeEngine.ts`
  - منطق تداخل نوبت‌دهی و اسلات‌های زمانی: `src/utils/appointmentEngine.ts`
  - سیستم طراحی و ۱۸ تم رنگی غیرتکراری: `src/config/moduleThemes.ts` + `src/index.css`
  - چاپ رسمی A4 راست‌به‌چپ امن (بدون پاپ‌آپ و با Escape کامل HTML): `src/utils/exportPrint.ts`
  - اسکیمای پایگاه داده Cloud SQL PostgreSQL (۱۹ جدول Drizzle): `src/db/schema.ts`

| پلتفرم / خروجی | شناسه ساخت (`Build ID`) | ابزار / پیکربندی در مخزن | وضعیت ساخت در محیط فعلی | وضعیت امضا و تست دستگاه فیزیکی |
| :--- | :--- | :--- | :--- | :--- |
| **Web Application (SPA + Express API)** | `MD-BUILD-WEB-000009` | `vite.config.ts`, `server.ts`, `dist/` | `READY` (`PASS` در `vite build` و `7/7` HTTP Smoke) | اجرا در مرورگر تأیید شد |
| **PWA (iOS Safari & Android Chrome)** | `MD-BUILD-PWA-000009` | `dist/manifest.webmanifest` (۴ میانبر، ۳ آیکون، Maskable)، Workbox SW | `READY` (`PASS` در `npm run mobile:check`) | نصب واقعی روی گوشی فیزیکی: `BLOCKED` (نیازمند دستگاه مالک) |
| **Android APK & AAB** | `MD-BUILD-ANDROID-000009` | `capacitor.config.ts` (`ir.minadental.clinic`) + `public/.well-known/assetlinks.json` | `CONFIG_VERIFIED` / باینری `.apk`/`.aab`: `BLOCKED` (نبود Android SDK/Gradle در کانتینر لینوکس ابری) | امضای Keystore و نصب فیزیکی: `BLOCKED` |
| **iOS XCArchive & IPA** | `MD-BUILD-IOS-000009` | `capacitor.config.ts` (`ir.minadental.clinic`) + پل هپتیک بومی در `src/utils.ts` | `CONFIG_VERIFIED` / باینری `.ipa`: `BLOCKED` (نبود macOS/Xcode و گواهی Apple در محیط ابری) | امضای Apple و TestFlight: `BLOCKED` |
| **Cloud SQL PostgreSQL Database** | `MD-BUILD-DB-000009` | `ai-studio-9a2f8d10` (`us-west1`), ۱۹ جدول، ۱۶ ستون پیگیری/یکتایی | `READY` (`PASS` در تست زنده CRUD و `information_schema`) | پایدار |

---

## ۲. ماتریس برابری قابلیت‌ها (`FEATURE_PARITY_MATRIX` — `MD-PARITY-001`)

| شناسه برابری | قابلیت کلیدی | Web | PWA | Android (Capacitor/TWA) | iOS (Capacitor) | API & Cloud SQL | RBAC | پوشش تست خودکار |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `MD-PARITY-DASH-000001` | داشبورد فرماندهی Bento 2026 نقش‌محور + گرید زنده ۳ یونیت + صف کارهای فوری | کامل | کامل | کامل (هسته مشترک) | کامل (هسته مشترک) | کامل | `canViewFinance` | `MD-TC-0007-01..04` |
| `MD-PARITY-CHART-000001` | چارت پالمر دائمی/شیری + خلاصه وضعیت دهان + تاریخچه دندان + جریان ۳ کلیک صندلی | کامل | کامل | کامل (هسته مشترک) | کامل (هسته مشترک) | کامل (`TRT-`) | `canRecordTreatments` | `MD-TC-0001-01..05`, `MD-TC-0009-01..02` |
| `MD-PARITY-SCHED-000001` | نوبت‌دهی: فهرست + تایم‌لاین روزانه ۳ یونیت + نمای ۷ روزه جلالی + فیلتر پزشک + رزرو اسلات خالی | کامل | کامل | کامل (هسته مشترک) | کامل (هسته مشترک) | کامل (`APT-`) | `canManageAppointments` | `MD-TC-0003-01..03`, `MD-TC-0009-03..04` |
| `MD-PARITY-FIN-000001` | مالی: Z-Report بستن صندوق + مغایرت پوز/نقد + صیادی ۱۶ رقمی + دفتر لابراتوار + سهم پزشک | کامل | کامل | کامل (هسته مشترک) | کامل (هسته مشترک) | کامل (`PAY-/CHQ-/INS-/DPO-`) | `canViewFinance` | `MD-TC-0002-01..05`, `MD-TC-0008-03..05` |
| `MD-PARITY-HAPTIC-000001` | بازخورد لمسی کلیدها (`triggerHaptic`) | Web Vibration | Web Vibration | `Capacitor.Plugins.Haptics` | `Capacitor.Plugins.Haptics` (fallback روی iOS Safari) | N/A | عمومی | `MD-TC-0008-01` |

---

## ۳. رجیستری کشف و رفع کمبودها (`GAP_REGISTRY` & `CONTINUOUS_UPGRADE_LOG` — `MD-GAP-001`)

| شناسه کمبود (`Gap ID`) | دامنه | شرح کمبود کشف‌شده در ممیزی | وضعیت | بسته و آزمون اثبات رفع |
| :--- | :--- | :--- | :--- | :--- |
| `MD-GAP-UI-000001` | سیستم طراحی و ناوبری | نبود ۱۸ رنگ غیرتکراری یکپارچه، داک Liquid Glass و پل هپتیک بومی Capacitor | `RESOLVED` | `MD-WP-0008` (`MD-TC-0008-01`) |
| `MD-GAP-MOBILE-000001` | بسته‌بندی موبایل | نبود میانبرهای PWA (`shortcuts`)، `capacitor.config.ts`، `assetlinks.json` و `mobile:check` | `RESOLVED` | `MD-WP-0008` (`MD-TC-0008-02`) |
| `MD-GAP-FIN-000001` | مالی و صندوق | نبود قفل RBAC روی `Finance.tsx`، نبود Z-Report بستن صندوق، صیادی ۱۶ رقمی و دفتر حساب لابراتوار | `RESOLVED` | `MD-WP-0008` (`MD-TC-0008-03..05`) |
| `MD-GAP-CLINICAL-000001` | چارت پالمر و درمان | نبود نوار خلاصه وضعیت بالینی دندان‌های بیمار روی چارت، نبود نشانگر و تاریخچه درمانی هر دندان، و نبود حالت سریع «۳ کلیک صندلی» | `RESOLVED` | `MD-WP-0009` (`MD-TC-0009-01..02`) |
| `MD-GAP-SCHED-000001` | تقویم و نوبت‌دهی | نبود تایم‌لاین ساعتی روزانه ۳ یونیت با رزرو یک‌کلیکی اسلات خالی، نبود نمای ۷ روزه هفتگی جلالی، نبود فیلتر پزشک و نبود گارد `canManageAppointments` روی تغییر وضعیت در نمای یونیت | `RESOLVED` | `MD-WP-0009` (`MD-TC-0009-03..04`) |
| `MD-GAP-GOV-000001` | حاکمیت مهندسی و CI | نبود اسناد رسمی الحاقیه `002` (`MINADENT_CONSTITUTION_V2.md`, `AGENTS.md`, `RELEASE_MANIFEST.json`, `.github/workflows/quality-gate.yml`) | `RESOLVED` | `MD-WP-0009` (`MD-TC-0009-05`) |
| `MD-GAP-DEVICE-000001` | بیلد بومی و آزمایشگاه دستگاه | نیاز به کامپایل باینری امضاشده `.apk`/`.aab`/`.ipa` در Android Studio / macOS Xcode و تست روی گوشی فیزیکی | `OPEN_BLOCKED_BY_CLOUD_SANDBOX` | ثبت شفاف در `RELEASE_MANIFEST.json` |

---

## ۴. سازگاری API، استانداردها، ایمنی هوش مصنوعی و برنامه بازگشت (`API_COMPATIBILITY`, `STANDARDS`, `AI_SAFETY`, `ROLLBACK_PLAN`)

- **سازگاری API و اسکیما (`MD-VERSION-COMPAT-001`):** تمام ۱۶ ستون جدید `tracking_code` و `idempotency_key` در Cloud SQL به‌صورت `NULLABLE` با الگوی امن Expand اضافه شده‌اند تا کلاینت‌های قدیمی و رکوردهای قبلی بدون خطا کار کنند.
- **ایمنی هوش مصنوعی (`MD-AI-SAFETY-001`):** در `src/pages/AIAssistant.tsx` و `src/lib/gemini.ts` هیچ نام یا شماره تلفنی از بدهکاران ارسال نمی‌شود، بنر مرز داده مجاز نمایش داده می‌شود و هر اقدام پیشنهادی ابتدا پیش‌نویس شده و نیازمند کلیک تأیید صریح کاربر مجاز است (`MD-TC-0003-04`).
- **استانداردها (`MD-STANDARDS-001`):** رعایت WCAG 2.2 AA (کنتراست دوگانه تیره/روشن، هدف لمسی ۴۴px+)، OWASP API Security (توکن Bearer، ماتریس RBAC، کوئری‌های پارامتری، Escape کامل HTML در چاپ)، و Apple HIG / Android Adaptive Guidelines (`viewport-fit=cover`، Safe Area، Liquid Glass).
- **برنامه بازگشت (`ROLLBACK_PLAN`):** هر بسته کاری دارای اثرانگشت SHA-256 پیش و پس از تغییر در `docs/TRACEABILITY_LEDGER.md` است و تغییرات دیتابیس فاقد هرگونه دستور مخرب (`DROP`/`TRUNCATE`) هستند.

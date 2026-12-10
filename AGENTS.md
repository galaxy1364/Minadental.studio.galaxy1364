# سامانه مهندسی چندنقشی و رجیستری مهارت‌های مینادنتال (`AGENTS.md`)

- **شناسه سند:** `MD-AGENT-001` / `MD-SKILL-001` / `MD-SKILL-STRUCTURE-001` / `MD-AGENT-SEC-001` / `MD-ORCHESTRATION-001`
- **مدل و محیط اجرایی فعلی:** تک‌عاملی مرحله‌ای در محیط ابری لینوکس AI Studio (مطابق بند ۴۹ قانون اساسی: اجرای مرحله‌ای قابل ردیابی نقش‌های تخصصی بدون ادعای چندعاملی موازی کاذب)
- **سیاست امنیتی (`MD-AGENT-SEC-001`):** اصل حداقل دسترسی (`Least Privilege`)، جداسازی کامل کلیدها در `process.env` سرور، ممنوعیت ارسال PII بیمار به هوش مصنوعی و الزام تأیید انسانی (`Human Approval`) پیش از هر اقدام ثبتی.

---

## ۱. رجیستری نقش‌های مهندسی فعال (`AGENT_REGISTRY`)

| شناسه نقش (`Agent Role ID`) | عنوان نقش | دامنه مسئولیت | وضعیت در Release Train فعلی | مدرک اجرایی |
| :--- | :--- | :--- | :--- | :--- |
| `MD-AGENT-ARCH-000001` | Chief Software Architect & SSOT Guardian | معماری یکپارچه Web/PWA/APK/IPA + Express + Cloud SQL PostgreSQL (۱۹ جدول) | `VERIFIED` | `MASTER_PROJECT_STATE.md`, `src/db/schema.ts` |
| `MD-AGENT-CLINICAL-000001` | Dental Workflow & Clinical Safety Reviewer | چارت پالمر دائمی/شیری، جریان ۳ کلیک صندلی، تاریخچه دندان، بنر هشدار ایمنی پزشکی، انتخاب اجباری پزشک | `VERIFIED` | `src/components/DentalChart.tsx`, `src/pages/Treatments.tsx`, `src/__tests__/mdWp0009.test.tsx` |
| `MD-AGENT-SCHED-000001` | Reception & Multi-Chair Timeline Engineer | تایم‌لاین روزانه ۳ یونیت، نمای هفتگی جلالی، رزرو یک‌کلیکی اسلات خالی، موتور تداخل و تماس ورودی | `VERIFIED` | `src/pages/Appointments.tsx`, `src/components/AddAppointmentModal.tsx`, `src/utils/appointmentEngine.ts` |
| `MD-AGENT-FINANCE-000001` | Financial Integrity Auditor | استقلال سهم پزشک، Z-Report بستن صندوق، صیادی ۱۶ رقمی، دفتر حساب لابراتوار و Idempotency مالی | `VERIFIED` | `src/utils/financeEngine.ts`, `src/pages/Finance.tsx`, `src/__tests__/mdWp0008.test.tsx` |
| `MD-AGENT-DESIGN-000001` | UI/UX & RTL Design System Engineer | ۱۸ تم رنگی غیرتکراری، Liquid Glass 2026، کاشی‌های کیوبانک ۲ستونه، هپتیک لمسی `.tactile-key` | `VERIFIED` | `src/config/moduleThemes.ts`, `src/components/layout/BottomDock.tsx`, `src/index.css` |
| `MD-AGENT-MOBILE-000001` | PWA, Android APK & iOS IPA Packaging Engineer | مانیفست PWA با ۴ میانبر، `capacitor.config.ts` (`ir.minadental.clinic`)، `assetlinks.json` و `mobile:check` | `VERIFIED` (باینری امضاشده `.apk`/`.ipa`: `BLOCKED` در لینوکس ابری) | `vite.config.ts`, `capacitor.config.ts`, `scripts/mobile-package.mjs` |
| `MD-AGENT-SEC-000001` | Security, RBAC & AI Safety Auditor | گارد Firebase Admin در ۲۷ مسیر API، جداسازی RBAC مالی (`canViewFinance`)، مرز پیش‌نویس هوش مصنوعی | `VERIFIED` | `server.ts`, `src/pages/AIAssistant.tsx`, `src/__tests__/clinicSystem.test.ts` |
| `MD-AGENT-QA-000001` | Independent Test Automation & Regression Reviewer | چرخه اثبات شکست پیش از اصلاح (`Pre-Fix FAIL`) و تأیید کامل ۱۵ فایل آزمون + Live HTTP Smoke | `VERIFIED` | `docs/TRACEABILITY_LEDGER.md`, `src/__tests__/mdWp0001..0009.test.tsx` |

---

## ۲. رجیستری مهارت‌های معتبر و اجراشده (`AGENT_SKILL_REGISTRY`)

| شناسه مهارت (`Skill ID`) | نام و مسیر مهارت | منبع و اعتبار | وضعیت | شواهد اجرا در پروژه |
| :--- | :--- | :--- | :--- | :--- |
| `MD-SKILL-DESIGN-000001` | `frontend-design` (`/skills/system_skills/frontend_design/SKILL.md` + `references/3_saas_dashboard.md`) | AI Studio Official System Skill | `VERIFIED` | اعمال سلسله‌مراتب تایپوگرافی، اعداد Tabular، کنتراست دوگانه تیره/روشن و حذف دکمه‌های مرده |
| `MD-SKILL-PWA-000001` | `pwa-integration` (`/skills/system_skills/pwa_integration/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | مانیفست زنده با ۴ میانبر، آیکون‌های Maskable، Service Worker و `PWAInstallButton` |
| `MD-SKILL-DB-000001` | `cloudsql-setup` & `cloudsql-update-schema` (`/skills/system_skills/cloudsql-*/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | ۱۹ جدول PostgreSQL (`ai-studio-9a2f8d10`) + ۱۶ ستون `tracking_code`/`idempotency_key` |
| `MD-SKILL-AUTH-000001` | `firebase-integration-rpc` (`/skills/system_skills/firebase-integration-rpc/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | احراز هویت Firebase + توکن Bearer در API و حذف کامل شنونده‌های منسوخ Firestore |
| `MD-SKILL-AI-000001` | `gemini-api` (`/skills/system_skills/gemini_api/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | مسیر سرورساید `/api/ai/chat` با مدل Gemini 4 و مرز تأیید صریح کاربر مجاز |
| `MD-SKILL-SEC-000001` | `securecoder-persona` (`/skills/system_skills/securecoder_persona/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | کوئری‌های پارامتری Drizzle، Escape کامل HTML در چاپ رسمی A4 و کنترل RBAC سرور/کلاینت |

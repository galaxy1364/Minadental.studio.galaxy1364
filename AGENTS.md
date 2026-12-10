# سامانه مهندسی چندنقشی و رجیستری مهارت‌های مینادنتال (`AGENTS.md`)

- **شناسه سند:** `MD-AGENT-001` / `MD-SKILL-001` / `MD-SKILL-STRUCTURE-001` / `MD-AGENT-SEC-001` / `MD-ORCHESTRATION-001` / `MD-VISUAL-AGENT-001` / `MD-UX-SKILLS-001` / `MD-AGENT-ENFORCEMENT-001`
- **قوانین حاکم:** `docs/MINADENT_DELIVERY_PROTOCOL.md` (بخش‌های ۱ تا ۳۸) + `docs/MINADENT_CONSTITUTION_V2.md` (بخش‌های ۳۹ تا ۶۸) + `docs/MINADENT_CONSTITUTION_V3.md` (بخش‌های ۶۹ تا ۹۵)
- **مدل و محیط اجرایی فعلی:** تک‌عاملی مرحله‌ای در محیط ابری لینوکس AI Studio (مطابق بند ۴۹ قانون اساسی: اجرای مرحله‌ای قابل ردیابی نقش‌های تخصصی بدون ادعای چندعاملی موازی کاذب)
- **سیاست امنیتی (`MD-AGENT-SEC-001`):** اصل حداقل دسترسی (`Least Privilege`)، جداسازی کامل کلیدها در `process.env` سرور، ممنوعیت ارسال PII بیمار به هوش مصنوعی و الزام تأیید انسانی (`Human Approval`) پیش از هر اقدام ثبتی.
- **مکانیزم اجرایی گیت تحقیق (`MD-RESEARCH-GATE-001` & `MD-AGENT-ENFORCEMENT-001`):** اسکریپت خودکار `scripts/research-gate.mjs` (`npm run research:check`) که وجود تمام شناسه‌های تحقیق، بنچمارک‌ها، امتیازدهی طراحی (≥۹۰/۱۰۰)، ۱۷ سند طراحی و تست‌ها را پیش از تایید بیلد و در پایپ‌لاین `.github/workflows/quality-gate.yml` کنترل می‌کند.

---

## ۱. رجیستری نقش‌های مهندسی فعال (`AGENT_REGISTRY`)

| شناسه نقش (`Agent Role ID`) | عنوان نقش | دامنه مسئولیت | وضعیت در Release Train فعلی | مدرک اجرایی |
| :--- | :--- | :--- | :--- | :--- |
| `MD-AGENT-ARCH-000001` | Chief Software Architect & SSOT Guardian | معماری یکپارچه Web/PWA/APK/IPA + Express + Cloud SQL PostgreSQL (۱۹ جدول) | `VERIFIED` | `MASTER_PROJECT_STATE.md`, `src/db/schema.ts` |
| `MD-AGENT-CLINICAL-000001` | Dental Workflow & Clinical Safety Reviewer | چارت پالمر دائمی/شیری، جریان ۳ کلیک صندلی، تاریخچه دندان، بنر هشدار ایمنی پزشکی، درمان‌های نیمه‌تمام | `VERIFIED` | `src/components/DentalChart.tsx`, `src/pages/Treatments.tsx`, `src/pages/Dashboard.tsx` |
| `MD-AGENT-SCHED-000001` | Reception & Multi-Chair Timeline Engineer | تایم‌لاین روزانه ۳ یونیت، نمای هفتگی جلالی، رزرو یک‌کلیکی اسلات خالی، موتور تداخل و Caller-ID خودکار | `VERIFIED` | `src/pages/Appointments.tsx`, `src/components/AddAppointmentModal.tsx`, `src/utils/appointmentEngine.ts` |
| `MD-AGENT-FINANCE-000001` | Financial Integrity Auditor | استقلال سهم پزشک، Z-Report بستن صندوق، صیادی ۱۶ رقمی، دفتر حساب لابراتوار و Idempotency مالی | `VERIFIED` | `src/utils/financeEngine.ts`, `src/pages/Finance.tsx`, `src/__tests__/mdWp0008.test.tsx` |
| `MD-AGENT-DESIGN-000001` | UI/UX, Research-First & RTL Design System Engineer | پژوهش جهانی، ۱۸ تم رنگی غیرتکراری، کاشی‌های کیوبانک ۴+۴ افقی موبایل، قرارداد ثابت جایگاه اطلاعات | `VERIFIED` | `docs/design/DESIGN_INTELLIGENCE_SUITE.md`, `src/config/moduleThemes.ts`, `src/pages/Dashboard.tsx` |
| `MD-AGENT-VISUAL-000001` | Independent Visual & Human Factors Auditor (`MD-VISUAL-AGENT-001`) | ممیزی مستقل چیدمان، عدم هم‌پوشانی، اسکرول موبایل، اهداف لمسی WCAG 2.2 AA، تم تاریک، RTL و Safe Area | `VERIFIED` | `docs/design/DESIGN_INTELLIGENCE_SUITE.md` (`MD-VISUAL-000001`), `src/__tests__/mdWp0012.test.tsx`, `src/__tests__/mdWp0013.test.tsx` |
| `MD-AGENT-MOBILE-000001` | PWA, Android APK & iOS IPA Packaging Engineer | مانیفست PWA با ۴ میانبر، `capacitor.config.ts` (`ir.minadental.clinic`)، `assetlinks.json` و `mobile:check` | `VERIFIED` (باینری امضاشده `.apk`/`.ipa`: `BLOCKED` در لینوکس ابری) | `vite.config.ts`, `capacitor.config.ts`, `scripts/mobile-package.mjs` |
| `MD-AGENT-SEC-000001` | Security, RBAC & AI Safety Auditor | گارد Firebase Admin در ۲۷ مسیر API، جداسازی RBAC مالی (`canViewFinance`) در تمام صفحات ازجمله `/reminders` | `VERIFIED` | `server.ts`, `src/pages/Reminders.tsx`, `src/components/finance/RemindersManager.tsx` |
| `MD-AGENT-QA-000001` | Independent Test Automation & Research Gatekeeper | چرخه اثبات شکست پیش از اصلاح (`Pre-Fix FAIL`)، اجرای ۱۹ فایل آزمون، `research:check` و Live HTTP Smoke | `VERIFIED` | `docs/TRACEABILITY_LEDGER.md`, `scripts/research-gate.mjs`, `src/__tests__/mdWp0001..0013.test.tsx` |

---

## ۲. رجیستری مهارت‌های سیستمی و ۲۴ حوزه مهارت تخصصی تحقیق و طراحی (`AGENT_SKILL_REGISTRY` — بند ۸۶)

### الف) مهارت‌های سیستمی رسمی بارگذاری‌شده (`System Skills`)
| شناسه مهارت (`Skill ID`) | نام و مسیر مهارت | منبع و اعتبار | وضعیت | شواهد اجرا در پروژه |
| :--- | :--- | :--- | :--- | :--- |
| `MD-SKILL-DESIGN-000001` | `frontend-design` (`/skills/system_skills/frontend_design/SKILL.md` + `references/3_saas_dashboard.md` + `references/10_mobile_touch_apps.md`) | AI Studio Official System Skill | `VERIFIED` | اعمال سلسله‌مراتب تایپوگرافی، اعداد Tabular، الگوی موبایل ۴+۴ کیوبانک و حذف کامل هم‌پوشانی‌ها |
| `MD-SKILL-PWA-000001` | `pwa-integration` (`/skills/system_skills/pwa_integration/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | مانیفست زنده با ۴ میانبر، آیکون‌های Maskable، Service Worker و `PWAInstallButton` |
| `MD-SKILL-DB-000001` | `cloudsql-setup` & `cloudsql-update-schema` (`/skills/system_skills/cloudsql-*/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | ۱۹ جدول PostgreSQL (`ai-studio-9a2f8d10`) + ۱۶ ستون `tracking_code`/`idempotency_key` |
| `MD-SKILL-AUTH-000001` | `firebase-integration-rpc` (`/skills/system_skills/firebase-integration-rpc/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | احراز هویت Firebase + توکن Bearer در API و حذف کامل شنونده‌های منسوخ Firestore |
| `MD-SKILL-AI-000001` | `gemini-api` (`/skills/system_skills/gemini_api/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | مسیر سرورساید `/api/ai/chat` با مدل Gemini 4 و مرز تأیید صریح کاربر مجاز |
| `MD-SKILL-SEC-000001` | `securecoder-persona` (`/skills/system_skills/securecoder_persona/SKILL.md`) | AI Studio Official System Skill | `VERIFIED` | کوئری‌های پارامتری Drizzle، Escape کامل HTML در چاپ رسمی A4 و کنترل RBAC سرور/کلاینت |

### ب) ۲۴ حوزه مهارت تخصصی تحقیق، UX بالینی و مهندسی عوامل انسانی (`MD-UX-SKILLS-001` — بخش ۸۶)
تمام ۲۴ حوزه مهارت زیر در چرخه مهندسی مینادنتال تعریف، اجرا و در `docs/design/DESIGN_INTELLIGENCE_SUITE.md` راستی‌آزمایی شده‌اند:
1. `Global UX Research` (`MD-RES-000001..000004`)
2. `Enterprise Design Systems` (`MD-BENCH-000001..000003`)
3. `Clinical UX` (`CLINICAL_HUMAN_FACTORS.md`)
4. `Dental Workflow Analysis` (`MD-BENCH-000004..000005`)
5. `Human Factors Engineering` (NIST Health IT Usability & ONC SAFER Guides)
6. `GitHub Repository Research` (`GITHUB_REFERENCE_REGISTRY.md`)
7. `Open Source Evaluation` (`MD-OSS-000001..000006`)
8. `UI Trend Analysis` (`MD-TREND-000001..000006`)
9. `Design System Architecture` (`MD-DS-000001`)
10. `Mobile Adaptive Design` (الگوی ۴+۴ افقی کیوبانک و چیدمان ۲صفحه‌ای موبایل)
11. `Apple HIG Audit` (اهداف لمسی، هپتیک `.tactile-key` و Safe Area)
12. `Android Material Audit` (کنتراست، TWA AssetLinks و میانبرهای صفحه اصلی)
13. `RTL Persian Design` (تایپوگرافی فارسی، اعداد `toPersianDigits` و تاریخ شمسی `date-fns-jalali`)
14. `Accessibility Audit` (WCAG 2.2 AA SC 2.5.8، `aria-pressed` و `aria-label`)
15. `Dashboard Intelligence` (`DASHBOARD_INTELLIGENCE.md` — Morning Huddle، وضعیت پزشکان و درمان‌های نیمه‌تمام)
16. `Visual Regression` (`MD-VISUAL-000001` و تست‌های هندسی/ساختاری Vitest)
17. `Interaction Design` (کاشی‌های فنری `.qbank-spring-arrow` و استپرهای تعاملی ۵مرحله‌ای)
18. `Information Architecture` (`MD-SPATIAL-CONSISTENCY-001` — قانون ثابت محل اطلاعات)
19. `Cognitive Load Analysis` (`MD-COGNITIVE-LOAD-001` — کاهش لمس‌ها به ۱ تا ۳ لمس)
20. `User Journey Optimization` (`USER_JOURNEY_MAP.md`)
21. `Cross-Platform UX` (هماهنگی Web, PWA, Android APK/AAB و iOS IPA)
22. `Independent Design Critique` (`DESIGN_SCORECARD.md` — امتیاز ۹۴ از ۱۰۰)
23. `Design-to-Code Verification` (`scripts/research-gate.mjs` + `mdWp0013..0016.test.tsx`)
24. `Clinical Safety Review` (بنر حساسیت دارویی، انتخاب اجباری پزشک، قفل دوبار لمس و ایزوله‌سازی RBAC مالی)

### پ) ۱۷ مهارت تخصصی طراحی ممتاز و ضدشلوغی (`MD-PREMIUM-SKILLS-001` — بخش ۱۱۹ `MD-GLOBAL-QA-004`)
تمام ۱۷ حوزه تخصصی بخش ۱۱۹ در `docs/design/CALM_DESIGN_CONTRACTS.md` مستند، اجرا و با تست‌های `MD-TC-LAYOUT/DENSITY/COLOR/GESTURE/MOTION-000001` راستی‌آزمایی شده‌اند:
`Anti-Clutter UI Audit`, `Calm Design`, `Visual Hierarchy`, `Apple HIG`, `Android Material Design`, `Design Tokens`, `Adaptive Mobile Layout`, `Progressive Disclosure`, `Persian RTL`, `Clinical Human Factors`, `Gesture Engineering`, `Motion Design`, `Haptic Engineering`, `Accessibility Audit`, `Visual Regression`, `UI Performance Profiling`, `Independent UX Review`.


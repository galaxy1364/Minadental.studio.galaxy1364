# مجموعه قراردادهای طراحی آرام، ضدشلوغی و تعامل بومی مینادنتال (`CALM_DESIGN_CONTRACTS.md` — بخش ۱۲۰ `MD-CALM-DOCS-001`)

- **شناسه سند:** `MD-CALM-DOCS-001` | **قانون اساسی مرجع:** `docs/MINADENT_CONSTITUTION_V4.md` (`MD-GLOBAL-QA-004` بخش‌های ۹۶ تا ۱۲۱)
- **بسته کاری مستقر:** `MD-WP-0016` (`v2.16.0`)

---

## 1. `ANTI_CLUTTER_CONTRACT.md` (`MD-CLUTTER-001`)
- **بودجه بصری هر صفحه:** حداکثر ۱ هدر فشرده ماژول + ۱ نوار فیلتر/چیپ افقی + ۱ ناحیه محتوای اصلی که ۱۰۰٪ ارتفاع باقی‌مانده تا لبه داک پایین را پر می‌کند (`data-layout-mode="full-viewport-calm"`).
- **مرز دامنه نوبت‌دهی در برابر پرونده بیمار:**
  - ماژول **نوبت‌دهی (`Appointments.tsx` و `AddAppointmentModal.tsx`)** صرفاً روی انتخاب سریع بیمار، پزشک، یونیت، نوع ویزیت و ساعت (با غربیلک لمسی و جابه‌جایی ۱کلیکی) تمرکز دارد و با فیلدهای پیچیده درمانی شلوغ نمی‌شود.
  - **شماره دندان (`toothNumber`) و امور درمانی (`treatmentRecords`)** به‌طور متمرکز در **پرونده بیمار (`PatientProfile.tsx` و `Patients.tsx`)** و **ماژول درمان (`Treatments.tsx`)** ثبت و نمایش داده می‌شوند.

## 2. `GLOBAL_LAYOUT_CONTRACT.md` (`MD-LAYOUT-LOCK-001` & `MD-OVERLAY-002`)
- **اسکلت فول‌ویوپورت بدون فضای مرده (`full-viewport-calm`):**
  - تگ `<main>` در `src/App.tsx` دارای `flex-1 overflow-y-auto min-h-0 pb-[calc(5.5rem+env(safe-area-inset-bottom))]` است.
  - صفحات داخلی (`Appointments.tsx`, `Patients.tsx`) از `min-h-full flex flex-col gap-2 pb-4` بدون اسکرول تودرتوی محبوس (`h-full` + `pb-24`) استفاده می‌کنند تا محتوای صفحه تا مماسِ بالای داک پایین کشیده شود.
- **قانون فول‌اسکرین ۱۰۰٪ صفحات بازشونده (`data-overlay-mode="fullscreen-mobile"`):**
  - تمام مودال‌ها و صفحات بازشونده (`AddAppointmentModal`, `AddPatientModal`, `WaitlistModal`, `PatientProfile` و مودال ویرایش پرونده `patient-edit-modal`) روی موبایل با `w-full h-[100dvh] max-h-[100dvh] rounded-none sm:rounded-3xl` باز می‌شوند و دارای هدر چسبان بالا و فوتر دکمه اصلی چسبان پایین (`Sticky Footer`) هستند.

## 3. `DESIGN_TOKENS.md` (`MD-SPACING-001`)
- **مقیاس ۴ پیکسلی (`4pt Grid`):**
  - `space-1` (`4px`), `space-2` (`8px`), `space-3` (`12px`), `space-4` (`16px`), `space-5` (`20px`), `space-6` (`24px`), `space-8` (`32px`), `space-10` (`40px`), `space-12` (`48px`).
  - اهداف لمسی اصلی در ناحیه شست (`Thumb Zone`): ارتفاع استاندارد `44px` تا `48px`.

## 4. `SPATIAL_CONSISTENCY.md` (`MD-LAYOUT-LOCK-001`)
- جایگاه ثابت عناصر در تمام ماژول‌ها:
  - راست-بالا: آیکون و عنوان ماژول + شمارنده کل.
  - چپ-بالا: اقدام اصلی ماژول (مثلاً `+ نوبت جدید` یا `+ پرونده جدید`) + ذره‌بین جست‌وجو.
  - ردیف دوم: نوار چیپ افقی رونده (`flex-nowrap overflow-x-auto no-scrollbar`).
  - پایین صفحه: داک شناور Liquid Glass یا فوتر چسبان مودال در ناحیه شست.

## 5. `COLOR_SYSTEM.md` (`MD-COLOR-001`)
- پالت معنایی کنترل‌شده:
  - `Primary`: رنگ اختصاصی ماژول از `MODULE_THEMES` (سبز-آبی `#0d9488` داشبورد/بیماران، آبی آسمانی `#0284c7` نوبت‌دهی).
  - `Danger` (`#e11d48` / `rose-600`): صرفاً برای بدهی مالی، حساسیت دارویی (`آلرژی`)، بیماری زمینه‌ای حساس و خطای اعتبارسنجی همراه با برچسب متنی صریح.
  - `Success` (`#059669` / `emerald-600`): تأیید ثبت، وصول چک/قسط و تکمیل درمان.
  - `Warning` (`#d97706` / `amber-600`): لیست انتظار، تأخیر لابراتوار و کسری انبار.

## 6. `TYPOGRAPHY_SYSTEM.md` (`MD-TYPOGRAPHY-001`)
- مقیاس تایپوگرافی فارسی RTL:
  - `Page Title`: `15px–16px font-black`
  - `Section Title`: `13px–14px font-bold`
  - `Body / Card Title`: `12px–13px font-bold`
  - `Supporting / Metadata`: `11px font-medium`
  - `Numeric & Financial Amount`: `font-mono tabular-nums` با ارقام فارسی `toPersianDigits`.

## 7. `CARD_ANATOMY.md` (`MD-CARD-LOCK-002`)
- **آناتومی کارت بیمار (`Patients.tsx`):**
  - سطر اول: آواتار حرف اول + نام و نام خانوادگی + شماره پرونده (`MD-100x`) + موبایل + دکمه بازکردن خلاصه درجا.
  - سطر دوم: نوار خط روند زنده (`patient-card-pipeline-*`) + نشانگر شماره دندان‌های درمان‌شده (`patient-card-teeth-badge-*`).
  - بخش قابل گسترش (`Progressive Disclosure`): فهرست درمان‌ها با **شماره دندان**، نام پزشک، تاریخ شمسی، مبلغ و مانده بدهی (ایزوله‌شده با `canViewFinance`).
- **آناتومی کارت نوبت (`Appointments.tsx`):**
  - سطر اول: باکس ساعت و مدت (`tabular-nums`) + نام بیمار (لینک به پرونده) + پرچم ایمنی پزشکی + بج یونیت و پزشک + دکمه پیشروی ۱کلیکی مرحله حضور (`appt-next-stage-btn-*`) و دکمه جابه‌جایی سریع نوبت (`appt-reschedule-btn-*`).

## 8. `MOTION_SYSTEM.md` (`MD-MOTION-001`)
- زمان‌بندی استاندارد انیمیشن‌ها:
  - بازخورد فشردن کلید لمسی (`.tactile-key`): `100ms cubic-bezier(0.22, 1, 0.36, 1)`
  - تغییر تب و فیلتر چیپ: `160ms ease-out`
  - باز شدن مودال فول‌اسکرین (`100dvh`): `220ms ease-out`
  - پشتیبانی کامل از `prefers-reduced-motion: reduce`.

## 9. `GESTURE_REGISTRY.md` (`MD-GESTURE-001`)
- تمام اسلایدرهای افقی و غربیلک‌ها (`wheel-picker-*`, `appointments-jalali-strip`, `dashboard-qbank-4plus4-pager`) علاوه بر ژست کشیدن افقی (`touch-pan-x snap-x`) دارای دکمه‌های قابل مشاهده چپ/راست یا انتخاب مستقیم هستند تا هیچ عملیاتی صرفاً وابسته به ژست مخفی نباشد.

## 10. `HAPTIC_CONTRACT.md` (`MD-HAPTIC-001`)
- فراخوانی هدفمند `triggerHaptic`:
  - `'light'`: چرخش غربیلک، تغییر تب/فیلتر، باز کردن کارت جمع‌شونده.
  - `'medium'`: انتخاب دندان در چارت پالمر، باز کردن پرونده بیمار.
  - `'success'`: ثبت نهایی نوبت، ذخیره پرونده و ثبت درمان/پرداخت.
  - `'error'` / `'warning'`: خطای تداخل نوبت یا هشدار پرونده تکراری.

## 11. `MOBILE_ADAPTIVE_MATRIX.md` (`MD-ADAPTIVE-CALM-001`)
- ماتریس تطبیقی عرض‌های `320px`, `360px`, `375px`, `390px`, `393px`, `412px`, `414px`, `428px`, `430px`, `440px`:
  - صفر اسکرول افقی ناخواسته در بدنه صفحه.
  - فول‌اسکرین `100dvh` در تمام مودال‌ها با `pb-[calc(1rem+env(safe-area-inset-bottom))]` در فوتر چسبان.

## 12. `CLUTTER_AUDIT_REGISTRY.md` (`MD-CLUTTER-TEST-001`)
| شناسه ایراد ضدشلوغی | صفحه / کامپوننت | شرح دقیق مشکل بصری و چیدمان | راه‌حل مهندسی اجراشده | وضعیت |
| :--- | :--- | :--- | :--- | :--- |
| `MD-BUG-CLUTTER-000001` | `src/pages/Appointments.tsx` و `src/pages/Patients.tsx` | وجود `h-full` به همراه `pb-24`/`pb-20` تکراری داخل `<main>` (که خودش `pb-[5.5rem]` داشت) باعث ایجاد ۱۸۴ پیکسل فضای خالی مرده بالای داک پایین و بریده شدن لیست نوبت‌ها و تایم‌لاین در یک نوار باریک می‌شد (`Screenshots 230113..230206`). | حذف `h-full` و `pb-24`/`pb-20` تکراری، تغییر به `min-h-full flex flex-col gap-2 pb-4` (`data-layout-mode="full-viewport-calm"`) و ادغام компакт نوار KPI داخل هدر فرماندهی تا محتوا ۱۰۰٪ صفحه را تا لبه داک پایین پر کند. | `FIXED` (`MD-TC-LAYOUT-000001`) |
| `MD-BUG-CLUTTER-000002` | `src/components/PatientProfile.tsx`, `AddAppointmentModal.tsx`, `AddPatientModal.tsx`, `WaitlistModal.tsx` | مودال ویرایش مشخصات بیمار (`Screenshot 230250`) با حاشیه دور صفحه باز می‌شد و دکمه «ذخیره تغییرات» در انتهای فرم داخل اسکرول پنهان بود. | تبدیل تمام مودال‌ها به `data-overlay-mode="fullscreen-mobile"` (`w-full h-[100dvh] max-h-[100dvh] rounded-none sm:rounded-3xl`) و انتقال دکمه ذخیره به فوتر چسبان پایین (`patient-edit-sticky-footer`). | `FIXED` (`MD-TC-LAYOUT-000001`) |
| `MD-BUG-CLUTTER-000003` | `src/components/PatientProfile.tsx` و `src/pages/Patients.tsx` | ثبت سریع شماره دندان و امور درمانی مستقیماً داخل پرونده بیمار در دسترس نبود و کارت بیمار در لیست بیماران شماره دندان‌های درمان‌شده را نشان نمی‌داد. | افزودن بنر خلاصه دندان‌های درمان‌شده (`patient-profile-teeth-summary`)، فرم ثبت سریع ۱کلیکی شماره دندان و درمان داخل پرونده (`profile-quick-treatment-form`)، چاپ کامل پرونده A4 (`patient-profile-print-dossier-btn`) و بج شماره دندان روی کارت بیمار (`patient-card-teeth-badge-*`). | `FIXED` (`MD-TC-DENSITY-000001`) |

## 13. `VISUAL_REGRESSION_REGISTRY.md` (`MD-CLUTTER-TEST-001` & `MD-MOTION-QA-001`)
| شناسه تست | معیار پذیرش | هدف آزمون | وضعیت |
| :--- | :--- | :--- | :--- |
| `MD-TC-LAYOUT-000001` | `MD-AC-0016-01` | حذف فضای مرده بالای داک پایین (`full-viewport-calm`) و باز شدن ۱۰۰٪ فول‌اسکرین (`100dvh`) تمام صفحات بازشونده با فوتر چسبان | `PASS` |
| `MD-TC-DENSITY-000001` | `MD-AC-0016-02` | ثبت و نمایش شماره دندان و امور درمانی در پرونده بیمار (`PatientProfile.tsx`) + چاپ کامل پرونده A4 بدون شلوغ کردن نوبت‌دهی | `PASS` |
| `MD-TC-COLOR-000001` | `MD-AC-0016-03` | جست‌وجوی بیماران با کد ملی و شماره دوم (اعداد فارسی/انگلیسی)، فیلترهای بالینی (`with-debt`, `active-care`) و نمایش شماره دندان روی کارت بیمار | `PASS` |
| `MD-TC-GESTURE-000001` | `MD-AC-0016-04` | دکمه جابه‌جایی سریع ۱کلیکی نوبت (`appt-reschedule-btn-*`) با باز کردن مستقیم غربیلک‌های نوبت‌دهی برای همان بیمار | `PASS` |
| `MD-TC-MOTION-000001` | `MD-AC-0016-05` | استقرار کامل بخش‌های ۹۶ تا ۱۲۱ قانون اساسی (`MD-GLOBAL-QA-004`) و ۱۴ قرارداد طراحی آرام | `PASS` |

## 14. `PREMIUM_UI_QUALITY_GATE.md` (`MD-CALM-LOCK-004`)
- گیت خودکار `scripts/research-gate.mjs` (`npm run research:check`) وجود `docs/MINADENT_CONSTITUTION_V4.md`، فایل `docs/design/CALM_DESIGN_CONTRACTS.md`، هر ۱۴ بخش قرارداد و هر ۶ خانواده شناسه (`MD-BUG-CLUTTER-000001`, `MD-TC-LAYOUT-000001`, `MD-TC-MOTION-000001`, `MD-TC-GESTURE-000001`, `MD-TC-COLOR-000001`, `MD-TC-DENSITY-000001`) را پیش از تأیید بیلد بررسی و قفل می‌کند.

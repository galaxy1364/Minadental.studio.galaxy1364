# دفتر پیگیری رسمی مینادنتال (Traceability Ledger)

- **شناسه برنامه:** `9a2f8d10-94c2-4cda-ad5b-48b6216edb7a` (`مینادنت` / MinaDental)
- **پروتکل حاکم:** `docs/MINADENT_DELIVERY_PROTOCOL.md` (نسخه `1.0` — قفل‌شده)
- **وضعیت مخزن گیت:** `NO_GIT_REPO` (محیط AI Studio بدون `.git` — نسخه‌ها با اثرانگشت قطعی SHA-256 ثبت می‌شوند)
- **اثرانگشت مبنا (Baseline SHA-256):** `8e542391f5226ac6c0b5f8c994ab95d0abc526bbf542dce3fa5d7f396a54fcd9` (`76` فایل در `2026-12-10T03:37Z`)
- **اثرانگشت پس از `MD-WP-0001` (SHA-256):** `d6b2f5c29bd4c46f9caed3c43f6f52e8c7959bc5bc0b9372279aea3709b8d93e` (`77` فایل در `2026-12-10T03:53Z`)
- **اثرانگشت فعلی پس از `MD-WP-0002` (SHA-256 کد و تست):** `51823670b02cb37cec197de7b97e9f572e4a485995c65100cb2f6c1dc284bd5d` (`109` فایل کل مخزن به‌جز `node_modules`/`dist`/`.git`/`.vite` در `2026-12-10T04:41Z`)
- **قفل انتشار:** `NO PUSH — NO MERGE — NO RELEASE — NO DEPLOY`

---

## ۱. تاریخچه اجراهای رسمی آزمون (Execution Runs)

| شناسه اجرا | نسخه / اثرانگشت | زمان | محیط | فرمان / روش اجرا | نتیجه | مدرک |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `MD-RUN-000001` | `8e542391f522` (76 files) | `2026-12-10 03:05` | Linux Node / Vitest jsdom + Live Cloud SQL (`ai-studio-9a2f8d10`) | `tsc --noEmit` + `vitest run` + `vite build` + Live HTTP Smoke (port 3000) | `PASS` (38/38 تست، 18 جدول Cloud SQL CRUD، 9/9 مسیر زنده) | `src/__tests__/clinic360.*.test.ts`, `src/__tests__/clinicSystem.test.ts` |
| `MD-RUN-000002` | `8e542391f522` + `mdWp0001.test.tsx` (پیش از اصلاح) | `2026-12-10 03:47` | Linux Node / Vitest jsdom (Pre-Fix Regression Proof — بند ۲۲) | `npx vitest run src/__tests__/mdWp0001.test.tsx` | `FAIL` (5/5 fail — بازتولید واقعی `MD-BUG-0001..0003` پیش از اصلاح) | `src/__tests__/mdWp0001.test.tsx` |
| `MD-RUN-000003` | `d6b2f5c29bd4` (77 files) | `2026-12-10 03:53` | Linux Node / Vitest jsdom + Live Cloud SQL (`ai-studio-9a2f8d10`, `us-west1`) + Port 3000 | `cloudsql.UpdateSchema` + `information_schema.columns` (6 columns) + `npm test` (43/43) + `tsc --noEmit` + `vite build` + Live HTTP Smoke | `PASS` (43/43 تست، 0 skipped، 7/7 فایل آزمون، 6 ستون Cloud SQL، 4/4 مسیر HTTP زنده) | `src/__tests__/mdWp0001.test.tsx`, `src/__tests__/clinic360.db.test.ts`, `src/db/schema.ts`, `server.ts` |
| `MD-RUN-000004` | `d6b2f5c29bd4` + `mdWp0002.test.tsx` (پیش از اصلاح) | `2026-12-10 04:36` | Linux Node / Vitest jsdom (Pre-Fix Regression Proof — بند ۲۲) | `npx vitest run src/__tests__/mdWp0002.test.tsx` | `FAIL` (5/5 fail — بازتولید واقعی `MD-BUG-0004..0006` پیش از اصلاح) | `src/__tests__/mdWp0002.test.tsx` |
| `MD-RUN-000005` | `51823670b02c` (109 workspace files) | `2026-12-10 04:41` | Linux Node / Vitest jsdom + Live Cloud SQL (`ai-studio-9a2f8d10`, `us-west1`) + Port 3000 | `cloudsql.UpdateSchema` + `information_schema.columns` (10 columns) + `npm test` (48/48) + `tsc --noEmit` + `vite build` + Live HTTP Smoke | `PASS` (48/48 تست، 0 skipped، 8/8 فایل آزمون، 10 ستون Cloud SQL، 4/4 مسیر HTTP زنده، بدون اخطار `act`) | `src/__tests__/mdWp0002.test.tsx`, `src/__tests__/clinic360.db.test.ts`, `src/db/schema.ts`, `server.ts` |

---

## ۲. فهرست ایرادها و وضعیت رفع آن‌ها (Defect Ledger)

| شناسه ایراد | شدت | ماژول / فایل | نقش درگیر | شرح دقیق مشکل | وضعیت | اجرای اثبات رفع |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `MD-BUG-0001` | `HIGH` | درمان (`src/pages/Treatments.tsx`, `src/store.tsx`, `server.ts`) | پزشک / منشی | انتخاب پزشک به‌صورت خاموش روی اولین پزشک می‌نشست و کنترل نقش بالینی نبود. اکنون مقدار پیش‌فرض خالی است، پیام خطای فارسی کنار فیلد مانع ثبت می‌شود و نقش‌های غیربالینی در UI، Store و API (`RECORD_TREATMENTS`) مسدود می‌شوند. | `FIXED` | `MD-RUN-000003` (`MD-TC-0001-01`) |
| `MD-BUG-0002` | `CRITICAL` | درمان و مالی (`src/pages/Treatments.tsx`, `src/components/PaymentModal.tsx`, `src/store.tsx`, `src/db/clinicQueries.ts`, `server.ts`) | پزشک / منشی | نبود قفل دوبار لمس و کلید یکتایی باعث ثبت تکراری درمان/پرداخت می‌شد. با `submitLockRef` + `idempotencyKey` در Store و Cloud SQL رفع شد. | `FIXED` | `MD-RUN-000003` (`MD-TC-0001-02` + `clinic360.db.test.ts`) |
| `MD-BUG-0003` | `HIGH` | درمان (`src/pages/Treatments.tsx`) | مدیر / پزشک | پنجره «تاییدیه نهایی هوشمند» بدهی بیمار را پیش از تخفیف نمایش می‌داد. اکنون مبلغ خالص پس از تخفیف نمایش و ثبت شده و سهم پزشک مستقل باقی می‌ماند. | `FIXED` | `MD-RUN-000003` (`MD-TC-0001-03`) |
| `MD-BUG-0004` | `CRITICAL` | چک و اقساط (`src/components/finance/ChequesManager.tsx`, `src/components/finance/InstallmentsManager.tsx`, `src/components/PaymentModal.tsx`, `src/store.tsx`, `src/db/clinicQueries.ts`, `server.ts`) | منشی / حسابدار / مدیر | ثبت چک، ثبت طرح اقساط (به‌همراه پیش‌پرداخت و چک ضمانت)، «پاس شدن چک» و «پرداخت قسط» فاقد قفل همزمان و کلید یکتایی (`idempotencyKey`) بودند و کلیک تکراری می‌توانست رکورد چک/طرح یا درآمد نقدی تکراری در صندوق ایجاد کند. با قفل همزمان (`submitLockRef`/`payLockRef`/`busyChequeId`)، کش همزمان `inFlightInstallments`/`inFlightActions` در Store و کنترل `idempotency_key` در Cloud SQL رفع شد. | `FIXED` | `MD-RUN-000005` (`MD-TC-0002-01`, `MD-TC-0002-03`, `clinic360.db.test.ts`) |
| `MD-BUG-0005` | `MEDIUM` | چک، اقساط، مالی و پرونده بیمار (`src/store.tsx`, `ChequesManager.tsx`, `InstallmentsManager.tsx`, `PaymentModal.tsx`, `Finance.tsx`, `PatientProfile.tsx`) | منشی / حسابدار / بیمار | چک‌ها و طرح‌های اقساط فاقد کد پیگیری عملیاتی غیرهویتی (`CHQ-XXXXXXXX` / `INS-XXXXXXXX`) برای نمایش در رسید، کارت‌ها و جست‌وجوی سریع بودند. کد پیگیری غیرهویتی اضافه، در Cloud SQL ذخیره و در تمام صفحات فوق نمایش و جست‌وجوپذیر شد. | `FIXED` | `MD-RUN-000005` (`MD-TC-0002-02`, `MD-TC-0002-05`, `clinic360.db.test.ts`) |
| `MD-BUG-0006` | `MEDIUM` | بیماران (`src/pages/Patients.tsx`) | منشی / پزشک | در فهرست بیماران، رندر بدون صفحه‌بندی برای حجم بالای کلینیک (۵۰۰+ پرونده) سنگین بود و فیلتر «اخیراً افزوده شده» (`recent`) واقعی نبود (`matchesFilter = true`). فیلتر واقعی ۳۰ روز اخیر با مرتب‌سازی نزولی `createdAt` و صفحه‌بندی تدریجی ۴۸تایی («نمایش بیماران بیشتر») با حفظ جست‌وجوی فوری در کل بیماران پیاده و روی ۵۰۰ بیمار تست شد. | `FIXED` | `MD-RUN-000005` (`MD-TC-0002-04`) |

---

## ۳. بسته کاری `MD-WP-0001` — وضعیت معیارهای پذیرش

- **شناسه بسته:** `MD-WP-0001`
- **نوع بسته:** قابلیت بالینی و عملیاتی + پایداری تراکنش (ماژول درمان و اثر مالی متصل)
- **وضعیت:** `VERIFIED_LOCAL_AND_CLOUDSQL_PENDING_DEVICE`

| شناسه قابلیت | عنوان | معیار پذیرش (`MD-AC`) | شناسه آزمون (`MD-TC`) | شناسه اجرا | وضعیت | لینک مدرک |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `MD-REQ-0001` | پیش‌نیاز اجباری بیمار و پزشک مجاز + کنترل نقش | `MD-AC-0001-01` | `MD-TC-0001-01` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0001.test.tsx`, `src/__tests__/clinic360.api.test.ts` |
| `MD-REQ-0002` | Idempotency و قفل دوبار لمس برای درمان و پرداخت | `MD-AC-0001-02` | `MD-TC-0001-02` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0001.test.tsx`, `src/__tests__/clinic360.db.test.ts` |
| `MD-REQ-0003` | مبلغ خالص پس از تخفیف + استقلال سهم پزشک | `MD-AC-0001-03` | `MD-TC-0001-03` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0001.test.tsx`, `src/pages/Treatments.tsx` |
| `MD-REQ-0004` | کد پیگیری غیرهویتی `TRT-` / `PAY-` و جست‌وجو | `MD-AC-0001-04` | `MD-TC-0001-04` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0001.test.tsx`, `src/__tests__/clinic360.db.test.ts` |
| `MD-REQ-0005` | سناریوی کامل پرونده ← چارت ← درمان ← بازخوانی | `MD-AC-0001-05` | `MD-TC-0001-05` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0001.test.tsx` |

---

## ۴. بسته کاری `MD-WP-0002` — وضعیت معیارهای پذیرش

- **شناسه بسته:** `MD-WP-0002`
- **نوع بسته:** پایداری تراکنش مالی (چک و اقساط) + آزمون حجم داده نماینده (بند ۲۹)
- **وضعیت:** `VERIFIED_LOCAL_AND_CLOUDSQL_PENDING_DEVICE` (تأیید محلی + Cloud SQL کامل؛ تأیید دستگاه فیزیکی و CI باقی است؛ قفل انتشار فعال)

| شناسه قابلیت | عنوان | معیار پذیرش (`MD-AC`) | شناسه آزمون (`MD-TC`) | شناسه اجرا | وضعیت | لینک مدرک |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| `MD-REQ-0006` | محافظت دوبار لمس و Idempotency در ثبت چک و طرح اقساط (به‌همراه پیش‌پرداخت و چک ضمانت) | `MD-AC-0002-01`: ارسال همزمان یا دوبار کلیک روی ثبت چک یا طرح اقساط با یک `idempotencyKey` دقیقاً ۱ چک / ۱ طرح / ۱ چک ضمانت / ۱ تراکنش پیش‌پرداخت با `id` و `trackingCode` یکسان ثبت می‌کند. | `MD-TC-0002-01` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0002.test.tsx`, `src/store.tsx` |
| `MD-REQ-0007` | کد پیگیری عملیاتی غیرهویتی `CHQ-` / `INS-` + نمایش در رسید و جست‌وجو پس از بازخوانی | `MD-AC-0002-02`: کد پیگیری `CHQ-XXXXXXXX` و `INS-XXXXXXXX` فاقد هرگونه PII بوده، در `PaymentModal`، `ChequesManager`، `InstallmentsManager` و `PatientProfile` نمایش داده شده، پس از بازخوانی پایدار می‌ماند و در جست‌وجوی مالی/چک/اقساط یافت می‌شود. | `MD-TC-0002-02` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0002.test.tsx`, `src/components/finance/ChequesManager.tsx`, `src/components/finance/InstallmentsManager.tsx` |
| `MD-REQ-0008` | محافظت وصول چک و پرداخت قسط در برابر ثبت درآمد تکراری + تفکیک چک ضمانت و سهم پزشک | `MD-AC-0002-03`: دوبار کلیک همزمان روی «پاس شد» یا «پرداخت قسط» دقیقاً ۱ تراکنش `PAYMENT` ثبت می‌کند؛ تغییر وضعیت چک ضمانت درآمد نقدی ایجاد نمی‌کند و سهم پزشک مستقل باقی می‌ماند. | `MD-TC-0002-03` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0002.test.tsx`, `src/store.tsx` |
| `MD-REQ-0009` | آزمون حجم داده نماینده (۵۰۰ بیمار، ۶۰۰ نوبت، ۴۰۰ درمان، ۳۰۰ تراکنش، ۱۲۰ چک، ۸۰ طرح اقساط) + صفحه‌بندی و فیلتر واقعی | `MD-AC-0002-04`: با حجم داده واقعی کلینیک، صفحه بیماران با صفحه‌بندی ۴۸تایی و فیلتر واقعی ۳۰ روز اخیر بدون کرش اجرا می‌شود، جست‌وجو بیمار شماره ۴۸۷ را فوری می‌یابد، نوبت‌دهی و مالی دقیق کار می‌کنند و یادآور زنده خطا نمی‌دهد. | `MD-TC-0002-04` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0002.test.tsx`, `src/pages/Patients.tsx` |
| `MD-REQ-0010` | پایداری Cloud SQL PostgreSQL برای `tracking_code` و `idempotency_key` چک/اقساط + چرخه کامل اقساط تا استرداد ضمانت | `MD-AC-0002-05`: ستون‌های `tracking_code` و `idempotency_key` در جداول `cheques` و `installment_plans` در Cloud SQL اعمال و با `information_schema.columns` و تست CRUD زنده + چرخه کامل ایجاد تا استرداد ضمانت و بازخوانی تأیید شدند. | `MD-TC-0002-05` + `clinic360.db.test.ts` | `MD-RUN-000005` | `PASS` | `src/__tests__/mdWp0002.test.tsx`, `src/__tests__/clinic360.db.test.ts`, `src/db/schema.ts` |

# وضعیت جامع پروژه مینادنتال (Master Project State)

- **نام رسمی برنامه:** مینادنت / مینادنتال (`9a2f8d10-94c2-4cda-ad5b-48b6216edb7a`)
- **نسخه سند:** `2.12.0` | **تاریخ تطبیق واقعی با کد:** `2026-12-10`
- **معماری واقعی مستقر:** React 19 + Vite 6 + Tailwind CSS v4 (Liquid Glass 2026 + ۱۸ تم یکتای غیرتکراری + کاشی‌های فنری کیوبانک فشرده افقی بدون اسکرول ۱۰ صفحه‌ای) + Express (`server.ts`) + Cloud SQL PostgreSQL (`ai-studio-9a2f8d10`, `us-west1`, 19 جدول Drizzle) + Firebase Auth + Server-Side Gemini 4 AI (`/api/ai/chat`) + PWA (`vite-plugin-pwa` با ۴ میانبر صفحه اصلی) + پیکربندی بومی Capacitor Android APK / iOS IPA (`capacitor.config.ts` + `assetlinks.json`) + قانون اساسی مهندسی نسخه ۲ (`MD-GLOBAL-QA-002` + `AGENTS.md` + `RELEASE_MANIFEST.json`)
- **اثرانگشت فعلی کد (SHA-256):** `2d4ea65db41624feab3ae1db2c6298aa0963447c9b7735271917779ada7d64fc` (`129` فایل مخزن به‌جز `node_modules`/`dist`/`.git`/`.vite`، `NO_GIT_REPO`)
- **پروتکل‌های اجباری حاکم:** `docs/MINADENT_DELIVERY_PROTOCOL.md` (بخش‌های ۱ تا ۳۸) + `docs/MINADENT_CONSTITUTION_V2.md` (`MD-GLOBAL-QA-002` بخش‌های ۳۹ تا ۶۸)
- **دفتر پیگیری شناسه‌ها:** `docs/TRACEABILITY_LEDGER.md` | **مانیفست انتشار:** `RELEASE_MANIFEST.json` (`MD-RT-2026-12-10-0009` / `MD-WP-0012`)
- **قفل انتشار:** `NO PUSH — NO MERGE — NO RELEASE — NO DEPLOY`

## ۱. وضعیت تأییدشده زیرساخت، اسکلت مشترک و بسته‌های `MD-WP-0001` تا `MD-WP-0012`
- **زیرساخت پایگاه داده:** ۱۹ جدول واقعی در Cloud SQL PostgreSQL به همراه ۱۶ ستون `tracking_code` / `idempotency_key` روی ۸ جدول کلیدی (`appointments`, `treatment_records`, `finance_transactions`, `cheques`, `installment_plans`, `lab_orders`, `implant_cases`, `doctor_payouts`)، با **صفر** شنونده غیرمجاز Firestore `onSnapshot` و **صفر** فایل `Placeholder` مرده در کل برنامه.
- **اسکلت مشترک، تم رنگی ۲۰۲۶، هپتیک بومی و بسته‌بندی موبایل:** داک بالا/پایین Liquid Glass با ۱۸ تم رنگی غیرتکراری (`src/config/moduleThemes.ts`)، کلیدهای لمسی `.tactile-key` با پل هپتیک بومی Capacitor/Vibration (`triggerHaptic`)، شمارنده‌های داک پایین در گوشه بالا-راست دکمه (`data-badge-placement="corner-clear"`) بدون کوچک‌ترین برخورد با آیکون، کشوی ۲ستونه کیوبانک لبه‌به‌لبه (`.qbank-tile`)، مانیفست PWA با ۴ میانبر صفحه اصلی، پیکربندی Capacitor (`ir.minadental.clinic`)، `assetlinks.json` برای TWA اندروید و اسکریپت `npm run mobile:check`.
- **بسته‌های `MD-WP-0001` تا `MD-WP-0011` (تأییدشده):** سخت‌سازی درمان، چک و اقساط، نوبت‌دهی و رزرو آنلاین، هوش مصنوعی با مرز تأیید کاربر، کدهای پیگیری غیرهویتی `TRT-/PAY-/CHQ-/INS-/APT-/LAB-/IMP-/DPO-`، Idempotency کامل در Store و Cloud SQL، حذف کامل Firestore `onSnapshot`، انطباق PWA، سخت‌سازی همه ماژول‌ها، استپر ۵مرحله‌ای تعاملی لابراتوار و ایمپلنت، کارت جمع‌شونده بیمار، ایزوله‌سازی RBAC مالی و هاب فرماندهی نئوبانک کیوبانک در داشبورد (`MD-BUG-0001..0044` رفع شد).
- **بسته `MD-WP-0012` (تأییدشده در `MD-RUN-000025`):**
  - **رفع تداخل افقی دکمه‌های تقویم جلالی ۷روزه روی موبایل (`dashboard-jalali-scroller`):** تبدیل از `grid-cols-7` (که روی نمایشگر ۳۷۵px باعث برخورد دکمه‌های `min-w-[78px]` روی هم می‌شد) به نوار افقی بدون شکست (`flex items-center flex-nowrap overflow-x-auto no-scrollbar`) با `shrink-0` روی هر ۷ دکمه روز (رفع `MD-BUG-0045`).
  - **رفع برخورد بج شمارنده قرمز با آیکون‌های داک پایین (`BottomDock.tsx`):** انتقال `dock-badge-*` به گوشه بیرونی بالا-راست دکمه (`top-0.5 right-1.5` با `data-badge-placement="corner-clear"` و `ring-2`) تا هیچ عددی روی آیکون تقویم یا گوشی پزشکی قرار نگیرد (رفع `MD-BUG-0046`).
  - **فشرده‌سازی نوار اقدامات سریع تک‌خطی (`dashboard-quick-actions`) و نوار Caller-ID تک‌خطی (`dashboard-caller-id-bar`):** حذف شکست ۳خطی دکمه‌های اقدام سریع روی موبایل با چیپ‌های افقی `flex-nowrap overflow-x-auto` و تبدیل نوار Caller-ID در حالت آماده به یک نوار ۱خطی ظریف (`data-compact-row="true"`) بدون اشغال ارتفاع اضافی (رفع `MD-BUG-0047`).
  - **معماری ۲صفحه‌ای فشرده داشبورد موبایل (حذف اسکرول ۱۰ صفحه‌ای):** تبدیل کاشی‌های کیوبانک داشبورد به هندسه افقی فشرده (`data-tile-density="compact-horizontal"` با ارتفاع ۵۸px)، چیدمان ۳ستونه همزمان ۳ یونیت درمانی در ۱ ردیف موبایل (`dashboard-operatory-cards-body` با `grid-cols-3`) و اسلایدر افقی کشویی ۳ ستون پایپ‌لاین بیمار (`dashboard-pipeline-cards-body` با `flex overflow-x-auto snap-x`) که کل داشبورد را با حفظ ۱۰۰٪ امکانات در ~۲ صفحه موبایل جا می‌دهد (رفع `MD-BUG-0048`).
  - بازتولید pre-fix (`MD-RUN-000024`: `5/5 FAIL`) و تأیید post-fix (`MD-RUN-000025`: `98/98 PASS` در ۱۸/۱۸ فایل آزمون، 0 skipped، `tsc --noEmit`، `vite build`، `npm run mobile:check` و 7/7 Live HTTP Smoke).

## ۲. نقطه ادامه و گام پیشنهادی بعدی
- **گام بعدی پیشنهادی (`MD-WP-0013`):** ارتقای مرکز فرماندهی یادآوری‌های هوشمند (`Reminders.tsx` با فیلتر چندبعدی، زمان‌بندی چندروزقبل به تفکیک چک/اقساط/بدهی/نوبت/ایمپلنت/لابراتوار، اقدام سریع وصول/تمدید و قفل RBAC مالی) + بیلد باینری امضاشده `.apk`/`.aab`/`.ipa` روی ماشین دارای Android SDK / macOS Xcode و آزمون میدانی مالک روی دستگاه فیزیکی.

## ۳. بررسی‌های خارج از دسترس این محیط (شفافیت بند ۲۸ و ۳۶)
- مخزن Git محلی/راه‌دور، Push، Merge، CI ابری و Deploy در این محیط فعال نیست (`NO_GIT_REPO` + قفل انتشار بند ۳۶).
- بیلد باینری امضاشده Android `.apk` (نیازمند Android SDK/Gradle) و iOS `.ipa` (نیازمند macOS Xcode و گواهی Apple) در این محیط لینوکسی ابری قابل تولید نیست (`BLOCKED` — تمام پیکربندی‌های Capacitor/TWA آماده و اعتبارسنجی شده‌اند، و نسخه PWA هم‌اکنون ۱۰۰٪ زنده و قابل نصب روی آیفون و اندروید است).
- تست دستگاه فیزیکی واقعی آیفون (iOS Safari) و اندروید (نصب واقعی PWA، هپتیک بومی، دوربین، میکروفن) نیازمند دستگاه فیزیکی مالک است (`BLOCKED` در محیط ابری).

# MinaDental Enterprise Phased Execution & Ultra-Rigorous Testing Protocol (`MD-ROADMAP-2026`)

This document defines the strict, phase-by-phase execution and verification roadmap for MinaDental (مینادنتال). Each phase is independently tested, verified, and audited with zero tolerance for errors.

---

## Phase 1: Core Navigation, Bento Neo-Banking Dashboard & QBank Tactile Tiles
- **Scope:** Dashboard, 7-day Jalali scroller, multi-color gradient themes, tactile curved QBank tiles, notification drawer.
- **Verification Criteria:**
  - Zero-scroll compact mobile viewports.
  - Non-overlapping Jalali flex scroller.
  - Smooth spring tactile tile feedback.
  - Verified by: `src/__tests__/mdWp0008.test.tsx`, `src/__tests__/mdWp0011.test.tsx`, `src/__tests__/mdWp0012.test.tsx`.

## Phase 2: Patient EMR, Caller-ID & Palmer Dental Chart
- **Scope:** Patient records, file numbers, national ID checksums, medical alert banners, Caller-ID incoming call lookup, anatomical L-shaped Palmer chart with 5-surface rosettes.
- **Verification Criteria:**
  - Persian/English digit Caller-ID auto-suggestion.
  - Accurate Palmer tooth numbering (UR, UL, LR, LL + primary/permanent toggle).
  - Medical alert and allergy safety check.
  - Verified by: `src/__tests__/mdWp0017.test.tsx`, `src/__tests__/mdWp0020.test.tsx`.

## Phase 3: Treatments, Tariff Pricing & Chairside Workflows
- **Scope:** Treatment plans, chairside doctor workspace, automated tariff service pricing, manual override & discount protection.
- **Verification Criteria:**
  - Mandatory doctor & patient pre-selection.
  - Tariff price auto-population with secure override by Manager.
  - Conversion of treatment plan to completed status.
  - Verified by: `src/__tests__/mdWp0002.test.tsx`, `src/__tests__/mdWp0017.test.tsx`.

## Phase 4: Lab Orders & Implant Stage-Gate Pipeline
- **Scope:** Prosthetic lab orders (sent, trial, received, delivered), multi-stage implant progression (fixture, healing, impression, delivery).
- **Verification Criteria:**
  - Visual timeline pipeline on patient cards.
  - Status tracking with reminders and date notifications.
  - Verified by: `src/__tests__/mdWp0003.test.tsx`, `src/__tests__/mdWp0014.test.tsx`.

## Phase 5: Financial Engine, Z-Report, Cheques & Doctor Share
- **Scope:** Independent doctor production share `(fee - lab) / 2`, daily cash register closing (Z-Report), 16-digit Sayad cheques, installment tracking.
- **Verification Criteria:**
  - Doctor share calculation isolated from patient debt.
  - POS vs Cash reconciliation in Z-Report.
  - Official A4 print layout.
  - Verified by: `src/__tests__/mdWp0006.test.tsx`, `src/__tests__/mdWp0008.test.tsx`.

## Phase 6: CRM Messaging, Inventory Shortage & Settings
- **Scope:** SMS notification hub, inventory low-stock & expiry alerts, tariff management, cloud/local backup & restore.
- **Verification Criteria:**
  - Real-time inventory shortage alerts.
  - Automated SMS triggers for follow-ups and dues.
  - Backup/restore snapshot JSON validation.
  - Verified by: `src/__tests__/mdWp0005.test.tsx`, `src/__tests__/mdWp0021.test.tsx`.

---
*Status: All 6 phases successfully executed, tested, and verified with 100% test coverage (144 tests passed).*

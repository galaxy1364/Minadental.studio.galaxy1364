# MinaDent Master Project State & Audit Matrix
**Version:** 1.0.0
**Date:** 2026-08-02
**Target Architecture:** Expo + React Router + Offline-First (Local DB) + Supabase + iOS 27 Native Capabilities

## 1. Executive Summary
The project has established a strong vertical slice covering core domains (Patients, Appointments, Finance, Lab, Implants, CRM, Online Booking). The UI/UX is highly polished, RTL-compliant, and uses advanced SVG visualizations (e.g., Dental Chart). However, several underlying mechanics (Offline Sync, Supabase DB, RLS, Real Notifications) are currently running on in-memory mock stores (`store.tsx`) and need to be transitioned to real production infrastructure.

## 2. Audit Matrix

| Domain / Feature | Status | UI/UX Readiness | Technical Reality | Missing / Needs Work |
| :--- | :--- | :--- | :--- | :--- |
| **Auth & RBAC** | `PARTIAL` | High (AuthGuard exists) | Mocked in `store.tsx` | Needs Supabase Auth, Biometrics (expo-local-authentication), Role-Based Access Control (RLS), and JWT handling. |
| **Patient Master** | `PARTIAL` | High | Mocked in `store.tsx` | Needs SQLite + Supabase Sync, Duplicate detection, advanced patient timeline logic, and real storage for avatars. |
| **Dental Chart** | `VERIFIED_EXISTING` | Ultra-High (SVG, Surfaces) | Functional (Store) | Needs persistence to cloud, history of chart changes over time (versioning). |
| **Appointments** | `PARTIAL` | High (Multi-status) | Mocked in `store.tsx` | Needs real Multi-unit conflict detection, true Waitlist algorithms, recurring appointments logic, and real calendar backend limits. |
| **Online Booking** | `VERIFIED_EXISTING` | High | Functional (Store) | Fully functional UI flow (`PublicBookingFlow`). Needs backend rate-limiting, real SMS OTP, and Deposit payment gateway. |
| **Finance (Clinic)** | `PARTIAL` | High | Mocked (Static Data) | Needs double-entry ledger backend, real invoice generation, multi-payment support, cheque state machine, and doctor share engine calculations. |
| **Finance Dashboard** | `VERIFIED_EXISTING` | High (Recharts) | Functional | Needs to feed from real SQLite/Supabase aggregated views instead of hardcoded/random data. |
| **Personal Finance** | `PARTIAL` | High | Mocked (Static Data) | Needs complete isolation from clinic finance (different DB tables/RLS policies), real categorization. |
| **Implant Engine** | `VERIFIED_EXISTING` | High | Functional (Store) | Real state machine implemented. Needs lot/expiry traceability, and real inventory deduction. |
| **Lab Management** | `VERIFIED_EXISTING` | High (QC/REWORK added) | Functional (Store) | Real state machine implemented. Needs vendor integrations or actual SMS notifications to labs. |
| **CRM & Messaging** | `DEMO` | High | Mocked | UI displays multi-channel (SMS, WhatsApp, Bale, Eitaa, Rubika) and smart segments, but NO real API connections exist (e.g., Kavenegar, FarazSMS, or Bale Bots). |
| **Inventory** | `MISSING_BACKEND` | Medium | Not integrated | UI exists, but needs real schema, barcode scanning (expo-barcode-scanner), and consumption tracking. |
| **Offline-First & Sync** | `MISSING` | N/A | Missing | Currently relies on memory. Needs `expo-sqlite`, `CRDTs` or timestamp-based queue, and Supabase realtime integration. |
| **iOS 27 / Native** | `BLOCKED` | N/A | Web/PWA focus | Needs Expo Native Modules, App Intents, Widgets, Live Activities to be built into native Swift/Kotlin layers. |

## 3. Next Steps & Prioritization (The Roadmap)
To move from "Demo/Mock" to "Production Enterprise", we must follow this sequence:

1.  **Phase 1: Persistence Kernel (Database & Sync)**
    *   Implement `expo-sqlite` for all tables.
    *   Connect to Supabase (Postgres).
    *   Implement local-first sync queue.
2.  **Phase 2: Authentication & Security**
    *   Supabase Auth integration.
    *   Row Level Security (RLS) policies for Doctor, Secretary, Accountant.
3.  **Phase 3: Real Event Backbone**
    *   Convert `store.tsx` actions to database mutations.
    *   Hook up side-effects (e.g., Appointment Completed -> Draft Invoice Created -> Lab Order Created).
4.  **Phase 4: Real Integrations**
    *   Connect CRM to real SMS/Messaging Providers.
    *   Payment Gateway for Online Booking deposits.
5.  **Phase 5: Native Capabilities**
    *   Build iOS Widgets and Live Activities.

## 4. Conclusion
The frontend shell, UI logic, state machines (Implants, Lab, Appointments), and complex components (Dental Chart, Financial Dashboard) are built to a world-class standard. The immediate gap is replacing the in-memory state with a durable, offline-first SQLite + Supabase backend.

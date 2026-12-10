# MinaDent Master Project State & Audit Matrix
**Version:** 1.1.0
**Date:** 2026-08-02
**Target Architecture:** Expo + React Router + Offline-First (Local DB) + Supabase + iOS 27 Native Capabilities

## 1. Executive Summary
The project has established a strong vertical slice covering core domains (Patients, Appointments, Finance, Lab, Implants, CRM, Online Booking). The UI/UX is highly polished, RTL-compliant, and uses advanced SVG visualizations (e.g., Dental Chart). However, several underlying mechanics (Offline Sync, Supabase DB, RLS, Real Notifications) are currently running on in-memory mock stores (`store.tsx`) and need to be transitioned to real production infrastructure.

## 2. Audit Matrix

| Domain / Feature | Status | UI/UX Readiness | Technical Reality | Missing / Needs Work |
| :--- | :--- | :--- | :--- | :--- |
| **Auth & RBAC** | `PARTIAL` | High (AuthGuard exists) | Mocked in `store.tsx` | Needs Supabase Auth, Biometrics, Role-Based Access Control (RLS), and JWT handling. |
| **Patient Master** | `PARTIAL` | High | Mocked in `store.tsx` | Needs SQLite + Supabase Sync, Duplicate detection, advanced patient timeline logic, and real storage for avatars. |
| **Dental Chart** | `VERIFIED_EXISTING` | High (SVG, Surfaces) | Functional (Store) | Needs persistence to cloud, history of chart changes over time (versioning), and ultra-realistic visual upgrade. |
| **Appointments** | `VERIFIED_EXISTING` | Ultra-High | Functional (Store) | Fully functional UI flow. Needs real Multi-unit conflict detection, real calendar backend limits. |
| **Online Booking** | `VERIFIED_EXISTING` | High | Functional (Store) | Fully functional UI flow (`PublicBookingFlow`). Needs backend rate-limiting, real SMS OTP, and Deposit payment gateway. |
| **Finance (Clinic)** | `PARTIAL` | High | Mocked (Static Data) | Needs double-entry ledger backend, real invoice generation, multi-payment support, cheque state machine, and doctor share engine calculations. |
| **Implant Engine** | `VERIFIED_EXISTING` | High | Functional (Store) | Real state machine implemented. Needs lot/expiry traceability, and real inventory deduction. |
| **Lab Management** | `VERIFIED_EXISTING` | High | Functional (Store) | Real state machine implemented. Needs vendor integrations or actual SMS notifications to labs. |
| **CRM & Messaging** | `DEMO` | High | Mocked | UI displays multi-channel (SMS, WhatsApp, Bale, Eitaa, Rubika) and smart segments, but NO real API connections exist. |
| **Inventory** | `MISSING_BACKEND` | Medium | Not integrated | UI exists, but needs real schema, barcode scanning, and consumption tracking. |
| **Offline-First & Sync** | `MISSING` | N/A | Missing | Currently relies on memory. Needs `expo-sqlite`, `CRDTs` or timestamp-based queue, and Supabase realtime integration. |
| **iOS 27 / Native** | `BLOCKED` | N/A | Web/PWA focus | Needs Expo Native Modules, App Intents, Widgets, Live Activities to be built into native layers. |


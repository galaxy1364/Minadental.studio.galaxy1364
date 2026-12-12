import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import {
  User,
  Role,
  Patient,
  Appointment,
  LabOrder,
  LabDirectoryEntry,
  WaitlistItem,
  ImplantLifecycle,
  FinanceTransaction,
  DoctorProfile,
  TreatmentRecord,
  DoctorPayout,
  ChequeRecord,
  ChequeStatus,
  InstallmentPlan,
  InstallmentItem,
  ReminderSettings,
  CustomReminder,
  ServiceTariff,
  InventoryItem,
  StaffMember,
  PersonalFinanceItem,
  MarketingCampaign,
  InsuranceProvider,
  PatientImage,
} from './types';
import { v4 as uuidv4 } from 'uuid';
import { db, auth, authFetch, signInWithGoogle, signOutUser, OperationType, handleFirestoreError } from './lib/firebase';
import { onAuthStateChanged } from 'firebase/auth';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { calculateDoctorShare, getMonthlyDoctorProductionBefore, safeMoneyInt } from './utils/financeEngine';
import { toEnglishDigits } from './utils';
import { findAppointmentConflict, normalizeMobile } from './utils/appointmentEngine';
import { parsePalmerTooth } from './utils/palmer';
import {
  computeBackupChecksum,
  enqueueOfflineMutation,
  flushOfflineQueue,
} from './utils/offlineSyncQueue';
import { addDays, format } from 'date-fns-jalali';

const sanitizeForFirestore = (obj: any): any => JSON.parse(JSON.stringify(obj));

const TRACKING_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function generateTrackingCode(
  prefix: 'TRT' | 'PAY' | 'CHQ' | 'INS' | 'APT' | 'LAB' | 'IMP' | 'DPO'
): string {
  let suffix = '';
  for (let i = 0; i < 8; i++) {
    suffix += TRACKING_ALPHABET[Math.floor(Math.random() * TRACKING_ALPHABET.length)];
  }
  return `${prefix}-${suffix}`;
}

const CLOUD_SQL_ENDPOINT_MAP: Record<string, string> = {
  patients: '/api/clinic/patients',
  appointments: '/api/clinic/appointments',
  doctors: '/api/clinic/doctors',
  treatmentRecords: '/api/clinic/treatments',
  doctorPayouts: '/api/clinic/payouts',
  installmentPlans: '/api/clinic/installments',
  cheques: '/api/clinic/cheques',
  financeTransactions: '/api/clinic/transactions',
  reminders: '/api/clinic/reminders',
  labOrders: '/api/clinic/labs',
  implantCases: '/api/clinic/implants',
  inventoryItems: '/api/clinic/inventory',
  services: '/api/clinic/services',
  staffMembers: '/api/clinic/staff',
  personalFinance: '/api/clinic/personal-finance',
  campaigns: '/api/clinic/campaigns',
  insurances: '/api/clinic/insurances',
  patientImages: '/api/clinic/images',
};

const FIRESTORE_MIRROR_COLLECTIONS = new Set([
  'patients',
  'appointments',
  'doctors',
  'treatmentRecords',
  'doctorPayouts',
  'installmentPlans',
  'cheques',
  'financeTransactions',
  'reminders',
]);

async function syncDocToCloudSql(collectionName: string, id: string, fullData: any) {
  const endpoint = CLOUD_SQL_ENDPOINT_MAP[collectionName];
  if (!endpoint || !auth.currentUser) return false;
  const sanitized = sanitizeForFirestore(fullData);
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    enqueueOfflineMutation({ collection: collectionName, id, op: 'UPSERT', payload: sanitized });
    return false;
  }
  try {
    const res = await authFetch(`${endpoint}/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(sanitized),
    });
    if (!res.ok) {
      if (res.status >= 500 || res.status === 429) {
        enqueueOfflineMutation({ collection: collectionName, id, op: 'UPSERT', payload: sanitized });
      }
      console.error(`Cloud SQL sync failed [${collectionName}/${id}]:`, res.status);
      return false;
    }
    return true;
  } catch (error) {
    enqueueOfflineMutation({ collection: collectionName, id, op: 'UPSERT', payload: sanitized });
    console.error(`Cloud SQL sync error [${collectionName}/${id}]:`, error);
    return false;
  }
}

async function syncDocEverywhere(collectionName: string, id: string, fullData: any) {
  if (!auth.currentUser) return;
  if (FIRESTORE_MIRROR_COLLECTIONS.has(collectionName)) {
    try {
      await setDoc(doc(db, collectionName, id), sanitizeForFirestore(fullData));
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${collectionName}/${id}`);
    }
  }
  await syncDocToCloudSql(collectionName, id, fullData);
}

async function deleteDocEverywhere(collectionName: string, id: string) {
  if (!auth.currentUser) return;
  if (FIRESTORE_MIRROR_COLLECTIONS.has(collectionName)) {
    try {
      await deleteDoc(doc(db, collectionName, id));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
    }
  }
  const endpoint = CLOUD_SQL_ENDPOINT_MAP[collectionName];
  if (endpoint) {
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      enqueueOfflineMutation({ collection: collectionName, id, op: 'DELETE' });
      return;
    }
    try {
      const res = await authFetch(`${endpoint}/${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (!res.ok && (res.status >= 500 || res.status === 429)) {
        enqueueOfflineMutation({ collection: collectionName, id, op: 'DELETE' });
      }
    } catch (error) {
      enqueueOfflineMutation({ collection: collectionName, id, op: 'DELETE' });
      console.error(`Cloud SQL delete error [${collectionName}/${id}]:`, error);
    }
  }
}

interface AppState {
  currentUser: User | null;
  patients: Patient[];
  appointments: Appointment[];
  labOrders: LabOrder[];
  labDirectory: LabDirectoryEntry[];
  implantCases: ImplantLifecycle[];
  financeTransactions: FinanceTransaction[];
  waitlist: WaitlistItem[];
  doctors: DoctorProfile[];
  treatmentRecords: TreatmentRecord[];
  doctorPayouts: DoctorPayout[];
  cheques: ChequeRecord[];
  installmentPlans: InstallmentPlan[];
  reminderSettings: ReminderSettings;
  customReminders: CustomReminder[];
  services: ServiceTariff[];
  inventoryItems: InventoryItem[];
  staffMembers: StaffMember[];
  personalFinance: PersonalFinanceItem[];
  campaigns: MarketingCampaign[];
  insurances: InsuranceProvider[];
  patientImages: PatientImage[];
  lastCloudSyncAt?: string;
  isAuthenticated: boolean;
  theme: 'light' | 'dark';
}

interface AddInstallmentPlanInput {
  patientId: string;
  title: string;
  totalAmount: number;
  downPayment: number;
  downPaymentMethod?: 'CASH' | 'CARD' | 'TRANSFER';
  installmentCount: number;
  intervalDays: number;
  startDate: string;
  reminderDaysBefore: number;
  notes?: string;
  idempotencyKey?: string;
  guaranteeCheque?: {
    sayadiNumber: string;
    bankName: string;
    issuerName: string;
    issuerMobile?: string;
    amount: number;
    dueDate: string;
    notes?: string;
  };
}

interface AppContextType extends AppState {
  canEditPrices: boolean;
  canViewFinance: boolean;
  canManageStaff: boolean;
  canRecordTreatments: boolean;
  canManageAppointments: boolean;
  login: (phone: string, code: string) => Promise<void>;
  loginWithGoogleAccount: () => Promise<boolean>;
  switchClinicRole: (role: Role, name?: string) => void;
  logout: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  addPatient: (
    patient: Omit<Patient, 'id' | 'createdAt' | 'fileNumber' | 'consents'> & {
      fileNumber?: string;
      consents?: Patient['consents'];
    }
  ) => Promise<Patient>;
  updatePatient: (id: string, updates: Partial<Patient>) => void;
  deletePatient: (id: string) => Promise<boolean>;
  mergeDuplicatePatients: (primaryId: string, duplicateId: string) => Promise<boolean>;
  addAppointment: (appointment: Omit<Appointment, 'id' | 'createdAt'>) => Promise<Appointment>;
  updateAppointmentStatus: (id: string, status: Appointment['status']) => void;
  updateAppointment: (id: string, data: Partial<Appointment>) => Promise<Appointment | null>;
  convertTempAppointmentToPatient: (appointmentId: string) => Promise<Patient | null>;
  // Lab
  addLabOrder: (order: Omit<LabOrder, 'id'>) => Promise<LabOrder>;
  updateLabOrderStatus: (id: string, status: LabOrder['status']) => void;
  addLabDirectoryEntry: (entry: Omit<LabDirectoryEntry, 'id'>) => void;
  // Waitlist & Chart
  addToWaitlist: (item: Omit<WaitlistItem, 'id' | 'createdAt' | 'status'>) => Promise<WaitlistItem>;
  updateWaitlistStatus: (id: string, status: WaitlistItem['status']) => void;
  updatePatientToothState: (patientId: string, toothStateOrCode: any, optionalStatus?: any) => void;
  // Implants
  addImplantCase: (implant: Omit<ImplantLifecycle, 'id'>) => Promise<ImplantLifecycle>;
  updateImplantStage: (id: string, stage: ImplantLifecycle['stage'], nextStageDate?: string) => void;
  updateImplantCase: (id: string, updates: Partial<ImplantLifecycle>) => void;
  // Finance
  addFinanceTransaction: (transaction: Omit<FinanceTransaction, 'id' | 'createdAt'>) => Promise<FinanceTransaction>;
  addCheque: (cheque: Omit<ChequeRecord, 'id' | 'createdAt'>) => Promise<ChequeRecord>;
  updateChequeStatus: (id: string, status: ChequeStatus) => Promise<void>;
  updateChequeReminder: (id: string, reminderDaysBefore: number, reminderEnabled: boolean) => void;
  addInstallmentPlan: (input: AddInstallmentPlanInput) => Promise<InstallmentPlan>;
  payInstallmentItem: (
    planId: string,
    itemId: string,
    method: 'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE'
  ) => Promise<void>;
  updateInstallmentReminder: (planId: string, reminderDaysBefore: number) => void;
  addDoctorProfile: (doctor: Omit<DoctorProfile, 'id'>) => Promise<DoctorProfile>;
  updateDoctorProfile: (id: string, updates: Partial<DoctorProfile>) => void;
  addTreatmentRecord: (
    record: Omit<TreatmentRecord, 'id' | 'calculatedDoctorShare' | 'createdAt'>,
    alsoAddPatientDebt?: boolean
  ) => Promise<TreatmentRecord>;
  addDoctorPayout: (payout: Omit<DoctorPayout, 'id' | 'createdAt'>) => Promise<DoctorPayout>;
  // Reminders
  updateReminderSettings: (updates: Partial<ReminderSettings>) => void;
  snoozeReminder: (reminderId: string, hours?: number) => void;
  clearSnoozedReminders: () => void;
  addCustomReminder: (reminder: Omit<CustomReminder, 'id' | 'createdAt' | 'isDone'>) => Promise<CustomReminder>;
  toggleCustomReminderDone: (id: string) => void;
  deleteCustomReminder: (id: string) => void;
  // Services / Tariffs
  addServiceTariff: (service: Omit<ServiceTariff, 'id'>) => Promise<ServiceTariff>;
  updateServiceTariff: (id: string, updates: Partial<ServiceTariff>) => void;
  deleteServiceTariff: (id: string) => void;
  // Inventory
  addInventoryItem: (item: Omit<InventoryItem, 'id' | 'lastUpdated'>) => Promise<InventoryItem>;
  adjustInventoryStock: (id: string, delta: number) => void;
  deleteInventoryItem: (id: string) => void;
  // Staff / RBAC
  addStaffMember: (member: Omit<StaffMember, 'id' | 'createdAt'>) => Promise<StaffMember>;
  updateStaffMember: (id: string, updates: Partial<StaffMember>) => void;
  deleteStaffMember: (id: string) => void;
  // Personal Finance
  addPersonalFinanceItem: (item: Omit<PersonalFinanceItem, 'id' | 'createdAt'>) => Promise<PersonalFinanceItem>;
  payPersonalFinanceInstallment: (id: string, amount?: number) => void;
  deletePersonalFinanceItem: (id: string) => void;
  // Marketing / CRM
  addCampaign: (campaign: Omit<MarketingCampaign, 'id' | 'createdAt'>) => Promise<MarketingCampaign>;
  markCampaignSent: (id: string) => void;
  // Insurances
  addInsuranceProvider: (ins: Omit<InsuranceProvider, 'id'>) => Promise<InsuranceProvider>;
  updateInsuranceProvider: (id: string, updates: Partial<InsuranceProvider>) => void;
  deleteInsuranceProvider: (id: string) => void;
  // Patient Images (PACS)
  addPatientImage: (img: Omit<PatientImage, 'id'>) => Promise<PatientImage>;
  deletePatientImage: (id: string) => void;
  // Backup & Cloud Sync
  exportBackupJson: () => string;
  importBackupJson: (jsonText: string) => { ok: boolean; error?: string };
  syncAllToCloudSql: () => Promise<{ ok: boolean; syncedCount: number; error?: string }>;
}

const now = Date.now();
const DAY_MS = 24 * 60 * 60 * 1000;

const defaultDoctors: DoctorProfile[] = [
  {
    id: 'doc-mehdi',
    name: 'دکتر مهدی امیری',
    specialty: 'مدیر کلینیک و جراح ایمپلنت',
    isManager: true,
    shareModel: 'PERCENTAGE',
    sharePercent: 100,
    deductLabCost: true,
    mobile: '09120000000',
    email: 'galaxy.mehdi1364@gmail.com',
  },
  {
    id: 'doc-mina',
    name: 'دکتر مینا مازندرانی',
    specialty: 'متخصص ترمیمی و زیبایی',
    isManager: false,
    shareModel: 'NET_AFTER_LAB_HALF',
    sharePercent: 50,
    deductLabCost: true,
    mobile: '09124445566',
  },
  {
    id: 'doc-sara',
    name: 'دکتر سارا کریمی',
    specialty: 'متخصص درمان ریشه (اندو)',
    isManager: false,
    shareModel: 'PERCENTAGE',
    sharePercent: 45,
    deductLabCost: true,
    mobile: '09127778899',
  },
  {
    id: 'doc-reza',
    name: 'دکتر رضا حسینی',
    specialty: 'جراح فک و ایمپلنت',
    isManager: false,
    shareModel: 'FIXED_PER_PROCEDURE',
    sharePercent: 0,
    deductLabCost: false,
    defaultFixedFee: 4500000,
    mobile: '09123339988',
  },
];

const defaultServices: ServiceTariff[] = [
  { id: 'srv-1', title: 'ویزیت و معاینه تخصصی', category: 'GENERAL', defaultFee: 400000, defaultLabCost: 0, durationMinutes: 20, active: true },
  { id: 'srv-2', title: 'جرم‌گیری و بروساژ دو فک', category: 'GENERAL', defaultFee: 1800000, defaultLabCost: 0, durationMinutes: 30, active: true },
  { id: 'srv-3', title: 'کشیدن دندان (Extract)', category: 'SURGERY', defaultFee: 1200000, defaultLabCost: 0, durationMinutes: 30, active: true },
  { id: 'srv-4', title: 'جراحی دندان عقل نهفته', category: 'SURGERY', defaultFee: 7500000, defaultLabCost: 0, durationMinutes: 60, active: true },
  { id: 'srv-5', title: 'ترمیم کامپوزیت زیبایی', category: 'RESTORATION', defaultFee: 2400000, defaultLabCost: 0, durationMinutes: 45, active: true },
  { id: 'srv-6', title: 'ترمیم آمالگام', category: 'RESTORATION', defaultFee: 1600000, defaultLabCost: 0, durationMinutes: 30, active: true },
  { id: 'srv-7', title: 'درمان ریشه (RCT) یک کاناله', category: 'ENDO', defaultFee: 3200000, defaultLabCost: 0, durationMinutes: 45, active: true },
  { id: 'srv-8', title: 'درمان ریشه (RCT) سه کاناله', category: 'ENDO', defaultFee: 6000000, defaultLabCost: 0, durationMinutes: 60, active: true },
  { id: 'srv-9', title: 'جراحی فیکسچر ایمپلنت Straumann', category: 'IMPLANT', defaultFee: 24000000, defaultLabCost: 4000000, durationMinutes: 60, active: true },
  { id: 'srv-10', title: 'هیلینگ و قالب‌گیری ایمپلنت', category: 'IMPLANT', defaultFee: 3500000, defaultLabCost: 800000, durationMinutes: 30, active: true },
  { id: 'srv-11', title: 'روکش زیرکونیا تمام سرامیک', category: 'PROSTHESIS', defaultFee: 8500000, defaultLabCost: 2500000, durationMinutes: 45, active: true },
  { id: 'srv-12', title: 'روکش PFM', category: 'PROSTHESIS', defaultFee: 5500000, defaultLabCost: 1600000, durationMinutes: 45, active: true },
];

const defaultInventory: InventoryItem[] = [
  { id: 'inv-1', name: 'کامپوزیت 3M Z350 (رنگ A2)', category: 'مواد ترمیمی', barcode: '8801234501', stock: 3, minStock: 5, unit: 'سرنگ', unitPrice: 1850000, expiryDate: new Date(now + 180 * DAY_MS).toISOString(), supplier: 'تجهیزات دنتال پارس', lastUpdated: new Date().toISOString() },
  { id: 'inv-2', name: 'کارتریج بی‌حسی لیدوکائین ۲٪', category: 'دارو و بی‌حسی', barcode: '8801234502', stock: 45, minStock: 20, unit: 'بسته ۵۰ عددی', unitPrice: 920000, expiryDate: new Date(now + 240 * DAY_MS).toISOString(), supplier: 'دارو پخش', lastUpdated: new Date().toISOString() },
  { id: 'inv-3', name: 'فیکسچر ایمپلنت Straumann 4.1x10', category: 'قطعات ایمپلنت', barcode: '8801234503', stock: 2, minStock: 4, unit: 'عدد', unitPrice: 9800000, expiryDate: new Date(now + 400 * DAY_MS).toISOString(), supplier: 'نمایندگی اشترومن', lastUpdated: new Date().toISOString() },
  { id: 'inv-4', name: 'دستکش نیتریل بدون پودر (سایز M)', category: 'مصرفی عمومی', barcode: '8801234504', stock: 12, minStock: 10, unit: 'جعبه ۱۰۰ عددی', unitPrice: 310000, expiryDate: new Date(now + 20 * DAY_MS).toISOString(), supplier: 'مدیکال تک', lastUpdated: new Date().toISOString() },
];

const defaultStaff: StaffMember[] = [
  { id: 'stf-1', name: 'دکتر مهدی امیری', role: 'MANAGER', email: 'galaxy.mehdi1364@gmail.com', mobile: '09120000000', active: true, canEditPrices: true, canViewFinance: true, canManageStaff: true, createdAt: new Date(now - 30 * DAY_MS).toISOString() },
  { id: 'stf-2', name: 'دکتر مینا مازندرانی', role: 'DOCTOR', email: 'mina.dental@example.com', mobile: '09124445566', active: true, canEditPrices: false, canViewFinance: true, canManageStaff: false, createdAt: new Date(now - 25 * DAY_MS).toISOString() },
  { id: 'stf-3', name: 'خانم زهرا محمدی', role: 'SECRETARY', email: 'reception.minadent@example.com', mobile: '09128887766', active: true, canEditPrices: false, canViewFinance: true, canManageStaff: false, createdAt: new Date(now - 20 * DAY_MS).toISOString() },
  { id: 'stf-4', name: 'خانم نسترن کریمی', role: 'ASSISTANT', email: 'assistant.minadent@example.com', mobile: '09125554433', active: true, canEditPrices: false, canViewFinance: false, canManageStaff: false, createdAt: new Date(now - 15 * DAY_MS).toISOString() },
];

const defaultPersonalFinance: PersonalFinanceItem[] = [
  { id: 'pf-1', kind: 'LOAN', title: 'وام تجهیزات دندانپزشکی (بانک ملت)', counterparty: 'بانک ملت شعبه ونک', totalAmount: 300000000, remainingAmount: 180000000, monthlyInstallment: 15000000, dueDate: new Date(now + 3 * DAY_MS).toISOString(), status: 'ACTIVE', notes: 'قسط دهم هر ماه', createdAt: new Date(now - 120 * DAY_MS).toISOString() },
  { id: 'pf-2', kind: 'RENT', title: 'اجاره ماهانه مطب', counterparty: 'مالک ساختمان پزشکان', totalAmount: 35000000, remainingAmount: 35000000, monthlyInstallment: 35000000, dueDate: new Date(now + 10 * DAY_MS).toISOString(), status: 'ACTIVE', notes: 'واریز اول هر ماه', createdAt: new Date(now - 60 * DAY_MS).toISOString() },
  { id: 'pf-3', kind: 'DEBT', title: 'حساب خرید قطعات ایمپلنت', counterparty: 'شرکت ایمپلنت پارس', totalAmount: 22000000, remainingAmount: 12000000, monthlyInstallment: 6000000, dueDate: new Date(now + 2 * DAY_MS).toISOString(), status: 'ACTIVE', notes: 'تسویه در دو نوبت', createdAt: new Date(now - 15 * DAY_MS).toISOString() },
];

const defaultCampaigns: MarketingCampaign[] = [
  { id: 'cmp-1', title: 'یادآوری چکاپ و جرم‌گیری ۶ ماهه', audience: 'RECALL', channel: 'WHATSAPP', messageTemplate: 'سلام {name} عزیز، ۶ ماه از آخرین ویزیت شما در کلینیک مینادنتال گذشت. جهت رزرو وقت چکاپ رایگان پاسخ دهید.', targetCount: 3, sentAt: new Date(now - 7 * DAY_MS).toISOString(), status: 'SENT', createdAt: new Date(now - 7 * DAY_MS).toISOString() },
  { id: 'cmp-2', title: 'پیگیری اقساط سررسید شده', audience: 'OVERDUE_INSTALLMENTS', channel: 'SMS', messageTemplate: 'بیمار گرامی {name}، یادآوری می‌گردد موعد قسط درمانی شما در کلینیک مینادنتال فرا رسیده است.', targetCount: 2, status: 'DRAFT', createdAt: new Date(now - 2 * DAY_MS).toISOString() },
];

const defaultInsurances: InsuranceProvider[] = [
  { id: 'ins-1', name: 'بیمه تکمیلی دانا', coveragePercent: 70, annualCeiling: 25000000, contractNumber: 'DN-1404-88', contactPhone: '02188776655', notes: 'شامل ترمیم، عصب‌کشی و جراحی', active: true },
  { id: 'ins-2', name: 'بیمه تکمیلی ایران (SOS)', coveragePercent: 80, annualCeiling: 35000000, contractNumber: 'IR-1404-12', contactPhone: '02188554433', notes: 'نیاز به معرفی‌نامه آنلاین', active: true },
  { id: 'ins-3', name: 'بیمه تکمیلی آسیا', coveragePercent: 65, annualCeiling: 20000000, contractNumber: 'AS-1404-41', contactPhone: '02188221100', active: true },
];

const defaultLabDirectory: LabDirectoryEntry[] = [
  { id: 'ld-1', name: 'لابراتوار نجداکی (Najdaki)', type: 'FIXED', phone: '02122334455', address: 'تهران، سعادت‌آباد' },
  { id: 'ld-2', name: 'لابراتوار هژبری (Hezbari)', type: 'REMOVABLE', phone: '02188665544', address: 'تهران، ونک' },
  { id: 'ld-3', name: 'لابراتوار دیجیتال پارس دنتال', type: 'BOTH', phone: '02144556677', address: 'تهران، ستارخان' },
];

const defaultTreatmentRecords: TreatmentRecord[] = [
  {
    id: 'TR-1',
    patientId: '1',
    doctorId: 'doc-mehdi',
    toothNumber: 'UR6',
    title: 'جراحی فیکسچر ایمپلنت Straumann',
    category: 'IMPLANT',
    date: new Date(now - 5 * DAY_MS).toISOString(),
    fee: 24000000,
    labCost: 4000000,
    calculatedDoctorShare: 20000000,
    notes: 'بیمار بخشی را چک و اقساط داده است؛ سهم پزشک از کل کارکرد محاسبه می‌شود.',
    createdAt: new Date(now - 5 * DAY_MS).toISOString(),
  },
  {
    id: 'TR-2',
    patientId: '2',
    doctorId: 'doc-mina',
    toothNumber: 'UL4',
    title: 'روکش زیرکونیا تمام سرامیک و ترمیم',
    category: 'PROSTHESIS',
    date: new Date(now - 3 * DAY_MS).toISOString(),
    fee: 14000000,
    labCost: 3000000,
    calculatedDoctorShare: 5500000,
    notes: 'بیمار هنوز بدهکار به مطب است، اما سهم ۵۰٪ پزشک کامل ثبت شده است.',
    createdAt: new Date(now - 3 * DAY_MS).toISOString(),
  },
  {
    id: 'TR-3',
    patientId: '3',
    doctorId: 'doc-sara',
    toothNumber: 'LL6',
    title: 'عصب‌کشی تخصصی سه کاناله (RCT)',
    category: 'ENDO',
    date: new Date(now - 1 * DAY_MS).toISOString(),
    fee: 6000000,
    labCost: 0,
    calculatedDoctorShare: 2700000,
    notes: 'درمان تکمیل شد — پرداخت بیمار به صورت اقساط ۲ ماهه.',
    createdAt: new Date(now - 1 * DAY_MS).toISOString(),
  },
  {
    id: 'TR-4',
    patientId: '1',
    doctorId: 'doc-reza',
    toothNumber: 'LR6',
    title: 'جراحی دندان عقل نهفته',
    category: 'SURGERY',
    date: new Date(now - 2 * DAY_MS).toISOString(),
    fee: 7500000,
    labCost: 0,
    overrideShareModel: 'FIXED_PER_PROCEDURE',
    fixedDoctorFee: 4500000,
    calculatedDoctorShare: 4500000,
    notes: 'دستمزد ثابت جراحی',
    createdAt: new Date(now - 2 * DAY_MS).toISOString(),
  },
];

const defaultCheques: ChequeRecord[] = [
  {
    id: 'CHQ-1',
    patientId: '1',
    chequeKind: 'CLEARING',
    sayadiNumber: '6219861045238912',
    bankName: 'بانک ملت',
    issuerName: 'علی رضایی',
    issuerMobile: '09121111111',
    amount: 8000000,
    issueDate: new Date(now - 10 * DAY_MS).toISOString(),
    dueDate: new Date(now + 2 * DAY_MS).toISOString(),
    status: 'PENDING',
    reminderDaysBefore: 3,
    reminderEnabled: true,
    notes: 'بابت مرحله دوم ایمپلنت',
    createdAt: new Date(now - 10 * DAY_MS).toISOString(),
  },
  {
    id: 'CHQ-2',
    patientId: '2',
    chequeKind: 'CLEARING',
    sayadiNumber: '4819204451982034',
    bankName: 'بانک سامان',
    issuerName: 'مریم احمدی',
    issuerMobile: '09122222222',
    amount: 5000000,
    issueDate: new Date(now - 20 * DAY_MS).toISOString(),
    dueDate: new Date(now).toISOString(),
    status: 'PENDING',
    reminderDaysBefore: 3,
    reminderEnabled: true,
    notes: 'چک تسویه روکش زیرکونیا',
    createdAt: new Date(now - 20 * DAY_MS).toISOString(),
  },
  {
    id: 'CHQ-GUAR-1',
    patientId: '2',
    chequeKind: 'GUARANTEE',
    sayadiNumber: '9087654321123456',
    bankName: 'بانک پاسارگاد',
    issuerName: 'مریم احمدی',
    issuerMobile: '09122222222',
    amount: 12000000,
    issueDate: new Date(now - 15 * DAY_MS).toISOString(),
    dueDate: new Date(now + 75 * DAY_MS).toISOString(),
    status: 'HELD',
    linkedInstallmentPlanId: 'INST-PLAN-1',
    reminderDaysBefore: 5,
    reminderEnabled: true,
    notes: 'چک ضمانت طرح اقساط ۳ ماهه روکش و ترمیم (امانت نزد مطب)',
    createdAt: new Date(now - 15 * DAY_MS).toISOString(),
  },
  {
    id: 'CHQ-GUAR-2',
    patientId: '3',
    chequeKind: 'GUARANTEE',
    sayadiNumber: '7741258963014785',
    bankName: 'بانک ملی',
    issuerName: 'سارا کاظمی',
    issuerMobile: '09123333333',
    amount: 10000000,
    issueDate: new Date(now - 40 * DAY_MS).toISOString(),
    dueDate: new Date(now + 3 * DAY_MS).toISOString(),
    status: 'HELD',
    reminderDaysBefore: 5,
    reminderEnabled: true,
    notes: 'چک ضمانت پرونده عصب‌کشی و پروتز',
    createdAt: new Date(now - 40 * DAY_MS).toISOString(),
  },
];

const defaultInstallmentPlans: InstallmentPlan[] = [
  {
    id: 'INST-PLAN-1',
    patientId: '2',
    title: 'اقساط روکش زیرکونیا و ترمیم',
    totalAmount: 14000000,
    downPayment: 5000000,
    remainingPrincipal: 9000000,
    installmentCount: 3,
    intervalDays: 30,
    startDate: new Date(now - 15 * DAY_MS).toISOString(),
    reminderDaysBefore: 3,
    guaranteeChequeId: 'CHQ-GUAR-1',
    status: 'ACTIVE',
    notes: 'دارای چک ضمانت ۱۲ میلیونی بانک پاسارگاد',
    createdAt: new Date(now - 15 * DAY_MS).toISOString(),
    items: [
      { id: 'INST-1-1', index: 1, amount: 3000000, dueDate: new Date(now - 2 * DAY_MS).toISOString(), status: 'OVERDUE', reminderDaysBefore: 3 },
      { id: 'INST-1-2', index: 2, amount: 3000000, dueDate: new Date(now + 28 * DAY_MS).toISOString(), status: 'PENDING', reminderDaysBefore: 3 },
      { id: 'INST-1-3', index: 3, amount: 3000000, dueDate: new Date(now + 58 * DAY_MS).toISOString(), status: 'PENDING', reminderDaysBefore: 3 },
    ],
  },
  {
    id: 'INST-PLAN-2',
    patientId: '3',
    title: 'اقساط عصب‌کشی سه‌کاناله',
    totalAmount: 6000000,
    downPayment: 2000000,
    remainingPrincipal: 4000000,
    installmentCount: 2,
    intervalDays: 30,
    startDate: new Date(now - 28 * DAY_MS).toISOString(),
    reminderDaysBefore: 3,
    status: 'ACTIVE',
    createdAt: new Date(now - 28 * DAY_MS).toISOString(),
    items: [
      { id: 'INST-2-1', index: 1, amount: 2000000, dueDate: new Date(now + 1 * DAY_MS).toISOString(), status: 'PENDING', reminderDaysBefore: 3 },
      { id: 'INST-2-2', index: 2, amount: 2000000, dueDate: new Date(now + 31 * DAY_MS).toISOString(), status: 'PENDING', reminderDaysBefore: 3 },
    ],
  },
];

const defaultDoctorPayouts: DoctorPayout[] = [
  { id: 'PAYOUT-1', doctorId: 'doc-mina', amount: 2000000, date: new Date(now - 1 * DAY_MS).toISOString(), method: 'TRANSFER', notes: 'علی‌الحساب کارکرد هفته جاری', createdAt: new Date(now - 1 * DAY_MS).toISOString() },
];

const defaultReminderSettings: ReminderSettings = {
  chequeDaysBefore: 3,
  installmentDaysBefore: 3,
  guaranteeReviewDaysBefore: 5,
  appointmentHoursBefore: 2,
  browserNotificationsEnabled: false,
  labDaysBefore: 2,
  implantDaysBefore: 7,
  inventoryExpiryDaysBefore: 30,
  inventoryLowStockEnabled: true,
  personalFinanceDaysBefore: 5,
  recallDays: 180,
  soundAndVibrateEnabled: true,
  quietHoursEnabled: false,
  quietStartHour: 22,
  quietEndHour: 8,
  digestEnabled: true,
  snoozedUntilMap: {},
};

const defaultCustomReminders: CustomReminder[] = [
  { id: 'REM-1', title: 'پیگیری واریز قسط معوقه مریم احمدی', description: 'تماس جهت هماهنگی پرداخت قسط اول روکش', dueDate: new Date(now).toISOString(), category: 'INSTALLMENT', patientId: '2', daysBefore: 2, priority: 'HIGH', isDone: false, createdAt: new Date(now - DAY_MS).toISOString() },
];

const defaultState: AppState = {
  currentUser: null,
  patients: [
    { id: '1', fileNumber: 'MD-1000', firstName: 'علی', lastName: 'رضایی', mobile: '09121111111', insuranceId: 'ins-1', createdAt: new Date().toISOString() },
    { id: '2', fileNumber: 'MD-1001', firstName: 'مریم', lastName: 'احمدی', mobile: '09122222222', insuranceId: 'ins-2', createdAt: new Date().toISOString() },
    { id: '3', fileNumber: 'MD-1002', firstName: 'سارا', lastName: 'کاظمی', mobile: '09123333333', createdAt: new Date().toISOString() },
  ],
  appointments: [
    { id: '101', patientId: '1', doctorId: 'doc-mehdi', unitId: 'BLUE', date: new Date(new Date().setHours(10, 0, 0, 0)).toISOString(), durationMinutes: 30, status: 'BOOKED', type: 'ویزیت عمومی', createdAt: new Date().toISOString() },
    { id: '102', patientId: '2', doctorId: 'doc-mina', unitId: 'YELLOW', date: new Date(new Date().setHours(11, 30, 0, 0)).toISOString(), durationMinutes: 45, status: 'CONFIRMED', type: 'عصب‌کشی', createdAt: new Date().toISOString() },
    { id: '103', patientId: '3', doctorId: 'doc-mehdi', unitId: 'PURPLE', date: new Date(new Date().setHours(14, 0, 0, 0)).toISOString(), durationMinutes: 60, status: 'BOOKED', type: 'قالب‌گیری ایمپلنت', createdAt: new Date().toISOString() },
  ],
  labOrders: [
    { id: 'L1', patientId: '1', doctorId: 'doc-mehdi', toothNumber: 'UR6', labName: 'لابراتوار نجداکی (Najdaki)', labPhone: '02122334455', type: 'FIXED', sentDate: new Date().toISOString(), expectedDate: new Date(now + 5 * DAY_MS).toISOString(), cost: 4000000, status: 'SENT' },
    { id: 'L2', patientId: '2', doctorId: 'doc-mina', toothNumber: 'UL4', labName: 'لابراتوار هژبری (Hezbari)', labPhone: '02188665544', type: 'REMOVABLE', sentDate: new Date(now - 3 * DAY_MS).toISOString(), expectedDate: new Date(now - 1 * DAY_MS).toISOString(), cost: 3000000, status: 'DELAYED' },
  ],
  labDirectory: defaultLabDirectory,
  implantCases: [
    { id: 'IMP1', patientId: '1', doctorId: 'doc-mehdi', toothNumber: 'UR6', brand: 'Straumann', model: 'BLX 4.5 x 10mm', stage: 'HEALING', surgeryDate: new Date(now - 30 * DAY_MS).toISOString(), nextStageDate: new Date(now + 5 * DAY_MS).toISOString() },
    { id: 'IMP2', patientId: '2', doctorId: 'doc-reza', toothNumber: 'LL6', brand: 'Dio', model: 'UF II 4.0 x 11.5mm', stage: 'SURGERY', surgeryDate: new Date(now - 2 * DAY_MS).toISOString(), nextStageDate: new Date(now + 75 * DAY_MS).toISOString() },
  ],
  financeTransactions: [
    { id: 'F1', patientId: '1', treatmentId: 'TR-1', doctorId: 'doc-mehdi', description: 'پیش‌پرداخت جراحی فیکسچر ایمپلنت', amount: 15000000, type: 'PAYMENT', method: 'CARD', status: 'COMPLETED', date: new Date(now - 5 * DAY_MS).toISOString() },
    { id: 'F2', patientId: '2', treatmentId: 'TR-2', doctorId: 'doc-mina', description: 'پیش‌پرداخت روکش زیرکونیا و ترمیم', amount: 5000000, type: 'PAYMENT', method: 'CARD', status: 'COMPLETED', date: new Date(now - 3 * DAY_MS).toISOString() },
    { id: 'F3', patientId: '3', treatmentId: 'TR-3', doctorId: 'doc-sara', description: 'پیش‌پرداخت عصب‌کشی سه‌کاناله', amount: 2000000, type: 'PAYMENT', method: 'TRANSFER', status: 'COMPLETED', date: new Date(now - 1 * DAY_MS).toISOString() },
  ],
  waitlist: [
    { id: 'W1', patientId: '3', urgency: 'HIGH', preferredDays: 'پنجشنبه و جمعه', notes: 'درد شدید دندان', createdAt: new Date().toISOString(), status: 'WAITING' },
  ],
  doctors: defaultDoctors,
  treatmentRecords: defaultTreatmentRecords,
  doctorPayouts: defaultDoctorPayouts,
  cheques: defaultCheques,
  installmentPlans: defaultInstallmentPlans,
  reminderSettings: defaultReminderSettings,
  customReminders: defaultCustomReminders,
  services: defaultServices,
  inventoryItems: defaultInventory,
  staffMembers: defaultStaff,
  personalFinance: defaultPersonalFinance,
  campaigns: defaultCampaigns,
  insurances: defaultInsurances,
  patientImages: [],
  isAuthenticated: false,
  theme: 'light',
};

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AppState>(() => {
    const saved = localStorage.getItem('minadent_state');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        return {
          ...defaultState,
          ...parsed,
          doctors: parsed.doctors?.length ? parsed.doctors : defaultDoctors,
          treatmentRecords: parsed.treatmentRecords?.length ? parsed.treatmentRecords : defaultTreatmentRecords,
          doctorPayouts: parsed.doctorPayouts ?? defaultDoctorPayouts,
          cheques: parsed.cheques?.length ? parsed.cheques : defaultCheques,
          installmentPlans: parsed.installmentPlans?.length ? parsed.installmentPlans : defaultInstallmentPlans,
          reminderSettings: { ...defaultReminderSettings, ...(parsed.reminderSettings || {}) },
          customReminders: parsed.customReminders ?? defaultCustomReminders,
          services: parsed.services?.length ? parsed.services : defaultServices,
          inventoryItems: parsed.inventoryItems?.length ? parsed.inventoryItems : defaultInventory,
          staffMembers: parsed.staffMembers?.length ? parsed.staffMembers : defaultStaff,
          personalFinance: parsed.personalFinance?.length ? parsed.personalFinance : defaultPersonalFinance,
          campaigns: parsed.campaigns?.length ? parsed.campaigns : defaultCampaigns,
          insurances: parsed.insurances?.length ? parsed.insurances : defaultInsurances,
          labDirectory: parsed.labDirectory?.length ? parsed.labDirectory : defaultLabDirectory,
          patientImages: Array.isArray(parsed.patientImages) ? parsed.patientImages : [],
        };
      } catch (e) {
        console.error('Failed to parse state', e);
      }
    }
    return defaultState;
  });

  const latestStateRef = useRef(state);
  latestStateRef.current = state;

  const idempotencyCacheRef = useRef<{
    patients: Map<string, Patient>;
    deletedPatientIds: Set<string>;
    appointments: Map<string, Appointment>;
    treatments: Map<string, TreatmentRecord>;
    transactions: Map<string, FinanceTransaction>;
    labs: Map<string, LabOrder>;
    implants: Map<string, ImplantLifecycle>;
    cheques: Map<string, ChequeRecord>;
    installments: Map<string, InstallmentPlan>;
    payouts: Map<string, DoctorPayout>;
    inFlightInstallments: Map<string, Promise<InstallmentPlan>>;
    inFlightConversions: Map<string, Promise<Patient | null>>;
    inFlightActions: Set<string>;
  }>({
    patients: new Map(),
    deletedPatientIds: new Set(),
    appointments: new Map(),
    treatments: new Map(),
    transactions: new Map(),
    labs: new Map(),
    implants: new Map(),
    cheques: new Map(),
    installments: new Map(),
    payouts: new Map(),
    inFlightInstallments: new Map(),
    inFlightConversions: new Map(),
    inFlightActions: new Set(),
  });

  useEffect(() => {
    try {
      localStorage.setItem('minadent_state', JSON.stringify(state));
    } catch (e) {
      // Graceful QuotaExceededError fallback: strip heavy base64 image payloads so core patients/appointments/finances NEVER fail to persist!
      try {
        const lightweight = {
          ...state,
          patientImages: state.patientImages.map((img) => ({ ...img, dataUrl: '' })),
        };
        localStorage.setItem('minadent_state', JSON.stringify(lightweight));
      } catch {
        console.error('Failed to persist local state even after quota fallback', e);
      }
    }
    if (state.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [state]);

  // Hydrate all 18 collections from Cloud SQL when Firebase Auth user is signed in
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) return;
      try {
        const res = await authFetch('/api/clinic/bootstrap');
        if (!res.ok) return;
        const data = await res.json();
        const emailLower = (firebaseUser.email || '').toLowerCase();
        const isManagerEmail = emailLower === 'galaxy.mehdi1364@gmail.com';
        setState((prev) => {
          const matchedStaff = prev.staffMembers.find(
            (s) => s.email.toLowerCase() === emailLower
          );
          const resolvedRole: Role = isManagerEmail
            ? 'MANAGER'
            : matchedStaff?.role || (data.user?.role === 'ADMIN' ? 'MANAGER' : 'SECRETARY');

          return {
            ...prev,
            isAuthenticated: true,
            currentUser: {
              id: firebaseUser.uid,
              name: firebaseUser.displayName || matchedStaff?.name || (isManagerEmail ? 'دکتر مهدی امیری' : 'کاربر کلینیک'),
              role: resolvedRole,
              email: firebaseUser.email || undefined,
              avatar: firebaseUser.photoURL || undefined,
            },
            doctors:
              Array.isArray(data.doctors) && data.doctors.length > 0
                ? data.doctors.map((remoteDoc: DoctorProfile) => {
                    const localDoc = prev.doctors.find((d) => d.id === remoteDoc.id);
                    return localDoc
                      ? {
                          ...remoteDoc,
                          categoryRates: localDoc.categoryRates ?? remoteDoc.categoryRates,
                          hybridBaseFee: localDoc.hybridBaseFee ?? remoteDoc.hybridBaseFee,
                          tieredRates: localDoc.tieredRates ?? remoteDoc.tieredRates,
                        }
                      : remoteDoc;
                  })
                : prev.doctors,
            patients:
              Array.isArray(data.patients) && data.patients.length > 0
                ? data.patients.map((p: any) => ({
                    ...(p?.profileMetadata && typeof p.profileMetadata === 'object' ? p.profileMetadata : {}),
                    ...p,
                  }))
                : prev.patients,
            appointments: Array.isArray(data.appointments) && data.appointments.length > 0 ? data.appointments : prev.appointments,
            treatmentRecords: Array.isArray(data.treatmentRecords) && data.treatmentRecords.length > 0 ? data.treatmentRecords : prev.treatmentRecords,
            doctorPayouts: Array.isArray(data.doctorPayouts) && data.doctorPayouts.length > 0 ? data.doctorPayouts : prev.doctorPayouts,
            installmentPlans: Array.isArray(data.installmentPlans) && data.installmentPlans.length > 0 ? data.installmentPlans : prev.installmentPlans,
            cheques: Array.isArray(data.cheques) && data.cheques.length > 0 ? data.cheques : prev.cheques,
            financeTransactions: Array.isArray(data.financeTransactions) && data.financeTransactions.length > 0 ? data.financeTransactions : prev.financeTransactions,
            customReminders: Array.isArray(data.customReminders) && data.customReminders.length > 0 ? data.customReminders : prev.customReminders,
            labOrders: Array.isArray(data.labOrders) && data.labOrders.length > 0 ? data.labOrders : prev.labOrders,
            implantCases: Array.isArray(data.implantCases) && data.implantCases.length > 0 ? data.implantCases : prev.implantCases,
            inventoryItems: Array.isArray(data.inventoryItems) && data.inventoryItems.length > 0 ? data.inventoryItems : prev.inventoryItems,
            services: Array.isArray(data.services) && data.services.length > 0 ? data.services : prev.services,
            staffMembers: Array.isArray(data.staffMembers) && data.staffMembers.length > 0 ? data.staffMembers : prev.staffMembers,
            personalFinance: Array.isArray(data.personalFinance) && data.personalFinance.length > 0 ? data.personalFinance : prev.personalFinance,
            campaigns: Array.isArray(data.campaigns) && data.campaigns.length > 0 ? data.campaigns : prev.campaigns,
            insurances: Array.isArray(data.insurances) && data.insurances.length > 0 ? data.insurances : prev.insurances,
            patientImages: Array.isArray(data.patientImages) && data.patientImages.length > 0 ? data.patientImages : prev.patientImages,
            lastCloudSyncAt: new Date().toISOString(),
          };
        });
      } catch (error) {
        console.error('Failed to hydrate clinic snapshot from Cloud SQL:', error);
      }
    });
    return () => unsubscribe();
  }, []);

  // Automatically replay queued offline mutations when connectivity returns or after sign-in
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleOnlineReplay = async () => {
      if (!auth.currentUser) return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const result = await flushOfflineQueue(async (item) => {
        const endpoint = CLOUD_SQL_ENDPOINT_MAP[item.collection];
        if (!endpoint) return 'DROP';
        try {
          const res = await authFetch(`${endpoint}/${encodeURIComponent(item.id)}`, {
            method: item.op === 'DELETE' ? 'DELETE' : 'PUT',
            ...(item.op === 'UPSERT' ? { body: JSON.stringify(item.payload) } : {}),
          });
          if (res.ok) return 'OK';
          if (res.status >= 400 && res.status < 500 && res.status !== 429) return 'DROP';
          return 'RETRY';
        } catch {
          return 'RETRY';
        }
      });
      if (result.flushed > 0) {
        setState((prev) => ({ ...prev, lastCloudSyncAt: new Date().toISOString() }));
      }
    };
    window.addEventListener('online', handleOnlineReplay);
    void handleOnlineReplay();
    return () => window.removeEventListener('online', handleOnlineReplay);
  }, [state.isAuthenticated]);

  // Derived RBAC flags with strict identity precedence (id -> email -> mobile -> role fallback)
  const activeRole = state.currentUser?.role || 'MANAGER';
  const currentEmailLower = state.currentUser?.email?.toLowerCase();
  const currentMobileNorm = state.currentUser?.mobile ? normalizeMobile(state.currentUser.mobile) : '';
  const matchedStaffRecord =
    (state.currentUser?.id && state.staffMembers.find((s) => s.id === state.currentUser!.id)) ||
    (currentEmailLower &&
      state.staffMembers.find((s) => s.email.toLowerCase() === currentEmailLower)) ||
    (currentMobileNorm &&
      state.staffMembers.find((s) => normalizeMobile(s.mobile) === currentMobileNorm)) ||
    state.staffMembers.find((s) => s.role === activeRole);
  const isInactiveStaff = Boolean(matchedStaffRecord && matchedStaffRecord.active === false && activeRole !== 'MANAGER');
  const canEditPrices =
    !isInactiveStaff && (activeRole === 'MANAGER' || Boolean(matchedStaffRecord?.canEditPrices));
  const canViewFinance =
    !isInactiveStaff &&
    (activeRole === 'MANAGER' ||
      activeRole === 'ACCOUNTANT' ||
      Boolean(matchedStaffRecord?.canViewFinance));
  const canManageStaff =
    !isInactiveStaff && (activeRole === 'MANAGER' || Boolean(matchedStaffRecord?.canManageStaff));
  const canRecordTreatments =
    !isInactiveStaff && (activeRole === 'MANAGER' || activeRole === 'DOCTOR');
  const canManageAppointments =
    !isInactiveStaff &&
    (activeRole === 'MANAGER' || activeRole === 'DOCTOR' || activeRole === 'SECRETARY');

  const setTheme = (theme: 'light' | 'dark') => {
    setState((prev) => ({ ...prev, theme }));
  };

  const login = async (phoneOrEmail: string, _code: string) => {
    const raw = phoneOrEmail.trim();
    const cleanPhone = normalizeMobile(raw) || raw;
    const lowerEmail = raw.toLowerCase();
    const liveStaff = latestStateRef.current.staffMembers;
    const anyStaffMatch = liveStaff.find(
      (s) =>
        (cleanPhone && normalizeMobile(s.mobile) === cleanPhone) ||
        (lowerEmail.includes('@') && s.email.toLowerCase() === lowerEmail)
    );
    if (anyStaffMatch && !anyStaffMatch.active) {
      throw new Error('حساب کاربری این پرسنل توسط مدیر کلینیک غیرفعال شده است.');
    }
    const staffMatch = anyStaffMatch && anyStaffMatch.active ? anyStaffMatch : undefined;
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      currentUser: staffMatch
        ? {
            id: staffMatch.id,
            name: staffMatch.name,
            role: staffMatch.role,
            email: staffMatch.email,
            mobile: staffMatch.mobile,
          }
        : {
            id: 'doc-mehdi',
            name: 'دکتر مهدی امیری',
            role: 'MANAGER',
            email: 'galaxy.mehdi1364@gmail.com',
            mobile: cleanPhone || '09120000000',
          },
    }));
  };

  const loginWithGoogleAccount = async (): Promise<boolean> => {
    const cred = await signInWithGoogle();
    const user = cred?.user;
    if (user) {
      const isMgr = (user.email || '').toLowerCase() === 'galaxy.mehdi1364@gmail.com';
      setState((prev) => ({
        ...prev,
        isAuthenticated: true,
        currentUser: {
          id: user.uid,
          name: user.displayName || (isMgr ? 'دکتر مهدی امیری' : 'کاربر کلینیک'),
          role: isMgr ? 'MANAGER' : 'SECRETARY',
          email: user.email || undefined,
          avatar: user.photoURL || undefined,
        },
      }));
      return true;
    }
    return false;
  };

  const switchClinicRole = (role: Role, name?: string) => {
    const live = latestStateRef.current;
    const matchedByName = name
      ? live.staffMembers.find((s) => s.name === name) ||
        live.doctors.find((d) => d.name === name)
      : undefined;
    const staffForRole = live.staffMembers.find((s) => s.role === role);
    const resolvedEmail =
      (matchedByName && 'email' in matchedByName ? matchedByName.email : undefined) ||
      staffForRole?.email;
    const resolvedId =
      matchedByName?.id ||
      staffForRole?.id ||
      `role-${role.toLowerCase()}`;
    const resolvedName =
      name ||
      staffForRole?.name ||
      (role === 'MANAGER'
        ? 'دکتر مهدی امیری'
        : role === 'SECRETARY'
          ? 'خانم زهرا محمدی (منشی)'
          : role === 'DOCTOR'
            ? 'دکتر مینا مازندرانی'
            : 'دستیار کلینیک');

    const nextUser = {
      id: resolvedId,
      name: resolvedName,
      role,
      email: resolvedEmail,
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      isAuthenticated: true,
      currentUser: nextUser,
    };
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      currentUser: nextUser,
    }));
  };

  const logout = () => {
    signOutUser().catch(() => {});
    setState((prev) => ({ ...prev, isAuthenticated: false, currentUser: null }));
  };

  // ================= PATIENTS =================
  const buildLivePatientsPool = (): Patient[] => {
    const pool = new Map<string, Patient>();
    latestStateRef.current.patients.forEach((p) => {
      if (!idempotencyCacheRef.current.deletedPatientIds.has(p.id)) {
        pool.set(p.id, p);
      }
    });
    idempotencyCacheRef.current.patients.forEach((p, id) => {
      if (!idempotencyCacheRef.current.deletedPatientIds.has(id)) {
        pool.set(id, p);
      }
    });
    return Array.from(pool.values());
  };

  const getLatestPatient = (id: string): Patient | undefined => {
    if (idempotencyCacheRef.current.deletedPatientIds.has(id)) return undefined;
    return (
      idempotencyCacheRef.current.patients.get(id) ||
      latestStateRef.current.patients.find((p) => p.id === id)
    );
  };

  const addPatient = async (
    patientData: Omit<Patient, 'id' | 'createdAt' | 'fileNumber' | 'consents'> & {
      fileNumber?: string;
      consents?: Patient['consents'];
    }
  ) => {
    const cleanFirst = (patientData.firstName || '').trim();
    const cleanLast = (patientData.lastName || '').trim();
    const rawMobile = (patientData.mobile || '').trim();
    if (!cleanFirst || !cleanLast || !rawMobile) {
      throw new Error('نام، نام خانوادگی و شماره موبایل بیمار الزامی است.');
    }

    const normalizedMobile = normalizeMobile(rawMobile) || rawMobile;
    const livePatients = buildLivePatientsPool();

    let nextFileNumber = patientData.fileNumber?.trim();
    if (!nextFileNumber) {
      let maxNum = 1000;
      livePatients.forEach((p) => {
        if (p.fileNumber) {
          const num = parseInt(toEnglishDigits(p.fileNumber).replace(/\D/g, ''), 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      });
      nextFileNumber = `MD-${maxNum + 1}`;
    }

    const newPatient: Patient = {
      ...patientData,
      id: uuidv4(),
      firstName: cleanFirst,
      lastName: cleanLast,
      mobile: normalizedMobile,
      fileNumber: nextFileNumber,
      createdAt: new Date().toISOString(),
    };

    idempotencyCacheRef.current.deletedPatientIds.delete(newPatient.id);
    idempotencyCacheRef.current.patients.set(newPatient.id, newPatient);

    await syncDocEverywhere('patients', newPatient.id, newPatient);
    setState((prev) => ({
      ...prev,
      patients: prev.patients.some((p) => p.id === newPatient.id)
        ? prev.patients
        : [...prev.patients, newPatient],
    }));
    return newPatient;
  };

  const updatePatient = (id: string, updates: Partial<Patient>) => {
    const target = getLatestPatient(id);
    if (!target) return;
    const sanitizedUpdates: Partial<Patient> = { ...updates };
    if (typeof sanitizedUpdates.firstName === 'string') {
      sanitizedUpdates.firstName = sanitizedUpdates.firstName.trim() || target.firstName;
    }
    if (typeof sanitizedUpdates.lastName === 'string') {
      sanitizedUpdates.lastName = sanitizedUpdates.lastName.trim() || target.lastName;
    }
    if (typeof sanitizedUpdates.mobile === 'string') {
      const m = sanitizedUpdates.mobile.trim();
      sanitizedUpdates.mobile = m ? normalizeMobile(m) || m : target.mobile;
    }
    if (typeof sanitizedUpdates.fileNumber === 'string') {
      sanitizedUpdates.fileNumber = sanitizedUpdates.fileNumber.trim() || target.fileNumber;
    }

    const merged: Patient = { ...target, ...sanitizedUpdates, id: target.id };
    idempotencyCacheRef.current.patients.set(id, merged);
    setState((prev) => ({
      ...prev,
      patients: prev.patients.map((p) => (p.id === id ? { ...p, ...merged } : p)),
    }));
    syncDocEverywhere('patients', id, merged);
  };

  const deletePatient = async (id: string): Promise<boolean> => {
    if (!canManageStaff) return false;
    if (!getLatestPatient(id)) return false;

    idempotencyCacheRef.current.deletedPatientIds.add(id);
    idempotencyCacheRef.current.patients.delete(id);
    idempotencyCacheRef.current.appointments.forEach((cached, key) => {
      if (cached.patientId === id) {
        idempotencyCacheRef.current.appointments.delete(key);
      }
    });
    setState((prev) => ({
      ...prev,
      patients: prev.patients.filter((p) => p.id !== id),
      appointments: prev.appointments.filter((a) => a.patientId !== id),
      waitlist: prev.waitlist.filter((w) => w.patientId !== id),
      treatmentRecords: prev.treatmentRecords.filter((t) => t.patientId !== id),
      financeTransactions: prev.financeTransactions.filter((f) => f.patientId !== id),
      cheques: prev.cheques.filter((c) => c.patientId !== id),
      installmentPlans: prev.installmentPlans.filter((pl) => pl.patientId !== id),
      labOrders: prev.labOrders.filter((l) => l.patientId !== id),
      implantCases: prev.implantCases.filter((im) => im.patientId !== id),
      customReminders: prev.customReminders.filter((r) => r.patientId !== id),
      patientImages: prev.patientImages.filter((im) => im.patientId !== id),
    }));
    await deleteDocEverywhere('patients', id);
    return true;
  };

  const mergeDuplicatePatients = async (primaryId: string, duplicateId: string): Promise<boolean> => {
    if (!canManageStaff || !primaryId || !duplicateId || primaryId === duplicateId) return false;
    const primary = getLatestPatient(primaryId);
    const duplicate = getLatestPatient(duplicateId);
    if (!primary || !duplicate) return false;

    const mergedToothMap = new Map<string, any>();
    (duplicate.toothStates || []).forEach((ts) => mergedToothMap.set(ts.toothNumber, ts));
    (primary.toothStates || []).forEach((ts) => mergedToothMap.set(ts.toothNumber, ts));

    const mergedPlansMap = new Map<string, any>();
    (primary.treatmentPlans || []).forEach((pl) => mergedPlansMap.set(pl.id, pl));
    (duplicate.treatmentPlans || []).forEach((pl) => mergedPlansMap.set(pl.id, pl));

    const mergedTags = Array.from(new Set([...(primary.patientTags || []), ...(duplicate.patientTags || [])]));
    const mergedConsents = [...(primary.consents || []), ...(duplicate.consents || [])];

    const primaryNormPhone = normalizeMobile(primary.mobile || '');
    const dupNormPhone = normalizeMobile(duplicate.mobile || '');
    const fallbackSecondary =
      duplicate.secondaryPhone ||
      (duplicate.mobile && dupNormPhone !== primaryNormPhone ? duplicate.mobile : undefined);

    const updatedPrimary: Patient = {
      ...primary,
      secondaryPhone: primary.secondaryPhone || fallbackSecondary,
      nationalId: primary.nationalId || duplicate.nationalId,
      address: primary.address || duplicate.address,
      birthDate: primary.birthDate || duplicate.birthDate,
      fatherName: primary.fatherName || duplicate.fatherName,
      bloodType: primary.bloodType || duplicate.bloodType,
      bmi: primary.bmi ?? duplicate.bmi,
      referralSource: primary.referralSource || duplicate.referralSource,
      basicInsuranceName: primary.basicInsuranceName || duplicate.basicInsuranceName,
      insuranceId: primary.insuranceId || duplicate.insuranceId,
      insurancePolicyNumber: primary.insurancePolicyNumber || duplicate.insurancePolicyNumber,
      insuranceReferralCode: primary.insuranceReferralCode || duplicate.insuranceReferralCode,
      allergies:
        primary.allergies && duplicate.allergies && primary.allergies !== duplicate.allergies
          ? `${primary.allergies} | ${duplicate.allergies}`
          : primary.allergies || duplicate.allergies,
      medicalHistory:
        primary.medicalHistory && duplicate.medicalHistory && primary.medicalHistory !== duplicate.medicalHistory
          ? `${primary.medicalHistory} | ${duplicate.medicalHistory}`
          : primary.medicalHistory || duplicate.medicalHistory,
      medications:
        primary.medications && duplicate.medications && primary.medications !== duplicate.medications
          ? `${primary.medications} | ${duplicate.medications}`
          : primary.medications || duplicate.medications,
      notes:
        primary.notes && duplicate.notes && primary.notes !== duplicate.notes
          ? `${primary.notes}\n[ادغام از ${duplicate.fileNumber}]: ${duplicate.notes}`
          : primary.notes || duplicate.notes,
      diabetic: Boolean(primary.diabetic || duplicate.diabetic),
      bloodPressure: Boolean(primary.bloodPressure || duplicate.bloodPressure),
      pregnantOrNursing: Boolean(primary.pregnantOrNursing || duplicate.pregnantOrNursing),
      anticoagulant: Boolean(primary.anticoagulant || duplicate.anticoagulant),
      cardiacProphylaxis: Boolean(primary.cardiacProphylaxis || duplicate.cardiacProphylaxis),
      infectiousRisk: Boolean(primary.infectiousRisk || duplicate.infectiousRisk),
      bisphosphonate: Boolean(primary.bisphosphonate || duplicate.bisphosphonate),
      toothStates: Array.from(mergedToothMap.values()),
      treatmentPlans: Array.from(mergedPlansMap.values()),
      patientTags: mergedTags,
      consents: mergedConsents,
    };

    const snap = latestStateRef.current;
    const primaryActiveAppts = snap.appointments.filter(
      (a) => a.patientId === primaryId && a.status !== 'CANCELLED' && a.status !== 'NO_SHOW'
    );
    const touchedAppts = snap.appointments
      .filter((a) => a.patientId === duplicateId)
      .map((a) => {
        const isActive = a.status !== 'CANCELLED' && a.status !== 'NO_SHOW';
        const overlapsPrimary =
          isActive &&
          primaryActiveAppts.some((pa) => {
            const s1 = new Date(pa.date).getTime();
            const e1 = s1 + Math.max(5, pa.durationMinutes || 30) * 60_000;
            const s2 = new Date(a.date).getTime();
            const e2 = s2 + Math.max(5, a.durationMinutes || 30) * 60_000;
            return s1 < e2 && s2 < e1;
          });
        const conflictTag = '[تداخل پس از ادغام پرونده]';
        const nextNotes =
          overlapsPrimary && !(a.notes || '').includes(conflictTag)
            ? `${a.notes ? `${a.notes} ` : ''}${conflictTag}`
            : a.notes;
        return { ...a, patientId: primaryId, notes: nextNotes };
      });
    const touchedApptsMap = new Map(touchedAppts.map((a) => [a.id, a]));
    const touchedTreatments = snap.treatmentRecords
      .filter((t) => t.patientId === duplicateId)
      .map((t) => ({ ...t, patientId: primaryId }));
    const touchedTx = snap.financeTransactions
      .filter((f) => f.patientId === duplicateId)
      .map((f) => ({ ...f, patientId: primaryId }));
    const touchedCheques = snap.cheques
      .filter((c) => c.patientId === duplicateId)
      .map((c) => ({ ...c, patientId: primaryId }));
    const touchedPlans = snap.installmentPlans
      .filter((pl) => pl.patientId === duplicateId)
      .map((pl) => ({ ...pl, patientId: primaryId }));
    const touchedLabs = snap.labOrders
      .filter((l) => l.patientId === duplicateId)
      .map((l) => ({ ...l, patientId: primaryId }));
    const touchedImplants = snap.implantCases
      .filter((im) => im.patientId === duplicateId)
      .map((im) => ({ ...im, patientId: primaryId }));
    const touchedReminders = snap.customReminders
      .filter((r) => r.patientId === duplicateId)
      .map((r) => ({ ...r, patientId: primaryId }));
    const touchedImages = snap.patientImages
      .filter((img) => img.patientId === duplicateId)
      .map((img) => ({ ...img, patientId: primaryId }));

    idempotencyCacheRef.current.deletedPatientIds.add(duplicateId);
    idempotencyCacheRef.current.patients.delete(duplicateId);
    idempotencyCacheRef.current.patients.set(primaryId, updatedPrimary);

    setState((prev) => ({
      ...prev,
      patients: prev.patients
        .filter((p) => p.id !== duplicateId)
        .map((p) => (p.id === primaryId ? updatedPrimary : p)),
      appointments: prev.appointments.map((a) =>
        a.patientId === duplicateId ? (touchedApptsMap.get(a.id) || { ...a, patientId: primaryId }) : a
      ),
      treatmentRecords: prev.treatmentRecords.map((t) =>
        t.patientId === duplicateId ? { ...t, patientId: primaryId } : t
      ),
      financeTransactions: prev.financeTransactions.map((f) =>
        f.patientId === duplicateId ? { ...f, patientId: primaryId } : f
      ),
      cheques: prev.cheques.map((c) =>
        c.patientId === duplicateId ? { ...c, patientId: primaryId } : c
      ),
      installmentPlans: prev.installmentPlans.map((pl) =>
        pl.patientId === duplicateId ? { ...pl, patientId: primaryId } : pl
      ),
      labOrders: prev.labOrders.map((l) =>
        l.patientId === duplicateId ? { ...l, patientId: primaryId } : l
      ),
      implantCases: prev.implantCases.map((im) =>
        im.patientId === duplicateId ? { ...im, patientId: primaryId } : im
      ),
      customReminders: prev.customReminders.map((r) =>
        r.patientId === duplicateId ? { ...r, patientId: primaryId } : r
      ),
      patientImages: prev.patientImages.map((img) =>
        img.patientId === duplicateId ? { ...img, patientId: primaryId } : img
      ),
      waitlist: prev.waitlist.map((w) =>
        w.patientId === duplicateId ? { ...w, patientId: primaryId } : w
      ),
    }));

    idempotencyCacheRef.current.appointments.forEach((cached, key) => {
      if (cached.patientId === duplicateId) {
        idempotencyCacheRef.current.appointments.set(key, { ...cached, patientId: primaryId });
      }
    });

    await syncDocEverywhere('patients', primaryId, updatedPrimary);
    for (const a of touchedAppts) await syncDocEverywhere('appointments', a.id, a);
    for (const t of touchedTreatments) await syncDocEverywhere('treatmentRecords', t.id, t);
    for (const tx of touchedTx) await syncDocEverywhere('financeTransactions', tx.id, tx);
    for (const c of touchedCheques) await syncDocEverywhere('cheques', c.id, c);
    for (const pl of touchedPlans) await syncDocEverywhere('installmentPlans', pl.id, pl);
    for (const l of touchedLabs) await syncDocEverywhere('labOrders', l.id, l);
    for (const im of touchedImplants) await syncDocEverywhere('implantCases', im.id, im);
    for (const r of touchedReminders) await syncDocEverywhere('reminders', r.id, r);
    for (const img of touchedImages) await syncDocEverywhere('patientImages', img.id, img);
    await deleteDocEverywhere('patients', duplicateId);

    return true;
  };

  // ================= APPOINTMENTS =================
  const syncAppointmentCacheEntry = (updated: Appointment) => {
    let found = false;
    idempotencyCacheRef.current.appointments.forEach((cached, key) => {
      if (cached.id === updated.id) {
        idempotencyCacheRef.current.appointments.set(key, updated);
        found = true;
      }
    });
    if (!found) {
      idempotencyCacheRef.current.appointments.set(updated.id, updated);
    }
  };

  const getLatestAppointment = (id: string): Appointment | undefined => {
    for (const cached of idempotencyCacheRef.current.appointments.values()) {
      if (cached.id === id) return cached;
    }
    return state.appointments.find((a) => a.id === id);
  };

  const buildLiveAppointmentsPool = () => {
    const poolMap = new Map<string, Appointment>();
    // Base on React state, then overlay live in-flight/synchronous cache so back-to-back mutations in the same tick are immediately visible
    state.appointments.forEach((a) => poolMap.set(a.id, a));
    idempotencyCacheRef.current.appointments.forEach((a) => poolMap.set(a.id, a));
    return Array.from(poolMap.values());
  };

  const addAppointment = async (apptData: Omit<Appointment, 'id' | 'createdAt'>) => {
    const idemKey = apptData.idempotencyKey?.trim();
    if (idemKey) {
      const cached =
        idempotencyCacheRef.current.appointments.get(idemKey) ||
        state.appointments.find((a) => a.idempotencyKey === idemKey);
      if (cached) return cached;
    }

    if (!apptData.date || Number.isNaN(new Date(apptData.date).getTime())) {
      throw new Error('تاریخ و ساعت نوبت نامعتبر است.');
    }
    if (!apptData.doctorId || !apptData.unitId) {
      throw new Error('انتخاب پزشک معالج و یونیت درمانی الزامی است.');
    }
    const safeDuration = Number(apptData.durationMinutes);
    if (!Number.isFinite(safeDuration) || safeDuration < 5 || safeDuration > 240) {
      throw new Error('مدت زمان نوبت باید بین ۵ تا ۲۴۰ دقیقه باشد.');
    }

    const conflict = findAppointmentConflict(
      {
        date: apptData.date,
        durationMinutes: safeDuration,
        unitId: apptData.unitId,
        doctorId: apptData.doctorId,
        patientId: apptData.patientId,
        tempPatientMobile: apptData.tempPatient?.mobile,
      },
      buildLiveAppointmentsPool()
    );
    if (conflict) {
      throw new Error(conflict.message);
    }

    const trackingCode = apptData.trackingCode || generateTrackingCode('APT');
    const newAppt: Appointment = {
      ...apptData,
      durationMinutes: safeDuration,
      id: uuidv4(),
      trackingCode,
      ...(idemKey ? { idempotencyKey: idemKey } : {}),
      createdAt: new Date().toISOString(),
    };

    if (idemKey) {
      idempotencyCacheRef.current.appointments.set(idemKey, newAppt);
    } else {
      idempotencyCacheRef.current.appointments.set(newAppt.id, newAppt);
    }

    await syncDocEverywhere('appointments', newAppt.id, newAppt);
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.some((a) => a.id === newAppt.id)
        ? prev.appointments
        : [...prev.appointments, newAppt],
    }));
    return newAppt;
  };

  const updateAppointmentStatus = (id: string, status: Appointment['status']) => {
    if (
      !canManageAppointments &&
      (status === 'COMPLETED' || status === 'PENDING_PAYMENT' || status === 'CANCELLED')
    ) {
      return;
    }
    const target = getLatestAppointment(id);
    if (!target) return;
    const merged = { ...target, status };
    syncAppointmentCacheEntry(merged);
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((app) => (app.id === id ? { ...app, status } : app)),
    }));
    syncDocEverywhere('appointments', id, merged);
  };

  const updateAppointment = async (id: string, data: Partial<Appointment>): Promise<Appointment | null> => {
    if (
      !canManageAppointments &&
      data.status &&
      (data.status === 'COMPLETED' || data.status === 'PENDING_PAYMENT' || data.status === 'CANCELLED')
    ) {
      throw new Error('عدم دسترسی برای تغییر این وضعیت نوبت.');
    }
    const target = getLatestAppointment(id);
    if (!target) return null;

    const merged: Appointment = {
      ...target,
      ...data,
      trackingCode: data.trackingCode || target.trackingCode || generateTrackingCode('APT'),
    };
    if (merged.status !== 'CANCELLED' && merged.status !== 'NO_SHOW') {
      if (!merged.date || Number.isNaN(new Date(merged.date).getTime())) {
        throw new Error('تاریخ و ساعت جدید نوبت نامعتبر است.');
      }
      const safeDuration = Number(merged.durationMinutes);
      if (!Number.isFinite(safeDuration) || safeDuration < 5 || safeDuration > 240) {
        throw new Error('مدت زمان نوبت باید بین ۵ تا ۲۴۰ دقیقه باشد.');
      }
      merged.durationMinutes = safeDuration;
      const conflict = findAppointmentConflict(
        {
          id: merged.id,
          date: merged.date,
          durationMinutes: merged.durationMinutes,
          unitId: merged.unitId,
          doctorId: merged.doctorId,
          patientId: merged.patientId,
          tempPatientMobile: merged.tempPatient?.mobile,
        },
        buildLiveAppointmentsPool()
      );
      if (conflict) {
        throw new Error(conflict.message);
      }
    }

    syncAppointmentCacheEntry(merged);
    await syncDocEverywhere('appointments', id, merged);
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((app) =>
        app.id === id ? { ...app, ...data, durationMinutes: merged.durationMinutes, trackingCode: merged.trackingCode } : app
      ),
    }));
    return merged;
  };

  const convertTempAppointmentToPatient = async (appointmentId: string): Promise<Patient | null> => {
    const existingFlight = idempotencyCacheRef.current.inFlightConversions.get(appointmentId);
    if (existingFlight) return existingFlight;

    const run = (async (): Promise<Patient | null> => {
      const liveSnap = latestStateRef.current;
      const appt =
        getLatestAppointment(appointmentId) ||
        liveSnap.appointments.find((a) => a.id === appointmentId);
      if (!appt || !appt.tempPatient) return null;

      const normalizedTempMobile = normalizeMobile(appt.tempPatient.mobile);
      const cleanTempNid = (appt.tempPatient.nationalId || '').replace(/\D/g, '');
      const livePatientsPool = Array.from(
        new Map<string, Patient>([
          ...liveSnap.patients.map((p): [string, Patient] => [p.id, p]),
          ...Array.from(idempotencyCacheRef.current.patients.entries()),
        ]).values()
      ).filter((p) => !idempotencyCacheRef.current.deletedPatientIds.has(p.id));

      let resolvedPatient = livePatientsPool.find((p) => {
        if (
          normalizedTempMobile &&
          (normalizeMobile(p.mobile) === normalizedTempMobile ||
            (p.secondaryPhone && normalizeMobile(p.secondaryPhone) === normalizedTempMobile))
        ) {
          return true;
        }
        if (cleanTempNid && cleanTempNid.length === 10 && (p.nationalId || '').replace(/\D/g, '') === cleanTempNid) {
          return true;
        }
        return false;
      });

      if (!resolvedPatient) {
        resolvedPatient = await addPatient({
          firstName: appt.tempPatient.firstName,
          lastName: appt.tempPatient.lastName,
          mobile: appt.tempPatient.mobile,
          secondaryPhone: appt.tempPatient.secondaryPhone,
          nationalId: appt.tempPatient.nationalId,
          address: appt.tempPatient.address,
          medications: appt.tempPatient.medications,
          allergies: appt.tempPatient.allergies,
          notes: appt.tempPatient.notes || 'تبدیل‌شده از نوبت آنلاین/موقت',
        });
      }

      const relatedTempIds = new Set<string>([appointmentId]);
      if (normalizedTempMobile) {
        liveSnap.appointments.forEach((candidate) => {
          if (
            candidate.tempPatient &&
            !candidate.patientId &&
            normalizeMobile(candidate.tempPatient.mobile) === normalizedTempMobile
          ) {
            relatedTempIds.add(candidate.id);
          }
        });
      }

      const updatedAppointments: Appointment[] = liveSnap.appointments
        .filter((app) => relatedTempIds.has(app.id))
        .map((app) => ({
          ...app,
          patientId: resolvedPatient!.id,
          tempPatient: undefined,
        }));

      updatedAppointments.forEach((merged) => syncAppointmentCacheEntry(merged));
      const updatedMap = new Map(updatedAppointments.map((u) => [u.id, u]));

      setState((prev) => ({
        ...prev,
        appointments: prev.appointments.map((app) => updatedMap.get(app.id) || app),
      }));

      for (const updated of updatedAppointments) {
        await syncDocEverywhere('appointments', updated.id, updated);
      }

      return resolvedPatient;
    })();

    idempotencyCacheRef.current.inFlightConversions.set(appointmentId, run);
    try {
      return await run;
    } finally {
      idempotencyCacheRef.current.inFlightConversions.delete(appointmentId);
    }
  };

  // ================= LAB =================
  const addLabOrder = async (order: Omit<LabOrder, 'id'>) => {
    const idemKey = order.idempotencyKey?.trim();
    if (idemKey) {
      const cached =
        idempotencyCacheRef.current.labs.get(idemKey) ||
        latestStateRef.current.labOrders.find((l) => l.idempotencyKey === idemKey);
      if (cached) return cached;
    }
    const trackingCode = order.trackingCode || generateTrackingCode('LAB');
    const safeCost = Math.max(0, Math.round(Number(order.cost) || 0));
    const newOrder: LabOrder = {
      ...order,
      cost: safeCost,
      id: uuidv4(),
      trackingCode,
      ...(idemKey ? { idempotencyKey: idemKey } : {}),
    };
    if (idemKey) {
      idempotencyCacheRef.current.labs.set(idemKey, newOrder);
    }
    latestStateRef.current = {
      ...latestStateRef.current,
      labOrders: [newOrder, ...latestStateRef.current.labOrders.filter((l) => l.id !== newOrder.id)],
    };
    await syncDocEverywhere('labOrders', newOrder.id, newOrder);
    setState((prev) => ({
      ...prev,
      labOrders: prev.labOrders.some((l) => l.id === newOrder.id)
        ? prev.labOrders
        : [newOrder, ...prev.labOrders],
    }));
    return newOrder;
  };

  const updateLabOrderStatus = (id: string, status: LabOrder['status']) => {
    const target = latestStateRef.current.labOrders.find((o) => o.id === id);
    if (!target) return;
    const merged: LabOrder = {
      ...target,
      status,
      ...(status === 'RECEIVED' ? { receivedDate: new Date().toISOString() } : {}),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      labOrders: latestStateRef.current.labOrders.map((order) => (order.id === id ? merged : order)),
    };
    setState((prev) => ({
      ...prev,
      labOrders: prev.labOrders.map((order) => (order.id === id ? merged : order)),
    }));
    syncDocEverywhere('labOrders', id, merged);
  };

  const addLabDirectoryEntry = (entry: Omit<LabDirectoryEntry, 'id'>) => {
    const newEntry: LabDirectoryEntry = { ...entry, id: uuidv4() };
    setState((prev) => ({ ...prev, labDirectory: [...prev.labDirectory, newEntry] }));
  };

  // ================= WAITLIST & DENTAL CHART =================
  const addToWaitlist = async (item: Omit<WaitlistItem, 'id' | 'createdAt' | 'status'>) => {
    const newItem: WaitlistItem = {
      ...item,
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      status: 'WAITING',
    };
    setState((prev) => ({ ...prev, waitlist: [...prev.waitlist, newItem] }));
    return newItem;
  };

  const updateWaitlistStatus = (id: string, status: WaitlistItem['status']) => {
    setState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.map((w) => (w.id === id ? { ...w, status } : w)),
    }));
  };

  const resolveToothStatusFromTreatment = (
    category: TreatmentRecord['category'],
    title: string,
    currentStatus?: string
  ): 'HEALTHY' | 'DECAYED' | 'ROOT_CANAL' | 'CROWN' | 'IMPLANT' | 'EXTRACTED' | 'MISSING' => {
    if (category === 'IMPLANT' || /ایمپلنت|فیکسچر|implant/i.test(title)) return 'IMPLANT';
    if (category === 'PROSTHESIS' || /روکش|زیرکونیا|پروتز|لمینت|ونیر|crown/i.test(title)) return 'CROWN';
    if (category === 'ENDO' || /عصب|ریشه|اندو|rct/i.test(title)) return 'ROOT_CANAL';
    if (category === 'SURGERY' && /کشید|جراحی خارج|extraction/i.test(title)) return 'EXTRACTED';
    if (category === 'RESTORATION') {
      return currentStatus === 'ROOT_CANAL' || currentStatus === 'CROWN' || currentStatus === 'IMPLANT'
        ? (currentStatus as any)
        : 'HEALTHY';
    }
    return (currentStatus as any) || 'HEALTHY';
  };

  const upsertPatientToothStateInList = (
    patientsList: Patient[],
    patientId: string,
    toothNumber: string,
    status: 'HEALTHY' | 'DECAYED' | 'ROOT_CANAL' | 'CROWN' | 'IMPLANT' | 'EXTRACTED' | 'MISSING'
  ): { nextPatients: Patient[]; updatedPatient: Patient | null } => {
    const parsed = parsePalmerTooth(toothNumber);
    const canonical = parsed ? parsed.canonical : toothNumber;
    const target = patientsList.find((p) => p.id === patientId);
    if (!target || !canonical) return { nextPatients: patientsList, updatedPatient: null };

    const existingStates = target.toothStates || [];
    const existingIndex = existingStates.findIndex((ts) => ts.toothNumber === canonical);
    const prevTooth = existingIndex >= 0 ? existingStates[existingIndex] : null;
    const nextTooth = {
      toothNumber: canonical,
      status,
      surfaces: prevTooth?.surfaces || {
        mesial: false,
        distal: false,
        occlusal: false,
        buccal: false,
        lingual: false,
      },
    };
    const newToothStates =
      existingIndex >= 0
        ? existingStates.map((ts, idx) => (idx === existingIndex ? nextTooth : ts))
        : [...existingStates, nextTooth];
    const updatedPatient: Patient = { ...target, toothStates: newToothStates };
    return {
      nextPatients: patientsList.map((p) => (p.id === patientId ? updatedPatient : p)),
      updatedPatient,
    };
  };

  const updatePatientToothState = (patientId: string, toothStateOrCode: any, optionalStatus?: any) => {
    const target = getLatestPatient(patientId);
    if (!target) return;

    const existingStates = target.toothStates || [];
    let normalizedToothState: any;
    if (typeof toothStateOrCode === 'string') {
      const parsed = parsePalmerTooth(toothStateOrCode);
      const canonical = parsed ? parsed.canonical : toothStateOrCode;
      const prev = existingStates.find((ts) => ts.toothNumber === canonical);
      normalizedToothState = {
        toothNumber: canonical,
        status: optionalStatus || prev?.status || 'HEALTHY',
        surfaces: prev?.surfaces || {
          mesial: false,
          distal: false,
          occlusal: false,
          buccal: false,
          lingual: false,
        },
      };
    } else {
      normalizedToothState = toothStateOrCode;
    }

    if (!normalizedToothState?.toothNumber) return;
    const existingIndex = existingStates.findIndex((ts) => ts.toothNumber === normalizedToothState.toothNumber);
    const newToothStates =
      existingIndex >= 0
        ? existingStates.map((ts, idx) => (idx === existingIndex ? normalizedToothState : ts))
        : [...existingStates, normalizedToothState];
    const merged: Patient = { ...target, toothStates: newToothStates };
    idempotencyCacheRef.current.patients.set(patientId, merged);
    setState((prev) => ({
      ...prev,
      patients: prev.patients.map((p) => (p.id === patientId ? { ...p, ...merged } : p)),
    }));
    syncDocEverywhere('patients', patientId, merged);
  };

  // ================= IMPLANTS =================
  const addImplantCase = async (implant: Omit<ImplantLifecycle, 'id'>) => {
    const idemKey = implant.idempotencyKey?.trim();
    if (idemKey) {
      const cached =
        idempotencyCacheRef.current.implants.get(idemKey) ||
        latestStateRef.current.implantCases.find((i) => i.idempotencyKey === idemKey);
      if (cached) return cached;
    }
    const trackingCode = implant.trackingCode || generateTrackingCode('IMP');
    const newImplant: ImplantLifecycle = {
      ...implant,
      id: uuidv4(),
      trackingCode,
      ...(idemKey ? { idempotencyKey: idemKey } : {}),
      createdAt: new Date().toISOString(),
    };
    if (idemKey) {
      idempotencyCacheRef.current.implants.set(idemKey, newImplant);
    }
    latestStateRef.current = {
      ...latestStateRef.current,
      implantCases: [
        newImplant,
        ...latestStateRef.current.implantCases.filter((i) => i.id !== newImplant.id),
      ],
    };
    await syncDocEverywhere('implantCases', newImplant.id, newImplant);

    let updatedPatientForSync: Patient | null = null;
    setState((prev) => {
      let nextPatients = prev.patients;
      if (newImplant.patientId && newImplant.toothNumber) {
        const res = upsertPatientToothStateInList(
          prev.patients,
          newImplant.patientId,
          newImplant.toothNumber,
          'IMPLANT'
        );
        nextPatients = res.nextPatients;
        updatedPatientForSync = res.updatedPatient;
      }
      return {
        ...prev,
        patients: nextPatients,
        implantCases: prev.implantCases.some((i) => i.id === newImplant.id)
          ? prev.implantCases
          : [newImplant, ...prev.implantCases],
      };
    });
    if (updatedPatientForSync) {
      syncDocEverywhere('patients', (updatedPatientForSync as Patient).id, updatedPatientForSync);
    }
    return newImplant;
  };

  const updateImplantStage = (id: string, stage: ImplantLifecycle['stage'], nextStageDate?: string) => {
    const target = latestStateRef.current.implantCases.find((i) => i.id === id);
    if (!target) return;
    const merged: ImplantLifecycle = {
      ...target,
      stage,
      ...(nextStageDate !== undefined ? { nextStageDate } : {}),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      implantCases: latestStateRef.current.implantCases.map((i) => (i.id === id ? merged : i)),
    };
    let updatedPatientForSync: Patient | null = null;
    setState((prev) => {
      let nextPatients = prev.patients;
      if (merged.patientId && merged.toothNumber) {
        const res = upsertPatientToothStateInList(
          prev.patients,
          merged.patientId,
          merged.toothNumber,
          'IMPLANT'
        );
        nextPatients = res.nextPatients;
        updatedPatientForSync = res.updatedPatient;
      }
      return {
        ...prev,
        patients: nextPatients,
        implantCases: prev.implantCases.map((i) => (i.id === id ? merged : i)),
      };
    });
    syncDocEverywhere('implantCases', id, merged);
    if (updatedPatientForSync) {
      syncDocEverywhere('patients', (updatedPatientForSync as Patient).id, updatedPatientForSync);
    }
  };

  const updateImplantCase = (id: string, updates: Partial<ImplantLifecycle>) => {
    const target = latestStateRef.current.implantCases.find((i) => i.id === id);
    if (!target) return;
    const merged = { ...target, ...updates };
    latestStateRef.current = {
      ...latestStateRef.current,
      implantCases: latestStateRef.current.implantCases.map((i) => (i.id === id ? merged : i)),
    };
    setState((prev) => ({
      ...prev,
      implantCases: prev.implantCases.map((i) => (i.id === id ? merged : i)),
    }));
    syncDocEverywhere('implantCases', id, merged);
  };

  // ================= FINANCE TRANSACTIONS =================
  const addFinanceTransaction = async (transaction: Omit<FinanceTransaction, 'id' | 'createdAt'>) => {
    const idemKey = transaction.idempotencyKey?.trim();
    if (idemKey) {
      const cached =
        idempotencyCacheRef.current.transactions.get(idemKey) ||
        latestStateRef.current.financeTransactions.find((t) => t.idempotencyKey === idemKey);
      if (cached) return cached;
    }
    const safeAmount = safeMoneyInt(transaction.amount);
    const newTransaction: FinanceTransaction = {
      ...transaction,
      amount: safeAmount,
      id: uuidv4(),
      date: transaction.date || new Date().toISOString(),
      status: transaction.status || 'COMPLETED',
      trackingCode:
        transaction.trackingCode ||
        generateTrackingCode(transaction.type === 'PAYMENT' ? 'PAY' : 'TRT'),
      ...(idemKey ? { idempotencyKey: idemKey } : {}),
    };
    if (idemKey) {
      idempotencyCacheRef.current.transactions.set(idemKey, newTransaction);
    }
    latestStateRef.current = {
      ...latestStateRef.current,
      financeTransactions: [
        newTransaction,
        ...(latestStateRef.current.financeTransactions || []).filter(
          (t) => t.id !== newTransaction.id
        ),
      ],
    };
    await syncDocEverywhere('financeTransactions', newTransaction.id, newTransaction);
    setState((prev) => ({
      ...prev,
      financeTransactions: (prev.financeTransactions || []).some((t) => t.id === newTransaction.id)
        ? prev.financeTransactions
        : [newTransaction, ...(prev.financeTransactions || [])],
    }));
    return newTransaction;
  };

  // ================= CHEQUES =================
  const addCheque = async (chequeData: Omit<ChequeRecord, 'id' | 'createdAt'>) => {
    const idemKey = chequeData.idempotencyKey?.trim();
    if (idemKey) {
      const cached =
        idempotencyCacheRef.current.cheques.get(idemKey) ||
        latestStateRef.current.cheques.find((c) => c.idempotencyKey === idemKey);
      if (cached) return cached;
    }

    const trackingCode = chequeData.trackingCode || generateTrackingCode('CHQ');
    const normalizedSayadi = String(chequeData.sayadiNumber || '')
      .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
      .replace(/[\s\-_]/g, '');
    const safeAmount = safeMoneyInt(chequeData.amount);
    const newCheque: ChequeRecord = {
      ...chequeData,
      sayadiNumber: normalizedSayadi || chequeData.sayadiNumber,
      amount: safeAmount,
      id: uuidv4(),
      trackingCode,
      ...(idemKey ? { idempotencyKey: idemKey } : {}),
      createdAt: new Date().toISOString(),
    };
    if (idemKey) {
      idempotencyCacheRef.current.cheques.set(idemKey, newCheque);
    }
    latestStateRef.current = {
      ...latestStateRef.current,
      cheques: [newCheque, ...latestStateRef.current.cheques.filter((c) => c.id !== newCheque.id)],
    };

    await syncDocEverywhere('cheques', newCheque.id, newCheque);
    setState((prev) => ({
      ...prev,
      cheques: prev.cheques.some((c) => c.id === newCheque.id)
        ? prev.cheques
        : [newCheque, ...prev.cheques],
    }));

    if (newCheque.chequeKind === 'CLEARING' && newCheque.status === 'CLEARED') {
      await addFinanceTransaction({
        patientId: newCheque.patientId,
        chequeId: newCheque.id,
        description: `وصول چک پاس‌شده صیادی ${newCheque.sayadiNumber} (${newCheque.bankName})`,
        amount: newCheque.amount,
        type: 'PAYMENT',
        method: 'CHEQUE',
        chequeDetails: {
          issuerName: newCheque.issuerName,
          chequeNumber: newCheque.sayadiNumber,
          dueDate: newCheque.dueDate,
          bankName: newCheque.bankName,
          chequeKind: 'CLEARING',
        },
        date: new Date().toISOString(),
        status: 'COMPLETED',
        idempotencyKey: `chq-clear:${newCheque.id}`,
      });
    }
    return newCheque;
  };

  const updateChequeStatus = async (id: string, status: ChequeStatus) => {
    const liveSnap = latestStateRef.current;
    const target = liveSnap.cheques.find((c) => c.id === id);
    if (!target) return;

    const clearActionKey = `chq-clear:${id}`;
    const shouldPostClearingPayment =
      target.chequeKind === 'CLEARING' &&
      status === 'CLEARED' &&
      target.status !== 'CLEARED' &&
      !idempotencyCacheRef.current.inFlightActions.has(clearActionKey) &&
      !idempotencyCacheRef.current.transactions.has(clearActionKey) &&
      !liveSnap.financeTransactions.some((t) => t.idempotencyKey === clearActionKey);

    if (shouldPostClearingPayment) {
      idempotencyCacheRef.current.inFlightActions.add(clearActionKey);
    }

    const clearedDate = status === 'CLEARED' ? new Date().toISOString() : target.clearedDate;
    const updated: ChequeRecord = { ...target, status, clearedDate };
    latestStateRef.current = {
      ...latestStateRef.current,
      cheques: latestStateRef.current.cheques.map((c) => (c.id === id ? updated : c)),
    };
    setState((prev) => ({
      ...prev,
      cheques: prev.cheques.map((c) => (c.id === id ? updated : c)),
    }));
    await syncDocEverywhere('cheques', id, updated);

    if (shouldPostClearingPayment) {
      try {
        await addFinanceTransaction({
          patientId: target.patientId,
          chequeId: target.id,
          description: `پاس شدن چک صیادی ${target.sayadiNumber} (${target.bankName})`,
          amount: target.amount,
          type: 'PAYMENT',
          method: 'CHEQUE',
          chequeDetails: {
            issuerName: target.issuerName,
            chequeNumber: target.sayadiNumber,
            dueDate: target.dueDate,
            bankName: target.bankName,
            chequeKind: 'CLEARING',
          },
          date: new Date().toISOString(),
          status: 'COMPLETED',
          idempotencyKey: clearActionKey,
        });
      } finally {
        idempotencyCacheRef.current.inFlightActions.delete(clearActionKey);
      }
    }
  };

  const updateChequeReminder = (id: string, reminderDaysBefore: number, reminderEnabled: boolean) => {
    const target = latestStateRef.current.cheques.find((c) => c.id === id);
    if (!target) return;
    const updated = { ...target, reminderDaysBefore: Math.max(0, Math.round(Number(reminderDaysBefore) || 0)), reminderEnabled };
    latestStateRef.current = {
      ...latestStateRef.current,
      cheques: latestStateRef.current.cheques.map((c) => (c.id === id ? updated : c)),
    };
    setState((prev) => ({
      ...prev,
      cheques: prev.cheques.map((c) => (c.id === id ? updated : c)),
    }));
    syncDocEverywhere('cheques', id, updated);
  };

  // ================= INSTALLMENT PLANS =================
  const addInstallmentPlan = async (input: AddInstallmentPlanInput) => {
    const idemKey = input.idempotencyKey?.trim();
    if (idemKey) {
      const cached =
        idempotencyCacheRef.current.installments.get(idemKey) ||
        latestStateRef.current.installmentPlans.find((p) => p.idempotencyKey === idemKey);
      if (cached) return cached;
      const inFlight = idempotencyCacheRef.current.inFlightInstallments.get(idemKey);
      if (inFlight) return inFlight;
    }

    const createPromise = (async () => {
      const planId = uuidv4();
      const trackingCode = generateTrackingCode('INS');
      const safeTotal = safeMoneyInt(input.totalAmount);
      const safeDownPayment = Math.min(safeTotal, safeMoneyInt(input.downPayment));
      const remainingPrincipal = Math.max(0, safeTotal - safeDownPayment);
      const count = Math.max(1, Math.min(120, Math.round(Number(input.installmentCount) || 1)));
      const safeIntervalDays = Math.max(1, Math.min(365, Math.round(Number(input.intervalDays) || 30)));
      const baseAmount = Math.floor(remainingPrincipal / count);
      const remainder = remainingPrincipal - baseAmount * count;

      const parsedStart = new Date(input.startDate);
      const startDateObj = Number.isNaN(parsedStart.getTime()) ? new Date() : parsedStart;
      const safeReminderDays = Math.max(0, Math.round(Number(input.reminderDaysBefore) || 0));
      const items: InstallmentItem[] = Array.from({ length: count }).map((_, idx) => ({
        id: uuidv4(),
        index: idx + 1,
        amount: idx === count - 1 ? baseAmount + remainder : baseAmount,
        dueDate: addDays(startDateObj, idx * safeIntervalDays).toISOString(),
        status: 'PENDING',
        reminderDaysBefore: safeReminderDays,
      }));

      let guaranteeChequeId: string | undefined;
      if (input.guaranteeCheque && input.guaranteeCheque.sayadiNumber.trim()) {
        const createdGuarantee = await addCheque({
          patientId: input.patientId,
          chequeKind: 'GUARANTEE',
          sayadiNumber: input.guaranteeCheque.sayadiNumber.trim(),
          bankName: input.guaranteeCheque.bankName || 'بانک نامشخص',
          issuerName: input.guaranteeCheque.issuerName || 'صادرکننده',
          issuerMobile: input.guaranteeCheque.issuerMobile,
          amount: input.guaranteeCheque.amount || remainingPrincipal,
          issueDate: new Date().toISOString(),
          dueDate: input.guaranteeCheque.dueDate || items[items.length - 1].dueDate,
          status: 'HELD',
          linkedInstallmentPlanId: planId,
          reminderDaysBefore: latestStateRef.current.reminderSettings.guaranteeReviewDaysBefore,
          reminderEnabled: true,
          notes: input.guaranteeCheque.notes || `چک ضمانت طرح اقساط: ${input.title}`,
          idempotencyKey: `${idemKey || planId}:guarantee`,
        });
        guaranteeChequeId = createdGuarantee.id;
      }

      const newPlan: InstallmentPlan = {
        id: planId,
        patientId: input.patientId,
        title: input.title,
        totalAmount: safeTotal,
        downPayment: safeDownPayment,
        remainingPrincipal,
        installmentCount: count,
        intervalDays: safeIntervalDays,
        startDate: startDateObj.toISOString(),
        reminderDaysBefore: safeReminderDays,
        guaranteeChequeId,
        items,
        status: remainingPrincipal === 0 ? 'COMPLETED' : 'ACTIVE',
        notes: input.notes,
        trackingCode,
        ...(idemKey ? { idempotencyKey: idemKey } : {}),
        createdAt: new Date().toISOString(),
      };

      if (idemKey) {
        idempotencyCacheRef.current.installments.set(idemKey, newPlan);
      }
      latestStateRef.current = {
        ...latestStateRef.current,
        installmentPlans: [
          newPlan,
          ...latestStateRef.current.installmentPlans.filter((p) => p.id !== newPlan.id),
        ],
      };

      await syncDocEverywhere('installmentPlans', newPlan.id, newPlan);
      setState((prev) => ({
        ...prev,
        installmentPlans: prev.installmentPlans.some((p) => p.id === newPlan.id)
          ? prev.installmentPlans
          : [newPlan, ...prev.installmentPlans],
      }));

      if (safeDownPayment > 0) {
        await addFinanceTransaction({
          patientId: input.patientId,
          installmentPlanId: planId,
          description: `پیش‌پرداخت طرح اقساط: ${input.title}`,
          amount: safeDownPayment,
          type: 'PAYMENT',
          method: input.downPaymentMethod || 'CARD',
          date: new Date().toISOString(),
          status: 'COMPLETED',
          idempotencyKey: `${idemKey || planId}:downpayment`,
        });
      }

      return newPlan;
    })();

    if (idemKey) {
      idempotencyCacheRef.current.inFlightInstallments.set(idemKey, createPromise);
      createPromise.finally(() => {
        idempotencyCacheRef.current.inFlightInstallments.delete(idemKey);
      });
    }

    return createPromise;
  };

  const payInstallmentItem = async (
    planId: string,
    itemId: string,
    method: 'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE'
  ) => {
    const liveSnap = latestStateRef.current;
    const plan = liveSnap.installmentPlans.find((p) => p.id === planId);
    if (!plan) return;
    const item = plan.items.find((i) => i.id === itemId);
    if (!item || item.status === 'PAID') return;

    const payActionKey = `inst-pay:${planId}:${itemId}`;
    if (
      idempotencyCacheRef.current.inFlightActions.has(payActionKey) ||
      idempotencyCacheRef.current.transactions.has(payActionKey) ||
      liveSnap.financeTransactions.some((t) => t.idempotencyKey === payActionKey)
    ) {
      return;
    }
    idempotencyCacheRef.current.inFlightActions.add(payActionKey);

    try {
      const paidDate = new Date().toISOString();
      let latestUpdatedPlan: InstallmentPlan | null = null;
      setState((prev) => ({
        ...prev,
        installmentPlans: prev.installmentPlans.map((p) => {
          if (p.id !== planId) return p;
          const nextItems: InstallmentItem[] = p.items.map((i) =>
            i.id === itemId ? { ...i, status: 'PAID', paidDate, paidMethod: method } : i
          );
          const allPaid = nextItems.every((i) => i.status === 'PAID');
          latestUpdatedPlan = {
            ...p,
            items: nextItems,
            status: allPaid ? 'COMPLETED' : 'ACTIVE',
          };
          return latestUpdatedPlan;
        }),
      }));

      const planToSync: InstallmentPlan =
        latestUpdatedPlan || {
          ...plan,
          items: plan.items.map((i) =>
            i.id === itemId ? { ...i, status: 'PAID', paidDate, paidMethod: method } : i
          ),
          status: plan.items.every((i) => i.id === itemId || i.status === 'PAID')
            ? 'COMPLETED'
            : 'ACTIVE',
        };
      latestStateRef.current = {
        ...latestStateRef.current,
        installmentPlans: latestStateRef.current.installmentPlans.map((p) =>
          p.id === planId ? planToSync : p
        ),
      };
      await syncDocEverywhere('installmentPlans', planId, planToSync);

      await addFinanceTransaction({
        patientId: plan.patientId,
        installmentPlanId: planId,
        description: `پرداخت قسط شماره ${item.index} از ${plan.installmentCount} (${plan.title})`,
        amount: item.amount,
        type: 'PAYMENT',
        method,
        installmentDetails: {
          totalInstallments: plan.installmentCount,
          currentInstallment: item.index,
          dueDate: item.dueDate,
        },
        date: paidDate,
        status: 'COMPLETED',
        idempotencyKey: payActionKey,
      });
    } finally {
      idempotencyCacheRef.current.inFlightActions.delete(payActionKey);
    }
  };

  const updateInstallmentReminder = (planId: string, reminderDaysBefore: number) => {
    const plan = latestStateRef.current.installmentPlans.find((p) => p.id === planId);
    if (!plan) return;
    const updatedPlan: InstallmentPlan = {
      ...plan,
      reminderDaysBefore,
      items: plan.items.map((i) => ({ ...i, reminderDaysBefore })),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      installmentPlans: latestStateRef.current.installmentPlans.map((p) =>
        p.id === planId ? updatedPlan : p
      ),
    };
    setState((prev) => ({
      ...prev,
      installmentPlans: prev.installmentPlans.map((p) => (p.id === planId ? updatedPlan : p)),
    }));
    syncDocEverywhere('installmentPlans', planId, updatedPlan);
  };

  // ================= DOCTOR PRODUCTION SHARE =================
  const addDoctorProfile = async (doctorData: Omit<DoctorProfile, 'id'>) => {
    const newDoctor: DoctorProfile = { ...doctorData, id: `doc-${uuidv4().slice(0, 8)}` };
    latestStateRef.current = {
      ...latestStateRef.current,
      doctors: [...latestStateRef.current.doctors, newDoctor],
    };
    await syncDocEverywhere('doctors', newDoctor.id, newDoctor);
    setState((prev) => ({
      ...prev,
      doctors: prev.doctors.some((d) => d.id === newDoctor.id)
        ? prev.doctors
        : [...prev.doctors, newDoctor],
    }));
    return newDoctor;
  };

  const updateDoctorProfile = (id: string, updates: Partial<DoctorProfile>) => {
    const liveSnap = latestStateRef.current;
    const existing = liveSnap.doctors.find((d) => d.id === id);
    if (!existing) return;
    const updatedDoc = { ...existing, ...updates };

    const docRecordsChrono = liveSnap.treatmentRecords
      .filter((tr) => tr.doctorId === id)
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    const monthlyCumulativeByMonth = new Map<string, number>();
    const recomputedById = new Map<string, number>();

    for (const tr of docRecordsChrono) {
      let monthKey = 'unknown';
      try {
        const d = new Date(tr.date);
        if (!Number.isNaN(d.getTime())) monthKey = format(d, 'yyyy-MM');
      } catch {
        monthKey = 'unknown';
      }
      const before = monthlyCumulativeByMonth.get(monthKey) || 0;
      const share = calculateDoctorShare(
        tr.fee,
        tr.labCost,
        updatedDoc,
        tr.overrideShareModel,
        tr.fixedDoctorFee,
        {
          category: tr.category,
          monthlyProductionBefore: before,
          discount: tr.discount,
          shareOnDiscountedFee: tr.shareOnDiscountedFee,
        }
      );
      recomputedById.set(tr.id, share);
      monthlyCumulativeByMonth.set(monthKey, before + safeMoneyInt(tr.fee));
    }

    const updatedDoctors = liveSnap.doctors.map((d) => (d.id === id ? updatedDoc : d));
    const updatedRecords = liveSnap.treatmentRecords.map((tr) =>
      tr.doctorId !== id
        ? tr
        : {
            ...tr,
            calculatedDoctorShare: recomputedById.get(tr.id) ?? tr.calculatedDoctorShare,
          }
    );

    latestStateRef.current = {
      ...liveSnap,
      doctors: updatedDoctors,
      treatmentRecords: updatedRecords,
    };
    setState((prev) => ({
      ...prev,
      doctors: prev.doctors.map((d) => (d.id === id ? updatedDoc : d)),
      treatmentRecords: prev.treatmentRecords.map((tr) =>
        tr.doctorId !== id
          ? tr
          : {
              ...tr,
              calculatedDoctorShare: recomputedById.get(tr.id) ?? tr.calculatedDoctorShare,
            }
      ),
    }));
    syncDocEverywhere('doctors', id, updatedDoc);
  };

  const addTreatmentRecord = async (
    recordData: Omit<TreatmentRecord, 'id' | 'calculatedDoctorShare' | 'createdAt'>,
    alsoAddPatientDebt = false
  ) => {
    if (!canRecordTreatments) {
      throw new Error('ثبت درمان بالینی فقط برای پزشک یا مدیر مجاز است.');
    }
    const liveSnap = latestStateRef.current;
    const patient = getLatestPatient(recordData.patientId);
    if (!patient) {
      throw new Error('بیمار معتبر برای ثبت درمان یافت نشد.');
    }
    const doctor = liveSnap.doctors.find((d) => d.id === recordData.doctorId);
    if (!doctor) {
      throw new Error('پزشک معالج معتبر انتخاب نشده است.');
    }

    const idemKey = recordData.idempotencyKey?.trim();
    if (idemKey) {
      const cached =
        idempotencyCacheRef.current.treatments.get(idemKey) ||
        liveSnap.treatmentRecords.find((t) => t.idempotencyKey === idemKey);
      if (cached) return cached;
    }

    const safeFee = safeMoneyInt(recordData.fee);
    const safeLabCost = safeMoneyInt(recordData.labCost);
    const rawDiscount = safeMoneyInt(recordData.discount);
    const safeDiscount = Math.min(safeFee, rawDiscount);

    const monthlyProductionBefore = getMonthlyDoctorProductionBefore(
      liveSnap.treatmentRecords,
      doctor.id,
      recordData.date
    );

    const calculatedDoctorShare = calculateDoctorShare(
      safeFee,
      safeLabCost,
      doctor,
      recordData.overrideShareModel,
      recordData.fixedDoctorFee,
      {
        category: recordData.category,
        monthlyProductionBefore,
        discount: safeDiscount,
        shareOnDiscountedFee: recordData.shareOnDiscountedFee,
      }
    );

    const trackingCode = recordData.trackingCode || generateTrackingCode('TRT');
    const newRecord: TreatmentRecord = {
      ...recordData,
      fee: safeFee,
      labCost: safeLabCost,
      discount: safeDiscount,
      id: uuidv4(),
      trackingCode,
      ...(idemKey ? { idempotencyKey: idemKey } : {}),
      calculatedDoctorShare,
      createdAt: new Date().toISOString(),
    };

    if (idemKey) {
      idempotencyCacheRef.current.treatments.set(idemKey, newRecord);
    }
    // Synchronously reflect newRecord in latestStateRef so back-to-back tiered treatments in same tick see accurate production!
    latestStateRef.current = {
      ...latestStateRef.current,
      treatmentRecords: [newRecord, ...latestStateRef.current.treatmentRecords],
    };

    await syncDocEverywhere('treatmentRecords', newRecord.id, newRecord);
    let updatedPatientForSync: Patient | null = null;
    setState((prev) => {
      let nextPatients = prev.patients;
      if (newRecord.patientId && newRecord.toothNumber) {
        const pt = prev.patients.find((p) => p.id === newRecord.patientId);
        const parsedTooth = parsePalmerTooth(newRecord.toothNumber);
        const currentToothState = pt?.toothStates?.find(
          (ts) => ts.toothNumber === (parsedTooth ? parsedTooth.canonical : newRecord.toothNumber)
        );
        const resolvedStatus = resolveToothStatusFromTreatment(
          newRecord.category,
          newRecord.title,
          currentToothState?.status
        );
        const res = upsertPatientToothStateInList(
          prev.patients,
          newRecord.patientId,
          newRecord.toothNumber,
          resolvedStatus
        );
        nextPatients = res.nextPatients;
        updatedPatientForSync = res.updatedPatient;
      }
      return {
        ...prev,
        patients: nextPatients,
        treatmentRecords: prev.treatmentRecords.some((t) => t.id === newRecord.id)
          ? prev.treatmentRecords
          : [newRecord, ...prev.treatmentRecords],
      };
    });
    if (updatedPatientForSync) {
      syncDocEverywhere('patients', (updatedPatientForSync as Patient).id, updatedPatientForSync);
    }

    if (alsoAddPatientDebt) {
      await addFinanceTransaction({
        patientId: newRecord.patientId,
        treatmentId: newRecord.id,
        doctorId: newRecord.doctorId,
        description: `هزینه درمان: ${newRecord.title}${newRecord.toothNumber ? ` (دندان ${newRecord.toothNumber})` : ''}`,
        amount: Math.max(0, newRecord.fee - (newRecord.discount || 0)),
        type: 'DEBT',
        method: 'CASH',
        date: newRecord.date,
        status: 'PENDING',
        trackingCode,
        ...(idemKey ? { idempotencyKey: `${idemKey}:debt` } : {}),
      });
    }
    return newRecord;
  };

  const addDoctorPayout = async (payoutData: Omit<DoctorPayout, 'id' | 'createdAt'>) => {
    if (!canViewFinance) {
      throw new Error('ثبت تسویه حساب پزشک فقط برای کاربران دارای مجوز مالی امکان‌پذیر است.');
    }
    const safeAmount = safeMoneyInt(payoutData.amount);
    if (safeAmount <= 0) {
      throw new Error('مبلغ تسویه پزشک باید بزرگ‌تر از صفر باشد.');
    }
    const liveSnap = latestStateRef.current;
    const idemKey = payoutData.idempotencyKey?.trim();
    if (idemKey) {
      const cached =
        idempotencyCacheRef.current.payouts.get(idemKey) ||
        liveSnap.doctorPayouts.find((p) => p.idempotencyKey === idemKey);
      if (cached) return cached;
    }
    const trackingCode = payoutData.trackingCode || generateTrackingCode('DPO');
    const newPayout: DoctorPayout = {
      ...payoutData,
      amount: safeAmount,
      id: uuidv4(),
      trackingCode,
      ...(idemKey ? { idempotencyKey: idemKey } : {}),
      createdAt: new Date().toISOString(),
    };
    if (idemKey) {
      idempotencyCacheRef.current.payouts.set(idemKey, newPayout);
    }
    latestStateRef.current = {
      ...latestStateRef.current,
      doctorPayouts: [
        newPayout,
        ...latestStateRef.current.doctorPayouts.filter((p) => p.id !== newPayout.id),
      ],
    };
    await syncDocEverywhere('doctorPayouts', newPayout.id, newPayout);
    setState((prev) => ({
      ...prev,
      doctorPayouts: prev.doctorPayouts.some((p) => p.id === newPayout.id)
        ? prev.doctorPayouts
        : [newPayout, ...prev.doctorPayouts],
    }));
    return newPayout;
  };

  // ================= REMINDERS =================
  const updateReminderSettings = (updates: Partial<ReminderSettings>) => {
    latestStateRef.current = {
      ...latestStateRef.current,
      reminderSettings: { ...latestStateRef.current.reminderSettings, ...updates },
    };
    setState((prev) => ({
      ...prev,
      reminderSettings: { ...prev.reminderSettings, ...updates },
    }));
  };

  const snoozeReminder = (reminderId: string, hours = 24) => {
    const untilIso = new Date(Date.now() + Math.max(1, hours) * 60 * 60 * 1000).toISOString();
    const nowTs = Date.now();
    setState((prev) => {
      const cleaned: Record<string, string> = {};
      const existing = prev.reminderSettings.snoozedUntilMap || {};
      for (const [k, iso] of Object.entries(existing)) {
        if (typeof iso !== 'string') continue;
        const ts = new Date(iso).getTime();
        if (!Number.isNaN(ts) && ts > nowTs) cleaned[k] = iso;
      }
      cleaned[reminderId] = untilIso;
      const nextSettings = {
        ...prev.reminderSettings,
        snoozedUntilMap: cleaned,
      };
      latestStateRef.current = {
        ...latestStateRef.current,
        reminderSettings: nextSettings,
      };
      return {
        ...prev,
        reminderSettings: nextSettings,
      };
    });
  };

  const clearSnoozedReminders = () => {
    latestStateRef.current = {
      ...latestStateRef.current,
      reminderSettings: {
        ...latestStateRef.current.reminderSettings,
        snoozedUntilMap: {},
      },
    };
    setState((prev) => ({
      ...prev,
      reminderSettings: {
        ...prev.reminderSettings,
        snoozedUntilMap: {},
      },
    }));
  };

  const addCustomReminder = async (remData: Omit<CustomReminder, 'id' | 'createdAt' | 'isDone'>) => {
    const newRem: CustomReminder = {
      ...remData,
      id: uuidv4(),
      isDone: false,
      createdAt: new Date().toISOString(),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      customReminders: [newRem, ...latestStateRef.current.customReminders],
    };
    await syncDocEverywhere('reminders', newRem.id, newRem);
    setState((prev) => ({
      ...prev,
      customReminders: prev.customReminders.some((r) => r.id === newRem.id)
        ? prev.customReminders
        : [newRem, ...prev.customReminders],
    }));
    return newRem;
  };

  const toggleCustomReminderDone = (id: string) => {
    const target = latestStateRef.current.customReminders.find((r) => r.id === id);
    if (!target) return;
    const merged = { ...target, isDone: !target.isDone };
    latestStateRef.current = {
      ...latestStateRef.current,
      customReminders: latestStateRef.current.customReminders.map((r) => (r.id === id ? merged : r)),
    };
    setState((prev) => ({
      ...prev,
      customReminders: prev.customReminders.map((r) => (r.id === id ? merged : r)),
    }));
    syncDocEverywhere('reminders', id, merged);
  };

  const deleteCustomReminder = (id: string) => {
    latestStateRef.current = {
      ...latestStateRef.current,
      customReminders: latestStateRef.current.customReminders.filter((r) => r.id !== id),
    };
    setState((prev) => ({ ...prev, customReminders: prev.customReminders.filter((r) => r.id !== id) }));
    deleteDocEverywhere('reminders', id);
  };

  // ================= SERVICES / TARIFFS =================
  const addServiceTariff = async (service: Omit<ServiceTariff, 'id'>) => {
    if (!canEditPrices) {
      throw new Error('ثبت و ویرایش تعرفه خدمات فقط برای مدیر یا کاربر دارای مجوز تعرفه امکان‌پذیر است.');
    }
    const created: ServiceTariff = {
      ...service,
      defaultFee: safeMoneyInt(service.defaultFee),
      defaultLabCost: safeMoneyInt(service.defaultLabCost),
      id: `srv-${uuidv4().slice(0, 8)}`,
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      services: [...latestStateRef.current.services, created],
    };
    await syncDocEverywhere('services', created.id, created);
    setState((prev) => ({
      ...prev,
      services: prev.services.some((s) => s.id === created.id) ? prev.services : [...prev.services, created],
    }));
    return created;
  };

  const updateServiceTariff = (id: string, updates: Partial<ServiceTariff>) => {
    if (!canEditPrices) return;
    const target = latestStateRef.current.services.find((s) => s.id === id);
    if (!target) return;
    const merged = { ...target, ...updates };
    latestStateRef.current = {
      ...latestStateRef.current,
      services: latestStateRef.current.services.map((s) => (s.id === id ? merged : s)),
    };
    setState((prev) => ({ ...prev, services: prev.services.map((s) => (s.id === id ? merged : s)) }));
    syncDocEverywhere('services', id, merged);
  };

  const deleteServiceTariff = (id: string) => {
    if (!canEditPrices) return;
    latestStateRef.current = {
      ...latestStateRef.current,
      services: latestStateRef.current.services.filter((s) => s.id !== id),
    };
    setState((prev) => ({ ...prev, services: prev.services.filter((s) => s.id !== id) }));
    deleteDocEverywhere('services', id);
  };

  // ================= INVENTORY =================
  const addInventoryItem = async (item: Omit<InventoryItem, 'id' | 'lastUpdated'>) => {
    const created: InventoryItem = {
      ...item,
      stock: safeMoneyInt(item.stock),
      minStock: safeMoneyInt(item.minStock),
      unitPrice: safeMoneyInt(item.unitPrice),
      id: `inv-${uuidv4().slice(0, 8)}`,
      lastUpdated: new Date().toISOString(),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      inventoryItems: [created, ...latestStateRef.current.inventoryItems],
    };
    await syncDocEverywhere('inventoryItems', created.id, created);
    setState((prev) => ({
      ...prev,
      inventoryItems: prev.inventoryItems.some((i) => i.id === created.id)
        ? prev.inventoryItems
        : [created, ...prev.inventoryItems],
    }));
    return created;
  };

  const adjustInventoryStock = (id: string, delta: number) => {
    const target = latestStateRef.current.inventoryItems.find((i) => i.id === id);
    if (!target) return;
    const merged: InventoryItem = {
      ...target,
      stock: Math.max(0, target.stock + delta),
      lastUpdated: new Date().toISOString(),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      inventoryItems: latestStateRef.current.inventoryItems.map((i) => (i.id === id ? merged : i)),
    };
    setState((prev) => ({
      ...prev,
      inventoryItems: prev.inventoryItems.map((i) => (i.id === id ? merged : i)),
    }));
    syncDocEverywhere('inventoryItems', id, merged);
  };

  const deleteInventoryItem = (id: string) => {
    latestStateRef.current = {
      ...latestStateRef.current,
      inventoryItems: latestStateRef.current.inventoryItems.filter((i) => i.id !== id),
    };
    setState((prev) => ({ ...prev, inventoryItems: prev.inventoryItems.filter((i) => i.id !== id) }));
    deleteDocEverywhere('inventoryItems', id);
  };

  // ================= STAFF / RBAC =================
  const addStaffMember = async (member: Omit<StaffMember, 'id' | 'createdAt'>) => {
    if (!canManageStaff) {
      throw new Error('افزودن پرسنل و تعیین سطح دسترسی فقط برای مدیر کلینیک مجاز است.');
    }
    const created: StaffMember = {
      ...member,
      id: `stf-${uuidv4().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      staffMembers: [...latestStateRef.current.staffMembers, created],
    };
    await syncDocEverywhere('staffMembers', created.id, created);
    setState((prev) => ({
      ...prev,
      staffMembers: prev.staffMembers.some((s) => s.id === created.id)
        ? prev.staffMembers
        : [...prev.staffMembers, created],
    }));
    return created;
  };

  const updateStaffMember = (id: string, updates: Partial<StaffMember>) => {
    if (!canManageStaff) return;
    const target = latestStateRef.current.staffMembers.find((s) => s.id === id);
    if (!target) return;
    const merged = { ...target, ...updates };
    latestStateRef.current = {
      ...latestStateRef.current,
      staffMembers: latestStateRef.current.staffMembers.map((s) => (s.id === id ? merged : s)),
    };
    setState((prev) => ({
      ...prev,
      staffMembers: prev.staffMembers.map((s) => (s.id === id ? merged : s)),
    }));
    syncDocEverywhere('staffMembers', id, merged);
  };

  const deleteStaffMember = (id: string) => {
    if (!canManageStaff) return;
    latestStateRef.current = {
      ...latestStateRef.current,
      staffMembers: latestStateRef.current.staffMembers.filter((s) => s.id !== id),
    };
    setState((prev) => ({ ...prev, staffMembers: prev.staffMembers.filter((s) => s.id !== id) }));
    deleteDocEverywhere('staffMembers', id);
  };

  // ================= PERSONAL FINANCE =================
  const addPersonalFinanceItem = async (item: Omit<PersonalFinanceItem, 'id' | 'createdAt'>) => {
    if (!canViewFinance) {
      throw new Error('دسترسی غیرمجاز: ثبت امور مالی شخصی تنها برای مدیر مجاز است.');
    }
    const created: PersonalFinanceItem = {
      ...item,
      totalAmount: safeMoneyInt(item.totalAmount),
      remainingAmount: safeMoneyInt(item.remainingAmount),
      id: `pf-${uuidv4().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      personalFinance: [created, ...latestStateRef.current.personalFinance],
    };
    await syncDocEverywhere('personalFinance', created.id, created);
    setState((prev) => ({
      ...prev,
      personalFinance: prev.personalFinance.some((i) => i.id === created.id)
        ? prev.personalFinance
        : [created, ...prev.personalFinance],
    }));
    return created;
  };

  const payPersonalFinanceInstallment = (id: string, amount?: number) => {
    if (!canViewFinance) return;
    const target = latestStateRef.current.personalFinance.find((i) => i.id === id);
    if (!target) return;
    const payAmt = Math.max(0, amount ?? target.monthlyInstallment ?? target.remainingAmount);
    const nextRemaining = Math.max(0, target.remainingAmount - payAmt);
    const merged: PersonalFinanceItem = {
      ...target,
      remainingAmount: nextRemaining,
      status: nextRemaining === 0 ? 'PAID' : 'ACTIVE',
      dueDate: nextRemaining > 0 ? addDays(new Date(target.dueDate), 30).toISOString() : target.dueDate,
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      personalFinance: latestStateRef.current.personalFinance.map((i) => (i.id === id ? merged : i)),
    };
    setState((prev) => ({
      ...prev,
      personalFinance: prev.personalFinance.map((i) => (i.id === id ? merged : i)),
    }));
    syncDocEverywhere('personalFinance', id, merged);
  };

  const deletePersonalFinanceItem = (id: string) => {
    if (!canViewFinance) return;
    latestStateRef.current = {
      ...latestStateRef.current,
      personalFinance: latestStateRef.current.personalFinance.filter((i) => i.id !== id),
    };
    setState((prev) => ({ ...prev, personalFinance: prev.personalFinance.filter((i) => i.id !== id) }));
    deleteDocEverywhere('personalFinance', id);
  };

  // ================= MARKETING / CAMPAIGNS =================
  const addCampaign = async (campaign: Omit<MarketingCampaign, 'id' | 'createdAt'>) => {
    const created: MarketingCampaign = {
      ...campaign,
      id: `cmp-${uuidv4().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      campaigns: [created, ...latestStateRef.current.campaigns],
    };
    await syncDocEverywhere('campaigns', created.id, created);
    setState((prev) => ({
      ...prev,
      campaigns: prev.campaigns.some((c) => c.id === created.id) ? prev.campaigns : [created, ...prev.campaigns],
    }));
    return created;
  };

  const markCampaignSent = (id: string) => {
    const target = latestStateRef.current.campaigns.find((c) => c.id === id);
    if (!target) return;
    const merged: MarketingCampaign = {
      ...target,
      status: 'SENT',
      sentAt: new Date().toISOString(),
    };
    latestStateRef.current = {
      ...latestStateRef.current,
      campaigns: latestStateRef.current.campaigns.map((c) => (c.id === id ? merged : c)),
    };
    setState((prev) => ({ ...prev, campaigns: prev.campaigns.map((c) => (c.id === id ? merged : c)) }));
    syncDocEverywhere('campaigns', id, merged);
  };

  // ================= INSURANCES =================
  const addInsuranceProvider = async (ins: Omit<InsuranceProvider, 'id'>) => {
    const created: InsuranceProvider = { ...ins, id: `ins-${uuidv4().slice(0, 8)}` };
    latestStateRef.current = {
      ...latestStateRef.current,
      insurances: [...latestStateRef.current.insurances, created],
    };
    await syncDocEverywhere('insurances', created.id, created);
    setState((prev) => ({
      ...prev,
      insurances: prev.insurances.some((i) => i.id === created.id)
        ? prev.insurances
        : [...prev.insurances, created],
    }));
    return created;
  };

  const updateInsuranceProvider = (id: string, updates: Partial<InsuranceProvider>) => {
    const target = latestStateRef.current.insurances.find((i) => i.id === id);
    if (!target) return;
    const merged = { ...target, ...updates };
    latestStateRef.current = {
      ...latestStateRef.current,
      insurances: latestStateRef.current.insurances.map((i) => (i.id === id ? merged : i)),
    };
    setState((prev) => ({ ...prev, insurances: prev.insurances.map((i) => (i.id === id ? merged : i)) }));
    syncDocEverywhere('insurances', id, merged);
  };

  const deleteInsuranceProvider = (id: string) => {
    latestStateRef.current = {
      ...latestStateRef.current,
      insurances: latestStateRef.current.insurances.filter((i) => i.id !== id),
    };
    setState((prev) => ({ ...prev, insurances: prev.insurances.filter((i) => i.id !== id) }));
    deleteDocEverywhere('insurances', id);
  };

  // ================= PATIENT IMAGES =================
  const addPatientImage = async (img: Omit<PatientImage, 'id'>) => {
    const created: PatientImage = { ...img, id: `img-${uuidv4().slice(0, 8)}` };
    latestStateRef.current = {
      ...latestStateRef.current,
      patientImages: [created, ...latestStateRef.current.patientImages],
    };
    await syncDocEverywhere('patientImages', created.id, created);
    setState((prev) => ({
      ...prev,
      patientImages: prev.patientImages.some((i) => i.id === created.id)
        ? prev.patientImages
        : [created, ...prev.patientImages],
    }));
    return created;
  };

  const deletePatientImage = (id: string) => {
    latestStateRef.current = {
      ...latestStateRef.current,
      patientImages: latestStateRef.current.patientImages.filter((i) => i.id !== id),
    };
    setState((prev) => ({ ...prev, patientImages: prev.patientImages.filter((i) => i.id !== id) }));
    deleteDocEverywhere('patientImages', id);
  };

  // ================= BACKUP & CLOUD SYNC =================
  const exportBackupJson = () => {
    const snap = latestStateRef.current;
    const data = {
      patients: snap.patients,
      doctors: snap.doctors,
      appointments: snap.appointments,
      treatmentRecords: snap.treatmentRecords,
      doctorPayouts: snap.doctorPayouts,
      cheques: snap.cheques,
      installmentPlans: snap.installmentPlans,
      financeTransactions: snap.financeTransactions,
      customReminders: snap.customReminders,
      reminderSettings: snap.reminderSettings,
      labOrders: snap.labOrders,
      labDirectory: snap.labDirectory,
      implantCases: snap.implantCases,
      inventoryItems: snap.inventoryItems,
      services: snap.services,
      staffMembers: snap.staffMembers,
      personalFinance: snap.personalFinance,
      campaigns: snap.campaigns,
      insurances: snap.insurances,
      patientImages: snap.patientImages,
      waitlist: snap.waitlist,
    };
    const payload = {
      app: 'MinaDental',
      version: 3,
      exportedAt: new Date().toISOString(),
      checksum: computeBackupChecksum(data),
      data,
    };
    return JSON.stringify(payload, null, 2);
  };

  const importBackupJson = (jsonText: string): { ok: boolean; error?: string } => {
    if (!canManageStaff) {
      return { ok: false, error: 'بازیابی اطلاعات تنها برای مدیر کلینیک مجاز است.' };
    }
    try {
      const parsed = JSON.parse(jsonText);
      const data = parsed?.data || parsed;
      if (!data || !Array.isArray(data.patients)) {
        return { ok: false, error: 'فرمت فایل پشتیبان معتبر نیست.' };
      }
      if (typeof parsed?.checksum === 'string' && parsed.checksum.startsWith('MDCHK-')) {
        const expected = computeBackupChecksum(data);
        if (parsed.checksum !== expected) {
          return { ok: false, error: 'فایل پشتیبان دستکاری یا خراب شده است (عدم تطابق امضای یکپارچگی).' };
        }
      }
      const validPatients = data.patients.every(
        (p: any) =>
          p &&
          typeof p === 'object' &&
          typeof p.id === 'string' &&
          p.id.trim().length > 0 &&
          typeof p.firstName === 'string' &&
          typeof p.lastName === 'string' &&
          typeof p.mobile === 'string'
      );
      if (!validPatients) {
        return { ok: false, error: 'ساختار رکوردهای بیمار در فایل پشتیبان ناقص یا نامعتبر است.' };
      }

      // Reset ALL live caches so post-restore mutations never read stale pre-restore records
      idempotencyCacheRef.current.deletedPatientIds.clear();
      idempotencyCacheRef.current.patients.clear();
      idempotencyCacheRef.current.appointments.clear();
      idempotencyCacheRef.current.treatments.clear();
      idempotencyCacheRef.current.payouts.clear();
      idempotencyCacheRef.current.cheques.clear();
      idempotencyCacheRef.current.installments.clear();
      idempotencyCacheRef.current.transactions.clear();
      idempotencyCacheRef.current.labs.clear();
      idempotencyCacheRef.current.implants.clear();
      (data.patients as Patient[]).forEach((p) => {
        idempotencyCacheRef.current.patients.set(p.id, p);
      });

      setState((prev) => ({
        ...prev,
        patients: data.patients,
        doctors: Array.isArray(data.doctors) ? data.doctors : prev.doctors,
        appointments: Array.isArray(data.appointments) ? data.appointments : prev.appointments,
        treatmentRecords: Array.isArray(data.treatmentRecords) ? data.treatmentRecords : prev.treatmentRecords,
        doctorPayouts: Array.isArray(data.doctorPayouts) ? data.doctorPayouts : prev.doctorPayouts,
        cheques: Array.isArray(data.cheques) ? data.cheques : prev.cheques,
        installmentPlans: Array.isArray(data.installmentPlans) ? data.installmentPlans : prev.installmentPlans,
        financeTransactions: Array.isArray(data.financeTransactions) ? data.financeTransactions : prev.financeTransactions,
        customReminders: Array.isArray(data.customReminders) ? data.customReminders : prev.customReminders,
        reminderSettings: data.reminderSettings ? { ...prev.reminderSettings, ...data.reminderSettings } : prev.reminderSettings,
        labOrders: Array.isArray(data.labOrders) ? data.labOrders : prev.labOrders,
        labDirectory: Array.isArray(data.labDirectory) ? data.labDirectory : prev.labDirectory,
        implantCases: Array.isArray(data.implantCases) ? data.implantCases : prev.implantCases,
        inventoryItems: Array.isArray(data.inventoryItems) ? data.inventoryItems : prev.inventoryItems,
        services: Array.isArray(data.services) ? data.services : prev.services,
        staffMembers: Array.isArray(data.staffMembers) ? data.staffMembers : prev.staffMembers,
        personalFinance: Array.isArray(data.personalFinance) ? data.personalFinance : prev.personalFinance,
        campaigns: Array.isArray(data.campaigns) ? data.campaigns : prev.campaigns,
        insurances: Array.isArray(data.insurances) ? data.insurances : prev.insurances,
        patientImages: Array.isArray(data.patientImages) ? data.patientImages : prev.patientImages,
        waitlist: Array.isArray(data.waitlist) ? data.waitlist : prev.waitlist,
      }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'خطا در خواندن فایل JSON پشتیبان.' };
    }
  };

  const syncAllToCloudSql = async (): Promise<{ ok: boolean; syncedCount: number; error?: string }> => {
    if (!auth.currentUser) {
      return { ok: false, syncedCount: 0, error: 'برای همگام‌سازی ابری ابتدا با حساب گوگل وارد شوید.' };
    }
    let syncedCount = 0;
    const batches: [string, any[]][] = [
      ['doctors', state.doctors],
      ['patients', state.patients],
      ['appointments', state.appointments],
      ['treatmentRecords', state.treatmentRecords],
      ['doctorPayouts', state.doctorPayouts],
      ['installmentPlans', state.installmentPlans],
      ['cheques', state.cheques],
      ['financeTransactions', state.financeTransactions],
      ['reminders', state.customReminders],
      ['labOrders', state.labOrders],
      ['implantCases', state.implantCases],
      ['inventoryItems', state.inventoryItems],
      ['services', state.services],
      ['staffMembers', state.staffMembers],
      ['personalFinance', state.personalFinance],
      ['campaigns', state.campaigns],
      ['insurances', state.insurances],
      ['patientImages', state.patientImages],
    ];

    for (const [col, list] of batches) {
      for (const item of list) {
        if (item?.id) {
          const ok = await syncDocToCloudSql(col, item.id, item);
          if (ok) syncedCount++;
        }
      }
    }
    setState((prev) => ({ ...prev, lastCloudSyncAt: new Date().toISOString() }));
    return { ok: true, syncedCount };
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        canEditPrices,
        canViewFinance,
        canManageStaff,
        canRecordTreatments,
        canManageAppointments,
        login,
        loginWithGoogleAccount,
        switchClinicRole,
        logout,
        setTheme,
        addPatient,
        updatePatient,
        deletePatient,
        mergeDuplicatePatients,
        addAppointment,
        updateAppointmentStatus,
        updateAppointment,
        convertTempAppointmentToPatient,
        addLabOrder,
        updateLabOrderStatus,
        addLabDirectoryEntry,
        addToWaitlist,
        updateWaitlistStatus,
        updatePatientToothState,
        addImplantCase,
        updateImplantStage,
        updateImplantCase,
        addFinanceTransaction,
        addCheque,
        updateChequeStatus,
        updateChequeReminder,
        addInstallmentPlan,
        payInstallmentItem,
        updateInstallmentReminder,
        addDoctorProfile,
        updateDoctorProfile,
        addTreatmentRecord,
        addDoctorPayout,
        updateReminderSettings,
        snoozeReminder,
        clearSnoozedReminders,
        addCustomReminder,
        toggleCustomReminderDone,
        deleteCustomReminder,
        addServiceTariff,
        updateServiceTariff,
        deleteServiceTariff,
        addInventoryItem,
        adjustInventoryStock,
        deleteInventoryItem,
        addStaffMember,
        updateStaffMember,
        deleteStaffMember,
        addPersonalFinanceItem,
        payPersonalFinanceInstallment,
        deletePersonalFinanceItem,
        addCampaign,
        markCampaignSent,
        addInsuranceProvider,
        updateInsuranceProvider,
        deleteInsuranceProvider,
        addPatientImage,
        deletePatientImage,
        exportBackupJson,
        importBackupJson,
        syncAllToCloudSql,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useAppStore() {
  const context = useContext(AppContext);
  if (context === undefined) {
    throw new Error('useAppStore must be used within an AppProvider');
  }
  return context;
}

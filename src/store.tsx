import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import {
  User,
  Patient,
  Appointment,
  LabOrder,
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
} from './types';
import { v4 as uuidv4 } from 'uuid';
import { db, auth, OperationType, handleFirestoreError } from './lib/firebase';
import { doc, setDoc, deleteDoc } from 'firebase/firestore';
import { calculateDoctorShare } from './utils/financeEngine';
import { addDays } from 'date-fns-jalali';

// Helper to remove undefined values before writing to Firestore
const sanitizeForFirestore = (obj: any): any => {
  return JSON.parse(JSON.stringify(obj));
};

async function syncDocToFirestore(collectionName: string, id: string, data: any, merge = false) {
  if (!auth.currentUser) return;
  try {
    const sanitized = sanitizeForFirestore(data);
    await setDoc(doc(db, collectionName, id), sanitized, merge ? { merge: true } : {});
  } catch (error) {
    handleFirestoreError(error, merge ? OperationType.UPDATE : OperationType.WRITE, `${collectionName}/${id}`);
  }
}

async function deleteDocFromFirestore(collectionName: string, id: string) {
  if (!auth.currentUser) return;
  try {
    await deleteDoc(doc(db, collectionName, id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `${collectionName}/${id}`);
  }
}

interface AppState {
  currentUser: User | null;
  patients: Patient[];
  appointments: Appointment[];
  labOrders: LabOrder[];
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
  login: (phone: string, code: string) => Promise<void>;
  logout: () => void;
  setTheme: (theme: 'light' | 'dark') => void;
  addPatient: (
    patient: Omit<Patient, 'id' | 'createdAt' | 'fileNumber' | 'consents'> & {
      fileNumber?: string;
      consents?: Patient['consents'];
    }
  ) => Promise<Patient>;
  addAppointment: (appointment: Omit<Appointment, 'id' | 'createdAt'>) => Promise<Appointment>;
  updateAppointmentStatus: (id: string, status: Appointment['status']) => void;
  updateAppointment: (id: string, data: Partial<Appointment>) => void;
  addLabOrder: (order: Omit<LabOrder, 'id'>) => Promise<LabOrder>;
  updateLabOrderStatus: (id: string, status: LabOrder['status']) => void;
  addToWaitlist: (item: Omit<WaitlistItem, 'id' | 'createdAt' | 'status'>) => Promise<WaitlistItem>;
  updateWaitlistStatus: (id: string, status: WaitlistItem['status']) => void;
  updatePatientToothState: (patientId: string, toothState: any) => void;
  addImplantCase: (implant: Omit<ImplantLifecycle, 'id'>) => Promise<ImplantLifecycle>;
  updateImplantStage: (id: string, stage: ImplantLifecycle['stage']) => void;
  addFinanceTransaction: (transaction: Omit<FinanceTransaction, 'id' | 'createdAt'>) => Promise<FinanceTransaction>;
  // Cheques (Clearing & Guarantee)
  addCheque: (cheque: Omit<ChequeRecord, 'id' | 'createdAt'>) => Promise<ChequeRecord>;
  updateChequeStatus: (id: string, status: ChequeStatus) => Promise<void>;
  updateChequeReminder: (id: string, reminderDaysBefore: number, reminderEnabled: boolean) => void;
  // Installments
  addInstallmentPlan: (input: AddInstallmentPlanInput) => Promise<InstallmentPlan>;
  payInstallmentItem: (
    planId: string,
    itemId: string,
    method: 'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE'
  ) => Promise<void>;
  updateInstallmentReminder: (planId: string, reminderDaysBefore: number) => void;
  // Doctor Production Share (Independent of patient debt)
  addDoctorProfile: (doctor: Omit<DoctorProfile, 'id'>) => Promise<DoctorProfile>;
  updateDoctorProfile: (id: string, updates: Partial<DoctorProfile>) => void;
  addTreatmentRecord: (
    record: Omit<TreatmentRecord, 'id' | 'calculatedDoctorShare' | 'createdAt'>,
    alsoAddPatientDebt?: boolean
  ) => Promise<TreatmentRecord>;
  addDoctorPayout: (payout: Omit<DoctorPayout, 'id' | 'createdAt'>) => Promise<DoctorPayout>;
  // Real Connected Reminders
  updateReminderSettings: (updates: Partial<ReminderSettings>) => void;
  addCustomReminder: (reminder: Omit<CustomReminder, 'id' | 'createdAt' | 'isDone'>) => Promise<CustomReminder>;
  toggleCustomReminderDone: (id: string) => void;
  deleteCustomReminder: (id: string) => void;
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
    calculatedDoctorShare: 5500000, // (14,000,000 - 3,000,000) / 2
    notes: 'بیمار هنوز ۸ میلیون بدهکار به مطب است، اما سهم ۵۰٪ پزشک کامل ثبت شده است.',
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
    calculatedDoctorShare: 2700000, // 45% of 6,000,000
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
    dueDate: new Date(now + 2 * DAY_MS).toISOString(), // 2 days from now -> triggers reminder!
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
    dueDate: new Date(now).toISOString(), // Due TODAY -> urgent reminder!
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
      {
        id: 'INST-1-1',
        index: 1,
        amount: 3000000,
        dueDate: new Date(now - 2 * DAY_MS).toISOString(), // 2 days overdue!
        status: 'OVERDUE',
        reminderDaysBefore: 3,
      },
      {
        id: 'INST-1-2',
        index: 2,
        amount: 3000000,
        dueDate: new Date(now + 28 * DAY_MS).toISOString(),
        status: 'PENDING',
        reminderDaysBefore: 3,
      },
      {
        id: 'INST-1-3',
        index: 3,
        amount: 3000000,
        dueDate: new Date(now + 58 * DAY_MS).toISOString(),
        status: 'PENDING',
        reminderDaysBefore: 3,
      },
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
      {
        id: 'INST-2-1',
        index: 1,
        amount: 2000000,
        dueDate: new Date(now + 1 * DAY_MS).toISOString(), // Tomorrow -> reminder!
        status: 'PENDING',
        reminderDaysBefore: 3,
      },
      {
        id: 'INST-2-2',
        index: 2,
        amount: 2000000,
        dueDate: new Date(now + 31 * DAY_MS).toISOString(),
        status: 'PENDING',
        reminderDaysBefore: 3,
      },
    ],
  },
];

const defaultDoctorPayouts: DoctorPayout[] = [
  {
    id: 'PAYOUT-1',
    doctorId: 'doc-mina',
    amount: 2000000,
    date: new Date(now - 1 * DAY_MS).toISOString(),
    method: 'TRANSFER',
    notes: 'علی‌الحساب کارکرد هفته جاری',
    createdAt: new Date(now - 1 * DAY_MS).toISOString(),
  },
];

const defaultReminderSettings: ReminderSettings = {
  chequeDaysBefore: 3,
  installmentDaysBefore: 3,
  guaranteeReviewDaysBefore: 5,
  appointmentHoursBefore: 2,
  browserNotificationsEnabled: false,
};

const defaultCustomReminders: CustomReminder[] = [
  {
    id: 'REM-1',
    title: 'پیگیری واریز قسط معوقه مریم احمدی',
    description: 'تماس جهت هماهنگی پرداخت قسط اول روکش',
    dueDate: new Date(now).toISOString(),
    category: 'INSTALLMENT',
    patientId: '2',
    daysBefore: 2,
    priority: 'HIGH',
    isDone: false,
    createdAt: new Date(now - DAY_MS).toISOString(),
  },
];

const defaultState: AppState = {
  currentUser: null,
  patients: [
    {
      id: '1',
      fileNumber: 'MD-1000',
      firstName: 'علی',
      lastName: 'رضایی',
      mobile: '09121111111',
      createdAt: new Date().toISOString(),
    },
    {
      id: '2',
      fileNumber: 'MD-1001',
      firstName: 'مریم',
      lastName: 'احمدی',
      mobile: '09122222222',
      createdAt: new Date().toISOString(),
    },
    {
      id: '3',
      fileNumber: 'MD-1002',
      firstName: 'سارا',
      lastName: 'کاظمی',
      mobile: '09123333333',
      createdAt: new Date().toISOString(),
    },
  ],
  appointments: [
    {
      id: '101',
      patientId: '1',
      doctorId: 'doc-mehdi',
      unitId: 'BLUE',
      date: new Date(new Date().setHours(10, 0, 0, 0)).toISOString(),
      durationMinutes: 30,
      status: 'BOOKED',
      type: 'ویزیت عمومی',
      createdAt: new Date().toISOString(),
    },
    {
      id: '102',
      patientId: '2',
      doctorId: 'doc-mina',
      unitId: 'YELLOW',
      date: new Date(new Date().setHours(11, 30, 0, 0)).toISOString(),
      durationMinutes: 45,
      status: 'CONFIRMED',
      type: 'عصب‌کشی',
      createdAt: new Date().toISOString(),
    },
    {
      id: '103',
      patientId: '3',
      doctorId: 'doc-mehdi',
      unitId: 'PURPLE',
      date: new Date(new Date().setHours(14, 0, 0, 0)).toISOString(),
      durationMinutes: 60,
      status: 'BOOKED',
      type: 'قالب‌گیری ایمپلنت',
      createdAt: new Date().toISOString(),
    },
  ],
  labOrders: [
    {
      id: 'L1',
      patientId: '1',
      doctorId: 'doc-mehdi',
      labName: 'لابراتوار نجداکی (Najdaki)',
      type: 'FIXED',
      sentDate: new Date().toISOString(),
      expectedDate: new Date(now + 5 * DAY_MS).toISOString(),
      cost: 4000000,
      status: 'SENT',
    },
    {
      id: 'L2',
      patientId: '2',
      doctorId: 'doc-mina',
      labName: 'لابراتوار هژبری (Hezbari)',
      type: 'REMOVABLE',
      sentDate: new Date(now - 3 * DAY_MS).toISOString(),
      expectedDate: new Date(now - 1 * DAY_MS).toISOString(),
      cost: 3000000,
      status: 'DELAYED',
    },
  ],
  implantCases: [
    {
      id: 'IMP1',
      patientId: '1',
      toothNumber: 'UR6',
      brand: 'Straumann',
      model: 'BLX 4.5 x 10mm',
      stage: 'HEALING',
      nextStageDate: new Date(now + 60 * DAY_MS).toISOString(),
    },
    {
      id: 'IMP2',
      patientId: '2',
      toothNumber: 'LL6',
      brand: 'Dio',
      model: 'UF II 4.0 x 11.5mm',
      stage: 'SURGERY',
    },
  ],
  financeTransactions: [
    {
      id: 'F1',
      patientId: '1',
      treatmentId: 'TR-1',
      doctorId: 'doc-mehdi',
      description: 'پیش‌پرداخت جراحی فیکسچر ایمپلنت',
      amount: 15000000,
      type: 'PAYMENT',
      method: 'CARD',
      status: 'COMPLETED',
      date: new Date(now - 5 * DAY_MS).toISOString(),
    },
    {
      id: 'F2',
      patientId: '2',
      treatmentId: 'TR-2',
      doctorId: 'doc-mina',
      description: 'پیش‌پرداخت روکش زیرکونیا و ترمیم',
      amount: 5000000,
      type: 'PAYMENT',
      method: 'CARD',
      status: 'COMPLETED',
      date: new Date(now - 3 * DAY_MS).toISOString(),
    },
    {
      id: 'F3',
      patientId: '3',
      treatmentId: 'TR-3',
      doctorId: 'doc-sara',
      description: 'پیش‌پرداخت عصب‌کشی سه‌کاناله',
      amount: 2000000,
      type: 'PAYMENT',
      method: 'TRANSFER',
      status: 'COMPLETED',
      date: new Date(now - 1 * DAY_MS).toISOString(),
    },
  ],
  waitlist: [
    {
      id: 'W1',
      patientId: '3',
      urgency: 'HIGH',
      preferredDays: 'پنجشنبه و جمعه',
      notes: 'درد شدید دندان',
      createdAt: new Date().toISOString(),
      status: 'WAITING',
    },
  ],
  doctors: defaultDoctors,
  treatmentRecords: defaultTreatmentRecords,
  doctorPayouts: defaultDoctorPayouts,
  cheques: defaultCheques,
  installmentPlans: defaultInstallmentPlans,
  reminderSettings: defaultReminderSettings,
  customReminders: defaultCustomReminders,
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
        };
      } catch (e) {
        console.error('Failed to parse state', e);
      }
    }
    return defaultState;
  });

  useEffect(() => {
    localStorage.setItem('minadent_state', JSON.stringify(state));
    if (state.theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, [state]);

  const setTheme = (theme: 'light' | 'dark') => {
    setState((prev) => ({ ...prev, theme }));
  };

  const login = async (_phone: string, _code: string) => {
    setState((prev) => ({
      ...prev,
      isAuthenticated: true,
      currentUser: {
        id: 'doc-mehdi',
        name: 'دکتر مهدی امیری',
        role: 'MANAGER',
      },
    }));
  };

  const logout = () => {
    setState((prev) => ({ ...prev, isAuthenticated: false, currentUser: null }));
  };

  const addPatient = async (
    patientData: Omit<Patient, 'id' | 'createdAt' | 'fileNumber' | 'consents'> & {
      fileNumber?: string;
      consents?: Patient['consents'];
    }
  ) => {
    let nextFileNumber = patientData.fileNumber;

    if (!nextFileNumber) {
      let maxNum = 1000;
      state.patients.forEach((p) => {
        if (p.fileNumber) {
          const num = parseInt(p.fileNumber.replace(/\D/g, ''), 10);
          if (!isNaN(num) && num > maxNum) maxNum = num;
        }
      });
      nextFileNumber = `MD-${maxNum + 1}`;
    }

    const newPatient: Patient = {
      ...patientData,
      id: uuidv4(),
      fileNumber: nextFileNumber,
      createdAt: new Date().toISOString(),
    };

    await syncDocToFirestore('patients', newPatient.id, newPatient);

    setState((prev) => ({
      ...prev,
      patients: [...prev.patients, newPatient],
    }));
    return newPatient;
  };

  const addAppointment = async (apptData: Omit<Appointment, 'id' | 'createdAt'>) => {
    const newAppt: Appointment = {
      ...apptData,
      id: uuidv4(),
      createdAt: new Date().toISOString(),
    };

    await syncDocToFirestore('appointments', newAppt.id, newAppt);

    setState((prev) => ({
      ...prev,
      appointments: [...prev.appointments, newAppt],
    }));
    return newAppt;
  };

  const updateAppointmentStatus = (id: string, status: Appointment['status']) => {
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((app) => (app.id === id ? { ...app, status } : app)),
    }));
    syncDocToFirestore('appointments', id, { status }, true);
  };

  const updateAppointment = (id: string, data: Partial<Appointment>) => {
    setState((prev) => ({
      ...prev,
      appointments: prev.appointments.map((app) => (app.id === id ? { ...app, ...data } : app)),
    }));
    syncDocToFirestore('appointments', id, data, true);
  };

  const addLabOrder = async (order: Omit<LabOrder, 'id'>) => {
    const newOrder: LabOrder = {
      ...order,
      id: uuidv4(),
    };
    setState((prev) => ({
      ...prev,
      labOrders: [...prev.labOrders, newOrder],
    }));
    return newOrder;
  };

  const updateLabOrderStatus = (id: string, status: LabOrder['status']) => {
    setState((prev) => ({
      ...prev,
      labOrders: prev.labOrders.map((order) =>
        order.id === id
          ? { ...order, status, ...(status === 'RECEIVED' ? { receivedDate: new Date().toISOString() } : {}) }
          : order
      ),
    }));
  };

  const addToWaitlist = async (item: Omit<WaitlistItem, 'id' | 'createdAt' | 'status'>) => {
    const newItem: WaitlistItem = {
      ...item,
      id: uuidv4(),
      createdAt: new Date().toISOString(),
      status: 'WAITING',
    };
    setState((prev) => ({
      ...prev,
      waitlist: [...prev.waitlist, newItem],
    }));
    return newItem;
  };

  const updateWaitlistStatus = (id: string, status: WaitlistItem['status']) => {
    setState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.map((w) => (w.id === id ? { ...w, status } : w)),
    }));
  };

  const updatePatientToothState = (patientId: string, toothState: any) => {
    setState((prev) => ({
      ...prev,
      patients: prev.patients.map((p) => {
        if (p.id === patientId) {
          const existingStates = p.toothStates || [];
          const existingIndex = existingStates.findIndex((ts) => ts.toothNumber === toothState.toothNumber);

          let newToothStates;
          if (existingIndex >= 0) {
            newToothStates = [...existingStates];
            newToothStates[existingIndex] = toothState;
          } else {
            newToothStates = [...existingStates, toothState];
          }

          return { ...p, toothStates: newToothStates };
        }
        return p;
      }),
    }));
  };

  const addImplantCase = async (implant: Omit<ImplantLifecycle, 'id'>) => {
    const newImplant: ImplantLifecycle = {
      ...implant,
      id: uuidv4(),
    };
    setState((prev) => ({
      ...prev,
      implantCases: [...prev.implantCases, newImplant],
    }));
    return newImplant;
  };

  const updateImplantStage = (id: string, stage: ImplantLifecycle['stage']) => {
    setState((prev) => ({
      ...prev,
      implantCases: prev.implantCases.map((i) => (i.id === id ? { ...i, stage } : i)),
    }));
  };

  const addFinanceTransaction = async (transaction: Omit<FinanceTransaction, 'id' | 'createdAt'>) => {
    const newTransaction: FinanceTransaction = {
      ...transaction,
      id: uuidv4(),
      date: transaction.date || new Date().toISOString(),
      status: transaction.status || 'COMPLETED',
    };

    await syncDocToFirestore('financeTransactions', newTransaction.id, newTransaction);

    setState((prev) => ({
      ...prev,
      financeTransactions: [newTransaction, ...(prev.financeTransactions || [])],
    }));
    return newTransaction;
  };

  // ================= CHEQUES (CLEARING & GUARANTEE) =================
  const addCheque = async (chequeData: Omit<ChequeRecord, 'id' | 'createdAt'>) => {
    const newCheque: ChequeRecord = {
      ...chequeData,
      id: uuidv4(),
      createdAt: new Date().toISOString(),
    };

    await syncDocToFirestore('cheques', newCheque.id, newCheque);

    setState((prev) => ({
      ...prev,
      cheques: [newCheque, ...prev.cheques],
    }));

    // If a clearing cheque is registered directly as CLEARED, record payment immediately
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
      });
    }

    return newCheque;
  };

  const updateChequeStatus = async (id: string, status: ChequeStatus) => {
    const target = state.cheques.find((c) => c.id === id);
    if (!target) return;

    const clearedDate = status === 'CLEARED' ? new Date().toISOString() : target.clearedDate;
    const updated: ChequeRecord = { ...target, status, clearedDate };

    setState((prev) => ({
      ...prev,
      cheques: prev.cheques.map((c) => (c.id === id ? updated : c)),
    }));
    await syncDocToFirestore('cheques', id, { status, clearedDate }, true);

    // When a CLEARING cheque transitions to CLEARED (and wasn't already cleared), log clinic cash receipt!
    // Guarantee cheques NEVER create clinic cash receipts automatically unless manually settled.
    if (target.chequeKind === 'CLEARING' && status === 'CLEARED' && target.status !== 'CLEARED') {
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
      });
    }
  };

  const updateChequeReminder = (id: string, reminderDaysBefore: number, reminderEnabled: boolean) => {
    setState((prev) => ({
      ...prev,
      cheques: prev.cheques.map((c) =>
        c.id === id ? { ...c, reminderDaysBefore, reminderEnabled } : c
      ),
    }));
    syncDocToFirestore('cheques', id, { reminderDaysBefore, reminderEnabled }, true);
  };

  // ================= INSTALLMENT PLANS =================
  const addInstallmentPlan = async (input: AddInstallmentPlanInput) => {
    const planId = uuidv4();
    const remainingPrincipal = Math.max(0, input.totalAmount - input.downPayment);
    const count = Math.max(1, input.installmentCount);
    const baseAmount = Math.floor(remainingPrincipal / count);
    const remainder = remainingPrincipal - baseAmount * count;

    const startDateObj = new Date(input.startDate);
    const items: InstallmentItem[] = Array.from({ length: count }).map((_, idx) => {
      const due = addDays(startDateObj, idx * input.intervalDays);
      return {
        id: uuidv4(),
        index: idx + 1,
        amount: idx === count - 1 ? baseAmount + remainder : baseAmount,
        dueDate: due.toISOString(),
        status: 'PENDING',
        reminderDaysBefore: input.reminderDaysBefore,
      };
    });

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
        reminderDaysBefore: state.reminderSettings.guaranteeReviewDaysBefore,
        reminderEnabled: true,
        notes: input.guaranteeCheque.notes || `چک ضمانت طرح اقساط: ${input.title}`,
      });
      guaranteeChequeId = createdGuarantee.id;
    }

    const newPlan: InstallmentPlan = {
      id: planId,
      patientId: input.patientId,
      title: input.title,
      totalAmount: input.totalAmount,
      downPayment: input.downPayment,
      remainingPrincipal,
      installmentCount: count,
      intervalDays: input.intervalDays,
      startDate: input.startDate,
      reminderDaysBefore: input.reminderDaysBefore,
      guaranteeChequeId,
      items,
      status: remainingPrincipal === 0 ? 'COMPLETED' : 'ACTIVE',
      notes: input.notes,
      createdAt: new Date().toISOString(),
    };

    await syncDocToFirestore('installmentPlans', newPlan.id, newPlan);

    setState((prev) => ({
      ...prev,
      installmentPlans: [newPlan, ...prev.installmentPlans],
    }));

    // Record down payment immediately if > 0
    if (input.downPayment > 0) {
      await addFinanceTransaction({
        patientId: input.patientId,
        installmentPlanId: planId,
        description: `پیش‌پرداخت طرح اقساط: ${input.title}`,
        amount: input.downPayment,
        type: 'PAYMENT',
        method: input.downPaymentMethod || 'CARD',
        date: new Date().toISOString(),
        status: 'COMPLETED',
      });
    }

    return newPlan;
  };

  const payInstallmentItem = async (
    planId: string,
    itemId: string,
    method: 'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE'
  ) => {
    const plan = state.installmentPlans.find((p) => p.id === planId);
    if (!plan) return;
    const item = plan.items.find((i) => i.id === itemId);
    if (!item || item.status === 'PAID') return;

    const paidDate = new Date().toISOString();
    const updatedItems: InstallmentItem[] = plan.items.map((i) =>
      i.id === itemId ? { ...i, status: 'PAID', paidDate, paidMethod: method } : i
    );
    const allPaid = updatedItems.every((i) => i.status === 'PAID');
    const updatedPlan: InstallmentPlan = {
      ...plan,
      items: updatedItems,
      status: allPaid ? 'COMPLETED' : 'ACTIVE',
    };

    setState((prev) => ({
      ...prev,
      installmentPlans: prev.installmentPlans.map((p) => (p.id === planId ? updatedPlan : p)),
    }));
    await syncDocToFirestore('installmentPlans', planId, updatedPlan);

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
    });
  };

  const updateInstallmentReminder = (planId: string, reminderDaysBefore: number) => {
    const plan = state.installmentPlans.find((p) => p.id === planId);
    if (!plan) return;
    const updatedPlan: InstallmentPlan = {
      ...plan,
      reminderDaysBefore,
      items: plan.items.map((i) => ({ ...i, reminderDaysBefore })),
    };
    setState((prev) => ({
      ...prev,
      installmentPlans: prev.installmentPlans.map((p) => (p.id === planId ? updatedPlan : p)),
    }));
    syncDocToFirestore('installmentPlans', planId, updatedPlan);
  };

  // ================= DOCTOR PRODUCTION SHARE =================
  const addDoctorProfile = async (doctorData: Omit<DoctorProfile, 'id'>) => {
    const newDoctor: DoctorProfile = {
      ...doctorData,
      id: `doc-${uuidv4().slice(0, 8)}`,
    };
    await syncDocToFirestore('doctors', newDoctor.id, newDoctor);
    setState((prev) => ({
      ...prev,
      doctors: [...prev.doctors, newDoctor],
    }));
    return newDoctor;
  };

  const updateDoctorProfile = (id: string, updates: Partial<DoctorProfile>) => {
    setState((prev) => {
      const updatedDoctors = prev.doctors.map((d) => (d.id === id ? { ...d, ...updates } : d));
      const updatedDoc = updatedDoctors.find((d) => d.id === id);

      // Recompute production share for this doctor's treatment records so rule changes apply accurately
      const updatedRecords = updatedDoc
        ? prev.treatmentRecords.map((tr) => {
            if (tr.doctorId !== id) return tr;
            return {
              ...tr,
              calculatedDoctorShare: calculateDoctorShare(
                tr.fee,
                tr.labCost,
                updatedDoc,
                tr.overrideShareModel,
                tr.fixedDoctorFee
              ),
            };
          })
        : prev.treatmentRecords;

      if (updatedDoc) {
        syncDocToFirestore('doctors', id, updatedDoc, true);
      }

      return {
        ...prev,
        doctors: updatedDoctors,
        treatmentRecords: updatedRecords,
      };
    });
  };

  const addTreatmentRecord = async (
    recordData: Omit<TreatmentRecord, 'id' | 'calculatedDoctorShare' | 'createdAt'>,
    alsoAddPatientDebt = false
  ) => {
    const doctor =
      state.doctors.find((d) => d.id === recordData.doctorId) || state.doctors[0];

    const calculatedDoctorShare = calculateDoctorShare(
      recordData.fee,
      recordData.labCost,
      doctor,
      recordData.overrideShareModel,
      recordData.fixedDoctorFee
    );

    const newRecord: TreatmentRecord = {
      ...recordData,
      id: uuidv4(),
      calculatedDoctorShare,
      createdAt: new Date().toISOString(),
    };

    await syncDocToFirestore('treatmentRecords', newRecord.id, newRecord);

    setState((prev) => ({
      ...prev,
      treatmentRecords: [newRecord, ...prev.treatmentRecords],
    }));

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
      });
    }

    return newRecord;
  };

  const addDoctorPayout = async (payoutData: Omit<DoctorPayout, 'id' | 'createdAt'>) => {
    const newPayout: DoctorPayout = {
      ...payoutData,
      id: uuidv4(),
      createdAt: new Date().toISOString(),
    };
    await syncDocToFirestore('doctorPayouts', newPayout.id, newPayout);
    setState((prev) => ({
      ...prev,
      doctorPayouts: [newPayout, ...prev.doctorPayouts],
    }));
    return newPayout;
  };

  // ================= REAL REMINDERS =================
  const updateReminderSettings = (updates: Partial<ReminderSettings>) => {
    setState((prev) => ({
      ...prev,
      reminderSettings: { ...prev.reminderSettings, ...updates },
    }));
  };

  const addCustomReminder = async (
    remData: Omit<CustomReminder, 'id' | 'createdAt' | 'isDone'>
  ) => {
    const newRem: CustomReminder = {
      ...remData,
      id: uuidv4(),
      isDone: false,
      createdAt: new Date().toISOString(),
    };
    await syncDocToFirestore('reminders', newRem.id, newRem);
    setState((prev) => ({
      ...prev,
      customReminders: [newRem, ...prev.customReminders],
    }));
    return newRem;
  };

  const toggleCustomReminderDone = (id: string) => {
    const target = state.customReminders.find((r) => r.id === id);
    if (!target) return;
    const isDone = !target.isDone;
    setState((prev) => ({
      ...prev,
      customReminders: prev.customReminders.map((r) => (r.id === id ? { ...r, isDone } : r)),
    }));
    syncDocToFirestore('reminders', id, { isDone }, true);
  };

  const deleteCustomReminder = (id: string) => {
    setState((prev) => ({
      ...prev,
      customReminders: prev.customReminders.filter((r) => r.id !== id),
    }));
    deleteDocFromFirestore('reminders', id);
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        login,
        logout,
        setTheme,
        addPatient,
        addAppointment,
        updateAppointmentStatus,
        updateAppointment,
        addLabOrder,
        updateLabOrderStatus,
        addToWaitlist,
        updateWaitlistStatus,
        updatePatientToothState,
        addImplantCase,
        updateImplantStage,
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
        addCustomReminder,
        toggleCustomReminderDone,
        deleteCustomReminder,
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

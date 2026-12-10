export type Role = 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ACCOUNTANT' | 'LAB' | 'INVENTORY';

export interface User {
  id: string;
  name: string;
  role: Role;
  avatar?: string;
}

export type PatientJourneyStatus = 
  | 'BOOKED' 
  | 'CONFIRMED' 
  | 'CANCELLED' 
  | 'NO_SHOW' 
  | 'ARRIVED' // Reception
  | 'IN_UNIT' // In treatment chair
  | 'CONSULTATION_ONLY' // Only visited
  | 'TREATED' // Received treatment, ready for billing
  | 'PENDING_PAYMENT' // At cashier
  | 'COMPLETED'; // Settled and archived for the day

export interface Patient {
  id: string;
  fileNumber: string;
  nationalId?: string;
  fatherName?: string;
  firstName: string;
  lastName: string;
  mobile: string;
  birthDate?: string; // ISO
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  medicalHistory?: string;
  allergies?: string;
  diabetic?: boolean;
  bloodPressure?: boolean;
  bloodType?: string;
  bmi?: number;
  notes?: string;
  consents?: { type: string; date: string; signatureValid: boolean }[];
  toothStates?: ToothState[];
  createdAt: string;
}

export interface WaitlistItem {
  id: string;
  patientId?: string;
  tempPatient?: { firstName: string; lastName: string; mobile: string };
  urgency: 'HIGH' | 'MEDIUM' | 'LOW';
  preferredDays: string;
  notes?: string;
  createdAt: string;
  status: 'WAITING' | 'SCHEDULED' | 'CANCELLED';
}

export interface Appointment {
  id: string;
  patientId?: string; // Optional if new patient before profile creation
  tempPatient?: { firstName: string; lastName: string; mobile: string }; // For quick book
  doctorId: string;
  unitId: string; // 'BLUE' | 'YELLOW' | 'PURPLE'
  date: string; // ISO string
  durationMinutes: number;
  status: PatientJourneyStatus;
  type: string; // 'VISIT' | 'IMPLANT_CONSULT' | 'RESTORATION' | etc
  notes?: string;
  createdAt: string;
}

// Tooth numbering: ISO/FDI (11-18, 21-28, 31-38, 41-48) or Palmer
export interface ToothState {
  toothNumber: string; // e.g., '11', 'UL1'
  status: 'HEALTHY' | 'DECAYED' | 'ROOT_CANAL' | 'CROWN' | 'IMPLANT' | 'EXTRACTED' | 'MISSING';
  surfaces: {
    mesial: boolean;
    distal: boolean;
    occlusal: boolean;
    buccal: boolean;
    lingual: boolean;
  };
}

export interface ImplantLifecycle {
  id: string;
  patientId: string;
  toothNumber: string;
  brand: string;
  model?: string;
  stage: 'SURGERY' | 'HEALING' | 'IMPRESSION' | 'ABUTMENT' | 'CROWN' | 'COMPLETED';
  nextStageDate?: string;
}

export interface LabOrder {
  id: string;
  patientId: string;
  doctorId: string;
  labName: string;
  type: 'FIXED' | 'REMOVABLE';
  sentDate: string;
  expectedDate: string;
  receivedDate?: string;
  cost?: number;
  status: 'SENT' | 'DELAYED' | 'RECEIVED' | 'QC' | 'REWORK' | 'DELIVERED';
}

export interface TreatmentSession {
  id: string;
  patientId: string;
  doctorId: string;
  appointmentId?: string;
  date: string;
  procedures: string[];
  totalCost: number;
  notes?: string;
}

export type DoctorShareModel = 'NET_AFTER_LAB_HALF' | 'PERCENTAGE' | 'FIXED_PER_PROCEDURE';

export interface DoctorProfile {
  id: string;
  name: string;
  specialty: string;
  isManager?: boolean;
  shareModel: DoctorShareModel;
  sharePercent: number; // e.g. 50 for half, 45 for 45%, 100 for owner
  deductLabCost: boolean; // Deduct lab cost before computing percentage
  defaultFixedFee?: number; // Default fixed fee when model is FIXED_PER_PROCEDURE
  mobile?: string;
  email?: string;
}

// Clinical production record: drives doctor share independently of patient debt/collection!
export interface TreatmentRecord {
  id: string;
  patientId: string;
  doctorId: string;
  toothNumber?: string;
  title: string;
  category: 'GENERAL' | 'RESTORATION' | 'ENDO' | 'IMPLANT' | 'PROSTHESIS' | 'SURGERY';
  date: string; // ISO
  fee: number; // Gross production fee (کارکرد)
  labCost: number; // Lab cost associated with this procedure
  discount?: number;
  overrideShareModel?: DoctorShareModel;
  fixedDoctorFee?: number;
  calculatedDoctorShare: number; // Doctor's earned share strictly from production
  notes?: string;
  createdAt: string;
}

export interface DoctorPayout {
  id: string;
  doctorId: string;
  amount: number;
  date: string; // ISO
  method: 'TRANSFER' | 'CASH' | 'CHEQUE';
  notes?: string;
  createdAt: string;
}

export type ChequeKind = 'CLEARING' | 'GUARANTEE';
export type ChequeStatus = 'PENDING' | 'CLEARED' | 'BOUNCED' | 'HELD' | 'RETURNED' | 'EXECUTED';

export interface ChequeRecord {
  id: string;
  patientId: string;
  chequeKind: ChequeKind; // CLEARING (چک پاس شونده) | GUARANTEE (چک ضمانت)
  sayadiNumber: string; // 16-digit Sayadi ID
  serialNumber?: string;
  bankName: string;
  issuerName: string;
  issuerMobile?: string;
  amount: number;
  issueDate: string; // ISO
  dueDate: string; // ISO (Maturity date for clearing, or review/expiry date for guarantee)
  status: ChequeStatus;
  linkedInstallmentPlanId?: string;
  reminderDaysBefore: number;
  reminderEnabled: boolean;
  clearedDate?: string;
  notes?: string;
  createdAt: string;
}

export interface InstallmentItem {
  id: string;
  index: number;
  amount: number;
  dueDate: string; // ISO
  status: 'PENDING' | 'PAID' | 'OVERDUE';
  paidDate?: string;
  paidMethod?: 'CASH' | 'CARD' | 'TRANSFER' | 'CHEQUE';
  reminderDaysBefore: number;
}

export interface InstallmentPlan {
  id: string;
  patientId: string;
  title: string;
  totalAmount: number;
  downPayment: number;
  remainingPrincipal: number;
  installmentCount: number;
  intervalDays: number;
  startDate: string; // ISO
  reminderDaysBefore: number;
  guaranteeChequeId?: string;
  items: InstallmentItem[];
  status: 'ACTIVE' | 'COMPLETED' | 'DEFAULTED';
  notes?: string;
  createdAt: string;
}

export interface ReminderSettings {
  chequeDaysBefore: number;
  installmentDaysBefore: number;
  guaranteeReviewDaysBefore: number;
  appointmentHoursBefore: number;
  browserNotificationsEnabled: boolean;
}

export interface CustomReminder {
  id: string;
  title: string;
  description?: string;
  dueDate: string; // ISO
  category: 'CHEQUE' | 'INSTALLMENT' | 'DEBT' | 'APPOINTMENT' | 'FOLLOW_UP' | 'OTHER';
  patientId?: string;
  daysBefore: number;
  priority: 'HIGH' | 'MEDIUM' | 'LOW';
  isDone: boolean;
  createdAt: string;
}

export interface FinanceTransaction {
  id: string;
  patientId: string;
  treatmentId?: string;
  doctorId?: string;
  chequeId?: string;
  installmentPlanId?: string;
  description?: string;
  amount: number;
  type: 'PAYMENT' | 'DEBT' | 'INSTALLMENT' | 'CHEQUE';
  method: 'CASH' | 'CARD' | 'TRANSFER' | 'INSURANCE' | 'CHEQUE';
  chequeDetails?: {
    issuerName: string;
    chequeNumber: string;
    dueDate: string;
    bankName?: string;
    chequeKind?: ChequeKind;
  };
  installmentDetails?: {
    totalInstallments: number;
    currentInstallment: number;
    dueDate: string;
  };
  date: string;
  status: 'COMPLETED' | 'PENDING' | 'OVERDUE';
}

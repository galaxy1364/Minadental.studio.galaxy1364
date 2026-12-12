export type Role = 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT' | 'ACCOUNTANT' | 'LAB' | 'INVENTORY';

export interface User {
  id: string;
  name: string;
  role: Role;
  email?: string;
  mobile?: string;
  avatar?: string;
}

export type PatientJourneyStatus =
  | 'BOOKED'
  | 'CONFIRMED'
  | 'CANCELLED'
  | 'NO_SHOW'
  | 'ARRIVED'
  | 'IN_UNIT'
  | 'CONSULTATION_ONLY'
  | 'TREATED'
  | 'PENDING_PAYMENT'
  | 'COMPLETED';

export interface TreatmentPlanItem {
  id: string;
  toothNumber?: string;
  title: string;
  category: 'GENERAL' | 'RESTORATION' | 'ENDO' | 'IMPLANT' | 'PROSTHESIS' | 'SURGERY';
  estimatedFee: number;
  doctorId?: string;
  status: 'PROPOSED' | 'APPROVED' | 'COMPLETED';
  createdAt: string;
  notes?: string;
}

export interface Patient {
  id: string;
  fileNumber: string;
  nationalId?: string;
  fatherName?: string;
  firstName: string;
  lastName: string;
  mobile: string;
  secondaryPhone?: string;
  address?: string;
  medications?: string;
  birthDate?: string;
  gender?: 'MALE' | 'FEMALE' | 'OTHER';
  medicalHistory?: string;
  allergies?: string;
  diabetic?: boolean;
  bloodPressure?: boolean;
  pregnantOrNursing?: boolean;
  anticoagulant?: boolean;
  cardiacProphylaxis?: boolean;
  infectiousRisk?: boolean;
  bisphosphonate?: boolean;
  bloodType?: string;
  bmi?: number;
  notes?: string;
  insuranceId?: string;
  basicInsuranceName?: string;
  insurancePolicyNumber?: string;
  insuranceReferralCode?: string;
  insuranceExpiryDate?: string;
  referralSource?: string;
  patientTags?: string[];
  treatmentPlans?: TreatmentPlanItem[];
  consents?: { type: string; date: string; signatureValid: boolean; signatureDataUrl?: string }[];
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
  patientId?: string;
  tempPatient?: {
    firstName: string;
    lastName: string;
    mobile: string;
    secondaryPhone?: string;
    nationalId?: string;
    address?: string;
    medications?: string;
    allergies?: string;
    notes?: string;
  };
  doctorId: string;
  unitId: string;
  date: string;
  durationMinutes: number;
  status: PatientJourneyStatus;
  type: string;
  notes?: string;
  smsReminderEnabled?: boolean;
  trackingCode?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface ToothState {
  toothNumber: string;
  status: 'HEALTHY' | 'DECAYED' | 'ROOT_CANAL' | 'CROWN' | 'IMPLANT' | 'EXTRACTED' | 'MISSING';
  surfaces: {
    mesial: boolean;
    distal: boolean;
    occlusal: boolean;
    buccal: boolean;
    lingual: boolean;
  };
  conditions?: string[];
  notes?: string;
}

export interface ImplantLifecycle {
  id: string;
  patientId: string;
  doctorId?: string;
  toothNumber: string;
  brand: string;
  model?: string;
  stage: 'SURGERY' | 'HEALING' | 'IMPRESSION' | 'ABUTMENT' | 'CROWN' | 'COMPLETED';
  surgeryDate?: string;
  nextStageDate?: string;
  complication?: string;
  notes?: string;
  trackingCode?: string;
  idempotencyKey?: string;
  createdAt?: string;
}

export interface LabOrder {
  id: string;
  patientId: string;
  doctorId: string;
  toothNumber?: string;
  labName: string;
  labPhone?: string;
  type: 'FIXED' | 'REMOVABLE';
  sentDate: string;
  expectedDate: string;
  receivedDate?: string;
  cost?: number;
  status: 'SENT' | 'DELAYED' | 'RECEIVED' | 'QC' | 'REWORK' | 'DELIVERED';
  notes?: string;
  trackingCode?: string;
  idempotencyKey?: string;
}

export interface LabDirectoryEntry {
  id: string;
  name: string;
  type: 'FIXED' | 'REMOVABLE' | 'BOTH';
  phone: string;
  address?: string;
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

export type DoctorShareModel =
  | 'NET_AFTER_LAB_HALF'
  | 'PERCENTAGE'
  | 'FIXED_PER_PROCEDURE'
  | 'CATEGORY_PERCENTAGE'
  | 'HYBRID_FIXED_PLUS_PERCENT'
  | 'TIERED_PROGRESSIVE';

export interface DoctorTierRule {
  upTo: number | null;
  percent: number;
}

export interface DoctorProfile {
  id: string;
  name: string;
  specialty: string;
  isManager?: boolean;
  shareModel: DoctorShareModel;
  sharePercent: number;
  deductLabCost: boolean;
  defaultFixedFee?: number;
  categoryRates?: Partial<Record<'GENERAL' | 'RESTORATION' | 'ENDO' | 'IMPLANT' | 'PROSTHESIS' | 'SURGERY', number>>;
  hybridBaseFee?: number;
  tieredRates?: DoctorTierRule[];
  mobile?: string;
  email?: string;
}

export interface TreatmentRecord {
  id: string;
  patientId: string;
  doctorId: string;
  toothNumber?: string;
  title: string;
  category: 'GENERAL' | 'RESTORATION' | 'ENDO' | 'IMPLANT' | 'PROSTHESIS' | 'SURGERY';
  date: string;
  fee: number;
  labCost: number;
  discount?: number;
  shareOnDiscountedFee?: boolean;
  overrideShareModel?: DoctorShareModel;
  fixedDoctorFee?: number;
  calculatedDoctorShare: number;
  notes?: string;
  trackingCode?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface DoctorPayout {
  id: string;
  doctorId: string;
  amount: number;
  date: string;
  method: 'TRANSFER' | 'CASH' | 'CHEQUE';
  notes?: string;
  trackingCode?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export type ChequeKind = 'CLEARING' | 'GUARANTEE';
export type ChequeStatus = 'PENDING' | 'CLEARED' | 'BOUNCED' | 'HELD' | 'RETURNED' | 'EXECUTED';

export interface ChequeRecord {
  id: string;
  patientId: string;
  chequeKind: ChequeKind;
  sayadiNumber: string;
  serialNumber?: string;
  bankName: string;
  issuerName: string;
  issuerMobile?: string;
  amount: number;
  issueDate: string;
  dueDate: string;
  status: ChequeStatus;
  linkedInstallmentPlanId?: string;
  reminderDaysBefore: number;
  reminderEnabled: boolean;
  clearedDate?: string;
  notes?: string;
  trackingCode?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface InstallmentItem {
  id: string;
  index: number;
  amount: number;
  dueDate: string;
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
  startDate: string;
  reminderDaysBefore: number;
  guaranteeChequeId?: string;
  items: InstallmentItem[];
  status: 'ACTIVE' | 'COMPLETED' | 'DEFAULTED';
  notes?: string;
  trackingCode?: string;
  idempotencyKey?: string;
  createdAt: string;
}

export interface ReminderSettings {
  chequeDaysBefore: number;
  installmentDaysBefore: number;
  guaranteeReviewDaysBefore: number;
  appointmentHoursBefore: number;
  browserNotificationsEnabled: boolean;
  labDaysBefore?: number;
  implantDaysBefore?: number;
  inventoryExpiryDaysBefore?: number;
  inventoryLowStockEnabled?: boolean;
  personalFinanceDaysBefore?: number;
  recallDays?: number;
  soundAndVibrateEnabled?: boolean;
  quietHoursEnabled?: boolean;
  quietStartHour?: number;
  quietEndHour?: number;
  digestEnabled?: boolean;
  snoozedUntilMap?: Record<string, string>;
}

export interface CustomReminder {
  id: string;
  title: string;
  description?: string;
  dueDate: string;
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
  trackingCode?: string;
  idempotencyKey?: string;
}

export interface ServiceTariff {
  id: string;
  title: string;
  category: 'GENERAL' | 'RESTORATION' | 'ENDO' | 'IMPLANT' | 'PROSTHESIS' | 'SURGERY';
  defaultFee: number;
  defaultLabCost: number;
  durationMinutes: number;
  active: boolean;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: string;
  barcode?: string;
  stock: number;
  minStock: number;
  unit: string;
  unitPrice: number;
  expiryDate?: string;
  supplier?: string;
  lastUpdated: string;
}

export interface StaffMember {
  id: string;
  name: string;
  role: Role;
  email: string;
  mobile: string;
  active: boolean;
  canEditPrices: boolean;
  canViewFinance: boolean;
  canManageStaff: boolean;
  createdAt: string;
}

export interface PersonalFinanceItem {
  id: string;
  kind: 'LOAN' | 'RENT' | 'DEBT' | 'RECEIVABLE';
  title: string;
  counterparty: string;
  totalAmount: number;
  remainingAmount: number;
  monthlyInstallment?: number;
  dueDate: string;
  status: 'ACTIVE' | 'PAID' | 'OVERDUE';
  notes?: string;
  createdAt: string;
}

export interface MarketingCampaign {
  id: string;
  title: string;
  audience: 'ALL' | 'DEBTORS' | 'IMPLANT_FOLLOWUP' | 'OVERDUE_INSTALLMENTS' | 'RECALL';
  channel: 'SMS' | 'WHATSAPP';
  messageTemplate: string;
  targetCount: number;
  sentAt?: string;
  status: 'DRAFT' | 'SENT';
  createdAt: string;
}

export interface InsuranceProvider {
  id: string;
  name: string;
  coveragePercent: number;
  annualCeiling: number;
  contractNumber?: string;
  contactPhone?: string;
  notes?: string;
  active: boolean;
}

export interface PatientImage {
  id: string;
  patientId: string;
  title: string;
  modality: 'OPG' | 'PA' | 'CBCT' | 'INTRAORAL' | 'DOCUMENT';
  toothNumber?: string;
  date: string;
  dataUrl: string;
  notes?: string;
}

export type DriveBackupMode = 'REALTIME_DEBOUNCED' | 'INTERVAL' | 'MANUAL';

export interface DriveBackupPolicy {
  enabled: boolean;
  mode: DriveBackupMode;
  debounceSeconds: number;
  intervalMinutes: number;
  folderName: string;
  immutableAppendOnly: true;
  preRestoreSafetySnapshot: boolean;
  retentionAuditVisible: boolean;
  includeAuditLogInSnapshot: boolean;
  notifyOnFailure: boolean;
  allowedManagerEmails: string[];
  lastUpdatedAt?: string;
  lastUpdatedBy?: string;
}

export interface DriveSnapshotMetadata {
  id: string;
  name: string;
  createdTime: string;
  sizeBytes: number;
  webViewLink?: string;
  checksum?: string;
  mode?: 'REALTIME' | 'SCHEDULED' | 'MANUAL' | 'PRE_RESTORE_SAFETY';
  actorEmail?: string;
  patientCount?: number;
  treatmentCount?: number;
  financeCount?: number;
  immutable?: boolean;
}

export type DriveAuditOutcome = 'SUCCESS' | 'DENIED' | 'ERROR';

export interface DriveAuditEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: Role;
  actorEmail?: string;
  action:
    | 'DRIVE_AUTH_CONNECT'
    | 'DRIVE_AUTH_DISCONNECT'
    | 'DRIVE_POLICY_UPDATE'
    | 'DRIVE_BACKUP_UPLOAD'
    | 'DRIVE_BACKUP_PRE_RESTORE_SAFETY'
    | 'DRIVE_BACKUP_RESTORE'
    | 'DRIVE_BACKUP_VERIFY'
    | 'DRIVE_RBAC_DENIED';
  targetId: string;
  checksum?: string;
  outcome: DriveAuditOutcome;
  details: string;
}

export interface DriveSyncStatus {
  connected: boolean;
  accountEmail: string | null;
  syncing: boolean;
  pendingOfflineSnapshot: boolean;
  lastBackupAt: string | null;
  lastBackupFileId: string | null;
  lastBackupFileName: string | null;
  lastChecksum: string | null;
  lastError: string | null;
}

export interface PreRestoreSafetySnapshot {
  id: string;
  createdAt: string;
  reason: string;
  checksum: string;
  payloadJson: string;
}


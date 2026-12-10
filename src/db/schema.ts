import { relations } from 'drizzle-orm';
import {
  bigint,
  boolean,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  role: text('role').notNull().default('STAFF'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const doctors = pgTable('doctors', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  specialty: text('specialty').notNull(),
  isManager: boolean('is_manager').notNull().default(false),
  shareModel: text('share_model').notNull(),
  sharePercent: integer('share_percent').notNull().default(50),
  deductLabCost: boolean('deduct_lab_cost').notNull().default(true),
  defaultFixedFee: bigint('default_fixed_fee', { mode: 'number' }).default(0),
  mobile: text('mobile'),
  email: text('email'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const patients = pgTable('patients', {
  id: text('id').primaryKey(),
  fileNumber: text('file_number').notNull().unique(),
  nationalId: text('national_id'),
  firstName: text('first_name').notNull(),
  lastName: text('last_name').notNull(),
  mobile: text('mobile').notNull(),
  medicalHistory: text('medical_history'),
  allergies: text('allergies'),
  notes: text('notes'),
  insuranceId: text('insurance_id'),
  toothStates: jsonb('tooth_states'),
  profileMetadata: jsonb('profile_metadata'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appointments = pgTable('appointments', {
  id: text('id').primaryKey(),
  patientId: text('patient_id').references(() => patients.id, { onDelete: 'set null' }),
  doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
  unitId: text('unit_id').notNull(),
  date: text('date').notNull(),
  durationMinutes: integer('duration_minutes').notNull().default(30),
  status: text('status').notNull(),
  type: text('type').notNull(),
  notes: text('notes'),
  tempPatient: jsonb('temp_patient'),
  trackingCode: text('tracking_code'),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const treatmentRecords = pgTable('treatment_records', {
  id: text('id').primaryKey(),
  patientId: text('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'cascade' }),
  doctorId: text('doctor_id')
    .notNull()
    .references(() => doctors.id, { onDelete: 'restrict' }),
  toothNumber: text('tooth_number'),
  title: text('title').notNull(),
  category: text('category').notNull(),
  date: text('date').notNull(),
  fee: bigint('fee', { mode: 'number' }).notNull(),
  labCost: bigint('lab_cost', { mode: 'number' }).notNull().default(0),
  discount: bigint('discount', { mode: 'number' }).default(0),
  overrideShareModel: text('override_share_model'),
  fixedDoctorFee: bigint('fixed_doctor_fee', { mode: 'number' }),
  calculatedDoctorShare: bigint('calculated_doctor_share', { mode: 'number' }).notNull(),
  notes: text('notes'),
  trackingCode: text('tracking_code'),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const doctorPayouts = pgTable('doctor_payouts', {
  id: text('id').primaryKey(),
  doctorId: text('doctor_id')
    .notNull()
    .references(() => doctors.id, { onDelete: 'restrict' }),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  date: text('date').notNull(),
  method: text('method').notNull(),
  notes: text('notes'),
  trackingCode: text('tracking_code'),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const installmentPlans = pgTable('installment_plans', {
  id: text('id').primaryKey(),
  patientId: text('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
  downPayment: bigint('down_payment', { mode: 'number' }).notNull().default(0),
  remainingPrincipal: bigint('remaining_principal', { mode: 'number' }).notNull(),
  installmentCount: integer('installment_count').notNull(),
  intervalDays: integer('interval_days').notNull().default(30),
  startDate: text('start_date').notNull(),
  reminderDaysBefore: integer('reminder_days_before').notNull().default(3),
  guaranteeChequeId: text('guarantee_cheque_id'),
  items: jsonb('items').notNull(),
  status: text('status').notNull().default('ACTIVE'),
  notes: text('notes'),
  trackingCode: text('tracking_code'),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const cheques = pgTable('cheques', {
  id: text('id').primaryKey(),
  patientId: text('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'cascade' }),
  chequeKind: text('cheque_kind').notNull(),
  sayadiNumber: text('sayadi_number').notNull(),
  serialNumber: text('serial_number'),
  bankName: text('bank_name').notNull(),
  issuerName: text('issuer_name').notNull(),
  issuerMobile: text('issuer_mobile'),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  issueDate: text('issue_date').notNull(),
  dueDate: text('due_date').notNull(),
  status: text('status').notNull(),
  linkedInstallmentPlanId: text('linked_installment_plan_id').references(() => installmentPlans.id, {
    onDelete: 'set null',
  }),
  reminderDaysBefore: integer('reminder_days_before').notNull().default(3),
  reminderEnabled: boolean('reminder_enabled').notNull().default(true),
  clearedDate: text('cleared_date'),
  notes: text('notes'),
  trackingCode: text('tracking_code'),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const financeTransactions = pgTable('finance_transactions', {
  id: text('id').primaryKey(),
  patientId: text('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'cascade' }),
  treatmentId: text('treatment_id').references(() => treatmentRecords.id, { onDelete: 'set null' }),
  doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
  chequeId: text('cheque_id').references(() => cheques.id, { onDelete: 'set null' }),
  installmentPlanId: text('installment_plan_id').references(() => installmentPlans.id, {
    onDelete: 'set null',
  }),
  description: text('description'),
  amount: bigint('amount', { mode: 'number' }).notNull(),
  type: text('type').notNull(),
  method: text('method').notNull(),
  date: text('date').notNull(),
  status: text('status').notNull(),
  trackingCode: text('tracking_code'),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const customReminders = pgTable('custom_reminders', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  description: text('description'),
  dueDate: text('due_date').notNull(),
  category: text('category').notNull(),
  patientId: text('patient_id').references(() => patients.id, { onDelete: 'set null' }),
  daysBefore: integer('days_before').notNull().default(2),
  priority: text('priority').notNull().default('MEDIUM'),
  isDone: boolean('is_done').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const labOrders = pgTable('lab_orders', {
  id: text('id').primaryKey(),
  patientId: text('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'cascade' }),
  doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
  toothNumber: text('tooth_number'),
  labName: text('lab_name').notNull(),
  labPhone: text('lab_phone'),
  type: text('type').notNull(),
  sentDate: text('sent_date').notNull(),
  expectedDate: text('expected_date').notNull(),
  receivedDate: text('received_date'),
  cost: bigint('cost', { mode: 'number' }).default(0),
  status: text('status').notNull().default('SENT'),
  notes: text('notes'),
  trackingCode: text('tracking_code'),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const implantCases = pgTable('implant_cases', {
  id: text('id').primaryKey(),
  patientId: text('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'cascade' }),
  doctorId: text('doctor_id').references(() => doctors.id, { onDelete: 'set null' }),
  toothNumber: text('tooth_number').notNull(),
  brand: text('brand').notNull(),
  model: text('model'),
  stage: text('stage').notNull().default('SURGERY'),
  surgeryDate: text('surgery_date'),
  nextStageDate: text('next_stage_date'),
  complication: text('complication'),
  notes: text('notes'),
  trackingCode: text('tracking_code'),
  idempotencyKey: text('idempotency_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const inventoryItems = pgTable('inventory_items', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  category: text('category').notNull(),
  barcode: text('barcode'),
  stock: integer('stock').notNull().default(0),
  minStock: integer('min_stock').notNull().default(5),
  unit: text('unit').notNull().default('عدد'),
  unitPrice: bigint('unit_price', { mode: 'number' }).notNull().default(0),
  expiryDate: text('expiry_date'),
  supplier: text('supplier'),
  lastUpdated: text('last_updated').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const services = pgTable('services', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  category: text('category').notNull(),
  defaultFee: bigint('default_fee', { mode: 'number' }).notNull(),
  defaultLabCost: bigint('default_lab_cost', { mode: 'number' }).notNull().default(0),
  durationMinutes: integer('duration_minutes').notNull().default(30),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const staffMembers = pgTable('staff_members', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  role: text('role').notNull(),
  email: text('email').notNull(),
  mobile: text('mobile').notNull(),
  active: boolean('active').notNull().default(true),
  canEditPrices: boolean('can_edit_prices').notNull().default(false),
  canViewFinance: boolean('can_view_finance').notNull().default(false),
  canManageStaff: boolean('can_manage_staff').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const personalFinance = pgTable('personal_finance', {
  id: text('id').primaryKey(),
  kind: text('kind').notNull(),
  title: text('title').notNull(),
  counterparty: text('counterparty').notNull(),
  totalAmount: bigint('total_amount', { mode: 'number' }).notNull(),
  remainingAmount: bigint('remaining_amount', { mode: 'number' }).notNull(),
  monthlyInstallment: bigint('monthly_installment', { mode: 'number' }).default(0),
  dueDate: text('due_date').notNull(),
  status: text('status').notNull().default('ACTIVE'),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const campaigns = pgTable('campaigns', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  audience: text('audience').notNull(),
  channel: text('channel').notNull(),
  messageTemplate: text('message_template').notNull(),
  targetCount: integer('target_count').notNull().default(0),
  sentAt: text('sent_at'),
  status: text('status').notNull().default('DRAFT'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const insurances = pgTable('insurances', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  coveragePercent: integer('coverage_percent').notNull().default(70),
  annualCeiling: bigint('annual_ceiling', { mode: 'number' }).notNull().default(0),
  contractNumber: text('contract_number'),
  contactPhone: text('contact_phone'),
  notes: text('notes'),
  active: boolean('active').notNull().default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const patientImages = pgTable('patient_images', {
  id: text('id').primaryKey(),
  patientId: text('patient_id')
    .notNull()
    .references(() => patients.id, { onDelete: 'cascade' }),
  title: text('title').notNull(),
  modality: text('modality').notNull(),
  toothNumber: text('tooth_number'),
  date: text('date').notNull(),
  dataUrl: text('data_url').notNull(),
  notes: text('notes'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

// Relations
export const doctorsRelations = relations(doctors, ({ many }) => ({
  treatmentRecords: many(treatmentRecords),
  payouts: many(doctorPayouts),
  appointments: many(appointments),
  labOrders: many(labOrders),
  implantCases: many(implantCases),
}));

export const patientsRelations = relations(patients, ({ many }) => ({
  appointments: many(appointments),
  treatmentRecords: many(treatmentRecords),
  cheques: many(cheques),
  installmentPlans: many(installmentPlans),
  financeTransactions: many(financeTransactions),
  customReminders: many(customReminders),
  labOrders: many(labOrders),
  implantCases: many(implantCases),
  patientImages: many(patientImages),
}));

export const treatmentRecordsRelations = relations(treatmentRecords, ({ one }) => ({
  patient: one(patients, { fields: [treatmentRecords.patientId], references: [patients.id] }),
  doctor: one(doctors, { fields: [treatmentRecords.doctorId], references: [doctors.id] }),
}));

export const chequesRelations = relations(cheques, ({ one }) => ({
  patient: one(patients, { fields: [cheques.patientId], references: [patients.id] }),
  installmentPlan: one(installmentPlans, {
    fields: [cheques.linkedInstallmentPlanId],
    references: [installmentPlans.id],
  }),
}));

export const installmentPlansRelations = relations(installmentPlans, ({ one }) => ({
  patient: one(patients, { fields: [installmentPlans.patientId], references: [patients.id] }),
}));

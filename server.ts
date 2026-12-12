import 'dotenv/config';
import express, { type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { generateClinicAiResponse } from './src/lib/gemini.ts';
import {
  deleteCustomReminderById,
  deleteInsuranceProviderById,
  deleteInventoryItemById,
  deletePatientById,
  deletePatientImageById,
  deletePersonalFinanceItemById,
  deleteServiceTariffById,
  deleteStaffMemberById,
  getClinicSnapshot,
  getOrCreateUser,
  upsertAppointment,
  upsertCampaign,
  upsertCheque,
  upsertCustomReminder,
  upsertDoctor,
  upsertDoctorPayout,
  upsertFinanceTransaction,
  upsertImplantCase,
  upsertInstallmentPlan,
  upsertInsuranceProvider,
  upsertInventoryItem,
  upsertLabOrder,
  upsertPatient,
  upsertPatientImage,
  upsertPersonalFinanceItem,
  upsertServiceTariff,
  upsertStaffMember,
  upsertTreatmentRecord,
} from './src/db/clinicQueries.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isNonEmptyString = (val: unknown, maxLen = 200): val is string =>
  typeof val === 'string' && val.trim().length > 0 && val.length <= maxLen;

const isNonNegativeNumber = (val: unknown): val is number =>
  typeof val === 'number' && Number.isFinite(val) && val >= 0;

function handleRouteError(res: Response, context: string, error: unknown) {
  console.error(`API error [${context}]:`, error);
  const message = error instanceof Error ? error.message : 'Internal server error';
  res.status(500).json({ error: message });
}

async function syncAuthenticatedUser(req: AuthRequest) {
  const uid = req.user!.uid;
  const email = req.user!.email ?? '';
  const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
  return getOrCreateUser(uid, email, name);
}

export type ClinicPermission =
  | 'EDIT_PRICES'
  | 'MANAGE_STAFF'
  | 'VIEW_FINANCE'
  | 'RECORD_TREATMENTS'
  | 'MANAGE_APPOINTMENTS';

export function hasClinicPermission(
  userRole: string,
  staffRecord: {
    role?: string;
    active?: boolean;
    canEditPrices?: boolean;
    canManageStaff?: boolean;
    canViewFinance?: boolean;
  } | null,
  permission: ClinicPermission
): boolean {
  if (userRole === 'ADMIN') return true;
  if (!staffRecord || staffRecord.active === false) return false;
  if (permission === 'EDIT_PRICES') return Boolean(staffRecord.canEditPrices);
  if (permission === 'MANAGE_STAFF') return Boolean(staffRecord.canManageStaff);
  if (permission === 'VIEW_FINANCE') return Boolean(staffRecord.canViewFinance);
  if (permission === 'RECORD_TREATMENTS') {
    return staffRecord.role === 'MANAGER' || staffRecord.role === 'DOCTOR';
  }
  if (permission === 'MANAGE_APPOINTMENTS') {
    return (
      staffRecord.role === 'MANAGER' ||
      staffRecord.role === 'DOCTOR' ||
      staffRecord.role === 'SECRETARY'
    );
  }
  return false;
}

async function ensurePermission(
  req: AuthRequest,
  res: Response,
  permission: ClinicPermission
): Promise<boolean> {
  const user = await syncAuthenticatedUser(req);
  if (user.role === 'ADMIN') return true;
  const snapshot = await getClinicSnapshot();
  const staffMatch =
    snapshot.staffMembers.find(
      (s) => s.email.toLowerCase() === (user.email || '').toLowerCase()
    ) || null;
  if (!hasClinicPermission(user.role, staffMatch, permission)) {
    res.status(403).json({
      error: 'دسترسی غیرمجاز: انجام این عملیات تنها برای مدیر یا کاربر دارای مجوز امکان‌پذیر است.',
    });
    return false;
  }
  return true;
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Protected Bootstrap Route: returns relational snapshot from Cloud SQL
  app.get('/api/clinic/bootstrap', requireAuth, async (req: AuthRequest, res) => {
    try {
      const user = await syncAuthenticatedUser(req);
      const snapshot = await getClinicSnapshot();
      res.json({ user, ...snapshot });
    } catch (error) {
      handleRouteError(res, 'bootstrap', error);
    }
  });

  // Protected Server-Side Gemini AI Assistant
  app.post('/api/ai/chat', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const b = req.body ?? {};
      if (!isNonEmptyString(b.prompt, 4000)) {
        res.status(400).json({ error: 'متن پیام معتبر نیست.' });
        return;
      }

      const ctx = b.context ?? {};
      const reply = await generateClinicAiResponse(b.prompt.trim(), {
        patientsCount: Number(ctx.patientsCount) || 0,
        todayAppointmentsCount: Number(ctx.todayAppointmentsCount) || 0,
        pendingChequesCount: Number(ctx.pendingChequesCount) || 0,
        pendingChequesAmount: Number(ctx.pendingChequesAmount) || 0,
        overdueInstallmentsCount: Number(ctx.overdueInstallmentsCount) || 0,
        delayedLabsCount: Number(ctx.delayedLabsCount) || 0,
        lowStockCount: Number(ctx.lowStockCount) || 0,
        totalRevenue: Number(ctx.totalRevenue) || 0,
        totalDoctorShare: Number(ctx.totalDoctorShare) || 0,
        activeDebtorsSummary:
          typeof ctx.activeDebtorsSummary === 'string' ? ctx.activeDebtorsSummary.slice(0, 1200) : '',
      });

      res.json({ reply });
    } catch (error) {
      handleRouteError(res, 'aiChat', error);
    }
  });

  // Patients
  app.put('/api/clinic/patients/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.firstName, 100) ||
        !isNonEmptyString(b.lastName, 100) ||
        !isNonEmptyString(b.mobile, 30) ||
        !isNonEmptyString(b.fileNumber, 50)
      ) {
        res.status(400).json({ error: 'Invalid patient payload' });
        return;
      }

      const profileMetadata = {
        secondaryPhone: typeof b.secondaryPhone === 'string' ? b.secondaryPhone : undefined,
        address: typeof b.address === 'string' ? b.address : undefined,
        medications: typeof b.medications === 'string' ? b.medications : undefined,
        birthDate: typeof b.birthDate === 'string' ? b.birthDate : undefined,
        fatherName: typeof b.fatherName === 'string' ? b.fatherName : undefined,
        gender: typeof b.gender === 'string' ? b.gender : undefined,
        bloodType: typeof b.bloodType === 'string' ? b.bloodType : undefined,
        diabetic: typeof b.diabetic === 'boolean' ? b.diabetic : undefined,
        bloodPressure: typeof b.bloodPressure === 'boolean' ? b.bloodPressure : undefined,
        pregnantOrNursing: typeof b.pregnantOrNursing === 'boolean' ? b.pregnantOrNursing : undefined,
        anticoagulant: typeof b.anticoagulant === 'boolean' ? b.anticoagulant : undefined,
        cardiacProphylaxis: typeof b.cardiacProphylaxis === 'boolean' ? b.cardiacProphylaxis : undefined,
        infectiousRisk: typeof b.infectiousRisk === 'boolean' ? b.infectiousRisk : undefined,
        bisphosphonate: typeof b.bisphosphonate === 'boolean' ? b.bisphosphonate : undefined,
        basicInsuranceName: typeof b.basicInsuranceName === 'string' ? b.basicInsuranceName : undefined,
        insurancePolicyNumber: typeof b.insurancePolicyNumber === 'string' ? b.insurancePolicyNumber : undefined,
        insuranceReferralCode: typeof b.insuranceReferralCode === 'string' ? b.insuranceReferralCode : undefined,
        insuranceExpiryDate: typeof b.insuranceExpiryDate === 'string' ? b.insuranceExpiryDate : undefined,
        referralSource: typeof b.referralSource === 'string' ? b.referralSource : undefined,
        patientTags: Array.isArray(b.patientTags) ? b.patientTags : undefined,
        treatmentPlans: Array.isArray(b.treatmentPlans) ? b.treatmentPlans : undefined,
        consents: Array.isArray(b.consents) ? b.consents : undefined,
      };

      const saved = await upsertPatient({
        id,
        fileNumber: b.fileNumber,
        nationalId: typeof b.nationalId === 'string' ? b.nationalId : null,
        firstName: b.firstName,
        lastName: b.lastName,
        mobile: b.mobile,
        medicalHistory: typeof b.medicalHistory === 'string' ? b.medicalHistory : null,
        allergies: typeof b.allergies === 'string' ? b.allergies : null,
        notes: typeof b.notes === 'string' ? b.notes : null,
        insuranceId: typeof b.insuranceId === 'string' ? b.insuranceId : null,
        toothStates: Array.isArray(b.toothStates) ? b.toothStates : null,
        profileMetadata,
      });
      const hydrated = {
        ...profileMetadata,
        ...saved,
      };
      res.json({ patient: hydrated });
    } catch (error) {
      handleRouteError(res, 'upsertPatient', error);
    }
  });

  app.delete('/api/clinic/patients/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const id = String(req.params.id);
      if (!isNonEmptyString(id, 128)) {
        res.status(400).json({ error: 'Invalid patient id' });
        return;
      }
      await deletePatientById(id);
      res.json({ deleted: true, id });
    } catch (error) {
      handleRouteError(res, 'deletePatient', error);
    }
  });

  // Doctors
  app.put('/api/clinic/doctors/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.name, 120) ||
        !isNonEmptyString(b.specialty, 120) ||
        ![
          'NET_AFTER_LAB_HALF',
          'PERCENTAGE',
          'FIXED_PER_PROCEDURE',
          'CATEGORY_PERCENTAGE',
          'HYBRID_FIXED_PLUS_PERCENT',
          'TIERED_PROGRESSIVE',
        ].includes(b.shareModel) ||
        !isNonNegativeNumber(b.sharePercent) ||
        b.sharePercent > 100
      ) {
        res.status(400).json({ error: 'Invalid doctor payload' });
        return;
      }

      const saved = await upsertDoctor({
        id,
        name: b.name,
        specialty: b.specialty,
        isManager: Boolean(b.isManager),
        shareModel: b.shareModel,
        sharePercent: Math.round(b.sharePercent),
        deductLabCost: Boolean(b.deductLabCost),
        defaultFixedFee: isNonNegativeNumber(b.defaultFixedFee) ? Math.round(b.defaultFixedFee) : 0,
        mobile: typeof b.mobile === 'string' ? b.mobile : null,
        email: typeof b.email === 'string' ? b.email : null,
      });
      res.json({ doctor: saved });
    } catch (error) {
      handleRouteError(res, 'upsertDoctor', error);
    }
  });

  // Appointments
  const ALLOWED_APPT_UNITS = new Set(['BLUE', 'YELLOW', 'PURPLE', 'NONE']);
  const ALLOWED_APPT_STATUSES = new Set([
    'BOOKED',
    'CONFIRMED',
    'ARRIVED',
    'IN_UNIT',
    'CONSULTATION_ONLY',
    'TREATED',
    'PENDING_PAYMENT',
    'COMPLETED',
    'CANCELLED',
    'NO_SHOW',
  ]);

  app.put('/api/clinic/appointments/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'MANAGE_APPOINTMENTS'))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      const parsedDate = isNonEmptyString(b.date, 64) ? new Date(b.date) : null;
      const validDate = Boolean(parsedDate && !Number.isNaN(parsedDate.getTime()));
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.unitId, 50) ||
        !ALLOWED_APPT_UNITS.has(b.unitId) ||
        !validDate ||
        !isNonEmptyString(b.status, 40) ||
        !ALLOWED_APPT_STATUSES.has(b.status) ||
        !isNonEmptyString(b.type, 80)
      ) {
        res.status(400).json({ error: 'Invalid appointment payload' });
        return;
      }

      const rawDuration = isNonNegativeNumber(b.durationMinutes) ? Math.round(b.durationMinutes) : 30;
      const safeDuration = Math.max(5, Math.min(240, rawDuration));

      const saved = await upsertAppointment({
        id,
        patientId: typeof b.patientId === 'string' && b.patientId ? b.patientId : null,
        doctorId: typeof b.doctorId === 'string' && b.doctorId ? b.doctorId : null,
        unitId: b.unitId,
        date: parsedDate!.toISOString(),
        durationMinutes: safeDuration,
        status: b.status,
        type: b.type,
        notes: typeof b.notes === 'string' ? b.notes : null,
        tempPatient: b.tempPatient && typeof b.tempPatient === 'object' ? b.tempPatient : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      res.json({ appointment: saved });
    } catch (error) {
      handleRouteError(res, 'upsertAppointment', error);
    }
  });

  // Treatment Records
  app.put('/api/clinic/treatments/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'RECORD_TREATMENTS'))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.patientId, 128) ||
        !isNonEmptyString(b.doctorId, 128) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.date, 64) ||
        !isNonNegativeNumber(b.fee) ||
        !isNonNegativeNumber(b.labCost) ||
        !isNonNegativeNumber(b.calculatedDoctorShare)
      ) {
        res.status(400).json({ error: 'Invalid treatment record payload' });
        return;
      }

      const saved = await upsertTreatmentRecord({
        id,
        patientId: b.patientId,
        doctorId: b.doctorId,
        toothNumber: typeof b.toothNumber === 'string' ? b.toothNumber : null,
        title: b.title,
        category: typeof b.category === 'string' ? b.category : 'GENERAL',
        date: b.date,
        fee: Math.round(b.fee),
        labCost: Math.round(b.labCost),
        discount: isNonNegativeNumber(b.discount) ? Math.round(b.discount) : 0,
        overrideShareModel: typeof b.overrideShareModel === 'string' ? b.overrideShareModel : null,
        fixedDoctorFee: isNonNegativeNumber(b.fixedDoctorFee) ? Math.round(b.fixedDoctorFee) : null,
        calculatedDoctorShare: Math.round(b.calculatedDoctorShare),
        notes: typeof b.notes === 'string' ? b.notes : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      res.json({ treatmentRecord: saved });
    } catch (error) {
      handleRouteError(res, 'upsertTreatmentRecord', error);
    }
  });

  // Doctor Payouts
  app.put('/api/clinic/payouts/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'VIEW_FINANCE'))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.doctorId, 128) ||
        !isNonNegativeNumber(b.amount) ||
        !isNonEmptyString(b.date, 64) ||
        !['TRANSFER', 'CASH', 'CHEQUE'].includes(b.method)
      ) {
        res.status(400).json({ error: 'Invalid payout payload' });
        return;
      }

      const saved = await upsertDoctorPayout({
        id,
        doctorId: b.doctorId,
        amount: Math.round(b.amount),
        date: b.date,
        method: b.method,
        notes: typeof b.notes === 'string' ? b.notes : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      res.json({ payout: saved });
    } catch (error) {
      handleRouteError(res, 'upsertDoctorPayout', error);
    }
  });

  // Installment Plans
  app.put('/api/clinic/installments/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.patientId, 128) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonNegativeNumber(b.totalAmount) ||
        !isNonNegativeNumber(b.downPayment) ||
        !isNonNegativeNumber(b.remainingPrincipal) ||
        !Array.isArray(b.items) ||
        !['ACTIVE', 'COMPLETED', 'DEFAULTED'].includes(b.status)
      ) {
        res.status(400).json({ error: 'Invalid installment plan payload' });
        return;
      }

      const saved = await upsertInstallmentPlan({
        id,
        patientId: b.patientId,
        title: b.title,
        totalAmount: Math.round(b.totalAmount),
        downPayment: Math.round(b.downPayment),
        remainingPrincipal: Math.round(b.remainingPrincipal),
        installmentCount: Math.max(1, Math.round(Number(b.installmentCount) || b.items.length)),
        intervalDays: Math.max(1, Math.round(Number(b.intervalDays) || 30)),
        startDate: isNonEmptyString(b.startDate, 64) ? b.startDate : new Date().toISOString(),
        reminderDaysBefore: Math.max(0, Math.round(Number(b.reminderDaysBefore) || 3)),
        guaranteeChequeId: typeof b.guaranteeChequeId === 'string' ? b.guaranteeChequeId : null,
        items: b.items,
        status: b.status,
        notes: typeof b.notes === 'string' ? b.notes : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      res.json({ installmentPlan: saved });
    } catch (error) {
      handleRouteError(res, 'upsertInstallmentPlan', error);
    }
  });

  // Cheques
  app.put('/api/clinic/cheques/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.patientId, 128) ||
        !['CLEARING', 'GUARANTEE'].includes(b.chequeKind) ||
        !isNonEmptyString(b.sayadiNumber, 40) ||
        !isNonEmptyString(b.bankName, 80) ||
        !isNonEmptyString(b.issuerName, 120) ||
        !isNonNegativeNumber(b.amount) ||
        !isNonEmptyString(b.dueDate, 64) ||
        !['PENDING', 'CLEARED', 'BOUNCED', 'HELD', 'RETURNED', 'EXECUTED'].includes(b.status)
      ) {
        res.status(400).json({ error: 'Invalid cheque payload' });
        return;
      }

      const saved = await upsertCheque({
        id,
        patientId: b.patientId,
        chequeKind: b.chequeKind,
        sayadiNumber: b.sayadiNumber,
        serialNumber: typeof b.serialNumber === 'string' ? b.serialNumber : null,
        bankName: b.bankName,
        issuerName: b.issuerName,
        issuerMobile: typeof b.issuerMobile === 'string' ? b.issuerMobile : null,
        amount: Math.round(b.amount),
        issueDate: isNonEmptyString(b.issueDate, 64) ? b.issueDate : new Date().toISOString(),
        dueDate: b.dueDate,
        status: b.status,
        linkedInstallmentPlanId:
          typeof b.linkedInstallmentPlanId === 'string' ? b.linkedInstallmentPlanId : null,
        reminderDaysBefore: Math.max(0, Math.round(Number(b.reminderDaysBefore) || 3)),
        reminderEnabled: b.reminderEnabled !== false,
        clearedDate: typeof b.clearedDate === 'string' ? b.clearedDate : null,
        notes: typeof b.notes === 'string' ? b.notes : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      res.json({ cheque: saved });
    } catch (error) {
      handleRouteError(res, 'upsertCheque', error);
    }
  });

  // Finance Transactions
  app.put('/api/clinic/transactions/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.patientId, 128) ||
        !isNonNegativeNumber(b.amount) ||
        !['PAYMENT', 'DEBT', 'INSTALLMENT', 'CHEQUE'].includes(b.type) ||
        !['CASH', 'CARD', 'TRANSFER', 'INSURANCE', 'CHEQUE'].includes(b.method) ||
        !['COMPLETED', 'PENDING', 'OVERDUE'].includes(b.status) ||
        !isNonEmptyString(b.date, 64)
      ) {
        res.status(400).json({ error: 'Invalid finance transaction payload' });
        return;
      }

      const saved = await upsertFinanceTransaction({
        id,
        patientId: b.patientId,
        treatmentId: typeof b.treatmentId === 'string' ? b.treatmentId : null,
        doctorId: typeof b.doctorId === 'string' ? b.doctorId : null,
        chequeId: typeof b.chequeId === 'string' ? b.chequeId : null,
        installmentPlanId: typeof b.installmentPlanId === 'string' ? b.installmentPlanId : null,
        description: typeof b.description === 'string' ? b.description : null,
        amount: Math.round(b.amount),
        type: b.type,
        method: b.method,
        date: b.date,
        status: b.status,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      res.json({ transaction: saved });
    } catch (error) {
      handleRouteError(res, 'upsertFinanceTransaction', error);
    }
  });

  // Custom Reminders
  app.put('/api/clinic/reminders/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.dueDate, 64) ||
        !['CHEQUE', 'INSTALLMENT', 'DEBT', 'APPOINTMENT', 'FOLLOW_UP', 'OTHER'].includes(b.category) ||
        !['HIGH', 'MEDIUM', 'LOW'].includes(b.priority)
      ) {
        res.status(400).json({ error: 'Invalid reminder payload' });
        return;
      }

      const saved = await upsertCustomReminder({
        id,
        title: b.title,
        description: typeof b.description === 'string' ? b.description : null,
        dueDate: b.dueDate,
        category: b.category,
        patientId: typeof b.patientId === 'string' && b.patientId ? b.patientId : null,
        daysBefore: Math.max(0, Math.round(Number(b.daysBefore) || 2)),
        priority: b.priority,
        isDone: Boolean(b.isDone),
      });
      res.json({ reminder: saved });
    } catch (error) {
      handleRouteError(res, 'upsertCustomReminder', error);
    }
  });

  app.delete('/api/clinic/reminders/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      if (!isNonEmptyString(id, 128)) {
        res.status(400).json({ error: 'Invalid reminder id' });
        return;
      }
      await deleteCustomReminderById(id);
      res.json({ deleted: true, id });
    } catch (error) {
      handleRouteError(res, 'deleteCustomReminder', error);
    }
  });

  // Lab Orders
  app.put('/api/clinic/labs/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.patientId, 128) ||
        !isNonEmptyString(b.labName, 140) ||
        !['FIXED', 'REMOVABLE'].includes(b.type) ||
        !isNonEmptyString(b.sentDate, 64) ||
        !isNonEmptyString(b.expectedDate, 64)
      ) {
        res.status(400).json({ error: 'Invalid lab order payload' });
        return;
      }
      const saved = await upsertLabOrder({
        id,
        patientId: b.patientId,
        doctorId: typeof b.doctorId === 'string' && b.doctorId ? b.doctorId : null,
        toothNumber: typeof b.toothNumber === 'string' ? b.toothNumber : null,
        labName: b.labName,
        labPhone: typeof b.labPhone === 'string' ? b.labPhone : null,
        type: b.type,
        sentDate: b.sentDate,
        expectedDate: b.expectedDate,
        receivedDate: typeof b.receivedDate === 'string' ? b.receivedDate : null,
        cost: isNonNegativeNumber(b.cost) ? Math.round(b.cost) : 0,
        status: isNonEmptyString(b.status, 30) ? b.status : 'SENT',
        notes: typeof b.notes === 'string' ? b.notes : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      res.json({ labOrder: saved });
    } catch (error) {
      handleRouteError(res, 'upsertLabOrder', error);
    }
  });

  // Implant Cases
  app.put('/api/clinic/implants/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.patientId, 128) ||
        !isNonEmptyString(b.toothNumber, 20) ||
        !isNonEmptyString(b.brand, 100) ||
        !['SURGERY', 'HEALING', 'IMPRESSION', 'ABUTMENT', 'CROWN', 'COMPLETED'].includes(b.stage)
      ) {
        res.status(400).json({ error: 'Invalid implant case payload' });
        return;
      }
      const saved = await upsertImplantCase({
        id,
        patientId: b.patientId,
        doctorId: typeof b.doctorId === 'string' && b.doctorId ? b.doctorId : null,
        toothNumber: b.toothNumber,
        brand: b.brand,
        model: typeof b.model === 'string' ? b.model : null,
        stage: b.stage,
        surgeryDate: typeof b.surgeryDate === 'string' ? b.surgeryDate : null,
        nextStageDate: typeof b.nextStageDate === 'string' ? b.nextStageDate : null,
        complication: typeof b.complication === 'string' ? b.complication : null,
        notes: typeof b.notes === 'string' ? b.notes : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      res.json({ implantCase: saved });
    } catch (error) {
      handleRouteError(res, 'upsertImplantCase', error);
    }
  });

  // Inventory Items
  app.put('/api/clinic/inventory/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.name, 160) ||
        !isNonEmptyString(b.category, 80) ||
        !isNonNegativeNumber(b.stock) ||
        !isNonNegativeNumber(b.minStock)
      ) {
        res.status(400).json({ error: 'Invalid inventory item payload' });
        return;
      }
      const saved = await upsertInventoryItem({
        id,
        name: b.name,
        category: b.category,
        barcode: typeof b.barcode === 'string' ? b.barcode : null,
        stock: Math.round(b.stock),
        minStock: Math.round(b.minStock),
        unit: isNonEmptyString(b.unit, 40) ? b.unit : 'عدد',
        unitPrice: isNonNegativeNumber(b.unitPrice) ? Math.round(b.unitPrice) : 0,
        expiryDate: typeof b.expiryDate === 'string' ? b.expiryDate : null,
        supplier: typeof b.supplier === 'string' ? b.supplier : null,
        lastUpdated: isNonEmptyString(b.lastUpdated, 64) ? b.lastUpdated : new Date().toISOString(),
      });
      res.json({ inventoryItem: saved });
    } catch (error) {
      handleRouteError(res, 'upsertInventoryItem', error);
    }
  });

  app.delete('/api/clinic/inventory/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      await deleteInventoryItemById(String(req.params.id));
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deleteInventoryItem', error);
    }
  });

  // Service Tariffs
  app.put('/api/clinic/services/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'EDIT_PRICES'))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.category, 40) ||
        !isNonNegativeNumber(b.defaultFee)
      ) {
        res.status(400).json({ error: 'Invalid service tariff payload' });
        return;
      }
      const saved = await upsertServiceTariff({
        id,
        title: b.title,
        category: b.category,
        defaultFee: Math.round(b.defaultFee),
        defaultLabCost: isNonNegativeNumber(b.defaultLabCost) ? Math.round(b.defaultLabCost) : 0,
        durationMinutes: isNonNegativeNumber(b.durationMinutes) ? Math.round(b.durationMinutes) : 30,
        active: b.active !== false,
      });
      res.json({ service: saved });
    } catch (error) {
      handleRouteError(res, 'upsertServiceTariff', error);
    }
  });

  app.delete('/api/clinic/services/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'EDIT_PRICES'))) return;
      await deleteServiceTariffById(String(req.params.id));
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deleteServiceTariff', error);
    }
  });

  // Staff Members (RBAC)
  app.put('/api/clinic/staff/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.name, 120) ||
        !isNonEmptyString(b.role, 40) ||
        !isNonEmptyString(b.email, 160) ||
        !isNonEmptyString(b.mobile, 30)
      ) {
        res.status(400).json({ error: 'Invalid staff payload' });
        return;
      }
      const saved = await upsertStaffMember({
        id,
        name: b.name,
        role: b.role,
        email: b.email,
        mobile: b.mobile,
        active: b.active !== false,
        canEditPrices: Boolean(b.canEditPrices),
        canViewFinance: Boolean(b.canViewFinance),
        canManageStaff: Boolean(b.canManageStaff),
      });
      res.json({ staff: saved });
    } catch (error) {
      handleRouteError(res, 'upsertStaffMember', error);
    }
  });

  app.delete('/api/clinic/staff/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      await deleteStaffMemberById(String(req.params.id));
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deleteStaffMember', error);
    }
  });

  // Personal Finance
  app.put('/api/clinic/personal-finance/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !['LOAN', 'RENT', 'DEBT', 'RECEIVABLE'].includes(b.kind) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.counterparty, 120) ||
        !isNonNegativeNumber(b.totalAmount) ||
        !isNonNegativeNumber(b.remainingAmount) ||
        !isNonEmptyString(b.dueDate, 64)
      ) {
        res.status(400).json({ error: 'Invalid personal finance payload' });
        return;
      }
      const saved = await upsertPersonalFinanceItem({
        id,
        kind: b.kind,
        title: b.title,
        counterparty: b.counterparty,
        totalAmount: Math.round(b.totalAmount),
        remainingAmount: Math.round(b.remainingAmount),
        monthlyInstallment: isNonNegativeNumber(b.monthlyInstallment)
          ? Math.round(b.monthlyInstallment)
          : 0,
        dueDate: b.dueDate,
        status: ['ACTIVE', 'PAID', 'OVERDUE'].includes(b.status) ? b.status : 'ACTIVE',
        notes: typeof b.notes === 'string' ? b.notes : null,
      });
      res.json({ personalFinance: saved });
    } catch (error) {
      handleRouteError(res, 'upsertPersonalFinance', error);
    }
  });

  app.delete('/api/clinic/personal-finance/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      await deletePersonalFinanceItemById(String(req.params.id));
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deletePersonalFinance', error);
    }
  });

  // Marketing Campaigns
  app.put('/api/clinic/campaigns/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.audience, 60) ||
        !['SMS', 'WHATSAPP'].includes(b.channel) ||
        !isNonEmptyString(b.messageTemplate, 2000)
      ) {
        res.status(400).json({ error: 'Invalid campaign payload' });
        return;
      }
      const saved = await upsertCampaign({
        id,
        title: b.title,
        audience: b.audience,
        channel: b.channel,
        messageTemplate: b.messageTemplate,
        targetCount: isNonNegativeNumber(b.targetCount) ? Math.round(b.targetCount) : 0,
        sentAt: typeof b.sentAt === 'string' ? b.sentAt : null,
        status: ['DRAFT', 'SENT'].includes(b.status) ? b.status : 'DRAFT',
      });
      res.json({ campaign: saved });
    } catch (error) {
      handleRouteError(res, 'upsertCampaign', error);
    }
  });

  // Insurances
  app.put('/api/clinic/insurances/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.name, 140) ||
        !isNonNegativeNumber(b.coveragePercent) ||
        b.coveragePercent > 100
      ) {
        res.status(400).json({ error: 'Invalid insurance payload' });
        return;
      }
      const saved = await upsertInsuranceProvider({
        id,
        name: b.name,
        coveragePercent: Math.round(b.coveragePercent),
        annualCeiling: isNonNegativeNumber(b.annualCeiling) ? Math.round(b.annualCeiling) : 0,
        contractNumber: typeof b.contractNumber === 'string' ? b.contractNumber : null,
        contactPhone: typeof b.contactPhone === 'string' ? b.contactPhone : null,
        notes: typeof b.notes === 'string' ? b.notes : null,
        active: b.active !== false,
      });
      res.json({ insurance: saved });
    } catch (error) {
      handleRouteError(res, 'upsertInsurance', error);
    }
  });

  app.delete('/api/clinic/insurances/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      await deleteInsuranceProviderById(String(req.params.id));
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deleteInsurance', error);
    }
  });

  // Patient Images (PACS / Radiographs)
  app.put('/api/clinic/images/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isNonEmptyString(id, 128) ||
        !isNonEmptyString(b.patientId, 128) ||
        !isNonEmptyString(b.title, 160) ||
        !['OPG', 'PA', 'CBCT', 'INTRAORAL', 'DOCUMENT'].includes(b.modality) ||
        !isNonEmptyString(b.date, 64) ||
        typeof b.dataUrl !== 'string' ||
        !b.dataUrl.startsWith('data:image/')
      ) {
        res.status(400).json({ error: 'Invalid patient image payload' });
        return;
      }
      const saved = await upsertPatientImage({
        id,
        patientId: b.patientId,
        title: b.title,
        modality: b.modality,
        toothNumber: typeof b.toothNumber === 'string' ? b.toothNumber : null,
        date: b.date,
        dataUrl: b.dataUrl,
        notes: typeof b.notes === 'string' ? b.notes : null,
      });
      res.json({ image: saved });
    } catch (error) {
      handleRouteError(res, 'upsertPatientImage', error);
    }
  });

  app.delete('/api/clinic/images/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      await syncAuthenticatedUser(req);
      await deletePatientImageById(String(req.params.id));
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deletePatientImage', error);
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env['PORT']) || 3000;

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });

    // Keep Vite dev module & CSS helpers working while preventing broken HMR WebSocket connections
    app.get('/@vite/client', (_req, res) => {
      res.type('application/javascript').send(`
const sheetsMap = new Map();
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement('style');
    style.setAttribute('type', 'text/css');
    style.setAttribute('data-vite-dev-id', id);
    style.textContent = content;
    document.head.appendChild(style);
    sheetsMap.set(id, style);
  } else {
    style.textContent = content;
  }
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    style.remove();
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (url[0] !== '.' && url[0] !== '/') return url;
  const pathname = url.replace(/[?#].*$/, '');
  const { search, hash } = new URL(url, 'http://vite.dev');
  return pathname + '?' + queryToInject + (search ? '&' + search.slice(1) : '') + (hash || '');
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Mina Dental server listening on http://0.0.0.0:${port}`);
  });
}

if (process.env['VITEST'] !== 'true') {
  startServer();
}

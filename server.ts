import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { requireAuth, type AuthRequest } from './src/middleware/auth.ts';
import { generateClinicAiResponse } from './src/lib/gemini.ts';
import {
  createClinicAuditTrail,
  createSlidingWindowRateLimiter,
  isSafePatientImageDataUrl,
  isSafeResourceId,
  redactClinicalPii,
} from './src/utils/privacySecurity.ts';
import { findAppointmentConflict } from './src/utils/appointmentEngine.ts';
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

const isValidIsoDate = (val: unknown): val is string =>
  isNonEmptyString(val, 64) && !Number.isNaN(new Date(val).getTime());

function handleRouteError(res: Response, context: string, error: unknown) {
  const safeMsg = redactClinicalPii(error instanceof Error ? error.message : 'Internal server error');
  console.error(`API error [${context}]:`, safeMsg);
  res.status(500).json({ error: safeMsg });
}

export interface ServerDeps {
  authMiddleware?: (req: AuthRequest, res: Response, next: NextFunction) => unknown;
  getOrCreateUser?: typeof getOrCreateUser;
  getClinicSnapshot?: typeof getClinicSnapshot;
  upsertDoctor?: typeof upsertDoctor;
  upsertPatient?: typeof upsertPatient;
  deletePatientById?: typeof deletePatientById;
  upsertAppointment?: typeof upsertAppointment;
  upsertTreatmentRecord?: typeof upsertTreatmentRecord;
  upsertDoctorPayout?: typeof upsertDoctorPayout;
  upsertInstallmentPlan?: typeof upsertInstallmentPlan;
  upsertCheque?: typeof upsertCheque;
  upsertFinanceTransaction?: typeof upsertFinanceTransaction;
  upsertLabOrder?: typeof upsertLabOrder;
  upsertImplantCase?: typeof upsertImplantCase;
  upsertInventoryItem?: typeof upsertInventoryItem;
  deleteInventoryItemById?: typeof deleteInventoryItemById;
  upsertCustomReminder?: typeof upsertCustomReminder;
  deleteCustomReminderById?: typeof deleteCustomReminderById;
  upsertServiceTariff?: typeof upsertServiceTariff;
  deleteServiceTariffById?: typeof deleteServiceTariffById;
  upsertStaffMember?: typeof upsertStaffMember;
  deleteStaffMemberById?: typeof deleteStaffMemberById;
  upsertPersonalFinanceItem?: typeof upsertPersonalFinanceItem;
  deletePersonalFinanceItemById?: typeof deletePersonalFinanceItemById;
  upsertCampaign?: typeof upsertCampaign;
  upsertInsuranceProvider?: typeof upsertInsuranceProvider;
  deleteInsuranceProviderById?: typeof deleteInsuranceProviderById;
  upsertPatientImage?: typeof upsertPatientImage;
  deletePatientImageById?: typeof deletePatientImageById;
  generateClinicAiResponse?: typeof generateClinicAiResponse;
  aiRateLimitMax?: number;
  mutationRateLimitMax?: number;
  rateLimitWindowMs?: number;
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

export function createApp(deps: ServerDeps = {}) {
  const app = express();
  app.use(express.json({ limit: '8mb' }));

  const authGate = deps.authMiddleware ?? requireAuth;
  const dbGetOrCreateUser = deps.getOrCreateUser ?? getOrCreateUser;
  const dbGetClinicSnapshot = deps.getClinicSnapshot ?? getClinicSnapshot;
  const dbUpsertDoctor = deps.upsertDoctor ?? upsertDoctor;
  const dbUpsertPatient = deps.upsertPatient ?? upsertPatient;
  const dbDeletePatientById = deps.deletePatientById ?? deletePatientById;
  const dbUpsertAppointment = deps.upsertAppointment ?? upsertAppointment;
  const dbUpsertTreatmentRecord = deps.upsertTreatmentRecord ?? upsertTreatmentRecord;
  const dbUpsertDoctorPayout = deps.upsertDoctorPayout ?? upsertDoctorPayout;
  const dbUpsertInstallmentPlan = deps.upsertInstallmentPlan ?? upsertInstallmentPlan;
  const dbUpsertCheque = deps.upsertCheque ?? upsertCheque;
  const dbUpsertFinanceTransaction = deps.upsertFinanceTransaction ?? upsertFinanceTransaction;
  const dbUpsertLabOrder = deps.upsertLabOrder ?? upsertLabOrder;
  const dbUpsertImplantCase = deps.upsertImplantCase ?? upsertImplantCase;
  const dbUpsertInventoryItem = deps.upsertInventoryItem ?? upsertInventoryItem;
  const dbDeleteInventoryItemById = deps.deleteInventoryItemById ?? deleteInventoryItemById;
  const dbUpsertCustomReminder = deps.upsertCustomReminder ?? upsertCustomReminder;
  const dbDeleteCustomReminderById = deps.deleteCustomReminderById ?? deleteCustomReminderById;
  const dbUpsertServiceTariff = deps.upsertServiceTariff ?? upsertServiceTariff;
  const dbDeleteServiceTariffById = deps.deleteServiceTariffById ?? deleteServiceTariffById;
  const dbUpsertStaffMember = deps.upsertStaffMember ?? upsertStaffMember;
  const dbDeleteStaffMemberById = deps.deleteStaffMemberById ?? deleteStaffMemberById;
  const dbUpsertPersonalFinanceItem = deps.upsertPersonalFinanceItem ?? upsertPersonalFinanceItem;
  const dbDeletePersonalFinanceItemById =
    deps.deletePersonalFinanceItemById ?? deletePersonalFinanceItemById;
  const dbUpsertCampaign = deps.upsertCampaign ?? upsertCampaign;
  const dbUpsertInsuranceProvider = deps.upsertInsuranceProvider ?? upsertInsuranceProvider;
  const dbDeleteInsuranceProviderById =
    deps.deleteInsuranceProviderById ?? deleteInsuranceProviderById;
  const dbUpsertPatientImage = deps.upsertPatientImage ?? upsertPatientImage;
  const dbDeletePatientImageById = deps.deletePatientImageById ?? deletePatientImageById;
  const aiResponder = deps.generateClinicAiResponse ?? generateClinicAiResponse;

  // Serializes concurrent appointment booking checks so simultaneous requests cannot double-book
  let appointmentLockTail: Promise<void> = Promise.resolve();
  const withAppointmentBookingLock = async <T>(fn: () => Promise<T>): Promise<T> => {
    let release!: () => void;
    const next = new Promise<void>((resolve) => {
      release = resolve;
    });
    const prev = appointmentLockTail;
    appointmentLockTail = prev.then(() => next);
    await prev;
    try {
      return await fn();
    } finally {
      release();
    }
  };

  const auditTrail = createClinicAuditTrail(500);
  const aiLimiter = createSlidingWindowRateLimiter({
    maxRequests: deps.aiRateLimitMax ?? 20,
    windowMs: deps.rateLimitWindowMs ?? 60_000,
  });
  const mutationLimiter = createSlidingWindowRateLimiter({
    maxRequests: deps.mutationRateLimitMax ?? 120,
    windowMs: deps.rateLimitWindowMs ?? 60_000,
  });

  const syncAuthenticatedUser = async (req: AuthRequest) => {
    const uid = req.user!.uid;
    const email = req.user!.email ?? '';
    const name = typeof req.user!.name === 'string' ? req.user!.name : undefined;
    return dbGetOrCreateUser(uid, email, name);
  };

  const resolveStaffMatch = async (user: { email?: string | null }) => {
    const snapshot = await dbGetClinicSnapshot();
    const staffMatch =
      snapshot.staffMembers.find(
        (s) => s.email.toLowerCase() === (user.email || '').toLowerCase()
      ) || null;
    return { snapshot, staffMatch };
  };

  const ensurePermission = async (
    req: AuthRequest,
    res: Response,
    permission: ClinicPermission
  ): Promise<boolean> => {
    const user = await syncAuthenticatedUser(req);
    if (user.role === 'ADMIN') return true;
    const { staffMatch } = await resolveStaffMatch(user);
    if (!hasClinicPermission(user.role, staffMatch, permission)) {
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'RBAC_DENIED',
        resourceType: permission,
        resourceId: String(req.params?.id || req.path),
        outcome: 'DENIED',
      });
      res.status(403).json({
        error: 'دسترسی غیرمجاز: انجام این عملیات تنها برای مدیر یا کاربر دارای مجوز امکان‌پذیر است.',
      });
      return false;
    }
    return true;
  };

  const ensureActiveUser = async (req: AuthRequest, res: Response): Promise<boolean> => {
    const user = await syncAuthenticatedUser(req);
    if (user.role === 'ADMIN') return true;
    const { staffMatch } = await resolveStaffMatch(user);
    if (staffMatch && staffMatch.active === false) {
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'RBAC_DENIED',
        resourceType: 'inactive-account',
        resourceId: String(req.params?.id || req.path),
        outcome: 'DENIED',
      });
      res.status(403).json({
        error: 'حساب کاربری شما توسط مدیر کلینیک غیرفعال شده است.',
      });
      return false;
    }
    return true;
  };

  const enforceRateLimit = (
    req: AuthRequest,
    res: Response,
    limiter: ReturnType<typeof createSlidingWindowRateLimiter>,
    scope: string
  ): boolean => {
    const actorKey = `${scope}:${req.user?.uid || req.ip || 'unknown'}`;
    const check = limiter.check(actorKey);
    if (!check.allowed) {
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'RATE_LIMITED',
        resourceType: scope,
        resourceId: String(req.params?.id || req.path),
        outcome: 'DENIED',
      });
      res.setHeader('Retry-After', String(check.retryAfterSec));
      res.status(429).json({
        error: 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً چند لحظه بعد دوباره تلاش کنید.',
        retryAfterSec: check.retryAfterSec,
      });
      return false;
    }
    return true;
  };

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  // Protected Bootstrap Route: returns relational snapshot from Cloud SQL with server-side RBAC filtering
  app.get('/api/clinic/bootstrap', authGate, async (req: AuthRequest, res) => {
    try {
      const user = await syncAuthenticatedUser(req);
      const { snapshot, staffMatch } = await resolveStaffMatch(user);
      if (user.role !== 'ADMIN' && staffMatch && staffMatch.active === false) {
        auditTrail.record({
          actorUid: req.user?.uid || 'unknown',
          action: 'RBAC_DENIED',
          resourceType: 'bootstrap',
          resourceId: String(user.email || user.id),
          outcome: 'DENIED',
        });
        res.status(403).json({
          error: 'حساب کاربری شما توسط مدیر کلینیک غیرفعال شده است.',
        });
        return;
      }
      const canSeeFinance = hasClinicPermission(user.role, staffMatch, 'VIEW_FINANCE');
      const filteredSnapshot = canSeeFinance
        ? snapshot
        : {
            ...snapshot,
            financeTransactions: [],
            cheques: [],
            installmentPlans: [],
            doctorPayouts: [],
            personalFinance: [],
            customReminders: (snapshot.customReminders || []).filter(
              (r: any) => !['CHEQUE', 'INSTALLMENT', 'DEBT'].includes(String(r?.category || ''))
            ),
          };
      res.json({ user, ...filteredSnapshot });
    } catch (error) {
      handleRouteError(res, 'bootstrap', error);
    }
  });

  // Immutable PII-Free Security Audit Log (Manager / Admin only)
  app.get('/api/clinic/audit-log', authGate, async (req: AuthRequest, res) => {
    try {
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const limit = Number(req.query.limit) || 100;
      res.json({ entries: auditTrail.list(limit) });
    } catch (error) {
      handleRouteError(res, 'auditLog', error);
    }
  });

  // Protected Server-Side Gemini AI Assistant (Strict PII Redaction + Rate Limit)
  app.post('/api/ai/chat', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, aiLimiter, 'ai-chat')) return;
      if (!(await ensureActiveUser(req, res))) return;
      const b = req.body ?? {};
      if (!isNonEmptyString(b.prompt, 4000)) {
        res.status(400).json({ error: 'متن پیام معتبر نیست.' });
        return;
      }

      const ctx = b.context ?? {};
      const redactedPrompt = redactClinicalPii(b.prompt.trim());
      const redactedDebtors =
        typeof ctx.activeDebtorsSummary === 'string'
          ? redactClinicalPii(ctx.activeDebtorsSummary.slice(0, 1200))
          : '';

      const reply = await aiResponder(redactedPrompt, {
        patientsCount: Number(ctx.patientsCount) || 0,
        todayAppointmentsCount: Number(ctx.todayAppointmentsCount) || 0,
        pendingChequesCount: Number(ctx.pendingChequesCount) || 0,
        pendingChequesAmount: Number(ctx.pendingChequesAmount) || 0,
        overdueInstallmentsCount: Number(ctx.overdueInstallmentsCount) || 0,
        delayedLabsCount: Number(ctx.delayedLabsCount) || 0,
        lowStockCount: Number(ctx.lowStockCount) || 0,
        totalRevenue: Number(ctx.totalRevenue) || 0,
        totalDoctorShare: Number(ctx.totalDoctorShare) || 0,
        activeDebtorsSummary: redactedDebtors,
      });

      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'AI_CHAT',
        resourceType: 'ai',
        resourceId: 'clinic-assistant',
        outcome: 'SUCCESS',
      });

      res.json({ reply });
    } catch (error) {
      handleRouteError(res, 'aiChat', error);
    }
  });

  // Patients
  const ALLOWED_PATIENT_GENDERS = new Set(['MALE', 'FEMALE', 'OTHER']);
  const ALLOWED_BLOOD_TYPES = new Set(['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', '']);

  app.put('/api/clinic/patients/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'clinic-mutation')) return;
      if (!(await ensureActiveUser(req, res))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id, 128) ||
        !isNonEmptyString(b.firstName, 100) ||
        !isNonEmptyString(b.lastName, 100) ||
        !isNonEmptyString(b.mobile, 30) ||
        !isNonEmptyString(b.fileNumber, 50)
      ) {
        res.status(400).json({ error: 'Invalid patient payload' });
        return;
      }
      if (b.gender !== undefined && b.gender !== null && !ALLOWED_PATIENT_GENDERS.has(String(b.gender))) {
        res.status(400).json({ error: 'Invalid patient gender' });
        return;
      }
      if (b.bloodType !== undefined && b.bloodType !== null && !ALLOWED_BLOOD_TYPES.has(String(b.bloodType))) {
        res.status(400).json({ error: 'Invalid patient bloodType' });
        return;
      }

      // Optimistic Concurrency Control: reject stale multi-device overwrites with 409 Conflict
      if (typeof b.expectedUpdatedAt === 'string' && b.expectedUpdatedAt.trim()) {
        const snapshot = await dbGetClinicSnapshot();
        const existing = snapshot.patients.find((p: any) => p.id === id) as any;
        const currentUpdatedAt =
          existing?.updatedAt || existing?.profileMetadata?.updatedAt || null;
        if (existing && currentUpdatedAt && currentUpdatedAt !== b.expectedUpdatedAt.trim()) {
          auditTrail.record({
            actorUid: req.user?.uid || 'unknown',
            action: 'PATIENT_CONFLICT_409',
            resourceType: 'patient',
            resourceId: id,
            outcome: 'CONFLICT',
          });
          res.status(409).json({
            error: 'این پرونده هم‌زمان در دستگاه دیگری ویرایش شده است. لطفاً آخرین نسخه را بازخوانی کنید.',
            code: 'VERSION_CONFLICT',
            latestPatient: existing,
          });
          return;
        }
      }

      const safeBmi =
        typeof b.bmi === 'number' && Number.isFinite(b.bmi) && b.bmi > 0 && b.bmi < 100
          ? Number(b.bmi.toFixed(2))
          : undefined;

      const updatedAt = new Date().toISOString();
      const profileMetadata = {
        updatedAt,
        secondaryPhone: typeof b.secondaryPhone === 'string' ? b.secondaryPhone.trim().slice(0, 30) : undefined,
        address: typeof b.address === 'string' ? b.address.trim().slice(0, 1000) : undefined,
        medications: typeof b.medications === 'string' ? b.medications.trim().slice(0, 1000) : undefined,
        birthDate: typeof b.birthDate === 'string' ? b.birthDate.trim().slice(0, 32) : undefined,
        fatherName: typeof b.fatherName === 'string' ? b.fatherName.trim().slice(0, 100) : undefined,
        gender: typeof b.gender === 'string' ? b.gender : undefined,
        bloodType: typeof b.bloodType === 'string' ? b.bloodType : undefined,
        bmi: safeBmi,
        diabetic: typeof b.diabetic === 'boolean' ? b.diabetic : undefined,
        bloodPressure: typeof b.bloodPressure === 'boolean' ? b.bloodPressure : undefined,
        pregnantOrNursing: typeof b.pregnantOrNursing === 'boolean' ? b.pregnantOrNursing : undefined,
        anticoagulant: typeof b.anticoagulant === 'boolean' ? b.anticoagulant : undefined,
        cardiacProphylaxis: typeof b.cardiacProphylaxis === 'boolean' ? b.cardiacProphylaxis : undefined,
        infectiousRisk: typeof b.infectiousRisk === 'boolean' ? b.infectiousRisk : undefined,
        bisphosphonate: typeof b.bisphosphonate === 'boolean' ? b.bisphosphonate : undefined,
        basicInsuranceName: typeof b.basicInsuranceName === 'string' ? b.basicInsuranceName.trim().slice(0, 120) : undefined,
        insurancePolicyNumber: typeof b.insurancePolicyNumber === 'string' ? b.insurancePolicyNumber.trim().slice(0, 80) : undefined,
        insuranceReferralCode: typeof b.insuranceReferralCode === 'string' ? b.insuranceReferralCode.trim().slice(0, 80) : undefined,
        insuranceExpiryDate: typeof b.insuranceExpiryDate === 'string' ? b.insuranceExpiryDate.trim().slice(0, 32) : undefined,
        referralSource: typeof b.referralSource === 'string' ? b.referralSource.trim().slice(0, 100) : undefined,
        patientTags: Array.isArray(b.patientTags)
          ? b.patientTags.filter((t: unknown) => typeof t === 'string').map((t: string) => t.trim().slice(0, 40)).filter(Boolean).slice(0, 30)
          : undefined,
        treatmentPlans: Array.isArray(b.treatmentPlans) ? b.treatmentPlans.slice(0, 200) : undefined,
        consents: Array.isArray(b.consents) ? b.consents.slice(0, 50) : undefined,
      };

      const saved = await dbUpsertPatient({
        id,
        fileNumber: b.fileNumber.trim(),
        nationalId: typeof b.nationalId === 'string' ? b.nationalId.trim().slice(0, 20) : null,
        firstName: b.firstName.trim(),
        lastName: b.lastName.trim(),
        mobile: b.mobile.trim(),
        medicalHistory: typeof b.medicalHistory === 'string' ? b.medicalHistory.trim().slice(0, 2000) : null,
        allergies: typeof b.allergies === 'string' ? b.allergies.trim().slice(0, 1000) : null,
        notes: typeof b.notes === 'string' ? b.notes.trim().slice(0, 2000) : null,
        insuranceId: typeof b.insuranceId === 'string' ? b.insuranceId.trim().slice(0, 128) : null,
        toothStates: Array.isArray(b.toothStates) ? b.toothStates.slice(0, 64) : null,
        profileMetadata,
      });
      const hydrated = {
        ...profileMetadata,
        ...saved,
      };
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'PATIENT_UPSERT',
        resourceType: 'patient',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ patient: hydrated });
    } catch (error) {
      handleRouteError(res, 'upsertPatient', error);
    }
  });

  app.delete('/api/clinic/patients/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'clinic-mutation')) return;
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const id = String(req.params.id).trim();
      if (!isSafeResourceId(id, 128)) {
        res.status(400).json({ error: 'Invalid patient id' });
        return;
      }
      await dbDeletePatientById(id);
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'PATIENT_DELETE',
        resourceType: 'patient',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ deleted: true, id });
    } catch (error) {
      handleRouteError(res, 'deletePatient', error);
    }
  });

  // Doctors
  app.put('/api/clinic/doctors/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'doctors')) return;
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id, 128) ||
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

      const saved = await dbUpsertDoctor({
        id,
        name: b.name.trim(),
        specialty: b.specialty.trim(),
        isManager: Boolean(b.isManager),
        shareModel: b.shareModel,
        sharePercent: Math.round(b.sharePercent),
        deductLabCost: Boolean(b.deductLabCost),
        defaultFixedFee: isNonNegativeNumber(b.defaultFixedFee) ? Math.round(b.defaultFixedFee) : 0,
        mobile: typeof b.mobile === 'string' ? b.mobile : null,
        email: typeof b.email === 'string' ? b.email : null,
      });
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'DOCTOR_UPSERT',
        resourceType: 'doctor',
        resourceId: id,
        outcome: 'SUCCESS',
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

  app.put('/api/clinic/appointments/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'clinic-mutation')) return;
      if (!(await ensurePermission(req, res, 'MANAGE_APPOINTMENTS'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      const parsedDate = isNonEmptyString(b.date, 64) ? new Date(b.date) : null;
      const validDate = Boolean(parsedDate && !Number.isNaN(parsedDate.getTime()));
      if (
        !isSafeResourceId(id, 128) ||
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
      const cleanIdempotencyKey = isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null;
      const cleanPatientId = typeof b.patientId === 'string' && b.patientId.trim() ? b.patientId.trim() : null;
      const cleanDoctorId = typeof b.doctorId === 'string' && b.doctorId.trim() ? b.doctorId.trim() : null;

      const result = await withAppointmentBookingLock(async () => {
        // Skip conflict check only for cancellations/no-shows or exact idempotent replays
        const isInactiveStatus = b.status === 'CANCELLED' || b.status === 'NO_SHOW';
        if (!isInactiveStatus) {
          const snapshot = await dbGetClinicSnapshot();
          const existingAppointments = (snapshot.appointments || []) as any[];
          const idempotentHit = cleanIdempotencyKey
            ? existingAppointments.find((a) => a.idempotencyKey === cleanIdempotencyKey)
            : null;
          if (idempotentHit) {
            return { conflict: null, saved: idempotentHit };
          }
          const conflict = findAppointmentConflict(
            {
              id,
              date: parsedDate!.toISOString(),
              durationMinutes: safeDuration,
              unitId: b.unitId,
              doctorId: cleanDoctorId || '',
              patientId: cleanPatientId || undefined,
              tempPatientMobile:
                b.tempPatient && typeof b.tempPatient === 'object' ? b.tempPatient.mobile : undefined,
            },
            existingAppointments
          );
          if (conflict) {
            return { conflict, saved: null };
          }
        }

        const saved = await dbUpsertAppointment({
          id,
          patientId: cleanPatientId,
          doctorId: cleanDoctorId,
          unitId: b.unitId,
          date: parsedDate!.toISOString(),
          durationMinutes: safeDuration,
          status: b.status,
          type: b.type,
          notes: typeof b.notes === 'string' ? b.notes.slice(0, 2000) : null,
          tempPatient: b.tempPatient && typeof b.tempPatient === 'object' ? b.tempPatient : null,
          trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
          idempotencyKey: cleanIdempotencyKey,
        });
        return { conflict: null, saved };
      });

      if (result.conflict) {
        auditTrail.record({
          actorUid: req.user?.uid || 'unknown',
          action: 'APPOINTMENT_CONFLICT_409',
          resourceType: 'appointment',
          resourceId: id,
          outcome: 'CONFLICT',
        });
        res.status(409).json({
          error: result.conflict.message,
          code: 'APPOINTMENT_CONFLICT',
          reason: result.conflict.reason,
          conflictingAppointmentId: result.conflict.conflictingAppointmentId,
        });
        return;
      }

      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'APPOINTMENT_UPSERT',
        resourceType: 'appointment',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ appointment: result.saved });
    } catch (error) {
      handleRouteError(res, 'upsertAppointment', error);
    }
  });

  // Treatment Records
  app.put('/api/clinic/treatments/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'treatments')) return;
      if (!(await ensurePermission(req, res, 'RECORD_TREATMENTS'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      const feeVal = isNonNegativeNumber(b.fee) ? Math.round(b.fee) : -1;
      const discountVal = b.discount === undefined ? 0 : isNonNegativeNumber(b.discount) ? Math.round(b.discount) : -1;
      if (
        !isSafeResourceId(id) ||
        !isSafeResourceId(b.patientId) ||
        !isSafeResourceId(b.doctorId) ||
        !isNonEmptyString(b.title, 160) ||
        !isValidIsoDate(b.date) ||
        feeVal < 0 ||
        discountVal < 0 ||
        discountVal > feeVal ||
        !isNonNegativeNumber(b.labCost) ||
        !isNonNegativeNumber(b.calculatedDoctorShare)
      ) {
        res.status(400).json({ error: 'Invalid treatment record payload' });
        return;
      }

      const saved = await dbUpsertTreatmentRecord({
        id,
        patientId: b.patientId,
        doctorId: b.doctorId,
        toothNumber: typeof b.toothNumber === 'string' ? b.toothNumber : null,
        title: b.title,
        category: typeof b.category === 'string' ? b.category : 'GENERAL',
        date: b.date,
        fee: feeVal,
        labCost: Math.round(b.labCost),
        discount: discountVal,
        overrideShareModel: typeof b.overrideShareModel === 'string' ? b.overrideShareModel : null,
        fixedDoctorFee: isNonNegativeNumber(b.fixedDoctorFee) ? Math.round(b.fixedDoctorFee) : null,
        calculatedDoctorShare: Math.round(b.calculatedDoctorShare),
        notes: typeof b.notes === 'string' ? b.notes : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'TREATMENT_UPSERT',
        resourceType: 'treatment',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ treatmentRecord: saved });
    } catch (error) {
      handleRouteError(res, 'upsertTreatmentRecord', error);
    }
  });

  // Doctor Payouts
  app.put('/api/clinic/payouts/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'payouts')) return;
      if (!(await ensurePermission(req, res, 'VIEW_FINANCE'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isSafeResourceId(b.doctorId) ||
        !isNonNegativeNumber(b.amount) ||
        b.amount <= 0 ||
        !isValidIsoDate(b.date) ||
        !['TRANSFER', 'CASH', 'CHEQUE'].includes(b.method)
      ) {
        res.status(400).json({ error: 'Invalid payout payload' });
        return;
      }

      const saved = await dbUpsertDoctorPayout({
        id,
        doctorId: b.doctorId,
        amount: Math.round(b.amount),
        date: b.date,
        method: b.method,
        notes: typeof b.notes === 'string' ? b.notes : null,
        trackingCode: isNonEmptyString(b.trackingCode, 32) ? b.trackingCode.trim() : null,
        idempotencyKey: isNonEmptyString(b.idempotencyKey, 128) ? b.idempotencyKey.trim() : null,
      });
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'FINANCE_UPSERT',
        resourceType: 'payout',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ payout: saved });
    } catch (error) {
      handleRouteError(res, 'upsertDoctorPayout', error);
    }
  });

  // Installment Plans
  app.put('/api/clinic/installments/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'installments')) return;
      if (!(await ensurePermission(req, res, 'VIEW_FINANCE'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isSafeResourceId(b.patientId) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonNegativeNumber(b.totalAmount) ||
        !isNonNegativeNumber(b.downPayment) ||
        !isNonNegativeNumber(b.remainingPrincipal) ||
        !Array.isArray(b.items) ||
        b.items.length > 120 ||
        !['ACTIVE', 'COMPLETED', 'DEFAULTED'].includes(b.status) ||
        (b.startDate !== undefined && !isValidIsoDate(b.startDate))
      ) {
        res.status(400).json({ error: 'Invalid installment plan payload' });
        return;
      }

      const saved = await dbUpsertInstallmentPlan({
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
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'FINANCE_UPSERT',
        resourceType: 'installment',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ installmentPlan: saved });
    } catch (error) {
      handleRouteError(res, 'upsertInstallmentPlan', error);
    }
  });

  // Cheques
  app.put('/api/clinic/cheques/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'cheques')) return;
      if (!(await ensurePermission(req, res, 'VIEW_FINANCE'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      const sayadiClean = typeof b.sayadiNumber === 'string'
        ? b.sayadiNumber
            .replace(/[۰-۹]/g, (d: string) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
            .replace(/[٠-٩]/g, (d: string) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
            .replace(/[\s\-_]/g, '')
        : '';
      if (
        !isSafeResourceId(id) ||
        !isSafeResourceId(b.patientId) ||
        !['CLEARING', 'GUARANTEE'].includes(b.chequeKind) ||
        !/^\d{16}$/.test(sayadiClean) ||
        !isNonEmptyString(b.bankName, 80) ||
        !isNonEmptyString(b.issuerName, 120) ||
        !isNonNegativeNumber(b.amount) ||
        b.amount <= 0 ||
        !isValidIsoDate(b.dueDate) ||
        (b.issueDate !== undefined && !isValidIsoDate(b.issueDate)) ||
        !['PENDING', 'CLEARED', 'BOUNCED', 'HELD', 'RETURNED', 'EXECUTED'].includes(b.status)
      ) {
        res.status(400).json({ error: 'Invalid cheque payload' });
        return;
      }

      const saved = await dbUpsertCheque({
        id,
        patientId: b.patientId,
        chequeKind: b.chequeKind,
        sayadiNumber: sayadiClean,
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
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'FINANCE_UPSERT',
        resourceType: 'cheque',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ cheque: saved });
    } catch (error) {
      handleRouteError(res, 'upsertCheque', error);
    }
  });

  // Finance Transactions
  app.put('/api/clinic/transactions/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'transactions')) return;
      if (!(await ensurePermission(req, res, 'VIEW_FINANCE'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isSafeResourceId(b.patientId) ||
        !isNonNegativeNumber(b.amount) ||
        !['PAYMENT', 'DEBT', 'INSTALLMENT', 'CHEQUE'].includes(b.type) ||
        !['CASH', 'CARD', 'TRANSFER', 'INSURANCE', 'CHEQUE'].includes(b.method) ||
        !['COMPLETED', 'PENDING', 'OVERDUE'].includes(b.status) ||
        !isValidIsoDate(b.date)
      ) {
        res.status(400).json({ error: 'Invalid finance transaction payload' });
        return;
      }

      const saved = await dbUpsertFinanceTransaction({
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
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'FINANCE_UPSERT',
        resourceType: 'transaction',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ transaction: saved });
    } catch (error) {
      handleRouteError(res, 'upsertFinanceTransaction', error);
    }
  });

  // Custom Reminders
  app.put('/api/clinic/reminders/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'reminders')) return;
      if (!(await ensureActiveUser(req, res))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isNonEmptyString(b.title, 160) ||
        !isValidIsoDate(b.dueDate) ||
        !['CHEQUE', 'INSTALLMENT', 'DEBT', 'APPOINTMENT', 'FOLLOW_UP', 'OTHER'].includes(b.category) ||
        !['HIGH', 'MEDIUM', 'LOW'].includes(b.priority)
      ) {
        res.status(400).json({ error: 'Invalid reminder payload' });
        return;
      }
      if (
        ['CHEQUE', 'INSTALLMENT', 'DEBT'].includes(b.category) &&
        !(await ensurePermission(req, res, 'VIEW_FINANCE'))
      ) {
        return;
      }

      const saved = await dbUpsertCustomReminder({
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

  app.delete('/api/clinic/reminders/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'reminders')) return;
      if (!(await ensureActiveUser(req, res))) return;
      const id = String(req.params.id).trim();
      if (!isSafeResourceId(id)) {
        res.status(400).json({ error: 'Invalid reminder id' });
        return;
      }
      const snapshot = await dbGetClinicSnapshot();
      const existingReminder = (snapshot.customReminders || []).find((r: any) => r.id === id);
      if (
        existingReminder &&
        ['CHEQUE', 'INSTALLMENT', 'DEBT'].includes(String(existingReminder.category || '')) &&
        !(await ensurePermission(req, res, 'VIEW_FINANCE'))
      ) {
        return;
      }
      await dbDeleteCustomReminderById(id);
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'REMINDER_DELETE',
        resourceType: 'reminder',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ deleted: true, id });
    } catch (error) {
      handleRouteError(res, 'deleteCustomReminder', error);
    }
  });

  // Lab Orders
  app.put('/api/clinic/labs/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'labs')) return;
      if (!(await ensurePermission(req, res, 'MANAGE_APPOINTMENTS'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isSafeResourceId(b.patientId) ||
        !isNonEmptyString(b.labName, 140) ||
        !['FIXED', 'REMOVABLE'].includes(b.type) ||
        !isValidIsoDate(b.sentDate) ||
        !isValidIsoDate(b.expectedDate)
      ) {
        res.status(400).json({ error: 'Invalid lab order payload' });
        return;
      }
      const saved = await dbUpsertLabOrder({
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
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'LAB_UPSERT',
        resourceType: 'lab',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ labOrder: saved });
    } catch (error) {
      handleRouteError(res, 'upsertLabOrder', error);
    }
  });

  // Implant Cases
  app.put('/api/clinic/implants/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'implants')) return;
      if (!(await ensurePermission(req, res, 'RECORD_TREATMENTS'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isSafeResourceId(b.patientId) ||
        !isNonEmptyString(b.toothNumber, 20) ||
        !isNonEmptyString(b.brand, 100) ||
        !['SURGERY', 'HEALING', 'IMPRESSION', 'ABUTMENT', 'CROWN', 'COMPLETED'].includes(b.stage) ||
        (typeof b.surgeryDate === 'string' && b.surgeryDate.trim() !== '' && !isValidIsoDate(b.surgeryDate)) ||
        (typeof b.nextStageDate === 'string' && b.nextStageDate.trim() !== '' && !isValidIsoDate(b.nextStageDate))
      ) {
        res.status(400).json({ error: 'Invalid implant case payload' });
        return;
      }
      const saved = await dbUpsertImplantCase({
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
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'IMPLANT_UPSERT',
        resourceType: 'implant',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ implantCase: saved });
    } catch (error) {
      handleRouteError(res, 'upsertImplantCase', error);
    }
  });

  // Inventory Items
  app.put('/api/clinic/inventory/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'inventory')) return;
      if (!(await ensureActiveUser(req, res))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isNonEmptyString(b.name, 160) ||
        !isNonEmptyString(b.category, 80) ||
        !isNonNegativeNumber(b.stock) ||
        !isNonNegativeNumber(b.minStock)
      ) {
        res.status(400).json({ error: 'Invalid inventory item payload' });
        return;
      }
      const saved = await dbUpsertInventoryItem({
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
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'INVENTORY_UPSERT',
        resourceType: 'inventory',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ inventoryItem: saved });
    } catch (error) {
      handleRouteError(res, 'upsertInventoryItem', error);
    }
  });

  app.delete('/api/clinic/inventory/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'inventory')) return;
      if (!(await ensureActiveUser(req, res))) return;
      const id = String(req.params.id).trim();
      if (!isSafeResourceId(id)) {
        res.status(400).json({ error: 'Invalid inventory item id' });
        return;
      }
      await dbDeleteInventoryItemById(id);
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'INVENTORY_DELETE',
        resourceType: 'inventory',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deleteInventoryItem', error);
    }
  });

  // Service Tariffs
  app.put('/api/clinic/services/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'services')) return;
      if (!(await ensurePermission(req, res, 'EDIT_PRICES'))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.category, 40) ||
        !isNonNegativeNumber(b.defaultFee)
      ) {
        res.status(400).json({ error: 'Invalid service tariff payload' });
        return;
      }
      const saved = await dbUpsertServiceTariff({
        id,
        title: b.title,
        category: b.category,
        defaultFee: Math.round(b.defaultFee),
        defaultLabCost: isNonNegativeNumber(b.defaultLabCost) ? Math.round(b.defaultLabCost) : 0,
        durationMinutes: isNonNegativeNumber(b.durationMinutes) ? Math.round(b.durationMinutes) : 30,
        active: b.active !== false,
      });
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'SERVICE_UPSERT',
        resourceType: 'service',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ service: saved });
    } catch (error) {
      handleRouteError(res, 'upsertServiceTariff', error);
    }
  });

  app.delete('/api/clinic/services/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'services')) return;
      if (!(await ensurePermission(req, res, 'EDIT_PRICES'))) return;
      const id = String(req.params.id).trim();
      if (!isSafeResourceId(id)) {
        res.status(400).json({ error: 'Invalid service id' });
        return;
      }
      await dbDeleteServiceTariffById(id);
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'SERVICE_DELETE',
        resourceType: 'service',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deleteServiceTariff', error);
    }
  });

  // Staff Members (RBAC)
  app.put('/api/clinic/staff/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'staff')) return;
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !isNonEmptyString(b.name, 120) ||
        !['MANAGER', 'DOCTOR', 'SECRETARY', 'ASSISTANT', 'ACCOUNTANT', 'LAB', 'INVENTORY'].includes(b.role) ||
        !isNonEmptyString(b.email, 160) ||
        !isNonEmptyString(b.mobile, 30)
      ) {
        res.status(400).json({ error: 'Invalid staff payload' });
        return;
      }
      const saved = await dbUpsertStaffMember({
        id,
        name: b.name.trim(),
        role: b.role,
        email: b.email.trim(),
        mobile: b.mobile.trim(),
        active: b.active !== false,
        canEditPrices: Boolean(b.canEditPrices),
        canViewFinance: Boolean(b.canViewFinance),
        canManageStaff: Boolean(b.canManageStaff),
      });
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'STAFF_UPSERT',
        resourceType: 'staff',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ staff: saved });
    } catch (error) {
      handleRouteError(res, 'upsertStaffMember', error);
    }
  });

  app.delete('/api/clinic/staff/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'staff')) return;
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const id = String(req.params.id).trim();
      if (!isSafeResourceId(id)) {
        res.status(400).json({ error: 'Invalid staff id' });
        return;
      }
      await dbDeleteStaffMemberById(id);
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'STAFF_DELETE',
        resourceType: 'staff',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deleteStaffMember', error);
    }
  });

  // Personal Finance (Strict VIEW_FINANCE RBAC)
  app.put('/api/clinic/personal-finance/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'personal-finance')) return;
      if (!(await ensurePermission(req, res, 'VIEW_FINANCE'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id) ||
        !['LOAN', 'RENT', 'DEBT', 'RECEIVABLE'].includes(b.kind) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.counterparty, 120) ||
        !isNonNegativeNumber(b.totalAmount) ||
        !isNonNegativeNumber(b.remainingAmount) ||
        !isValidIsoDate(b.dueDate)
      ) {
        res.status(400).json({ error: 'Invalid personal finance payload' });
        return;
      }
      const saved = await dbUpsertPersonalFinanceItem({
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
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'FINANCE_UPSERT',
        resourceType: 'personal-finance',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ personalFinance: saved });
    } catch (error) {
      handleRouteError(res, 'upsertPersonalFinance', error);
    }
  });

  app.delete('/api/clinic/personal-finance/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'personal-finance')) return;
      if (!(await ensurePermission(req, res, 'VIEW_FINANCE'))) return;
      const id = String(req.params.id).trim();
      if (!isSafeResourceId(id)) {
        res.status(400).json({ error: 'Invalid personal finance id' });
        return;
      }
      await dbDeletePersonalFinanceItemById(id);
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'FINANCE_DELETE',
        resourceType: 'personal-finance',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deletePersonalFinance', error);
    }
  });

  // Marketing Campaigns
  app.put('/api/clinic/campaigns/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'campaigns')) return;
      if (!(await ensurePermission(req, res, 'MANAGE_APPOINTMENTS'))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id, 128) ||
        !isNonEmptyString(b.title, 160) ||
        !isNonEmptyString(b.audience, 60) ||
        !['SMS', 'WHATSAPP'].includes(b.channel) ||
        !isNonEmptyString(b.messageTemplate, 2000) ||
        (typeof b.sentAt === 'string' && b.sentAt.trim() !== '' && !isValidIsoDate(b.sentAt))
      ) {
        res.status(400).json({ error: 'Invalid campaign payload' });
        return;
      }
      const saved = await dbUpsertCampaign({
        id,
        title: b.title,
        audience: b.audience,
        channel: b.channel,
        messageTemplate: b.messageTemplate,
        targetCount: isNonNegativeNumber(b.targetCount) ? Math.round(b.targetCount) : 0,
        sentAt: typeof b.sentAt === 'string' ? b.sentAt : null,
        status: ['DRAFT', 'SENT'].includes(b.status) ? b.status : 'DRAFT',
      });
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'CAMPAIGN_UPSERT',
        resourceType: 'campaign',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ campaign: saved });
    } catch (error) {
      handleRouteError(res, 'upsertCampaign', error);
    }
  });

  // Insurances (Strict EDIT_PRICES RBAC)
  app.put('/api/clinic/insurances/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'insurances')) return;
      if (!(await ensurePermission(req, res, 'EDIT_PRICES'))) return;
      const id = String(req.params.id);
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id, 128) ||
        !isNonEmptyString(b.name, 140) ||
        !isNonNegativeNumber(b.coveragePercent) ||
        b.coveragePercent > 100
      ) {
        res.status(400).json({ error: 'Invalid insurance payload' });
        return;
      }
      const saved = await dbUpsertInsuranceProvider({
        id,
        name: b.name,
        coveragePercent: Math.round(b.coveragePercent),
        annualCeiling: isNonNegativeNumber(b.annualCeiling) ? Math.round(b.annualCeiling) : 0,
        contractNumber: typeof b.contractNumber === 'string' ? b.contractNumber : null,
        contactPhone: typeof b.contactPhone === 'string' ? b.contactPhone : null,
        notes: typeof b.notes === 'string' ? b.notes : null,
        active: b.active !== false,
      });
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'INSURANCE_UPSERT',
        resourceType: 'insurance',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ insurance: saved });
    } catch (error) {
      handleRouteError(res, 'upsertInsurance', error);
    }
  });

  app.delete('/api/clinic/insurances/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'insurances')) return;
      if (!(await ensurePermission(req, res, 'EDIT_PRICES'))) return;
      const id = String(req.params.id);
      if (!isSafeResourceId(id, 128)) {
        res.status(400).json({ error: 'Invalid insurance id' });
        return;
      }
      await dbDeleteInsuranceProviderById(id);
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'INSURANCE_DELETE',
        resourceType: 'insurance',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ deleted: true });
    } catch (error) {
      handleRouteError(res, 'deleteInsurance', error);
    }
  });

  // Patient Images (PACS / Radiographs — strict raster MIME + size + safe ID validation)
  app.put('/api/clinic/images/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'clinic-mutation')) return;
      if (!(await ensureActiveUser(req, res))) return;
      const id = String(req.params.id).trim();
      const b = req.body ?? {};
      if (
        !isSafeResourceId(id, 128) ||
        !isSafeResourceId(b.patientId, 128) ||
        !isNonEmptyString(b.title, 160) ||
        !['OPG', 'PA', 'CBCT', 'INTRAORAL', 'DOCUMENT'].includes(b.modality) ||
        !isValidIsoDate(b.date) ||
        !isSafePatientImageDataUrl(b.dataUrl)
      ) {
        res.status(400).json({ error: 'Invalid patient image payload' });
        return;
      }
      const saved = await dbUpsertPatientImage({
        id,
        patientId: b.patientId.trim(),
        title: b.title.trim(),
        modality: b.modality,
        toothNumber: typeof b.toothNumber === 'string' ? b.toothNumber.trim().slice(0, 20) : null,
        date: b.date,
        dataUrl: b.dataUrl,
        notes: typeof b.notes === 'string' ? b.notes.trim().slice(0, 1000) : null,
      });
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'IMAGE_UPSERT',
        resourceType: 'patient_image',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ image: saved });
    } catch (error) {
      handleRouteError(res, 'upsertPatientImage', error);
    }
  });

  app.delete('/api/clinic/images/:id', authGate, async (req: AuthRequest, res) => {
    try {
      if (!enforceRateLimit(req, res, mutationLimiter, 'clinic-mutation')) return;
      if (!(await ensurePermission(req, res, 'MANAGE_STAFF'))) return;
      const id = String(req.params.id).trim();
      if (!isSafeResourceId(id, 128)) {
        res.status(400).json({ error: 'Invalid patient image id' });
        return;
      }
      await dbDeletePatientImageById(id);
      auditTrail.record({
        actorUid: req.user?.uid || 'unknown',
        action: 'IMAGE_DELETE',
        resourceType: 'patient_image',
        resourceId: id,
        outcome: 'SUCCESS',
      });
      res.json({ deleted: true, id });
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

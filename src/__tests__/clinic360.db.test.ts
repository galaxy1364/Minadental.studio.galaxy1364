import 'dotenv/config';
import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import { db } from '../db/index';
import {
  appointments,
  campaigns,
  cheques,
  customReminders,
  doctorPayouts,
  doctors,
  financeTransactions,
  implantCases,
  installmentPlans,
  insurances,
  inventoryItems,
  labOrders,
  patientImages,
  patients,
  personalFinance,
  services,
  staffMembers,
  treatmentRecords,
} from '../db/schema';
import {
  deleteCustomReminderById,
  deleteInsuranceProviderById,
  deleteInventoryItemById,
  deletePatientImageById,
  deletePersonalFinanceItemById,
  deleteServiceTariffById,
  deleteStaffMemberById,
  getClinicSnapshot,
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
} from '../db/clinicQueries';

const hasLiveDb = Boolean(process.env['SQL_HOST'] && process.env['SQL_DB_NAME']);

describe.skipIf(!hasLiveDb)('360° Layer 2 — Live Cloud SQL PostgreSQL End-to-End CRUD Round-Trip', () => {
  it('writes, updates, reads via getClinicSnapshot, and cleanly rolls back synthetic records across all 18 clinical tables', async () => {
    const tag = `t360-${Date.now()}`;
    const ids = {
      patient: `${tag}-pat`,
      doctor: `${tag}-doc`,
      appointment: `${tag}-apt`,
      treatment: `${tag}-trt`,
      payout: `${tag}-pay`,
      installment: `${tag}-ins`,
      cheque: `${tag}-chq`,
      transaction: `${tag}-tx`,
      reminder: `${tag}-rem`,
      lab: `${tag}-lab`,
      implant: `${tag}-imp`,
      inventory: `${tag}-inv`,
      service: `${tag}-srv`,
      staff: `${tag}-stf`,
      personalFinance: `${tag}-pf`,
      campaign: `${tag}-cmp`,
      insurance: `${tag}-insr`,
      image: `${tag}-img`,
    };
    const nowIso = new Date().toISOString();

    try {
      // 1. Create across all 18 domain tables
      await upsertDoctor({
        id: ids.doctor,
        name: 'دکتر تست ۳۶۰',
        specialty: 'ایمپلنتولوژی',
        isManager: false,
        shareModel: 'NET_AFTER_LAB_HALF',
        sharePercent: 50,
        deductLabCost: true,
        defaultFixedFee: 0,
      });

      await upsertInsuranceProvider({
        id: ids.insurance,
        name: 'بیمه تکمیلی تست ۳۶۰',
        coveragePercent: 70,
        annualCeiling: 25_000_000,
        active: true,
      });

      await upsertPatient({
        id: ids.patient,
        fileNumber: `T360-${Date.now().toString().slice(-4)}`,
        firstName: 'بیمار',
        lastName: 'آزمون زنده',
        mobile: '09120003600',
        insuranceId: ids.insurance,
        toothStates: [{ toothNumber: 'UR6', status: 'IMPLANT', notes: 'تست پالمر' }],
      });

      const aptIdemKey = `${tag}-idem-apt`;
      const aptSavedFirst = await upsertAppointment({
        id: ids.appointment,
        patientId: ids.patient,
        doctorId: ids.doctor,
        unitId: 'BLUE',
        date: nowIso,
        durationMinutes: 45,
        status: 'BOOKED',
        type: 'معاینه ۳۶۰',
        trackingCode: 'APT-DB360TST',
        idempotencyKey: aptIdemKey,
      });

      const aptSavedReplay = await upsertAppointment({
        id: `${ids.appointment}-dup`,
        patientId: ids.patient,
        doctorId: ids.doctor,
        unitId: 'BLUE',
        date: nowIso,
        durationMinutes: 45,
        status: 'BOOKED',
        type: 'معاینه ۳۶۰',
        trackingCode: 'APT-OTHER999',
        idempotencyKey: aptIdemKey,
      });
      expect(aptSavedReplay.id).toBe(aptSavedFirst.id);
      expect(aptSavedReplay.trackingCode).toBe('APT-DB360TST');

      const trtIdemKey = `${tag}-idem-trt`;
      const trtSavedFirst = await upsertTreatmentRecord({
        id: ids.treatment,
        patientId: ids.patient,
        doctorId: ids.doctor,
        toothNumber: 'UR6',
        title: 'روکش زیرکونیا',
        category: 'PROSTHESIS',
        date: nowIso,
        fee: 16_000_000,
        labCost: 4_000_000,
        discount: 1_000_000,
        calculatedDoctorShare: 6_000_000,
        trackingCode: 'TRT-DB360TST',
        idempotencyKey: trtIdemKey,
      });

      // Replay with a DIFFERENT id but SAME idempotencyKey -> MUST return original row without creating a duplicate
      const trtSavedReplay = await upsertTreatmentRecord({
        id: `${ids.treatment}-dup`,
        patientId: ids.patient,
        doctorId: ids.doctor,
        toothNumber: 'UR6',
        title: 'روکش زیرکونیا',
        category: 'PROSTHESIS',
        date: nowIso,
        fee: 16_000_000,
        labCost: 4_000_000,
        discount: 1_000_000,
        calculatedDoctorShare: 6_000_000,
        trackingCode: 'TRT-OTHER999',
        idempotencyKey: trtIdemKey,
      });
      expect(trtSavedReplay.id).toBe(trtSavedFirst.id);
      expect(trtSavedReplay.trackingCode).toBe('TRT-DB360TST');

      const poIdemKey = `${tag}-idem-dpo`;
      const poSavedFirst = await upsertDoctorPayout({
        id: ids.payout,
        doctorId: ids.doctor,
        amount: 3_000_000,
        date: nowIso,
        method: 'TRANSFER',
        trackingCode: 'DPO-DB360TST',
        idempotencyKey: poIdemKey,
      });

      const poSavedReplay = await upsertDoctorPayout({
        id: `${ids.payout}-dup`,
        doctorId: ids.doctor,
        amount: 3_000_000,
        date: nowIso,
        method: 'TRANSFER',
        trackingCode: 'DPO-OTHER999',
        idempotencyKey: poIdemKey,
      });
      expect(poSavedReplay.id).toBe(poSavedFirst.id);
      expect(poSavedReplay.trackingCode).toBe('DPO-DB360TST');

      const insIdemKey = `${tag}-idem-ins`;
      const insSavedFirst = await upsertInstallmentPlan({
        id: ids.installment,
        patientId: ids.patient,
        title: 'اقساط تست ۳۶۰',
        totalAmount: 15_000_000,
        downPayment: 5_000_000,
        remainingPrincipal: 10_000_000,
        installmentCount: 2,
        intervalDays: 30,
        startDate: nowIso,
        reminderDaysBefore: 3,
        items: [
          { id: 'i1', index: 1, amount: 5_000_000, dueDate: nowIso, status: 'PENDING', reminderDaysBefore: 3 },
          { id: 'i2', index: 2, amount: 5_000_000, dueDate: nowIso, status: 'PENDING', reminderDaysBefore: 3 },
        ],
        status: 'ACTIVE',
        trackingCode: 'INS-DB360TST',
        idempotencyKey: insIdemKey,
      });

      const insSavedReplay = await upsertInstallmentPlan({
        id: `${ids.installment}-dup`,
        patientId: ids.patient,
        title: 'اقساط تست ۳۶۰',
        totalAmount: 15_000_000,
        downPayment: 5_000_000,
        remainingPrincipal: 10_000_000,
        installmentCount: 2,
        intervalDays: 30,
        startDate: nowIso,
        reminderDaysBefore: 3,
        items: [
          { id: 'i1', index: 1, amount: 5_000_000, dueDate: nowIso, status: 'PENDING', reminderDaysBefore: 3 },
          { id: 'i2', index: 2, amount: 5_000_000, dueDate: nowIso, status: 'PENDING', reminderDaysBefore: 3 },
        ],
        status: 'ACTIVE',
        trackingCode: 'INS-OTHER999',
        idempotencyKey: insIdemKey,
      });
      expect(insSavedReplay.id).toBe(insSavedFirst.id);
      expect(insSavedReplay.trackingCode).toBe('INS-DB360TST');

      const chqIdemKey = `${tag}-idem-chq`;
      const chqSavedFirst = await upsertCheque({
        id: ids.cheque,
        patientId: ids.patient,
        chequeKind: 'GUARANTEE',
        sayadiNumber: '1405999936003600',
        bankName: 'بانک ملت',
        issuerName: 'بیمار آزمون زنده',
        amount: 15_000_000,
        issueDate: nowIso,
        dueDate: nowIso,
        status: 'HELD',
        linkedInstallmentPlanId: ids.installment,
        reminderDaysBefore: 7,
        reminderEnabled: true,
        trackingCode: 'CHQ-DB360TST',
        idempotencyKey: chqIdemKey,
      });

      const chqSavedReplay = await upsertCheque({
        id: `${ids.cheque}-dup`,
        patientId: ids.patient,
        chequeKind: 'GUARANTEE',
        sayadiNumber: '1405999936003600',
        bankName: 'بانک ملت',
        issuerName: 'بیمار آزمون زنده',
        amount: 15_000_000,
        issueDate: nowIso,
        dueDate: nowIso,
        status: 'HELD',
        linkedInstallmentPlanId: ids.installment,
        reminderDaysBefore: 7,
        reminderEnabled: true,
        trackingCode: 'CHQ-OTHER999',
        idempotencyKey: chqIdemKey,
      });
      expect(chqSavedReplay.id).toBe(chqSavedFirst.id);
      expect(chqSavedReplay.trackingCode).toBe('CHQ-DB360TST');

      const txIdemKey = `${tag}-idem-tx`;
      const txSavedFirst = await upsertFinanceTransaction({
        id: ids.transaction,
        patientId: ids.patient,
        treatmentId: ids.treatment,
        doctorId: ids.doctor,
        amount: 5_000_000,
        type: 'PAYMENT',
        method: 'CARD',
        date: nowIso,
        status: 'COMPLETED',
        trackingCode: 'PAY-DB360TST',
        idempotencyKey: txIdemKey,
      });

      const txSavedReplay = await upsertFinanceTransaction({
        id: `${ids.transaction}-dup`,
        patientId: ids.patient,
        treatmentId: ids.treatment,
        doctorId: ids.doctor,
        amount: 5_000_000,
        type: 'PAYMENT',
        method: 'CARD',
        date: nowIso,
        status: 'COMPLETED',
        trackingCode: 'PAY-OTHER999',
        idempotencyKey: txIdemKey,
      });
      expect(txSavedReplay.id).toBe(txSavedFirst.id);
      expect(txSavedReplay.trackingCode).toBe('PAY-DB360TST');

      await upsertCustomReminder({
        id: ids.reminder,
        title: 'یادآوری تست ۳۶۰',
        dueDate: nowIso,
        category: 'FOLLOW_UP',
        patientId: ids.patient,
        daysBefore: 2,
        priority: 'HIGH',
        isDone: false,
      });

      const labIdemKey = `${tag}-idem-lab`;
      const labSavedFirst = await upsertLabOrder({
        id: ids.lab,
        patientId: ids.patient,
        doctorId: ids.doctor,
        toothNumber: 'UR6',
        labName: 'لابراتوار تست ۳۶۰',
        type: 'FIXED',
        sentDate: nowIso,
        expectedDate: nowIso,
        cost: 4_000_000,
        status: 'SENT',
        trackingCode: 'LAB-DB360TST',
        idempotencyKey: labIdemKey,
      });

      const labSavedReplay = await upsertLabOrder({
        id: `${ids.lab}-dup`,
        patientId: ids.patient,
        doctorId: ids.doctor,
        toothNumber: 'UR6',
        labName: 'لابراتوار تست ۳۶۰',
        type: 'FIXED',
        sentDate: nowIso,
        expectedDate: nowIso,
        cost: 4_000_000,
        status: 'SENT',
        trackingCode: 'LAB-OTHER999',
        idempotencyKey: labIdemKey,
      });
      expect(labSavedReplay.id).toBe(labSavedFirst.id);
      expect(labSavedReplay.trackingCode).toBe('LAB-DB360TST');

      const impIdemKey = `${tag}-idem-imp`;
      const impSavedFirst = await upsertImplantCase({
        id: ids.implant,
        patientId: ids.patient,
        doctorId: ids.doctor,
        toothNumber: 'UR6',
        brand: 'Osstem',
        model: 'TSIII',
        stage: 'SURGERY',
        surgeryDate: nowIso,
        nextStageDate: nowIso,
        trackingCode: 'IMP-DB360TST',
        idempotencyKey: impIdemKey,
      });

      const impSavedReplay = await upsertImplantCase({
        id: `${ids.implant}-dup`,
        patientId: ids.patient,
        doctorId: ids.doctor,
        toothNumber: 'UR6',
        brand: 'Osstem',
        model: 'TSIII',
        stage: 'SURGERY',
        surgeryDate: nowIso,
        nextStageDate: nowIso,
        trackingCode: 'IMP-OTHER999',
        idempotencyKey: impIdemKey,
      });
      expect(impSavedReplay.id).toBe(impSavedFirst.id);
      expect(impSavedReplay.trackingCode).toBe('IMP-DB360TST');

      await upsertInventoryItem({
        id: ids.inventory,
        name: 'کامپوزیت تست ۳۶۰',
        category: 'ترمیم',
        stock: 10,
        minStock: 3,
        unit: 'سرنگ',
        unitPrice: 1_500_000,
        lastUpdated: nowIso,
      });

      await upsertServiceTariff({
        id: ids.service,
        title: 'خدمت تست ۳۶۰',
        category: 'GENERAL',
        defaultFee: 2_500_000,
        defaultLabCost: 0,
        durationMinutes: 30,
        active: true,
      });

      await upsertStaffMember({
        id: ids.staff,
        name: 'منشی تست ۳۶۰',
        role: 'SECRETARY',
        email: `${tag}@example.com`,
        mobile: '09120003601',
        active: true,
        canEditPrices: false,
        canViewFinance: true,
        canManageStaff: false,
      });

      await upsertPersonalFinanceItem({
        id: ids.personalFinance,
        kind: 'RENT',
        title: 'اجاره تست ۳۶۰',
        counterparty: 'مالک',
        totalAmount: 30_000_000,
        remainingAmount: 30_000_000,
        monthlyInstallment: 10_000_000,
        dueDate: nowIso,
        status: 'ACTIVE',
      });

      await upsertCampaign({
        id: ids.campaign,
        title: 'کمپین تست ۳۶۰',
        audience: 'ALL',
        channel: 'WHATSAPP',
        messageTemplate: 'سلام بیمار گرامی',
        targetCount: 1,
        status: 'DRAFT',
      });

      await upsertPatientImage({
        id: ids.image,
        patientId: ids.patient,
        title: 'OPG تست ۳۶۰',
        modality: 'OPG',
        date: nowIso,
        dataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
      });

      // 2. Test Update (onConflictDoUpdate) on Patient & LabOrder
      await upsertPatient({
        id: ids.patient,
        fileNumber: `T360-UPD`,
        firstName: 'بیمار',
        lastName: 'بروزرسانی شده',
        mobile: '09120003600',
        insuranceId: ids.insurance,
        toothStates: [{ toothNumber: 'UR6', status: 'CROWN', notes: 'آپدیت پالمر' }],
      });

      await upsertLabOrder({
        id: ids.lab,
        patientId: ids.patient,
        doctorId: ids.doctor,
        toothNumber: 'UR6',
        labName: 'لابراتوار تست ۳۶۰',
        type: 'FIXED',
        sentDate: nowIso,
        expectedDate: nowIso,
        cost: 4_000_000,
        status: 'DELIVERED',
        trackingCode: 'LAB-DB360TST',
        idempotencyKey: labIdemKey,
      });

      // 3. Read full snapshot and verify all 18 records + updates round-tripped intact
      const snap = await getClinicSnapshot();
      const savedPatient = snap.patients.find((p) => p.id === ids.patient);
      const savedLab = snap.labOrders.find((l) => l.id === ids.lab);

      expect(savedPatient?.lastName).toBe('بروزرسانی شده');
      expect(savedPatient?.insuranceId).toBe(ids.insurance);
      expect(Array.isArray(savedPatient?.toothStates)).toBe(true);
      expect(savedLab?.status).toBe('DELIVERED');
      expect(snap.doctors.some((d) => d.id === ids.doctor)).toBe(true);
      const savedApt = snap.appointments.find((a) => a.id === ids.appointment);
      expect(savedApt?.trackingCode).toBe('APT-DB360TST');
      expect(snap.appointments.filter((a) => a.idempotencyKey === `${tag}-idem-apt`).length).toBe(1);
      const savedTrt = snap.treatmentRecords.find((t) => t.id === ids.treatment);
      const savedTx = snap.financeTransactions.find((t) => t.id === ids.transaction);
      expect(savedTrt?.trackingCode).toBe('TRT-DB360TST');
      expect(snap.treatmentRecords.filter((t) => t.idempotencyKey === `${tag}-idem-trt`).length).toBe(1);
      expect(savedTx?.trackingCode).toBe('PAY-DB360TST');
      expect(snap.financeTransactions.filter((t) => t.idempotencyKey === `${tag}-idem-tx`).length).toBe(1);
      const savedIns = snap.installmentPlans.find((p) => p.id === ids.installment);
      const savedChq = snap.cheques.find((c) => c.id === ids.cheque);
      expect(savedIns?.trackingCode).toBe('INS-DB360TST');
      expect(snap.installmentPlans.filter((p) => p.idempotencyKey === `${tag}-idem-ins`).length).toBe(1);
      expect(savedChq?.trackingCode).toBe('CHQ-DB360TST');
      expect(snap.cheques.filter((c) => c.idempotencyKey === `${tag}-idem-chq`).length).toBe(1);
      const savedPayout = snap.doctorPayouts.find((p) => p.id === ids.payout);
      const savedImplant = snap.implantCases.find((c) => c.id === ids.implant);
      expect(savedPayout?.trackingCode).toBe('DPO-DB360TST');
      expect(snap.doctorPayouts.filter((p) => p.idempotencyKey === `${tag}-idem-dpo`).length).toBe(1);
      expect(savedLab?.trackingCode).toBe('LAB-DB360TST');
      expect(snap.labOrders.filter((l) => l.idempotencyKey === `${tag}-idem-lab`).length).toBe(1);
      expect(savedImplant?.trackingCode).toBe('IMP-DB360TST');
      expect(snap.implantCases.filter((c) => c.idempotencyKey === `${tag}-idem-imp`).length).toBe(1);
      expect(snap.financeTransactions.some((t) => t.id === ids.transaction)).toBe(true);
      expect(snap.customReminders.some((r) => r.id === ids.reminder)).toBe(true);
      expect(snap.inventoryItems.some((i) => i.id === ids.inventory)).toBe(true);
      expect(snap.services.some((s) => s.id === ids.service)).toBe(true);
      expect(snap.staffMembers.some((s) => s.id === ids.staff)).toBe(true);
      expect(snap.personalFinance.some((p) => p.id === ids.personalFinance)).toBe(true);
      expect(snap.campaigns.some((c) => c.id === ids.campaign)).toBe(true);
      expect(snap.insurances.some((i) => i.id === ids.insurance)).toBe(true);
      expect(snap.patientImages.some((i) => i.id === ids.image)).toBe(true);
    } finally {
      // 4. Clean rollback in reverse foreign-key order so zero test junk remains in Cloud SQL
      await deletePatientImageById(ids.image).catch(() => {});
      await deleteCustomReminderById(ids.reminder).catch(() => {});
      await deleteInventoryItemById(ids.inventory).catch(() => {});
      await deleteServiceTariffById(ids.service).catch(() => {});
      await deleteStaffMemberById(ids.staff).catch(() => {});
      await deletePersonalFinanceItemById(ids.personalFinance).catch(() => {});
      await db.delete(campaigns).where(eq(campaigns.id, ids.campaign)).catch(() => {});
      await db.delete(financeTransactions).where(eq(financeTransactions.id, ids.transaction)).catch(() => {});
      await db.delete(cheques).where(eq(cheques.id, ids.cheque)).catch(() => {});
      await db.delete(installmentPlans).where(eq(installmentPlans.id, ids.installment)).catch(() => {});
      await db.delete(doctorPayouts).where(eq(doctorPayouts.id, ids.payout)).catch(() => {});
      await db.delete(treatmentRecords).where(eq(treatmentRecords.id, ids.treatment)).catch(() => {});
      await db.delete(labOrders).where(eq(labOrders.id, ids.lab)).catch(() => {});
      await db.delete(implantCases).where(eq(implantCases.id, ids.implant)).catch(() => {});
      await db.delete(appointments).where(eq(appointments.id, ids.appointment)).catch(() => {});
      await db.delete(patients).where(eq(patients.id, ids.patient)).catch(() => {});
      await db.delete(doctors).where(eq(doctors.id, ids.doctor)).catch(() => {});
      await deleteInsuranceProviderById(ids.insurance).catch(() => {});
    }
  }, 25000);
});

import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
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
  users,
} from './schema.ts';

const ADMIN_EMAIL = 'galaxy.mehdi1364@gmail.com';

function wrapDbError(context: string, error: unknown): never {
  console.error(`Database error [${context}]:`, error);
  throw new Error('Database operation failed. Please try again later.', { cause: error });
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  try {
    const role = email.toLowerCase() === ADMIN_EMAIL ? 'ADMIN' : 'STAFF';
    const result = await db
      .insert(users)
      .values({
        uid,
        email,
        displayName: displayName || null,
        role,
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email,
          displayName: displayName || null,
        },
      })
      .returning();
    return result[0];
  } catch (error) {
    wrapDbError('getOrCreateUser', error);
  }
}

export async function getClinicSnapshot() {
  try {
    const [
      doctorRows,
      patientRows,
      appointmentRows,
      treatmentRows,
      payoutRows,
      installmentRows,
      chequeRows,
      transactionRows,
      reminderRows,
      labRows,
      implantRows,
      inventoryRows,
      serviceRows,
      staffRows,
      personalFinanceRows,
      campaignRows,
      insuranceRows,
      imageRows,
    ] = await Promise.all([
      db.select().from(doctors).orderBy(doctors.createdAt),
      db.select().from(patients).orderBy(desc(patients.createdAt)),
      db.select().from(appointments).orderBy(desc(appointments.date)),
      db.select().from(treatmentRecords).orderBy(desc(treatmentRecords.date)),
      db.select().from(doctorPayouts).orderBy(desc(doctorPayouts.date)),
      db.select().from(installmentPlans).orderBy(desc(installmentPlans.createdAt)),
      db.select().from(cheques).orderBy(cheques.dueDate),
      db.select().from(financeTransactions).orderBy(desc(financeTransactions.date)),
      db.select().from(customReminders).orderBy(customReminders.dueDate),
      db.select().from(labOrders).orderBy(desc(labOrders.sentDate)),
      db.select().from(implantCases).orderBy(desc(implantCases.createdAt)),
      db.select().from(inventoryItems).orderBy(inventoryItems.name),
      db.select().from(services).orderBy(services.category, services.title),
      db.select().from(staffMembers).orderBy(staffMembers.createdAt),
      db.select().from(personalFinance).orderBy(personalFinance.dueDate),
      db.select().from(campaigns).orderBy(desc(campaigns.createdAt)),
      db.select().from(insurances).orderBy(insurances.name),
      db.select().from(patientImages).orderBy(desc(patientImages.date)),
    ]);

    const hydratedPatients = patientRows.map((p) => {
      const meta =
        p.profileMetadata && typeof p.profileMetadata === 'object'
          ? (p.profileMetadata as Record<string, unknown>)
          : {};
      return {
        ...meta,
        ...p,
      };
    });

    return {
      doctors: doctorRows,
      patients: hydratedPatients,
      appointments: appointmentRows,
      treatmentRecords: treatmentRows,
      doctorPayouts: payoutRows,
      installmentPlans: installmentRows,
      cheques: chequeRows,
      financeTransactions: transactionRows,
      customReminders: reminderRows,
      labOrders: labRows,
      implantCases: implantRows,
      inventoryItems: inventoryRows,
      services: serviceRows,
      staffMembers: staffRows,
      personalFinance: personalFinanceRows,
      campaigns: campaignRows,
      insurances: insuranceRows,
      patientImages: imageRows,
    };
  } catch (error) {
    wrapDbError('getClinicSnapshot', error);
  }
}

export async function upsertPatient(row: typeof patients.$inferInsert) {
  try {
    const [saved] = await db
      .insert(patients)
      .values(row)
      .onConflictDoUpdate({
        target: patients.id,
        set: {
          fileNumber: row.fileNumber,
          nationalId: row.nationalId ?? null,
          firstName: row.firstName,
          lastName: row.lastName,
          mobile: row.mobile,
          medicalHistory: row.medicalHistory ?? null,
          allergies: row.allergies ?? null,
          notes: row.notes ?? null,
          insuranceId: row.insuranceId ?? null,
          toothStates: row.toothStates ?? null,
          profileMetadata: row.profileMetadata ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertPatient', error);
  }
}

export async function deletePatientById(id: string) {
  try {
    await db.delete(patients).where(eq(patients.id, id));
  } catch (error) {
    wrapDbError('deletePatientById', error);
  }
}

export async function upsertDoctor(row: typeof doctors.$inferInsert) {
  try {
    const [saved] = await db
      .insert(doctors)
      .values(row)
      .onConflictDoUpdate({
        target: doctors.id,
        set: {
          name: row.name,
          specialty: row.specialty,
          isManager: row.isManager ?? false,
          shareModel: row.shareModel,
          sharePercent: row.sharePercent,
          deductLabCost: row.deductLabCost,
          defaultFixedFee: row.defaultFixedFee ?? 0,
          mobile: row.mobile ?? null,
          email: row.email ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertDoctor', error);
  }
}

export async function upsertAppointment(row: typeof appointments.$inferInsert) {
  try {
    if (row.idempotencyKey) {
      const existing = await db
        .select()
        .from(appointments)
        .where(eq(appointments.idempotencyKey, row.idempotencyKey))
        .limit(1);
      if (existing.length > 0 && existing[0].id !== row.id) {
        return existing[0];
      }
    }
    const [saved] = await db
      .insert(appointments)
      .values(row)
      .onConflictDoUpdate({
        target: appointments.id,
        set: {
          patientId: row.patientId ?? null,
          doctorId: row.doctorId ?? null,
          unitId: row.unitId,
          date: row.date,
          durationMinutes: row.durationMinutes,
          status: row.status,
          type: row.type,
          notes: row.notes ?? null,
          tempPatient: row.tempPatient ?? null,
          trackingCode: row.trackingCode ?? null,
          idempotencyKey: row.idempotencyKey ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertAppointment', error);
  }
}

export async function upsertTreatmentRecord(row: typeof treatmentRecords.$inferInsert) {
  try {
    if (row.idempotencyKey) {
      const existing = await db
        .select()
        .from(treatmentRecords)
        .where(eq(treatmentRecords.idempotencyKey, row.idempotencyKey))
        .limit(1);
      if (existing.length > 0 && existing[0].id !== row.id) {
        return existing[0];
      }
    }
    const [saved] = await db
      .insert(treatmentRecords)
      .values(row)
      .onConflictDoUpdate({
        target: treatmentRecords.id,
        set: {
          patientId: row.patientId,
          doctorId: row.doctorId,
          toothNumber: row.toothNumber ?? null,
          title: row.title,
          category: row.category,
          date: row.date,
          fee: row.fee,
          labCost: row.labCost,
          discount: row.discount ?? 0,
          overrideShareModel: row.overrideShareModel ?? null,
          fixedDoctorFee: row.fixedDoctorFee ?? null,
          calculatedDoctorShare: row.calculatedDoctorShare,
          notes: row.notes ?? null,
          trackingCode: row.trackingCode ?? null,
          idempotencyKey: row.idempotencyKey ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertTreatmentRecord', error);
  }
}

export async function upsertDoctorPayout(row: typeof doctorPayouts.$inferInsert) {
  try {
    if (row.idempotencyKey) {
      const existing = await db
        .select()
        .from(doctorPayouts)
        .where(eq(doctorPayouts.idempotencyKey, row.idempotencyKey))
        .limit(1);
      if (existing.length > 0 && existing[0].id !== row.id) {
        return existing[0];
      }
    }
    const [saved] = await db
      .insert(doctorPayouts)
      .values(row)
      .onConflictDoUpdate({
        target: doctorPayouts.id,
        set: {
          doctorId: row.doctorId,
          amount: row.amount,
          date: row.date,
          method: row.method,
          notes: row.notes ?? null,
          trackingCode: row.trackingCode ?? null,
          idempotencyKey: row.idempotencyKey ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertDoctorPayout', error);
  }
}

export async function upsertInstallmentPlan(row: typeof installmentPlans.$inferInsert) {
  try {
    if (row.idempotencyKey) {
      const existing = await db
        .select()
        .from(installmentPlans)
        .where(eq(installmentPlans.idempotencyKey, row.idempotencyKey))
        .limit(1);
      if (existing.length > 0 && existing[0].id !== row.id) {
        return existing[0];
      }
    }
    const [saved] = await db
      .insert(installmentPlans)
      .values(row)
      .onConflictDoUpdate({
        target: installmentPlans.id,
        set: {
          patientId: row.patientId,
          title: row.title,
          totalAmount: row.totalAmount,
          downPayment: row.downPayment,
          remainingPrincipal: row.remainingPrincipal,
          installmentCount: row.installmentCount,
          intervalDays: row.intervalDays,
          startDate: row.startDate,
          reminderDaysBefore: row.reminderDaysBefore,
          guaranteeChequeId: row.guaranteeChequeId ?? null,
          items: row.items,
          status: row.status,
          notes: row.notes ?? null,
          trackingCode: row.trackingCode ?? null,
          idempotencyKey: row.idempotencyKey ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertInstallmentPlan', error);
  }
}

export async function upsertCheque(row: typeof cheques.$inferInsert) {
  try {
    if (row.idempotencyKey) {
      const existing = await db
        .select()
        .from(cheques)
        .where(eq(cheques.idempotencyKey, row.idempotencyKey))
        .limit(1);
      if (existing.length > 0 && existing[0].id !== row.id) {
        return existing[0];
      }
    }
    const [saved] = await db
      .insert(cheques)
      .values(row)
      .onConflictDoUpdate({
        target: cheques.id,
        set: {
          patientId: row.patientId,
          chequeKind: row.chequeKind,
          sayadiNumber: row.sayadiNumber,
          serialNumber: row.serialNumber ?? null,
          bankName: row.bankName,
          issuerName: row.issuerName,
          issuerMobile: row.issuerMobile ?? null,
          amount: row.amount,
          issueDate: row.issueDate,
          dueDate: row.dueDate,
          status: row.status,
          linkedInstallmentPlanId: row.linkedInstallmentPlanId ?? null,
          reminderDaysBefore: row.reminderDaysBefore,
          reminderEnabled: row.reminderEnabled,
          clearedDate: row.clearedDate ?? null,
          notes: row.notes ?? null,
          trackingCode: row.trackingCode ?? null,
          idempotencyKey: row.idempotencyKey ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertCheque', error);
  }
}

export async function upsertFinanceTransaction(row: typeof financeTransactions.$inferInsert) {
  try {
    if (row.idempotencyKey) {
      const existing = await db
        .select()
        .from(financeTransactions)
        .where(eq(financeTransactions.idempotencyKey, row.idempotencyKey))
        .limit(1);
      if (existing.length > 0 && existing[0].id !== row.id) {
        return existing[0];
      }
    }
    const [saved] = await db
      .insert(financeTransactions)
      .values(row)
      .onConflictDoUpdate({
        target: financeTransactions.id,
        set: {
          patientId: row.patientId,
          treatmentId: row.treatmentId ?? null,
          doctorId: row.doctorId ?? null,
          chequeId: row.chequeId ?? null,
          installmentPlanId: row.installmentPlanId ?? null,
          description: row.description ?? null,
          amount: row.amount,
          type: row.type,
          method: row.method,
          date: row.date,
          status: row.status,
          trackingCode: row.trackingCode ?? null,
          idempotencyKey: row.idempotencyKey ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertFinanceTransaction', error);
  }
}

export async function upsertCustomReminder(row: typeof customReminders.$inferInsert) {
  try {
    const [saved] = await db
      .insert(customReminders)
      .values(row)
      .onConflictDoUpdate({
        target: customReminders.id,
        set: {
          title: row.title,
          description: row.description ?? null,
          dueDate: row.dueDate,
          category: row.category,
          patientId: row.patientId ?? null,
          daysBefore: row.daysBefore,
          priority: row.priority,
          isDone: row.isDone,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertCustomReminder', error);
  }
}

export async function deleteCustomReminderById(id: string) {
  try {
    await db.delete(customReminders).where(eq(customReminders.id, id));
  } catch (error) {
    wrapDbError('deleteCustomReminderById', error);
  }
}

export async function upsertLabOrder(row: typeof labOrders.$inferInsert) {
  try {
    if (row.idempotencyKey) {
      const existing = await db
        .select()
        .from(labOrders)
        .where(eq(labOrders.idempotencyKey, row.idempotencyKey))
        .limit(1);
      if (existing.length > 0 && existing[0].id !== row.id) {
        return existing[0];
      }
    }
    const [saved] = await db
      .insert(labOrders)
      .values(row)
      .onConflictDoUpdate({
        target: labOrders.id,
        set: {
          patientId: row.patientId,
          doctorId: row.doctorId ?? null,
          toothNumber: row.toothNumber ?? null,
          labName: row.labName,
          labPhone: row.labPhone ?? null,
          type: row.type,
          sentDate: row.sentDate,
          expectedDate: row.expectedDate,
          receivedDate: row.receivedDate ?? null,
          cost: row.cost ?? 0,
          status: row.status,
          notes: row.notes ?? null,
          trackingCode: row.trackingCode ?? null,
          idempotencyKey: row.idempotencyKey ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertLabOrder', error);
  }
}

export async function upsertImplantCase(row: typeof implantCases.$inferInsert) {
  try {
    if (row.idempotencyKey) {
      const existing = await db
        .select()
        .from(implantCases)
        .where(eq(implantCases.idempotencyKey, row.idempotencyKey))
        .limit(1);
      if (existing.length > 0 && existing[0].id !== row.id) {
        return existing[0];
      }
    }
    const [saved] = await db
      .insert(implantCases)
      .values(row)
      .onConflictDoUpdate({
        target: implantCases.id,
        set: {
          patientId: row.patientId,
          doctorId: row.doctorId ?? null,
          toothNumber: row.toothNumber,
          brand: row.brand,
          model: row.model ?? null,
          stage: row.stage,
          surgeryDate: row.surgeryDate ?? null,
          nextStageDate: row.nextStageDate ?? null,
          complication: row.complication ?? null,
          notes: row.notes ?? null,
          trackingCode: row.trackingCode ?? null,
          idempotencyKey: row.idempotencyKey ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertImplantCase', error);
  }
}

export async function upsertInventoryItem(row: typeof inventoryItems.$inferInsert) {
  try {
    const [saved] = await db
      .insert(inventoryItems)
      .values(row)
      .onConflictDoUpdate({
        target: inventoryItems.id,
        set: {
          name: row.name,
          category: row.category,
          barcode: row.barcode ?? null,
          stock: row.stock,
          minStock: row.minStock,
          unit: row.unit,
          unitPrice: row.unitPrice,
          expiryDate: row.expiryDate ?? null,
          supplier: row.supplier ?? null,
          lastUpdated: row.lastUpdated,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertInventoryItem', error);
  }
}

export async function deleteInventoryItemById(id: string) {
  try {
    await db.delete(inventoryItems).where(eq(inventoryItems.id, id));
  } catch (error) {
    wrapDbError('deleteInventoryItemById', error);
  }
}

export async function upsertServiceTariff(row: typeof services.$inferInsert) {
  try {
    const [saved] = await db
      .insert(services)
      .values(row)
      .onConflictDoUpdate({
        target: services.id,
        set: {
          title: row.title,
          category: row.category,
          defaultFee: row.defaultFee,
          defaultLabCost: row.defaultLabCost,
          durationMinutes: row.durationMinutes,
          active: row.active,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertServiceTariff', error);
  }
}

export async function deleteServiceTariffById(id: string) {
  try {
    await db.delete(services).where(eq(services.id, id));
  } catch (error) {
    wrapDbError('deleteServiceTariffById', error);
  }
}

export async function upsertStaffMember(row: typeof staffMembers.$inferInsert) {
  try {
    const [saved] = await db
      .insert(staffMembers)
      .values(row)
      .onConflictDoUpdate({
        target: staffMembers.id,
        set: {
          name: row.name,
          role: row.role,
          email: row.email,
          mobile: row.mobile,
          active: row.active,
          canEditPrices: row.canEditPrices,
          canViewFinance: row.canViewFinance,
          canManageStaff: row.canManageStaff,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertStaffMember', error);
  }
}

export async function deleteStaffMemberById(id: string) {
  try {
    await db.delete(staffMembers).where(eq(staffMembers.id, id));
  } catch (error) {
    wrapDbError('deleteStaffMemberById', error);
  }
}

export async function upsertPersonalFinanceItem(row: typeof personalFinance.$inferInsert) {
  try {
    const [saved] = await db
      .insert(personalFinance)
      .values(row)
      .onConflictDoUpdate({
        target: personalFinance.id,
        set: {
          kind: row.kind,
          title: row.title,
          counterparty: row.counterparty,
          totalAmount: row.totalAmount,
          remainingAmount: row.remainingAmount,
          monthlyInstallment: row.monthlyInstallment ?? 0,
          dueDate: row.dueDate,
          status: row.status,
          notes: row.notes ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertPersonalFinanceItem', error);
  }
}

export async function deletePersonalFinanceItemById(id: string) {
  try {
    await db.delete(personalFinance).where(eq(personalFinance.id, id));
  } catch (error) {
    wrapDbError('deletePersonalFinanceItemById', error);
  }
}

export async function upsertCampaign(row: typeof campaigns.$inferInsert) {
  try {
    const [saved] = await db
      .insert(campaigns)
      .values(row)
      .onConflictDoUpdate({
        target: campaigns.id,
        set: {
          title: row.title,
          audience: row.audience,
          channel: row.channel,
          messageTemplate: row.messageTemplate,
          targetCount: row.targetCount,
          sentAt: row.sentAt ?? null,
          status: row.status,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertCampaign', error);
  }
}

export async function upsertInsuranceProvider(row: typeof insurances.$inferInsert) {
  try {
    const [saved] = await db
      .insert(insurances)
      .values(row)
      .onConflictDoUpdate({
        target: insurances.id,
        set: {
          name: row.name,
          coveragePercent: row.coveragePercent,
          annualCeiling: row.annualCeiling,
          contractNumber: row.contractNumber ?? null,
          contactPhone: row.contactPhone ?? null,
          notes: row.notes ?? null,
          active: row.active,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertInsuranceProvider', error);
  }
}

export async function deleteInsuranceProviderById(id: string) {
  try {
    await db.delete(insurances).where(eq(insurances.id, id));
  } catch (error) {
    wrapDbError('deleteInsuranceProviderById', error);
  }
}

export async function upsertPatientImage(row: typeof patientImages.$inferInsert) {
  try {
    const [saved] = await db
      .insert(patientImages)
      .values(row)
      .onConflictDoUpdate({
        target: patientImages.id,
        set: {
          patientId: row.patientId,
          title: row.title,
          modality: row.modality,
          toothNumber: row.toothNumber ?? null,
          date: row.date,
          dataUrl: row.dataUrl,
          notes: row.notes ?? null,
        },
      })
      .returning();
    return saved;
  } catch (error) {
    wrapDbError('upsertPatientImage', error);
  }
}

export async function deletePatientImageById(id: string) {
  try {
    await db.delete(patientImages).where(eq(patientImages.id, id));
  } catch (error) {
    wrapDbError('deletePatientImageById', error);
  }
}

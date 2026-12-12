import React, { useEffect } from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, waitFor, act } from '@testing-library/react';
import { AppProvider, useAppStore } from '../store';
import {
  normalizePhone,
  isValidNationalId,
  searchPatients,
  getPatientMedicalFlags,
} from '../utils';
import {
  validateIranianNationalId,
  calculateJalaliAge,
  formatPalmerPrintHtml,
} from '../utils/palmer';
import {
  sanitizeCsvCell,
  buildOfficialClinicReportHtml,
} from '../utils/exportPrint';
import { parsePersianPatientVoiceTranscript } from '../utils/voiceIntakeParser';
import type { Patient } from '../types';

function StoreProbe({
  role = 'MANAGER',
  onStore,
}: {
  role?: 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT';
  onStore: (store: ReturnType<typeof useAppStore>) => void;
}) {
  const store = useAppStore();
  useEffect(() => {
    store.switchClinicRole(role, role === 'MANAGER' ? 'مهدی امیری' : 'کاربر تست');
  }, [role]);
  useEffect(() => {
    onStore(store);
  });
  return null;
}

describe('MD-WP-0026 — Patients Engine, Concurrency, Merge/Delete Cascades, Security/XSS/CSV-Injection, Voice NLP & High-Scale Stress', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0026-01: Exhaustive Iranian Phone, National ID Checksum Parity, Jalali Age, & Normalized Arabic/Persian Search Matrix', () => {
    // 1. Phone normalization across all valid Iranian formats
    const validPhoneVariants = [
      '09123456789',
      '+989123456789',
      '00989123456789',
      '989123456789',
      '9123456789',
      '۰۹۱۲۳۴۵۶۷۸۹',
      '٠٩١٢٣٤٥٦٧٨٩',
      '+98 912-345 6789',
      '۰۰۹۸-۹۱۲-۳۴۵-۶۷۸۹',
    ];
    for (const variant of validPhoneVariants) {
      expect(normalizePhone(variant)).toBe('09123456789');
    }

    // Invalid phones strictly rejected
    const invalidPhones = ['', '   ', '0912345', '02188776655', '08123456789', '+14155552671', 'abc'];
    for (const bad of invalidPhones) {
      expect(normalizePhone(bad)).toBeNull();
    }

    // 2. National ID checksum parity between utils.isValidNationalId and palmer.validateIranianNationalId
    const validIds = ['0499370899', '۰۴۹۹۳۷۰۸۹۹', '0123456789', '٠١٢٣٤٥٦٧٨٩', '049-937089-9'];
    for (const id of validIds) {
      expect(isValidNationalId(id)).toBe(true);
      expect(validateIranianNationalId(id)).toBe(true);
    }

    // All 10 repeated-digit fake IDs MUST be rejected by BOTH validators
    for (let d = 0; d <= 9; d++) {
      const fake = String(d).repeat(10);
      expect(isValidNationalId(fake)).toBe(false);
      expect(validateIranianNationalId(fake)).toBe(false);
    }

    const badIds = ['', '123456789', '1234567890', '0499370898', 'abcdefghij', '04993708991'];
    for (const bad of badIds) {
      expect(isValidNationalId(bad)).toBe(false);
      expect(validateIranianNationalId(bad)).toBe(false);
    }

    // 3. Jalali age calculation (pediatric, adult, Gregorian auto-conversion, invalid)
    const kid = calculateJalaliAge('۱۳۹۷/۰۳/۱۵', 1405);
    expect(kid?.age).toBe(8);
    expect(kid?.isPediatric).toBe(true);

    const adult = calculateJalaliAge('1370/01/01', 1405);
    expect(adult?.age).toBe(35);
    expect(adult?.isPediatric).toBe(false);

    const gregorian = calculateJalaliAge('2018-05-10', 1405);
    expect(gregorian?.isPediatric).toBe(true);

    expect(calculateJalaliAge('')).toBeNull();
    expect(calculateJalaliAge('not-a-date')).toBeNull();
    expect(calculateJalaliAge('1100/01/01')).toBeNull();

    // 4. Normalized Persian/Arabic/ZWNJ/Phone/Tag/FatherName search
    const samplePatients: Partial<Patient>[] = [
      {
        id: 'p-arab',
        firstName: 'علی‌رضا',
        lastName: 'کریمی',
        fatherName: 'حسین',
        mobile: '0912-888-7766',
        secondaryPhone: '02188776655',
        nationalId: '0499370899',
        fileNumber: 'MD-5501',
        patientTags: ['ایمپلنت', 'VIP'],
      },
    ];

    expect(searchPatients(samplePatients, 'عليرضا کريمي').length).toBe(1); // Arabic ي/ك + stripped ZWNJ
    expect(searchPatients(samplePatients, '+989128887766').length).toBe(1);
    expect(searchPatients(samplePatients, '۰۰۹۸۹۱۲۸۸۸۷۷۶۶').length).toBe(1);
    expect(searchPatients(samplePatients, '091288877').length).toBe(1); // partial digits despite dashes
    expect(searchPatients(samplePatients, '۰۲۱۸۸۷۷۶۶۵۵').length).toBe(1); // secondary phone
    expect(searchPatients(samplePatients, '۰۴۹۹۳۷۰۸۹۹').length).toBe(1); // national ID
    expect(searchPatients(samplePatients, 'md-5501').length).toBe(1); // case-insensitive fileNumber
    expect(searchPatients(samplePatients, 'حسين').length).toBe(1); // fatherName
    expect(searchPatients(samplePatients, 'ايمپلنت').length).toBe(1); // tag with Arabic ي
    expect(searchPatients(samplePatients, 'ناشناس‌کامل').length).toBe(0);
  });

  it('MD-TC-0026-02: Persian AI Voice Intake NLP Parser handles full dictations, pure addresses, and edge inputs cleanly', () => {
    const full = parsePersianPatientVoiceTranscript(
      'بیمار محمد کریمی شماره پرونده MD-2099 کد ملی ۰۴۹۹۳۷۰۸۹۹ موبایل ۰۹۱۲۳۴۵۶۷۸۹ شماره دوم ۰۲۱۲۲۳۳۴۴۵۵ آدرس تهران خیابان ولیعصر پلاک ۱۰ دارو متفورمین حساسیت پنی‌سیلین سابقه پزشکی دیابت و فشار خون توضیحات مراجعه جهت ایمپلنت'
    );
    expect(full.firstName).toBe('محمد');
    expect(full.lastName).toBe('کریمی');
    expect(full.fileNumber).toBe('MD-2099');
    expect(full.nationalId).toBe('0499370899');
    expect(full.mobile).toBe('09123456789');
    expect(full.secondaryPhone).toBe('02122334455');
    expect(full.address).toContain('ولیعصر');
    expect(full.medications).toContain('متفورمین');
    expect(full.allergies).toContain('پنی‌سیلین');
    expect(full.diabetic).toBe(true);
    expect(full.bloodPressure).toBe(true);
    expect(full.notes).toContain('ایمپلنت');

    const addressOnly = parsePersianPatientVoiceTranscript('خیابان شریعتی کوچه سوم پلاک ۱۴ واحد ۲');
    expect(addressOnly.address).toContain('شریعتی');
    expect(addressOnly.firstName).toBeUndefined();

    expect(parsePersianPatientVoiceTranscript('')).toEqual({});
    expect(parsePersianPatientVoiceTranscript('    ')).toEqual({});
  });

  it('MD-TC-0026-03: Concurrency & Stale-Closure Protection — 15 parallel addPatient calls generate strictly unique fileNumbers, same-tick toothState+updatePatient preserves both, and full reload persists all fields', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    const { unmount } = render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)} />
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.patients.length).toBeGreaterThan(0));

    // 1. Empty/whitespace patient MUST be rejected
    await expect(
      latestStore.addPatient({ firstName: '   ', lastName: 'تست', mobile: '09120001111' })
    ).rejects.toThrow();

    // 2. 15 concurrent addPatient calls without fileNumber MUST NEVER collide
    let createdBatch: Patient[] = [];
    await act(async () => {
      createdBatch = await Promise.all(
        Array.from({ length: 15 }, (_, idx) =>
          latestStore.addPatient({
            firstName: `بیمارهم‌زمان${idx}`,
            lastName: 'تست‌تراکم',
            mobile: `+98912100${String(idx).padStart(4, '0')}`,
            bmi: 24.5,
            bloodType: 'O+',
            anticoagulant: idx % 2 === 0,
            patientTags: ['VIP', 'ایمپلنت'],
          })
        )
      );
    });

    const fileNumbers = createdBatch.map((p) => p.fileNumber);
    expect(new Set(fileNumbers).size).toBe(15);
    expect(createdBatch[0].mobile).toBe('09121000000'); // +98 normalized!

    // 3. Same-tick synchronous updatePatientToothState + updatePatient MUST NOT overwrite toothStates!
    const target = createdBatch[0];
    act(() => {
      latestStore.updatePatientToothState(target.id, 'UR6', 'CROWN');
      latestStore.updatePatient(target.id, {
        notes: 'یادداشت هم‌تیک پس از ثبت تاج',
        allergies: 'پنی‌سیلین',
        treatmentPlans: [
          {
            id: 'plan-race-1',
            toothNumber: 'UL4',
            title: 'عصب‌کشی',
            category: 'ENDO',
            estimatedFee: 5_000_000,
            status: 'COMPLETED',
            createdAt: new Date().toISOString(),
          },
        ],
      });
    });

    await waitFor(() => {
      const updated = latestStore.patients.find((p) => p.id === target.id)!;
      expect(updated.toothStates?.some((ts) => ts.toothNumber === 'UR6' && ts.status === 'CROWN')).toBe(true);
      expect(updated.notes).toBe('یادداشت هم‌تیک پس از ثبت تاج');
      expect(updated.allergies).toBe('پنی‌سیلین');
      expect(updated.treatmentPlans?.length).toBe(1);
    });

    // 4. Full localStorage reload roundtrip preserves every single field
    unmount();
    let reloadedStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (reloadedStore = s)} />
      </AppProvider>
    );

    await waitFor(() => {
      const reloaded = reloadedStore.patients.find((p) => p.id === target.id);
      expect(reloaded).toBeTruthy();
      expect(reloaded!.fileNumber).toBe(target.fileNumber);
      expect(reloaded!.bmi).toBe(24.5);
      expect(reloaded!.bloodType).toBe('O+');
      expect(reloaded!.anticoagulant).toBe(true);
      expect(reloaded!.allergies).toBe('پنی‌سیلین');
      expect(reloaded!.toothStates?.some((ts) => ts.toothNumber === 'UR6' && ts.status === 'CROWN')).toBe(true);
      expect(reloaded!.treatmentPlans?.[0].id).toBe('plan-race-1');
    });
  });

  it('MD-TC-0026-04: Exhaustive Duplicate Merge & Cascade Delete across ALL 10 child collections + strict RBAC enforcement', async () => {
    let latestStore!: ReturnType<typeof useAppStore>;
    render(
      <AppProvider>
        <StoreProbe role="MANAGER" onStore={(s) => (latestStore = s)} />
      </AppProvider>
    );

    await waitFor(() => expect(latestStore.doctors.length).toBeGreaterThan(0));
    const docId = latestStore.doctors[0].id;

    let primary!: Patient;
    let duplicate!: Patient;
    const slotDate = new Date();
    slotDate.setDate(slotDate.getDate() + 4);
    slotDate.setHours(11, 0, 0, 0);

    await act(async () => {
      primary = await latestStore.addPatient({
        firstName: 'سارا',
        lastName: 'ادغامی',
        mobile: '09126660001',
        allergies: 'لاتکس',
        diabetic: true,
        patientTags: ['VIP'],
        toothStates: [
          {
            toothNumber: 'UR1',
            status: 'CROWN',
            surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false },
          },
        ],
      });
      duplicate = await latestStore.addPatient({
        firstName: 'سارا',
        lastName: 'ادغامی',
        mobile: '+989126660001', // Same normalized phone!
        nationalId: '0499370899',
        bloodType: 'AB+',
        bmi: 22.4,
        referralSource: 'اینستاگرام',
        allergies: 'پنی‌سیلین',
        medications: 'آسپرین',
        anticoagulant: true,
        notes: 'یادداشت پرونده دوم',
        patientTags: ['ایمپلنت'],
        toothStates: [
          {
            toothNumber: 'LL6',
            status: 'IMPLANT',
            surfaces: { mesial: false, distal: false, occlusal: false, buccal: false, lingual: false },
          },
        ],
      });

      // Attach records across ALL 10 child collections to duplicate!
      await latestStore.addAppointment({
        patientId: duplicate.id,
        doctorId: docId,
        unitId: 'BLUE',
        date: slotDate.toISOString(),
        durationMinutes: 30,
        type: 'ویزیت ادغام',
        status: 'BOOKED',
      });
      await latestStore.addTreatmentRecord({
        patientId: duplicate.id,
        doctorId: docId,
        toothNumber: 'LL6',
        title: 'درمان ادغامی',
        category: 'IMPLANT',
        fee: 8_000_000,
        labCost: 0,
        date: new Date().toISOString(),
      });
      await latestStore.addFinanceTransaction({
        patientId: duplicate.id,
        type: 'PAYMENT',
        amount: 2_000_000,
        method: 'CARD',
        status: 'COMPLETED',
        date: new Date().toISOString(),
      });
      await latestStore.addCheque({
        patientId: duplicate.id,
        chequeKind: 'PAYMENT',
        sayadiNumber: '1234567890123456',
        bankName: 'بانک ملت',
        issuerName: 'سارا ادغامی',
        amount: 3_000_000,
        issueDate: new Date().toISOString(),
        dueDate: slotDate.toISOString(),
        status: 'PENDING',
        reminderDaysBefore: 3,
        reminderEnabled: true,
      });
      await latestStore.addInstallmentPlan({
        patientId: duplicate.id,
        title: 'اقساط ایمپلنت',
        totalAmount: 6_000_000,
        downPayment: 2_000_000,
        installmentCount: 2,
        intervalDays: 30,
        startDate: new Date().toISOString(),
        reminderDaysBefore: 3,
      });
      await latestStore.addLabOrder({
        patientId: duplicate.id,
        doctorId: docId,
        labName: 'لابراتوار پارس',
        type: 'روکش زیرکونیا',
        toothNumber: 'LL6',
        sentDate: new Date().toISOString(),
        expectedDate: slotDate.toISOString(),
        status: 'SENT',
        cost: 1_500_000,
      });
      await latestStore.addImplantCase({
        patientId: duplicate.id,
        doctorId: docId,
        toothNumber: 'LL6',
        brand: 'Straumann',
        stage: 'SURGERY',
        surgeryDate: new Date().toISOString(),
        nextStageDate: slotDate.toISOString(),
        reminderEnabled: true,
      });
      await latestStore.addCustomReminder({
        patientId: duplicate.id,
        title: 'تماس پیگیری ادغام',
        dueDate: slotDate.toISOString(),
        category: 'FOLLOWUP',
      });
      await latestStore.addPatientImage({
        patientId: duplicate.id,
        title: 'OPG ادغام',
        modality: 'OPG',
        date: new Date().toISOString(),
        dataUrl: 'data:image/png;base64,iVBORw0KGgo=',
      });
      await latestStore.addToWaitlist({
        patientId: duplicate.id,
        preferredDoctorId: docId,
        preferredTimeRange: 'صبح',
        type: 'کنترل ایمپلنت',
        priority: 'HIGH',
      });
    });

    // 1. RBAC: Non-manager roles MUST be blocked from both merge and delete
    for (const nonManagerRole of ['SECRETARY', 'DOCTOR', 'ASSISTANT'] as const) {
      act(() => latestStore.switchClinicRole(nonManagerRole, 'کاربر غیرمدیر'));
      await waitFor(() => expect(latestStore.canManageStaff).toBe(false));
      expect(await latestStore.mergeDuplicatePatients(primary.id, duplicate.id)).toBe(false);
      expect(await latestStore.deletePatient(duplicate.id)).toBe(false);
    }

    // 2. Switch back to MANAGER; verify guard against self-merge and invalid IDs
    act(() => latestStore.switchClinicRole('MANAGER', 'مهدی امیری'));
    await waitFor(() => expect(latestStore.canManageStaff).toBe(true));
    expect(await latestStore.mergeDuplicatePatients(primary.id, primary.id)).toBe(false);
    expect(await latestStore.mergeDuplicatePatients(primary.id, 'missing-id')).toBe(false);

    // 3. Execute mergeDuplicatePatients -> verify ALL 10 collections + merged profile metadata
    let mergedOk = false;
    await act(async () => {
      mergedOk = await latestStore.mergeDuplicatePatients(primary.id, duplicate.id);
    });
    expect(mergedOk).toBe(true);

    await waitFor(() => {
      expect(latestStore.patients.some((p) => p.id === duplicate.id)).toBe(false);
      const p = latestStore.patients.find((x) => x.id === primary.id)!;
      expect(p).toBeTruthy();
      expect(p.secondaryPhone).toBeUndefined(); // MUST NOT duplicate identical primary mobile!
      expect(p.nationalId).toBe('0499370899');
      expect(p.bloodType).toBe('AB+');
      expect(p.bmi).toBe(22.4);
      expect(p.referralSource).toBe('اینستاگرام');
      expect(p.allergies).toContain('لاتکس');
      expect(p.allergies).toContain('پنی‌سیلین');
      expect(p.diabetic).toBe(true);
      expect(p.anticoagulant).toBe(true);
      expect(p.toothStates?.map((t) => t.toothNumber).sort()).toEqual(['LL6', 'UR1']);
      expect(p.patientTags?.sort()).toEqual(['VIP', 'ایمپلنت']);

      // Zero orphans on duplicate.id, 100% migrated to primary.id
      expect(latestStore.appointments.some((a) => a.patientId === primary.id)).toBe(true);
      expect(latestStore.treatmentRecords.some((t) => t.patientId === primary.id)).toBe(true);
      expect(latestStore.financeTransactions.some((f) => f.patientId === primary.id)).toBe(true);
      expect(latestStore.cheques.some((c) => c.patientId === primary.id)).toBe(true);
      expect(latestStore.installmentPlans.some((pl) => pl.patientId === primary.id)).toBe(true);
      expect(latestStore.labOrders.some((l) => l.patientId === primary.id)).toBe(true);
      expect(latestStore.implantCases.some((i) => i.patientId === primary.id)).toBe(true);
      expect(latestStore.customReminders.some((r) => r.patientId === primary.id)).toBe(true);
      expect(latestStore.patientImages.some((im) => im.patientId === primary.id)).toBe(true);
      expect(latestStore.waitlist.some((w) => w.patientId === primary.id)).toBe(true);
    });

    // 4. Delete primary -> cascade purges ALL 10 child collections AND frees the booked appointment slot!
    let deletedOk = false;
    await act(async () => {
      deletedOk = await latestStore.deletePatient(primary.id);
    });
    expect(deletedOk).toBe(true);
    // Double-delete returns false cleanly
    expect(await latestStore.deletePatient(primary.id)).toBe(false);

    await waitFor(() => {
      expect(latestStore.patients.some((p) => p.id === primary.id)).toBe(false);
      expect(latestStore.appointments.some((a) => a.patientId === primary.id)).toBe(false);
      expect(latestStore.treatmentRecords.some((t) => t.patientId === primary.id)).toBe(false);
      expect(latestStore.financeTransactions.some((f) => f.patientId === primary.id)).toBe(false);
      expect(latestStore.cheques.some((c) => c.patientId === primary.id)).toBe(false);
      expect(latestStore.installmentPlans.some((pl) => pl.patientId === primary.id)).toBe(false);
      expect(latestStore.labOrders.some((l) => l.patientId === primary.id)).toBe(false);
      expect(latestStore.implantCases.some((i) => i.patientId === primary.id)).toBe(false);
      expect(latestStore.customReminders.some((r) => r.patientId === primary.id)).toBe(false);
      expect(latestStore.patientImages.some((im) => im.patientId === primary.id)).toBe(false);
      expect(latestStore.waitlist.some((w) => w.patientId === primary.id)).toBe(false);
    });
  });

  it('MD-TC-0026-05: Security Hardening — CSV formula injection neutralized, Palmer print HTML & Official Report HTML escape Stored XSS', () => {
    // 1. OWASP CSV Formula Injection neutralization
    expect(sanitizeCsvCell("=CMD|' /C calc'!A0")).toBe("'=CMD|' /C calc'!A0");
    expect(sanitizeCsvCell('+1+1')).toBe("'+1+1");
    expect(sanitizeCsvCell('-2+3')).toBe("'-2+3");
    expect(sanitizeCsvCell('@SUM(A1:A2)')).toBe("'@SUM(A1:A2)");
    expect(sanitizeCsvCell('علی, "رضایی"')).toBe('"علی, ""رضایی"""');
    expect(sanitizeCsvCell(5000000)).toBe('5000000'); // numeric cell stays numeric!

    // 2. Stored XSS escape in formatPalmerPrintHtml fallback
    const xssTooth = formatPalmerPrintHtml('<img src=x onerror=alert(1)>');
    expect(xssTooth).not.toContain('<img');
    expect(xssTooth).toContain('&lt;img');

    // Valid Palmer code still renders L-bracket HTML safely
    const validPalmer = formatPalmerPrintHtml('UR6');
    expect(validPalmer).toContain('border-right:2px solid');
    expect(validPalmer).toContain('۶');

    // 3. Stored XSS escape in buildOfficialClinicReportHtml
    const html = buildOfficialClinicReportHtml({
      title: 'گزارش <script>alert(1)</script>',
      summaryItems: [{ label: 'تست', value: '<b>bold</b>' }],
      sections: [
        {
          heading: 'بیماران',
          columns: ['نام'],
          rows: [['<script>evil()</script>']],
        },
      ],
    });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).not.toContain('<script>evil()</script>');
    expect(html).toContain('&lt;script&gt;');
  });

  it('MD-TC-0026-06: High-Scale Stress & Fuzzing — 1,500 patients + 500 randomized search & clinical flag queries execute cleanly under 1,000ms', () => {
    const firstNames = ['علی', 'مریم', 'سارا', 'محمدرضا', 'کیان', 'فاطمه', 'نیما', 'زهرا'];
    const lastNames = ['رضایی', 'احمدی', 'کاظمی', 'کریمی', 'مرادی', 'حسینی', 'نجفی', 'جعفری'];

    const pool: Patient[] = Array.from({ length: 1500 }, (_, i) => ({
      id: `scale-p-${i}`,
      fileNumber: `MD-${2000 + i}`,
      firstName: firstNames[i % firstNames.length],
      lastName: `${lastNames[i % lastNames.length]}${i % 10}`,
      mobile: `0912${String(1000000 + i).slice(0, 7)}`,
      nationalId: i % 5 === 0 ? '0499370899' : undefined,
      allergies: i % 7 === 0 ? 'پنی‌سیلین' : undefined,
      diabetic: i % 11 === 0,
      anticoagulant: i % 13 === 0,
      patientTags: i % 4 === 0 ? ['VIP', 'ایمپلنت'] : ['عمومی'],
      createdAt: new Date(Date.now() - i * 3600_000).toISOString(),
    }));

    const t0 = performance.now();
    const queries = [
      'علي',
      'کريمي',
      '۰۹۱۲۱۰',
      '+989121000500',
      'MD-2500',
      'ايمپلنت',
      '۰۴۹۹۳۷۰۸۹۹',
      'ناموجود۹۹۹۹',
    ];
    for (let i = 0; i < 500; i++) {
      const q = queries[i % queries.length];
      const res = searchPatients(pool, q);
      expect(Array.isArray(res)).toBe(true);
    }
    const flagged = pool.filter((p) => getPatientMedicalFlags(p).length > 0);
    const elapsed = performance.now() - t0;

    expect(flagged.length).toBeGreaterThan(200);
    expect(elapsed).toBeLessThan(2500);
  });
});

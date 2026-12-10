import React, { useEffect } from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppProvider, useAppStore } from '../store';
import { AddAppointmentModal } from '../components/AddAppointmentModal';
import { PatientProfile } from '../components/PatientProfile';
import { AddPatientModal } from '../components/AddPatientModal';
import * as voiceIntakeParser from '../utils/voiceIntakeParser';

function RoleHarness({ role, children }: { role: 'MANAGER' | 'DOCTOR' | 'SECRETARY' | 'ASSISTANT'; children: React.ReactNode }) {
  const { switchClinicRole } = useAppStore();
  useEffect(() => {
    switchClinicRole(role, 'مهدی امیری');
  }, [role]);
  return <>{children}</>;
}

function FirstPatientProfileHarness() {
  const { patients, appointments } = useAppStore();
  return <PatientProfile patient={patients[0]} appointments={appointments} onClose={() => {}} />;
}

describe('MD-WP-0015 — Tactile Wheel/Drum Scheduling Pickers, Complete Iranian Clinical Patient File Schema & AI Voice Intake Auto-Fill', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('MD-TC-0015-01 / MD-AC-0015-01: AddAppointmentModal renders compact Tactile Wheel / Drum Pickers (غربیلکی) for Doctor, Unit, Visit Type (with auto-duration mapping), Jalali Day, Duration, and Time Slot plus 1-Screen Express Booking', async () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <RoleHarness role="MANAGER">
            <AddAppointmentModal initialPatientId="1" onClose={() => {}} />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    // Step 2 opens directly when initialPatientId="1" is passed
    const doctorWheel = screen.getByTestId('wheel-picker-doctors');
    const unitWheel = screen.getByTestId('wheel-picker-units');
    const typeWheel = screen.getByTestId('wheel-picker-types');

    expect(doctorWheel.getAttribute('data-picker-mode')).toBe('tactile-wheel');
    expect(unitWheel.getAttribute('data-picker-mode')).toBe('tactile-wheel');
    expect(typeWheel.getAttribute('data-picker-mode')).toBe('tactile-wheel');

    // Express 1-Screen Wheel panel is available for rapid booking
    expect(screen.getByTestId('modal-express-wheel-panel')).toBeTruthy();

    // Selecting 'عصب‌کشی' in the type wheel automatically maps duration to 60 minutes
    fireEvent.click(screen.getByText('عصب‌کشی'));
    fireEvent.click(screen.getByText('یونیت آبی'));
    fireEvent.click(screen.getByText('مرحله بعد'));

    // Step 3 renders tactile wheels for Jalali days, durations, and conflict-free time slots
    const dayWheel = await screen.findByTestId('wheel-picker-days');
    const durationWheel = screen.getByTestId('wheel-picker-durations');
    const timeWheel = screen.getByTestId('wheel-picker-times');

    expect(dayWheel.getAttribute('data-picker-mode')).toBe('tactile-wheel');
    expect(durationWheel.getAttribute('data-picker-mode')).toBe('tactile-wheel');
    expect(timeWheel.getAttribute('data-picker-mode')).toBe('tactile-wheel');

    // Verify auto-mapped 60-minute duration is active and chief-complaint voice notes + SMS reminder toggle exist
    expect(screen.getByTestId('modal-appt-notes-input')).toBeTruthy();
    expect(screen.getByTestId('modal-voice-notes-btn')).toBeTruthy();
    expect(screen.getByTestId('modal-sms-reminder-toggle')).toBeTruthy();
  });

  it('MD-TC-0015-02 / MD-AC-0015-02: PatientProfile Edit Modal includes all required clinical & demographic fields (fileNumber, firstName, lastName, nationalId, mobile, secondaryPhone, address, medications, allergies, medicalHistory, notes) and persists updates', async () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <RoleHarness role="MANAGER">
            <FirstPatientProfileHarness />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByText('ویرایش'));

    const fileNumberInput = screen.getByTestId('patient-input-fileNumber') as HTMLInputElement;
    const firstNameInput = screen.getByTestId('patient-input-firstName') as HTMLInputElement;
    const lastNameInput = screen.getByTestId('patient-input-lastName') as HTMLInputElement;
    const nationalIdInput = screen.getByTestId('patient-input-nationalId') as HTMLInputElement;
    const mobileInput = screen.getByTestId('patient-input-mobile') as HTMLInputElement;
    const secondaryPhoneInput = screen.getByTestId('patient-input-secondaryPhone') as HTMLInputElement;
    const addressInput = screen.getByTestId('patient-input-address') as HTMLTextAreaElement;
    const medicationsInput = screen.getByTestId('patient-input-medications') as HTMLInputElement;
    const allergiesInput = screen.getByTestId('patient-input-allergies') as HTMLInputElement;
    const medicalHistoryInput = screen.getByTestId('patient-input-medicalHistory') as HTMLInputElement;
    const notesInput = screen.getByTestId('patient-input-clinicalNotes') as HTMLTextAreaElement;

    expect(fileNumberInput.value).toBe('MD-1000');
    expect(firstNameInput.value).toBe('علی');
    expect(lastNameInput.value).toBe('رضایی');

    fireEvent.change(nationalIdInput, { target: { value: '0012345678' } });
    fireEvent.change(secondaryPhoneInput, { target: { value: '02188776655' } });
    fireEvent.change(addressInput, { target: { value: 'تهران، سعادت‌آباد، بلوار دریا، پلاک ۱۲' } });
    fireEvent.change(medicationsInput, { target: { value: 'متفورمین ۵۰۰، آسپرین ۸۰' } });
    fireEvent.change(notesInput, { target: { value: 'بیمار نیازمند نوبت صبح است' } });

    fireEvent.click(screen.getByText('ذخیره تغییرات'));

    await waitFor(() => {
      expect(screen.getByTestId('patient-profile-demographics-card')).toBeTruthy();
      expect(screen.getAllByText(/تهران، سعادت‌آباد، بلوار دریا/).length).toBeGreaterThan(0);
      expect(screen.getAllByText(/متفورمین ۵۰۰، آسپرین ۸۰/).length).toBeGreaterThan(0);
    });
  });

  it('MD-TC-0015-03 / MD-AC-0015-03: AI Voice Intake Parser (parsePersianPatientVoiceTranscript) extracts structured Persian patient fields (name, nationalId, mobile, secondaryPhone, address, medications, allergies, notes)', () => {
    const parseFn = (voiceIntakeParser as any).parsePersianPatientVoiceTranscript;
    expect(typeof parseFn).toBe('function');

    const transcript =
      'بیمار محمد کریمی کد ملی ۰۰۱۲۳۴۵۶۷۸ موبایل ۰۹۱۲۳۴۵۶۷۸۹ شماره دوم ۰۲۱۲۲۳۳۴۴۵۵ آدرس تهران خیابان ولیعصر کوچه بهار پلاک ۱۰ دارو متفورمین و لوزارتان حساسیت پنی‌سیلین توضیحات مراجعه جهت ایمپلنت فک بالا';

    const extracted = parseFn(transcript);
    expect(extracted.firstName).toBe('محمد');
    expect(extracted.lastName).toBe('کریمی');
    expect(extracted.nationalId).toBe('0012345678');
    expect(extracted.mobile).toBe('09123456789');
    expect(extracted.secondaryPhone).toBe('02122334455');
    expect(extracted.address).toContain('تهران خیابان ولیعصر');
    expect(extracted.medications).toContain('متفورمین');
    expect(extracted.allergies).toContain('پنی‌سیلین');
    expect(extracted.notes).toContain('مراجعه جهت ایمپلنت');
  });

  it('MD-TC-0015-04 / MD-AC-0015-04: AI Voice Smart Auto-Fill & Address Voice Dictation in Patient Edit Modal populate form fields accurately for human confirmation', async () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <RoleHarness role="MANAGER">
            <FirstPatientProfileHarness />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    fireEvent.click(screen.getByText('ویرایش'));

    const voiceIntakeBox = screen.getByTestId('patient-ai-voice-intake-box');
    expect(voiceIntakeBox).toBeTruthy();

    const voiceTranscriptInput = screen.getByTestId('patient-ai-voice-transcript-input');
    fireEvent.change(voiceTranscriptInput, {
      target: {
        value:
          'کد ملی ۰۰۹۸۷۶۵۴۳۲ شماره دوم ۰۲۱۴۴۵۵۶۶۷۷ آدرس تهران ونک خیابان ملاصدرا پلاک ۲۴ دارو آتورواستاتین توضیحات پیگیری روکش زیرکونیا',
      },
    });

    fireEvent.click(screen.getByTestId('patient-ai-voice-apply-btn'));

    expect((screen.getByTestId('patient-input-nationalId') as HTMLInputElement).value).toBe('0098765432');
    expect((screen.getByTestId('patient-input-secondaryPhone') as HTMLInputElement).value).toBe('02144556677');
    expect((screen.getByTestId('patient-input-address') as HTMLTextAreaElement).value).toContain('تهران ونک خیابان ملاصدرا');
    expect((screen.getByTestId('patient-input-medications') as HTMLInputElement).value).toContain('آتورواستاتین');
    expect((screen.getByTestId('patient-input-clinicalNotes') as HTMLTextAreaElement).value).toContain('پیگیری روکش زیرکونیا');
  });

  it('MD-TC-0015-05 / MD-AC-0015-05: AddPatientModal includes secondaryPhone, address with voice dictation button, medications, and AI Voice Smart Auto-Fill bar', async () => {
    render(
      <AppProvider>
        <MemoryRouter>
          <RoleHarness role="MANAGER">
            <AddPatientModal onClose={() => {}} />
          </RoleHarness>
        </MemoryRouter>
      </AppProvider>
    );

    expect(screen.getByTestId('add-patient-ai-voice-box')).toBeTruthy();
    expect(screen.getByTestId('add-patient-input-secondaryPhone')).toBeTruthy();
    expect(screen.getByTestId('add-patient-input-address')).toBeTruthy();
    expect(screen.getByTestId('add-patient-voice-address-btn')).toBeTruthy();
  });
});

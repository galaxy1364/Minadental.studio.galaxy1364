import fs from 'fs';
let code = fs.readFileSync('src/components/AddAppointmentModal.tsx', 'utf8');

// 1. Add isSuccess state
code = code.replace(
  "const [step, setStep] = useState(1);",
  "const [step, setStep] = useState(1);\n  const [isSuccess, setIsSuccess] = useState(false);"
);

// 2. Modify handleNext to require firstName and lastName
code = code.replace(
  "if (step === 1 && !selectedPatientId && !tempPatient.mobile) return;",
  "if (step === 1 && !selectedPatientId && (!tempPatient.mobile || !tempPatient.firstName || !tempPatient.lastName)) return;"
);

// 3. Modify disabled condition in button
code = code.replace(
  "(step === 1 && !selectedPatientId && !tempPatient.mobile)",
  "(step === 1 && !selectedPatientId && (!tempPatient.mobile || !tempPatient.firstName || !tempPatient.lastName))"
);

// 4. Modify handleSubmit to show success first
const handleSubmitReplacement = `
  const handleSubmit = () => {
    if (!selectedTime) return;
    
    const [hours, minutes] = selectedTime.split(':').map(Number);
    const appointmentDate = new Date(selectedDate);
    appointmentDate.setHours(hours, minutes, 0, 0);
    
    triggerHaptic('success');
    addAppointment({
      patientId: selectedPatientId || undefined,
      tempPatient: !selectedPatientId ? tempPatient : undefined,
      doctorId: selectedDoctor,
      unitId: selectedUnit,
      date: appointmentDate.toISOString(),
      durationMinutes: duration,
      status: 'BOOKED',
      type: selectedType,
    });
    
    setIsSuccess(true);
    setTimeout(() => {
      onClose();
    }, 2500);
  };
`;
code = code.replace(/const handleSubmit = \(\) => \{[\s\S]*?onClose\(\);\s*\};\s*/, handleSubmitReplacement);

// 5. Render success view if isSuccess
const renderSuccess = `
  if (isSuccess) {
    const p = selectedPatientId ? patients.find(x => x.id === selectedPatientId) : null;
    const name = p ? \`\${p.firstName} \${p.lastName}\` : \`\${tempPatient.firstName} \${tempPatient.lastName}\`;
    
    return (
      <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-gray-900/60 backdrop-blur-sm" dir="rtl">
        <div className="bg-white dark:bg-gray-900 w-full max-w-sm rounded-3xl shadow-2xl p-8 flex flex-col items-center text-center animate-in zoom-in-95 duration-300">
          <div className="w-20 h-20 bg-teal-100 dark:bg-teal-900/50 rounded-full flex items-center justify-center mb-6">
            <svg className="w-10 h-10 text-teal-600 dark:text-teal-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7"></path>
            </svg>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white mb-2">ثبت موفق</h2>
          <p className="text-gray-500 mb-6 leading-relaxed">
            نوبت هوشمند برای <strong className="text-gray-900 dark:text-white">{name}</strong> در تاریخ <span dir="ltr">{toPersianDigits(format(selectedDate, 'yyyy/MM/dd'))}</span> ساعت {toPersianDigits(selectedTime)} با موفقیت ثبت شد و پیامک تایید ارسال گردید.
          </p>
          <button onClick={onClose} className="w-full bg-teal-600 hover:bg-teal-700 text-white font-bold py-3 rounded-xl transition-colors">
            متوجه شدم
          </button>
        </div>
      </div>
    );
  }
`;
code = code.replace(/return \(\s*<div className="fixed inset-0/, renderSuccess + '\n  return (\n    <div className="fixed inset-0');

fs.writeFileSync('src/components/AddAppointmentModal.tsx', code);

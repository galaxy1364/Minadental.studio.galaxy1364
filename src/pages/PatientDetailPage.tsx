import React from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAppStore } from '../store';
import { PatientProfile } from '../components/PatientProfile';

export default function PatientDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { patients, appointments } = useAppStore();

  const patient = patients.find((p) => p.id === id);

  if (!patient) {
    return (
      <div className="p-8 text-center space-y-4" dir="rtl" data-testid="patient-not-found-state">
        <p className="font-black text-slate-800 dark:text-white">پرونده بیمار مورد نظر یافت نشد.</p>
        <button
          type="button"
          onClick={() => navigate('/patients')}
          className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold"
        >
          بازگشت به لیست بیماران
        </button>
      </div>
    );
  }

  return (
    <PatientProfile
      patient={patient}
      appointments={appointments}
      onClose={() => {
        if (typeof window !== 'undefined' && window.history.length > 1) {
          navigate(-1);
        } else {
          navigate('/patients');
        }
      }}
    />
  );
}

import React, { useState, useRef } from 'react';
import { useAppStore } from '../store';
import { Image as ImageIcon, Upload, Trash2, X, ZoomIn } from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { formatJalaliShort } from '../utils/financeEngine';
import { PatientImage } from '../types';

function compressImageToDataUrl(file: File, maxDim = 1024): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return reject(new Error('Canvas error'));
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };
      img.onerror = reject;
      img.src = String(reader.result);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function Imaging() {
  const { patients, patientImages, addPatientImage, deletePatientImage } = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);

  const [selectedPatientId, setSelectedPatientId] = useState<string>('ALL');
  const [lightboxImg, setLightboxImg] = useState<PatientImage | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  const [form, setForm] = useState({
    patientId: patients[0]?.id || '',
    title: '',
    modality: 'OPG' as PatientImage['modality'],
    toothNumber: '',
    notes: '',
    dataUrl: '',
  });

  const filtered =
    selectedPatientId === 'ALL'
      ? patientImages
      : patientImages.filter((i) => i.patientId === selectedPatientId);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setForm((p) => ({ ...p, dataUrl, title: p.title || file.name.replace(/\.[^/.]+$/, '') }));
    } catch (err) {
      console.error('Image compression failed', err);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.patientId || !form.title.trim() || !form.dataUrl) return;
    triggerHaptic('success');
    await addPatientImage({
      patientId: form.patientId,
      title: form.title.trim(),
      modality: form.modality,
      toothNumber: form.toothNumber.trim() || undefined,
      date: new Date().toISOString(),
      dataUrl: form.dataUrl,
      notes: form.notes.trim() || undefined,
    });
    setIsUploadOpen(false);
    setForm({ patientId: patients[0]?.id || '', title: '', modality: 'OPG', toothNumber: '', notes: '', dataUrl: '' });
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-cyan-100 dark:bg-cyan-900/40 text-cyan-600 dark:text-cyan-300 flex items-center justify-center">
              <ImageIcon className="w-5 h-5" />
            </div>
            آرشیو رادیوگرافی و تصویربرداری (PACS)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            بارگذاری و مشاهده OPG، PA، CBCT و عکس‌های داخل دهانی متصل به پرونده بیمار
          </p>
        </div>
        <button
          onClick={() => setIsUploadOpen(true)}
          className="bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-cyan-600/20"
        >
          <Upload className="w-4 h-4" />
          بارگذاری تصویر / گرافی
        </button>
      </div>

      {/* Patient Filter */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        <button
          onClick={() => setSelectedPatientId('ALL')}
          className={cn(
            'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border',
            selectedPatientId === 'ALL'
              ? 'bg-cyan-600 text-white border-cyan-600'
              : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
          )}
        >
          همه بیماران ({toPersianDigits(patientImages.length)})
        </button>
        {patients.map((p) => (
          <button
            key={p.id}
            onClick={() => setSelectedPatientId(p.id)}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border',
              selectedPatientId === p.id
                ? 'bg-cyan-600 text-white border-cyan-600'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {p.firstName} {p.lastName}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-3xl p-12 text-center border border-dashed border-slate-200 dark:border-slate-700">
          <ImageIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">هنوز رادیوگرافی یا تصویری ثبت نشده است</p>
          <p className="text-xs text-slate-500 mt-1">برای ثبت OPG یا عکس درمان روی «بارگذاری تصویر» کلیک کنید.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((img) => {
            const p = patients.find((x) => x.id === img.patientId);
            return (
              <div key={img.id} className="bg-white dark:bg-slate-800 rounded-2xl overflow-hidden border border-slate-100 dark:border-slate-700 shadow-sm">
                <div className="relative group cursor-pointer" onClick={() => setLightboxImg(img)}>
                  <img src={img.dataUrl} alt={img.title} className="w-full h-48 object-cover bg-slate-950" />
                  <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 transition-colors flex items-center justify-center">
                    <ZoomIn className="w-7 h-7 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-900/75 text-white text-[10px] font-bold">
                    {img.modality}
                  </span>
                </div>
                <div className="p-3.5 flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white">{img.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {p ? `${p.firstName} ${p.lastName}` : 'بیمار'} {img.toothNumber ? `• دندان ${img.toothNumber}` : ''}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-1">{formatJalaliShort(img.date)}</p>
                  </div>
                  <button
                    onClick={() => deletePatientImage(img.id)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-red-600"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <div className="fixed inset-0 z-[100] bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white dark:bg-slate-900 w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800">
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <h3 className="font-black text-base">بارگذاری تصویر / رادیوگرافی</h3>
              <button onClick={() => setIsUploadOpen(false)} className="p-1.5 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="p-5 space-y-3">
              <select
                required
                value={form.patientId}
                onChange={(e) => setForm((p) => ({ ...p, patientId: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>{p.firstName} {p.lastName} ({toPersianDigits(p.fileNumber)})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={form.modality}
                  onChange={(e) => setForm((p) => ({ ...p, modality: e.target.value as any }))}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  <option value="OPG">گرافی OPG</option>
                  <option value="PA">تک‌دندان PA</option>
                  <option value="CBCT">سی‌بی‌سی‌تی CBCT</option>
                  <option value="INTRAORAL">عکس داخل دهانی</option>
                  <option value="DOCUMENT">مدرک / رضایت‌نامه</option>
                </select>
                <input
                  placeholder="شماره دندان (اختیاری)"
                  dir="ltr"
                  value={form.toothNumber}
                  onChange={(e) => setForm((p) => ({ ...p, toothNumber: e.target.value }))}
                  className="px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-mono"
                />
              </div>
              <input
                required
                placeholder="عنوان تصویر (مثال: OPG قبل از ایمپلنت)"
                value={form.title}
                onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <div
                onClick={() => fileRef.current?.click()}
                className="border-2 border-dashed border-cyan-300 dark:border-cyan-800 rounded-2xl p-4 text-center cursor-pointer hover:bg-cyan-50/40 dark:hover:bg-cyan-900/10"
              >
                {form.dataUrl ? (
                  <img src={form.dataUrl} alt="preview" className="max-h-40 mx-auto rounded-xl" />
                ) : (
                  <div className="space-y-1">
                    <Upload className="w-7 h-7 text-cyan-600 mx-auto" />
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">انتخاب فایل تصویر از گالری یا دوربین</p>
                  </div>
                )}
              </div>
              <input ref={fileRef} type="file" accept="image/*" onChange={handleFileChange} className="hidden" />
              <button
                type="submit"
                disabled={!form.dataUrl}
                className="w-full py-3 rounded-xl bg-cyan-600 hover:bg-cyan-700 disabled:opacity-50 text-white font-bold text-sm"
              >
                ذخیره در آرشیو بیمار
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Lightbox */}
      {lightboxImg && (
        <div
          className="fixed inset-0 z-[120] bg-slate-950/90 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <button className="self-end p-2 rounded-full bg-white/10 text-white mb-2">
            <X className="w-5 h-5" />
          </button>
          <img
            src={lightboxImg.dataUrl}
            alt={lightboxImg.title}
            className="max-h-[80vh] max-w-full rounded-2xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
          <p className="text-white text-sm font-bold mt-3">{lightboxImg.title} ({lightboxImg.modality})</p>
        </div>
      )}
    </div>
  );
}

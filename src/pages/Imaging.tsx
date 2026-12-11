import React, { useState, useRef, useMemo } from 'react';
import { useAppStore } from '../store';
import { Image as ImageIcon, Upload, Trash2, X, ZoomIn, ZoomOut, Download, Search } from 'lucide-react';
import { cn, toPersianDigits, toEnglishDigits, triggerHaptic } from '../utils';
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

const MODALITY_OPTIONS: Array<{ id: 'ALL' | PatientImage['modality']; label: string }> = [
  { id: 'ALL', label: 'همه گرافی‌ها' },
  { id: 'OPG', label: 'OPG' },
  { id: 'PA', label: 'تک‌دندان PA' },
  { id: 'CBCT', label: 'CBCT' },
  { id: 'INTRAORAL', label: 'داخل دهانی' },
  { id: 'DOCUMENT', label: 'مدرک' },
];

export default function Imaging() {
  const { patients, patientImages, addPatientImage, deletePatientImage } = useAppStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const submittingRef = useRef(false);

  const [selectedPatientId, setSelectedPatientId] = useState<string>('ALL');
  const [selectedModality, setSelectedModality] = useState<'ALL' | PatientImage['modality']>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [lightboxImg, setLightboxImg] = useState<PatientImage | null>(null);
  const [isLightboxZoomed, setIsLightboxZoomed] = useState(false);
  const [isUploadOpen, setIsUploadOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [form, setForm] = useState({
    patientId: patients[0]?.id || '',
    title: '',
    modality: 'OPG' as PatientImage['modality'],
    toothNumber: '',
    notes: '',
    dataUrl: '',
  });

  const patientMap = useMemo(() => {
    const map = new Map<string, (typeof patients)[number]>();
    for (const p of patients) map.set(p.id, p);
    return map;
  }, [patients]);

  const filtered = useMemo(() => {
    const q = toEnglishDigits(searchQuery.trim().toLowerCase());
    return patientImages.filter((img) => {
      if (selectedPatientId !== 'ALL' && img.patientId !== selectedPatientId) return false;
      if (selectedModality !== 'ALL' && img.modality !== selectedModality) return false;
      if (!q) return true;
      const p = patientMap.get(img.patientId);
      const haystack = toEnglishDigits(
        `${img.title} ${img.modality} ${img.toothNumber || ''} ${p ? `${p.firstName} ${p.lastName} ${p.fileNumber}` : ''}`.toLowerCase()
      );
      return haystack.includes(q);
    });
  }, [patientImages, selectedPatientId, selectedModality, searchQuery, patientMap]);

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
    if (submittingRef.current) return;
    if (!form.patientId || !form.title.trim() || !form.dataUrl) return;
    submittingRef.current = true;
    try {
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
    } finally {
      submittingRef.current = false;
    }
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
          type="button"
          onClick={() => setIsUploadOpen(true)}
          className="bg-cyan-600 hover:bg-cyan-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold flex items-center gap-2 shadow-lg shadow-cyan-600/20"
        >
          <Upload className="w-4 h-4" />
          بارگذاری تصویر / گرافی
        </button>
      </div>

      {/* Search & Patient Dropdown + Modality Chips */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-7 relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            data-testid="imaging-search-input"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی عنوان گرافی، نام بیمار، شماره پرونده یا دندان..."
            className="w-full pr-9 pl-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium outline-none focus:border-cyan-500"
          />
        </div>
        <select
          value={selectedPatientId}
          onChange={(e) => setSelectedPatientId(e.target.value)}
          aria-label="فیلتر بیمار"
          className="sm:col-span-5 px-3 py-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold outline-none focus:border-cyan-500"
        >
          <option value="ALL">همه بیماران ({toPersianDigits(patientImages.length)} تصویر)</option>
          {patients.slice(0, 200).map((p) => (
            <option key={p.id} value={p.id}>
              {p.firstName} {p.lastName} ({toPersianDigits(p.fileNumber)})
            </option>
          ))}
        </select>
      </div>

      {/* Modality Filter Chips */}
      <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
        {MODALITY_OPTIONS.map((m) => (
          <button
            key={m.id}
            type="button"
            data-testid={`imaging-modality-${m.id}`}
            onClick={() => {
              triggerHaptic('light');
              setSelectedModality(m.id);
            }}
            className={cn(
              'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors',
              selectedModality === m.id
                ? 'bg-cyan-600 text-white border-cyan-600'
                : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            )}
          >
            {m.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-800 rounded-3xl p-12 text-center border border-dashed border-slate-200 dark:border-slate-700">
          <ImageIcon className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
            {patientImages.length === 0
              ? 'هنوز رادیوگرافی یا تصویری ثبت نشده است'
              : 'تصویری مطابق فیلتر جستجو یافت نشد'}
          </p>
          <p className="text-xs text-slate-500 mt-1">برای ثبت OPG یا عکس درمان روی «بارگذاری تصویر» کلیک کنید.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((img) => {
            const p = patientMap.get(img.patientId);
            const isConfirming = confirmDeleteId === img.id;
            return (
              <div key={img.id} className="bg-white dark:bg-slate-800 rounded-2xl overflow-hidden border border-slate-100 dark:border-slate-700 shadow-sm">
                <div
                  className="relative group cursor-pointer"
                  onClick={() => {
                    setIsLightboxZoomed(false);
                    setLightboxImg(img);
                  }}
                >
                  <img src={img.dataUrl} alt={img.title} className="w-full h-48 object-cover bg-slate-950" />
                  <div className="absolute inset-0 bg-slate-900/0 group-hover:bg-slate-900/35 transition-colors flex items-center justify-center">
                    <ZoomIn className="w-7 h-7 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                  </div>
                  <span className="absolute top-2 right-2 px-2 py-0.5 rounded-lg bg-slate-900/75 text-white text-[10px] font-bold">
                    {img.modality}
                  </span>
                </div>
                <div className="p-3.5 flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">{img.title}</h3>
                    <p className="text-xs text-slate-500 mt-0.5 truncate">
                      {p ? `${p.firstName} ${p.lastName}` : 'بیمار'} {img.toothNumber ? `• دندان ${img.toothNumber}` : ''}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-1">{formatJalaliShort(img.date)}</p>
                  </div>

                  {isConfirming ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        data-testid="imaging-confirm-delete-btn"
                        onClick={() => {
                          triggerHaptic('warning');
                          deletePatientImage(img.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold"
                      >
                        تأیید حذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-bold"
                      >
                        انصراف
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      data-testid="imaging-delete-btn"
                      aria-label="حذف تصویر بالینی"
                      onClick={() => setConfirmDeleteId(img.id)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Upload Modal */}
      {isUploadOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsUploadOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-base">بارگذاری تصویر / رادیوگرافی</h3>
              <button type="button" onClick={() => setIsUploadOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3">
              <select
                required
                value={form.patientId}
                onChange={(e) => setForm((p) => ({ ...p, patientId: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              >
                {patients.slice(0, 200).map((p) => (
                  <option key={p.id} value={p.id}>{p.firstName} {p.lastName} ({toPersianDigits(p.fileNumber)})</option>
                ))}
              </select>
              <div className="grid grid-cols-2 gap-2.5">
                <select
                  value={form.modality}
                  onChange={(e) => setForm((p) => ({ ...p, modality: e.target.value as PatientImage['modality'] }))}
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
          className="fixed inset-0 z-[120] bg-slate-950/92 flex flex-col items-center justify-center p-4"
          onClick={() => setLightboxImg(null)}
        >
          <div className="w-full max-w-4xl flex items-center justify-between mb-3" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setIsLightboxZoomed((z) => !z)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold flex items-center gap-1.5"
              >
                {isLightboxZoomed ? <ZoomOut className="w-4 h-4" /> : <ZoomIn className="w-4 h-4" />}
                {isLightboxZoomed ? 'بزرگ‌نمایی عادی' : 'بزرگ‌نمایی دقیق'}
              </button>
              <a
                href={lightboxImg.dataUrl}
                download={`${lightboxImg.title.replace(/\s+/g, '_')}_${lightboxImg.modality}.jpg`}
                className="px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-4 h-4" />
                دانلود تصویر
              </a>
            </div>
            <button
              type="button"
              onClick={() => setLightboxImg(null)}
              className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="overflow-auto max-h-[78vh] max-w-full rounded-2xl" onClick={(e) => e.stopPropagation()}>
            <img
              src={lightboxImg.dataUrl}
              alt={lightboxImg.title}
              className={cn(
                'rounded-2xl shadow-2xl transition-transform duration-200',
                isLightboxZoomed ? 'scale-150 origin-center cursor-zoom-out' : 'max-h-[75vh] max-w-full cursor-zoom-in'
              )}
              onClick={() => setIsLightboxZoomed((z) => !z)}
            />
          </div>
          <p className="text-white text-sm font-bold mt-3">{lightboxImg.title} ({lightboxImg.modality})</p>
        </div>
      )}
    </div>
  );
}

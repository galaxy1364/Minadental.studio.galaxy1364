import React, { useState, useMemo } from 'react';
import { useAppStore } from '../store';
import {
  Package,
  AlertTriangle,
  Plus,
  Search,
  ArrowDownToLine,
  ArrowUpFromLine,
  Trash2,
  X,
  Calendar,
  Printer,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { formatJalaliShort, parseNumericInput } from '../utils/financeEngine';
import { printOfficialClinicReport } from '../utils/exportPrint';
import { InventoryItem } from '../types';

const CATEGORIES = ['همه', 'مواد ترمیمی', 'دارو و بی‌حسی', 'قطعات ایمپلنت', 'مصرفی عمومی', 'ابزار و تجهیزات'];

export default function Inventory() {
  const { inventoryItems, addInventoryItem, adjustInventoryStock, deleteInventoryItem } = useAppStore();

  const [category, setCategory] = useState('همه');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [adjustTarget, setAdjustTarget] = useState<InventoryItem | null>(null);
  const [adjustMode, setAdjustMode] = useState<'IN' | 'OUT'>('IN');
  const [adjustQty, setAdjustQty] = useState('1');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    category: 'مواد ترمیمی',
    barcode: '',
    stock: '10',
    minStock: '5',
    unit: 'عدد',
    unitPrice: '500000',
    expiryDays: '180',
    supplier: '',
  });

  const stats = useMemo(() => {
    const lowStock = inventoryItems.filter((i) => i.stock <= i.minStock).length;
    const totalValue = inventoryItems.reduce((sum, i) => sum + i.stock * (i.unitPrice || 0), 0);
    const expiringSoon = inventoryItems.filter((i) => {
      if (!i.expiryDate) return false;
      const diff = (new Date(i.expiryDate).getTime() - Date.now()) / 86400000;
      return diff <= 30;
    }).length;
    return { lowStock, totalValue, expiringSoon };
  }, [inventoryItems]);

  const filteredItems = useMemo(() => {
    return inventoryItems.filter((item) => {
      if (category !== 'همه' && item.category !== category) return false;
      if (onlyLowStock && item.stock > item.minStock) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          item.name.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q) ||
          (item.barcode || '').includes(q)
        );
      }
      return true;
    });
  }, [inventoryItems, category, onlyLowStock, searchQuery]);

  const handleAddItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) return;
    triggerHaptic('success');
    const expDays = form.expiryDays.trim() === '' ? 0 : parseNumericInput(form.expiryDays);
    const parsedStock = form.stock.trim() === '' ? 0 : parseNumericInput(form.stock);
    const parsedMinStock = form.minStock.trim() === '' ? 3 : parseNumericInput(form.minStock);
    await addInventoryItem({
      name: form.name.trim(),
      category: form.category,
      barcode: form.barcode.trim() || undefined,
      stock: Math.max(0, parsedStock),
      minStock: Math.max(0, parsedMinStock),
      unit: form.unit.trim() || 'عدد',
      unitPrice: parseNumericInput(form.unitPrice),
      expiryDate: expDays > 0 ? new Date(Date.now() + expDays * 86400000).toISOString() : undefined,
      supplier: form.supplier.trim() || undefined,
    });
    setIsAddOpen(false);
    setForm({
      name: '',
      category: 'مواد ترمیمی',
      barcode: '',
      stock: '10',
      minStock: '5',
      unit: 'عدد',
      unitPrice: '500000',
      expiryDays: '180',
      supplier: '',
    });
  };

  const handleApplyAdjust = (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const rawQty = Math.max(1, parseNumericInput(adjustQty) || 1);
    const effectiveDelta = adjustMode === 'IN' ? rawQty : -Math.min(rawQty, adjustTarget.stock);
    triggerHaptic('medium');
    if (effectiveDelta !== 0) {
      adjustInventoryStock(adjustTarget.id, effectiveDelta);
    }
    setAdjustTarget(null);
    setAdjustQty('1');
  };

  const handlePrintShortageReport = () => {
    triggerHaptic('medium');
    const flagged = inventoryItems.filter((item) => {
      const low = item.stock <= item.minStock;
      const exp = Boolean(item.expiryDate && (new Date(item.expiryDate).getTime() - Date.now()) / 86400000 <= 30);
      return low || exp;
    });
    const sourceItems = flagged.length > 0 ? flagged : inventoryItems;
    printOfficialClinicReport({
      title: 'گزارش رسمی کسری موجودی و اقلام نزدیک به انقضای انبار',
      subtitle: flagged.length > 0 ? 'فهرست اقلام نیازمند سفارش مجدد یا بررسی انقضا' : 'فهرست کامل اقلام موجود در انبار کلینیک',
      dateIso: new Date().toISOString(),
      summaryItems: [
        { label: 'کل اقلام انبار', value: toPersianDigits(inventoryItems.length), accent: 'slate' },
        { label: 'اقلام دارای کسری', value: toPersianDigits(stats.lowStock), accent: 'rose' },
        { label: 'نزدیک به انقضا (۳۰ روز)', value: toPersianDigits(stats.expiringSoon), accent: 'amber' },
        { label: 'ارزش کل موجودی', value: `${toPersianDigits(stats.totalValue.toLocaleString())} تومان`, accent: 'teal' },
      ],
      sections: [
        {
          heading: flagged.length > 0 ? 'اقلام بحرانی و نزدیک به انقضا' : 'فهرست کل موجودی انبار',
          columns: ['نام کالا', 'دسته‌بندی', 'موجودی فعلی', 'حداقل آلارم', 'تاریخ انقضا', 'وضعیت'],
          rows: sourceItems.map((i) => {
            const low = i.stock <= i.minStock;
            const exp = Boolean(i.expiryDate && (new Date(i.expiryDate).getTime() - Date.now()) / 86400000 <= 30);
            const status = low && exp ? 'کسری + انقضای نزدیک' : low ? 'کسری موجودی' : exp ? 'انقضای نزدیک' : 'نرمال';
            return [
              i.name,
              i.category,
              `${toPersianDigits(i.stock)} ${i.unit}`,
              toPersianDigits(i.minStock),
              i.expiryDate ? formatJalaliShort(i.expiryDate) : '—',
              status,
            ];
          }),
          emptyText: 'کالایی در انبار ثبت نشده است.',
        },
      ],
      rightSignatureLabel: 'مسئول انبار کلینیک',
      leftSignatureLabel: 'مدیر کلینیک مینادنتال',
    });
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-6xl mx-auto" dir="rtl">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-600 dark:text-amber-300 flex items-center justify-center">
              <Package className="w-5 h-5" />
            </div>
            انبارداری و مواد مصرفی کلینیک
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            کنترل موجودی، آلارم کمبود و تاریخ انقضا متصل به سیستم یادآوری
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-testid="inventory-print-shortage-btn"
            onClick={handlePrintShortageReport}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 px-3.5 py-2.5 rounded-xl text-xs font-bold"
          >
            <Printer className="w-4 h-4" />
            چاپ گزارش کسری و انقضا
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic('light');
              setIsAddOpen(true);
            }}
            className="flex items-center gap-2 bg-amber-600 hover:bg-amber-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-amber-600/20"
          >
            <Plus className="w-4 h-4" />
            ثبت کالای جدید
          </button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-slate-500">تعداد اقلام</span>
          <p className="text-2xl font-black text-slate-900 dark:text-white mt-1">{toPersianDigits(inventoryItems.length)}</p>
        </div>
        <button
          onClick={() => setOnlyLowStock((v) => !v)}
          className={cn(
            'text-right p-4 rounded-2xl border transition-all',
            onlyLowStock
              ? 'bg-red-600 text-white border-red-600'
              : 'bg-white dark:bg-slate-800 border-red-100 dark:border-red-900/40'
          )}
        >
          <span className={cn('text-[11px] font-bold flex items-center gap-1', onlyLowStock ? 'text-red-100' : 'text-red-500')}>
            <AlertTriangle className="w-3.5 h-3.5" /> کمبود موجودی (فیلتر)
          </span>
          <p className={cn('text-2xl font-black mt-1', onlyLowStock ? 'text-white' : 'text-red-600 dark:text-red-400')}>
            {toPersianDigits(stats.lowStock)}
          </p>
        </button>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-amber-600">نزدیک به انقضا (۳۰ روز)</span>
          <p className="text-2xl font-black text-amber-600 dark:text-amber-400 mt-1">{toPersianDigits(stats.expiringSoon)}</p>
        </div>
        <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700">
          <span className="text-[11px] font-bold text-slate-500">ارزش کل موجودی</span>
          <p className="text-lg font-black text-slate-900 dark:text-white mt-1 tabular-nums">
            {toPersianDigits(stats.totalValue.toLocaleString())} <span className="text-[10px] font-normal text-slate-400">تومان</span>
          </p>
        </div>
      </div>

      {/* Category Chips + Search */}
      <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={cn(
                'px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap border',
                category === cat
                  ? 'bg-amber-600 text-white border-amber-600'
                  : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              )}
            >
              {cat}
            </button>
          ))}
        </div>
        <div className="relative sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="جستجوی کالا یا بارکد..."
            className="w-full pr-9 pl-3 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs outline-none focus:ring-2 focus:ring-amber-500"
          />
        </div>
      </div>

      {/* Items Grid */}
      <div className="space-y-2.5">
        {filteredItems.map((item) => {
          const isLow = item.stock <= item.minStock;
          const isExpiring =
            item.expiryDate && (new Date(item.expiryDate).getTime() - Date.now()) / 86400000 <= 30;

          return (
            <div
              key={item.id}
              className={cn(
                'bg-white dark:bg-slate-800 p-4 rounded-2xl border shadow-sm flex flex-wrap items-center justify-between gap-3',
                isLow ? 'border-red-300 dark:border-red-800' : 'border-slate-100 dark:border-slate-700'
              )}
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">{item.name}</h3>
                  <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-700 text-[10px] font-bold text-slate-600 dark:text-slate-300">
                    {item.category}
                  </span>
                  {isLow && (
                    <span className="px-2 py-0.5 rounded-md bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 text-[10px] font-bold">
                      کسری موجودی
                    </span>
                  )}
                  {isExpiring && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                      انقضای نزدیک
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-500 mt-1.5">
                  <span>
                    موجودی: <strong className={cn('tabular-nums', isLow ? 'text-red-600' : 'text-slate-900 dark:text-white')}>{toPersianDigits(item.stock)}</strong> {item.unit} (حداقل {toPersianDigits(item.minStock)})
                  </span>
                  <span className="tabular-nums">
                    قیمت واحد: {toPersianDigits((item.unitPrice || 0).toLocaleString())} تومان
                  </span>
                  {item.expiryDate && (
                    <span className="flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" /> انقضا: {formatJalaliShort(item.expiryDate)}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setAdjustTarget(item);
                    setAdjustMode('IN');
                    setAdjustQty('1');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-1 hover:bg-emerald-100"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" /> ورود
                </button>
                <button
                  onClick={() => {
                    setAdjustTarget(item);
                    setAdjustMode('OUT');
                    setAdjustQty('1');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-700 dark:text-amber-300 text-xs font-bold flex items-center gap-1 hover:bg-amber-100"
                >
                  <ArrowUpFromLine className="w-3.5 h-3.5" /> مصرف
                </button>
                {confirmDeleteId === item.id ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        deleteInventoryItem(item.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-[10px] font-bold"
                    >
                      تأیید حذف
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(null)}
                      className="px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-500 text-[10px] font-bold"
                    >
                      لغو
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteId(item.id)}
                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-red-600"
                    title="حذف کالا"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Item Modal */}
      {isAddOpen && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setIsAddOpen(false)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-md rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-base text-slate-900 dark:text-white">ثبت کالای جدید در انبار</h3>
              <button onClick={() => setIsAddOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddItem} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3">
              <input
                required
                type="text"
                placeholder="نام کالا (مثال: کامپوزیت A2)"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.category}
                  onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                >
                  {CATEGORIES.filter((c) => c !== 'همه').map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="واحد (سرنگ / جعبه / عدد)"
                  value={form.unit}
                  onChange={(e) => setForm((p) => ({ ...p, unit: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[11px] font-bold text-slate-500">موجودی فعلی</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    data-testid="inventory-stock-input"
                    value={form.stock}
                    onChange={(e) => setForm((p) => ({ ...p, stock: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-center"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">حداقل آلارم</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    data-testid="inventory-min-stock-input"
                    value={form.minStock}
                    onChange={(e) => setForm((p) => ({ ...p, minStock: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-center"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-500">انقضا (روز)</label>
                  <input
                    type="text"
                    inputMode="numeric"
                    data-testid="inventory-expiry-input"
                    value={form.expiryDays}
                    onChange={(e) => setForm((p) => ({ ...p, expiryDays: e.target.value }))}
                    className="w-full mt-1 px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-center"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="text"
                  placeholder="قیمت واحد (تومان)"
                  dir="ltr"
                  value={form.unitPrice}
                  onChange={(e) => setForm((p) => ({ ...p, unitPrice: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
                />
                <input
                  type="text"
                  placeholder="بارکد (اختیاری)"
                  dir="ltr"
                  value={form.barcode}
                  onChange={(e) => setForm((p) => ({ ...p, barcode: e.target.value }))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-bold text-sm"
              >
                ذخیره در انبار
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Stock In/Out Modal */}
      {adjustTarget && (
        <div
          data-overlay-mode="fullscreen-mobile"
          className="fixed inset-0 z-[100] flex items-end sm:items-center justify-center p-0 sm:p-4 bg-slate-900/60 backdrop-blur-sm"
          onClick={() => setAdjustTarget(null)}
        >
          <div
            className="bg-white dark:bg-slate-900 w-full sm:max-w-xs rounded-none sm:rounded-3xl shadow-2xl overflow-hidden border border-slate-100 dark:border-slate-800 h-[100dvh] max-h-[100dvh] sm:h-auto sm:max-h-[92dvh] pt-safe sm:pt-0 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between shrink-0">
              <h3 className="font-black text-sm text-slate-900 dark:text-white">
                {adjustMode === 'IN' ? 'ورود کالا به انبار' : 'ثبت مصرف / خروج کالا'}
              </h3>
              <button onClick={() => setAdjustTarget(null)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleApplyAdjust} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-4">
              <p className="text-xs font-bold text-slate-600 dark:text-slate-300">{adjustTarget.name}</p>
              <div>
                <label className="text-xs font-bold text-slate-500">تعداد ({adjustTarget.unit})</label>
                <input
                  type="text"
                  inputMode="numeric"
                  data-testid="inventory-adjust-qty-input"
                  value={adjustQty}
                  onChange={(e) => setAdjustQty(e.target.value)}
                  className="w-full mt-1 px-4 py-3 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-lg font-black text-center"
                />
              </div>
              <button
                type="submit"
                className={cn(
                  'w-full py-2.5 rounded-xl text-white font-bold text-sm',
                  adjustMode === 'IN' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-amber-600 hover:bg-amber-700'
                )}
              >
                اعمال تغییر موجودی
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

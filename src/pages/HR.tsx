import React, { useState } from 'react';
import { useAppStore } from '../store';
import {
  Users,
  ShieldCheck,
  Plus,
  Trash2,
  Mail,
  Phone,
  Lock,
  Unlock,
  UserCheck,
  X,
} from 'lucide-react';
import { cn, toPersianDigits, triggerHaptic } from '../utils';
import { auth } from '../lib/firebase';
import { Role } from '../types';

const ROLE_LABELS: Record<Role, { label: string; color: string }> = {
  MANAGER: { label: 'مدیر کلینیک (دسترسی کامل)', color: 'bg-purple-100 text-purple-700 dark:bg-purple-900/40 dark:text-purple-300' },
  DOCTOR: { label: 'پزشک معالج', color: 'bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300' },
  SECRETARY: { label: 'منشی و پذیرش', color: 'bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300' },
  ASSISTANT: { label: 'دستیار دندانپزشک', color: 'bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300' },
  ACCOUNTANT: { label: 'حسابدار', color: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300' },
  LAB: { label: 'مسئول لابراتوار', color: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-900/40 dark:text-indigo-300' },
  INVENTORY: { label: 'انباردار', color: 'bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-300' },
};

export default function HR() {
  const {
    staffMembers,
    currentUser,
    canManageStaff,
    addStaffMember,
    updateStaffMember,
    deleteStaffMember,
    switchClinicRole,
  } = useAppStore();

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const isAuthenticatedOwner = auth.currentUser?.email?.toLowerCase() === 'galaxy.mehdi1364@gmail.com';
  const canPreviewRoles = canManageStaff || isAuthenticatedOwner;
  const [form, setForm] = useState({
    name: '',
    role: 'SECRETARY' as Role,
    email: '',
    mobile: '',
    canEditPrices: false,
    canViewFinance: true,
    canManageStaff: false,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.email.trim() || !form.mobile.trim()) return;
    triggerHaptic('success');
    await addStaffMember({
      name: form.name.trim(),
      role: form.role,
      email: form.email.trim(),
      mobile: form.mobile.trim(),
      active: true,
      canEditPrices: form.role === 'MANAGER' ? true : form.canEditPrices,
      canViewFinance: form.role === 'MANAGER' ? true : form.canViewFinance,
      canManageStaff: form.role === 'MANAGER' ? true : form.canManageStaff,
    });
    setIsAddOpen(false);
    setForm({
      name: '',
      role: 'SECRETARY',
      email: '',
      mobile: '',
      canEditPrices: false,
      canViewFinance: true,
      canManageStaff: false,
    });
  };

  return (
    <div className="space-y-4 pb-24 pt-2 px-3 sm:px-6 max-w-6xl mx-auto" dir="rtl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-2xl bg-indigo-100 dark:bg-indigo-900/40 text-indigo-600 dark:text-indigo-300 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            مدیریت پرسنل و سطوح دسترسی (RBAC)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            تعریف حساب پزشکان، منشی و دستیاران و قفل کردن ویرایش قیمت‌ها و تعرفه‌ها برای غیرمدیر
          </p>
        </div>

        {canManageStaff && (
          <button
            onClick={() => setIsAddOpen(true)}
            className="flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white px-4 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-indigo-600/20"
          >
            <Plus className="w-4 h-4" />
            افزودن پرسنل جدید
          </button>
        )}
      </div>

      {/* Active Role Banner & Manager-Only Role Preview */}
      <div className="bg-gradient-to-l from-indigo-600 to-violet-600 rounded-3xl p-5 text-white shadow-lg">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-indigo-100 font-bold">کاربر فعال فعلی</p>
            <h2 className="text-lg font-black mt-0.5">{currentUser?.name || 'دکتر مهدی امیری'}</h2>
            <p className="text-xs text-indigo-100 mt-0.5">
              نقش: {ROLE_LABELS[currentUser?.role || 'MANAGER']?.label}
            </p>
          </div>
          {canPreviewRoles && (
            <div data-testid="hr-role-switcher" className="flex flex-wrap gap-2">
              {(['MANAGER', 'DOCTOR', 'SECRETARY', 'ASSISTANT'] as Role[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    triggerHaptic('light');
                    switchClinicRole(r);
                  }}
                  className={cn(
                    'px-3 py-1.5 rounded-xl text-xs font-bold transition-all',
                    currentUser?.role === r
                      ? 'bg-white text-indigo-700 shadow'
                      : 'bg-white/15 hover:bg-white/25 text-white'
                  )}
                >
                  پیش‌نمایش {r === 'MANAGER' ? 'مدیر' : r === 'DOCTOR' ? 'پزشک' : r === 'SECRETARY' ? 'منشی' : 'دستیار'}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {!canManageStaff && (
        <div
          data-testid="hr-rbac-readonly"
          className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-xs font-bold text-amber-800 dark:text-amber-200 flex items-center gap-2"
        >
          <Lock className="w-4 h-4 shrink-0" />
          تغییر نقش، تعریف پرسنل جدید و ویرایش سطوح دسترسی تنها برای مدیر کلینیک مجاز است.
        </div>
      )}

      {/* Staff List */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {staffMembers.map((member) => {
          const roleInfo = ROLE_LABELS[member.role] || ROLE_LABELS.SECRETARY;
          const isOwner = member.email.toLowerCase() === 'galaxy.mehdi1364@gmail.com';

          return (
            <div
              key={member.id}
              className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-100 dark:border-slate-700 shadow-sm space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-black text-sm text-slate-900 dark:text-white">{member.name}</h3>
                    <span className={cn('px-2 py-0.5 rounded-lg text-[10px] font-bold', roleInfo.color)}>
                      {roleInfo.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1.5">
                    <span className="flex items-center gap-1" dir="ltr">
                      <Mail className="w-3.5 h-3.5" /> {member.email}
                    </span>
                    <span className="flex items-center gap-1" dir="ltr">
                      <Phone className="w-3.5 h-3.5" /> {toPersianDigits(member.mobile)}
                    </span>
                  </div>
                </div>
                {canManageStaff && !isOwner && (
                  confirmDeleteId === member.id ? (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          deleteStaffMember(member.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-xl bg-red-600 text-white text-[10px] font-bold"
                      >
                        تأیید حذف
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300 text-[10px] font-bold"
                      >
                        انصراف
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(member.id)}
                      className="p-2 rounded-xl bg-slate-100 dark:bg-slate-700 text-slate-400 hover:text-red-600"
                      title="حذف پرسنل"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60">
                <button
                  disabled={!canManageStaff || isOwner}
                  onClick={() =>
                    updateStaffMember(member.id, { canEditPrices: !member.canEditPrices })
                  }
                  className={cn(
                    'px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all',
                    member.canEditPrices
                      ? 'bg-emerald-50 dark:bg-emerald-900/30 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-500'
                  )}
                >
                  {member.canEditPrices ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  ویرایش تعرفه و قیمت: {member.canEditPrices ? 'مجاز' : 'قفل'}
                </button>
                <button
                  disabled={!canManageStaff || isOwner}
                  onClick={() =>
                    updateStaffMember(member.id, { canViewFinance: !member.canViewFinance })
                  }
                  className={cn(
                    'px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all',
                    member.canViewFinance
                      ? 'bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                      : 'bg-slate-100 dark:bg-slate-900 text-slate-500'
                  )}
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  مشاهده مالی: {member.canViewFinance ? 'مجاز' : 'مسدود'}
                </button>
                <button
                  disabled={!canManageStaff || isOwner}
                  onClick={() => updateStaffMember(member.id, { active: !member.active })}
                  className={cn(
                    'px-2.5 py-1.5 rounded-xl text-[11px] font-bold flex items-center gap-1 transition-all',
                    member.active
                      ? 'bg-teal-50 dark:bg-teal-900/30 text-teal-700 dark:text-teal-300'
                      : 'bg-red-50 dark:bg-red-900/30 text-red-600'
                  )}
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  {member.active ? 'حساب فعال' : 'غیرفعال'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Add Staff Modal */}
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
              <h3 className="font-black text-base text-slate-900 dark:text-white">تعریف پرسنل و سطح دسترسی</h3>
              <button onClick={() => setIsAddOpen(false)} className="p-2 rounded-full bg-slate-100 dark:bg-slate-800">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="flex-1 min-h-0 overflow-y-auto p-5 pb-safe space-y-3.5">
              <input
                required
                type="text"
                placeholder="نام و نام خانوادگی"
                value={form.name}
                onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <select
                value={form.role}
                onChange={(e) => setForm((p) => ({ ...p, role: e.target.value as Role }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold"
              >
                <option value="SECRETARY">منشی و پذیرش</option>
                <option value="DOCTOR">پزشک معالج</option>
                <option value="ASSISTANT">دستیار دندانپزشک</option>
                <option value="ACCOUNTANT">حسابدار</option>
                <option value="MANAGER">مدیر کلینیک</option>
              </select>
              <input
                required
                type="email"
                placeholder="ایمیل گوگل (جیمیل برای ورود)"
                dir="ltr"
                value={form.email}
                onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <input
                required
                type="tel"
                placeholder="شماره موبایل"
                dir="ltr"
                value={form.mobile}
                onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
                className="w-full px-3 py-2.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm"
              />
              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.canEditPrices}
                    onChange={(e) => setForm((p) => ({ ...p, canEditPrices: e.target.checked }))}
                  />
                  اجازه ویرایش تعرفه‌ها و اعمال تخفیف دستی
                </label>
                <label className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-300">
                  <input
                    type="checkbox"
                    checked={form.canViewFinance}
                    onChange={(e) => setForm((p) => ({ ...p, canViewFinance: e.target.checked }))}
                  />
                  دسترسی به بخش مالی و چک‌ها
                </label>
              </div>
              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm"
              >
                ثبت کاربر و ذخیره دسترسی
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

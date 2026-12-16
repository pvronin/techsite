'use client';

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { api } from '../../services/api';
import { ROLE_LABELS } from '../../shared/i18n';
import type { UserProfile, UserRole } from '../../shared/types';
import { validatePasswordStrength } from '../../shared/validators';

interface AdminCreateUserModalProps {
  onClose: () => void;
  onCreated: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const AdminCreateUserModal: React.FC<AdminCreateUserModalProps> = ({
  onClose,
  onCreated,
  showToast,
}) => {
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('warehouse_keeper');
  const [submitting, setSubmitting] = useState(false);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const pw = validatePasswordStrength(password);
    if (!pw.valid) {
      showToast(pw.errors[0], 'error');
      return;
    }
    setSubmitting(true);
    try {
      await api.createAdminUser({
        fullName,
        username,
        email,
        password,
        role,
      });
      onClose();
      await onCreated();
      showToast('حساب کاربری جدید با موفقیت ایجاد شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ایجاد کاربر', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
      role="dialog"
      aria-modal="true"
      aria-label="ایجاد کاربر یا انباردار"
    >
      <form
        onSubmit={handleCreateUser}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">تعریف کاربر یا انباردار جدید</h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
            aria-label="بستن فرم"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <label
            htmlFor="adm-new-fullname"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            نام و نام خانوادگی
          </label>
          <input
            id="adm-new-fullname"
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="adm-new-username"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              نام کاربری
            </label>
            <input
              id="adm-new-username"
              type="text"
              required
              dir="ltr"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>
          <div>
            <label
              htmlFor="adm-new-role"
              className="block text-xs font-semibold text-slate-700 mb-1"
            >
              نقش کاربری
            </label>
            <select
              id="adm-new-role"
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
            >
              <option value="warehouse_keeper">{ROLE_LABELS.warehouse_keeper}</option>
              <option value="customer">{ROLE_LABELS.customer}</option>
              <option value="admin">{ROLE_LABELS.admin}</option>
            </select>
          </div>
        </div>

        <div>
          <label
            htmlFor="adm-new-email"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            ایمیل
          </label>
          <input
            id="adm-new-email"
            type="email"
            required
            dir="ltr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <div>
          <label
            htmlFor="adm-new-password"
            className="block text-xs font-semibold text-slate-700 mb-1"
          >
            رمز عبور (حداقل ۸ کاراکتر + حروف کوچک و بزرگ + عدد)
          </label>
          <input
            id="adm-new-password"
            type="password"
            required
            dir="ltr"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
          >
            انصراف
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            {submitting ? 'در حال ایجاد...' : 'ایجاد حساب کاربری'}
          </button>
        </div>
      </form>
    </div>
  );
};

interface AdminResetPasswordModalProps {
  user: UserProfile;
  onClose: () => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const AdminResetPasswordModal: React.FC<AdminResetPasswordModalProps> = ({
  user,
  onClose,
  showToast,
}) => {
  const [passwordValue, setPasswordValue] = useState('');
  const [resettingPw, setResettingPw] = useState(false);

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const pw = validatePasswordStrength(passwordValue);
    if (!pw.valid) {
      showToast(pw.errors[0], 'error');
      return;
    }
    setResettingPw(true);
    try {
      await api.adminResetUserPassword(user.id, passwordValue);
      showToast(`رمز عبور کاربر «${user.username}» بازنشانی شد`, 'success');
      onClose();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بازنشانی رمز عبور', 'error');
    } finally {
      setResettingPw(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
      role="dialog"
      aria-modal="true"
      aria-label="بازنشانی رمز عبور کاربر"
    >
      <form
        onSubmit={handleResetUserPassword}
        className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">
            بازنشانی رمز عبور ({user.username})
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
            aria-label="بستن فرم"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          <label htmlFor="adm-reset-pw" className="block text-xs font-semibold text-slate-700 mb-1">
            رمز عبور جدید (حداقل ۸ کاراکتر + حروف بزرگ و کوچک + عدد)
          </label>
          <input
            id="adm-reset-pw"
            type="password"
            required
            dir="ltr"
            value={passwordValue}
            onChange={(e) => setPasswordValue(e.target.value)}
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
          />
        </div>

        <div className="flex gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
          >
            انصراف
          </button>
          <button
            type="submit"
            disabled={resettingPw}
            className="flex-1 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
          >
            {resettingPw ? 'در حال ذخیره...' : 'ثبت رمز عبور جدید'}
          </button>
        </div>
      </form>
    </div>
  );
};

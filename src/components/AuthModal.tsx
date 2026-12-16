'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Check, Eye, EyeOff, ShieldAlert, X } from 'lucide-react';
import {
  useAuthActions,
  useAuthModalState,
  useAuthUserStore,
  useUiActions,
} from '../context/StoreContext';
import { api } from '../services/api';
import {
  validateNationalCode,
  validatePasswordStrength,
  validatePhone,
} from '../shared/validators';

export const AuthModal: React.FC = () => {
  const { hasAdmin } = useAuthUserStore();
  const { setAuthenticatedUser } = useAuthActions();
  const { authModalOpen, authModalTab } = useAuthModalState();
  const { closeAuthModal, showToast } = useUiActions();

  const [phase, setPhase] = useState<'closed' | 'entering' | 'open' | 'closing'>(
    authModalOpen ? 'open' : 'closed'
  );
  const cardRef = useRef<HTMLDivElement | null>(null);

  const [tab, setTab] = useState<'login' | 'register' | 'bootstrap'>(authModalTab);
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [nationalCode, setNationalCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (authModalOpen) {
      setTab(authModalTab === 'bootstrap' && hasAdmin ? 'login' : authModalTab);
      setError(null);
      setPhase((prev) => (prev === 'open' || prev === 'entering' ? prev : 'entering'));
      return;
    }
    setPhase((prev) => (prev === 'closed' ? 'closed' : 'closing'));
  }, [authModalOpen, authModalTab, hasAdmin]);

  useEffect(() => {
    if (phase === 'entering') {
      void cardRef.current?.offsetWidth;
      const raf = requestAnimationFrame(() => setPhase('open'));
      return () => cancelAnimationFrame(raf);
    }
    if (phase === 'closing') {
      const timer = setTimeout(() => setPhase('closed'), 240);
      return () => clearTimeout(timer);
    }
  }, [phase]);

  if (phase === 'closed') return null;
  const visible = phase === 'open';

  const pwAnalysis = validatePasswordStrength(password);
  const passwordsMatch = Boolean(confirmPassword) && password === confirmPassword;

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await api.login({ identifier, password });
      await setAuthenticatedUser(res.user);
      showToast(`خوش آمدید، ${res.user.fullName}`, 'success');
      closeAuthModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ورود به حساب');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const phoneCheck = validatePhone(phone);
    if (!phoneCheck.valid) {
      setError(phoneCheck.error || 'شماره موبایل معتبر نیست');
      return;
    }
    const ncCheck = validateNationalCode(nationalCode);
    if (!ncCheck.valid) {
      setError(ncCheck.error || 'کد ملی معتبر نیست');
      return;
    }
    if (!pwAnalysis.valid) {
      setError(pwAnalysis.errors[0]);
      return;
    }
    if (password !== confirmPassword) {
      setError('رمز عبور و تکرار آن یکسان نیستند');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.register({
        username,
        email,
        fullName,
        phone: phoneCheck.normalized,
        ...(ncCheck.normalized ? { nationalCode: ncCheck.normalized } : {}),
        password,
        confirmPassword,
      });
      await setAuthenticatedUser(res.user);
      showToast('حساب کاربری شما با موفقیت ساخته شد', 'success');
      closeAuthModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در ثبت‌نام');
    } finally {
      setSubmitting(false);
    }
  };

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    let cleanPhone = '';
    if (phone.trim()) {
      const phoneCheck = validatePhone(phone);
      if (!phoneCheck.valid) {
        setError(phoneCheck.error || 'شماره موبایل معتبر نیست');
        return;
      }
      cleanPhone = phoneCheck.normalized;
    }
    const ncCheck = validateNationalCode(nationalCode);
    if (!ncCheck.valid) {
      setError(ncCheck.error || 'کد ملی معتبر نیست');
      return;
    }
    if (!pwAnalysis.valid) {
      setError(pwAnalysis.errors[0]);
      return;
    }
    if (password !== confirmPassword) {
      setError('رمز عبور و تکرار آن یکسان نیستند');
      return;
    }
    setSubmitting(true);
    try {
      const res = await api.bootstrapAdmin({
        username,
        email,
        fullName,
        ...(cleanPhone ? { phone: cleanPhone } : {}),
        ...(ncCheck.normalized ? { nationalCode: ncCheck.normalized } : {}),
        password,
        confirmPassword,
      });
      await setAuthenticatedUser(res.user);
      showToast('حساب مدیر اصلی سایت با موفقیت راه‌اندازی شد', 'success');
      closeAuthModal();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'خطا در راه‌اندازی حساب مدیر');
    } finally {
      setSubmitting(false);
    }
  };

  const renderPasswordRules = () => (
    <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 space-y-1.5 text-xs">
      <p className="font-semibold text-slate-700 mb-1">شرایط الزامی رمز عبور:</p>
      {[
        { ok: pwAnalysis.checks.minLength, label: 'حداقل ۸ کاراکتر' },
        { ok: pwAnalysis.checks.hasLowercase, label: 'حداقل یک حرف کوچک انگلیسی (a-z)' },
        { ok: pwAnalysis.checks.hasUppercase, label: 'حداقل یک حرف بزرگ انگلیسی (A-Z)' },
        { ok: pwAnalysis.checks.hasDigit, label: 'حداقل یک عدد (0-9)' },
      ].map((rule) => (
        <div
          key={rule.label}
          className={`flex items-center gap-2 ${
            rule.ok ? 'text-emerald-700 font-medium' : 'text-slate-500'
          }`}
        >
          <Check className={`w-3.5 h-3.5 ${rule.ok ? 'opacity-100' : 'opacity-30'}`} />
          <span>{rule.label}</span>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 transition-opacity duration-200 ease-out ${
        visible ? 'opacity-100' : 'opacity-0 pointer-events-none'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label="ورود و ثبت‌نام"
    >
      <div
        className={`fixed inset-0 bg-slate-900/60 backdrop-blur-xs transition-opacity duration-200 ease-out ${
          visible ? 'opacity-100' : 'opacity-0'
        }`}
        onClick={closeAuthModal}
      />
      <div
        ref={cardRef}
        className={`relative z-10 bg-white border border-slate-200/90 rounded-2xl w-full max-w-md max-h-[92vh] overflow-y-auto thin-scrollbar shadow-[0_24px_60px_-15px_rgba(15,23,42,0.3)] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          visible ? 'opacity-100 scale-100 translate-y-0' : 'opacity-0 scale-95 translate-y-3'
        }`}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {tab === 'login'
              ? 'ورود به حساب کاربری'
              : tab === 'register'
                ? 'ایجاد حساب کاربری'
                : 'راه‌اندازی مدیر اصلی سایت'}
          </h2>
          <button
            type="button"
            onClick={closeAuthModal}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
            aria-label="بستن پنجره ورود"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div className="px-6 pt-4">
          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                tab === 'login' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              ورود
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                tab === 'register' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              ثبت‌نام مشتری
            </button>
            {!hasAdmin && (
              <button
                type="button"
                onClick={() => {
                  setTab('bootstrap');
                  setError(null);
                }}
                className={`flex-1 py-2 text-xs font-semibold rounded-md transition-colors ${
                  tab === 'bootstrap' ? 'bg-blue-700 text-white shadow-xs' : 'text-blue-700'
                }`}
              >
                ثبت‌نام مدیر اول
              </button>
            )}
          </div>
        </div>

        <div className="p-6">
          {!hasAdmin && tab !== 'bootstrap' && (
            <div className="mb-4 p-3 rounded-xl bg-blue-50 border border-blue-200 flex items-center justify-between gap-3">
              <span className="text-xs text-blue-900 font-medium leading-relaxed">
                هنوز مدیر سایت ثبت نشده است.
              </span>
              <button
                type="button"
                onClick={() => {
                  setTab('bootstrap');
                  setError(null);
                }}
                className="shrink-0 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors"
              >
                ثبت‌نام مدیر اول
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2"
            >
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {tab === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div>
                <label
                  htmlFor="login-identifier"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  نام کاربری، ایمیل یا شماره موبایل
                </label>
                <input
                  id="login-identifier"
                  type="text"
                  required
                  dir="ltr"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="username / email / 09123456789"
                  className="w-full px-3.5 py-2.5 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-blue-600"
                />
              </div>

              <div>
                <label
                  htmlFor="login-password"
                  className="block text-xs font-semibold text-slate-700 mb-1.5"
                >
                  رمز عبور
                </label>
                <div className="relative">
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    dir="ltr"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-3.5 py-2.5 pl-10 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-blue-600"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-blue-700 active:scale-[0.98] text-white text-sm font-semibold transition-all disabled:opacity-50 shadow-xs"
              >
                {submitting ? 'در حال بررسی...' : 'ورود به حساب'}
              </button>
            </form>
          ) : (
            <form
              onSubmit={tab === 'bootstrap' ? handleBootstrapAdmin : handleRegister}
              className="space-y-3.5"
            >
              {tab === 'bootstrap' && (
                <p className="text-xs text-blue-800 bg-blue-50 border border-blue-200 rounded-lg p-3 leading-relaxed">
                  هنوز مدیر سایتی ثبت نشده است. با تکمیل این فرم، حساب مدیر کل (Admin) را ایجاد کنید
                  تا بتوانید انباردارها، محصولات و تنظیمات را مدیریت نمایید.
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-fullname"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    نام و نام خانوادگی
                  </label>
                  <input
                    id="reg-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="مثلاً: آرمان کریمی"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-phone"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    {tab === 'bootstrap' ? 'شماره موبایل (اختیاری)' : 'شماره موبایل'}
                  </label>
                  <input
                    id="reg-phone"
                    type="tel"
                    required={tab === 'register'}
                    dir="ltr"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="09123456789"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-blue-600 tabular-nums"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-username"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    نام کاربری (انگلیسی)
                  </label>
                  <input
                    id="reg-username"
                    type="text"
                    required
                    dir="ltr"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="arman_k"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-blue-600"
                  />
                </div>
                <div>
                  <label
                    htmlFor="reg-national-code"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    کد ملی (اختیاری)
                  </label>
                  <input
                    id="reg-national-code"
                    type="text"
                    inputMode="numeric"
                    dir="ltr"
                    maxLength={12}
                    value={nationalCode}
                    onChange={(e) => setNationalCode(e.target.value)}
                    placeholder="0499370899"
                    className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg focus:outline-2 focus:outline-blue-600 tabular-nums"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="reg-email"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  ایمیل
                </label>
                <input
                  id="reg-email"
                  type="email"
                  required
                  dir="ltr"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="arman@example.com"
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-blue-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="reg-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    رمز عبور
                  </label>
                  <div className="relative">
                    <input
                      id="reg-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      dir="ltr"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3 py-2 pl-9 text-sm border border-slate-200 rounded-lg focus:outline-2 focus:outline-blue-600"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label={showPassword ? 'مخفی کردن رمز عبور' : 'نمایش رمز عبور'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reg-confirm-password"
                    className="block text-xs font-semibold text-slate-700 mb-1"
                  >
                    تکرار رمز عبور
                  </label>
                  <div className="relative">
                    <input
                      id="reg-confirm-password"
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      dir="ltr"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      className={`w-full px-3 py-2 pl-9 text-sm border rounded-lg focus:outline-2 focus:outline-blue-600 ${
                        confirmPassword && !passwordsMatch
                          ? 'border-red-300 bg-red-50/40'
                          : 'border-slate-200'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword((prev) => !prev)}
                      className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                      aria-label={
                        showConfirmPassword ? 'مخفی کردن تکرار رمز عبور' : 'نمایش تکرار رمز عبور'
                      }
                    >
                      {showConfirmPassword ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {confirmPassword && (
                <p
                  className={`text-xs font-medium ${
                    passwordsMatch ? 'text-emerald-700' : 'text-red-600'
                  }`}
                >
                  {passwordsMatch
                    ? 'تکرار رمز عبور با رمز اصلی یکسان است'
                    : 'رمز عبور و تکرار آن مطابقت ندارند'}
                </p>
              )}

              {renderPasswordRules()}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-blue-700 active:scale-[0.98] text-white text-sm font-semibold transition-all disabled:opacity-50 shadow-xs"
              >
                {submitting
                  ? 'در حال ثبت...'
                  : tab === 'bootstrap'
                    ? 'ایجاد حساب مدیر سایت'
                    : 'ثبت‌نام و ورود'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

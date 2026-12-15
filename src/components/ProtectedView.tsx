'use client';

import React from 'react';
import { useAuthStore, useUiStore } from '../context/StoreContext';

interface ProtectedViewProps {
  requirement: 'auth' | 'warehouse' | 'admin';
  authPromptEn?: string;
  authPromptFa?: string;
  children: React.ReactNode;
}

export const ProtectedView: React.FC<ProtectedViewProps> = ({
  requirement,
  authPromptEn,
  authPromptFa,
  children,
}) => {
  const { user, authLoading, hasAdmin, logout } = useAuthStore();
  const { locale, t, navigate, openAuthModal } = useUiStore();
  const isEn = locale === 'en';

  if (authLoading) {
    return (
      <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-slate-200 rounded-2xl h-72 animate-pulse" />
      </main>
    );
  }

  if (requirement === 'auth') {
    if (!user) {
      return (
        <main className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <p className="text-base font-bold text-slate-900">
            {isEn
              ? authPromptEn || 'Please sign in to access this page'
              : authPromptFa || 'برای دسترسی به این صفحه ابتدا وارد حساب کاربری شوید'}
          </p>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
          >
            {t.loginRegister}
          </button>
        </main>
      );
    }
    return <>{children}</>;
  }

  if (requirement === 'warehouse') {
    if (user?.role !== 'warehouse_keeper' && user?.role !== 'admin') {
      return (
        <main className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
          <p className="text-base font-bold text-slate-900">
            {isEn ? 'Access to warehouse panel is restricted' : 'دسترسی به پنل انباردار مجاز نیست'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {!user && (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                {isEn ? 'Sign In' : 'ورود به حساب کاربری'}
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate({ view: 'home' })}
              className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
            >
              {t.backHome}
            </button>
          </div>
        </main>
      );
    }
    return <>{children}</>;
  }

  if (user?.role !== 'admin') {
    return (
      <main className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <p className="text-base font-bold text-slate-900">
          {!hasAdmin
            ? isEn
              ? 'No administrator account has been created yet'
              : 'هنوز هیچ مدیر کلی برای فروشگاه ثبت نشده است'
            : isEn
              ? 'Admin dashboard access is restricted to administrators'
              : 'دسترسی به پنل مدیریت فقط برای مدیر سایت مجاز است'}
        </p>
        {!hasAdmin && (
          <p className="text-xs text-slate-600 leading-relaxed">
            {user
              ? isEn
                ? 'You are signed in with a non-admin account. Sign out to register the first administrator account.'
                : 'شما در حال حاضر با حساب غیرمدیر وارد شده‌اید. برای ساخت حساب مدیر اول، از این حساب خارج شده و فرم ثبت‌نام مدیر را تکمیل کنید.'
              : isEn
                ? 'Create the first administrator account now to unlock the full admin panel.'
                : 'برای ورود به پنل مدیریت، ابتدا حساب مدیر اول را ثبت کنید.'}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {!hasAdmin ? (
            user ? (
              <button
                type="button"
                onClick={() => {
                  void logout({ redirect: false }).then(() => openAuthModal('bootstrap'));
                }}
                className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                {isEn ? 'Sign Out & Register First Admin' : 'خروج و ثبت‌نام مدیر اول'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('bootstrap')}
                className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                {isEn ? 'Register First Admin' : 'ثبت‌نام مدیر اول (ساخت پنل مدیریت)'}
              </button>
            )
          ) : (
            !user && (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors"
              >
                {isEn ? 'Sign In as Admin' : 'ورود به حساب مدیر'}
              </button>
            )
          )}
          <button
            type="button"
            onClick={() => navigate({ view: 'home' })}
            className="px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold transition-colors"
          >
            {t.backHome}
          </button>
        </div>
      </main>
    );
  }

  return <>{children}</>;
};

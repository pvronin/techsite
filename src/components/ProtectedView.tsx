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
  const { user, authLoading } = useAuthStore();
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
            className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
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
            {isEn
              ? 'Access to warehouse panel is restricted'
              : 'دسترسی به پنل انباردار مجاز نیست'}
          </p>
          <button
            type="button"
            onClick={() => navigate({ view: 'home' })}
            className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
          >
            {t.backHome}
          </button>
        </main>
      );
    }
    return <>{children}</>;
  }

  if (user?.role !== 'admin') {
    return (
      <main className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <p className="text-base font-bold text-slate-900">
          {isEn
            ? 'Admin dashboard access is restricted to administrators'
            : 'دسترسی به پنل مدیریت فقط برای مدیر سایت مجاز است'}
        </p>
        <button
          type="button"
          onClick={() => navigate({ view: 'home' })}
          className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-semibold"
        >
          {t.backHome}
        </button>
      </main>
    );
  }

  return <>{children}</>;
};

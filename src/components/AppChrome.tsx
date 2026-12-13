'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { useAuthStore, useUiStore } from '../context/StoreContext';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { CompareDock } from './CompareDock';

const AuthModal = dynamic(() => import('./AuthModal').then((m) => m.AuthModal), { ssr: false });
const CartDrawer = dynamic(() => import('./CartDrawer').then((m) => m.CartDrawer), { ssr: false });

const CenterTopToast: React.FC<{
  toast: { id: number; text: string; type: 'success' | 'error' | 'info' } | null;
}> = ({ toast }) => {
  const [rendered, setRendered] = useState(toast);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (toast) {
      setRendered(toast);
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = setTimeout(() => setRendered(null), 280);
    return () => clearTimeout(t);
  }, [toast]);

  if (!rendered) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print fixed top-5 left-1/2 -translate-x-1/2 z-50 px-5 py-3 rounded-xl shadow-lg border text-xs sm:text-sm font-semibold max-w-[90vw] sm:max-w-md text-center transition-all duration-300 ease-out pointer-events-none ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-4 scale-95'
      } ${
        rendered.type === 'error'
          ? 'bg-red-50 border-red-200 text-red-800'
          : rendered.type === 'success'
            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
            : 'bg-slate-900 border-slate-800 text-white'
      }`}
    >
      {rendered.text}
    </div>
  );
};

export const AppChrome: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthStore();
  const { route, toastMessage } = useUiStore();

  const isFullscreenPanel =
    (route.view === 'admin' && user?.role === 'admin') ||
    (route.view === 'warehouse' && (user?.role === 'warehouse_keeper' || user?.role === 'admin'));

  return (
    <>
      <div id="app-shell" className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        {!isFullscreenPanel && <Navbar />}
        <div className="flex-1 min-w-0 w-full">{children}</div>
        {!isFullscreenPanel && <CompareDock />}
        {!isFullscreenPanel && <Footer />}
      </div>
      <AuthModal />
      <CartDrawer />
      <CenterTopToast toast={toastMessage} />
    </>
  );
};

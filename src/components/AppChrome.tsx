'use client';

import React, { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useAuthUserStore, useToastState, useUiCoreStore } from '../context/StoreContext';
import { Navbar } from './Navbar';
import { Footer } from './Footer';
import { CompareDock } from './CompareDock';
import { ScrollToTopButton } from './ui/ScrollToTopButton';

const AuthModal = dynamic(() => import('./AuthModal').then((m) => m.AuthModal), { ssr: false });
const CartDrawer = dynamic(() => import('./CartDrawer').then((m) => m.CartDrawer), { ssr: false });

const CenterTopToast: React.FC = () => {
  const toast = useToastState();
  const [rendered, setRendered] = useState(toast);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (toast) {
      setRendered(toast);
      const raf = requestAnimationFrame(() => setVisible(true));
      return () => cancelAnimationFrame(raf);
    }
    setVisible(false);
    const t = setTimeout(() => setRendered(null), 260);
    return () => clearTimeout(t);
  }, [toast]);

  if (!rendered) return null;

  const Icon =
    rendered.type === 'error' ? AlertCircle : rendered.type === 'success' ? CheckCircle2 : Info;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`no-print fixed top-5 left-1/2 -translate-x-1/2 z-50 px-4 py-3 rounded-2xl shadow-[0_14px_34px_-8px_rgba(15,23,42,0.28)] border backdrop-blur-md text-xs sm:text-sm font-semibold max-w-[92vw] sm:max-w-md inline-flex items-center gap-2.5 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] pointer-events-none ${
        visible ? 'opacity-100 translate-y-0 scale-100' : 'opacity-0 -translate-y-3 scale-95'
      } ${
        rendered.type === 'error'
          ? 'bg-red-50/95 border-red-200/90 text-red-900'
          : rendered.type === 'success'
            ? 'bg-emerald-50/95 border-emerald-200/90 text-emerald-950'
            : 'bg-slate-900/95 border-slate-700/80 text-white'
      }`}
    >
      <Icon
        className={`w-4 h-4 shrink-0 ${
          rendered.type === 'error'
            ? 'text-red-600'
            : rendered.type === 'success'
              ? 'text-emerald-600'
              : 'text-blue-400'
        }`}
      />
      <span className="leading-snug">{rendered.text}</span>
    </div>
  );
};

export const AppChrome: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuthUserStore();
  const { route } = useUiCoreStore();

  const isFullscreenPanel =
    (route.view === 'admin' && user?.role === 'admin') ||
    (route.view === 'warehouse' && (user?.role === 'warehouse_keeper' || user?.role === 'admin'));

  return (
    <>
      <div id="app-shell" className="avatech-app-shell min-h-dvh flex flex-col text-slate-900">
        {!isFullscreenPanel && <Navbar />}
        <div className="flex-1 min-w-0 w-full">{children}</div>
        {!isFullscreenPanel && <CompareDock />}
        {!isFullscreenPanel && <Footer />}
      </div>
      <AuthModal />
      <CartDrawer />
      {!isFullscreenPanel && <ScrollToTopButton />}
      <CenterTopToast />
    </>
  );
};

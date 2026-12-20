'use client';

import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { useCompareStore, useUiCoreStore } from '../../context/StoreContext';

/**
 * Floating smooth scroll-to-top button inspired by ScrollIndicator.js.
 * Uses a passive rAF-throttled scroll listener and clears mobile sticky bars / compare dock.
 */
export const ScrollToTopButton: React.FC = () => {
  const { locale, route } = useUiCoreStore();
  const compareIds = useCompareStore();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let ticking = false;
    const update = () => {
      setVisible(window.scrollY > 400);
      ticking = false;
    };
    const onScroll = () => {
      if (!ticking) {
        ticking = true;
        window.requestAnimationFrame(update);
      }
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const hasCompareDock = compareIds.length > 0 && route.view !== 'compare';
  const isProductMobileBar = route.view === 'product';
  const bottomOffsetClass = hasCompareDock
    ? isProductMobileBar
      ? 'bottom-40 sm:bottom-24 lg:bottom-6'
      : 'bottom-28 sm:bottom-24 lg:bottom-6'
    : isProductMobileBar
      ? 'bottom-24 md:bottom-6'
      : 'bottom-5 sm:bottom-6';

  const scrollToTop = () => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: prefersReduced ? 'auto' : 'smooth' });
  };

  return (
    <button
      type="button"
      onClick={scrollToTop}
      aria-label={locale === 'en' ? 'Scroll back to top' : 'بازگشت به بالای صفحه'}
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      className={`no-print fixed ${bottomOffsetClass} right-4 sm:right-6 z-30 w-10 h-10 rounded-full bg-slate-900/90 backdrop-blur-sm text-white border border-slate-700/70 shadow-[0_10px_28px_-8px_rgba(15,23,42,0.45)] flex items-center justify-center hover:bg-blue-700 hover:-translate-y-0.5 active:scale-95 transition-all duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
        visible
          ? 'opacity-100 translate-y-0 scale-100'
          : 'opacity-0 translate-y-3 scale-90 pointer-events-none'
      }`}
    >
      <ArrowUp className="w-4 h-4" />
    </button>
  );
};

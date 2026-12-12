'use client';

import React from 'react';
import { ArrowRight, Compass, ShoppingBag } from 'lucide-react';
import { useUiStore } from '../context/StoreContext';
import { SeoHead } from './SeoHead';

export const NotFoundView: React.FC<{ path?: string }> = ({ path }) => {
  const { settings, navigate, t, locale } = useUiStore();
  const siteName = settings.storeName || t.brandName;

  return (
    <main className="max-w-2xl mx-auto px-4 sm:px-6 py-16">
      <SeoHead
        title={`${t.notFoundTitle} | ${siteName}`}
        description={t.notFoundSubtitle}
        canonicalPath={path || '/404'}
      />

      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center space-y-6">
        <div className="text-5xl font-extrabold text-blue-700 tabular-nums font-mono">404</div>
        <div className="space-y-2">
          <h1 className="text-2xl font-extrabold text-slate-900">{t.notFoundTitle}</h1>
          <p className="text-sm text-slate-600 leading-relaxed">{t.notFoundSubtitle}</p>
          {path && (
            <p dir="ltr" className="text-xs font-mono text-slate-400">
              {path}
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={() => navigate({ view: 'home' })}
            className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700 inline-flex items-center gap-2"
          >
            <Compass className="w-4 h-4" />
            <span>{t.goHome}</span>
          </button>
          <button
            type="button"
            onClick={() => navigate({ view: 'store' })}
            className="px-5 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 inline-flex items-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>{t.goStore}</span>
            {locale !== 'en' && <ArrowRight className="w-3.5 h-3.5 rotate-180" />}
          </button>
        </div>
      </div>
    </main>
  );
};

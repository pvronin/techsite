'use client';

import React from 'react';
import { ArrowLeftRight, X } from 'lucide-react';
import {
  useCartActions,
  useCatalogStore,
  useCompareStore,
  useUiActions,
  useUiCoreStore,
} from '../context/StoreContext';
import { useProductsByIds } from '../hooks/useProductsByIds';

export const CompareDock: React.FC = () => {
  const { products } = useCatalogStore();
  const compareIds = useCompareStore();
  const { toggleCompare, clearCompare } = useCartActions();
  const { route, locale, t } = useUiCoreStore();
  const { navigate } = useUiActions();
  const fetchedCompareProducts = useProductsByIds(route.view === 'compare' ? [] : compareIds);

  if (compareIds.length === 0 || route.view === 'compare') return null;

  const selectedProducts = compareIds
    .map(
      (id) => fetchedCompareProducts.find((p) => p.id === id) || products.find((p) => p.id === id)
    )
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  if (selectedProducts.length === 0) return null;

  return (
    <div
      className="avatech-compare-dock no-print fixed bottom-4 left-1/2 -translate-x-1/2 z-40 w-[94vw] max-w-2xl bg-slate-900/95 backdrop-blur-md text-white border border-slate-700/80 rounded-2xl shadow-[0_18px_44px_-10px_rgba(15,23,42,0.45)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
      role="region"
      aria-label={t.compareTitle}
    >
      <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:flex-1 min-w-0">
        <span className="w-7 h-7 rounded-lg bg-blue-500/15 border border-blue-400/30 inline-flex items-center justify-center shrink-0">
          <ArrowLeftRight className="w-3.5 h-3.5 text-blue-300" />
        </span>
        {selectedProducts.map((p) => (
          <div
            key={p.id}
            className="inline-flex items-center gap-1.5 bg-slate-800/90 border border-slate-700/80 rounded-lg px-2.5 py-1.5 text-xs max-w-[calc(50%-24px)] sm:max-w-[205px] min-w-0 transition-colors hover:border-slate-600"
          >
            <span className="truncate font-medium text-slate-100">{p.title}</span>
            <button
              type="button"
              onClick={() => toggleCompare(p.id)}
              className="text-slate-400 hover:text-white shrink-0 transition-colors p-0.5 rounded"
              aria-label={p.title}
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between sm:justify-end gap-2 shrink-0 w-full sm:w-auto pt-1.5 sm:pt-0 border-t border-slate-800 sm:border-t-0">
        <button
          type="button"
          onClick={clearCompare}
          className="px-2.5 py-1.5 text-xs text-slate-300 hover:text-white transition-colors whitespace-nowrap"
        >
          {t.clearCompare}
        </button>
        <button
          type="button"
          onClick={() => navigate({ view: 'compare' })}
          className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-[0.98] text-white text-xs font-bold whitespace-nowrap transition-all shadow-xs"
        >
          {locale === 'en'
            ? `Compare (${selectedProducts.length}/2)`
            : `مقایسه (${selectedProducts.length} از ۲)`}
        </button>
      </div>
    </div>
  );
};

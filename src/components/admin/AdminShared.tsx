'use client';

import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatNumber } from '../../shared/i18n';
import type { LocaleCode, PaginatedResult } from '../../shared/types';

export const ADMIN_PAGE_SIZE = 12;

export const emptyPage = <T,>(): PaginatedResult<T> => ({
  items: [],
  total: 0,
  page: 1,
  pageSize: ADMIN_PAGE_SIZE,
  totalPages: 1,
});

export function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export const PaginationControls: React.FC<{
  page: number;
  totalPages: number;
  total: number;
  locale: LocaleCode;
  onPageChange: (nextPage: number) => void;
}> = ({ page, totalPages, total, locale, onPageChange }) => {
  if (total <= ADMIN_PAGE_SIZE && totalPages <= 1) return null;

  const pages: number[] = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);
  for (let p = start; p <= end; p += 1) pages.push(p);

  return (
    <div className="px-4 sm:px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="text-slate-600 tabular-nums">
        صفحه <span className="font-bold text-slate-900">{formatNumber(page, locale)}</span> از{' '}
        <span className="font-bold text-slate-900">{formatNumber(totalPages, locale)}</span> ·
        مجموع: <span className="font-bold text-slate-900">{formatNumber(total, locale)}</span> مورد
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="min-h-10 px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 inline-flex items-center gap-1"
          aria-label="صفحه قبلی"
        >
          <ChevronRight className="w-3.5 h-3.5" />
          <span>قبلی</span>
        </button>
        {start > 1 && (
          <>
            <button
              type="button"
              onClick={() => onPageChange(1)}
              className="min-w-10 min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-slate-700 hover:bg-slate-100 tabular-nums"
            >
              {formatNumber(1, locale)}
            </button>
            {start > 2 && <span className="px-1 text-slate-400">...</span>}
          </>
        )}
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            aria-current={p === page ? 'page' : undefined}
            aria-label={`رفتن به صفحه ${formatNumber(p, locale)}`}
            onClick={() => onPageChange(p)}
            className={`w-8 h-8 rounded-lg border text-xs font-bold tabular-nums transition-colors ${
              p === page
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {formatNumber(p, locale)}
          </button>
        ))}
        {end < totalPages && (
          <>
            {end < totalPages - 1 && <span className="px-1 text-slate-400">...</span>}
            <button
              type="button"
              onClick={() => onPageChange(totalPages)}
              className="min-w-10 min-h-10 rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-slate-700 hover:bg-slate-100 tabular-nums"
            >
              {formatNumber(totalPages, locale)}
            </button>
          </>
        )}
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="min-h-10 px-3 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 inline-flex items-center gap-1"
          aria-label="صفحه بعدی"
        >
          <span>بعدی</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

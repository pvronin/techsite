'use client';

import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { formatCountdownParts } from '../shared/catalog';
import { formatNumber } from '../shared/i18n';
import type { LocaleCode } from '../shared/types';

interface CountdownTimerProps {
  endsAt: string;
  locale: LocaleCode;
  compact?: boolean;
  variant?: 'light' | 'dark';
}

export const CountdownTimer: React.FC<CountdownTimerProps> = ({
  endsAt,
  locale,
  compact = false,
  variant = 'light',
}) => {
  const [parts, setParts] = useState<ReturnType<typeof formatCountdownParts> | null>(null);
  const isEn = locale === 'en';

  useEffect(() => {
    setParts(formatCountdownParts(endsAt));
    const timer = setInterval(() => {
      setParts(formatCountdownParts(endsAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [endsAt]);

  const pad = (val: number | null) => {
    if (val === null) return isEn ? '--' : '۰۰';
    const str = String(val).padStart(2, '0');
    if (isEn) return str;
    return str.replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);
  };

  if (parts?.expired) {
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg ${
          variant === 'dark' ? 'bg-slate-800 text-slate-300' : 'bg-slate-100 text-slate-600'
        }`}
      >
        <Clock className="w-3.5 h-3.5" />
        <span>{isEn ? 'Ended' : 'به پایان رسید'}</span>
      </span>
    );
  }

  if (compact) {
    return (
      <span
        dir={isEn ? 'ltr' : 'rtl'}
        className={`inline-flex items-center gap-1.5 text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg ${
          variant === 'dark'
            ? 'bg-red-500/20 text-red-100 border border-red-400/30'
            : 'bg-red-50 text-red-700 border border-red-200'
        }`}
      >
        <Clock className="w-3.5 h-3.5 shrink-0" />
        {(parts?.days ?? 0) > 0 && (
          <>
            <span dir={isEn ? 'ltr' : 'rtl'} className="whitespace-nowrap">
              {formatNumber(parts?.days ?? 0, locale)} {isEn ? 'd' : 'روز'}
            </span>
            <span aria-hidden="true">·</span>
          </>
        )}
        <span dir="ltr" className="whitespace-nowrap">
          {pad(parts?.hours ?? null)}:{pad(parts?.minutes ?? null)}:{pad(parts?.seconds ?? null)}
        </span>
      </span>
    );
  }

  const cells = [
    ...((parts?.days ?? 0) > 0
      ? [{ val: pad(parts?.days ?? null), label: isEn ? 'Days' : 'روز' }]
      : []),
    { val: pad(parts?.hours ?? null), label: isEn ? 'Hrs' : 'ساعت' },
    { val: pad(parts?.minutes ?? null), label: isEn ? 'Min' : 'دقیقه' },
    { val: pad(parts?.seconds ?? null), label: isEn ? 'Sec' : 'ثانیه' },
  ];

  return (
    <div
      dir="ltr"
      aria-label={isEn ? 'Countdown timer' : 'شمارش معکوس'}
      className="inline-flex items-center gap-1 sm:gap-1.5 max-w-full"
    >
      {cells.map((cell, idx) => (
        <React.Fragment key={cell.label}>
          <div
            className={`min-w-[40px] sm:min-w-[46px] px-1.5 sm:px-2.5 py-1.5 rounded-xl text-center border backdrop-blur-md transition-colors ${
              variant === 'dark'
                ? 'bg-white/10 border-white/20 text-white shadow-[0_4px_16px_rgba(15,23,42,0.28)]'
                : 'bg-white border-red-200/90 text-slate-900 shadow-xs'
            }`}
          >
            <div className="text-xs sm:text-base font-extrabold tabular-nums leading-none">
              {cell.val}
            </div>
            <div
              className={`text-[10px] font-semibold mt-1 leading-none ${
                variant === 'dark' ? 'text-blue-200' : 'text-red-600'
              }`}
            >
              {cell.label}
            </div>
          </div>
          {idx < cells.length - 1 && (
            <span
              aria-hidden="true"
              className={`text-xs sm:text-sm font-bold ${
                variant === 'dark' ? 'text-white/45' : 'text-red-400'
              }`}
            >
              :
            </span>
          )}
        </React.Fragment>
      ))}
    </div>
  );
};

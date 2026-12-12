'use client';

import React, { useId, useState } from 'react';
import { Star } from 'lucide-react';
import { TRANSLATIONS, formatNumber } from '../shared/i18n';
import type { LocaleCode } from '../shared/types';

interface StarRatingDisplayProps {
  rating: number;
  count?: number;
  locale?: LocaleCode;
  size?: 'sm' | 'md' | 'lg';
}

const STAR_PATH =
  'M12 2.25l2.91 5.89 6.5.94-4.7 4.58 1.11 6.47L12 17.08l-5.82 3.05 1.11-6.47-4.7-4.58 6.5-.94L12 2.25z';

export const StarRatingDisplay: React.FC<StarRatingDisplayProps> = ({
  rating,
  count,
  locale = 'fa',
  size = 'sm',
}) => {
  const uid = useId();
  const safeRating = Math.max(0, Math.min(5, rating || 0));
  const isRtl = locale !== 'en';
  const t = TRANSLATIONS[locale] || TRANSLATIONS.fa;

  const iconSize =
    size === 'lg' ? 'w-6 h-6' : size === 'md' ? 'w-4 h-4' : 'w-3.5 h-3.5';

  return (
    <div
      className="inline-flex items-center gap-1.5 text-xs text-slate-600 tabular-nums"
      aria-label={`${formatNumber(safeRating, locale)} / 5`}
    >
      <div className="inline-flex items-center gap-0.5" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((idx) => {
          const fillRatio = Math.max(0, Math.min(1, safeRating - idx));
          const pct = Math.round(fillRatio * 100);
          const gradId = `${uid}-star-${idx}`;

          return (
            <svg
              key={idx}
              viewBox="0 0 24 24"
              className={`${iconSize} shrink-0`}
            >
              <defs>
                <linearGradient
                  id={gradId}
                  x1={isRtl ? '100%' : '0%'}
                  y1="0%"
                  x2={isRtl ? '0%' : '100%'}
                  y2="0%"
                >
                  <stop offset={`${pct}%`} stopColor="#f59e0b" />
                  <stop offset={`${pct}%`} stopColor="#e2e8f0" />
                </linearGradient>
              </defs>
              <path
                d={STAR_PATH}
                fill={`url(#${gradId})`}
                stroke={pct > 0 ? '#d97706' : '#cbd5e1'}
                strokeWidth="1.2"
                strokeLinejoin="round"
              />
            </svg>
          );
        })}
      </div>

      {count !== undefined && (
        <span className="text-slate-500 whitespace-nowrap">
          ({formatNumber(count, locale)} {t.reviewsLabel})
        </span>
      )}
    </div>
  );
};

interface StarRatingInputProps {
  value: number;
  onChange: (rating: number) => void;
  locale?: LocaleCode;
}

export const StarRatingInput: React.FC<StarRatingInputProps> = ({
  value,
  onChange,
  locale = 'fa',
}) => {
  const [hoverValue, setHoverValue] = useState<number | null>(null);
  const t = TRANSLATIONS[locale] || TRANSLATIONS.fa;
  const activeLimit = hoverValue !== null ? hoverValue : value;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <div
        className="inline-flex items-center gap-1"
        role="group"
        aria-label={locale === 'en' ? 'Select star rating from 0 to 5' : 'انتخاب امتیاز با ستاره از ۰ تا ۵'}
        onMouseLeave={() => setHoverValue(null)}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const filled = star <= activeLimit;
          return (
            <button
              key={star}
              type="button"
              onMouseEnter={() => setHoverValue(star)}
              onClick={() => onChange(star)}
              aria-label={locale === 'en' ? `${star} stars` : `${formatNumber(star, locale)} ستاره`}
              aria-pressed={value === star}
              className="p-1 rounded-md transition-transform hover:scale-110 focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              <Star
                className={`w-7 h-7 transition-colors ${
                  filled
                    ? 'fill-amber-400 text-amber-500'
                    : 'fill-slate-100 text-slate-300 hover:text-amber-300'
                }`}
              />
            </button>
          );
        })}
      </div>

      {value > 0 && (
        <button
          type="button"
          onClick={() => onChange(0)}
          className="text-[11px] font-medium text-slate-500 hover:text-red-600 underline-offset-2 hover:underline"
        >
          {t.clearRating}
        </button>
      )}
    </div>
  );
};

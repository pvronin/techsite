'use client';

import React from 'react';

interface BrandLogoProps {
  label: string;
  tagline?: string;
  compact?: boolean;
  dark?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  label,
  tagline,
  compact = false,
  dark = false,
}) => {
  return (
    <span className="inline-flex items-center gap-2.5 select-none">
      <svg
        width={compact ? 30 : 34}
        height={compact ? 30 : 34}
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="64"
          height="64"
          rx="16"
          fill={dark ? '#2563EB' : '#0F172A'}
        />
        <path
          d="M32 13L15 49H23.2L26.7 41H37.3L40.8 49H49L32 13Z"
          fill="#FFFFFF"
        />
        <path
          d="M29.2 34.5L32 27.6L34.8 34.5H29.2Z"
          fill={dark ? '#2563EB' : '#0F172A'}
        />
        <circle
          cx="48"
          cy="16"
          r="5"
          fill={dark ? '#93C5FD' : '#3B82F6'}
        />
      </svg>

      <span className="flex flex-col leading-none">
        <span
          className={`font-extrabold tracking-tight ${
            compact ? 'text-base sm:text-lg' : 'text-lg sm:text-xl'
          } ${dark ? 'text-white' : 'text-slate-900'}`}
        >
          {label}
        </span>
        {tagline && (
          <span
            className={`text-[10px] font-medium mt-0.5 hidden sm:block ${
              dark ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            {tagline}
          </span>
        )}
      </span>
    </span>
  );
};

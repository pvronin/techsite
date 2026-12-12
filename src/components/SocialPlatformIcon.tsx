'use client';

import React from 'react';
import type { SocialPlatform } from '../shared/social';

interface SocialPlatformIconProps {
  platform: SocialPlatform;
  className?: string;
}

export const SocialPlatformIcon: React.FC<SocialPlatformIconProps> = ({
  platform,
  className = 'w-4 h-4',
}) => {
  if (platform === 'instagram') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={className}
        aria-hidden="true"
      >
        <rect x="2.5" y="2.5" width="19" height="19" rx="5.5" />
        <circle cx="12" cy="12" r="4.2" />
        <circle cx="17.5" cy="6.5" r="1.2" fill="currentColor" stroke="none" />
      </svg>
    );
  }

  if (platform === 'telegram') {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M21.426 3.57a1.35 1.35 0 0 0-1.45-.18L2.86 10.58c-.98.41-.93 1.82.08 2.16l4.38 1.48 1.69 5.34c.24.75 1.19.95 1.72.37l2.53-2.74 4.58 3.36c.77.56 1.86.14 2.06-.79l2.49-14.51c.1-.61-.2-1.22-.96-1.68Zm-4.08 3.69-7.99 7.16c-.18.16-.3.38-.34.62l-.44 2.86-.99-3.13a.82.82 0 0 1 .34-.94l8.89-5.86c.35-.23.76.22.53.29Z" />
      </svg>
    );
  }

  // Crisp recognizable Bale Messenger mark (chat bubble + check-wave accent)
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 2.5C6.75 2.5 2.5 6.38 2.5 11.16c0 2.38 1.05 4.53 2.76 6.1l-.88 3.34a.75.75 0 0 0 1.01.88l3.58-1.56c.96.26 1.98.4 3.03.4 5.25 0 9.5-3.88 9.5-8.66S17.25 2.5 12 2.5Zm4.22 6.82-4.66 4.7a1.1 1.1 0 0 1-1.56 0l-2.22-2.24a1 1 0 1 1 1.42-1.41l1.51 1.52 3.95-3.98a1 1 0 1 1 1.56 1.41Z" />
    </svg>
  );
};

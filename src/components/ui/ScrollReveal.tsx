'use client';

import React from 'react';

export type ScrollRevealDirection = 'up' | 'down' | 'left' | 'right' | 'scale' | 'none';
export type ScrollRevealVariant = 'section' | 'card' | 'subtle';
export type ScrollRevealDelayStep = 0 | 1 | 2 | 3 | 4;

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  variant?: ScrollRevealVariant;
  direction?: ScrollRevealDirection;
  delayStep?: ScrollRevealDelayStep;
  eager?: boolean;
  threshold?: number;
  rootMargin?: string;
}

/**
 * Compatibility wrapper retained for existing call sites.
 * Content is rendered immediately in the normal document flow: no opacity hiding,
 * IntersectionObserver, timers, transforms, or animation-related runtime work.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({ children }) => <>{children}</>;

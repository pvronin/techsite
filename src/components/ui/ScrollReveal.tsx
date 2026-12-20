'use client';

import React, { useEffect, useRef, useState } from 'react';

export type ScrollRevealDirection = 'up' | 'down' | 'left' | 'right' | 'scale' | 'none';
export type ScrollRevealDelayStep = 0 | 1 | 2 | 3 | 4;

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  direction?: ScrollRevealDirection;
  delayStep?: ScrollRevealDelayStep;
  threshold?: number;
  rootMargin?: string;
}

const DIRECTION_CLASS: Record<ScrollRevealDirection, string> = {
  up: 'avatech-reveal--up',
  down: 'avatech-reveal--down',
  left: 'avatech-reveal--left',
  right: 'avatech-reveal--right',
  scale: 'avatech-reveal--scale',
  none: 'avatech-reveal--none',
};

const DELAY_CLASS: Record<ScrollRevealDelayStep, string> = {
  0: '',
  1: 'avatech-reveal-delay-1',
  2: 'avatech-reveal-delay-2',
  3: 'avatech-reveal-delay-3',
  4: 'avatech-reveal-delay-4',
};

/**
 * Zero-dependency progressive scroll-reveal wrapper inspired by MotionWrapper.
 * Uses native IntersectionObserver (once: true) + GPU-composited CSS transitions
 * so below-the-fold sections glide into view smoothly without shipping framer-motion.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  direction = 'up',
  delayStep = 0,
  threshold = 0.06,
  rootMargin = '0px 0px -40px 0px',
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [settled, setSettled] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Immediately show if user prefers reduced motion or IntersectionObserver is unavailable
    if (
      typeof window === 'undefined' ||
      typeof window.IntersectionObserver === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setVisible(true);
      setSettled(true);
      return;
    }

    // Immediately reveal elements already in view or already scrolled past (e.g. anchor jumps)
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    if (rect.top < viewportHeight - 16) {
      setVisible(true);
      return;
    }

    const observer = new window.IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting || entry.boundingClientRect.top < 0) {
            setVisible(true);
            observer.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [threshold, rootMargin]);

  useEffect(() => {
    if (!visible || settled) return;
    // Release will-change after the transition settles to keep GPU memory lean
    const timer = window.setTimeout(() => setSettled(true), 680 + delayStep * 90);
    return () => window.clearTimeout(timer);
  }, [visible, settled, delayStep]);

  const classes = [
    'avatech-reveal',
    DIRECTION_CLASS[direction],
    DELAY_CLASS[delayStep],
    visible ? 'avatech-reveal--visible' : '',
    settled ? 'avatech-reveal--settled' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <div ref={ref} className={classes}>
      {children}
    </div>
  );
};

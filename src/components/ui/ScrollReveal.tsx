'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  type ScrollRevealDelayStep,
  type ScrollRevealDirection,
  type ScrollRevealVariant,
  getRevealSettleDurationMs,
  parseRootMarginBottomInsetPx,
  resolveScrollRevealPreset,
  shouldRevealImmediately,
} from '../../shared/motion';

export type { ScrollRevealDelayStep, ScrollRevealDirection, ScrollRevealVariant };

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

const VARIANT_CLASS: Record<ScrollRevealVariant, string> = {
  section: 'avatech-reveal--section',
  card: 'avatech-reveal--card',
  subtle: 'avatech-reveal--subtle',
};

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

interface SharedObserverEntry {
  observer: IntersectionObserver;
  listeners: Map<Element, () => void>;
}

const sharedObservers = new Map<string, SharedObserverEntry>();

function observeWithSharedPool(
  element: Element,
  options: { threshold: number; rootMargin: string },
  onReveal: () => void
): () => void {
  const key = `${options.threshold}|${options.rootMargin}`;
  let entry = sharedObservers.get(key);

  if (!entry) {
    const listeners = new Map<Element, () => void>();
    const observer = new window.IntersectionObserver((entries) => {
      for (const item of entries) {
        if (item.isIntersecting || item.boundingClientRect.top < 0) {
          const callback = listeners.get(item.target);
          observer.unobserve(item.target);
          listeners.delete(item.target);
          callback?.();
        }
      }
      if (listeners.size === 0) {
        observer.disconnect();
        sharedObservers.delete(key);
      }
    }, options);
    entry = { observer, listeners };
    sharedObservers.set(key, entry);
  }

  entry.listeners.set(element, onReveal);
  entry.observer.observe(element);

  return () => {
    const current = sharedObservers.get(key);
    if (!current) return;
    current.observer.unobserve(element);
    current.listeners.delete(element);
    if (current.listeners.size === 0) {
      current.observer.disconnect();
      sharedObservers.delete(key);
    }
  };
}

/**
 * Zero-dependency progressive scroll-reveal wrapper using a shared IntersectionObserver pool
 * and GPU-composited CSS transitions driven by centralized tokens in src/shared/motion.ts.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
  variant = 'section',
  direction = 'up',
  delayStep = 0,
  eager = false,
  threshold,
  rootMargin,
}) => {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(eager);
  const [settled, setSettled] = useState(eager);

  useEffect(() => {
    if (eager) {
      setVisible(true);
      setSettled(true);
      return;
    }

    const el = ref.current;
    if (!el) return;

    if (
      typeof window === 'undefined' ||
      typeof window.IntersectionObserver === 'undefined' ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      setVisible(true);
      setSettled(true);
      return;
    }

    const preset = resolveScrollRevealPreset(variant, { threshold, rootMargin });
    const rect = el.getBoundingClientRect();
    const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
    const bottomInsetPx = parseRootMarginBottomInsetPx(preset.rootMargin);

    if (shouldRevealImmediately({ top: rect.top, viewportHeight, bottomInsetPx })) {
      setVisible(true);
      return;
    }

    return observeWithSharedPool(
      el,
      { threshold: preset.threshold, rootMargin: preset.rootMargin },
      () => setVisible(true)
    );
  }, [eager, variant, threshold, rootMargin]);

  useEffect(() => {
    if (eager || !visible || settled) return;
    const timer = window.setTimeout(
      () => setSettled(true),
      getRevealSettleDurationMs(variant, delayStep)
    );
    return () => window.clearTimeout(timer);
  }, [eager, visible, settled, variant, delayStep]);

  if (eager) {
    return className ? <div className={className}>{children}</div> : <>{children}</>;
  }

  const classes = [
    'avatech-reveal',
    VARIANT_CLASS[variant],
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

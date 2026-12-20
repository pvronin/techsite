export type ScrollRevealDirection = 'up' | 'down' | 'left' | 'right' | 'scale' | 'none';
export type ScrollRevealVariant = 'section' | 'card' | 'subtle';
export type ScrollRevealDelayStep = 0 | 1 | 2 | 3 | 4;

export interface ScrollRevealPreset {
  threshold: number;
  rootMargin: string;
  durationMs: number;
  staggerStepMs: number;
  settleBufferMs: number;
}

export const SCROLL_REVEAL_MAX_DELAY_STEP: ScrollRevealDelayStep = 4;

/**
 * Single source of truth for scroll-reveal trigger offsets and timing.
 * Keep durationMs / staggerStepMs synchronized with the `:root` CSS tokens in globals.css.
 */
export const SCROLL_REVEAL_PRESETS: Record<ScrollRevealVariant, ScrollRevealPreset> = {
  section: {
    threshold: 0.14,
    rootMargin: '0px 0px -96px 0px',
    durationMs: 720,
    staggerStepMs: 95,
    settleBufferMs: 120,
  },
  card: {
    threshold: 0.12,
    rootMargin: '0px 0px -78px 0px',
    durationMs: 680,
    staggerStepMs: 95,
    settleBufferMs: 120,
  },
  subtle: {
    threshold: 0.1,
    rootMargin: '0px 0px -60px 0px',
    durationMs: 640,
    staggerStepMs: 95,
    settleBufferMs: 120,
  },
};

export function resolveScrollRevealPreset(
  variant: ScrollRevealVariant,
  overrides?: { threshold?: number; rootMargin?: string }
): ScrollRevealPreset {
  const base = SCROLL_REVEAL_PRESETS[variant];
  return {
    ...base,
    threshold: overrides?.threshold ?? base.threshold,
    rootMargin: overrides?.rootMargin ?? base.rootMargin,
  };
}

/**
 * Extracts the bottom pixel inset from a CSS rootMargin string (e.g. "0px 0px -78px 0px" -> 78).
 * Returns 0 for non-pixel or malformed values so immediate-reveal checks never fail unexpectedly.
 */
export function parseRootMarginBottomInsetPx(rootMargin: string): number {
  const parts = rootMargin.trim().split(/\s+/);
  const bottomToken =
    parts.length === 1
      ? parts[0]
      : parts.length === 2
        ? parts[0]
        : parts.length >= 3
          ? parts[2]
          : '0px';
  const match = /^(-?\d+(?:\.\d+)?)px$/i.exec(bottomToken);
  if (!match) return 0;
  const value = Number(match[1]);
  return Number.isFinite(value) && value < 0 ? Math.abs(value) : 0;
}

export function shouldRevealImmediately(params: {
  top: number;
  viewportHeight: number;
  bottomInsetPx: number;
}): boolean {
  if (params.top < 0) return true;
  return params.top < params.viewportHeight - params.bottomInsetPx;
}

/**
 * Computes a gentle per-row stagger step so items in each grid row cascade left-to-right
 * (or right-to-left in RTL) without accumulating huge delays down long lists.
 */
export function getStaggerDelayStep(
  index: number,
  columnsPerRow: number,
  maxStep: ScrollRevealDelayStep = SCROLL_REVEAL_MAX_DELAY_STEP
): ScrollRevealDelayStep {
  const safeIndex = Math.max(0, Math.floor(index));
  const safeCols = Math.max(1, Math.floor(columnsPerRow));
  const step = Math.min(safeIndex % safeCols, maxStep);
  return step as ScrollRevealDelayStep;
}

export function getRevealSettleDurationMs(
  variant: ScrollRevealVariant,
  delayStep: ScrollRevealDelayStep
): number {
  const preset = SCROLL_REVEAL_PRESETS[variant];
  return preset.durationMs + delayStep * preset.staggerStepMs + preset.settleBufferMs;
}

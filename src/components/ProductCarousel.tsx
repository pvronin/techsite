'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useUiCoreStore } from '../context/StoreContext';
import type { Product } from '../shared/types';
import { ProductCard } from './ProductCard';

interface ProductCarouselProps {
  id: string;
  title?: string;
  subtitle?: string;
  ariaLabel?: string;
  products: Product[];
  actionLabel?: string;
  actionHref?: string;
  onActionClick?: () => void;
  headerRight?: React.ReactNode;
  autoPlayIntervalMs?: number;
}

export const ProductCarousel: React.FC<ProductCarouselProps> = ({
  id,
  title,
  subtitle,
  ariaLabel,
  products,
  actionLabel,
  actionHref,
  onActionClick,
  headerRight,
  autoPlayIntervalMs = 5500,
}) => {
  const { locale } = useUiCoreStore();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragState = useRef({
    active: false,
    startX: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    startScrollLeft: 0,
    moved: false,
  });
  const [isPaused, setIsPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);

  const isEn = locale === 'en';
  const MoreIcon = isEn ? ArrowRight : ArrowLeft;

  const scrollTrack = useCallback(
    (direction: 'prev' | 'next', wrap = false) => {
      const el = trackRef.current;
      if (!el) return;
      const step = Math.max(280, Math.round(el.clientWidth * 0.65));
      const maxScroll = el.scrollWidth - el.clientWidth;
      if (maxScroll <= 4) return;

      if (wrap && direction === 'next') {
        const atEnd = isEn
          ? el.scrollLeft >= maxScroll - 8
          : Math.abs(el.scrollLeft) >= maxScroll - 8;
        if (atEnd) {
          el.scrollTo({ left: 0, behavior: 'smooth' });
          return;
        }
      }

      const delta = isEn
        ? direction === 'next'
          ? step
          : -step
        : direction === 'next'
          ? -step
          : step;
      el.scrollBy({ left: delta, behavior: 'smooth' });
    },
    [isEn]
  );

  // Pause carousel movement when the tab is hidden or the user prefers reduced motion.
  useEffect(() => {
    if (!autoPlayIntervalMs || products.length <= 1 || isPaused) return;

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let timer: number | undefined;

    const stop = () => {
      if (timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      }
    };

    const updateAutoplay = () => {
      stop();
      if (document.hidden || motionPreference.matches) return;
      timer = window.setInterval(() => {
        scrollTrack('next', true);
      }, autoPlayIntervalMs);
    };

    updateAutoplay();
    document.addEventListener('visibilitychange', updateAutoplay);
    motionPreference.addEventListener('change', updateAutoplay);

    return () => {
      stop();
      document.removeEventListener('visibilitychange', updateAutoplay);
      motionPreference.removeEventListener('change', updateAutoplay);
    };
  }, [autoPlayIntervalMs, products.length, isPaused, scrollTrack]);

  // Smooth 1:1 mouse/pen drag-to-scroll (including over links/images) with gentle release glide
  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      if (!dragState.current.active || !trackRef.current) return;
      const dx = e.clientX - dragState.current.startX;
      if (Math.abs(dx) > 3 && !dragState.current.moved) {
        dragState.current.moved = true;
        setIsDragging(true);
      }
      if (dragState.current.moved) {
        const now = performance.now();
        const dt = Math.max(8, now - dragState.current.lastTime);
        dragState.current.velocityX = (e.clientX - dragState.current.lastX) / dt;
        dragState.current.lastX = e.clientX;
        dragState.current.lastTime = now;
        trackRef.current.scrollLeft = dragState.current.startScrollLeft - dx;
      }
    };

    const onPointerUp = () => {
      if (!dragState.current.active) return;
      const wasMoved = dragState.current.moved;
      const vel = dragState.current.velocityX;
      dragState.current.active = false;
      setIsDragging(false);
      setIsPaused(false);

      if (wasMoved && trackRef.current && Math.abs(vel) > 0.12) {
        trackRef.current.scrollBy({
          left: -Math.round(vel * 180),
          behavior: 'smooth',
        });
      }

      // Reset moved flag after click event phase completes
      setTimeout(() => {
        dragState.current.moved = false;
      }, 80);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    window.addEventListener('blur', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('blur', onPointerUp);
    };
  }, []);

  if (products.length === 0) return null;

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Let touch devices scroll natively; handle mouse/pen drag directly
    if (e.pointerType === 'touch' || e.button !== 0 || !trackRef.current) return;
    // Allow interactive buttons (Add to Cart, Bookmark, Compare) to handle normal presses cleanly
    const target = e.target as HTMLElement | null;
    if (target?.closest('button, input, select, textarea')) return;

    dragState.current = {
      active: true,
      startX: e.clientX,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      startScrollLeft: trackRef.current.scrollLeft,
      moved: false,
    };
    setIsPaused(true);
  };

  const hasTitleBlock = Boolean(title || subtitle);

  return (
    <section
      aria-labelledby={title ? id : undefined}
      aria-label={!title ? ariaLabel || subtitle || id : undefined}
      className="space-y-4"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => {
        if (!dragState.current.active) setIsPaused(false);
      }}
      onFocusCapture={() => setIsPaused(true)}
      onBlurCapture={() => setIsPaused(false)}
    >
      <div
        className={`flex flex-col sm:flex-row sm:items-end gap-3 ${
          hasTitleBlock ? 'justify-between' : 'justify-end'
        }`}
      >
        {hasTitleBlock && (
          <div className="space-y-1">
            {title && (
              <h2 id={id} className="text-xl sm:text-2xl font-extrabold text-slate-900">
                {title}
              </h2>
            )}
            {subtitle && <p className="text-sm text-slate-500">{subtitle}</p>}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3 self-start sm:self-auto">
          {headerRight}

          {actionLabel && onActionClick && (
            <a
              href={actionHref || '/shop'}
              onClick={(e) => {
                e.preventDefault();
                onActionClick();
              }}
              className="group/more text-sm font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{actionLabel}</span>
              <MoreIcon
                className={`w-4 h-4 transition-transform duration-200 ${
                  isEn ? 'group-hover/more:translate-x-0.5' : 'group-hover/more:-translate-x-0.5'
                }`}
              />
            </a>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollTrack('prev')}
              aria-label={isEn ? 'Previous products' : 'محصولات قبلی'}
              className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-900 hover:text-white hover:border-slate-900 active:scale-95 inline-flex items-center justify-center transition-all shadow-xs"
            >
              {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => scrollTrack('next')}
              aria-label={isEn ? 'Next products' : 'محصولات بعدی'}
              className="w-9 h-9 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-900 hover:text-white hover:border-slate-900 active:scale-95 inline-flex items-center justify-center transition-all shadow-xs"
            >
              {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <div
        ref={trackRef}
        data-testid="carousel-track"
        onPointerDown={handlePointerDown}
        onDragStart={(e) => e.preventDefault()}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
        onClickCapture={(e) => {
          if (dragState.current.moved) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className={`flex items-stretch gap-4 sm:gap-5 overflow-x-auto no-scrollbar pb-2 select-none ${
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {products.map((product) => (
          <div
            key={product.id}
            className="shrink-0 flex w-[82%] sm:w-[calc(50%-10px)] lg:w-[calc(33.333%-14px)] xl:w-[calc(25%-15px)]"
          >
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </section>
  );
};

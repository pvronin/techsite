import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react';
import { useStore } from '../context/StoreContext';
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
  const { locale } = useStore();
  const trackRef = useRef<HTMLDivElement>(null);
  const dragState = useRef({ active: false, startX: 0, startScrollLeft: 0, moved: false });
  const [isPaused, setIsPaused] = useState(false);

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

  // Smooth auto-play that pauses on hover, focus, or pointer drag
  useEffect(() => {
    if (!autoPlayIntervalMs || products.length <= 1 || isPaused) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }
    const timer = setInterval(() => {
      scrollTrack('next', true);
    }, autoPlayIntervalMs);
    return () => clearInterval(timer);
  }, [autoPlayIntervalMs, products.length, isPaused, scrollTrack]);

  // Smooth desktop mouse drag-to-scroll without breaking touch or normal clicks
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (!dragState.current.active || !trackRef.current) return;
      const dx = e.clientX - dragState.current.startX;
      if (Math.abs(dx) > 6) {
        dragState.current.moved = true;
      }
      if (dragState.current.moved) {
        trackRef.current.scrollLeft = dragState.current.startScrollLeft - dx;
      }
    };

    const onMouseUp = () => {
      if (!dragState.current.active) return;
      dragState.current.active = false;
      setIsPaused(false);
      // Reset moved flag after click event phase completes
      setTimeout(() => {
        dragState.current.moved = false;
      }, 60);
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, []);

  if (products.length === 0) return null;

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !trackRef.current) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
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
              className="text-sm font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{actionLabel}</span>
              <MoreIcon className="w-4 h-4" />
            </a>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => scrollTrack('prev')}
              aria-label={isEn ? 'Previous products' : 'محصولات قبلی'}
              className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center transition-colors"
            >
              {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => scrollTrack('next')}
              aria-label={isEn ? 'Next products' : 'محصولات بعدی'}
              className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center transition-colors"
            >
              {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      <div
        ref={trackRef}
        onMouseDown={handleMouseDown}
        onTouchStart={() => setIsPaused(true)}
        onTouchEnd={() => setIsPaused(false)}
        onClickCapture={(e) => {
          if (dragState.current.moved) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        className="flex items-stretch gap-4 sm:gap-5 overflow-x-auto no-scrollbar scroll-smooth snap-x snap-mandatory pb-2 cursor-grab active:cursor-grabbing select-none"
      >
        {products.map((product) => (
          <div
            key={product.id}
            className="shrink-0 flex w-[82%] sm:w-[calc(50%-10px)] lg:w-[calc(33.333%-14px)] xl:w-[calc(25%-15px)] snap-start"
          >
            <ProductCard product={product} />
          </div>
        ))}
      </div>
    </section>
  );
};

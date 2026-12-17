'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from 'lucide-react';
import { formatNumber } from '../../shared/i18n';
import { isOptimizableLocalImage } from '../../shared/media';
import { type AppRoute, routeToPath } from '../../shared/routing';
import type { LocaleCode } from '../../shared/types';
import { CountdownTimer } from '../CountdownTimer';

export interface FullWidthHeroSlide {
  id: string;
  kicker: string;
  title: string;
  desc: string;
  ctaLabel: string;
  secondaryLabel: string;
  target: AppRoute;
  secondaryTarget: AppRoute;
  image: string;
  alt: string;
  flashEndsAt?: string;
  highlightNote?: string;
}

interface HomeHeroSliderProps {
  slides: FullWidthHeroSlide[];
  locale: LocaleCode;
  onNavigate: (next: AppRoute) => void;
}

export const HomeHeroSlider: React.FC<HomeHeroSliderProps> = React.memo(
  ({ slides, locale, onNavigate }) => {
    const [slideIdx, setSlideIdx] = useState(0);
    const [heroPaused, setHeroPaused] = useState(false);
    const [manualPaused, setManualPaused] = useState(false);
    const [heroAutoplayAllowed, setHeroAutoplayAllowed] = useState(false);
    const heroDragStart = useRef<number | null>(null);

    const isEn = locale === 'en';
    const ForwardIcon = isEn ? ArrowRight : ArrowLeft;
    const safeSlideIdx = slideIdx % Math.max(1, slides.length);

    useEffect(() => {
      const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
      const updateAutoplayPermission = () => {
        setHeroAutoplayAllowed(!document.hidden && !motionPreference.matches);
      };

      updateAutoplayPermission();
      document.addEventListener('visibilitychange', updateAutoplayPermission);
      motionPreference.addEventListener('change', updateAutoplayPermission);

      return () => {
        document.removeEventListener('visibilitychange', updateAutoplayPermission);
        motionPreference.removeEventListener('change', updateAutoplayPermission);
      };
    }, []);

    useEffect(() => {
      if (heroPaused || manualPaused || !heroAutoplayAllowed || slides.length <= 1) return;
      const timer = window.setInterval(() => {
        setSlideIdx((prev) => (prev + 1) % slides.length);
      }, 6500);
      return () => window.clearInterval(timer);
    }, [heroPaused, manualPaused, heroAutoplayAllowed, slides.length]);

    const goPrevSlide = () => {
      setSlideIdx((prev) => (prev - 1 + slides.length) % slides.length);
    };

    const goNextSlide = () => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    };

    return (
      <section
        aria-label={
          isEn ? 'Featured campaigns slider' : 'اسلایدر تمام‌عرض کمپین‌ها و تخفیف‌های ویژه'
        }
        className="relative w-full overflow-hidden bg-slate-950 text-white select-none"
        role="region"
        aria-roledescription={isEn ? 'carousel' : 'اسلایدر'}
        onMouseEnter={() => setHeroPaused(true)}
        onMouseLeave={() => setHeroPaused(false)}
        onFocusCapture={() => setHeroPaused(true)}
        onBlurCapture={() => setHeroPaused(false)}
        onPointerDown={(e) => {
          heroDragStart.current = e.clientX;
        }}
        onDragStart={(e) => e.preventDefault()}
        onPointerUp={(e) => {
          if (heroDragStart.current === null) return;
          const dx = e.clientX - heroDragStart.current;
          heroDragStart.current = null;
          if (Math.abs(dx) > 40) {
            if (isEn) {
              if (dx < 0) goNextSlide();
              else goPrevSlide();
            } else {
              if (dx > 0) goNextSlide();
              else goPrevSlide();
            }
          }
        }}
      >
        {/* Layered Full-Bleed Studio Images */}
        <div className="relative min-h-[420px] sm:min-h-[470px] lg:min-h-[530px] w-full">
          {slides.map((slide, idx) => {
            const isActive = idx === safeSlideIdx;
            return (
              <div
                key={slide.id}
                aria-hidden={!isActive}
                className={`absolute inset-0 transition-opacity duration-700 ease-out ${
                  isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                }`}
              >
                <Image
                  src={slide.image}
                  alt={slide.alt}
                  fill
                  sizes="100vw"
                  priority={idx === 0}
                  unoptimized={!isOptimizableLocalImage(slide.image)}
                  draggable={false}
                  className={`object-cover object-center transition-transform duration-700 ease-out ${
                    isActive ? 'scale-100' : 'scale-105'
                  }`}
                />
                {/* Measured Contrast Scrim for WCAG AA Legibility over Photography (stronger on mobile) */}
                <div className="absolute inset-0 bg-slate-950/55 sm:bg-slate-950/15" />
                <div
                  className={`absolute inset-0 ${
                    isEn
                      ? 'bg-gradient-to-r from-slate-950/95 via-slate-950/78 to-slate-950/20'
                      : 'bg-gradient-to-l from-slate-950/95 via-slate-950/78 to-slate-950/20'
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-transparent to-slate-950/30" />
              </div>
            );
          })}

          {/* Centered Inner Grid Aligned With Storefront Width */}
          <div className="relative z-20 max-w-[1320px] mx-auto px-4 sm:px-6 min-h-[420px] sm:min-h-[470px] lg:min-h-[530px] flex flex-col justify-between py-8 sm:py-11">
            <div
              className="grid relative flex-1 items-center"
              aria-live={heroPaused || manualPaused ? 'polite' : 'off'}
            >
              {slides.map((slide, idx) => {
                const isActive = idx === safeSlideIdx;
                return (
                  <div
                    key={slide.id}
                    role="group"
                    aria-roledescription={isEn ? 'slide' : 'اسلاید'}
                    aria-label={
                      isEn
                        ? `${idx + 1} of ${slides.length}`
                        : `${formatNumber(idx + 1, locale)} از ${formatNumber(slides.length, locale)}`
                    }
                    aria-hidden={!isActive}
                    className={`col-start-1 row-start-1 max-w-2xl space-y-4 ${
                      isActive
                        ? 'opacity-100 visible translate-x-0 z-10 pointer-events-auto transition-[opacity,transform] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]'
                        : idx < safeSlideIdx
                          ? 'opacity-0 invisible -translate-x-4 z-0 pointer-events-none transition-none'
                          : 'opacity-0 invisible translate-x-4 z-0 pointer-events-none transition-none'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-bold text-blue-300 tracking-wide">
                      {slide.kicker}
                    </p>

                    <h1 className="text-2xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-white leading-[1.22] [text-wrap:balance] line-clamp-2 drop-shadow-xs">
                      {slide.title}
                    </h1>

                    <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl line-clamp-2">
                      {slide.desc}
                    </p>

                    {slide.flashEndsAt && (
                      <div className="pt-1 flex flex-wrap items-center gap-3">
                        <CountdownTimer endsAt={slide.flashEndsAt} locale={locale} variant="dark" />
                      </div>
                    )}

                    {slide.highlightNote && (
                      <p className="text-xs text-slate-300/95 font-medium">{slide.highlightNote}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <a
                        href={routeToPath(slide.target)}
                        tabIndex={isActive ? 0 : -1}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(slide.target);
                        }}
                        className="px-6 py-3 rounded-xl bg-white text-slate-950 text-sm font-bold hover:bg-blue-50 hover:-translate-y-0.5 active:scale-[0.98] transition-all whitespace-nowrap inline-flex items-center gap-2 min-h-[44px] shadow-[0_10px_25px_-8px_rgba(255,255,255,0.35)]"
                      >
                        <span>{slide.ctaLabel}</span>
                        <ForwardIcon className="w-4 h-4" />
                      </a>
                      <a
                        href={routeToPath(slide.secondaryTarget)}
                        tabIndex={isActive ? 0 : -1}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(slide.secondaryTarget);
                        }}
                        className="px-5 py-3 rounded-xl border border-white/25 bg-white/10 backdrop-blur-md text-white text-sm font-semibold hover:bg-white/20 active:scale-[0.98] transition-all whitespace-nowrap inline-flex items-center min-h-[44px]"
                      >
                        {slide.secondaryLabel}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Controls Bar inside Full-Width Hero */}
            <div className="mt-6 px-4 py-2.5 rounded-2xl border border-white/15 bg-slate-950/45 backdrop-blur-md flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {slides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    aria-label={isEn ? `Go to slide ${idx + 1}` : `رفتن به اسلاید ${idx + 1}`}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      idx === safeSlideIdx ? 'w-9 bg-white' : 'w-2.5 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
                <span className="text-xs font-mono tabular-nums text-slate-300 ms-2">
                  {formatNumber(safeSlideIdx + 1, locale)} / {formatNumber(slides.length, locale)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setManualPaused((prev) => !prev)}
                  aria-pressed={manualPaused}
                  aria-label={
                    manualPaused
                      ? isEn
                        ? 'Resume automatic slides'
                        : 'ادامه حرکت خودکار اسلایدر'
                      : isEn
                        ? 'Pause automatic slides'
                        : 'توقف حرکت خودکار اسلایدر'
                  }
                  title={
                    manualPaused
                      ? isEn
                        ? 'Resume autoplay'
                        : 'ادامه پخش خودکار'
                      : isEn
                        ? 'Pause autoplay'
                        : 'توقف پخش خودکار'
                  }
                  className={`w-9 h-9 rounded-xl border border-white/20 text-white active:scale-95 inline-flex items-center justify-center transition-all ${
                    manualPaused
                      ? 'bg-white text-slate-950'
                      : 'bg-white/10 hover:bg-white hover:text-slate-950'
                  }`}
                >
                  {manualPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={goPrevSlide}
                  aria-label={isEn ? 'Previous slide' : 'اسلاید قبلی'}
                  className="w-9 h-9 rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white hover:text-slate-950 active:scale-95 inline-flex items-center justify-center transition-all"
                >
                  {isEn ? (
                    <ChevronLeft className="w-4 h-4" />
                  ) : (
                    <ChevronRight className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={goNextSlide}
                  aria-label={isEn ? 'Next slide' : 'اسلاید بعدی'}
                  className="w-9 h-9 rounded-xl border border-white/20 bg-white/10 text-white hover:bg-white hover:text-slate-950 active:scale-95 inline-flex items-center justify-center transition-all"
                >
                  {isEn ? (
                    <ChevronRight className="w-4 h-4" />
                  ) : (
                    <ChevronLeft className="w-4 h-4" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  }
);

HomeHeroSlider.displayName = 'HomeHeroSlider';

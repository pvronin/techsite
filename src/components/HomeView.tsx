'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Headphones,
  Laptop,
  ShieldCheck,
  Smartphone,
  Truck,
  Warehouse,
} from 'lucide-react';
import { useCatalogStore, useTaxonomyStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { useProductsByIds } from '../hooks/useProductsByIds';
import {
  formatCountdownParts,
  getEffectivePrice,
  getProductDiscountPercent,
} from '../shared/catalog';
import { formatNumber, formatPrice, getCategoryLabel } from '../shared/i18n';
import type { AppRoute } from '../shared/routing';
import { parseUrlToRoute, routeToPath } from '../shared/routing';
import type { Product } from '../shared/types';
import { CountdownTimer } from './CountdownTimer';
import { ProductCarousel } from './ProductCarousel';
import { SeoHead } from './SeoHead';

const CATEGORY_PREVIEW_IMAGE: Record<string, string> = {
  laptop: '/assets/images/product_laptop_pro_1796758619144.jpg',
  mobile: '/assets/images/product_phone_flagship_1796758619926.jpg',
  accessory: '/assets/images/product_audio_headphone_1796758618192.jpg',
};

const CAMPAIGN_BANNERS = {
  flagships: '/assets/images/hero_campaign_flagships_1796999444243.jpg',
  laptops: '/assets/images/hero_campaign_laptops_1796999443819.jpg',
  audio: '/assets/images/hero_campaign_audio_1796999444045.jpg',
};

interface FullWidthHeroSlide {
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

export type HomepageProductsPayload = Awaited<ReturnType<typeof api.getHomepageProducts>>;

export const HomeView: React.FC<{
  initialHomepageData?: HomepageProductsPayload;
  initialCampaignProducts?: Product[];
}> = ({ initialHomepageData, initialCampaignProducts }) => {
  const { campaigns, banners } = useCatalogStore();
  const { categories } = useTaxonomyStore();
  const { settings, locale, t, navigate } = useUiStore();
  const [slideIdx, setSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const [heroAutoplayAllowed, setHeroAutoplayAllowed] = useState(false);
  const heroDragStart = useRef<number | null>(null);
  const [homepageProducts, setHomepageProducts] = useState<HomepageProductsPayload | null>(
    initialHomepageData ?? null
  );

  useEffect(() => {
    if (initialHomepageData) {
      setHomepageProducts(initialHomepageData);
      return;
    }
    const controller = new AbortController();
    api.getHomepageProducts(controller.signal)
      .then((result) => setHomepageProducts(result))
      .catch(() => {
        if (!controller.signal.aborted) setHomepageProducts(null);
      });
    return () => controller.abort();
  }, [initialHomepageData]);

  const isEn = locale === 'en';
  const ForwardIcon = isEn ? ArrowRight : ArrowLeft;

  const [nowMs, setNowMs] = useState<number>(0);
  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const liveCampaign = useMemo(() => {
    return (
      campaigns.find((c) => {
        if (!c.isActive || c.items.length === 0) return false;
        if (!nowMs) return true;
        return (
          new Date(c.startsAt).getTime() <= nowMs &&
          !formatCountdownParts(c.endsAt, nowMs).expired
        );
      }) || null
    );
  }, [campaigns, nowMs]);

  const campaignProductIds = useMemo(
    () => Array.from(new Set(liveCampaign?.items.map((item) => item.productId) || [])),
    [liveCampaign]
  );
  const fetchedCampaignProducts = useProductsByIds(campaignProductIds, initialCampaignProducts);
  const liveCampaignProducts = useMemo(() => {
    if (!liveCampaign) return [];
    const byId = new Map(fetchedCampaignProducts.map((product) => [product.id, product]));
    return liveCampaign.items
      .map((item) => {
        const product = byId.get(item.productId);
        if (!product) return null;
        return {
          ...product,
          flashSale: product.flashSale || {
            campaignId: liveCampaign.id,
            campaignTitle: liveCampaign.title,
            endsAt: liveCampaign.endsAt,
            flashPrice: item.flashPrice,
          },
        };
      })
      .filter((product): product is NonNullable<typeof product> => Boolean(product));
  }, [liveCampaign, fetchedCampaignProducts]);

  const featuredOrDiscounted = useMemo(
    () => homepageProducts?.featuredOrDiscounted || [],
    [homepageProducts]
  );
  const laptopProducts = useMemo(
    () => homepageProducts?.laptopProducts || [],
    [homepageProducts]
  );
  const mobileProducts = useMemo(
    () => homepageProducts?.mobileProducts || [],
    [homepageProducts]
  );
  const accessoryProducts = useMemo(
    () => homepageProducts?.accessoryProducts || [],
    [homepageProducts]
  );

  // Full-width top editorial campaign banners driven dynamically by admin-managed banners + live campaign countdown
  const heroSlides = useMemo<FullWidthHeroSlide[]>(() => {
    const activeDbBanners = banners
      .filter((b) => b.isActive)
      .slice()
      .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id);

    const maxCampaignPct =
      liveCampaignProducts.length > 0
        ? Math.max(...liveCampaignProducts.map((p) => getProductDiscountPercent(p)), 0)
        : Math.max(...featuredOrDiscounted.map((p) => getProductDiscountPercent(p)), 0);

    if (activeDbBanners.length > 0) {
      return activeDbBanners.map((b, idx) => {
        const parsedTarget = parseUrlToRoute(b.ctaPath || '/shop');
        const safeTarget: AppRoute =
          parsedTarget.view === 'not_found' ? { view: 'store' } : parsedTarget;
        const attachLiveFlash =
          Boolean(liveCampaign) &&
          (b.ctaPath === '/deals' || (idx === 0 && !activeDbBanners.some((x) => x.ctaPath === '/deals')));
        return {
          id: `banner-${b.id}`,
          kicker:
            b.kicker ||
            (attachLiveFlash && liveCampaign
              ? liveCampaign.title
              : isEn
              ? 'AVATECH FEATURED CAMPAIGN'
              : 'کمپین برگزیده آواتک'),
          title: b.title,
          desc: b.subtitle,
          ctaLabel: b.ctaLabel || t.viewAllProducts,
          secondaryLabel: safeTarget.view === 'compare' ? t.viewAllProducts : t.navCompare,
          target: safeTarget,
          secondaryTarget: safeTarget.view === 'compare' ? { view: 'store' } : { view: 'compare' },
          image: b.imageUrl || CAMPAIGN_BANNERS.flagships,
          alt: b.title,
          flashEndsAt: attachLiveFlash && liveCampaign ? liveCampaign.endsAt : undefined,
          highlightNote:
            attachLiveFlash && maxCampaignPct > 0
              ? isEn
                ? `Up to ${formatNumber(maxCampaignPct, locale)}% instant discount · Official 18-mo warranty`
                : `تا ${formatNumber(maxCampaignPct, locale)}٪ تخفیف مستقیم · گارانتی ۱۸ ماهه و رجیستری رسمی`
              : undefined,
        };
      });
    }

    const leadLaptop =
      laptopProducts.find((p) => p.isFeatured && p.stock > 0) || laptopProducts[0];
    const leadAudio =
      accessoryProducts.find((p) => p.isFeatured && p.stock > 0) || accessoryProducts[0];

    return [
      {
        id: liveCampaign ? `campaign-${liveCampaign.id}` : 'campaign-flagships',
        kicker: liveCampaign
          ? isEn
            ? `FLASH CAMPAIGN · ${formatNumber(liveCampaignProducts.length, locale)} CURATED ITEMS`
            : `جشنواره تخفیف‌های ویژه · ${formatNumber(liveCampaignProducts.length, locale)} کالای برگزیده`
          : isEn
          ? 'SEASONAL TECH OFFERS · VERIFIED STOCK'
          : 'کمپین فصلی آواتک · تخفیف ویژه پرچمداران',
        title: liveCampaign
          ? liveCampaign.title
          : isEn
          ? 'Flagship Smartphones & Pro Gear Special Event'
          : 'جشنواره فروش ویژه گوشی‌های پرچمدار و سخت‌افزار منتخب',
        desc: liveCampaign?.description
          ? liveCampaign.description
          : isEn
          ? 'Limited-time pricing on flagship smartphones and studio hardware with official warranty and instant warehouse dispatch.'
          : 'تخفیف‌های شگفت‌انگیز محدود روی گوشی‌های پرچمدار و تجهیزات دیجیتال همراه با ضمانت اصالت و ارسال سریع انبار.',
        ctaLabel: liveCampaign ? t.viewAllDeals : t.viewAllProducts,
        secondaryLabel: t.navCompare,
        target: liveCampaign ? { view: 'deals' } : { view: 'category', categorySlug: 'mobile' },
        secondaryTarget: { view: 'compare' },
        image: CAMPAIGN_BANNERS.flagships,
        alt: liveCampaign ? liveCampaign.title : t.heroTitle,
        flashEndsAt: liveCampaign?.endsAt,
        highlightNote:
          maxCampaignPct > 0
            ? isEn
              ? `Up to ${formatNumber(maxCampaignPct, locale)}% instant discount · Official 18-mo warranty`
              : `تا ${formatNumber(maxCampaignPct, locale)}٪ تخفیف مستقیم · گارانتی ۱۸ ماهه و رجیستری رسمی`
            : undefined,
      },
      {
        id: 'campaign-laptops',
        kicker: isEn
          ? `WORKSTATION & GAMING · ${formatNumber(laptopProducts.length, locale)} MODELS`
          : `کمپین تخصصی لپ‌تاپ · ${formatNumber(laptopProducts.length, locale)} مدل آماده ارسال`,
        title: isEn
          ? 'Precision Laptops Engineered for Heavy Workloads'
          : 'نسل جدید لپ‌تاپ‌های مهندسی، طراحی و گیمینگ با قیمت کمپین',
        desc: leadLaptop
          ? isEn
            ? `Explore ${leadLaptop.title} and pro notebooks starting from ${formatPrice(getEffectivePrice(leadLaptop), locale)}.`
            : `از جمله ${leadLaptop.title} و اولترابوک‌های حرفه‌ای؛ با امکان مقایسه هم‌زمان مشخصات فنی پیش از خرید.`
          : t.heroDesc,
        ctaLabel: isEn ? 'Shop Laptops Campaign' : 'مشاهده و خرید لپ‌تاپ‌ها',
        secondaryLabel: t.viewAllProducts,
        target: { view: 'category', categorySlug: 'laptop' },
        secondaryTarget: { view: 'store' },
        image: CAMPAIGN_BANNERS.laptops,
        alt: isEn ? 'Engineering laptops campaign banner' : 'بنر کمپین لپ‌تاپ‌های مهندسی آواتک',
        highlightNote: isEn
          ? '50% off shipping in Mashhad & Neyshabur · Free pickup'
          : '۵۰٪ تخفیف ارسال در مشهد و نیشابور · امکان تحویل حضوری رایگان',
      },
      {
        id: 'campaign-audio-desk',
        kicker: isEn
          ? `DESK & STUDIO GEAR · ${formatNumber(accessoryProducts.length, locale)} ESSENTIALS`
          : `فروش ویژه تجهیزات استودیویی و جانبی · ${formatNumber(accessoryProducts.length, locale)} کالا`,
        title: isEn
          ? 'Minimalist Studio Audio & Mechanical Peripherals'
          : 'تجهیز میز کار دیجیتال با هدفون‌های استودیویی و کیبورد مکانیکال',
        desc: leadAudio
          ? isEn
            ? `Upgrade your setup with ${leadAudio.title} and studio peripherals verified directly by AvaTech warehouse specialists.`
            : `تجربه صدای دقیق با ${leadAudio.title} و لوازم جانبی اورجینال همراه با فاکتور رسمی و ارسال بیمه‌شده.`
          : t.heroDesc,
        ctaLabel: isEn ? 'Explore Audio & Accessories' : 'مشاهده لوازم جانبی و صدا',
        secondaryLabel: t.navAbout,
        target: { view: 'category', categorySlug: 'accessory' },
        secondaryTarget: { view: 'about' },
        image: CAMPAIGN_BANNERS.audio,
        alt: isEn ? 'Studio headphones and keyboard banner' : 'بنر تجهیزات استودیویی و لوازم جانبی آواتک',
        highlightNote: isEn
          ? 'Serial-checked original hardware · Instant stock sync'
          : 'کنترل سریال پیش از بسته‌بندی · موجودی لحظه‌ای متصل به انبار',
      },
    ];
  }, [
    banners,
    liveCampaign,
    liveCampaignProducts,
    featuredOrDiscounted,
    laptopProducts,
    accessoryProducts,
    isEn,
    locale,
    t,
  ]);

  const safeSlideIdx = slideIdx % Math.max(1, heroSlides.length);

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
    if (heroPaused || !heroAutoplayAllowed || heroSlides.length <= 1) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => window.clearInterval(timer);
  }, [heroPaused, heroAutoplayAllowed, heroSlides.length]);

  const goPrevSlide = () => {
    setSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  const goNextSlide = () => {
    setSlideIdx((prev) => (prev + 1) % heroSlides.length);
  };

  return (
    <main className="pb-12 space-y-12">
      <SeoHead
        title={
          isEn
            ? `${t.brandName} | Specialized Laptop, Mobile & Hardware Store`
            : `${settings.storeName || 'آواتک'} | فروشگاه تخصصی لپ‌تاپ، موبایل و لوازم جانبی`
        }
        description={
          isEn
            ? 'Specialized store for engineering laptops, flagship smartphones, and studio gear with official warranty and live stock.'
            : 'مرجع تخصصی خرید و فروش لپ‌تاپ، گوشی هوشمند و تجهیزات جانبی با گارانتی رسمی، تضمین اصالت و موجودی لحظه‌ای انبار.'
        }
        canonicalPath="/"
        ogImage={CAMPAIGN_BANNERS.flagships}
      />

      {/* Full-Width Top Editorial Campaign Banner Slider */}
      <section
        aria-label={isEn ? 'Featured campaigns slider' : 'اسلایدر تمام‌عرض کمپین‌ها و تخفیف‌های ویژه'}
        className="relative w-full overflow-hidden bg-slate-950 text-white select-none"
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
          {heroSlides.map((slide, idx) => {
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
                  unoptimized={!slide.image.startsWith('/assets/images/')}
                  draggable={false}
                  className={`object-cover object-center transition-transform duration-700 ease-out ${
                    isActive ? 'scale-100' : 'scale-105'
                  }`}
                />
                {/* Measured Contrast Scrim for WCAG AA Legibility over Photography */}
                <div
                  className={`absolute inset-0 ${
                    isEn
                      ? 'bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-slate-950/25'
                      : 'bg-gradient-to-l from-slate-950/95 via-slate-950/75 to-slate-950/25'
                  }`}
                />
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/70 via-transparent to-slate-950/25" />
              </div>
            );
          })}

          {/* Centered Inner Grid Aligned With Storefront Width */}
          <div className="relative z-20 max-w-[1320px] mx-auto px-4 sm:px-6 min-h-[420px] sm:min-h-[470px] lg:min-h-[530px] flex flex-col justify-between py-8 sm:py-12">
            <div className="grid relative flex-1 items-center">
              {heroSlides.map((slide, idx) => {
                const isActive = idx === safeSlideIdx;
                return (
                  <div
                    key={slide.id}
                    aria-hidden={!isActive}
                    className={`col-start-1 row-start-1 max-w-2xl space-y-4 ${
                      isActive
                        ? 'opacity-100 visible translate-x-0 z-10 pointer-events-auto transition-[opacity,transform] duration-500 ease-out'
                        : idx < safeSlideIdx
                        ? 'opacity-0 invisible -translate-x-4 z-0 pointer-events-none transition-none'
                        : 'opacity-0 invisible translate-x-4 z-0 pointer-events-none transition-none'
                    }`}
                  >
                    <p className="text-xs sm:text-sm font-semibold text-blue-300 tracking-wide">
                      {slide.kicker}
                    </p>

                    <h1 className="text-2xl sm:text-4xl lg:text-[2.75rem] font-extrabold text-white leading-[1.22] [text-wrap:balance] line-clamp-2">
                      {slide.title}
                    </h1>

                    <p className="text-sm sm:text-base text-slate-200 leading-relaxed max-w-xl line-clamp-2">
                      {slide.desc}
                    </p>

                    {slide.flashEndsAt && (
                      <div className="pt-1 flex flex-wrap items-center gap-3">
                        <CountdownTimer endsAt={slide.flashEndsAt} locale={locale} />
                      </div>
                    )}

                    {slide.highlightNote && (
                      <p className="text-xs text-slate-300 font-medium">{slide.highlightNote}</p>
                    )}

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <a
                        href={routeToPath(slide.target)}
                        tabIndex={isActive ? 0 : -1}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(slide.target);
                        }}
                        className="px-6 py-3 rounded-xl bg-white text-slate-950 text-sm font-bold hover:bg-blue-50 transition-colors whitespace-nowrap inline-flex items-center gap-2 min-h-[44px]"
                      >
                        <span>{slide.ctaLabel}</span>
                        <ForwardIcon className="w-4 h-4" />
                      </a>
                      <a
                        href={routeToPath(slide.secondaryTarget)}
                        tabIndex={isActive ? 0 : -1}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(slide.secondaryTarget);
                        }}
                        className="px-5 py-3 rounded-xl border border-white/25 bg-white/10 backdrop-blur-xs text-white text-sm font-semibold hover:bg-white/20 transition-colors whitespace-nowrap inline-flex items-center min-h-[44px]"
                      >
                        {slide.secondaryLabel}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Controls Bar inside Full-Width Hero */}
            <div className="pt-6 border-t border-white/15 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                {heroSlides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setSlideIdx(idx)}
                    aria-label={isEn ? `Go to slide ${idx + 1}` : `رفتن به اسلاید ${idx + 1}`}
                    className={`h-2 rounded-full transition-all duration-300 ${
                      idx === safeSlideIdx
                        ? 'w-9 bg-white'
                        : 'w-2.5 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
                <span className="text-xs font-mono tabular-nums text-slate-300 ms-2">
                  {formatNumber(safeSlideIdx + 1, locale)} / {formatNumber(heroSlides.length, locale)}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={goPrevSlide}
                  aria-label={isEn ? 'Previous slide' : 'اسلاید قبلی'}
                  className="w-10 h-10 rounded-xl border border-white/25 bg-slate-900/55 text-white hover:bg-white hover:text-slate-950 inline-flex items-center justify-center transition-colors"
                >
                  {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                </button>
                <button
                  type="button"
                  onClick={goNextSlide}
                  aria-label={isEn ? 'Next slide' : 'اسلاید بعدی'}
                  className="w-10 h-10 rounded-xl border border-white/25 bg-slate-900/55 text-white hover:bg-white hover:text-slate-950 inline-flex items-center justify-center transition-colors"
                >
                  {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="max-w-[1320px] mx-auto px-4 sm:px-6 space-y-14">

      {/* Live Timed Group Flash Campaign Carousel */}
      {liveCampaign && liveCampaignProducts.length > 0 && (
        <section className="bg-red-50/50 border border-red-200 rounded-2xl p-5 sm:p-7 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-red-200/70">
            <div className="space-y-1">
              <div className="inline-flex items-center gap-2 text-red-700 font-extrabold text-lg sm:text-2xl">
                <Flame className="w-5 h-5 shrink-0" />
                <h2>{liveCampaign.title}</h2>
              </div>
              {liveCampaign.description && (
                <p className="text-xs sm:text-sm text-slate-600">{liveCampaign.description}</p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <CountdownTimer endsAt={liveCampaign.endsAt} locale={locale} variant="light" />
              <a
                href={routeToPath({ view: 'deals' })}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ view: 'deals' });
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-red-700 transition-colors whitespace-nowrap"
              >
                <span>{t.viewAllDeals}</span>
                <ForwardIcon className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          <ProductCarousel
            id="carousel-flash-deals"
            ariaLabel={liveCampaign.title}
            products={liveCampaignProducts}
            autoPlayIntervalMs={5000}
          />
        </section>
      )}

      {/* Category Portals */}
      <section aria-labelledby="home-categories-heading" className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 id="home-categories-heading" className="text-2xl font-extrabold text-slate-900">
              {t.categoriesTitle}
            </h2>
            <p className="text-sm text-slate-500 mt-1">{t.categoriesSubtitle}</p>
          </div>
          <a
            href={routeToPath({ view: 'store' })}
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'store' });
            }}
            className="text-sm font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
          >
            <span>{t.viewAllProducts}</span>
            <ForwardIcon className="w-4 h-4" />
          </a>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {(categories.length > 0
            ? categories
            : [
                {
                  id: 1,
                  slug: 'laptop',
                  name: t.navLaptops,
                  skuPrefix: 'LAP',
                  description: isEn
                    ? 'Engineering, gaming, ultrabook, and business laptops with official warranty.'
                    : 'لپ‌تاپ‌های مهندسی، گیمینگ، الترابوک و بیزینسی با گارانتی رسمی.',
                  isActive: true,
                },
                {
                  id: 2,
                  slug: 'mobile',
                  name: t.navMobiles,
                  skuPrefix: 'MOB',
                  description: isEn
                    ? 'Flagship smartphones with official warranty and sealed packaging.'
                    : 'گوشی‌های پرچمدار و میان‌رده با رجیستری قانونی و گارانتی معتبر.',
                  isActive: true,
                },
                {
                  id: 3,
                  slug: 'accessory',
                  name: t.navAccessories,
                  skuPrefix: 'ACC',
                  description: isEn
                    ? 'Studio ANC headphones, mechanical keyboards, and pro desk gear.'
                    : 'هدفون‌های حذف نویز، کیبورد مکانیکال و تجهیزات میز کار دیجیتال.',
                  isActive: true,
                },
              ]
          ).map((cat) => {
            const count = homepageProducts?.categoryTotals[cat.slug] || 0;
            const previewImg =
              CATEGORY_PREVIEW_IMAGE[cat.slug] ||
              '/assets/images/product_accessory_dock_1796758619786.jpg';
            const Icon =
              cat.slug === 'laptop' ? Laptop : cat.slug === 'mobile' ? Smartphone : Headphones;
            const catLabel = getCategoryLabel(cat.slug, categories, locale);

            return (
              <a
                key={cat.slug}
                href={routeToPath({ view: 'category', categorySlug: cat.slug })}
                onClick={(e) => {
                  e.preventDefault();
                  navigate({ view: 'category', categorySlug: cat.slug });
                }}
                className="group bg-white border border-slate-200 rounded-2xl overflow-hidden flex flex-col hover:-translate-y-0.5 hover:shadow-md transition-all"
              >
                <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
                  <Image
                    src={previewImg}
                    alt={catLabel}
                    fill
                    sizes="(max-width: 768px) 100vw, 33vw"
                    unoptimized={!previewImg.startsWith('/assets/images/')}
                    draggable={false}
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-lg font-extrabold text-slate-900 group-hover:text-blue-700 transition-colors flex items-center gap-2">
                        <Icon className="w-4 h-4 text-blue-700" />
                        <span>{catLabel}</span>
                      </h3>
                      <span className="text-xs text-slate-500 tabular-nums">
                        {formatNumber(count, locale)} {isEn ? 'items' : 'کالا'}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                      {cat.description}
                    </p>
                  </div>
                  <span className="text-xs font-semibold text-blue-700 inline-flex items-center gap-1 pt-2 border-t border-slate-100">
                    <span>{isEn ? `Explore ${catLabel}` : `مشاهده دسته ${catLabel}`}</span>
                    <ForwardIcon className="w-3.5 h-3.5" />
                  </span>
                </div>
              </a>
            );
          })}
        </div>
      </section>

      {/* Dynamic Auto-Playing & Draggable Product Carousels */}
      <ProductCarousel
        id="carousel-featured"
        title={t.discountedTitle}
        subtitle={
          isEn
            ? 'Curated discounted hardware and popular picks with live inventory'
            : 'محصولات تخفیف‌دار و پرفروش با امکان افزودن سریع به مقایسه'
        }
        products={featuredOrDiscounted}
        actionLabel={t.viewAllProducts}
        actionHref="/shop"
        onActionClick={() => navigate({ view: 'store' })}
        autoPlayIntervalMs={5800}
      />

      <ProductCarousel
        id="carousel-laptops"
        title={isEn ? 'Engineering & Gaming Laptops' : 'لپ‌تاپ‌های مهندسی و گیمینگ'}
        subtitle={
          isEn
            ? 'Apple, ASUS ROG, Lenovo ThinkPad, Dell XPS & HP'
            : 'تنوع کامل پردازنده‌های M3 Max، Core Ultra و Ryzen همراه با مقایسه فنی'
        }
        products={laptopProducts}
        actionLabel={isEn ? 'All Laptops' : 'همه لپ‌تاپ‌ها'}
        actionHref="/category/laptop"
        onActionClick={() => navigate({ view: 'category', categorySlug: 'laptop' })}
        autoPlayIntervalMs={6600}
      />

      <ProductCarousel
        id="carousel-mobiles"
        title={isEn ? 'Flagship Smartphones' : 'گوشی‌های پرچمدار و هوشمند'}
        subtitle={
          isEn
            ? 'Apple, Samsung & Xiaomi flagships with official warranty'
            : 'جدیدترین پرچمداران اپل، سامسونگ و شیائومی با رجیستری و گارانتی معتبر'
        }
        products={mobileProducts}
        actionLabel={isEn ? 'All Mobiles' : 'همه موبایل‌ها'}
        actionHref="/category/mobile"
        onActionClick={() => navigate({ view: 'category', categorySlug: 'mobile' })}
        autoPlayIntervalMs={7400}
      />

      <ProductCarousel
        id="carousel-accessories"
        title={isEn ? 'Studio Audio & Accessories' : 'لوازم جانبی و تجهیزات استودیویی'}
        subtitle={
          isEn
            ? 'ANC headphones, mechanical keyboards, displays & precision peripherals'
            : 'هدفون‌های حذف نویز، کیبوردهای مکانیکال، ماوس و پاوربانک‌های سریع'
        }
        products={accessoryProducts}
        actionLabel={isEn ? 'All Accessories' : 'همه لوازم جانبی'}
        actionHref="/category/accessory"
        onActionClick={() => navigate({ view: 'category', categorySlug: 'accessory' })}
        autoPlayIntervalMs={8200}
      />

      {/* Hardware Authenticity & Logistics Section */}
      <section className="bg-slate-900 text-white rounded-2xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <p className="text-xs font-semibold text-blue-400">
            {isEn ? 'Integrated Sales & Smart Fulfillment' : 'زیرساخت فروش و پردازش یکپارچه'}
          </p>
          <h2 className="text-2xl font-extrabold leading-snug">
            {isEn
              ? 'Full Transparency from Spec Comparison to Official Invoice Delivery'
              : 'شفافیت کامل از مقایسه مشخصات تا تحویل با فاکتور رسمی'}
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            {isEn
              ? 'Every item carries a verified SKU, real-time stock tracking, multi-angle photography, printable invoices, and verified buyer ratings with pros & cons.'
              : 'تمامی کالاهای ثبت‌شده در آواتک دارای کد اختصاصی (SKU)، کنترل اصالت فیزیکی، فاکتور قابل چاپ و دیدگاه‌های تخصصی خریداران با نقاط قوت و ضعف هستند.'}
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <a
              href={routeToPath({ view: 'about' })}
              onClick={(e) => {
                e.preventDefault();
                navigate({ view: 'about' });
              }}
              className="px-5 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold hover:bg-blue-50 transition-colors"
            >
              {isEn ? 'About AvaTech' : 'درباره آواتک بیشتر بدانید'}
            </a>
            <a
              href={routeToPath({ view: 'contact' })}
              onClick={(e) => {
                e.preventDefault();
                navigate({ view: 'contact' });
              }}
              className="px-5 py-2.5 rounded-xl border border-slate-700 text-slate-100 text-xs font-semibold hover:bg-slate-800 transition-colors"
            >
              {isEn ? 'Pre-Sale Consultation' : 'مشاوره پیش از خرید و تماس با ما'}
            </a>
          </div>
        </div>

        <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-4">
          <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex items-start gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold">
                {isEn ? 'Authenticity Guarantee' : 'تضمین اصالت و گارانتی'}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isEn
                  ? 'Factory seal and serial inspection prior to dispatch'
                  : 'بررسی سریال و پلمپ کارخانه پیش از خروج از انبار'}
              </p>
            </div>
          </div>
          <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex items-start gap-3">
            <Warehouse className="w-5 h-5 text-blue-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold">
                {isEn ? 'Free In-Person Store Pickup' : 'تحویل حضوری یا ارسال سریع'}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isEn
                  ? 'Zero shipping fee on store pickup & 50% off for Mashhad/Neyshabur'
                  : 'امکان خرید حضوری بدون هزینه ارسال و ۵۰٪ تخفیف ارسال برای مشهد و نیشابور'}
              </p>
            </div>
          </div>
          <div className="bg-slate-800/70 border border-slate-700 rounded-xl p-4 flex items-start gap-3">
            <Truck className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
            <div>
              <div className="text-sm font-bold">
                {isEn ? 'Insured Shockproof Packaging' : 'ارسال ایمن و بیمه‌شده'}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {isEn
                  ? 'Protective packaging engineered for high-value electronics'
                  : 'بسته‌بندی ضدضربه استاندارد برای تجهیزات حساس دیجیتال'}
              </p>
            </div>
          </div>
        </div>
      </section>
      </div>
    </main>
  );
};

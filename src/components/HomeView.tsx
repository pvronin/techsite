import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { useStore } from '../context/StoreContext';
import {
  formatCountdownParts,
  getEffectivePrice,
  getProductDiscountPercent,
} from '../shared/catalog';
import { formatNumber, formatPrice, getCategoryLabel } from '../shared/i18n';
import { type AppRoute, routeToPath } from '../shared/routing';
import { CountdownTimer } from './CountdownTimer';
import { ProductCarousel } from './ProductCarousel';
import { SeoHead } from './SeoHead';

const CATEGORY_PREVIEW_IMAGE: Record<string, string> = {
  laptop: '/src/assets/images/product_laptop_pro_1796758619144.jpg',
  mobile: '/src/assets/images/product_phone_flagship_1796758619926.jpg',
  accessory: '/src/assets/images/product_audio_headphone_1796758618192.jpg',
};

interface DynamicHeroSlide {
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
  badgeText?: string;
  priceText?: string;
  originalPriceText?: string;
}

export const HomeView: React.FC = () => {
  const { products, campaigns, categories, settings, locale, t, navigate } = useStore();
  const [slideIdx, setSlideIdx] = useState(0);
  const [heroPaused, setHeroPaused] = useState(false);
  const heroDragStart = useRef<number | null>(null);

  const isEn = locale === 'en';
  const ForwardIcon = isEn ? ArrowRight : ArrowLeft;

  const activeProducts = useMemo(() => products.filter((p) => p.isActive), [products]);

  const liveCampaign = useMemo(() => {
    const now = Date.now();
    return (
      campaigns.find((c) => {
        if (!c.isActive) return false;
        return (
          new Date(c.startsAt).getTime() <= now &&
          !formatCountdownParts(c.endsAt, now).expired &&
          c.items.length > 0
        );
      }) || null
    );
  }, [campaigns]);

  const liveCampaignProducts = useMemo(() => {
    if (!liveCampaign) return [];
    const byId = new Map(activeProducts.map((p) => [p.id, p]));
    return liveCampaign.items
      .map((item) => {
        const prod = byId.get(item.productId);
        if (!prod) return null;
        return {
          ...prod,
          flashSale: prod.flashSale || {
            campaignId: liveCampaign.id,
            campaignTitle: liveCampaign.title,
            endsAt: liveCampaign.endsAt,
            flashPrice: item.flashPrice,
          },
        };
      })
      .filter((p): p is NonNullable<typeof p> => Boolean(p));
  }, [liveCampaign, activeProducts]);

  const featuredOrDiscounted = useMemo(() => {
    const deals = activeProducts.filter(
      (p) => getProductDiscountPercent(p) > 0 || p.isFeatured
    );
    return (deals.length > 0 ? deals : activeProducts).slice(0, 8);
  }, [activeProducts]);

  const laptopProducts = useMemo(
    () => activeProducts.filter((p) => p.category === 'laptop'),
    [activeProducts]
  );

  const mobileProducts = useMemo(
    () => activeProducts.filter((p) => p.category === 'mobile'),
    [activeProducts]
  );

  const accessoryProducts = useMemo(
    () => activeProducts.filter((p) => p.category === 'accessory'),
    [activeProducts]
  );

  // Build Hero slides dynamically from live campaigns & database products (no hardcoded product copy)
  const heroSlides = useMemo<DynamicHeroSlide[]>(() => {
    const slides: DynamicHeroSlide[] = [];

    if (liveCampaign && liveCampaignProducts.length > 0) {
      const lead = liveCampaignProducts[0];
      const maxPct = Math.max(...liveCampaignProducts.map((p) => getProductDiscountPercent(p)), 0);
      slides.push({
        id: `campaign-${liveCampaign.id}`,
        kicker: isEn
          ? `LIMITED FLASH CAMPAIGN · ${formatNumber(liveCampaignProducts.length, locale)} ITEMS`
          : `فروش ویژه زمان‌دار · ${formatNumber(liveCampaignProducts.length, locale)} کالای برگزیده`,
        title: liveCampaign.title,
        desc:
          liveCampaign.description ||
          (isEn
            ? 'Curated hardware offers with live countdown pricing before stock runs out.'
            : 'جشنواره تخفیف گروهی با شمارش معکوس لحظه‌ای و موجودی واقعی انبار.'),
        ctaLabel: t.viewAllDeals,
        secondaryLabel: t.navStore,
        target: { view: 'deals' },
        secondaryTarget: { view: 'store' },
        image: lead.images[0] || lead.imageUrl,
        alt: liveCampaign.title,
        flashEndsAt: liveCampaign.endsAt,
        badgeText:
          maxPct > 0
            ? isEn
              ? `Up to ${formatNumber(maxPct, locale)}% OFF`
              : `تا ${formatNumber(maxPct, locale)}٪ تخفیف`
            : undefined,
      });
    }

    const heroLaptop =
      laptopProducts.find((p) => p.isFeatured && p.stock > 0) || laptopProducts[0];
    if (heroLaptop) {
      const eff = getEffectivePrice(heroLaptop);
      const pct = getProductDiscountPercent(heroLaptop);
      slides.push({
        id: `laptop-${heroLaptop.id}`,
        kicker: `${getCategoryLabel(heroLaptop.category, categories, locale)} · ${heroLaptop.specs.processor || heroLaptop.brand}`,
        title: heroLaptop.title,
        desc: heroLaptop.subtitle || heroLaptop.description,
        ctaLabel: isEn ? 'View Laptop Details' : 'مشاهده و بررسی محصول',
        secondaryLabel: isEn ? 'All Laptops' : 'همه لپ‌تاپ‌ها',
        target: { view: 'product', slugOrId: heroLaptop.slug },
        secondaryTarget: { view: 'category', categorySlug: 'laptop' },
        image: heroLaptop.images[0] || heroLaptop.imageUrl,
        alt: heroLaptop.title,
        priceText: formatPrice(eff, locale),
        originalPriceText: pct > 0 ? formatPrice(heroLaptop.price, locale) : undefined,
        badgeText: pct > 0 ? `${formatNumber(pct, locale)}${isEn ? '% OFF' : '٪ تخفیف'}` : undefined,
      });
    }

    const heroMobile =
      mobileProducts.find((p) => p.isFeatured && p.stock > 0) || mobileProducts[0];
    if (heroMobile) {
      const eff = getEffectivePrice(heroMobile);
      const pct = getProductDiscountPercent(heroMobile);
      slides.push({
        id: `mobile-${heroMobile.id}`,
        kicker: `${getCategoryLabel(heroMobile.category, categories, locale)} · ${heroMobile.specs.storage || heroMobile.brand}`,
        title: heroMobile.title,
        desc: heroMobile.subtitle || heroMobile.description,
        ctaLabel: isEn ? 'View Smartphone' : 'مشاهده مشخصات و خرید',
        secondaryLabel: isEn ? 'All Mobiles' : 'همه موبایل‌ها',
        target: { view: 'product', slugOrId: heroMobile.slug },
        secondaryTarget: { view: 'category', categorySlug: 'mobile' },
        image: heroMobile.images[0] || heroMobile.imageUrl,
        alt: heroMobile.title,
        priceText: formatPrice(eff, locale),
        originalPriceText: pct > 0 ? formatPrice(heroMobile.price, locale) : undefined,
        badgeText: pct > 0 ? `${formatNumber(pct, locale)}${isEn ? '% OFF' : '٪ تخفیف'}` : undefined,
      });
    }

    const heroAccessory =
      accessoryProducts.find((p) => p.isFeatured && p.stock > 0) || accessoryProducts[0];
    if (heroAccessory) {
      const eff = getEffectivePrice(heroAccessory);
      const pct = getProductDiscountPercent(heroAccessory);
      slides.push({
        id: `acc-${heroAccessory.id}`,
        kicker: `${getCategoryLabel(heroAccessory.category, categories, locale)} · ${heroAccessory.brand}`,
        title: heroAccessory.title,
        desc: heroAccessory.subtitle || heroAccessory.description,
        ctaLabel: isEn ? 'Explore Accessory' : 'مشاهده و سفارش کالا',
        secondaryLabel: isEn ? 'All Accessories' : 'همه لوازم جانبی',
        target: { view: 'product', slugOrId: heroAccessory.slug },
        secondaryTarget: { view: 'category', categorySlug: 'accessory' },
        image: heroAccessory.images[0] || heroAccessory.imageUrl,
        alt: heroAccessory.title,
        priceText: formatPrice(eff, locale),
        originalPriceText: pct > 0 ? formatPrice(heroAccessory.price, locale) : undefined,
        badgeText: pct > 0 ? `${formatNumber(pct, locale)}${isEn ? '% OFF' : '٪ تخفیف'}` : undefined,
      });
    }

    if (slides.length === 0) {
      slides.push({
        id: 'store-intro',
        kicker: t.heroKicker,
        title: t.heroTitle,
        desc: t.heroDesc,
        ctaLabel: t.heroPrimaryCta,
        secondaryLabel: t.navCompare,
        target: { view: 'store' },
        secondaryTarget: { view: 'compare' },
        image: '/src/assets/images/hero_tech_studio_1796758617619.jpg',
        alt: t.heroTitle,
      });
    }

    return slides;
  }, [
    liveCampaign,
    liveCampaignProducts,
    laptopProducts,
    mobileProducts,
    accessoryProducts,
    categories,
    isEn,
    locale,
    t,
  ]);

  const safeSlideIdx = slideIdx % Math.max(1, heroSlides.length);

  useEffect(() => {
    if (heroPaused || heroSlides.length <= 1) return;
    const timer = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % heroSlides.length);
    }, 6500);
    return () => clearInterval(timer);
  }, [heroPaused, heroSlides.length]);

  const goPrevSlide = () => {
    setSlideIdx((prev) => (prev - 1 + heroSlides.length) % heroSlides.length);
  };

  const goNextSlide = () => {
    setSlideIdx((prev) => (prev + 1) % heroSlides.length);
  };

  const jsonLd = useMemo(
    () => ({
      '@context': 'https://schema.org',
      '@type': 'WebSite',
      name: isEn ? t.brandName : settings.storeName || t.brandName,
      url: typeof window !== 'undefined' ? window.location.origin : '',
      potentialAction: {
        '@type': 'SearchAction',
        target: `${typeof window !== 'undefined' ? window.location.origin : ''}/shop`,
      },
    }),
    [settings.storeName, isEn, t.brandName]
  );

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-14">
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
        ogImage="/src/assets/images/hero_tech_studio_1796758617619.jpg"
        jsonLd={jsonLd}
      />

      {/* Smooth Cross-Fade & Slide Dynamic Hero Slider (Pause-on-hover + Touch/Mouse Swipe) */}
      <section
        className="bg-white border border-slate-200 rounded-2xl overflow-hidden"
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
        <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
          {/* Left/Text Sliding Stack */}
          <div className="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-between gap-6">
            <div className="grid relative overflow-hidden min-h-[250px] sm:min-h-[260px]">
              {heroSlides.map((slide, idx) => {
                const isActive = idx === safeSlideIdx;
                return (
                  <div
                    key={slide.id}
                    aria-hidden={!isActive}
                    className={`col-start-1 row-start-1 bg-white flex flex-col justify-between gap-4 ${
                      isActive
                        ? 'opacity-100 visible translate-x-0 z-10 pointer-events-auto transition-[opacity,transform] duration-500 ease-out'
                        : idx < safeSlideIdx
                        ? 'opacity-0 invisible -translate-x-4 z-0 pointer-events-none transition-none'
                        : 'opacity-0 invisible translate-x-4 z-0 pointer-events-none transition-none'
                    }`}
                  >
                    <div className="space-y-3.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-semibold text-blue-700">
                          {slide.kicker}
                        </span>
                        {slide.badgeText && (
                          <span className="px-2 py-0.5 rounded bg-red-600 text-white text-[11px] font-bold tabular-nums">
                            {slide.badgeText}
                          </span>
                        )}
                      </div>

                      <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold text-slate-900 leading-tight [text-wrap:balance] line-clamp-2">
                        {slide.title}
                      </h1>

                      <p className="text-sm sm:text-base text-slate-600 leading-relaxed max-w-xl line-clamp-2">
                        {slide.desc}
                      </p>

                      {slide.flashEndsAt ? (
                        <div className="pt-1 flex flex-wrap items-center gap-3">
                          <CountdownTimer endsAt={slide.flashEndsAt} locale={locale} />
                        </div>
                      ) : slide.priceText ? (
                        <div className="flex items-baseline gap-3 pt-1">
                          <span className="text-lg sm:text-xl font-extrabold text-slate-900 tabular-nums">
                            {slide.priceText}
                          </span>
                          {slide.originalPriceText && (
                            <span className="text-xs sm:text-sm text-slate-400 line-through tabular-nums">
                              {slide.originalPriceText}
                            </span>
                          )}
                        </div>
                      ) : null}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <a
                        href={routeToPath(slide.target)}
                        tabIndex={isActive ? 0 : -1}
                        onClick={(e) => {
                          e.preventDefault();
                          navigate(slide.target);
                        }}
                        className="px-6 py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700 transition-colors whitespace-nowrap inline-flex items-center gap-2"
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
                        className="px-5 py-3 rounded-xl border border-slate-200 bg-white text-slate-800 text-sm font-medium hover:bg-slate-50 transition-colors whitespace-nowrap"
                      >
                        {slide.secondaryLabel}
                      </a>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="space-y-4">
              {/* Slide Controls */}
              <div className="flex items-center justify-between pt-2">
                <div className="flex items-center gap-1.5">
                  {heroSlides.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSlideIdx(idx)}
                      aria-label={isEn ? `Slide ${idx + 1}` : `اسلاید ${idx + 1}`}
                      className={`h-2 rounded-full transition-all duration-300 ${
                        idx === safeSlideIdx
                          ? 'w-7 bg-blue-700'
                          : 'w-2 bg-slate-300 hover:bg-slate-400'
                      }`}
                    />
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={goPrevSlide}
                    aria-label={isEn ? 'Previous slide' : 'اسلاید قبلی'}
                    className="w-8 h-8 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 inline-flex items-center justify-center transition-colors"
                  >
                    {isEn ? <ChevronLeft className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={goNextSlide}
                    aria-label={isEn ? 'Next slide' : 'اسلاید بعدی'}
                    className="w-8 h-8 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 inline-flex items-center justify-center transition-colors"
                  >
                    {isEn ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 grid grid-cols-3 gap-4 text-xs">
                <div>
                  <div className="font-bold text-slate-900 text-sm tabular-nums">
                    {isEn ? '18 Mo' : '۱۸ ماه'}
                  </div>
                  <div className="text-slate-500">
                    {isEn ? 'Official Warranty' : 'گارانتی رسمی'}
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm tabular-nums">
                    {isEn ? '24h' : '۲۴ ساعته'}
                  </div>
                  <div className="text-slate-500">
                    {isEn ? 'Fast Dispatch' : 'پردازش انبار'}
                  </div>
                </div>
                <div>
                  <div className="font-bold text-slate-900 text-sm tabular-nums">
                    {isEn ? '50% Off' : 'تخفیف ۵۰٪'}
                  </div>
                  <div className="text-slate-500">
                    {isEn ? 'Mashhad / Neyshabur' : 'ارسال مشهد و نیشابور'}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right/Image Layered Smooth Crossfade Viewport */}
          <div className="lg:col-span-6 relative min-h-[260px] lg:min-h-[440px] bg-slate-100 overflow-hidden select-none">
            {heroSlides.map((slide, idx) => {
              const isActive = idx === safeSlideIdx;
              return (
                <img
                  key={slide.id}
                  src={slide.image}
                  alt={slide.alt}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  className={`absolute inset-0 w-full h-full object-cover transition-all duration-700 ease-out ${
                    isActive
                      ? 'opacity-100 scale-100 z-10'
                      : 'opacity-0 scale-105 z-0 pointer-events-none'
                  }`}
                />
              );
            })}
          </div>
        </div>
      </section>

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
            const count = activeProducts.filter((p) => p.category === cat.slug).length;
            const previewImg =
              CATEGORY_PREVIEW_IMAGE[cat.slug] ||
              '/src/assets/images/product_accessory_dock_1796758619786.jpg';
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
                <div className="aspect-[16/10] bg-slate-100 overflow-hidden">
                  <img
                    src={previewImg}
                    alt={catLabel}
                    loading="lazy"
                    decoding="async"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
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
    </main>
  );
};

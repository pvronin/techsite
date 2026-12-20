'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { ArrowLeft, ArrowRight, Flame, Headphones, Laptop, Smartphone } from 'lucide-react';
import {
  useCatalogStore,
  useTaxonomyStore,
  useUiActions,
  useUiCoreStore,
} from '../context/StoreContext';
import { api } from '../services/api';
import { useProductsByIds } from '../hooks/useProductsByIds';
import {
  formatCountdownParts,
  getEffectivePrice,
  getProductDiscountPercent,
} from '../shared/catalog';
import { formatNumber, formatPrice, getCategoryLabel } from '../shared/i18n';
import { isOptimizableLocalImage } from '../shared/media';
import type { AppRoute } from '../shared/routing';
import { parseUrlToRoute, routeToPath } from '../shared/routing';
import type { Product } from '../shared/types';
import { CountdownTimer } from './CountdownTimer';
import { ProductCarousel } from './ProductCarousel';
import { type FullWidthHeroSlide, HomeHeroSlider } from './home/HomeHeroSlider';
import { getStaggerDelayStep } from '../shared/motion';
import { ScrollReveal } from './ui/ScrollReveal';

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

export type HomepageProductsPayload = Awaited<ReturnType<typeof api.getHomepageProducts>>;

export const HomeView: React.FC<{
  initialHomepageData?: HomepageProductsPayload;
  initialCampaignProducts?: Product[];
  logisticsSlot?: React.ReactNode;
}> = ({ initialHomepageData, initialCampaignProducts, logisticsSlot }) => {
  const { campaigns, banners } = useCatalogStore();
  const { categories } = useTaxonomyStore();
  const { locale, t } = useUiCoreStore();
  const { navigate } = useUiActions();
  const [homepageProducts, setHomepageProducts] = useState<HomepageProductsPayload | null>(
    initialHomepageData ?? null
  );

  useEffect(() => {
    if (initialHomepageData) {
      setHomepageProducts(initialHomepageData);
      return;
    }
    const controller = new AbortController();
    api
      .getHomepageProducts(controller.signal)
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
          new Date(c.startsAt).getTime() <= nowMs && !formatCountdownParts(c.endsAt, nowMs).expired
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
  const laptopProducts = useMemo(() => homepageProducts?.laptopProducts || [], [homepageProducts]);
  const mobileProducts = useMemo(() => homepageProducts?.mobileProducts || [], [homepageProducts]);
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
          (b.ctaPath === '/deals' ||
            (idx === 0 && !activeDbBanners.some((x) => x.ctaPath === '/deals')));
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

    const leadLaptop = laptopProducts.find((p) => p.isFeatured && p.stock > 0) || laptopProducts[0];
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
        alt: isEn
          ? 'Studio headphones and keyboard banner'
          : 'بنر تجهیزات استودیویی و لوازم جانبی آواتک',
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

  return (
    <main className="pb-12 space-y-12">
      {/* Full-Width Top Editorial Campaign Banner Slider */}
      <HomeHeroSlider slides={heroSlides} locale={locale} onNavigate={navigate} />

      <div className="max-w-[1320px] mx-auto px-3.5 sm:px-6 space-y-12 sm:space-y-14">
        {/* Live Timed Group Flash Campaign Carousel */}
        {liveCampaign && liveCampaignProducts.length > 0 && (
          <ScrollReveal direction="up">
            <section className="bg-gradient-to-br from-red-50/90 via-rose-50/40 to-white border border-red-200/80 rounded-2xl p-4 sm:p-7 space-y-5 shadow-[0_8px_24px_-12px_rgba(220,38,38,0.16)]">
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-red-200/70">
                <div className="space-y-1">
                  <div className="inline-flex items-center gap-2 text-red-700 font-extrabold text-base sm:text-2xl">
                    <span className="w-8 h-8 rounded-xl bg-red-600 text-white inline-flex items-center justify-center shrink-0 shadow-xs">
                      <Flame className="w-4 h-4" />
                    </span>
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
                    className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold inline-flex items-center gap-1.5 hover:bg-red-700 active:scale-[0.98] transition-all whitespace-nowrap shadow-xs"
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
          </ScrollReveal>
        )}

        {/* Category Portals */}
        <section aria-labelledby="home-categories-heading" className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
            <div>
              <h2
                id="home-categories-heading"
                className="text-xl sm:text-2xl font-extrabold text-slate-900"
              >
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
              className="group/all text-sm font-semibold text-blue-700 hover:text-blue-800 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <span>{t.viewAllProducts}</span>
              <ForwardIcon
                className={`w-4 h-4 transition-transform duration-200 ${
                  isEn ? 'group-hover/all:translate-x-0.5' : 'group-hover/all:-translate-x-0.5'
                }`}
              />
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
            ).map((cat, idx) => {
              const count = homepageProducts?.categoryTotals[cat.slug] || 0;
              const previewImg =
                CATEGORY_PREVIEW_IMAGE[cat.slug] ||
                '/assets/images/product_accessory_dock_1796758619786.jpg';
              const Icon =
                cat.slug === 'laptop' ? Laptop : cat.slug === 'mobile' ? Smartphone : Headphones;
              const catLabel = getCategoryLabel(cat.slug, categories, locale);
              const delayStep = getStaggerDelayStep(idx, 3);

              return (
                <ScrollReveal
                  key={cat.slug}
                  variant="card"
                  direction="up"
                  delayStep={delayStep}
                  className="h-full"
                >
                  <a
                    href={routeToPath({ view: 'category', categorySlug: cat.slug })}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate({ view: 'category', categorySlug: cat.slug });
                    }}
                    className="group h-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[0_14px_30px_-14px_rgba(15,23,42,0.16)] transition-all duration-200"
                  >
                    <div className="relative aspect-[16/10] bg-slate-100 overflow-hidden">
                      <Image
                        src={previewImg}
                        alt={catLabel}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        unoptimized={!isOptimizableLocalImage(previewImg)}
                        draggable={false}
                        className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
                      />
                      <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/15 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
                    </div>
                    <div className="p-5 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <h3 className="text-lg font-extrabold text-slate-900 group-hover:text-blue-700 transition-colors flex items-center gap-2">
                            <span className="w-7 h-7 rounded-lg bg-blue-50 text-blue-700 inline-flex items-center justify-center shrink-0 group-hover:bg-blue-700 group-hover:text-white transition-colors">
                              <Icon className="w-4 h-4" />
                            </span>
                            <span>{catLabel}</span>
                          </h3>
                          <span className="text-xs font-medium text-slate-500 tabular-nums">
                            {formatNumber(count, locale)} {isEn ? 'items' : 'کالا'}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 leading-relaxed line-clamp-2">
                          {cat.description}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-blue-700 inline-flex items-center gap-1.5 pt-2.5 border-t border-slate-100">
                        <span>{isEn ? `Explore ${catLabel}` : `مشاهده دسته ${catLabel}`}</span>
                        <ForwardIcon
                          className={`w-3.5 h-3.5 transition-transform duration-200 ${
                            isEn ? 'group-hover:translate-x-1' : 'group-hover:-translate-x-1'
                          }`}
                        />
                      </span>
                    </div>
                  </a>
                </ScrollReveal>
              );
            })}
          </div>
        </section>

        {/* Dynamic Auto-Playing & Draggable Product Carousels */}
        <ScrollReveal direction="up" className="pt-2 border-t border-slate-200/70">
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
        </ScrollReveal>

        <ScrollReveal direction="up" className="pt-2 border-t border-slate-200/70">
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
        </ScrollReveal>

        <ScrollReveal direction="up" className="pt-2 border-t border-slate-200/70">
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
        </ScrollReveal>

        <ScrollReveal direction="up" className="pt-2 border-t border-slate-200/70">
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
        </ScrollReveal>

        {/* Hardware Authenticity & Logistics Section (Server-rendered when provided) */}
        {logisticsSlot && <ScrollReveal direction="scale">{logisticsSlot}</ScrollReveal>}
      </div>
    </main>
  );
};

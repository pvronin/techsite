'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Flame, Tag } from 'lucide-react';
import { useCatalogStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { useProductsByIds } from '../hooks/useProductsByIds';
import type { Product } from '../shared/types';
import { formatCountdownParts, getProductDiscountPercent } from '../shared/catalog';
import { formatNumber } from '../shared/i18n';
import { routeToPath } from '../shared/routing';
import { CountdownTimer } from './CountdownTimer';
import { ProductCard } from './ProductCard';
import type { FlashCampaign } from '../shared/types';
import { getStaggerDelayStep } from '../shared/motion';
import { ScrollReveal } from './ui/ScrollReveal';

interface DealsViewProps {
  initialCampaigns?: FlashCampaign[];
  initialCampaignProducts?: Product[];
  initialDiscountedProducts?: Product[];
}

export const DealsView: React.FC<DealsViewProps> = ({
  initialCampaigns,
  initialCampaignProducts,
  initialDiscountedProducts,
}) => {
  const { campaigns } = useCatalogStore();
  const { locale, t, navigate } = useUiStore();
  const isEn = locale === 'en';
  const ForwardIcon = isEn ? ArrowRight : ArrowLeft;
  const [nowMs, setNowMs] = useState<number>(0);
  useEffect(() => {
    setNowMs(Date.now());
    const timer = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  const activeSourceCampaigns = useMemo(
    () => (campaigns.length > 0 ? campaigns : initialCampaigns || []),
    [campaigns, initialCampaigns]
  );

  const liveCampaigns = useMemo(() => {
    return activeSourceCampaigns.filter((c) => {
      if (!c.isActive) return false;
      if (!nowMs) return true;
      const startOk = new Date(c.startsAt).getTime() <= nowMs;
      const endOk = !formatCountdownParts(c.endsAt, nowMs).expired;
      return startOk && endOk;
    });
  }, [activeSourceCampaigns, nowMs]);

  const campaignProductIds = useMemo(
    () =>
      Array.from(
        new Set(liveCampaigns.flatMap((campaign) => campaign.items.map((item) => item.productId)))
      ),
    [liveCampaigns]
  );
  const campaignProducts = useProductsByIds(campaignProductIds, initialCampaignProducts);
  const productMap = useMemo(
    () => new Map<number, Product>(campaignProducts.map((product) => [product.id, product])),
    [campaignProducts]
  );

  const [discountedProducts, setDiscountedProducts] = useState<Product[]>(
    initialDiscountedProducts ?? []
  );
  useEffect(() => {
    if (initialDiscountedProducts !== undefined) {
      setDiscountedProducts(initialDiscountedProducts);
      return;
    }
    let active = true;
    api
      .getProducts({ discountedOnly: true, page: 1, pageSize: 48, sort: 'price_asc' })
      .then((result) => {
        if (active) setDiscountedProducts(result.products);
      })
      .catch(() => {
        if (active) setDiscountedProducts([]);
      });
    return () => {
      active = false;
    };
  }, [initialDiscountedProducts]);

  const campaignProductIdSet = useMemo(() => new Set(campaignProductIds), [campaignProductIds]);
  const otherDiscountedProducts = useMemo(
    () =>
      discountedProducts.filter(
        (product) => product.isActive && !campaignProductIdSet.has(product.id)
      ),
    [discountedProducts, campaignProductIdSet]
  );

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-10">
      {/* Header */}
      <header className="bg-slate-900 text-white rounded-2xl p-6 sm:p-8 space-y-4">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-slate-400">
          <a
            href={routeToPath({ view: 'home' })}
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'home' });
            }}
            className="hover:text-white"
          >
            {t.navHome}
          </a>
          <span>/</span>
          <span className="text-white font-semibold">{t.navDeals}</span>
        </nav>

        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 text-xs font-bold text-red-400">
              <Flame className="w-4 h-4" />
              <span>{isEn ? 'LIMITED-TIME CAMPAIGNS' : 'فروش ویژه زمان‌دار آواتک'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold">{t.dealsTitle}</h1>
            <p className="text-sm text-slate-300 max-w-2xl">{t.dealsSubtitle}</p>
          </div>

          <a
            href={routeToPath({ view: 'store' })}
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'store' });
            }}
            className="px-5 py-2.5 rounded-xl bg-white text-slate-900 text-xs font-bold inline-flex items-center gap-2 hover:bg-blue-50 self-start md:self-auto whitespace-nowrap"
          >
            <span>{t.viewAllProducts}</span>
            <ForwardIcon className="w-4 h-4" />
          </a>
        </div>
      </header>

      {/* Live Timed Campaigns */}
      {liveCampaigns.length === 0 ? (
        <section className="bg-white border border-slate-200 rounded-2xl p-10 text-center space-y-3">
          <Tag className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="text-lg font-bold text-slate-900">
            {isEn
              ? 'No timed flash campaigns active right now'
              : 'در حال حاضر جشنواره زمان‌داری فعال نیست'}
          </h2>
          <p className="text-sm text-slate-500">
            {isEn
              ? 'Check standard discounted items below or browse the full hardware catalog.'
              : 'می‌توانید محصولات تخفیف‌دار عادی را در بخش پایین یا کاتالوگ فروشگاه ببینید.'}
          </p>
        </section>
      ) : (
        <div className="space-y-10">
          {liveCampaigns.map((campaign, campIdx) => {
            const campaignProducts = campaign.items
              .map((item) => {
                const prod = productMap.get(item.productId);
                if (!prod || !prod.isActive) return null;
                return {
                  ...prod,
                  flashSale: prod.flashSale || {
                    campaignId: campaign.id,
                    campaignTitle: campaign.title,
                    endsAt: campaign.endsAt,
                    flashPrice: item.flashPrice,
                  },
                };
              })
              .filter((p): p is NonNullable<typeof p> => Boolean(p));

            if (campaignProducts.length === 0) return null;

            const headerBanner = (
              <div className="bg-red-50/70 border border-red-200 rounded-2xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-red-700 font-extrabold text-lg sm:text-xl">
                    <Flame className="w-5 h-5 shrink-0" />
                    <h2>{campaign.title}</h2>
                  </div>
                  {campaign.description && (
                    <p className="text-xs sm:text-sm text-slate-600">{campaign.description}</p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs font-semibold text-slate-600">
                    {isEn ? 'Ends in:' : 'زمان باقی‌مانده:'}
                  </span>
                  <CountdownTimer endsAt={campaign.endsAt} locale={locale} variant="light" />
                </div>
              </div>
            );

            return (
              <section key={campaign.id} className="space-y-5">
                {campIdx === 0 ? (
                  headerBanner
                ) : (
                  <ScrollReveal variant="section">{headerBanner}</ScrollReveal>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
                  {campaignProducts.map((product, idx) => (
                    <ScrollReveal
                      key={`${campaign.id}-${product.id}`}
                      variant="card"
                      eager={campIdx === 0 && idx < 4}
                      delayStep={getStaggerDelayStep(idx, 4)}
                      className="h-full"
                    >
                      <ProductCard product={product} priority={campIdx === 0 && idx < 2} />
                    </ScrollReveal>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Additional Discounted Products */}
      {otherDiscountedProducts.length > 0 && (
        <section className="space-y-5 pt-4 border-t border-slate-200">
          <ScrollReveal variant="section">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">
                  {isEn ? 'More Discounted Hardware' : 'سایر کالاهای تخفیف‌دار فروشگاه'}
                </h2>
                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {formatNumber(otherDiscountedProducts.length, locale)}{' '}
                  {isEn ? 'products with price reductions' : 'کالا با تخفیف مستقیم'}
                </p>
              </div>
            </div>
          </ScrollReveal>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 items-stretch">
            {otherDiscountedProducts.map((product, idx) => (
              <ScrollReveal
                key={product.id}
                variant="card"
                eager={liveCampaigns.length === 0 && idx < 4}
                delayStep={getStaggerDelayStep(idx, 4)}
                className="h-full"
              >
                <ProductCard product={product} priority={liveCampaigns.length === 0 && idx < 2} />
              </ScrollReveal>
            ))}
          </div>
        </section>
      )}
    </main>
  );
};

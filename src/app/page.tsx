import type { Metadata } from 'next';
import React from 'react';
import { getServerContext } from '../../server/db/bootstrap';
import { getRequestOrigin } from '../../server/next/origin';
import { getHomepageData, getPublicBootstrapData } from '../../server/services/storefront-data';
import { formatCountdownParts } from '../shared/catalog';
import { HomeView } from '../components/HomeView';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const title = `${siteName} | فروشگاه تخصصی لپ‌تاپ، موبایل و لوازم جانبی`;
  const description =
    'مرجع تخصصی خرید و فروش لپ‌تاپ، گوشی هوشمند و تجهیزات جانبی با گارانتی رسمی، تضمین اصالت و موجودی لحظه‌ای انبار.';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: ['/assets/images/hero_campaign_flagships_1796999444243.jpg'],
    },
  };
}

export default async function HomePage() {
  const [{ settings, campaigns }, homepageData, origin] = await Promise.all([
    Promise.resolve(getPublicBootstrapData()),
    Promise.resolve(getHomepageData()),
    getRequestOrigin(),
  ]);

  const now = Date.now();
  const liveCampaign =
    campaigns.find(
      (c) =>
        c.isActive &&
        new Date(c.startsAt).getTime() <= now &&
        !formatCountdownParts(c.endsAt, now).expired &&
        c.items.length > 0
    ) || null;

  const campaignIds = Array.from(
    new Set(liveCampaign?.items.map((item) => item.productId) || [])
  );
  const initialCampaignProducts =
    campaignIds.length > 0
      ? getServerContext().productRepo.findManyByIds(campaignIds, false)
      : [];

  const siteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: settings.storeName || 'آواتک',
    url: `${origin}/`,
    potentialAction: {
      '@type': 'SearchAction',
      target: `${origin}/shop?q={search_term_string}`,
      'query-input': 'required name=search_term_string',
    },
  };

  return (
    <>
      <script
        id="avatech-ssr-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(siteJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <HomeView
        initialHomepageData={homepageData}
        initialCampaignProducts={initialCampaignProducts}
      />
    </>
  );
}

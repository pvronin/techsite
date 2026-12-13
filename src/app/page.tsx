import type { Metadata } from 'next';
import React from 'react';
import { getPublicOrigin } from '../../server/config/env';
import {
  getHomepageData,
  getLiveHomepageCampaignProducts,
  getPublicBootstrapData,
} from '../../server/services/storefront-data';
import { HomeView } from '../components/HomeView';
import { HomeLogisticsSectionServer } from '../components/home/HomeLogisticsSectionServer';

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const title = `${siteName} | فروشگاه تخصصی لپ‌تاپ، موبایل و لوازم جانبی`;
  const description =
    'مرجع تخصصی خرید و فروش لپ‌تاپ، گوشی هوشمند و تجهیزات جانبی با گارانتی رسمی، تضمین اصالت و موجودی لحظه‌ای انبار.';

  return {
    title,
    description,
    alternates: {
      canonical: '/',
    },
    openGraph: {
      title,
      description,
      url: '/',
      images: ['/assets/images/hero_campaign_flagships_1796999444243.jpg'],
    },
  };
}

export default function HomePage() {
  const { settings, campaigns } = getPublicBootstrapData();
  const homepageData = getHomepageData();
  const initialCampaignProducts = getLiveHomepageCampaignProducts(campaigns);
  const defaultLocale = settings.defaultLocale || 'fa';
  const origin = getPublicOrigin();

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
        logisticsSlot={<HomeLogisticsSectionServer locale={defaultLocale} />}
      />
    </>
  );
}

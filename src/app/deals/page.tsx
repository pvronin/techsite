import type { Metadata } from 'next';
import React from 'react';
import { getDealsPageData, getPublicBootstrapData } from '../../../server/services/storefront-data';
import { DealsView } from '../../components/DealsView';

export const revalidate = 30;

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const title = `تخفیف‌های ویژه زمان‌دار | ${siteName}`;
  const description = 'جشنواره‌های تخفیف گروهی و فروش شگفت‌انگیز زمان‌دار با قیمت مصوب در آواتک.';
  return {
    title,
    description,
    alternates: { canonical: '/deals' },
    openGraph: { title, description, url: '/deals' },
  };
}

export default function DealsPage() {
  const data = getDealsPageData();
  return (
    <DealsView
      initialCampaigns={data.campaigns}
      initialCampaignProducts={data.campaignProducts}
      initialDiscountedProducts={data.discountedProducts}
    />
  );
}

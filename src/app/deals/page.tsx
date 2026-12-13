import type { Metadata } from 'next';
import React from 'react';
import { getDealsPageData, getPublicBootstrapData } from '../../../server/services/storefront-data';
import { DealsView } from '../../components/DealsView';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  return {
    title: `تخفیف‌های ویژه زمان‌دار | ${siteName}`,
    description: 'جشنواره‌های تخفیف گروهی و فروش شگفت‌انگیز زمان‌دار با قیمت مصوب در آواتک.',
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

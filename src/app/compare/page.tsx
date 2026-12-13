import type { Metadata } from 'next';
import React from 'react';
import {
  getComparePageData,
  getPublicBootstrapData,
} from '../../../server/services/storefront-data';
import { CompareView } from '../../components/CompareView';

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const title = `مقایسه هم‌زمان دو محصول | ${siteName}`;
  const description =
    'مقایسه دقیق مشخصات فنی، پردازنده، رم، قیمت و امتیاز کاربران دو محصول در فروشگاه آواتک.';
  return {
    title,
    description,
    alternates: { canonical: '/compare' },
    openGraph: { title, description, url: '/compare' },
  };
}

export default function ComparePage() {
  const initialProducts = getComparePageData();
  return <CompareView initialProducts={initialProducts} />;
}

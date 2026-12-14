import type { Metadata } from 'next';
import React from 'react';
import {
  getPublicBootstrapData,
  getStorefrontRouteData,
} from '../../../server/services/storefront-data';
import { StorefrontView } from '../../components/StorefrontView';

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const title = `فروشگاه و کاتالوگ محصولات | ${siteName}`;
  const description =
    'مشاهده، مقایسه و فیلتر تخصصی لپ‌تاپ، موبایل و لوازم جانبی بر اساس برند، رم، حافظه، تخفیف، امتیاز و قیمت.';

  return {
    title,
    description,
    alternates: {
      canonical: '/shop',
    },
    openGraph: {
      title,
      description,
      url: '/shop',
    },
  };
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const pageName = `فروشگاه و کاتالوگ محصولات | ${siteName}`;
  const description =
    'مشاهده، جستجو و فیلتر تخصصی لپ‌تاپ، موبایل و لوازم جانبی بر اساس برند، رم، حافظه، تخفیف، امتیاز و قیمت.';

  const routeData = getStorefrontRouteData({
    categorySlug: 'all',
    searchParams: sp,
    pageName,
    description,
    routePath: '/shop',
  });

  return (
    <>
      <script
        id="avatech-ssr-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(routeData.collectionJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <StorefrontView
        initialQuery={routeData.filters.search || undefined}
        initialFilters={routeData.filters}
        initialFacets={routeData.facets}
        initialPage={routeData.initialPagedProducts.page}
        initialPagedProducts={routeData.initialPagedProducts}
      />
    </>
  );
}

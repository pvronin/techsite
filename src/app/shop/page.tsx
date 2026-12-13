import type { Metadata } from 'next';
import React from 'react';
import { getRequestOrigin } from '../../../server/next/origin';
import { getCatalogListingData, getPublicBootstrapData } from '../../../server/services/storefront-data';
import { STOREFRONT_PAGE_SIZE } from '../../shared/catalog';
import { parseStorefrontSearchParams } from '../../shared/storefront-query';
import { StorefrontView } from '../../components/StorefrontView';

export const dynamic = 'force-dynamic';

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const title = `فروشگاه و کاتالوگ محصولات | ${siteName}`;
  const description =
    'مشاهده، مقایسه و فیلتر تخصصی لپ‌تاپ، موبایل و لوازم جانبی بر اساس برند، رم، حافظه، تخفیف، امتیاز و قیمت.';

  return {
    title,
    description,
    openGraph: {
      title,
      description,
    },
  };
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [sp, origin] = await Promise.all([searchParams, getRequestOrigin()]);
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const { filters, page } = parseStorefrontSearchParams(sp, 'all');

  const initialPagedProducts = getCatalogListingData({
    search: filters.search,
    category: 'all',
    brands: filters.brands,
    minPrice: filters.minPrice,
    maxPrice: filters.maxPrice,
    inStockOnly: filters.inStockOnly,
    discountedOnly: filters.discountedOnly,
    minRating: filters.minRating,
    rams: filters.rams,
    storages: filters.storages,
    sort: filters.sort,
    page,
    pageSize: STOREFRONT_PAGE_SIZE,
  });

  const collectionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: `فروشگاه و کاتالوگ محصولات | ${siteName}`,
    description:
      'مشاهده، جستجو و فیلتر تخصصی لپ‌تاپ، موبایل و لوازم جانبی بر اساس برند، رم، حافظه، تخفیف، امتیاز و قیمت.',
    url: `${origin}/shop`,
  };

  return (
    <>
      <script
        id="avatech-ssr-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(collectionJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <StorefrontView
        initialQuery={filters.search || undefined}
        initialFilters={filters}
        initialPage={initialPagedProducts.page}
        initialPagedProducts={initialPagedProducts}
      />
    </>
  );
}

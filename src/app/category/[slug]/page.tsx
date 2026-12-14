import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import {
  getPublicBootstrapData,
  getStorefrontRouteData,
} from '../../../../server/services/storefront-data';
import { StorefrontView } from '../../../components/StorefrontView';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const { categories, settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const cat = categories.find((c) => c.slug === decodedSlug);

  if (!cat) {
    return { title: `۴۰۴ — دسته‌بندی یافت نشد | ${siteName}` };
  }

  const title = `خرید ${cat.name} با گارانتی رسمی | ${siteName}`;
  const description =
    cat.description || `مشاهده و مقایسه جدیدترین مدل‌های ${cat.name} در فروشگاه ${siteName}.`;

  const canonical = `/category/${encodeURIComponent(decodedSlug)}`;

  return {
    title,
    description,
    alternates: {
      canonical,
    },
    openGraph: {
      title,
      description,
      url: canonical,
    },
  };
}

export default async function CategoryPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ slug }, sp] = await Promise.all([params, searchParams]);
  const decodedSlug = decodeURIComponent(slug);
  const { categories, settings } = getPublicBootstrapData();
  const cat = categories.find((c) => c.slug === decodedSlug);
  if (!cat) {
    notFound();
  }

  const siteName = settings.storeName || 'آواتک';
  const pageName = `خرید ${cat.name} با گارانتی رسمی | ${siteName}`;
  const description =
    cat.description || `مشاهده و مقایسه جدیدترین مدل‌های ${cat.name} در فروشگاه ${siteName}.`;

  const routeData = getStorefrontRouteData({
    categorySlug: decodedSlug,
    searchParams: sp,
    pageName,
    description,
    routePath: `/category/${encodeURIComponent(decodedSlug)}`,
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
        categorySlug={decodedSlug}
        initialQuery={routeData.filters.search || undefined}
        initialFilters={routeData.filters}
        initialFacets={routeData.facets}
        initialPage={routeData.initialPagedProducts.page}
        initialPagedProducts={routeData.initialPagedProducts}
      />
    </>
  );
}

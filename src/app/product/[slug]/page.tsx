import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { getPublicOrigin } from '../../../../server/config/env';
import {
  getProductDetailData,
  getPublicBootstrapData,
} from '../../../../server/services/storefront-data';
import { getEffectivePrice } from '../../../shared/catalog';
import { getCategoryLabel } from '../../../shared/i18n';
import { routeToPath } from '../../../shared/routing';
import { ProductDetailView } from '../../../components/ProductDetailView';

export const revalidate = 60;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const { settings } = getPublicBootstrapData();
  const siteName = settings.storeName || 'آواتک';
  const detail = getProductDetailData(decodedSlug);

  if (!detail) {
    return { title: `۴۰۴ — کالا یافت نشد | ${siteName}` };
  }

  const { product } = detail;
  const title = `${product.title} | ${siteName}`;
  const description = product.subtitle || product.description.slice(0, 155);
  const firstImg = product.images[0] || product.imageUrl;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      images: firstImg ? [firstImg] : undefined,
    },
  };
}

export default async function ProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const detail = getProductDetailData(decodedSlug);

  if (!detail) {
    notFound();
  }

  const { product, reviews } = detail;
  const { categories, settings } = getPublicBootstrapData();
  const defaultLocale = settings.defaultLocale || 'fa';
  const origin = getPublicOrigin();
  const effectivePrice = getEffectivePrice(product);
  const gallery = product.images.length > 0 ? product.images : [product.imageUrl];
  const productUrl = `${origin}${routeToPath({ view: 'product', slugOrId: product.slug })}`;
  const categoryLabel = getCategoryLabel(product.category, categories, defaultLocale);

  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'Product',
      name: product.title,
      description: product.description,
      sku: product.sku,
      image: gallery.map((img) => (img.startsWith('http') ? img : `${origin}${img}`)),
      brand: {
        '@type': 'Brand',
        name: product.brand,
      },
      offers: {
        '@type': 'Offer',
        url: productUrl,
        priceCurrency: 'IRR',
        price: effectivePrice * 10,
        availability:
          product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
      },
      ...(product.reviewCount > 0
        ? {
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: product.ratingAvg,
              reviewCount: product.reviewCount,
              bestRating: 5,
              worstRating: 0,
            },
          }
        : {}),
    },
    {
      '@context': 'https://schema.org',
      '@type': 'BreadcrumbList',
      itemListElement: [
        {
          '@type': 'ListItem',
          position: 1,
          name: defaultLocale === 'en' ? 'Home' : 'صفحه اصلی',
          item: `${origin}/`,
        },
        {
          '@type': 'ListItem',
          position: 2,
          name: categoryLabel,
          item: `${origin}${routeToPath({ view: 'category', categorySlug: product.category })}`,
        },
        {
          '@type': 'ListItem',
          position: 3,
          name: product.title,
          item: productUrl,
        },
      ],
    },
  ];

  return (
    <>
      <script
        id="avatech-ssr-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replace(/</g, '\\u003c'),
        }}
      />
      <ProductDetailView
        key={decodedSlug}
        slugOrId={decodedSlug}
        initialProduct={product}
        initialReviews={reviews}
      />
    </>
  );
}

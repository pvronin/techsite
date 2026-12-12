import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { getServerContext } from '../../../../server/db/bootstrap';
import { getEffectivePrice } from '../../../shared/catalog';
import { ProductDetailView } from '../../../components/ProductDetailView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const { productRepo, settingsRepo } = getServerContext();
  const settings = settingsRepo.getSettings();
  const siteName = settings.storeName || 'آواتک';
  const product = productRepo.findBySlugOrId(decodedSlug);

  if (!product || !product.isActive) {
    return { title: `۴۰۴ — کالا یافت نشد | ${siteName}` };
  }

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
  const { productRepo } = getServerContext();
  const product = productRepo.findBySlugOrId(decodedSlug);

  if (!product || !product.isActive) {
    notFound();
  }

  const effectivePrice = getEffectivePrice(product);

  const productJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: product.title,
    description: product.description,
    sku: product.sku,
    image: product.images.length > 0 ? product.images : [product.imageUrl],
    brand: {
      '@type': 'Brand',
      name: product.brand,
    },
    offers: {
      '@type': 'Offer',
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
  };

  return (
    <>
      <script
        id="avatech-ssr-jsonld"
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd).replace(/</g, '\\u003c'),
        }}
      />
      <ProductDetailView slugOrId={decodedSlug} />
    </>
  );
}

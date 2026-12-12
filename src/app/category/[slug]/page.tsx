import type { Metadata } from 'next';
import React from 'react';
import { notFound } from 'next/navigation';
import { getServerContext } from '../../../../server/db/bootstrap';
import { StorefrontView } from '../../../components/StorefrontView';

export const dynamic = 'force-dynamic';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const { taxonomyRepo, settingsRepo } = getServerContext();
  const settings = settingsRepo.getSettings();
  const siteName = settings.storeName || 'آواتک';
  const cat = taxonomyRepo.listCategories(false).find((c) => c.slug === decodedSlug);

  if (!cat) {
    return { title: `۴۰۴ — دسته‌بندی یافت نشد | ${siteName}` };
  }

  const title = `خرید ${cat.name} با گارانتی رسمی | ${siteName}`;
  const description =
    cat.description || `مشاهده و مقایسه جدیدترین مدل‌های ${cat.name} در فروشگاه ${siteName}.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
    },
  };
}

export default async function CategoryPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const decodedSlug = decodeURIComponent(slug);
  const { taxonomyRepo } = getServerContext();
  const cat = taxonomyRepo.listCategories(false).find((c) => c.slug === decodedSlug);
  if (!cat) {
    notFound();
  }

  return <StorefrontView categorySlug={decodedSlug} />;
}

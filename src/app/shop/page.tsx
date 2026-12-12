import type { Metadata } from 'next';
import React from 'react';
import { StorefrontView } from '../../components/StorefrontView';

export const metadata: Metadata = {
  title: 'فروشگاه و کاتالوگ محصولات | آواتک',
  description:
    'مشاهده، مقایسه و فیلتر تخصصی لپ‌تاپ، موبایل و لوازم جانبی بر اساس برند، رم، حافظه و قیمت.',
};

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const sp = await searchParams;
  const q = typeof sp.q === 'string' ? sp.q : undefined;
  return <StorefrontView initialQuery={q} />;
}

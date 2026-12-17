'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, Bookmark } from 'lucide-react';
import { useAuthStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import type { Product } from '../shared/types';
import { ProductCard } from './ProductCard';
import { PageHeader } from './ui/Primitives';

export const BookmarksView: React.FC = () => {
  const { bookmarkIds, user } = useAuthStore();
  const { navigate } = useUiStore();
  const [bookmarkedProducts, setBookmarkedProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let active = true;
    if (!user) {
      setBookmarkedProducts([]);
      setLoading(false);
      return () => {
        active = false;
      };
    }

    setLoading(true);
    setLoadError('');
    api
      .getBookmarks()
      .then((result) => {
        if (active) setBookmarkedProducts(result.products);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setBookmarkedProducts([]);
        setLoadError(error instanceof Error ? error.message : 'بارگذاری علاقه‌مندی‌ها ناموفق بود');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [user?.id, bookmarkIds]);

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <PageHeader
        title="علاقه‌مندی‌های من"
        description="محصولاتی که برای مقایسه یا خرید بعدی نشان‌گذاری کرده‌اید."
        actions={
          <button type="button" onClick={() => navigate({ view: 'store' })} className="inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-700">
            <ArrowRight className="w-4 h-4" />
            <span>بازگشت به فروشگاه</span>
          </button>
        }
      />

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          در حال بارگذاری علاقه‌مندی‌ها...
        </div>
      ) : loadError ? (
        <div
          role="alert"
          className="bg-white border border-red-200 rounded-2xl p-8 text-center text-sm text-red-700"
        >
          {loadError}
        </div>
      ) : bookmarkedProducts.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-4">
          <Bookmark className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-base font-bold text-slate-900">لیست علاقه‌مندی‌های شما خالی است</p>
          <p className="text-sm text-slate-500">
            روی آیکون نشان‌گذاری روی کارت هر محصول کلیک کنید تا در این بخش ذخیره شود.
          </p>
          <button
            type="button"
            onClick={() => navigate({ view: 'store' })}
            className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-blue-700"
          >
            مشاهده محصولات
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 min-[380px]:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6">
          {bookmarkedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
};

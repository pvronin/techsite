'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, Bookmark } from 'lucide-react';
import { useAuthStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import type { Product } from '../shared/types';
import { getStaggerDelayStep } from '../shared/motion';
import { ProductCard } from './ProductCard';
import { ScrollReveal } from './ui/ScrollReveal';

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
    <main className="max-w-[1320px] mx-auto px-3.5 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">علاقه‌مندی‌های من</h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            محصولاتی که برای مقایسه یا خرید بعدی نشان‌گذاری کرده‌اید.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ view: 'store' })}
          className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-slate-700 hover:text-slate-900 shrink-0"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فروشگاه</span>
        </button>
      </div>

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
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {bookmarkedProducts.map((product, idx) => (
            <ScrollReveal
              key={product.id}
              variant="card"
              eager={idx < 3}
              delayStep={getStaggerDelayStep(idx, 3)}
              className="h-full"
            >
              <ProductCard product={product} />
            </ScrollReveal>
          ))}
        </div>
      )}
    </main>
  );
};

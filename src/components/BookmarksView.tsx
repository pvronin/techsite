import React, { useMemo } from 'react';
import { ArrowRight, Bookmark } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { ProductCard } from './ProductCard';

export const BookmarksView: React.FC = () => {
  const { products, bookmarkIds, navigate } = useStore();

  const bookmarkedProducts = useMemo(() => {
    const idSet = new Set(bookmarkIds);
    return products.filter((p) => idSet.has(p.id));
  }, [products, bookmarkIds]);

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">علاقه‌مندی‌های من</h1>
          <p className="text-sm text-slate-500 mt-1">
            محصولاتی که برای مقایسه یا خرید بعدی نشان‌گذاری کرده‌اید.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ view: 'store' })}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فروشگاه</span>
        </button>
      </div>

      {bookmarkedProducts.length === 0 ? (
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
          {bookmarkedProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
};

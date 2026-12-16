'use client';

import React, { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  Bookmark,
  Check,
  Cpu,
  Flame,
  ShoppingBag,
} from 'lucide-react';
import {
  useAuthActions,
  useAuthPreferencesStore,
  useCartActions,
  useCompareStore,
  useTaxonomyStore,
  useUiActions,
  useUiCoreStore,
} from '../context/StoreContext';
import {
  formatCountdownParts,
  getEffectivePrice,
  getProductDiscountPercent,
  getStockState,
} from '../shared/catalog';
import { formatNumber, formatPrice, getCategoryLabel } from '../shared/i18n';
import { routeToPath } from '../shared/routing';
import { isOptimizableLocalImage } from '../shared/media';
import type { Product } from '../shared/types';
import { StarRatingDisplay } from './StarRating';

interface ProductCardProps {
  product: Product;
  priority?: boolean;
}

const ProductCardInner: React.FC<ProductCardProps> = ({ product, priority = false }) => {
  const { bookmarkIds, stockAlerts } = useAuthPreferencesStore();
  const { toggleBookmark, toggleStockAlert } = useAuthActions();
  const compareIds = useCompareStore();
  const { toggleCompare, addToCart } = useCartActions();
  const { categories } = useTaxonomyStore();
  const { locale, t } = useUiCoreStore();
  const { navigate } = useUiActions();
  const [imgError, setImgError] = useState(false);
  const [justAdded, setJustAdded] = useState(false);
  const addedTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (addedTimerRef.current !== null) {
        window.clearTimeout(addedTimerRef.current);
      }
    };
  }, []);

  const isEn = locale === 'en';
  const isBookmarked = bookmarkIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);
  const isAlertSubscribed = stockAlerts.some(
    (a) => a.productId === product.id && a.status === 'pending'
  );
  const effectivePrice = getEffectivePrice(product);
  const discountPct = getProductDiscountPercent(product);
  const stockState = getStockState(product.stock, product.lowStockThreshold);
  const hasActiveFlash = Boolean(
    product.flashSale && !formatCountdownParts(product.flashSale.endsAt).expired
  );

  const primaryImg = product.images[0] || product.imageUrl;
  const productHref = routeToPath({ view: 'product', slugOrId: product.slug });

  const handleAddToCart = () => {
    addToCart(product, 1);
    setJustAdded(true);
    if (addedTimerRef.current !== null) {
      window.clearTimeout(addedTimerRef.current);
    }
    addedTimerRef.current = window.setTimeout(() => {
      setJustAdded(false);
      addedTimerRef.current = null;
    }, 1150);
  };

  return (
    <article className="group h-full w-full bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-[var(--avatech-shadow-card-hover)]">
      {/* Studio Image Surface */}
      <div className="relative aspect-[4/3] bg-slate-100/80 overflow-hidden shrink-0">
        <a
          href={productHref}
          draggable={false}
          onDragStart={(e) => e.preventDefault()}
          onClick={(e) => {
            e.preventDefault();
            navigate({ view: 'product', slugOrId: product.slug });
          }}
          className="w-full h-full block focus-visible:outline-2 focus-visible:outline-blue-600 relative select-none"
          aria-label={product.title}
        >
          {!imgError && primaryImg ? (
            <Image
              src={primaryImg}
              alt={product.title}
              fill
              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
              priority={priority}
              unoptimized={!isOptimizableLocalImage(primaryImg)}
              draggable={false}
              onDragStart={(e) => e.preventDefault()}
              onError={() => setImgError(true)}
              className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-[1.04]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center bg-slate-100 text-slate-400 p-4">
              <Cpu className="w-8 h-8 mb-2" />
              <span className="text-xs font-medium text-center line-clamp-1">{product.title}</span>
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/10 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300" />
        </a>

        <button
          type="button"
          onClick={() => void toggleBookmark(product.id)}
          className={`absolute top-3 left-3 w-9 h-9 rounded-xl flex items-center justify-center border backdrop-blur-md shadow-xs transition-all active:scale-95 ${
            isBookmarked
              ? 'bg-slate-900 text-white border-slate-900'
              : 'bg-white/85 text-slate-700 border-white/70 hover:bg-white hover:scale-105'
          }`}
          aria-label={
            isBookmarked ? `${t.bookmarked}: ${product.title}` : `${t.bookmark}: ${product.title}`
          }
          aria-pressed={isBookmarked}
        >
          <Bookmark className={`w-4 h-4 ${isBookmarked ? 'fill-current' : ''}`} />
        </button>

        <button
          type="button"
          onClick={() => toggleCompare(product.id)}
          className={`absolute top-3 right-3 px-2.5 h-9 rounded-xl inline-flex items-center gap-1.5 border backdrop-blur-md shadow-xs text-xs font-medium transition-all active:scale-95 ${
            isCompared
              ? 'bg-blue-700 text-white border-blue-700'
              : 'bg-white/85 text-slate-700 border-white/70 hover:bg-white hover:scale-[1.02]'
          }`}
          aria-label={
            isCompared ? `${t.compared}: ${product.title}` : `${t.compareAction}: ${product.title}`
          }
          aria-pressed={isCompared}
        >
          <ArrowLeftRight className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{isCompared ? t.compared : t.compareAction}</span>
        </button>

        {hasActiveFlash && (
          <div className="absolute bottom-2.5 end-2.5 px-2.5 py-1 rounded-lg bg-red-600/95 backdrop-blur-xs text-white text-[11px] font-bold inline-flex items-center gap-1 shadow-xs pointer-events-none">
            <Flame className="w-3 h-3" />
            <span>{isEn ? 'Flash Deal' : 'فروش ویژه'}</span>
          </div>
        )}
      </div>

      {/* Equal-Height Decluttered Product Body */}
      <div className="p-4 sm:p-5 flex-1 flex flex-col justify-between gap-3">
        <div className="space-y-2">
          {/* Clean metadata row: Category only + Visual Stars only */}
          <div className="flex items-center justify-between gap-2 text-xs text-slate-500 min-h-[1.25rem]">
            <span className="truncate font-medium text-slate-600">
              {getCategoryLabel(product.category, categories, locale)}
            </span>
            <StarRatingDisplay rating={product.ratingAvg} locale={locale} size="sm" />
          </div>

          <a
            href={productHref}
            draggable={false}
            onDragStart={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'product', slugOrId: product.slug });
            }}
            className="block w-full select-none"
          >
            <h3 className="text-[15px] font-bold text-slate-900 leading-snug line-clamp-2 min-h-[2.6rem] group-hover:text-blue-700 transition-colors">
              {product.title}
            </h3>
          </a>

          <p className="text-xs text-slate-500 line-clamp-1 min-h-[1.15rem]">{product.subtitle}</p>
        </div>

        {/* Footer: Aligned Price Slot + Remaining Stock + Action CTA */}
        <div className="pt-3 border-t border-slate-100 space-y-3 mt-auto">
          <div className="flex items-end justify-between gap-2 min-h-[3.1rem]">
            <div className="min-w-0">
              {discountPct > 0 && (
                <div className="flex items-center gap-1.5 text-[11px] mb-0.5">
                  <span className="line-through text-slate-400 tabular-nums truncate">
                    {formatPrice(product.price, locale)}
                  </span>
                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md bg-red-600 text-white font-bold tabular-nums leading-none shrink-0">
                    {formatNumber(discountPct, locale)}
                    {isEn ? '%' : '٪'}
                  </span>
                </div>
              )}
              <div className="text-[15px] font-extrabold text-slate-900 tabular-nums leading-tight">
                {formatPrice(effectivePrice, locale)}
              </div>
            </div>

            <span
              className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                stockState === 'out_of_stock'
                  ? 'text-red-600'
                  : stockState === 'low_stock'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
              }`}
            >
              {stockState === 'out_of_stock'
                ? t.outOfStock
                : stockState === 'low_stock'
                  ? `${t.lowStockOnly} ${formatNumber(product.stock, locale)}`
                  : t.inStock}
            </span>
          </div>

          {product.stock <= 0 ? (
            <button
              type="button"
              onClick={() => void toggleStockAlert(product.id)}
              className={`w-full h-10 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap border ${
                isAlertSubscribed
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                  : 'bg-slate-50 border-slate-300 text-slate-800 hover:bg-slate-900 hover:text-white hover:border-slate-900'
              }`}
              aria-pressed={isAlertSubscribed}
            >
              {isAlertSubscribed ? (
                <BellRing className="w-4 h-4 shrink-0" />
              ) : (
                <Bell className="w-4 h-4 shrink-0" />
              )}
              <span className="truncate">
                {isAlertSubscribed ? t.notifySubscribed : t.notifyMeWhenAvailable}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAddToCart}
              className={`w-full h-10 px-4 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] whitespace-nowrap shadow-xs ${
                justAdded
                  ? 'bg-emerald-600 text-white hover:bg-emerald-700'
                  : 'bg-slate-900 text-white hover:bg-blue-700'
              }`}
            >
              {justAdded ? (
                <>
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{isEn ? 'Added to Cart' : 'به سبد اضافه شد'}</span>
                </>
              ) : (
                <>
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span>{t.addToCart}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </article>
  );
};

export const ProductCard = React.memo(ProductCardInner);

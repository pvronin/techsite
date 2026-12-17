'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  Bookmark,
  Calculator,
  Check,
  Clock,
  Flame,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
} from 'lucide-react';
import {
  formatCountdownParts,
  getEffectivePrice,
  getProductDiscountPercent,
  getStockState,
} from '../../shared/catalog';
import {
  type InstallmentTermMonths,
  calculateAllInstallmentPlans,
} from '../../shared/installments';
import { formatNumber, formatPrice, type TranslationDict } from '../../shared/i18n';
import type { LocaleCode, Product } from '../../shared/types';
import { CountdownTimer } from '../CountdownTimer';
import { StarRatingDisplay } from '../StarRating';

interface ProductPurchasePanelProps {
  product: Product;
  categoryName: string;
  locale: LocaleCode;
  t: TranslationDict;
  qty: number;
  setQty: React.Dispatch<React.SetStateAction<number>>;
  isCompared: boolean;
  isBookmarked: boolean;
  isAlertSubscribed: boolean;
  onAddToCart: () => void;
  onToggleCompare: () => void;
  onToggleBookmark: () => void;
  onToggleStockAlert: () => void;
}

export const ProductPurchasePanel: React.FC<ProductPurchasePanelProps> = ({
  product,
  categoryName,
  locale,
  t,
  qty,
  setQty,
  isCompared,
  isBookmarked,
  isAlertSubscribed,
  onAddToCart,
  onToggleCompare,
  onToggleBookmark,
  onToggleStockAlert,
}) => {
  const [selectedTerm, setSelectedTerm] = useState<InstallmentTermMonths>(3);
  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef<number | null>(null);
  const isEn = locale === 'en';
  const effectivePrice = getEffectivePrice(product);
  const discountPct = getProductDiscountPercent(product);
  const stockState = getStockState(product.stock, product.lowStockThreshold);
  const hasActiveFlash = Boolean(
    product.flashSale && !formatCountdownParts(product.flashSale.endsAt).expired
  );

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleBuyClick = () => {
    onAddToCart();
    setJustAdded(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setJustAdded(false);
      timerRef.current = null;
    }, 1150);
  };

  const baseCash = effectivePrice * Math.max(1, product.stock > 0 ? qty : 1);
  const plans = calculateAllInstallmentPlans(baseCash);
  const activePlan = plans.find((p) => p.months === selectedTerm) || plans[0];

  return (
    <aside className="lg:col-span-5 bg-white border border-slate-200/90 rounded-2xl p-4 sm:p-6 lg:p-8 space-y-5 sm:space-y-6 lg:sticky lg:top-24 shadow-[var(--avatech-shadow-card)]">
      {hasActiveFlash && product.flashSale && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-3 sm:p-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-bold text-red-700">
            <Flame className="w-4 h-4 shrink-0" />
            <span>{product.flashSale.campaignTitle}</span>
          </div>
          <CountdownTimer endsAt={product.flashSale.endsAt} locale={locale} compact />
        </div>
      )}

      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            {categoryName} · {product.brand}
          </span>
          <a href="#reviews-section" className="hover:opacity-80">
            <StarRatingDisplay
              rating={product.ratingAvg}
              count={product.reviewCount}
              locale={locale}
              size="md"
            />
          </a>
        </div>
        <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 leading-snug">
          {product.title}
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 leading-relaxed">{product.subtitle}</p>
      </div>

      <div className="pt-4 border-t border-slate-100 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs sm:text-sm text-slate-500 whitespace-nowrap">
            {t.availabilityLabel}
          </span>
          <span
            className={`text-xs sm:text-sm font-semibold whitespace-nowrap ${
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
                ? `${t.lowStockOnly} ${formatNumber(product.stock, locale)} ${t.unitsLabel}`
                : `${t.inStock} (${formatNumber(product.stock, locale)} ${t.unitsLabel})`}
          </span>
        </div>

        {discountPct > 0 && (
          <div className="flex items-center justify-between gap-2 text-xs sm:text-sm text-slate-400">
            <span className="whitespace-nowrap">{t.originalPrice}</span>
            <div className="flex items-center gap-2">
              <span className="line-through tabular-nums whitespace-nowrap">
                {formatPrice(product.price, locale)}
              </span>
              <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-xs font-bold tabular-nums shrink-0">
                {formatNumber(discountPct, locale)}
                {isEn ? '%' : '٪'}
              </span>
            </div>
          </div>
        )}

        <div className="flex items-baseline justify-between gap-2">
          <span className="text-xs sm:text-sm font-medium text-slate-700 whitespace-nowrap">
            {t.salePrice}
          </span>
          <span className="text-xl sm:text-2xl font-extrabold text-slate-900 tabular-nums whitespace-nowrap">
            {formatPrice(effectivePrice, locale)}
          </span>
        </div>
      </div>

      {/* Quantity & Actions */}
      <div className="space-y-3 pt-2">
        {product.stock > 0 && (
          <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
            <span className="text-sm font-medium text-slate-700">{t.quantityLabel}</span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                aria-label={isEn ? 'Decrease quantity' : 'کاهش تعداد'}
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="w-8 text-center font-bold tabular-nums text-slate-900">
                {formatNumber(qty, locale)}
              </span>
              <button
                type="button"
                onClick={() => setQty((prev) => Math.min(product.stock, prev + 1))}
                className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                aria-label={isEn ? 'Increase quantity' : 'افزایش تعداد'}
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2.5">
          {product.stock <= 0 ? (
            <div className="space-y-2">
              <button
                type="button"
                onClick={onToggleStockAlert}
                aria-pressed={isAlertSubscribed}
                className={`w-full py-3.5 px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] border ${
                  isAlertSubscribed
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                    : 'bg-slate-900 border-slate-900 text-white hover:bg-blue-700 hover:border-blue-700'
                }`}
              >
                {isAlertSubscribed ? (
                  <BellRing className="w-4 h-4 shrink-0" />
                ) : (
                  <Bell className="w-4 h-4 shrink-0" />
                )}
                <span>{isAlertSubscribed ? t.notifySubscribed : t.notifyMeWhenAvailable}</span>
              </button>
              <p className="text-[11px] text-slate-500 text-center">
                {isEn
                  ? 'As soon as our warehouse restocks this SKU, a notification appears in your account bell & profile.'
                  : 'به‌محض افزایش موجودی در انبار، اعلان فوری در زنگوله حساب کاربری و پروفایل شما فعال می‌شود.'}
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleBuyClick}
              className={`w-full py-3.5 px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] text-white shadow-xs ${
                justAdded ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-700 hover:bg-blue-800'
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

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onToggleCompare}
              className={`flex-auto min-w-0 px-2.5 sm:px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap ${
                isCompared
                  ? 'bg-blue-700 text-white border-blue-700 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
              aria-pressed={isCompared}
              title={t.compareAction}
            >
              <ArrowLeftRight className="w-4 h-4 shrink-0" />
              <span className="truncate">{isCompared ? t.compared : t.compareAdd}</span>
            </button>

            <button
              type="button"
              onClick={onToggleBookmark}
              className={`flex-auto min-w-0 px-2.5 sm:px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap ${
                isBookmarked
                  ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
              aria-pressed={isBookmarked}
              title={t.bookmark}
            >
              <Bookmark className={`w-4 h-4 shrink-0 ${isBookmarked ? 'fill-current' : ''}`} />
              <span className="truncate">{isBookmarked ? t.bookmarked : t.bookmark}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Stock Status & Estimated Delivery Mini-Card */}
      <div
        data-testid="delivery-eta-mini-card"
        className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs font-extrabold text-slate-900 min-w-0 leading-snug">
            <Clock className="w-4 h-4 text-blue-700 shrink-0" />
            <span className="min-w-0">{t.deliveryCardTitle}</span>
          </div>
          <span
            className={`text-[11px] font-bold px-2 py-0.5 rounded-md whitespace-nowrap shrink-0 ${
              stockState === 'out_of_stock'
                ? 'bg-red-100 text-red-700'
                : stockState === 'low_stock'
                  ? 'bg-amber-100 text-amber-800'
                  : 'bg-emerald-100 text-emerald-800'
            }`}
          >
            {stockState === 'out_of_stock'
              ? t.outOfStock
              : stockState === 'low_stock'
                ? `${t.lowStockOnly} ${formatNumber(product.stock, locale)} ${t.unitsLabel}`
                : t.inStock}
          </span>
        </div>

        <p className="text-xs font-medium text-slate-700">
          {product.stock > 0 ? t.deliveryReadyDispatch : t.deliveryRestockWait}
        </p>

        <ul className="space-y-1.5 text-[11px] text-slate-600 pt-2 border-t border-slate-200/80">
          <li className="flex items-start gap-2">
            <Truck className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
            <span>{t.etaTehranLabel}</span>
          </li>
          <li className="flex items-start gap-2">
            <Truck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
            <span>{t.etaMashhadLabel}</span>
          </li>
          <li className="flex items-start gap-2">
            <Truck className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
            <span>{t.etaNationwideLabel}</span>
          </li>
          <li className="flex items-start gap-2">
            <Store className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
            <span>{t.etaPickupLabel}</span>
          </li>
        </ul>
      </div>

      {/* In-Person Store Installment Calculator */}
      <div
        data-testid="pdp-installment-calculator"
        className="bg-blue-50/60 border border-blue-200 rounded-xl p-3.5 sm:p-4 space-y-3"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
            <Calculator className="w-4 h-4 text-blue-700 shrink-0" />
            <span>{t.installmentTitle}</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {plans.map((plan) => {
            const selected = plan.months === activePlan.months;
            return (
              <button
                key={plan.months}
                type="button"
                onClick={() => setSelectedTerm(plan.months)}
                aria-pressed={selected}
                className={`py-2 px-1 sm:px-2 rounded-lg text-[11px] sm:text-xs font-bold border transition-colors tabular-nums whitespace-nowrap ${
                  selected
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {formatNumber(plan.months, locale)} {t.installmentMonthsUnit} (+
                {formatNumber(plan.surchargePercent, locale)}
                {isEn ? '%' : '٪'})
              </button>
            );
          })}
        </div>

        <div className="bg-white border border-blue-100 rounded-lg p-3 space-y-1.5 text-xs">
          <div className="flex justify-between text-slate-500">
            <span>{t.installmentBaseLabel}</span>
            <span className="tabular-nums font-medium">
              {formatPrice(activePlan.baseAmount, locale)}
            </span>
          </div>
          <div className="flex justify-between text-slate-600">
            <span>
              {t.installmentSurchargeLabel} (+{formatNumber(activePlan.surchargePercent, locale)}
              {isEn ? '%' : '٪'})
            </span>
            <span className="tabular-nums font-semibold">
              +{formatPrice(activePlan.surchargeAmount, locale)}
            </span>
          </div>
          <div className="flex justify-between text-slate-700">
            <span>{t.installmentTotalLabel}</span>
            <span className="tabular-nums font-bold text-slate-900">
              {formatPrice(activePlan.totalPayable, locale)}
            </span>
          </div>
          <div className="flex justify-between pt-1.5 border-t border-slate-100 text-blue-800 font-extrabold">
            <span>{t.installmentMonthlyLabel}</span>
            <span className="tabular-nums">{formatPrice(activePlan.monthlyPayment, locale)}</span>
          </div>
        </div>

        <p className="text-[11px] text-slate-600 leading-relaxed">{t.installmentOnlyNote}</p>
      </div>

      <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs text-slate-600">
        <div className="flex items-center gap-2.5">
          <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{product.specs.warranty || t.warrantyTrust}</span>
        </div>
        <div className="flex items-center gap-2.5">
          <Truck className="w-4 h-4 text-blue-700 shrink-0" />
          <span>{t.safeShippingTrust}</span>
        </div>
      </div>
    </aside>
  );
};

interface ProductMobileStickyBarProps {
  product: Product;
  locale: LocaleCode;
  t: TranslationDict;
  isAlertSubscribed: boolean;
  onAddToCart: () => void;
  onToggleStockAlert: () => void;
}

export const ProductMobileStickyBar: React.FC<ProductMobileStickyBarProps> = ({
  product,
  locale,
  t,
  isAlertSubscribed,
  onAddToCart,
  onToggleStockAlert,
}) => {
  const [justAdded, setJustAdded] = useState(false);
  const timerRef = useRef<number | null>(null);
  const isEn = locale === 'en';
  const effectivePrice = getEffectivePrice(product);
  const discountPct = getProductDiscountPercent(product);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);

  const handleBuyClick = () => {
    onAddToCart();
    setJustAdded(true);
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    timerRef.current = window.setTimeout(() => {
      setJustAdded(false);
      timerRef.current = null;
    }, 1150);
  };

  return (
    <div
      data-testid="mobile-sticky-buy-bar"
      className="fixed inset-x-0 bottom-0 z-30 md:hidden bg-white/95 backdrop-blur-md border-t border-slate-200 px-3 sm:px-4 py-2.5 sm:py-3 shadow-[0_-6px_20px_rgba(15,23,42,0.08)]"
    >
      <div className="flex items-center justify-between gap-2 sm:gap-3 max-w-lg mx-auto">
        <div className="min-w-0">
          {discountPct > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <span className="line-through tabular-nums truncate">
                {formatPrice(product.price, locale)}
              </span>
              <span className="px-1 py-0.5 rounded bg-red-600 text-white text-[10px] font-bold tabular-nums shrink-0">
                {formatNumber(discountPct, locale)}
                {isEn ? '%' : '٪'}
              </span>
            </div>
          )}
          <div className="text-sm sm:text-base font-extrabold text-slate-900 tabular-nums truncate">
            {formatPrice(effectivePrice, locale)}
          </div>
        </div>

        {product.stock <= 0 ? (
          <button
            type="button"
            onClick={onToggleStockAlert}
            aria-pressed={isAlertSubscribed}
            className={`min-h-[42px] px-3 sm:px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 border shrink-0 whitespace-nowrap active:scale-[0.98] transition-all ${
              isAlertSubscribed
                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                : 'bg-slate-900 border-slate-900 text-white'
            }`}
          >
            {isAlertSubscribed ? (
              <BellRing className="w-4 h-4 shrink-0" />
            ) : (
              <Bell className="w-4 h-4 shrink-0" />
            )}
            <span>{isAlertSubscribed ? t.notifySubscribed : t.notifyMeWhenAvailable}</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleBuyClick}
            className={`min-h-[42px] px-3.5 sm:px-5 py-2 rounded-xl text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 sm:gap-2 shrink-0 whitespace-nowrap active:scale-[0.98] transition-all ${
              justAdded ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-blue-700 hover:bg-blue-800'
            }`}
          >
            {justAdded ? (
              <>
                <Check className="w-4 h-4 shrink-0" />
                <span>{isEn ? 'Added' : 'اضافه شد'}</span>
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
  );
};

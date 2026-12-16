'use client';

import React, { useMemo } from 'react';
import Image from 'next/image';
import { ArrowLeftRight, CheckCircle2, ShoppingBag, Trash2, Trophy } from 'lucide-react';
import {
  useCartStore,
  useCatalogStore,
  useTaxonomyStore,
  useUiStore,
} from '../context/StoreContext';
import { useProductsByIds } from '../hooks/useProductsByIds';
import { getEffectivePrice, getStockState } from '../shared/catalog';
import { type CompareRowKey, type CompareWinner, compareTwoProducts } from '../shared/compare';
import { formatNumber, formatPrice, getCategoryLabel } from '../shared/i18n';
import { isOptimizableLocalImage } from '../shared/media';
import { routeToPath } from '../shared/routing';
import type { LocaleCode, Product } from '../shared/types';
import { StarRatingDisplay } from './StarRating';

const SPEC_ROWS: Array<{ key: keyof Product['specs']; fa: string; en: string }> = [
  { key: 'processor', fa: 'پردازنده (CPU)', en: 'Processor (CPU)' },
  { key: 'ram', fa: 'حافظه رم (RAM)', en: 'Memory (RAM)' },
  { key: 'storage', fa: 'حافظه داخلی', en: 'Storage' },
  { key: 'display', fa: 'نمایشگر', en: 'Display' },
  { key: 'gpu', fa: 'گرافیک (GPU)', en: 'Graphics (GPU)' },
  { key: 'camera', fa: 'دوربین', en: 'Camera' },
  { key: 'battery', fa: 'باتری و شارژ', en: 'Battery' },
  { key: 'connectivity', fa: 'اتصالات', en: 'Connectivity' },
  { key: 'weight', fa: 'وزن', en: 'Weight' },
  { key: 'os', fa: 'سیستم‌عامل', en: 'OS' },
  { key: 'warranty', fa: 'گارانتی', en: 'Warranty' },
];

export const CompareView: React.FC<{ initialProducts?: Product[] }> = ({
  initialProducts = [],
}) => {
  const { products } = useCatalogStore();
  const { categories } = useTaxonomyStore();
  const { compareIds, setCompareSlot, clearCompare, addToCart } = useCartStore();
  const { navigate, locale, t } = useUiStore();

  const selectedProducts = useProductsByIds(compareIds, initialProducts);
  const activeProducts = useMemo(() => {
    const productsById = new Map<number, Product>();
    for (const product of [...initialProducts, ...products, ...selectedProducts]) {
      if (product.isActive) productsById.set(product.id, product);
    }
    return Array.from(productsById.values());
  }, [initialProducts, products, selectedProducts]);

  const leftProduct = useMemo(
    () => activeProducts.find((p) => p.id === compareIds[0]) || activeProducts[0] || null,
    [activeProducts, compareIds]
  );

  const rightProduct = useMemo(() => {
    const picked = activeProducts.find((p) => p.id === compareIds[1]);
    if (picked && picked.id !== leftProduct?.id) return picked;
    if (compareIds.length < 2) {
      return activeProducts.find((p) => p.id !== leftProduct?.id) || null;
    }
    return null;
  }, [activeProducts, compareIds, leftProduct]);

  const visibleSpecRows = useMemo(
    () =>
      SPEC_ROWS.filter(
        (row) => Boolean(leftProduct?.specs?.[row.key]) || Boolean(rightProduct?.specs?.[row.key])
      ),
    [leftProduct, rightProduct]
  );

  const comparison = useMemo(() => {
    if (!leftProduct || !rightProduct) return null;
    return compareTwoProducts(leftProduct, rightProduct);
  }, [leftProduct, rightProduct]);

  const isCellWinner = (rowKey: CompareRowKey | string, idx: number): boolean => {
    if (!comparison) return false;
    const winner: CompareWinner | undefined = comparison.winners[rowKey as CompareRowKey];
    return (idx === 0 && winner === 'left') || (idx === 1 && winner === 'right');
  };

  const renderWinnerBadge = () => (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-100 text-emerald-800 text-[11px] font-bold whitespace-nowrap shrink-0">
      <CheckCircle2 className="w-3 h-3 shrink-0" />
      <span>{t.compareBestBadge}</span>
    </span>
  );

  const getLabel = (fa: string, en: string, _loc: LocaleCode) => (_loc === 'en' ? en : fa);

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <ArrowLeftRight className="w-6 h-6 text-blue-700" />
            <span>{t.compareTitle}</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">{t.compareSubtitle}</p>
        </div>

        <div className="flex items-center gap-2">
          {compareIds.length > 0 && (
            <button
              type="button"
              onClick={clearCompare}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.clearCompare}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate({ view: 'store' })}
            className="px-4 py-2 rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
          >
            {t.goStore}
          </button>
        </div>
      </div>

      {activeProducts.length < 2 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center text-sm text-slate-500">
          {t.noProductsFound}
        </div>
      ) : (
        <>
          {comparison && leftProduct && rightProduct && (
            <div
              data-testid="compare-summary-banner"
              className="bg-emerald-50/70 border border-emerald-200 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm"
            >
              <div className="flex items-center gap-2 font-bold text-emerald-950">
                <Trophy className="w-4 h-4 text-emerald-700 shrink-0" />
                <span>{t.compareSummaryLabel}:</span>
                <span className="font-semibold text-emerald-800">
                  {comparison.leftAdvantages === comparison.rightAdvantages
                    ? t.compareSummaryTie
                    : comparison.leftAdvantages > comparison.rightAdvantages
                      ? `${leftProduct.title} (${formatNumber(comparison.leftAdvantages, locale)} ${
                          locale === 'en' ? 'metrics' : 'معیار برتر'
                        })`
                      : `${rightProduct.title} (${formatNumber(comparison.rightAdvantages, locale)} ${
                          locale === 'en' ? 'metrics' : 'معیار برتر'
                        })`}
                </span>
              </div>
              <div className="flex items-center gap-4 text-xs font-semibold tabular-nums text-emerald-900">
                <span>
                  {leftProduct.brand}: {formatNumber(comparison.leftAdvantages, locale)}
                </span>
                <span>
                  {rightProduct.brand}: {formatNumber(comparison.rightAdvantages, locale)}
                </span>
              </div>
            </div>
          )}

          <section className="bg-white border border-slate-200/90 rounded-2xl overflow-hidden shadow-[var(--avatech-shadow-card)]">
            <div className="overflow-x-auto thin-scrollbar">
              <table className="w-full text-sm border-collapse min-w-[680px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/75">
                    <th className="w-48 p-5 text-start font-bold text-slate-700 align-top">
                      {locale === 'en' ? 'Specification' : 'مشخصات محصول'}
                    </th>
                    {[leftProduct, rightProduct].map((prod, idx) => (
                      <th
                        key={idx}
                        className="p-5 text-start align-top border-s border-slate-200 w-[calc((100%-12rem)/2)]"
                      >
                        <div className="space-y-4">
                          <select
                            aria-label={idx === 0 ? t.selectFirstProduct : t.selectSecondProduct}
                            value={prod?.id ?? ''}
                            onChange={(e) =>
                              setCompareSlot(
                                idx as 0 | 1,
                                e.target.value ? Number(e.target.value) : null
                              )
                            }
                            className="w-full px-3 py-2 text-xs font-semibold border border-slate-200 rounded-xl bg-white text-slate-800 hover:border-slate-300 transition-colors"
                          >
                            {activeProducts.map((opt) => (
                              <option key={opt.id} value={opt.id}>
                                {opt.title} ({opt.brand})
                              </option>
                            ))}
                          </select>

                          {prod && (
                            <div className="space-y-3 font-normal">
                              {(() => {
                                const thumb = prod.images[0] || prod.imageUrl;
                                return (
                                  <a
                                    href={routeToPath({ view: 'product', slugOrId: prod.slug })}
                                    onClick={(e) => {
                                      e.preventDefault();
                                      navigate({ view: 'product', slugOrId: prod.slug });
                                    }}
                                    className="group/thumb relative block aspect-[16/10] bg-slate-100 rounded-xl overflow-hidden border border-slate-200"
                                  >
                                    <Image
                                      src={thumb}
                                      alt={prod.title}
                                      fill
                                      sizes="(max-width: 768px) 100vw, 40vw"
                                      priority={idx < 2}
                                      unoptimized={!isOptimizableLocalImage(thumb)}
                                      className="object-cover transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/thumb:scale-[1.03]"
                                    />
                                  </a>
                                );
                              })()}
                              <div>
                                <div className="text-xs text-slate-500">
                                  {getCategoryLabel(prod.category, categories, locale)} ·{' '}
                                  {prod.brand}
                                </div>
                                <a
                                  href={routeToPath({ view: 'product', slugOrId: prod.slug })}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    navigate({ view: 'product', slugOrId: prod.slug });
                                  }}
                                  className="text-base font-extrabold text-slate-900 hover:text-blue-700 block mt-0.5 transition-colors"
                                >
                                  {prod.title}
                                </a>
                              </div>
                            </div>
                          )}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>

                <tbody className="divide-y divide-slate-100">
                  <tr className="hover:bg-slate-50/40 transition-colors">
                    <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">
                      {t.salePrice}
                    </td>
                    {[leftProduct, rightProduct].map((prod, idx) => {
                      const wins = isCellWinner('price', idx);
                      return (
                        <td
                          key={idx}
                          className={`p-4 border-s border-slate-100 ${wins ? 'bg-emerald-50/60' : ''}`}
                        >
                          {prod ? (
                            <div className="flex items-start justify-between gap-2">
                              <div className="space-y-0.5">
                                {prod.discountPrice && prod.discountPrice < prod.price && (
                                  <div className="text-xs text-slate-400 line-through tabular-nums">
                                    {formatPrice(prod.price, locale)}
                                  </div>
                                )}
                                <div className="text-base font-extrabold text-slate-900 tabular-nums">
                                  {formatPrice(getEffectivePrice(prod), locale)}
                                </div>
                              </div>
                              {wins && renderWinnerBadge()}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  <tr className="hover:bg-slate-50/40 transition-colors">
                    <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">
                      {locale === 'en' ? 'User Rating' : 'امتیاز کاربران'}
                    </td>
                    {[leftProduct, rightProduct].map((prod, idx) => {
                      const wins = isCellWinner('rating', idx);
                      return (
                        <td
                          key={idx}
                          className={`p-4 border-s border-slate-100 ${wins ? 'bg-emerald-50/60' : ''}`}
                        >
                          {prod ? (
                            <div className="flex items-center justify-between gap-2">
                              <StarRatingDisplay
                                rating={prod.ratingAvg}
                                count={prod.reviewCount}
                                locale={locale}
                                size="md"
                              />
                              {wins && renderWinnerBadge()}
                            </div>
                          ) : (
                            '—'
                          )}
                        </td>
                      );
                    })}
                  </tr>

                  <tr className="hover:bg-slate-50/40 transition-colors">
                    <td className="p-4 font-semibold text-slate-600 bg-slate-50/40">
                      {t.availabilityLabel}
                    </td>
                    {[leftProduct, rightProduct].map((prod, idx) => {
                      if (!prod)
                        return (
                          <td key={idx} className="p-4 border-s border-slate-100">
                            —
                          </td>
                        );
                      const st = getStockState(prod.stock, prod.lowStockThreshold);
                      const wins = isCellWinner('stock', idx);
                      return (
                        <td
                          key={idx}
                          className={`p-4 border-s border-slate-100 ${wins ? 'bg-emerald-50/60' : ''}`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`text-xs font-bold ${
                                st === 'out_of_stock'
                                  ? 'text-red-600'
                                  : st === 'low_stock'
                                    ? 'text-amber-700'
                                    : 'text-emerald-700'
                              }`}
                            >
                              {st === 'out_of_stock'
                                ? t.outOfStock
                                : `${t.inStock} (${formatNumber(prod.stock, locale)} ${t.unitsLabel})`}
                            </span>
                            {wins && renderWinnerBadge()}
                          </div>
                        </td>
                      );
                    })}
                  </tr>

                  {visibleSpecRows.map((row) => (
                    <tr key={String(row.key)} className="hover:bg-slate-50/40 transition-colors">
                      <td className="p-4 font-medium text-slate-600 bg-slate-50/40">
                        {getLabel(row.fa, row.en, locale)}
                      </td>
                      {[leftProduct, rightProduct].map((prod, idx) => {
                        const wins = isCellWinner(String(row.key), idx);
                        return (
                          <td
                            key={idx}
                            dir="auto"
                            className={`p-4 border-s border-slate-100 text-slate-900 font-medium ${
                              wins ? 'bg-emerald-50/60' : ''
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="min-w-0 break-words">
                                {prod?.specs?.[row.key] || '—'}
                              </span>
                              {wins && renderWinnerBadge()}
                            </div>
                          </td>
                        );
                      })}
                    </tr>
                  ))}

                  <tr className="bg-slate-50/60">
                    <td className="p-4 font-semibold text-slate-600">
                      {locale === 'en' ? 'Action' : 'خرید سریع'}
                    </td>
                    {[leftProduct, rightProduct].map((prod, idx) => (
                      <td key={idx} className="p-4 border-s border-slate-100">
                        {prod && (
                          <button
                            type="button"
                            disabled={prod.stock <= 0}
                            onClick={() => addToCart(prod, 1)}
                            className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all active:scale-[0.98] ${
                              prod.stock <= 0
                                ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                : 'bg-slate-900 text-white hover:bg-blue-700 shadow-xs'
                            }`}
                          >
                            <ShoppingBag className="w-4 h-4" />
                            <span>{prod.stock <= 0 ? t.outOfStock : t.addToCart}</span>
                          </button>
                        )}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </main>
  );
};

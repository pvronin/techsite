'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useTaxonomyStore, useUiActions, useUiCoreStore } from '../context/StoreContext';
import { STOREFRONT_PAGE_SIZE, buildPaginationPages } from '../shared/catalog';
import { api } from '../services/api';
import { formatNumber, formatPrice, getCategoryLabel } from '../shared/i18n';
import { routeToPath } from '../shared/routing';
import {
  DEFAULT_STOREFRONT_FILTERS,
  parseStorefrontSearchParams,
  serializeStorefrontQueryKey,
  serializeStorefrontSearchParams,
} from '../shared/storefront-query';
import {
  getCategoryFilterCapabilities,
  pruneFiltersForCategoryFacets,
} from '../shared/category-filters';
import type {
  PaginatedResult,
  Product,
  ProductFilters,
  SortOption,
  StorefrontFacets,
} from '../shared/types';
import { ProductCard } from './ProductCard';

interface StorefrontViewProps {
  categorySlug?: string;
  initialQuery?: string;
  initialFilters?: ProductFilters;
  initialFacets?: StorefrontFacets;
  initialPage?: number;
  initialPagedProducts?: PaginatedResult<Product>;
}

export const StorefrontView: React.FC<StorefrontViewProps> = ({
  categorySlug,
  initialQuery,
  initialFilters,
  initialFacets,
  initialPage,
  initialPagedProducts,
}) => {
  const { categories, facets: globalFacets } = useTaxonomyStore();
  const { locale, t } = useUiCoreStore();
  const { navigate, showToast } = useUiActions();
  const activeCatSlug = categorySlug || 'all';
  const isEn = locale === 'en';

  const resolvedInitialState = useMemo(() => {
    if (initialFilters) {
      return {
        filters: { ...initialFilters, category: activeCatSlug },
        page: initialPage && initialPage > 0 ? initialPage : 1,
      };
    }
    return {
      filters: {
        ...DEFAULT_STOREFRONT_FILTERS,
        category: activeCatSlug,
        search: initialQuery?.trim() || '',
      },
      page: initialPage && initialPage > 0 ? initialPage : 1,
    };
  }, [initialFilters, initialPage, initialQuery, activeCatSlug]);

  const [filters, setFilters] = useState<ProductFilters>(resolvedInitialState.filters);
  const [categoryFacets, setCategoryFacets] = useState<StorefrontFacets>(
    initialFacets || globalFacets
  );
  const [currentPage, setCurrentPage] = useState<number>(resolvedInitialState.page);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (!mobileFiltersOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMobileFiltersOpen(false);
    };
    window.addEventListener('keydown', handleEscape);
    return () => window.removeEventListener('keydown', handleEscape);
  }, [mobileFiltersOpen]);
  const [catalogLoading, setCatalogLoading] = useState(!initialPagedProducts);
  const [pagedProducts, setPagedProducts] = useState<PaginatedResult<Product>>(
    initialPagedProducts || {
      items: [],
      total: 0,
      page: resolvedInitialState.page,
      pageSize: STOREFRONT_PAGE_SIZE,
      totalPages: 1,
    }
  );
  const catalogSectionRef = useRef<HTMLElement | null>(null);
  const prevCatSlugRef = useRef<string>(activeCatSlug);
  const prevInitialQueryRef = useRef<string | undefined>(initialQuery);
  const prevSearchRef = useRef<string>(resolvedInitialState.filters.search);
  const lastFetchedKeyRef = useRef<string | null>(
    initialPagedProducts
      ? serializeStorefrontQueryKey(resolvedInitialState.filters, resolvedInitialState.page)
      : null
  );

  useEffect(() => {
    if (initialFacets) {
      setCategoryFacets(initialFacets);
    } else if (activeCatSlug === 'all') {
      setCategoryFacets(globalFacets);
    }
  }, [initialFacets, globalFacets, activeCatSlug]);

  useEffect(() => {
    if (prevCatSlugRef.current !== activeCatSlug) {
      prevCatSlugRef.current = activeCatSlug;
      if (initialFilters && initialPagedProducts) {
        const baseFilters = { ...initialFilters, category: activeCatSlug };
        const nextFilters = initialFacets
          ? pruneFiltersForCategoryFacets(baseFilters, initialFacets)
          : baseFilters;
        const nextPage = initialPage && initialPage > 0 ? initialPage : 1;
        setFilters(nextFilters);
        if (initialFacets) setCategoryFacets(initialFacets);
        setCurrentPage(nextPage);
        setPagedProducts(initialPagedProducts);
        setCatalogLoading(false);
        prevSearchRef.current = nextFilters.search;
        lastFetchedKeyRef.current = serializeStorefrontQueryKey(nextFilters, nextPage);
      } else {
        setFilters((prev) => ({
          ...prev,
          category: activeCatSlug,
          brands: [],
          rams: [],
          storages: [],
          oses: [],
        }));
        setCurrentPage(1);
      }
    }
  }, [activeCatSlug, initialFilters, initialFacets, initialPage, initialPagedProducts]);

  useEffect(() => {
    if (prevInitialQueryRef.current !== initialQuery) {
      prevInitialQueryRef.current = initialQuery;
      const nextSearch = initialQuery?.trim() || '';
      setFilters((prev) => (prev.search === nextSearch ? prev : { ...prev, search: nextSearch }));
      setCurrentPage(1);
    }
  }, [initialQuery]);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parseStorefrontSearchParams(
        new URLSearchParams(window.location.search),
        activeCatSlug
      );
      setFilters(parsed.filters);
      setCurrentPage(parsed.page);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [activeCatSlug]);

  const activeCategoryObj = useMemo(
    () => categories.find((c) => c.slug === activeCatSlug) || null,
    [categories, activeCatSlug]
  );

  const syncUrlFromFilters = (nextFilters: ProductFilters, nextPage: number) => {
    if (typeof window === 'undefined') return;
    const qs = serializeStorefrontSearchParams(nextFilters, nextPage).toString();
    const nextUrl = `${window.location.pathname}${qs ? `?${qs}` : ''}${window.location.hash}`;
    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (nextUrl !== currentUrl) {
      window.history.replaceState(null, '', nextUrl);
    }
  };

  useEffect(() => {
    syncUrlFromFilters(filters, currentPage);

    const nextKey = serializeStorefrontQueryKey(filters, currentPage);
    if (lastFetchedKeyRef.current === nextKey) {
      prevSearchRef.current = filters.search;
      return;
    }

    const searchChanged = prevSearchRef.current !== filters.search;
    prevSearchRef.current = filters.search;

    const controller = new AbortController();
    let active = true;
    const delay = window.setTimeout(
      () => {
        setCatalogLoading(true);
        api
          .getProducts(
            { ...filters, page: currentPage, pageSize: STOREFRONT_PAGE_SIZE },
            controller.signal
          )
          .then((result) => {
            if (!active) return;
            const resolvedPage = result.page || currentPage;
            lastFetchedKeyRef.current = serializeStorefrontQueryKey(filters, resolvedPage);
            if (result.facets) {
              setCategoryFacets(result.facets);
            }
            setPagedProducts({
              items: result.products,
              total: result.total,
              page: resolvedPage,
              pageSize: result.pageSize,
              totalPages: result.totalPages,
            });
            if (resolvedPage !== currentPage) {
              setCurrentPage(resolvedPage);
              syncUrlFromFilters(filters, resolvedPage);
            }
          })
          .catch((error: unknown) => {
            if (!active || controller.signal.aborted) return;
            showToast(
              error instanceof Error
                ? error.message
                : isEn
                  ? 'Could not load the product catalogue'
                  : 'بارگذاری فهرست محصولات ناموفق بود',
              'error'
            );
          })
          .finally(() => {
            if (active) setCatalogLoading(false);
          });
      },
      searchChanged && filters.search.trim() ? 220 : 0
    );

    return () => {
      active = false;
      window.clearTimeout(delay);
      controller.abort();
    };
  }, [filters, currentPage, showToast, isEn]);

  const catalogStartIndex =
    pagedProducts.total === 0 ? 0 : (pagedProducts.page - 1) * pagedProducts.pageSize + 1;
  const catalogEndIndex = Math.min(
    pagedProducts.total,
    pagedProducts.page * pagedProducts.pageSize
  );

  const handlePageChange = (nextPage: number) => {
    const clamped = Math.min(pagedProducts.totalPages, Math.max(1, nextPage));
    setCurrentPage(clamped);
    syncUrlFromFilters(filters, clamped);
    catalogSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const updateFilters = (updater: (prev: ProductFilters) => ProductFilters) => {
    setFilters(updater);
    setCurrentPage(1);
  };

  const activeCatLabel = getCategoryLabel(activeCatSlug, categories, locale);

  const pageDesc =
    activeCatSlug === 'all'
      ? isEn
        ? 'Filter and compare laptops, smartphones, and studio accessories by brand, RAM, storage, discount, rating, and price.'
        : 'مشاهده، جستجو و فیلتر تخصصی لپ‌تاپ، موبایل و لوازم جانبی بر اساس برند، حافظه رم، فضای ذخیره‌سازی، تخفیف، امتیاز و قیمت.'
      : activeCategoryObj?.description ||
        (isEn
          ? `Compare and buy ${activeCatLabel} with live warehouse stock and official warranty.`
          : `مقایسه و خرید تخصصی ${activeCatLabel} با موجودی لحظه‌ای و گارانتی معتبر.`);

  const toggleBrand = (brand: string) => {
    updateFilters((prev) => ({
      ...prev,
      brands: prev.brands.includes(brand)
        ? prev.brands.filter((b) => b !== brand)
        : [...prev.brands, brand],
    }));
  };

  const toggleRam = (ram: string) => {
    updateFilters((prev) => ({
      ...prev,
      rams: prev.rams.includes(ram) ? prev.rams.filter((r) => r !== ram) : [...prev.rams, ram],
    }));
  };

  const toggleStorage = (storage: string) => {
    updateFilters((prev) => ({
      ...prev,
      storages: prev.storages.includes(storage)
        ? prev.storages.filter((s) => s !== storage)
        : [...prev.storages, storage],
    }));
  };

  const toggleOs = (os: string) => {
    updateFilters((prev) => ({
      ...prev,
      oses: prev.oses.includes(os) ? prev.oses.filter((o) => o !== os) : [...prev.oses, os],
    }));
  };

  const resetFilters = () => {
    setFilters({ ...DEFAULT_STOREFRONT_FILTERS, category: activeCatSlug });
    setCurrentPage(1);
    if (activeCatSlug !== 'all') {
      navigate({ view: 'store' });
    }
  };

  const handleCategoryPick = (slug: string) => {
    if (slug === 'all') {
      navigate({ view: 'store' });
    } else {
      navigate({ view: 'category', categorySlug: slug });
    }
  };

  const hasActiveFilters =
    filters.search.trim() !== '' ||
    filters.category !== 'all' ||
    filters.brands.length > 0 ||
    filters.minPrice !== null ||
    filters.maxPrice !== null ||
    filters.inStockOnly ||
    filters.discountedOnly ||
    filters.minRating > 0 ||
    filters.rams.length > 0 ||
    filters.storages.length > 0 ||
    filters.oses.length > 0;

  const filterCaps = useMemo(
    () => getCategoryFilterCapabilities(activeCatSlug, categoryFacets),
    [activeCatSlug, categoryFacets]
  );

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = [];
    if (filters.search.trim()) {
      chips.push({
        key: 'search',
        label: `${isEn ? 'Search' : 'جستجو'}: ${filters.search.trim()}`,
        onRemove: () => updateFilters((prev) => ({ ...prev, search: '' })),
      });
    }
    if (filters.inStockOnly) {
      chips.push({
        key: 'inStock',
        label: t.inStockFilter,
        onRemove: () => updateFilters((prev) => ({ ...prev, inStockOnly: false })),
      });
    }
    if (filters.discountedOnly) {
      chips.push({
        key: 'discounted',
        label: t.discountFilter,
        onRemove: () => updateFilters((prev) => ({ ...prev, discountedOnly: false })),
      });
    }
    if (filters.minRating > 0) {
      chips.push({
        key: 'minRating',
        label: isEn
          ? `${filters.minRating}+ Stars`
          : `امتیاز ${formatNumber(filters.minRating, locale)}+`,
        onRemove: () => updateFilters((prev) => ({ ...prev, minRating: 0 })),
      });
    }
    for (const brand of filters.brands) {
      chips.push({
        key: `brand-${brand}`,
        label: `${isEn ? 'Brand' : 'برند'}: ${brand}`,
        onRemove: () => toggleBrand(brand),
      });
    }
    for (const os of filters.oses) {
      chips.push({
        key: `os-${os}`,
        label: `${isEn ? 'OS' : 'سیستم‌عامل'}: ${os}`,
        onRemove: () => toggleOs(os),
      });
    }
    for (const ram of filters.rams) {
      chips.push({
        key: `ram-${ram}`,
        label: `RAM: ${ram}`,
        onRemove: () => toggleRam(ram),
      });
    }
    for (const st of filters.storages) {
      chips.push({
        key: `st-${st}`,
        label: `${isEn ? 'Storage' : 'حافظه'}: ${st}`,
        onRemove: () => toggleStorage(st),
      });
    }
    if (filters.minPrice !== null) {
      chips.push({
        key: 'minPrice',
        label: `${isEn ? 'From' : 'از'} ${formatPrice(filters.minPrice, locale)}`,
        onRemove: () => updateFilters((prev) => ({ ...prev, minPrice: null })),
      });
    }
    if (filters.maxPrice !== null) {
      chips.push({
        key: 'maxPrice',
        label: `${isEn ? 'Up to' : 'تا'} ${formatPrice(filters.maxPrice, locale)}`,
        onRemove: () => updateFilters((prev) => ({ ...prev, maxPrice: null })),
      });
    }
    return chips;
  }, [filters, isEn, locale, t.discountFilter, t.inStockFilter]); // eslint-disable-line react-hooks/exhaustive-deps

  const categoryOptions =
    categories.length > 0
      ? categories
      : [
          { slug: 'laptop', name: t.navLaptops },
          { slug: 'mobile', name: t.navMobiles },
          { slug: 'accessory', name: t.navAccessories },
        ];

  const renderFilterContent = () => (
    <div className="space-y-6">
      {/* Category Selector (updates URL for SEO) */}
      <div>
        <h3 className="text-xs font-bold text-slate-900 mb-3">
          {isEn ? 'Categories' : 'دسته‌بندی محصولات'}
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <a
            href={routeToPath({ view: 'store' })}
            onClick={(e) => {
              e.preventDefault();
              handleCategoryPick('all');
            }}
            className={`px-3 py-2 rounded-lg text-xs font-medium text-start transition-colors border ${
              filters.category === 'all'
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
            }`}
          >
            {t.allProducts}
          </a>
          {categoryOptions.map((cat) => (
            <a
              key={cat.slug}
              href={routeToPath({ view: 'category', categorySlug: cat.slug })}
              onClick={(e) => {
                e.preventDefault();
                handleCategoryPick(cat.slug);
              }}
              className={`px-3 py-2 rounded-lg text-xs font-medium text-start transition-colors border ${
                filters.category === cat.slug
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
              }`}
            >
              {getCategoryLabel(cat.slug, categories, locale)}
            </a>
          ))}
        </div>
      </div>

      {/* Availability, Discount & Rating */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-sm font-medium text-slate-800">{t.inStockFilter}</span>
          <input
            type="checkbox"
            checked={filters.inStockOnly}
            onChange={(e) => updateFilters((prev) => ({ ...prev, inStockOnly: e.target.checked }))}
            className="w-4 h-4 rounded accent-blue-700"
          />
        </label>

        <label className="flex items-center justify-between gap-2 cursor-pointer">
          <span className="text-sm font-medium text-slate-800">{t.discountFilter}</span>
          <input
            type="checkbox"
            checked={filters.discountedOnly}
            onChange={(e) =>
              updateFilters((prev) => ({ ...prev, discountedOnly: e.target.checked }))
            }
            className="w-4 h-4 rounded accent-blue-700"
          />
        </label>

        <div className="pt-1">
          <label
            htmlFor="min-rating-select"
            className="block text-xs font-bold text-slate-900 mb-2"
          >
            {isEn ? 'Minimum User Rating' : 'حداقل امتیاز کاربران'}
          </label>
          <select
            id="min-rating-select"
            value={filters.minRating}
            onChange={(e) =>
              updateFilters((prev) => ({ ...prev, minRating: Number(e.target.value) }))
            }
            className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg text-slate-800"
          >
            <option value={0}>{isEn ? 'All Ratings' : 'همه امتیازها'}</option>
            <option value={3}>{isEn ? '3 Stars & Up' : '۳ ستاره و بالاتر'}</option>
            <option value={4}>{isEn ? '4 Stars & Up' : '۴ ستاره و بالاتر'}</option>
          </select>
        </div>
      </div>

      {/* Brands (scoped dynamically by active category) */}
      {categoryFacets.brands.length > 0 && (
        <div className="pt-4 border-t border-slate-200">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-slate-900">{isEn ? 'Brands' : 'برند سازنده'}</h3>
            {filters.brands.length > 0 && (
              <button
                type="button"
                onClick={() => updateFilters((prev) => ({ ...prev, brands: [] }))}
                className="text-[11px] text-blue-700 hover:underline"
              >
                {isEn ? 'Clear' : 'پاک کردن'}
              </button>
            )}
          </div>
          <div className="space-y-2 max-h-48 overflow-y-auto">
            {categoryFacets.brands.map((brand) => (
              <label
                key={brand}
                className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={filters.brands.includes(brand)}
                  onChange={() => toggleBrand(brand)}
                  className="w-4 h-4 rounded accent-blue-700"
                />
                <span>{brand}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Category-Relevant Hardware & OS Multi-Select Filters */}
      {filterCaps.showSpecsSection && (
        <div className="pt-4 border-t border-slate-200 space-y-4">
          <h3 className="text-xs font-bold text-slate-900">
            {isEn ? 'Technical Specs' : 'مشخصات فنی مرتبط'}
          </h3>

          {filterCaps.showOs && (
            <div data-testid="os-filter-section">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-600">
                  {isEn ? 'Operating System' : 'سیستم‌عامل'}
                </span>
                {filters.oses.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateFilters((prev) => ({ ...prev, oses: [] }))}
                    className="text-[11px] text-blue-700 hover:underline"
                  >
                    {isEn ? 'Clear' : 'پاک کردن'}
                  </button>
                )}
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto thin-scrollbar">
                {categoryFacets.osOptions.map((os) => {
                  const checked = filters.oses.includes(os);
                  return (
                    <label
                      key={os}
                      className={`flex items-center gap-2 text-xs cursor-pointer py-1.5 px-2.5 rounded-lg border transition-colors ${
                        checked
                          ? 'bg-blue-50/80 border-blue-300 text-blue-950 font-semibold'
                          : 'border-slate-100 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleOs(os)}
                        className="w-3.5 h-3.5 rounded accent-blue-700"
                      />
                      <span dir="ltr" className="font-mono">
                        {os}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {filterCaps.showRam && (
            <div data-testid="ram-filter-section">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-600">
                  {isEn ? 'Memory (RAM)' : 'حافظه رم (RAM)'}
                </span>
                {filters.rams.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateFilters((prev) => ({ ...prev, rams: [] }))}
                    className="text-[11px] text-blue-700 hover:underline"
                  >
                    {isEn ? 'Clear' : 'پاک کردن'}
                  </button>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {categoryFacets.ramOptions.map((ram) => {
                  const checked = filters.rams.includes(ram);
                  return (
                    <label
                      key={ram}
                      className={`flex items-center gap-2 text-xs cursor-pointer py-1.5 px-2 rounded-lg border transition-colors ${
                        checked
                          ? 'bg-blue-50/80 border-blue-300 text-blue-950 font-semibold'
                          : 'border-slate-100 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRam(ram)}
                        className="w-3.5 h-3.5 rounded accent-blue-700"
                      />
                      <span dir="ltr" className="font-mono">
                        {ram}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {filterCaps.showStorage && (
            <div data-testid="storage-filter-section">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-slate-600">
                  {isEn ? 'Internal Storage' : 'حافظه داخلی'}
                </span>
                {filters.storages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => updateFilters((prev) => ({ ...prev, storages: [] }))}
                    className="text-[11px] text-blue-700 hover:underline"
                  >
                    {isEn ? 'Clear' : 'پاک کردن'}
                  </button>
                )}
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto thin-scrollbar">
                {categoryFacets.storageOptions.map((st) => {
                  const checked = filters.storages.includes(st);
                  return (
                    <label
                      key={st}
                      className={`flex items-center gap-2 text-xs cursor-pointer py-1.5 px-2.5 rounded-lg border transition-colors ${
                        checked
                          ? 'bg-blue-50/80 border-blue-300 text-blue-950 font-semibold'
                          : 'border-slate-100 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleStorage(st)}
                        className="w-3.5 h-3.5 rounded accent-blue-700"
                      />
                      <span dir="ltr" className="font-mono">
                        {st}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Price Range */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <h3 className="text-xs font-bold text-slate-900">
          {isEn ? 'Price Range (Toman)' : 'محدوده قیمت (تومان)'}
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label htmlFor="min-price-input" className="sr-only">
              {isEn ? 'Minimum Price' : 'حداقل قیمت'}
            </label>
            <input
              id="min-price-input"
              type="number"
              min={0}
              step={1000000}
              placeholder={isEn ? 'Min' : 'از قیمت'}
              value={filters.minPrice ?? ''}
              onChange={(e) =>
                updateFilters((prev) => ({
                  ...prev,
                  minPrice: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
          <div>
            <label htmlFor="max-price-input" className="sr-only">
              {isEn ? 'Maximum Price' : 'حداکثر قیمت'}
            </label>
            <input
              id="max-price-input"
              type="number"
              min={0}
              step={1000000}
              placeholder={isEn ? 'Max' : 'تا قیمت'}
              value={filters.maxPrice ?? ''}
              onChange={(e) =>
                updateFilters((prev) => ({
                  ...prev,
                  maxPrice: e.target.value ? Number(e.target.value) : null,
                }))
              }
              className="w-full px-2.5 py-2 text-xs bg-white border border-slate-200 rounded-lg tabular-nums"
            />
          </div>
        </div>
      </div>

      {hasActiveFilters && (
        <button
          type="button"
          onClick={resetFilters}
          className="w-full py-2 px-3 rounded-lg border border-slate-300 text-xs font-medium text-slate-700 hover:bg-slate-100 inline-flex items-center justify-center gap-1.5"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>{isEn ? 'Reset All Filters' : 'حذف تمام فیلترها'}</span>
        </button>
      )}
    </div>
  );

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-8">
      {/* Semantic Breadcrumb & Category/Shop Header */}
      <header className="avatech-page-heading border border-slate-200 rounded-2xl p-6 space-y-3">
        <nav
          aria-label={isEn ? 'Breadcrumb' : 'مسیر راهنما'}
          className="flex items-center gap-2 text-xs text-slate-500"
        >
          <Link
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'home' });
            }}
            className="hover:text-slate-900"
          >
            {t.navHome}
          </Link>
          <span>/</span>
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'store' });
            }}
            className={
              activeCatSlug === 'all' ? 'text-slate-900 font-semibold' : 'hover:text-slate-900'
            }
          >
            {t.navStore}
          </a>
          {activeCatSlug !== 'all' && (
            <>
              <span>/</span>
              <span className="text-slate-900 font-semibold">{activeCatLabel}</span>
            </>
          )}
        </nav>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
              {activeCatSlug === 'all'
                ? isEn
                  ? 'Hardware Shop & Catalog'
                  : 'فروشگاه و کاتالوگ محصولات'
                : isEn
                  ? activeCatLabel
                  : `خرید ${activeCategoryObj?.name || activeCatLabel}`}
            </h1>
            <p className="text-sm text-slate-600 mt-1 max-w-2xl">{pageDesc}</p>
          </div>
          <span className="text-xs font-semibold text-slate-500 tabular-nums whitespace-nowrap">
            {pagedProducts.total === 0
              ? isEn
                ? '0 products'
                : '۰ کالا'
              : isEn
                ? `Showing ${catalogStartIndex}–${catalogEndIndex} of ${pagedProducts.total} products`
                : `نمایش ${formatNumber(catalogStartIndex, locale)} تا ${formatNumber(
                    catalogEndIndex,
                    locale
                  )} از ${formatNumber(pagedProducts.total, locale)} کالا`}
          </span>
        </div>
      </header>

      {/* Catalog Section with Sidebar Filters */}
      <section ref={catalogSectionRef} id="catalog-section" className="space-y-6 scroll-mt-24">
        {/* Top Search & Sort Toolbar */}
        <div className="bg-white border border-slate-200/90 rounded-2xl p-4 shadow-[var(--avatech-shadow-card)] space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-xl">
              <Search className="w-4 h-4 text-slate-400 absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <label htmlFor="catalog-search" className="sr-only">
                {isEn ? 'Search products' : 'جستجوی محصولات'}
              </label>
              <input
                id="catalog-search"
                type="search"
                value={filters.search}
                onChange={(e) => updateFilters((prev) => ({ ...prev, search: e.target.value }))}
                placeholder={t.searchPlaceholder}
                className="w-full ps-10 pe-4 py-2.5 text-sm bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:border-blue-500 focus:outline-2 focus:outline-blue-600/20 transition-all"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between md:justify-end gap-3">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(true)}
                aria-haspopup="dialog"
                aria-expanded={mobileFiltersOpen}
                className="lg:hidden inline-flex min-h-11 items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-all hover:bg-slate-50 active:scale-[0.98]"
              >
                <SlidersHorizontal className="w-4 h-4" />
                <span>{isEn ? 'Filters' : 'فیلترهای تخصصی'}</span>
                {activeFilterChips.length > 0 && (
                  <span className="min-w-5 h-5 px-1.5 rounded-full bg-blue-700 text-white text-[11px] font-bold inline-flex items-center justify-center tabular-nums">
                    {formatNumber(activeFilterChips.length, locale)}
                  </span>
                )}
              </button>

              <div className="flex items-center gap-2">
                <ArrowUpDown className="w-4 h-4 text-slate-400" aria-hidden="true" />
                <label htmlFor="sort-select" className="sr-only">
                  {isEn ? 'Sort by' : 'مرتب‌سازی'}
                </label>
                <select
                  id="sort-select"
                  value={filters.sort}
                  onChange={(e) =>
                    updateFilters((prev) => ({ ...prev, sort: e.target.value as SortOption }))
                  }
                  className="px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl text-slate-800 hover:border-slate-300 transition-colors"
                >
                  <option value="featured">{isEn ? 'Featured Picks' : 'پیشنهاد ویژه آواتک'}</option>
                  <option value="newest">{isEn ? 'Newest Arrivals' : 'جدیدترین‌ها'}</option>
                  <option value="price_asc">{isEn ? 'Price: Low to High' : 'ارزان‌ترین'}</option>
                  <option value="price_desc">{isEn ? 'Price: High to Low' : 'گران‌ترین'}</option>
                  <option value="rating_desc">
                    {isEn ? 'Highest Rated' : 'بیشترین امتیاز کاربران'}
                  </option>
                </select>
              </div>
            </div>
          </div>

          {activeFilterChips.length > 0 && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-semibold text-slate-500">
                {isEn ? 'Active Filters:' : 'فیلترهای فعال:'}
              </span>
              {activeFilterChips.map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={chip.onRemove}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200/80 text-blue-900 text-xs font-medium hover:bg-blue-100 active:scale-[0.98] transition-all"
                  aria-label={`${isEn ? 'Remove filter' : 'حذف فیلتر'}: ${chip.label}`}
                >
                  <span>{chip.label}</span>
                  <X className="w-3 h-3 text-blue-700 shrink-0" />
                </button>
              ))}
              <button
                type="button"
                onClick={resetFilters}
                className="text-xs font-semibold text-slate-500 hover:text-red-600 px-2 py-1 transition-colors"
              >
                {isEn ? 'Clear all' : 'پاک کردن همه'}
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Desktop Filter Sidebar */}
          <aside
            aria-label={isEn ? 'Hardware Filters' : 'فیلترهای تخصصی سخت‌افزار'}
            className="hidden lg:block lg:col-span-3 bg-white border border-slate-200/90 rounded-2xl p-5 sticky top-24 shadow-[var(--avatech-shadow-card)]"
          >
            {renderFilterContent()}
          </aside>

          {/* Product Grid */}
          <div className="lg:col-span-9">
            {catalogLoading ? (
              <div className="grid grid-cols-1 min-[380px]:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <div
                    key={n}
                    className="bg-white border border-slate-200 rounded-2xl h-96 p-5 flex flex-col justify-between"
                  >
                    <div className="space-y-4">
                      <div className="h-44 avatech-shimmer rounded-xl" />
                      <div className="h-4 avatech-shimmer rounded w-3/4" />
                      <div className="h-3.5 avatech-shimmer rounded w-1/2" />
                    </div>
                    <div className="space-y-3 pt-3 border-t border-slate-100">
                      <div className="h-5 avatech-shimmer rounded w-2/5" />
                      <div className="h-10 avatech-shimmer rounded-xl w-full" />
                    </div>
                  </div>
                ))}
              </div>
            ) : pagedProducts.total === 0 ? (
              <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-4 shadow-[var(--avatech-shadow-card)]">
                <p className="text-base font-bold text-slate-900">
                  {isEn ? 'No products match your filters' : 'محصولی با این فیلترها پیدا نشد'}
                </p>
                <p className="text-sm text-slate-500">
                  {isEn
                    ? 'Adjust your selected filters or clear search to view available items.'
                    : 'فیلترهای انتخاب‌شده را تغییر دهید یا جستجو را پاک کنید تا همه کالاها نمایش داده شوند.'}
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700 active:scale-[0.98] transition-all"
                >
                  {isEn ? 'Clear Filters' : 'پاک کردن فیلترها'}
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                <div
                  data-testid="product-grid"
                  className="grid grid-cols-1 min-[380px]:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-6"
                >
                  {pagedProducts.items.map((product, idx) => (
                    <ProductCard key={product.id} product={product} priority={idx < 2} />
                  ))}
                </div>

                {pagedProducts.totalPages > 1 && (
                  <nav
                    aria-label={isEn ? 'Product pagination' : 'صفحه‌بندی محصولات'}
                    className="bg-white border border-slate-200 rounded-xl px-4 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3"
                  >
                    <p className="text-xs text-slate-500 tabular-nums">
                      {isEn
                        ? `Page ${pagedProducts.page} of ${pagedProducts.totalPages} · ${pagedProducts.total} items`
                        : `صفحه ${formatNumber(pagedProducts.page, locale)} از ${formatNumber(
                            pagedProducts.totalPages,
                            locale
                          )} · ${formatNumber(pagedProducts.total, locale)} کالا`}
                    </p>

                    <div className="flex flex-wrap items-center justify-center gap-1.5">
                      <button
                        type="button"
                        disabled={pagedProducts.page <= 1}
                        onClick={() => handlePageChange(pagedProducts.page - 1)}
                        aria-label={isEn ? 'Previous page' : 'صفحه قبلی'}
                        className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        {isEn ? (
                          <ChevronLeft className="w-4 h-4 shrink-0" />
                        ) : (
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        )}
                        <span>{isEn ? 'Prev' : 'قبلی'}</span>
                      </button>

                      {buildPaginationPages(pagedProducts.page, pagedProducts.totalPages).map(
                        (entry, idx) =>
                          entry === 'ellipsis' ? (
                            <span
                              key={`ell-${idx}`}
                              className="px-2 text-xs text-slate-400 select-none"
                              aria-hidden="true"
                            >
                              …
                            </span>
                          ) : (
                            <button
                              key={entry}
                              type="button"
                              onClick={() => handlePageChange(entry)}
                              aria-current={entry === pagedProducts.page ? 'page' : undefined}
                              aria-label={
                                isEn ? `Page ${entry}` : `صفحه ${formatNumber(entry, locale)}`
                              }
                              className={`min-w-[40px] min-h-[40px] px-3 py-2 rounded-lg text-xs font-bold tabular-nums transition-colors border ${
                                entry === pagedProducts.page
                                  ? 'bg-slate-900 text-white border-slate-900'
                                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                              }`}
                            >
                              {formatNumber(entry, locale)}
                            </button>
                          )
                      )}

                      <button
                        type="button"
                        disabled={pagedProducts.page >= pagedProducts.totalPages}
                        onClick={() => handlePageChange(pagedProducts.page + 1)}
                        aria-label={isEn ? 'Next page' : 'صفحه بعدی'}
                        className="min-h-[40px] px-3 py-2 rounded-lg border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed inline-flex items-center gap-1 transition-colors whitespace-nowrap"
                      >
                        <span>{isEn ? 'Next' : 'بعدی'}</span>
                        {isEn ? (
                          <ChevronRight className="w-4 h-4 shrink-0" />
                        ) : (
                          <ChevronLeft className="w-4 h-4 shrink-0" />
                        )}
                      </button>
                    </div>
                  </nav>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Mobile Filter Drawer */}
      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden" dir={isEn ? 'ltr' : 'rtl'}>
          <div
            className="fixed inset-0 bg-slate-950/55 backdrop-blur-sm"
            aria-hidden="true"
            onClick={() => setMobileFiltersOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-filter-title"
            className="relative z-10 flex h-full w-80 max-w-[88vw] flex-col overflow-y-auto bg-white p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2 id="mobile-filter-title" className="text-base font-bold text-slate-900">
                {isEn ? 'Hardware Filters' : 'فیلترهای تخصصی'}
              </h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                className="p-1.5 text-slate-500 hover:text-slate-900 rounded-lg"
                aria-label={isEn ? 'Close filters' : 'بستن فیلترها'}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="min-w-0 flex-1 pb-4">{renderFilterContent()}</div>
            <div className="avatech-mobile-filter-footer">
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                disabled={catalogLoading}
                className="flex min-h-11 w-full items-center justify-center rounded-xl bg-slate-900 px-4 py-3 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:cursor-wait disabled:opacity-60"
              >
                {catalogLoading
                  ? isEn
                    ? 'Updating results…'
                    : 'در حال به‌روزرسانی نتایج...'
                  : isEn
                    ? `Show ${formatNumber(pagedProducts.total, locale)} products`
                    : `نمایش ${formatNumber(pagedProducts.total, locale)} کالا`}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};

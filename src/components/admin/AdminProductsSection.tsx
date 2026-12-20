'use client';

import React, { useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { formatNumber, formatPrice, getCategoryLabel } from '../../shared/i18n';
import type {
  AdminProductSortField,
  AdminStockFilter,
  CategoryItem,
  LocaleCode,
  PaginatedResult,
  Product,
} from '../../shared/types';
import { PaginationControls } from './AdminShared';
import { downloadCsv } from '../../utils/downloadCsv';

interface AdminProductsSectionProps {
  productsPageData: PaginatedResult<Product>;
  products: Product[];
  productsLoading: boolean;
  locale: LocaleCode;
  taxonomyCategories: CategoryItem[];
  prodSearch: string;
  setProdSearch: (value: string) => void;
  prodStockFilter: AdminStockFilter;
  setProdStockFilter: (value: AdminStockFilter) => void;
  prodSortBy: AdminProductSortField;
  prodSortDir: 'asc' | 'desc';
  toggleProductSort: (field: AdminProductSortField) => void;
  openCreateProduct: () => void;
  handleToggleProductActive: (product: Product) => void | Promise<void>;
  openEditProduct: (product: Product) => void;
  openDuplicateProduct: (product: Product) => void;
  handleDeleteProduct: (product: Product) => void | Promise<void>;
  setProdPage: (page: number) => void;
  onBulkPriceAdjustment: (payload: { percent: number; productIds?: number[] }) => Promise<boolean>;
}

export const AdminProductsSection: React.FC<AdminProductsSectionProps> = ({
  productsPageData,
  products,
  productsLoading,
  locale,
  taxonomyCategories,
  prodSearch,
  setProdSearch,
  prodStockFilter,
  setProdStockFilter,
  prodSortBy,
  prodSortDir,
  toggleProductSort,
  openCreateProduct,
  handleToggleProductActive,
  openEditProduct,
  openDuplicateProduct,
  handleDeleteProduct,
  setProdPage,
  onBulkPriceAdjustment,
}) => {
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [bulkPricePercent, setBulkPricePercent] = useState('10');
  const visibleProductIds = products.map((product) => product.id);
  const allVisibleSelected =
    visibleProductIds.length > 0 &&
    visibleProductIds.every((id) => selectedProductIds.includes(id));

  const toggleProductSelection = (id: number) => {
    setSelectedProductIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  };

  const submitBulkPriceAdjustment = async (productIds?: number[]) => {
    const percent = Number(bulkPricePercent);
    if (!Number.isFinite(percent) || percent < -99 || percent > 1000 || percent === 0) return;
    const targetLabel = productIds
      ? String(productIds.length) + ' محصول انتخاب‌شده'
      : 'تمام محصولات سایت';
    const actionLabel = percent > 0 ? percent + ' درصد افزایش' : Math.abs(percent) + ' درصد کاهش';
    if (
      !window.confirm(
        'قیمت ' +
          targetLabel +
          ' با ' +
          actionLabel +
          ' به‌روزرسانی شود؟ این عملیات قابل بازگشت خودکار نیست.'
      )
    ) {
      return;
    }
    const succeeded = await onBulkPriceAdjustment({ percent, productIds });
    if (productIds && succeeded) setSelectedProductIds([]);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
      <div className="p-5 border-b border-slate-200 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">مدیریت کاتالوگ محصولات</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              جستجو، مرتب‌سازی روی سرستون‌های جدول، فیلتر موجودی و مدیریت کامل کالاها (
              {formatNumber(productsPageData.total, locale)} کالا)
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() =>
                downloadCsv(
                  'avatech-products.csv',
                  [
                    'SKU',
                    'Title',
                    'Category',
                    'Brand',
                    'Price',
                    'DiscountPrice',
                    'Stock',
                    'Shelf',
                    'Active',
                  ],
                  products.map((p) => [
                    p.sku,
                    p.title,
                    p.category,
                    p.brand,
                    p.price,
                    p.discountPrice ?? '',
                    p.stock,
                    p.warehouseLocation,
                    p.isActive ? 'Yes' : 'No',
                  ])
                )
              }
              className="px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 whitespace-nowrap"
            >
              <Download className="w-4 h-4" />
              <span>خروجی CSV صفحه</span>
            </button>
            <button
              type="button"
              onClick={openCreateProduct}
              className="px-4 py-2.5 rounded-lg bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-800 whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>محصول جدید</span>
            </button>
          </div>
        </div>

        {/* Search & Stock Filter Bar */}
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-6 relative">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              aria-label="جستجو در محصولات"
              value={prodSearch}
              onChange={(e) => setProdSearch(e.target.value)}
              placeholder="جستجو بر اساس عنوان، SKU، برند، دسته‌بندی یا کد قفسه..."
              className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
            />
          </div>
          <div className="sm:col-span-3">
            <select
              aria-label="فیلتر موجودی محصولات"
              value={prodStockFilter}
              onChange={(e) => setProdStockFilter(e.target.value as AdminStockFilter)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
            >
              <option value="all">همه وضعیت‌های موجودی</option>
              <option value="in_stock">فقط کالاهای موجود</option>
              <option value="low">کم‌موجود (در آستانه اتمام)</option>
              <option value="out">ناموجود (موجودی صفر)</option>
            </select>
          </div>
          <div className="sm:col-span-3 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => toggleProductSort('createdAt')}
              className={`px-3 py-2 text-xs rounded-lg border inline-flex items-center gap-1.5 ${
                prodSortBy === 'createdAt'
                  ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold'
                  : 'border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
            >
              <span>ترتیب ثبت</span>
              {prodSortBy === 'createdAt' ? (
                prodSortDir === 'asc' ? (
                  <ArrowUp className="w-3.5 h-3.5" />
                ) : (
                  <ArrowDown className="w-3.5 h-3.5" />
                )
              ) : (
                <ArrowUpDown className="w-3.5 h-3.5" />
              )}
            </button>
          </div>
        </div>
      </div>

      <div className="px-5 py-4 border-b border-slate-200 bg-blue-50/50 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900">تعدیل گروهی قیمت محصولات</h3>
            <p className="text-xs text-slate-500 mt-1">
              درصد مثبت برای افزایش و درصد منفی برای کاهش قیمت است. قیمت اصلی و قیمت تخفیف‌دار با یک
              نسبت تغییر می‌کنند.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <label
              htmlFor="bulk-product-price-percent"
              className="text-xs text-slate-600 whitespace-nowrap"
            >
              درصد تغییر
            </label>
            <input
              id="bulk-product-price-percent"
              type="number"
              min="-99"
              max="1000"
              step="0.01"
              value={bulkPricePercent}
              onChange={(event) => setBulkPricePercent(event.target.value)}
              className="w-28 px-3 py-2 text-sm border border-slate-300 rounded-lg bg-white text-left"
              dir="ltr"
            />
            <span className="text-sm font-semibold text-slate-500">٪</span>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void submitBulkPriceAdjustment()}
            disabled={productsLoading || Number(bulkPricePercent) === 0}
            className="px-3.5 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 disabled:opacity-50"
          >
            اعمال روی تمام محصولات سایت
          </button>
          <button
            type="button"
            onClick={() => void submitBulkPriceAdjustment(selectedProductIds)}
            disabled={
              selectedProductIds.length === 0 || productsLoading || Number(bulkPricePercent) === 0
            }
            className="px-3.5 py-2 rounded-lg border border-blue-300 bg-white text-blue-800 text-xs font-semibold hover:bg-blue-50 disabled:opacity-40"
          >
            اعمال روی {formatNumber(selectedProductIds.length, locale)} محصول انتخاب‌شده
          </button>
          {selectedProductIds.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedProductIds([])}
              className="px-3 py-2 text-xs text-slate-500 hover:text-slate-800"
            >
              پاک‌کردن انتخاب‌ها
            </button>
          )}
        </div>
        <p className="text-[11px] text-slate-500">
          انتخاب محصولات از طریق چک‌باکس جدول انجام می‌شود. می‌توانی از صفحه‌های مختلف محصول انتخاب
          کنی؛ گزینهٔ اول تمام محصولات سایت، حتی محصولات مخفی را شامل می‌شود.
        </p>
      </div>

      {productsLoading ? (
        <div className="p-8 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="p-10 text-center space-y-2">
          <p className="text-sm text-slate-500">محصولی با این فیلتر یا جستجو پیدا نشد.</p>
          {(prodSearch || prodStockFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setProdSearch('');
                setProdStockFilter('all');
              }}
              className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              پاک‌کردن فیلترها
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-right">
            <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-3 px-4 font-semibold">
                  <input
                    type="checkbox"
                    aria-label="انتخاب همه محصولات این صفحه"
                    checked={allVisibleSelected}
                    onChange={(event) =>
                      setSelectedProductIds((current) =>
                        event.target.checked
                          ? Array.from(new Set([...current, ...visibleProductIds]))
                          : current.filter((id) => !visibleProductIds.includes(id))
                      )
                    }
                    className="w-4 h-4 accent-blue-700"
                  />
                </th>
                <th className="py-3 px-4 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleProductSort('title')}
                    className="inline-flex items-center gap-1 hover:text-blue-700"
                  >
                    <span>محصول</span>
                    {prodSortBy === 'title' ? (
                      prodSortDir === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-700" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleProductSort('sku')}
                    className="mr-2 text-[11px] text-slate-400 hover:text-blue-700 inline-flex items-center gap-0.5"
                  >
                    <span>(SKU)</span>
                    {prodSortBy === 'sku' &&
                      (prodSortDir === 'asc' ? (
                        <ArrowUp className="w-3 h-3 text-blue-700" />
                      ) : (
                        <ArrowDown className="w-3 h-3 text-blue-700" />
                      ))}
                  </button>
                </th>
                <th className="py-3 px-4 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleProductSort('category')}
                    className="inline-flex items-center gap-1 hover:text-blue-700"
                  >
                    <span>دسته / برند</span>
                    {prodSortBy === 'category' ? (
                      prodSortDir === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-700" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleProductSort('price')}
                    className="inline-flex items-center gap-1 hover:text-blue-700"
                  >
                    <span>قیمت فروش</span>
                    {prodSortBy === 'price' ? (
                      prodSortDir === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-700" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleProductSort('stock')}
                    className="inline-flex items-center gap-1 hover:text-blue-700"
                  >
                    <span>موجودی</span>
                    {prodSortBy === 'stock' ? (
                      prodSortDir === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-700" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4 font-semibold">قفسه / آستانه هشدار</th>
                <th className="py-3 px-4 font-semibold">
                  <button
                    type="button"
                    onClick={() => toggleProductSort('rating')}
                    className="inline-flex items-center gap-1 hover:text-blue-700"
                  >
                    <span>امتیاز</span>
                    {prodSortBy === 'rating' ? (
                      prodSortDir === 'asc' ? (
                        <ArrowUp className="w-3.5 h-3.5 text-blue-700" />
                      ) : (
                        <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                      )
                    ) : (
                      <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                    )}
                  </button>
                </th>
                <th className="py-3 px-4 font-semibold">وضعیت</th>
                <th className="py-3 px-4 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((p) => (
                <tr key={p.id} className="hover:bg-slate-50/60">
                  <td className="py-3 px-4">
                    <input
                      type="checkbox"
                      aria-label={'انتخاب ' + p.title}
                      checked={selectedProductIds.includes(p.id)}
                      onChange={() => toggleProductSelection(p.id)}
                      className="w-4 h-4 accent-blue-700"
                    />
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{p.title}</div>
                    <div className="font-mono text-xs text-slate-400">{p.sku}</div>
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600">
                    {getCategoryLabel(p.category, taxonomyCategories)} · {p.brand}
                  </td>
                  <td className="py-3 px-4 text-xs tabular-nums text-slate-900">
                    <div className="font-bold">
                      {formatPrice(p.discountPrice ?? p.price, locale)}
                    </div>
                    {p.discountPrice !== null && p.discountPrice < p.price && (
                      <div className="text-[11px] text-slate-400 line-through">
                        {formatPrice(p.price, locale)}
                      </div>
                    )}
                    {p.costPrice !== undefined && p.costPrice !== null && p.costPrice > 0 && (
                      <div
                        className={`text-[11px] mt-0.5 ${
                          (p.discountPrice ?? p.price) < p.costPrice
                            ? 'text-red-600 font-semibold'
                            : 'text-emerald-700'
                        }`}
                      >
                        خرید: {formatNumber(p.costPrice, locale)}
                        {p.profitMarginPercent !== undefined && p.profitMarginPercent !== null
                          ? ` · سود: ${formatNumber(p.profitMarginPercent, locale)}٪`
                          : ''}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold tabular-nums">
                    <span
                      className={
                        p.stock === 0
                          ? 'text-red-600'
                          : p.stock <= p.lowStockThreshold
                            ? 'text-amber-700'
                            : 'text-slate-900'
                      }
                    >
                      {formatNumber(p.stock, locale)} عدد
                    </span>
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <div className="flex flex-col gap-0.5">
                      <span dir="ltr" className="font-mono font-bold text-slate-800 w-fit">
                        {p.warehouseLocation || '—'}
                      </span>
                      <span className="text-[11px] text-slate-500 tabular-nums">
                        آستانه: {formatNumber(p.lowStockThreshold, locale)}
                        {p.stock === 0 ? (
                          <span className="text-red-600 font-semibold ms-1.5">· اتمام موجودی</span>
                        ) : p.stock <= p.lowStockThreshold ? (
                          <span className="text-amber-700 font-semibold ms-1.5">· زیر آستانه</span>
                        ) : null}
                      </span>
                    </div>
                  </td>
                  <td className="py-3 px-4 text-xs tabular-nums text-slate-700">
                    {p.reviewCount > 0
                      ? `${p.ratingAvg.toFixed(1)} (${formatNumber(p.reviewCount, locale)})`
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-xs">
                    <button
                      type="button"
                      onClick={() => void handleToggleProductActive(p)}
                      className={`px-2.5 py-1 rounded-md border font-medium inline-flex items-center gap-1 ${
                        p.isActive
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          : 'border-slate-200 bg-slate-100 text-slate-500'
                      }`}
                    >
                      {p.isActive ? (
                        <Eye className="w-3.5 h-3.5" />
                      ) : (
                        <EyeOff className="w-3.5 h-3.5" />
                      )}
                      <span>{p.isActive ? 'فعال' : 'مخفی'}</span>
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditProduct(p)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                        title="ویرایش"
                        aria-label={`ویرایش ${p.title}`}
                      >
                        <Edit3 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openDuplicateProduct(p)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                        title="کپی محصول"
                        aria-label={`کپی ${p.title}`}
                      >
                        <Copy className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteProduct(p)}
                        className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                        title="حذف"
                        aria-label={`حذف ${p.title}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <PaginationControls
        page={productsPageData.page}
        totalPages={productsPageData.totalPages}
        total={productsPageData.total}
        locale={locale}
        onPageChange={setProdPage}
      />
    </div>
  );
};

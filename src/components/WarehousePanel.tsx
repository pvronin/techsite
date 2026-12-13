'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Boxes,
  ClipboardList,
  History,
  PackageCheck,
  RotateCcw,
  Search,
  Warehouse,
} from 'lucide-react';
import { useCatalogStore, useTaxonomyStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { getStockState } from '../shared/catalog';
import {
  CATEGORY_LABELS,
  ORDER_STATUS_LABELS,
  ROLE_LABELS,
  formatDate,
  formatNumber,
  formatPrice,
  getCategoryLabel,
} from '../shared/i18n';
import type {
  InventoryLog,
  Order,
  OrderStatus,
  Product,
  WarehouseOverviewStats,
  PaginatedResult,
} from '../shared/types';

const AdminReturnsSection = React.lazy(() =>
  import('./admin/AdminReturnsSection').then((module) => ({
    default: module.AdminReturnsSection,
  }))
);

export const WarehousePanel: React.FC = () => {
  const { refreshProducts } = useCatalogStore();
  const { categories } = useTaxonomyStore();
  const { locale, navigate, showToast } = useUiStore();

  const [tab, setTab] = useState<'inventory' | 'orders' | 'returns' | 'logs'>('inventory');
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<WarehouseOverviewStats | null>(null);
  const [productsPage, setProductsPage] = useState(1);
  const [ordersPage, setOrdersPage] = useState(1);
  const [productsPageData, setProductsPageData] = useState<PaginatedResult<Product>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 12,
    totalPages: 1,
  });
  const [ordersPageData, setOrdersPageData] = useState<PaginatedResult<Order>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  });
  const products = productsPageData.items;
  const orders = ordersPageData.items;
  const [logs, setLogs] = useState<InventoryLog[]>([]);

  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [stockFilter, setStockFilter] = useState<'all' | 'low' | 'out'>('all');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setProductsPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  // Edit modal/row state
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editStock, setEditStock] = useState(0);
  const [editThreshold, setEditThreshold] = useState(5);
  const [editLocation, setEditLocation] = useState('');
  const [editReason, setEditReason] = useState('');
  const [savingId, setSavingId] = useState<number | null>(null);

  // Order fulfillment edits
  const [trackingDrafts, setTrackingDrafts] = useState<Record<number, string>>({});

  const loadWarehouseData = useCallback(async () => {
    setLoading(true);
    try {
      const [overview, productResult, orderResult] = await Promise.all([
        api.getWarehouseOverview(),
        api.getWarehouseProducts({
          search: debouncedSearch || undefined,
          stockFilter,
          page: productsPage,
          pageSize: 12,
        }),
        api.getWarehouseOrders({ page: ordersPage, pageSize: 10 }),
      ]);
      setStats(overview.stats);
      setLogs(overview.logs);
      setProductsPageData(productResult);
      setOrdersPageData(orderResult);
      const drafts: Record<number, string> = {};
      for (const order of orderResult.items) {
        drafts[order.id] = order.trackingCode || '';
      }
      setTrackingDrafts((previous) => ({ ...previous, ...drafts }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری پنل انباردار', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast, debouncedSearch, stockFilter, productsPage, ordersPage]);

  useEffect(() => {
    void loadWarehouseData();
  }, [loadWarehouseData]);

  const filteredProducts = products;

  const handleQuickDelta = async (product: Product, delta: number) => {
    setSavingId(product.id);
    try {
      await api.updateWarehouseInventory(product.id, {
        delta,
        reason: delta > 0 ? `افزایش سریع موجودی (${delta}+)` : `کسر سریع موجودی (${delta})`,
      });
      await Promise.all([loadWarehouseData(), refreshProducts()]);
      showToast(`موجودی «${product.title}» به‌روزرسانی شد`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر موجودی', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const openEditInventory = (product: Product) => {
    setEditingProduct(product);
    setEditStock(product.stock);
    setEditThreshold(product.lowStockThreshold);
    setEditLocation(product.warehouseLocation);
    setEditReason('');
  };

  const handleSaveInventoryModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingProduct) return;
    setSavingId(editingProduct.id);
    try {
      await api.updateWarehouseInventory(editingProduct.id, {
        stock: editStock,
        lowStockThreshold: editThreshold,
        warehouseLocation: editLocation,
        reason: editReason.trim() || 'انبارگردانی و تنظیم دقیق موجودی',
      });
      setEditingProduct(null);
      await Promise.all([loadWarehouseData(), refreshProducts()]);
      showToast('اطلاعات موجودی و قفسه انبار ذخیره شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره موجودی', 'error');
    } finally {
      setSavingId(null);
    }
  };

  const handleOrderStatusUpdate = async (orderId: number, status: OrderStatus) => {
    try {
      await api.updateWarehouseOrder(orderId, {
        status,
        trackingCode: trackingDrafts[orderId] || '',
      });
      await loadWarehouseData();
      showToast('وضعیت سفارش در انبار به‌روزرسانی شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت سفارش', 'error');
    }
  };

  return (
    <main className="w-full min-h-screen px-4 sm:px-6 lg:px-8 py-5 sm:py-6 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white border border-slate-200 rounded-2xl p-5">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900 flex items-center gap-2.5">
            <Warehouse className="w-6 h-6 text-blue-700" />
            <span>پنل انباردار و کنترل موجودی</span>
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            مدیریت موجودی کالاها، هشدار اتمام انبار، کد قفسه و آماده‌سازی سفارش‌های ارسال.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate({ view: 'home' })}
          className="px-4 py-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition-colors self-start sm:self-auto"
        >
          <ArrowRight className="w-4 h-4" />
          <span>بازگشت به فروشگاه / صفحه اصلی</span>
        </button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          <button
            type="button"
            onClick={() => setTab('inventory')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'inventory' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <Boxes className="w-3.5 h-3.5" />
            <span>موجودی کالاها</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'orders' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <ClipboardList className="w-3.5 h-3.5" />
            <span>سفارش‌های ارسال</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('returns')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'returns' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>مرجوعی و گارانتی</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('logs')}
            className={`px-3.5 py-2 text-xs font-semibold rounded-md inline-flex items-center gap-1.5 whitespace-nowrap ${
              tab === 'logs' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>تاریخچه انبار</span>
          </button>
        </div>
      </div>

      {/* KPI Metrics Row */}
      {stats && (
        <section className="grid grid-cols-2 md:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">تنوع کالا (SKU)</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {formatNumber(stats.totalSkus, locale)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-500">کل موجودی فیزیکی</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">
              {formatNumber(stats.totalUnits, locale)} عدد
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-amber-700 font-medium flex items-center gap-1">
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>کالاهای کم‌موجود</span>
            </div>
            <div className="text-2xl font-extrabold text-amber-700 mt-1 tabular-nums">
              {formatNumber(stats.lowStockCount, locale)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-red-600 font-medium">ناموجود</div>
            <div className="text-2xl font-extrabold text-red-600 mt-1 tabular-nums">
              {formatNumber(stats.outOfStockCount, locale)}
            </div>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 md:col-span-1">
            <div className="text-xs text-blue-700 font-medium flex items-center gap-1">
              <PackageCheck className="w-3.5 h-3.5" />
              <span>سفارش منتظر بسته‌بندی</span>
            </div>
            <div className="text-2xl font-extrabold text-blue-700 mt-1 tabular-nums">
              {formatNumber(stats.ordersToPack, locale)}
            </div>
          </div>
        </section>
      )}

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl h-72 animate-pulse" />
      ) : tab === 'inventory' ? (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="جستجو بر اساس SKU، نام کالا یا کد قفسه..."
                className="w-full pr-9 pl-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
              {(
                [
                  { id: 'all', label: 'همه کالاها' },
                  { id: 'low', label: 'کم‌موجود' },
                  { id: 'out', label: 'ناموجود' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setStockFilter(f.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md ${
                    stockFilter === f.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">کد کالا</th>
                  <th className="py-3 px-4 font-semibold">نام محصول</th>
                  <th className="py-3 px-4 font-semibold">دسته‌بندی</th>
                  <th className="py-3 px-4 font-semibold">قفسه</th>
                  <th className="py-3 px-4 font-semibold">موجودی فعلی</th>
                  <th className="py-3 px-4 font-semibold">آستانه هشدار</th>
                  <th className="py-3 px-4 font-semibold">عملیات سریع</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredProducts.map((p) => {
                  const st = getStockState(p.stock, p.lowStockThreshold);
                  return (
                    <tr key={p.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">{p.sku}</td>
                      <td className="py-3 px-4 font-semibold text-slate-900">{p.title}</td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {getCategoryLabel(p.category, categories)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-700">
                        {p.warehouseLocation}
                      </td>
                      <td className="py-3 px-4 tabular-nums">
                        <span
                          className={`font-bold ${
                            st === 'out_of_stock'
                              ? 'text-red-600'
                              : st === 'low_stock'
                                ? 'text-amber-700'
                                : 'text-emerald-700'
                          }`}
                        >
                          {formatNumber(p.stock, locale)} عدد
                        </span>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 tabular-nums">
                        {formatNumber(p.lowStockThreshold, locale)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingId === p.id || p.stock <= 0}
                            onClick={() => void handleQuickDelta(p, -1)}
                            className="px-2 py-1 text-xs rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-40 font-mono"
                            aria-label={`کاهش ۱ عدد از ${p.title}`}
                          >
                            -1
                          </button>
                          <button
                            type="button"
                            disabled={savingId === p.id}
                            onClick={() => void handleQuickDelta(p, 1)}
                            className="px-2 py-1 text-xs rounded border border-slate-200 hover:bg-slate-100 font-mono"
                            aria-label={`افزایش ۱ عدد به ${p.title}`}
                          >
                            +1
                          </button>
                          <button
                            type="button"
                            disabled={savingId === p.id}
                            onClick={() => void handleQuickDelta(p, 5)}
                            className="px-2 py-1 text-xs rounded border border-slate-200 hover:bg-slate-100 font-mono"
                            aria-label={`افزایش ۵ عدد به ${p.title}`}
                          >
                            +5
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditInventory(p)}
                            className="px-2.5 py-1 text-xs rounded bg-slate-900 text-white hover:bg-blue-700 whitespace-nowrap"
                          >
                            تنظیم دقیق
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {productsPageData.totalPages > 1 && (
            <nav
              aria-label="صفحه‌بندی موجودی انبار"
              className="flex items-center justify-between gap-3 border-t border-slate-200 px-4 py-3"
            >
              <span className="text-xs text-slate-500 tabular-nums">
                صفحه {formatNumber(productsPageData.page, locale)} از{' '}
                {formatNumber(productsPageData.totalPages, locale)} ·{' '}
                {formatNumber(productsPageData.total, locale)} کالا
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={productsPageData.page <= 1}
                  onClick={() => setProductsPage((page) => Math.max(1, page - 1))}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs disabled:opacity-40"
                >
                  قبلی
                </button>
                <button
                  type="button"
                  disabled={productsPageData.page >= productsPageData.totalPages}
                  onClick={() =>
                    setProductsPage((page) => Math.min(productsPageData.totalPages, page + 1))
                  }
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs disabled:opacity-40"
                >
                  بعدی
                </button>
              </div>
            </nav>
          )}
        </section>
      ) : tab === 'orders' ? (
        <section className="space-y-4">
          {orders.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
              هنوز سفارشی در سیستم ثبت نشده است.
            </div>
          ) : (
            orders.map((order) => (
              <div
                key={order.id}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-4 pb-3 border-b border-slate-100">
                  <div>
                    <div className="font-mono font-bold text-slate-900">{order.orderNumber}</div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {order.customerName} · {order.customerPhone} · {order.shippingCity} —{' '}
                      {order.shippingAddress}
                    </div>
                  </div>
                  <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                    {formatPrice(order.totalAmount, locale)}
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                  <div className="md:col-span-5 text-xs text-slate-700 space-y-1">
                    {order.items.map((item) => (
                      <div key={item.id}>
                        <span className="font-mono text-slate-500">{item.productSku}</span> —{' '}
                        <span className="font-semibold">{item.productTitle}</span> (
                        {formatNumber(item.quantity, locale)} عدد)
                      </div>
                    ))}
                  </div>

                  <div className="md:col-span-4">
                    <label className="block text-[11px] text-slate-500 mb-1">
                      کد رهگیری مرسوله
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={trackingDrafts[order.id] ?? ''}
                      onChange={(e) =>
                        setTrackingDrafts((prev) => ({ ...prev, [order.id]: e.target.value }))
                      }
                      placeholder="TRK-123456"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>

                  <div className="md:col-span-3">
                    <label className="block text-[11px] text-slate-500 mb-1">
                      وضعیت آماده‌سازی
                    </label>
                    <select
                      value={order.status}
                      onChange={(e) =>
                        void handleOrderStatusUpdate(order.id, e.target.value as OrderStatus)
                      }
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                    >
                      {(
                        ['pending', 'processing', 'packed', 'shipped', 'delivered'] as OrderStatus[]
                      ).map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            ))
          )}
          {ordersPageData.totalPages > 1 && (
            <nav
              aria-label="صفحه‌بندی سفارش‌های انبار"
              className="flex items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3"
            >
              <span className="text-xs text-slate-500 tabular-nums">
                صفحه {formatNumber(ordersPageData.page, locale)} از{' '}
                {formatNumber(ordersPageData.totalPages, locale)} ·{' '}
                {formatNumber(ordersPageData.total, locale)} سفارش
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={ordersPageData.page <= 1}
                  onClick={() => setOrdersPage((page) => Math.max(1, page - 1))}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs disabled:opacity-40"
                >
                  قبلی
                </button>
                <button
                  type="button"
                  disabled={ordersPageData.page >= ordersPageData.totalPages}
                  onClick={() =>
                    setOrdersPage((page) => Math.min(ordersPageData.totalPages, page + 1))
                  }
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs disabled:opacity-40"
                >
                  بعدی
                </button>
              </div>
            </nav>
          )}
        </section>
      ) : tab === 'returns' ? (
        <React.Suspense
          fallback={
            <div className="h-64 bg-white border border-slate-200 rounded-2xl animate-pulse" />
          }
        >
          <AdminReturnsSection
            locale={locale}
            showToast={showToast}
            onDataUpdated={() => {
              void Promise.all([loadWarehouseData(), refreshProducts()]);
            }}
          />
        </React.Suspense>
      ) : (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-3 px-4 font-semibold">تاریخ</th>
                  <th className="py-3 px-4 font-semibold">کد / محصول</th>
                  <th className="py-3 px-4 font-semibold">انجام‌دهنده</th>
                  <th className="py-3 px-4 font-semibold">تغییر</th>
                  <th className="py-3 px-4 font-semibold">موجودی جدید</th>
                  <th className="py-3 px-4 font-semibold">توضیحات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-500">
                      هنوز تراکنش انباری ثبت نشده است.
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr key={log.id}>
                      <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatDate(log.createdAt, locale)}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-semibold text-slate-900 text-xs">
                          {log.productTitle}
                        </div>
                        <div className="font-mono text-[11px] text-slate-400">{log.productSku}</div>
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-700">
                        {log.actorName} ({ROLE_LABELS[log.actorRole]})
                      </td>
                      <td
                        className={`py-3 px-4 font-mono text-xs font-bold tabular-nums ${
                          log.delta >= 0 ? 'text-emerald-700' : 'text-red-600'
                        }`}
                      >
                        {log.delta >= 0 ? `+${log.delta}` : log.delta}
                      </td>
                      <td className="py-3 px-4 text-xs font-semibold tabular-nums">
                        {formatNumber(log.newStock, locale)} عدد
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">{log.reason}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Exact Inventory Adjustment Modal */}
      {editingProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-label="تنظیم دقیق موجودی انبار"
        >
          <form
            onSubmit={handleSaveInventoryModal}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-xl"
          >
            <h2 className="text-base font-bold text-slate-900">
              تنظیم موجودی: {editingProduct.title}
            </h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="inv-stock"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  موجودی جدید
                </label>
                <input
                  id="inv-stock"
                  type="number"
                  min={0}
                  required
                  value={editStock}
                  onChange={(e) => setEditStock(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="inv-thresh"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  آستانه هشدار کم‌موجودی
                </label>
                <input
                  id="inv-thresh"
                  type="number"
                  min={1}
                  required
                  value={editThreshold}
                  onChange={(e) => setEditThreshold(Number(e.target.value))}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="inv-loc" className="block text-xs font-semibold text-slate-700 mb-1">
                کد قفسه و راهرو انبار
              </label>
              <input
                id="inv-loc"
                type="text"
                dir="ltr"
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>

            <div>
              <label
                htmlFor="inv-reason"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                علت تغییر / شماره رسید انبار
              </label>
              <input
                id="inv-reason"
                type="text"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="مثلاً: ورود پارت جدید از تامین‌کننده"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingProduct(null)}
                className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={savingId === editingProduct.id}
                className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
              >
                ذخیره تغییرات انبار
              </button>
            </div>
          </form>
        </div>
      )}
    </main>
  );
};

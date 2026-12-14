'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDownToLine,
  Check,
  ExternalLink,
  Link2,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { api } from '../../services/api';
import type {
  LocaleCode,
  Supplier,
  SupplierCatalogProduct,
  SupplierSourceType,
  SupplierSyncRun,
} from '../../shared/types';

type Props = {
  locale: LocaleCode;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
};

type SupplierDraft = {
  syncIntervalMinutes: string;
  priceFactor: string;
  markupPercent: string;
  markupFixed: string;
  stockBuffer: string;
  fallbackStockQuantity: string;
  autoPublishNewProducts: boolean;
  isActive: boolean;
};

const SOURCE_LABELS: Record<SupplierSourceType, string> = {
  website: 'وب‌سایت فروشنده',
  telegram_public: 'کانال عمومی تلگرام',
  manual: 'منبع دستی',
};

function makeDraft(supplier: Supplier): SupplierDraft {
  return {
    syncIntervalMinutes: String(supplier.syncIntervalMinutes),
    priceFactor: String(supplier.priceFactor),
    markupPercent: String(supplier.markupPercent),
    markupFixed: String(supplier.markupFixed),
    stockBuffer: String(supplier.stockBuffer),
    fallbackStockQuantity: String(supplier.fallbackStockQuantity),
    autoPublishNewProducts: supplier.autoPublishNewProducts,
    isActive: supplier.isActive,
  };
}

function money(value: number | null, locale: LocaleCode): string {
  if (value === null || !Number.isFinite(value)) return 'نامشخص';
  const localeName = locale === 'fa' ? 'fa-IR' : locale === 'ar' ? 'ar' : 'en-US';
  return new Intl.NumberFormat(localeName).format(value) + (locale === 'fa' ? ' تومان' : '');
}

function dateTime(value: string | null, locale: LocaleCode): string {
  if (!value) return 'هنوز اجرا نشده';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'نامشخص';
  return new Intl.DateTimeFormat(locale === 'fa' ? 'fa-IR' : locale, {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

function stockLabel(product: SupplierCatalogProduct, locale: LocaleCode): string {
  if (product.stockQuantity !== null) {
    return (
      new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : locale).format(product.stockQuantity) +
      ' عدد'
    );
  }
  if (product.isInStock === true) return 'موجود (تعداد اعلام نشده)';
  if (product.isInStock === false) return 'ناموجود';
  return 'اطلاعات موجودی ندارد';
}

function statusLabel(status: SupplierCatalogProduct['status']): string {
  if (status === 'linked') return 'متصل';
  if (status === 'ignored') return 'نادیده گرفته‌شده';
  return 'در انتظار بررسی';
}

function isSafeExternalHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export const AdminSuppliersSection: React.FC<Props> = ({ locale, showToast }) => {
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [products, setProducts] = useState<SupplierCatalogProduct[]>([]);
  const [runs, setRuns] = useState<SupplierSyncRun[]>([]);
  const [productStatus, setProductStatus] = useState<'pending' | 'linked' | 'ignored'>('pending');
  const [drafts, setDrafts] = useState<Record<number, SupplierDraft>>({});
  const [linkedProductIds, setLinkedProductIds] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [productsLoading, setProductsLoading] = useState(false);
  const [busySupplierId, setBusySupplierId] = useState<number | null>(null);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);
  const [seeding, setSeeding] = useState(false);
  const [adding, setAdding] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSupplier, setNewSupplier] = useState({
    name: '',
    websiteUrl: '',
    sourceType: 'website' as SupplierSourceType,
  });

  const selectedSupplier = useMemo(
    () => suppliers.find((supplier) => supplier.id === selectedId) || suppliers[0] || null,
    [suppliers, selectedId]
  );
  const selectedSupplierId = selectedSupplier?.id ?? null;

  const loadSuppliers = useCallback(async () => {
    const response = await api.getAdminSuppliers();
    setSuppliers(response.suppliers);
    setDrafts((previous) => {
      const next = { ...previous };
      for (const supplier of response.suppliers) {
        if (!next[supplier.id]) next[supplier.id] = makeDraft(supplier);
      }
      return next;
    });
    setSelectedId((previous) => {
      if (previous && response.suppliers.some((supplier) => supplier.id === previous))
        return previous;
      return response.suppliers[0]?.id ?? null;
    });
    return response.suppliers;
  }, []);

  const loadSupplierDetails = useCallback(
    async (supplierId: number, status: 'pending' | 'linked' | 'ignored') => {
      setProductsLoading(true);
      try {
        const [productsResponse, runsResponse] = await Promise.all([
          api.getAdminSupplierProducts(supplierId, { status, page: 1, pageSize: 50 }),
          api.getAdminSupplierRuns(supplierId),
        ]);
        setProducts(productsResponse.products);
        setRuns(runsResponse.runs);
      } catch (error) {
        showToast(
          error instanceof Error ? error.message : 'خطا در دریافت اطلاعات تأمین‌کننده',
          'error'
        );
      } finally {
        setProductsLoading(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await api.getAdminSuppliers();
        if (!active) return;
        setSuppliers(response.suppliers);
        setDrafts((previous) => {
          const next = { ...previous };
          for (const supplier of response.suppliers) {
            if (!next[supplier.id]) next[supplier.id] = makeDraft(supplier);
          }
          return next;
        });
        setSelectedId(response.suppliers[0]?.id ?? null);
      } catch (error) {
        if (active)
          showToast(
            error instanceof Error ? error.message : 'خطا در دریافت تأمین‌کنندگان',
            'error'
          );
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [showToast]);

  useEffect(() => {
    if (selectedSupplierId !== null) void loadSupplierDetails(selectedSupplierId, productStatus);
    else {
      setProducts([]);
      setRuns([]);
    }
  }, [selectedSupplierId, productStatus, loadSupplierDetails]);

  const updateDraft = (supplierId: number, patch: Partial<SupplierDraft>) => {
    setDrafts((previous) => ({
      ...previous,
      [supplierId]: { ...previous[supplierId], ...patch },
    }));
  };

  const handleSeedDefaults = async () => {
    setSeeding(true);
    try {
      const result = await api.seedAdminSuppliers();
      showToast(
        result.added ? 'منابع اولیه اضافه شدند.' : 'منابع اولیه از قبل ثبت شده بودند.',
        'success'
      );
      await loadSuppliers();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'افزودن منابع اولیه ناموفق بود.', 'error');
    } finally {
      setSeeding(false);
    }
  };

  const handleAddSupplier = async (event: React.FormEvent) => {
    event.preventDefault();
    setAdding(true);
    try {
      const result = await api.createAdminSupplier({
        ...newSupplier,
        syncIntervalMinutes: 120,
        priceFactor: 1,
        markupPercent: 10,
        markupFixed: 0,
        stockBuffer: 1,
        fallbackStockQuantity: 1,
      });
      showToast('تأمین‌کننده اضافه شد.', 'success');
      setNewSupplier({ name: '', websiteUrl: '', sourceType: 'website' });
      setShowAddForm(false);
      await loadSuppliers();
      setSelectedId(result.supplier.id);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'ثبت تأمین‌کننده ناموفق بود.', 'error');
    } finally {
      setAdding(false);
    }
  };

  const handleSync = async (supplier: Supplier) => {
    setBusySupplierId(supplier.id);
    try {
      const response = await api.syncAdminSupplier(supplier.id);
      showToast(
        'همگام‌سازی تمام شد: ' +
          response.result.discoveredCount +
          ' کالا شناسایی شد؛ ' +
          response.result.pendingCount +
          ' کالا در صف بررسی قرار گرفت.',
        response.result.errorCount ? 'info' : 'success'
      );
      await loadSuppliers();
      await loadSupplierDetails(supplier.id, productStatus);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'همگام‌سازی ناموفق بود.', 'error');
      await loadSuppliers();
    } finally {
      setBusySupplierId(null);
    }
  };

  const handleSaveSettings = async (supplier: Supplier) => {
    const draft = drafts[supplier.id];
    if (!draft) return;
    try {
      const response = await api.updateAdminSupplier(supplier.id, {
        syncIntervalMinutes: Number(draft.syncIntervalMinutes),
        priceFactor: Number(draft.priceFactor),
        markupPercent: Number(draft.markupPercent),
        markupFixed: Number(draft.markupFixed),
        stockBuffer: Number(draft.stockBuffer),
        fallbackStockQuantity: Number(draft.fallbackStockQuantity),
        autoPublishNewProducts: draft.autoPublishNewProducts,
        isActive: draft.isActive,
      });
      setSuppliers((previous) =>
        previous.map((item) => (item.id === supplier.id ? response.supplier : item))
      );
      setDrafts((previous) => ({ ...previous, [supplier.id]: makeDraft(response.supplier) }));
      showToast('تنظیمات تأمین‌کننده ذخیره شد.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'ذخیره تنظیمات ناموفق بود.', 'error');
    }
  };

  const handleDeleteSupplier = async (supplier: Supplier) => {
    if (
      !window.confirm(
        'تأمین‌کننده «' + supplier.name + '» حذف شود؟ محصولات اصلی فروشگاه حذف نمی‌شوند.'
      )
    ) {
      return;
    }
    try {
      await api.deleteAdminSupplier(supplier.id);
      setDrafts((previous) => {
        const next = { ...previous };
        delete next[supplier.id];
        return next;
      });
      showToast('تأمین‌کننده حذف شد.', 'success');
      await loadSuppliers();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'حذف تأمین‌کننده ناموفق بود.', 'error');
    }
  };

  const handleReviewProduct = async (
    product: SupplierCatalogProduct,
    action: 'create' | 'link' | 'ignore'
  ) => {
    setBusyProductId(product.id);
    try {
      const productId = Number(linkedProductIds[product.id]);
      await api.reviewAdminSupplierProduct(product.id, {
        action,
        ...(action === 'link' ? { productId } : {}),
      });
      showToast(
        action === 'create'
          ? 'محصول به کاتالوگ فروشگاه اضافه شد.'
          : action === 'link'
            ? 'محصول تأمین‌کننده به محصول فروشگاه متصل شد.'
            : 'محصول نادیده گرفته شد.',
        'success'
      );
      if (selectedSupplier) {
        await loadSupplierDetails(selectedSupplier.id, productStatus);
        await loadSuppliers();
      }
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'عملیات روی محصول ناموفق بود.', 'error');
    } finally {
      setBusyProductId(null);
    }
  };

  const handleBulkReview = async (action: 'create' | 'ignore') => {
    if (!selectedSupplier) return;
    const count = selectedSupplier.counts?.pending || 0;
    if (!count) {
      showToast('محصولی در انتظار بررسی نیست.', 'info');
      return;
    }
    const label = action === 'create' ? 'وارد فروشگاه شوند' : 'نادیده گرفته شوند';
    if (!window.confirm(`آیا مطمئنی هر ${count} محصول در انتظار بررسی ${label}؟`)) return;

    setBusySupplierId(selectedSupplier.id);
    try {
      const result = await api.bulkReviewAdminSupplierProducts(selectedSupplier.id, action);
      showToast(
        action === 'create'
          ? `واردسازی گروهی تمام شد: ${result.succeeded} موفق، ${result.failed} ناموفق از ${result.total} محصول.`
          : `${result.succeeded} محصول نادیده گرفته شد.`,
        result.failed ? 'info' : 'success'
      );
      await loadSupplierDetails(selectedSupplier.id, productStatus);
      await loadSuppliers();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'عملیات گروهی ناموفق بود.', 'error');
    } finally {
      setBusySupplierId(null);
    }
  };

  const handleExport = async (supplier: Supplier) => {
    try {
      const { csv } = await api.exportAdminSupplierProducts(supplier.id);
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.download = 'supplier-' + supplier.id + '-catalog.csv';
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'ساخت CSV ناموفق بود.', 'error');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-28 rounded-2xl bg-white border border-slate-200 animate-pulse" />
        <div className="h-56 rounded-2xl bg-white border border-slate-200 animate-pulse" />
      </div>
    );
  }

  return (
    <div className="space-y-5" dir="rtl">
      <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex gap-3">
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-700 flex items-center justify-center">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold text-slate-900">
                تأمین‌کنندگان و همگام‌سازی کاتالوگ
              </h2>
              <p className="text-xs text-slate-500 mt-1 leading-6">
                قیمت و موجودی منابع را دریافت کن؛ سفارش‌گذاری برای عمده‌فروش همچنان دستی می‌ماند.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleSeedDefaults}
              disabled={seeding}
              className="px-3 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 disabled:opacity-50"
            >
              {seeding ? 'در حال افزودن...' : 'افزودن تأمین‌کننده‌های معرفی‌شده'}
            </button>
            <button
              type="button"
              onClick={() => setShowAddForm((value) => !value)}
              className="px-3 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 inline-flex items-center gap-1.5"
            >
              {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              {showAddForm ? 'بستن فرم' : 'تأمین‌کننده جدید'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">تأمین‌کنندگان ثبت‌شده</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">
              {new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : locale).format(suppliers.length)}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">محصولات در انتظار بررسی</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">
              {new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : locale).format(
                suppliers.reduce((sum, item) => sum + (item.counts?.pending || 0), 0)
              )}
            </p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-[11px] text-slate-500">فاصله پیش‌فرض همگام‌سازی</p>
            <p className="text-xl font-extrabold text-slate-900 mt-1">۲ ساعت</p>
          </div>
        </div>

        <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-6 text-amber-900">
          موجودی سایت عمده‌فروش ممکن است فقط «موجود/ناموجود» باشد و بین دو نوبت همگام‌سازی تغییر
          کند. پیش از خرید از تأمین‌کننده، قیمت و موجودی را دوباره بررسی کن.
        </div>

        {showAddForm && (
          <form
            onSubmit={handleAddSupplier}
            className="grid grid-cols-1 md:grid-cols-4 gap-3 pt-2 border-t border-slate-100"
          >
            <input
              required
              value={newSupplier.name}
              onChange={(event) =>
                setNewSupplier((previous) => ({ ...previous, name: event.target.value }))
              }
              placeholder="نام تأمین‌کننده"
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
            <input
              required
              dir="ltr"
              type="url"
              value={newSupplier.websiteUrl}
              onChange={(event) =>
                setNewSupplier((previous) => ({ ...previous, websiteUrl: event.target.value }))
              }
              placeholder="https://example.com"
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm"
            />
            <select
              value={newSupplier.sourceType}
              onChange={(event) =>
                setNewSupplier((previous) => ({
                  ...previous,
                  sourceType: event.target.value as SupplierSourceType,
                }))
              }
              className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm bg-white"
            >
              <option value="website">وب‌سایت</option>
              <option value="telegram_public">کانال عمومی تلگرام</option>
              <option value="manual">دستی / غیرقابل استخراج</option>
            </select>
            <button
              type="submit"
              disabled={adding}
              className="px-4 py-2 rounded-lg bg-emerald-700 text-white text-sm font-bold disabled:opacity-50"
            >
              {adding ? 'در حال ثبت...' : 'ثبت منبع'}
            </button>
          </form>
        )}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,0.9fr)_minmax(0,1.3fr)] gap-5 items-start">
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-slate-100 flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900">فهرست تأمین‌کننده‌ها</h3>
            <span className="text-[11px] text-slate-400">{suppliers.length} منبع</span>
          </div>

          {suppliers.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              هنوز تأمین‌کننده‌ای ثبت نشده است.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {suppliers.map((supplier) => (
                <button
                  key={supplier.id}
                  type="button"
                  onClick={() => setSelectedId(supplier.id)}
                  className={[
                    'w-full text-right p-4 transition-colors',
                    selectedSupplier?.id === supplier.id ? 'bg-blue-50/70' : 'hover:bg-slate-50',
                  ].join(' ')}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {supplier.name}
                        </span>
                        <span
                          className={[
                            'w-2 h-2 rounded-full',
                            supplier.isActive ? 'bg-emerald-500' : 'bg-slate-300',
                          ].join(' ')}
                        />
                      </div>
                      <p className="text-[11px] text-slate-500 mt-1" dir="ltr">
                        {supplier.websiteUrl}
                      </p>
                      <div className="flex flex-wrap gap-2 mt-2 text-[10px] text-slate-500">
                        <span>{SOURCE_LABELS[supplier.sourceType]}</span>
                        <span>·</span>
                        <span>{supplier.syncIntervalMinutes} دقیقه</span>
                        <span>·</span>
                        <span>{supplier.counts?.pending || 0} در انتظار بررسی</span>
                      </div>
                    </div>
                    {supplier.isSyncing && (
                      <RefreshCw className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                    )}
                  </div>
                  {supplier.lastSyncError && (
                    <p className="mt-2 text-[11px] text-rose-700 line-clamp-2">
                      {supplier.lastSyncError}
                    </p>
                  )}
                </button>
              ))}
            </div>
          )}
        </section>

        {selectedSupplier && (
          <section className="space-y-5 min-w-0">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-4">
              <div className="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <h3 className="font-extrabold text-slate-900">{selectedSupplier.name}</h3>
                  <p className="text-[11px] text-slate-500 mt-1" dir="ltr">
                    {selectedSupplier.websiteUrl}
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    آخرین تلاش: {dateTime(selectedSupplier.lastSyncStartedAt, locale)} · آخرین اجرای
                    موفق: {dateTime(selectedSupplier.lastSyncSucceededAt, locale)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={
                      busySupplierId === selectedSupplier.id ||
                      !selectedSupplier.isActive ||
                      selectedSupplier.sourceType === 'manual'
                    }
                    onClick={() => handleSync(selectedSupplier)}
                    className="px-3 py-2 rounded-lg bg-blue-700 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <RefreshCw
                      className={[
                        'w-3.5 h-3.5',
                        busySupplierId === selectedSupplier.id ? 'animate-spin' : '',
                      ].join(' ')}
                    />
                    همگام‌سازی الآن
                  </button>
                  <button
                    type="button"
                    onClick={() => handleExport(selectedSupplier)}
                    className="px-3 py-2 rounded-lg border border-slate-200 text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" /> خروجی CSV
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteSupplier(selectedSupplier)}
                    className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                    title="حذف تأمین‌کننده"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {selectedSupplier.sourceType === 'manual' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 leading-6">
                  این منبع دستی است و قابل همگام‌سازی خودکار نیست. لینک دعوت خصوصی تلگرام را
                  نمی‌توان از پیش‌نمایش عمومی استخراج کرد.
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="text-xs text-slate-600 space-y-1">
                  فاصله همگام‌سازی (دقیقه)
                  <input
                    type="number"
                    min="15"
                    max="1440"
                    value={drafts[selectedSupplier.id]?.syncIntervalMinutes || ''}
                    onChange={(event) =>
                      updateDraft(selectedSupplier.id, { syncIntervalMinutes: event.target.value })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="text-xs text-slate-600 space-y-1">
                  ضریب واحد قیمت
                  <input
                    type="number"
                    step="0.0001"
                    min="0.0001"
                    value={drafts[selectedSupplier.id]?.priceFactor || ''}
                    onChange={(event) =>
                      updateDraft(selectedSupplier.id, { priceFactor: event.target.value })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                  />
                  <span className="block text-[10px] text-slate-400">
                    برای نمونه اگر منبع ریال و سایت تو تومان است، ضریب ۰٫۱ قرار بده.
                  </span>
                </label>
                <label className="text-xs text-slate-600 space-y-1">
                  درصد تعدیل قیمت
                  <input
                    type="number"
                    step="0.01"
                    min="-99"
                    max="1000"
                    value={drafts[selectedSupplier.id]?.markupPercent || ''}
                    onChange={(event) =>
                      updateDraft(selectedSupplier.id, { markupPercent: event.target.value })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                  />
                  <span className="block text-[10px] text-slate-400">
                    مقدار مثبت قیمت را افزایش و مقدار منفی قیمت را کاهش می‌دهد؛ حداقل مجاز ۹۹٪- است.
                  </span>
                </label>
                <label className="text-xs text-slate-600 space-y-1">
                  مبلغ ثابت افزایش قیمت
                  <input
                    type="number"
                    min="0"
                    value={drafts[selectedSupplier.id]?.markupFixed || ''}
                    onChange={(event) =>
                      updateDraft(selectedSupplier.id, { markupFixed: event.target.value })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="text-xs text-slate-600 space-y-1">
                  حاشیه اطمینان موجودی
                  <input
                    type="number"
                    min="0"
                    value={drafts[selectedSupplier.id]?.stockBuffer || ''}
                    onChange={(event) =>
                      updateDraft(selectedSupplier.id, { stockBuffer: event.target.value })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                  />
                </label>
                <label className="text-xs text-slate-600 space-y-1">
                  موجودی محافظه‌کارانه در حالت «موجود»
                  <input
                    type="number"
                    min="1"
                    max="100"
                    value={drafts[selectedSupplier.id]?.fallbackStockQuantity || ''}
                    onChange={(event) =>
                      updateDraft(selectedSupplier.id, {
                        fallbackStockQuantity: event.target.value,
                      })
                    }
                    className="w-full border border-slate-200 rounded-lg px-3 py-2 text-sm text-slate-900"
                  />
                </label>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                <div className="space-y-2 text-xs text-slate-700">
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={drafts[selectedSupplier.id]?.isActive ?? selectedSupplier.isActive}
                      onChange={(event) =>
                        updateDraft(selectedSupplier.id, { isActive: event.target.checked })
                      }
                    />
                    منبع فعال باشد
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={drafts[selectedSupplier.id]?.autoPublishNewProducts ?? false}
                      onChange={(event) =>
                        updateDraft(selectedSupplier.id, {
                          autoPublishNewProducts: event.target.checked,
                        })
                      }
                    />
                    افزودن خودکار محصولات جدید پس از استخراج موفق
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => handleSaveSettings(selectedSupplier)}
                  className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5"
                >
                  <Save className="w-3.5 h-3.5" /> ذخیره تنظیمات
                </button>
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-extrabold text-slate-900 text-sm">محصولات شناسایی‌شده</h3>
                  <p className="text-[11px] text-slate-500 mt-1">
                    محصول جدید تا زمان تأیید تو وارد فروشگاه نمی‌شود.
                  </p>
                </div>
                {productStatus === 'pending' && (selectedSupplier.counts?.pending || 0) > 0 && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={busySupplierId === selectedSupplier.id || productsLoading}
                      onClick={() => handleBulkReview('create')}
                      className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold disabled:opacity-40"
                    >
                      پذیرش همه ({selectedSupplier.counts?.pending || 0})
                    </button>
                    <button
                      type="button"
                      disabled={busySupplierId === selectedSupplier.id || productsLoading}
                      onClick={() => handleBulkReview('ignore')}
                      className="px-3 py-2 rounded-lg border border-slate-300 text-slate-700 text-xs font-bold disabled:opacity-40"
                    >
                      نادیده‌گرفتن همه
                    </button>
                  </div>
                )}
                <select
                  value={productStatus}
                  onChange={(event) => setProductStatus(event.target.value as typeof productStatus)}
                  className="border border-slate-200 rounded-lg px-3 py-2 text-xs bg-white"
                >
                  <option value="pending">در انتظار بررسی</option>
                  <option value="linked">متصل به فروشگاه</option>
                  <option value="ignored">نادیده گرفته‌شده</option>
                </select>
              </div>

              {productsLoading ? (
                <div className="p-6 space-y-3">
                  {Array.from({ length: 4 }).map((_, index) => (
                    <div key={index} className="h-16 rounded-lg bg-slate-100 animate-pulse" />
                  ))}
                </div>
              ) : products.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  محصولی در این وضعیت پیدا نشد. ابتدا تأمین‌کننده را همگام‌سازی کن.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {products.map((product) => (
                    <div key={product.id} className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-slate-900">{product.title}</p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1 mt-1.5 text-[11px] text-slate-500">
                            <span>قیمت خرید: {money(product.supplierPrice, locale)}</span>
                            <span>موجودی: {stockLabel(product, locale)}</span>
                            <span>وضعیت: {statusLabel(product.status)}</span>
                          </div>
                        </div>
                        {isSafeExternalHttpUrl(product.sourceUrl) && (
                          <a
                            href={product.sourceUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-blue-700 text-xs inline-flex items-center gap-1 shrink-0"
                          >
                            منبع <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                      </div>

                      {product.status === 'pending' && (
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            disabled={
                              busyProductId === product.id ||
                              !product.thumbnailUrl ||
                              !product.supplierPrice
                            }
                            onClick={() => handleReviewProduct(product, 'create')}
                            className="px-3 py-2 rounded-lg bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-40"
                          >
                            افزودن به فروشگاه
                          </button>
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              min="1"
                              value={linkedProductIds[product.id] || ''}
                              onChange={(event) =>
                                setLinkedProductIds((previous) => ({
                                  ...previous,
                                  [product.id]: event.target.value,
                                }))
                              }
                              placeholder="شناسه محصول فعلی"
                              className="w-36 border border-slate-200 rounded-lg px-2.5 py-2 text-[11px]"
                            />
                            <button
                              type="button"
                              disabled={
                                busyProductId === product.id || !linkedProductIds[product.id]
                              }
                              onClick={() => handleReviewProduct(product, 'link')}
                              className="px-3 py-2 rounded-lg border border-blue-200 text-blue-700 text-[11px] font-bold disabled:opacity-40 inline-flex items-center gap-1"
                            >
                              <Link2 className="w-3 h-3" /> اتصال
                            </button>
                          </div>
                          <button
                            type="button"
                            disabled={busyProductId === product.id}
                            onClick={() => handleReviewProduct(product, 'ignore')}
                            className="px-3 py-2 rounded-lg border border-slate-200 text-slate-600 text-[11px] font-semibold disabled:opacity-40"
                          >
                            نادیده بگیر
                          </button>
                        </div>
                      )}

                      {product.status === 'pending' && !product.thumbnailUrl && (
                        <p className="text-[10px] text-amber-700 inline-flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> تصویر قابل دریافت نیست؛ این محصول تا
                          اضافه‌شدن تصویر قابل واردکردن نیست.
                        </p>
                      )}
                      {product.status === 'linked' && product.productId && (
                        <p className="text-[11px] text-emerald-700 inline-flex items-center gap-1">
                          <Check className="w-3.5 h-3.5" /> متصل به محصول شماره {product.productId}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-4 border-b border-slate-100 flex items-center gap-2">
                <Settings2 className="w-4 h-4 text-slate-500" />
                <h3 className="font-extrabold text-slate-900 text-sm">تاریخچه همگام‌سازی</h3>
              </div>
              {runs.length === 0 ? (
                <p className="p-5 text-xs text-slate-500">هنوز گزارشی ثبت نشده است.</p>
              ) : (
                <div className="divide-y divide-slate-100">
                  {runs.slice(0, 8).map((run) => (
                    <div
                      key={run.id}
                      className="p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-slate-800">
                          {run.status === 'success'
                            ? 'موفق'
                            : run.status === 'partial'
                              ? 'با خطاهای جزئی'
                              : run.status === 'failed'
                                ? 'ناموفق'
                                : 'در حال اجرا'}
                        </p>
                        <p className="text-[10px] text-slate-500 mt-1">
                          {dateTime(run.started_at, locale)}
                        </p>
                      </div>
                      <div className="text-slate-500 text-[10px]">
                        {run.discovered_count} شناسایی · {run.updated_count} بروزرسانی ·{' '}
                        {run.pending_count} در انتظار · {run.error_count} خطا
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        )}

        {!selectedSupplier && (
          <div className="bg-white border border-slate-200 rounded-2xl p-8 text-center text-sm text-slate-500">
            برای شروع، تأمین‌کننده‌های معرفی‌شده را اضافه کن.
          </div>
        )}
      </div>
    </div>
  );
};

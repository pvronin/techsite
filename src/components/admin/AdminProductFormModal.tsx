'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ArrowUp, ImagePlus, RefreshCw, Trash2, Upload, X } from 'lucide-react';
import { api } from '../../services/api';
import { STUDIO_IMAGES } from '../../shared/admin-constants';
import { generateProductSku } from '../../shared/catalog';
import { formatNumber } from '../../shared/i18n';
import type {
  BrandItem,
  CategoryItem,
  LocaleCode,
  Product,
  SpecOption,
  SpecOptionType,
} from '../../shared/types';
import { isSafeAssetUrl } from '../../shared/validators';
import { optimizeImageFile } from '../../utils/imageOptimize';

export interface ProductModalRequest {
  key: number;
  mode: 'create' | 'edit' | 'duplicate';
  product: Product | null;
}

interface AdminProductFormModalProps {
  request: ProductModalRequest;
  locale: LocaleCode;
  taxonomyCategories: CategoryItem[];
  taxonomyBrands: BrandItem[];
  taxonomySpecs: SpecOption[];
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onClose: () => void;
  onSaved: () => Promise<void>;
}

export const AdminProductFormModal: React.FC<AdminProductFormModalProps> = ({
  request,
  locale,
  taxonomyCategories,
  taxonomyBrands,
  taxonomySpecs,
  showToast,
  onClose,
  onSaved,
}) => {
  const { mode, product } = request;
  const editingProduct = mode === 'edit' ? product : null;
  const activeCats = useMemo(
    () => taxonomyCategories.filter((c) => c.isActive),
    [taxonomyCategories]
  );
  const activeBrands = useMemo(() => taxonomyBrands.filter((b) => b.isActive), [taxonomyBrands]);

  const [autoSku, setAutoSku] = useState(mode !== 'edit');
  const [prodSku, setProdSku] = useState(mode === 'edit' && product ? product.sku : '');
  const [prodTitle, setProdTitle] = useState(() => {
    if (!product) return '';
    return mode === 'duplicate' ? `${product.title} (نسخه جدید)` : product.title;
  });
  const [prodSubtitle, setProdSubtitle] = useState(product?.subtitle || '');
  const [prodDesc, setProdDesc] = useState(product?.description || '');
  const [prodCategory, setProdCategory] = useState(
    product?.category || activeCats[0]?.slug || 'laptop'
  );
  const [prodBrand, setProdBrand] = useState(product?.brand || activeBrands[0]?.name || 'ASUS');
  const [prodPrice, setProdPrice] = useState(product ? String(product.price) : '');
  const [prodDiscountPrice, setProdDiscountPrice] = useState(
    product?.discountPrice ? String(product.discountPrice) : ''
  );
  const [prodStock, setProdStock] = useState(product ? String(product.stock) : '10');
  const [prodThreshold, setProdThreshold] = useState(
    product ? String(product.lowStockThreshold) : '5'
  );
  const [prodLocation, setProdLocation] = useState(product?.warehouseLocation || 'A-01');
  const [prodImages, setProdImages] = useState<string[]>(() => {
    if (product) {
      return product.images?.length >= 2
        ? [...product.images]
        : [product.imageUrl, STUDIO_IMAGES[5].url];
    }
    return [STUDIO_IMAGES[0].url, STUDIO_IMAGES[5].url];
  });
  const [studioPick, setStudioPick] = useState(STUDIO_IMAGES[1].url);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [prodProcessor, setProdProcessor] = useState(product?.specs.processor || '');
  const [prodRam, setProdRam] = useState(product?.specs.ram || '');
  const [prodStorage, setProdStorage] = useState(product?.specs.storage || '');
  const [prodDisplay, setProdDisplay] = useState(product?.specs.display || '');
  const [prodGpu, setProdGpu] = useState(product?.specs.gpu || '');
  const [prodWarranty, setProdWarranty] = useState(
    product ? product.specs.warranty || '' : '۱۸ ماه گارانتی رسمی'
  );
  const [prodFeatured, setProdFeatured] = useState(
    mode === 'edit' && product ? product.isFeatured : false
  );
  const [prodActive, setProdActive] = useState(
    mode === 'edit' && product ? product.isActive : true
  );

  const specsByType = useMemo(() => {
    const map: Record<SpecOptionType, string[]> = {
      processor: [],
      ram: [],
      storage: [],
      display: [],
      gpu: [],
    };
    for (const opt of taxonomySpecs) {
      map[opt.specType].push(opt.value);
    }
    return map;
  }, [taxonomySpecs]);

  const buildSelectOptions = (type: SpecOptionType, currentValue: string) => {
    const base = specsByType[type] || [];
    if (currentValue && !base.includes(currentValue)) {
      return [currentValue, ...base];
    }
    return base;
  };

  useEffect(() => {
    if (!autoSku) return;
    const catObj = taxonomyCategories.find((c) => c.slug === prodCategory);
    const brandObj = taxonomyBrands.find((b) => b.name === prodBrand);
    const computed = generateProductSku({
      categoryPrefix: catObj?.skuPrefix || prodCategory.slice(0, 3),
      brandCode: brandObj?.skuCode || prodBrand.slice(0, 3),
      ram: prodRam,
      storage: prodStorage,
      modelHint: prodTitle,
    });
    setProdSku(computed);
  }, [
    autoSku,
    prodCategory,
    prodBrand,
    prodRam,
    prodStorage,
    prodTitle,
    taxonomyCategories,
    taxonomyBrands,
  ]);

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('حجم تصویر اولیه نباید بیشتر از ۱۰ مگابایت باشد', 'error');
      return;
    }
    setUploadingImage(true);
    try {
      const optimized = await optimizeImageFile(file, { maxDimension: 1600, quality: 0.82 });
      if (optimized.optimizedBytes > 2.5 * 1024 * 1024) {
        showToast('حجم تصویر حتی پس از فشرده‌سازی بیش از ۲.۵ مگابایت است', 'error');
        return;
      }
      const res = await api.uploadProductImage(optimized.dataUrl);
      setProdImages((prev) => (prev.includes(res.url) ? prev : [...prev, res.url]));
      const origKb = Math.max(1, Math.round(optimized.originalBytes / 1024));
      const optKb = Math.max(1, Math.round(optimized.optimizedBytes / 1024));
      showToast(
        optKb < origKb
          ? `تصویر بهینه (${formatNumber(origKb, locale)} ← ${formatNumber(optKb, locale)} کیلوبایت) و آپلود شد`
          : 'تصویر با موفقیت آپلود و به گالری محصول اضافه شد',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در آپلود تصویر', 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddStudioImage = () => {
    if (!studioPick) return;
    setProdImages((prev) => (prev.includes(studioPick) ? prev : [...prev, studioPick]));
  };

  const handleAddCustomImageUrl = () => {
    const clean = customImageUrl.trim();
    if (!isSafeAssetUrl(clean)) {
      showToast('لطفاً یک آدرس معتبر https:// یا /... وارد کنید', 'error');
      return;
    }
    setProdImages((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCustomImageUrl('');
  };

  const handleMakePrimaryImage = (idx: number) => {
    if (idx <= 0 || idx >= prodImages.length) return;
    setProdImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      return [picked, ...next];
    });
  };

  const handleRemoveImage = (idx: number) => {
    setProdImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prodImages.length < 2) {
      showToast('هر محصول باید حداقل ۲ تصویر داشته باشد', 'error');
      return;
    }
    const payload = {
      sku: prodSku,
      title: prodTitle,
      subtitle: prodSubtitle,
      description: prodDesc,
      category: prodCategory,
      brand: prodBrand,
      price: Number(prodPrice),
      discountPrice: prodDiscountPrice ? Number(prodDiscountPrice) : null,
      stock: Number(prodStock),
      lowStockThreshold: Number(prodThreshold),
      warehouseLocation: prodLocation,
      images: prodImages,
      specs: {
        ...(editingProduct?.specs || {}),
        processor: prodProcessor || undefined,
        ram: prodRam || undefined,
        storage: prodStorage || undefined,
        display: prodDisplay || undefined,
        gpu: prodGpu || undefined,
        warranty: prodWarranty || undefined,
      },
      isFeatured: prodFeatured,
      isActive: prodActive,
    };

    setSubmitting(true);
    try {
      if (editingProduct) {
        await api.updateAdminProduct(editingProduct.id, payload);
        showToast('محصول با موفقیت ویرایش شد', 'success');
      } else {
        await api.createAdminProduct(payload);
        showToast('محصول جدید به فروشگاه اضافه شد', 'success');
      }
      onClose();
      await onSaved();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره محصول', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
      role="dialog"
      aria-modal="true"
      aria-label="فرم محصول"
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h2 className="text-lg font-bold text-slate-900">
            {editingProduct ? 'ویرایش محصول' : 'افزودن محصول جدید'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 text-slate-400 hover:text-slate-700"
            aria-label="بستن فرم محصول"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSaveProduct} className="space-y-5">
          {/* Category, Brand, & Auto-Generated SKU */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="prod-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                دسته‌بندی (از لیست استاندارد)
              </label>
              <select
                id="prod-cat"
                value={prodCategory}
                onChange={(e) => setProdCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {taxonomyCategories
                  .filter((c) => c.isActive || c.slug === prodCategory)
                  .map((c) => (
                    <option key={c.slug} value={c.slug}>
                      {c.name} ({c.skuPrefix})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="prod-brand"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                برند (از لیست استاندارد)
              </label>
              <select
                id="prod-brand"
                required
                value={prodBrand}
                onChange={(e) => setProdBrand(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                {taxonomyBrands
                  .filter((b) => b.isActive || b.name === prodBrand)
                  .map((b) => (
                    <option key={b.slug} value={b.name}>
                      {b.name} ({b.skuCode})
                    </option>
                  ))}
              </select>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="prod-sku" className="block text-xs font-semibold text-slate-700">
                  کد کالا (SKU)
                </label>
                <label className="inline-flex items-center gap-1 text-[11px] text-blue-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoSku}
                    onChange={(e) => setAutoSku(e.target.checked)}
                    className="w-3.5 h-3.5 accent-blue-700"
                  />
                  <span>ساخت خودکار</span>
                </label>
              </div>
              <div className="flex gap-1.5">
                <input
                  id="prod-sku"
                  type="text"
                  required
                  dir="ltr"
                  readOnly={autoSku}
                  value={prodSku}
                  onChange={(e) => setProdSku(e.target.value.toUpperCase())}
                  placeholder="LAP-ASU-16G-1TB"
                  className={`w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono ${
                    autoSku ? 'bg-slate-50 text-slate-700' : 'bg-white'
                  }`}
                />
                {!autoSku && (
                  <button
                    type="button"
                    onClick={() => setAutoSku(true)}
                    title="ساخت خودکار از مشخصات"
                    className="px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="prod-title"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                عنوان محصول
              </label>
              <input
                id="prod-title"
                type="text"
                required
                value={prodTitle}
                onChange={(e) => setProdTitle(e.target.value)}
                placeholder="مثلاً: لپ‌تاپ ایسوس Vivobook Pro 15"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
            <div>
              <label htmlFor="prod-sub" className="block text-xs font-semibold text-slate-700 mb-1">
                زیرعنوان کوتاه
              </label>
              <input
                id="prod-sub"
                type="text"
                value={prodSubtitle}
                onChange={(e) => setProdSubtitle(e.target.value)}
                placeholder="خلاصه کلیدی‌ترین ویژگی‌ها"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          {/* Standardized Hardware Specs Selectors */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">
                مشخصات فنی استاندارد (برای دقت فیلترها و ساخت خودکار SKU)
              </span>
              <span className="text-[11px] text-slate-500">
                موارد جدید از تب «دسته، برند و ویژگی‌ها» قابل افزودن است
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs text-slate-600 mb-1">پردازنده (CPU)</label>
                <select
                  value={prodProcessor}
                  onChange={(e) => setProdProcessor(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">انتخاب نشده</option>
                  {buildSelectOptions('processor', prodProcessor).map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">حافظه رم (RAM)</label>
                <select
                  value={prodRam}
                  onChange={(e) => setProdRam(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">انتخاب نشده</option>
                  {buildSelectOptions('ram', prodRam).map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">حافظه داخلی</label>
                <select
                  value={prodStorage}
                  onChange={(e) => setProdStorage(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">انتخاب نشده</option>
                  {buildSelectOptions('storage', prodStorage).map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">نمایشگر</label>
                <select
                  value={prodDisplay}
                  onChange={(e) => setProdDisplay(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">انتخاب نشده</option>
                  {buildSelectOptions('display', prodDisplay).map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">گرافیک (GPU)</label>
                <select
                  value={prodGpu}
                  onChange={(e) => setProdGpu(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  <option value="">انتخاب نشده</option>
                  {buildSelectOptions('gpu', prodGpu).map((val) => (
                    <option key={val} value={val}>
                      {val}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs text-slate-600 mb-1">گارانتی</label>
                <input
                  type="text"
                  value={prodWarranty}
                  onChange={(e) => setProdWarranty(e.target.value)}
                  className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                />
              </div>
            </div>
          </div>

          {/* Price, Stock, Threshold, Shelf Code */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                قیمت (تومان)
              </label>
              <input
                type="number"
                min={1000}
                required
                value={prodPrice}
                onChange={(e) => setProdPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                قیمت با تخفیف
              </label>
              <input
                type="number"
                min={0}
                value={prodDiscountPrice}
                onChange={(e) => setProdDiscountPrice(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">موجودی</label>
              <input
                type="number"
                min={0}
                required
                value={prodStock}
                onChange={(e) => setProdStock(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                آستانه هشدار
              </label>
              <input
                type="number"
                min={0}
                required
                value={prodThreshold}
                onChange={(e) => setProdThreshold(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                کد قفسه انبار
              </label>
              <input
                type="text"
                dir="ltr"
                value={prodLocation}
                onChange={(e) => setProdLocation(e.target.value)}
                placeholder="A-01"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
              />
            </div>
          </div>

          {/* Multi-Image Manager (>= 2 images required, supports File Upload + Studio Presets + URL) */}
          <div className="border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900">
                  گالری تصاویر محصول ({formatNumber(prodImages.length, locale)} تصویر انتخاب‌شده)
                </div>
                <p className="text-[11px] text-slate-500">
                  حداقل ۲ تصویر الزامی است (تصویر اول: تصویر اصلی · تصویر دوم: نمای هاور و گالری)
                </p>
              </div>
              <label className="px-3 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer inline-flex items-center gap-1.5">
                <Upload className="w-3.5 h-3.5" />
                <span>{uploadingImage ? 'در حال آپلود...' : 'آپلود عکس از سیستم'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploadingImage}
                  onChange={handleUploadFile}
                  className="hidden"
                />
              </label>
            </div>

            {/* Image Previews */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {prodImages.map((imgUrl, idx) => (
                <div
                  key={`${imgUrl}-${idx}`}
                  className={`border rounded-lg overflow-hidden bg-slate-50 ${
                    idx === 0 ? 'border-blue-600 ring-1 ring-blue-600/30' : 'border-slate-200'
                  }`}
                >
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img
                      src={imgUrl}
                      alt={`تصویر ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-1.5 flex items-center justify-between gap-1 text-[11px]">
                    <span className="font-semibold text-slate-700 truncate">
                      {idx === 0 ? 'اصلی' : `نمای ${idx + 1}`}
                    </span>
                    <div className="flex items-center gap-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => handleMakePrimaryImage(idx)}
                          title="انتخاب به‌عنوان تصویر اصلی"
                          className="p-1 text-slate-500 hover:text-blue-700"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleRemoveImage(idx)}
                        title="حذف تصویر"
                        className="p-1 text-slate-400 hover:text-red-600"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Add from Studio Presets or Custom URL */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div className="flex gap-1.5">
                <select
                  aria-label="تصاویر آماده استودیو"
                  value={studioPick}
                  onChange={(e) => setStudioPick(e.target.value)}
                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                >
                  {STUDIO_IMAGES.map((img) => (
                    <option key={img.url} value={img.url}>
                      {img.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddStudioImage}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>افزودن آماده</span>
                </button>
              </div>

              <div className="flex gap-1.5">
                <input
                  type="url"
                  dir="ltr"
                  value={customImageUrl}
                  onChange={(e) => setCustomImageUrl(e.target.value)}
                  placeholder="https://... لینک مستقیم عکس"
                  className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                />
                <button
                  type="button"
                  onClick={handleAddCustomImageUrl}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                >
                  افزودن لینک
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">توضیحات کامل</label>
            <textarea
              rows={3}
              value={prodDesc}
              onChange={(e) => setProdDesc(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex flex-wrap gap-6">
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={prodFeatured}
                onChange={(e) => setProdFeatured(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
              <span>نمایش در محصولات ویژه صفحه اصلی</span>
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
              <input
                type="checkbox"
                checked={prodActive}
                onChange={(e) => setProdActive(e.target.checked)}
                className="w-4 h-4 accent-blue-700"
              />
              <span>فعال در فروشگاه</span>
            </label>
          </div>

          <div className="flex gap-2 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
            >
              انصراف
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting
                ? 'در حال ذخیره...'
                : editingProduct
                  ? 'ذخیره تغییرات محصول'
                  : 'ثبت محصول جدید'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

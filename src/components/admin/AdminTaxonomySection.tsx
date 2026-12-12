'use client';

import React from 'react';
import { Trash2, X } from 'lucide-react';
import { api } from '../../services/api';
import { SPEC_TYPE_LABELS } from '../../shared/admin-constants';
import type {
  BrandItem,
  CategoryItem,
  SpecOption,
  SpecOptionType,
} from '../../shared/types';

interface AdminTaxonomySectionProps {
  taxonomyCategories: CategoryItem[];
  taxonomyBrands: BrandItem[];
  taxonomySpecs: SpecOption[];
  catSlug: string;
  setCatSlug: (value: string) => void;
  catName: string;
  setCatName: (value: string) => void;
  catPrefix: string;
  setCatPrefix: (value: string) => void;
  catDesc: string;
  setCatDesc: (value: string) => void;
  brandName: string;
  setBrandName: (value: string) => void;
  brandSkuCode: string;
  setBrandSkuCode: (value: string) => void;
  specType: SpecOptionType;
  setSpecType: (value: SpecOptionType) => void;
  specValue: string;
  setSpecValue: (value: string) => void;
  handleCreateCategory: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  handleCreateBrand: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  handleCreateSpecOption: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  fetchOverviewAndTaxonomy: () => Promise<void>;
  refreshProducts: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const AdminTaxonomySection: React.FC<AdminTaxonomySectionProps> = ({
  taxonomyCategories,
  taxonomyBrands,
  taxonomySpecs,
  catSlug,
  setCatSlug,
  catName,
  setCatName,
  catPrefix,
  setCatPrefix,
  catDesc,
  setCatDesc,
  brandName,
  setBrandName,
  brandSkuCode,
  setBrandSkuCode,
  specType,
  setSpecType,
  specValue,
  setSpecValue,
  handleCreateCategory,
  handleCreateBrand,
  handleCreateSpecOption,
  fetchOverviewAndTaxonomy,
  refreshProducts,
  showToast,
}) => (
  <div className="space-y-6">
                {/* Categories Management */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">مدیریت دسته‌بندی‌ها</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      دسته‌بندی‌های تعریف‌شده هم در مسیر URL فروشگاه (/category/slug) و هم در فرم ساخت محصول و SKU خودکار استفاده می‌شوند.
                    </p>
                  </div>
  
                  <form onSubmit={handleCreateCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-3">
                      <label htmlFor="tax-cat-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        نام فارسی دسته
                      </label>
                      <input
                        id="tax-cat-name"
                        type="text"
                        required
                        value={catName}
                        onChange={(e) => setCatName(e.target.value)}
                        placeholder="مثلاً: تبلت"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label htmlFor="tax-cat-slug" className="block text-xs font-semibold text-slate-700 mb-1">
                        اسلاگ URL (انگلیسی)
                      </label>
                      <input
                        id="tax-cat-slug"
                        type="text"
                        required
                        dir="ltr"
                        value={catSlug}
                        onChange={(e) => setCatSlug(e.target.value)}
                        placeholder="tablet"
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label htmlFor="tax-cat-prefix" className="block text-xs font-semibold text-slate-700 mb-1">
                        پیشوند SKU
                      </label>
                      <input
                        id="tax-cat-prefix"
                        type="text"
                        required
                        dir="ltr"
                        value={catPrefix}
                        onChange={(e) => setCatPrefix(e.target.value.toUpperCase())}
                        placeholder="TAB"
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-4 flex gap-2">
                      <input
                        type="text"
                        value={catDesc}
                        onChange={(e) => setCatDesc(e.target.value)}
                        placeholder="توضیح کوتاه سئو (اختیاری)"
                        className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                      <button
                        type="submit"
                        className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 whitespace-nowrap"
                      >
                        افزودن دسته
                      </button>
                    </div>
                  </form>
  
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                    {taxonomyCategories.map((c) => (
                      <div key={c.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div className="space-y-0.5">
                          <div className="font-bold text-slate-900">
                            {c.name}{' '}
                            <span className="font-mono text-slate-500">(/category/{c.slug} · {c.skuPrefix})</span>
                          </div>
                          {c.description && <p className="text-slate-500">{c.description}</p>}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.toggleAdminCategory(c.id, !c.isActive);
                              await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
                            }}
                            className={`px-2.5 py-1 rounded-md border ${
                              c.isActive
                                ? 'border-emerald-200 text-emerald-700 bg-emerald-50'
                                : 'border-slate-200 text-slate-500'
                            }`}
                          >
                            {c.isActive ? 'فعال' : 'غیرفعال'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteAdminCategory(c.id);
                              await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
                              showToast('دسته‌بندی حذف شد', 'info');
                            }}
                            className="p-1 text-red-600 hover:bg-red-50 rounded"
                            aria-label={`حذف دسته ${c.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
  
                {/* Brands Management */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">لیست برندهای مجاز</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      جلوگیری از تایپ نادرست نام برندها در فیلترهای فروشگاه و تولید یکنواخت کد SKU
                    </p>
                  </div>
  
                  <form onSubmit={handleCreateBrand} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-5">
                      <label htmlFor="tax-brand-name" className="block text-xs font-semibold text-slate-700 mb-1">
                        نام استاندارد برند
                      </label>
                      <input
                        id="tax-brand-name"
                        type="text"
                        required
                        dir="ltr"
                        value={brandName}
                        onChange={(e) => setBrandName(e.target.value)}
                        placeholder="HP / MSI / Logitech"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label htmlFor="tax-brand-code" className="block text-xs font-semibold text-slate-700 mb-1">
                        کد کوتاه برند در SKU
                      </label>
                      <input
                        id="tax-brand-code"
                        type="text"
                        required
                        dir="ltr"
                        value={brandSkuCode}
                        onChange={(e) => setBrandSkuCode(e.target.value.toUpperCase())}
                        placeholder="MSI"
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        className="w-full px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                      >
                        افزودن برند
                      </button>
                    </div>
                  </form>
  
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {taxonomyBrands.map((b) => (
                      <div
                        key={b.id}
                        className="border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
                      >
                        <div>
                          <span className="font-bold text-slate-900">{b.name}</span>
                          <span className="text-slate-400 font-mono mr-2">({b.skuCode})</span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.toggleAdminBrand(b.id, !b.isActive);
                              await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
                            }}
                            className={`px-2 py-0.5 rounded text-[11px] ${
                              b.isActive ? 'text-emerald-700 bg-emerald-50' : 'text-slate-400 bg-slate-100'
                            }`}
                          >
                            {b.isActive ? 'فعال' : 'مخفی'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteAdminBrand(b.id);
                              await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
                            }}
                            className="p-1 text-red-600 hover:bg-red-50 rounded"
                            aria-label={`حذف برند ${b.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
  
                {/* Standardized Spec Options */}
                <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                  <div>
                    <h2 className="text-base font-bold text-slate-900">مقادیر استاندارد مشخصات فنی</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      انتخاب رم، حافظه، پردازنده و نمایشگر از لیست استاندارد برای فیلترینگ بدون خطا در فروشگاه
                    </p>
                  </div>
  
                  <form onSubmit={handleCreateSpecOption} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                    <div className="sm:col-span-4">
                      <label htmlFor="tax-spec-type" className="block text-xs font-semibold text-slate-700 mb-1">
                        نوع مشخصه
                      </label>
                      <select
                        id="tax-spec-type"
                        value={specType}
                        onChange={(e) => setSpecType(e.target.value as SpecOptionType)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        {(Object.keys(SPEC_TYPE_LABELS) as SpecOptionType[]).map((k) => (
                          <option key={k} value={k}>
                            {SPEC_TYPE_LABELS[k]}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="sm:col-span-5">
                      <label htmlFor="tax-spec-value" className="block text-xs font-semibold text-slate-700 mb-1">
                        مقدار استاندارد
                      </label>
                      <input
                        id="tax-spec-value"
                        type="text"
                        required
                        dir="ltr"
                        value={specValue}
                        onChange={(e) => setSpecValue(e.target.value)}
                        placeholder="مثلاً: 48GB یا 4TB SSD"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <button
                        type="submit"
                        className="w-full px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                      >
                        افزودن مقدار
                      </button>
                    </div>
                  </form>
  
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(Object.keys(SPEC_TYPE_LABELS) as SpecOptionType[]).map((tKey) => {
                      const opts = taxonomySpecs.filter((s) => s.specType === tKey);
                      return (
                        <div key={tKey} className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                          <h3 className="text-xs font-bold text-slate-900">{SPEC_TYPE_LABELS[tKey]}</h3>
                          <div className="divide-y divide-slate-100">
                            {opts.map((opt) => (
                              <div
                                key={opt.id}
                                className="py-1.5 flex items-center justify-between text-xs"
                              >
                                <span dir="ltr" className="font-mono text-slate-700">
                                  {opt.value}
                                </span>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    await api.deleteAdminSpecOption(opt.id);
                                    await fetchOverviewAndTaxonomy();
                                  }}
                                  className="text-slate-400 hover:text-red-600 p-1"
                                  aria-label={`حذف ${opt.value}`}
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
);

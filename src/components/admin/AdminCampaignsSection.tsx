'use client';

import React from 'react';
import { Flame, Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { formatDate, formatNumber, formatPrice } from '../../shared/i18n';
import type { FlashCampaign, LocaleCode, Product } from '../../shared/types';
import { CountdownTimer } from '../CountdownTimer';

interface CampaignSelection {
  selected: boolean;
  flashPrice: string;
}

interface AdminCampaignsSectionProps {
  campaigns: FlashCampaign[];
  campaignCatalog: Product[];
  products: Product[];
  campSelection: Record<number, CampaignSelection>;
  campTitle: string;
  setCampTitle: (value: string) => void;
  campDesc: string;
  setCampDesc: (value: string) => void;
  campStartsAt: string;
  setCampStartsAt: (value: string) => void;
  campEndsAt: string;
  setCampEndsAt: (value: string) => void;
  campActive: boolean;
  setCampActive: (value: boolean) => void;
  handleCreateCampaign: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  toggleCampaignProduct: (product: Product) => void;
  setCampaignItemFlashPrice: (productId: number, value: string) => void;
  setCampaignItemDiscountPct: (product: Product, pctValue: string) => void;
  fetchCampaignsSection: () => Promise<void>;
  refreshProducts: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  locale: LocaleCode;
}

export const AdminCampaignsSection: React.FC<AdminCampaignsSectionProps> = ({
  campaigns,
  campaignCatalog,
  products,
  campSelection,
  campTitle,
  setCampTitle,
  campDesc,
  setCampDesc,
  campStartsAt,
  setCampStartsAt,
  campEndsAt,
  setCampEndsAt,
  campActive,
  setCampActive,
  handleCreateCampaign,
  toggleCampaignProduct,
  setCampaignItemFlashPrice,
  setCampaignItemDiscountPct,
  fetchCampaignsSection,
  refreshProducts,
  showToast,
  locale,
}) => (
  <div className="space-y-6">
                <form
                  onSubmit={handleCreateCampaign}
                  className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
                >
                  <div>
                    <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                      <Flame className="w-4 h-4 text-red-600" />
                      <span>ایجاد جشنواره تخفیف گروهی زمان‌دار</span>
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      چند محصول را هم‌زمان زیر یک تایمر شمارش معکوس قرار دهید و برای هر کالا قیمت یا درصد تخفیف دلخواه تعیین کنید.
                    </p>
                  </div>
  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label htmlFor="camp-title" className="block text-xs font-semibold text-slate-700 mb-1">
                        عنوان جشنواره
                      </label>
                      <input
                        id="camp-title"
                        type="text"
                        required
                        value={campTitle}
                        onChange={(e) => setCampTitle(e.target.value)}
                        placeholder="مثلاً: فروش ویژه پایان هفته سخت‌افزار"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="camp-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                        توضیح کوتاه جشنواره
                      </label>
                      <input
                        id="camp-desc"
                        type="text"
                        value={campDesc}
                        onChange={(e) => setCampDesc(e.target.value)}
                        placeholder="توضیح نمایش‌داده‌شده در بنر صفحه تخفیف‌ها"
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                    <div>
                      <label htmlFor="camp-start" className="block text-xs font-semibold text-slate-700 mb-1">
                        شروع جشنواره
                      </label>
                      <input
                        id="camp-start"
                        type="datetime-local"
                        required
                        dir="ltr"
                        value={campStartsAt}
                        onChange={(e) => setCampStartsAt(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                      />
                    </div>
                    <div>
                      <label htmlFor="camp-end" className="block text-xs font-semibold text-slate-700 mb-1">
                        پایان جشنواره (تایمر)
                      </label>
                      <input
                        id="camp-end"
                        type="datetime-local"
                        required
                        dir="ltr"
                        value={campEndsAt}
                        onChange={(e) => setCampEndsAt(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 py-2 text-xs font-medium cursor-pointer">
                      <input
                        type="checkbox"
                        checked={campActive}
                        onChange={(e) => setCampActive(e.target.checked)}
                        className="w-4 h-4 accent-red-600"
                      />
                      <span>انتشار فوری جشنواره در صفحه اصلی و /deals</span>
                    </label>
                  </div>
  
                  <div className="space-y-2">
                    <div className="text-xs font-bold text-slate-900">
                      انتخاب گروهی محصولات و قیمت تخفیف‌خورده ({formatNumber(Object.values(campSelection).filter((x) => x.selected).length, locale)} کالا انتخاب شده)
                    </div>
                    <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
                      {(campaignCatalog.length > 0 ? campaignCatalog : products)
                        .filter((p) => p.isActive)
                        .map((p) => {
                          const sel = campSelection[p.id];
                          const isSelected = Boolean(sel?.selected);
                          const flashVal = Number(sel?.flashPrice || 0);
                          const pctVal =
                            isSelected && flashVal > 0 && flashVal < p.price
                              ? Math.round(((p.price - flashVal) / p.price) * 100)
                              : 0;
  
                          return (
                            <div
                              key={p.id}
                              className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                                isSelected ? 'bg-red-50/40' : ''
                              }`}
                            >
                              <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={isSelected}
                                  onChange={() => toggleCampaignProduct(p)}
                                  className="w-4 h-4 accent-red-600 shrink-0"
                                />
                                <div className="min-w-0">
                                  <div className="font-bold text-slate-900 truncate">{p.title}</div>
                                  <div className="text-[11px] text-slate-500 tabular-nums">
                                    قیمت پایه: {formatPrice(p.price, locale)}
                                  </div>
                                </div>
                              </label>
  
                              {isSelected && (
                                <div className="flex items-center gap-2 shrink-0">
                                  <div className="w-20">
                                    <label className="sr-only">درصد تخفیف</label>
                                    <input
                                      type="number"
                                      min={1}
                                      max={90}
                                      value={pctVal || ''}
                                      onChange={(e) => setCampaignItemDiscountPct(p, e.target.value)}
                                      placeholder="٪"
                                      className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums"
                                    />
                                  </div>
                                  <span className="text-slate-400">٪</span>
                                  <div className="w-36">
                                    <label className="sr-only">قیمت ویژه (تومان)</label>
                                    <input
                                      type="number"
                                      min={1000}
                                      max={p.price - 1}
                                      required={isSelected}
                                      value={sel?.flashPrice ?? ''}
                                      onChange={(e) => setCampaignItemFlashPrice(p.id, e.target.value)}
                                      placeholder="قیمت جشنواره"
                                      className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums font-bold"
                                    />
                                  </div>
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  </div>
  
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
                  >
                    ثبت و شروع جشنواره تخفیف
                  </button>
                </form>
  
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200">
                    <h2 className="text-base font-bold text-slate-900">جشنواره‌های تعریف‌شده</h2>
                  </div>
                  {campaigns.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-500">
                      هنوز جشنواره تخفیف گروهی ثبت نشده است.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {campaigns.map((camp) => (
                        <div key={camp.id} className="p-5 space-y-3">
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-bold text-sm text-slate-900">{camp.title}</span>
                                <CountdownTimer endsAt={camp.endsAt} locale={locale} compact />
                              </div>
                              {camp.description && (
                                <p className="text-xs text-slate-500">{camp.description}</p>
                              )}
                              <p className="text-[11px] text-slate-400">
                                {formatNumber(camp.items.length, locale)} محصول در جشنواره · پایان:{' '}
                                {formatDate(camp.endsAt, locale)}
                              </p>
                            </div>
  
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.toggleAdminCampaign(camp.id, !camp.isActive);
                                  await Promise.all([fetchCampaignsSection(), refreshProducts()]);
                                }}
                                className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                                  camp.isActive
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                    : 'border-slate-200 text-slate-500'
                                }`}
                              >
                                {camp.isActive ? 'فعال' : 'غیرفعال'}
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.deleteAdminCampaign(camp.id);
                                  await Promise.all([fetchCampaignsSection(), refreshProducts()]);
                                  showToast('جشنواره تخفیف حذف شد', 'info');
                                }}
                                className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                aria-label={`حذف جشنواره ${camp.title}`}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
  
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                            {camp.items.map((item) => (
                              <div
                                key={`${camp.id}-${item.productId}`}
                                className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                              >
                                <span className="font-medium text-slate-800 truncate max-w-[60%]">
                                  {item.productTitle || `#${item.productId}`}
                                </span>
                                <div className="text-left tabular-nums">
                                  <span className="font-bold text-red-600">
                                    {formatPrice(item.flashPrice, locale)}
                                  </span>
                                  {item.originalPrice && (
                                    <span className="block text-[10px] text-slate-400 line-through">
                                      {formatPrice(item.originalPrice, locale)}
                                    </span>
                                  )}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
);

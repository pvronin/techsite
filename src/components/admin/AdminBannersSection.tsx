'use client';

import React from 'react';
import { Edit3, Trash2, Upload } from 'lucide-react';
import { api } from '../../services/api';
import { HERO_BANNER_PRESETS } from '../../shared/admin-constants';
import { formatNumber } from '../../shared/i18n';
import type { HeroBanner, LocaleCode } from '../../shared/types';

interface AdminBannersSectionProps {
  adminBanners: HeroBanner[];
  bannersLoading: boolean;
  editingBanner: HeroBanner | null;
  bannerTitle: string;
  setBannerTitle: (value: string) => void;
  bannerKicker: string;
  setBannerKicker: (value: string) => void;
  bannerSubtitle: string;
  setBannerSubtitle: (value: string) => void;
  bannerCtaLabel: string;
  setBannerCtaLabel: (value: string) => void;
  bannerCtaPath: string;
  setBannerCtaPath: (value: string) => void;
  bannerImageUrl: string;
  setBannerImageUrl: (value: string) => void;
  bannerSortOrder: string;
  setBannerSortOrder: (value: string) => void;
  bannerActive: boolean;
  setBannerActive: (value: boolean) => void;
  bannerUploading: boolean;
  handleSaveBanner: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  resetBannerForm: () => void;
  handleEditBanner: (banner: HeroBanner) => void;
  handleUploadBannerImage: (event: React.ChangeEvent<HTMLInputElement>) => Promise<void>;
  fetchBannersSection: () => Promise<void>;
  refreshBanners: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  locale: LocaleCode;
}

export const AdminBannersSection: React.FC<AdminBannersSectionProps> = ({
  adminBanners,
  bannersLoading,
  editingBanner,
  bannerTitle,
  setBannerTitle,
  bannerKicker,
  setBannerKicker,
  bannerSubtitle,
  setBannerSubtitle,
  bannerCtaLabel,
  setBannerCtaLabel,
  bannerCtaPath,
  setBannerCtaPath,
  bannerImageUrl,
  setBannerImageUrl,
  bannerSortOrder,
  setBannerSortOrder,
  bannerActive,
  setBannerActive,
  bannerUploading,
  handleSaveBanner,
  resetBannerForm,
  handleEditBanner,
  handleUploadBannerImage,
  fetchBannersSection,
  refreshBanners,
  showToast,
  locale,
}) => (
  <div className="space-y-6">
                <form
                  onSubmit={handleSaveBanner}
                  className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        {editingBanner ? 'ویرایش بنر اسلایدر' : 'افزودن بنر جدید به اسلایدر صفحه اصلی'}
                      </h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        تصاویر عریض ۱۶:۹ آپلودی به‌صورت خودکار بهینه‌سازی می‌شوند و مستقیم در اسلایدر بالای صفحه اصلی نمایش داده خواهند شد.
                      </p>
                    </div>
                    {editingBanner && (
                      <button
                        type="button"
                        onClick={resetBannerForm}
                        className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        انصراف از ویرایش
                      </button>
                    )}
                  </div>
  
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label htmlFor="bn-title" className="block text-xs font-semibold text-slate-700 mb-1">
                        عنوان اصلی بنر
                      </label>
                      <input
                        id="bn-title"
                        type="text"
                        required
                        value={bannerTitle}
                        onChange={(e) => setBannerTitle(e.target.value)}
                        placeholder="مثلاً: جشنواره فروش ویژه پرچمداران و تجهیزات استودیویی"
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="bn-kicker" className="block text-xs font-semibold text-slate-700 mb-1">
                        برچسب بالای تیتر (Kicker)
                      </label>
                      <input
                        id="bn-kicker"
                        type="text"
                        value={bannerKicker}
                        onChange={(e) => setBannerKicker(e.target.value)}
                        placeholder="کمپین فصلی آواتک · تخفیف ویژه"
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
  
                  <div>
                    <label htmlFor="bn-subtitle" className="block text-xs font-semibold text-slate-700 mb-1">
                      توضیح کوتاه بنر
                    </label>
                    <input
                      id="bn-subtitle"
                      type="text"
                      value={bannerSubtitle}
                      onChange={(e) => setBannerSubtitle(e.target.value)}
                      placeholder="تخفیف‌های شگفت‌انگیز محدود همراه با ضمانت اصالت و ارسال سریع"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div>
                      <label htmlFor="bn-cta-label" className="block text-xs font-semibold text-slate-700 mb-1">
                        متن دکمه اقدام (CTA)
                      </label>
                      <input
                        id="bn-cta-label"
                        type="text"
                        value={bannerCtaLabel}
                        onChange={(e) => setBannerCtaLabel(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="bn-cta-path" className="block text-xs font-semibold text-slate-700 mb-1">
                        مسیر مقصد لینک
                      </label>
                      <select
                        id="bn-cta-path"
                        value={bannerCtaPath}
                        onChange={(e) => setBannerCtaPath(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="/deals">تخفیف‌های ویژه (/deals)</option>
                        <option value="/shop">همه محصولات فروشگاه (/shop)</option>
                        <option value="/category/laptop">لپ‌تاپ‌ها (/category/laptop)</option>
                        <option value="/category/mobile">موبایل‌ها (/category/mobile)</option>
                        <option value="/category/accessory">لوازم جانبی (/category/accessory)</option>
                        <option value="/compare">مقایسه محصولات (/compare)</option>
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3 items-end">
                      <div>
                        <label htmlFor="bn-sort" className="block text-xs font-semibold text-slate-700 mb-1">
                          ترتیب نمایش
                        </label>
                        <input
                          id="bn-sort"
                          type="number"
                          min={0}
                          value={bannerSortOrder}
                          onChange={(e) => setBannerSortOrder(e.target.value)}
                          className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg tabular-nums"
                        />
                      </div>
                      <label className="inline-flex items-center gap-2 pb-2 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={bannerActive}
                          onChange={(e) => setBannerActive(e.target.checked)}
                          className="w-4 h-4 accent-blue-700"
                        />
                        <span>فعال</span>
                      </label>
                    </div>
                  </div>
  
                  <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-900">تصویر پس‌زمینه بنر</span>
                      <label className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer inline-flex items-center gap-1.5">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{bannerUploading ? 'در حال بهینه‌سازی...' : 'آپلود و بهینه‌سازی تصویر'}</span>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={bannerUploading}
                          onChange={handleUploadBannerImage}
                          className="hidden"
                        />
                      </label>
                    </div>
  
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                      <div className="md:col-span-5 aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                        <img
                          src={bannerImageUrl}
                          alt="پیش‌نمایش بنر"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="md:col-span-7 space-y-2.5">
                        <div>
                          <label htmlFor="bn-preset" className="block text-[11px] font-semibold text-slate-600 mb-1">
                            انتخاب از تصاویر آماده استودیو
                          </label>
                          <select
                            id="bn-preset"
                            value={
                              HERO_BANNER_PRESETS.some((x) => x.url === bannerImageUrl)
                                ? bannerImageUrl
                                : ''
                            }
                            onChange={(e) => {
                              if (e.target.value) setBannerImageUrl(e.target.value);
                            }}
                            className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                          >
                            <option value="">آدرس سفارشی / آپلودشده</option>
                            {HERO_BANNER_PRESETS.map((p) => (
                              <option key={p.url} value={p.url}>
                                {p.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label htmlFor="bn-img-url" className="block text-[11px] font-semibold text-slate-600 mb-1">
                            آدرس مستقیم تصویر
                          </label>
                          <input
                            id="bn-img-url"
                            type="text"
                            required
                            dir="ltr"
                            value={bannerImageUrl}
                            onChange={(e) => setBannerImageUrl(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
  
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-blue-700"
                  >
                    {editingBanner ? 'ذخیره تغییرات بنر' : 'ثبت بنر جدید'}
                  </button>
                </form>
  
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900">بنرهای اسلایدر ثبت‌شده</h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatNumber(adminBanners.length, locale)} بنر
                    </span>
                  </div>
                  {bannersLoading ? (
                    <div className="p-6 space-y-3">
                      {Array.from({ length: 3 }).map((_, i) => (
                        <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />
                      ))}
                    </div>
                  ) : adminBanners.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-500">
                      هیچ بنری ثبت نشده است.
                    </p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {adminBanners.map((b) => (
                        <div
                          key={b.id}
                          className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                        >
                          <div className="flex items-start gap-4 min-w-0 flex-1">
                            <img
                              src={b.imageUrl}
                              alt={b.title}
                              referrerPolicy="no-referrer"
                              className="w-32 aspect-[16/9] rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                            />
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-slate-900">{b.title}</span>
                                <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                                  ترتیب: {formatNumber(b.sortOrder, locale)}
                                </span>
                              </div>
                              {b.kicker && (
                                <p className="text-[11px] font-semibold text-blue-700">{b.kicker}</p>
                              )}
                              <p className="text-xs text-slate-500 line-clamp-1">{b.subtitle}</p>
                              <p className="text-[11px] text-slate-400 font-mono">
                                {b.ctaLabel} → {b.ctaPath}
                              </p>
                            </div>
                          </div>
  
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={async () => {
                                await api.updateAdminBanner(b.id, { isActive: !b.isActive });
                                await Promise.all([fetchBannersSection(), refreshBanners()]);
                              }}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                                b.isActive
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 text-slate-500'
                              }`}
                            >
                              {b.isActive ? 'فعال' : 'غیرفعال'}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleEditBanner(b)}
                              className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                              aria-label={`ویرایش ${b.title}`}
                            >
                              <Edit3 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteAdminBanner(b.id);
                                await Promise.all([fetchBannersSection(), refreshBanners()]);
                                showToast('بنر حذف شد', 'info');
                              }}
                              className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              aria-label={`حذف ${b.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
);

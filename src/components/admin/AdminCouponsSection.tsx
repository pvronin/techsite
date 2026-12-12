'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { api } from '../../services/api';
import { formatNumber, formatPrice } from '../../shared/i18n';
import type { Coupon, LocaleCode } from '../../shared/types';

interface AdminCouponsSectionProps {
  coupons: Coupon[];
  couponCode: string;
  setCouponCode: (value: string) => void;
  couponType: 'percent' | 'fixed';
  setCouponType: (value: 'percent' | 'fixed') => void;
  couponValue: string;
  setCouponValue: (value: string) => void;
  couponMinOrder: string;
  setCouponMinOrder: (value: string) => void;
  couponMaxDiscount: string;
  setCouponMaxDiscount: (value: string) => void;
  couponUsageLimit: string;
  setCouponUsageLimit: (value: string) => void;
  couponPerUserLimit: string;
  setCouponPerUserLimit: (value: string) => void;
  couponExpiresAt: string;
  setCouponExpiresAt: (value: string) => void;
  handleCreateCoupon: (event: React.FormEvent<HTMLFormElement>) => Promise<void>;
  fetchCouponsSection: () => Promise<void>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  locale: LocaleCode;
}

export const AdminCouponsSection: React.FC<AdminCouponsSectionProps> = ({
  coupons,
  couponCode,
  setCouponCode,
  couponType,
  setCouponType,
  couponValue,
  setCouponValue,
  couponMinOrder,
  setCouponMinOrder,
  couponMaxDiscount,
  setCouponMaxDiscount,
  couponUsageLimit,
  setCouponUsageLimit,
  couponPerUserLimit,
  setCouponPerUserLimit,
  couponExpiresAt,
  setCouponExpiresAt,
  handleCreateCoupon,
  fetchCouponsSection,
  showToast,
  locale,
}) => (
  <div className="space-y-6">
                <form
                  onSubmit={handleCreateCoupon}
                  className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
                >
                  <div>
                    <h2 className="text-base font-bold text-slate-900">ساخت کد تخفیف جدید</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      ایجاد کد تخفیف درصدی یا مبلغ ثابت با کنترل حداقل مبلغ خرید و محدودیت تعداد مصرف
                    </p>
                  </div>
  
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label htmlFor="cpn-code" className="block text-xs font-semibold text-slate-700 mb-1">
                        کد تخفیف (انگلیسی)
                      </label>
                      <input
                        id="cpn-code"
                        type="text"
                        required
                        dir="ltr"
                        value={couponCode}
                        onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                        placeholder="AVA10"
                        className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                      />
                    </div>
                    <div>
                      <label htmlFor="cpn-type" className="block text-xs font-semibold text-slate-700 mb-1">
                        نوع تخفیف
                      </label>
                      <select
                        id="cpn-type"
                        value={couponType}
                        onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="percent">درصدی (٪)</option>
                        <option value="fixed">مبلغ ثابت (تومان)</option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="cpn-value" className="block text-xs font-semibold text-slate-700 mb-1">
                        {couponType === 'percent' ? 'درصد تخفیف' : 'مبلغ تخفیف (تومان)'}
                      </label>
                      <input
                        id="cpn-value"
                        type="number"
                        min={1}
                        max={couponType === 'percent' ? 95 : undefined}
                        required
                        value={couponValue}
                        onChange={(e) => setCouponValue(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                  </div>
  
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div>
                      <label htmlFor="cpn-min" className="block text-xs text-slate-600 mb-1">
                        حداقل سبد (تومان)
                      </label>
                      <input
                        id="cpn-min"
                        type="number"
                        min={0}
                        value={couponMinOrder}
                        onChange={(e) => setCouponMinOrder(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="cpn-cap" className="block text-xs text-slate-600 mb-1">
                        سقف تخفیف (تومان)
                      </label>
                      <input
                        id="cpn-cap"
                        type="number"
                        min={0}
                        placeholder="اختیاری"
                        value={couponMaxDiscount}
                        onChange={(e) => setCouponMaxDiscount(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="cpn-limit" className="block text-xs text-slate-600 mb-1">
                        ظرفیت کل استفاده (همه اعضا)
                      </label>
                      <input
                        id="cpn-limit"
                        type="number"
                        min={1}
                        placeholder="نامحدود"
                        value={couponUsageLimit}
                        onChange={(e) => setCouponUsageLimit(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="cpn-per-user" className="block text-xs text-slate-600 mb-1">
                        سقف مجاز برای هر کاربر
                      </label>
                      <input
                        id="cpn-per-user"
                        type="number"
                        min={1}
                        placeholder="نامحدود (مثلاً ۱)"
                        value={couponPerUserLimit}
                        onChange={(e) => setCouponPerUserLimit(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                    <div>
                      <label htmlFor="cpn-exp" className="block text-xs text-slate-600 mb-1">
                        تاریخ انقضا (میلادی)
                      </label>
                      <input
                        id="cpn-exp"
                        type="date"
                        dir="ltr"
                        value={couponExpiresAt}
                        onChange={(e) => setCouponExpiresAt(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>
                  </div>
  
                  <button
                    type="submit"
                    className="px-5 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                  >
                    ثبت کد تخفیف
                  </button>
                </form>
  
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                  <div className="p-5 border-b border-slate-200">
                    <h2 className="text-base font-bold text-slate-900">کدهای تخفیف تعریف‌شده</h2>
                  </div>
                  {coupons.length === 0 ? (
                    <p className="p-8 text-center text-xs text-slate-500">هنوز کد تخفیفی ساخته نشده است.</p>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {coupons.map((cpn) => (
                        <div
                          key={cpn.id}
                          className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                        >
                          <div className="space-y-1">
                            <div className="font-mono font-extrabold text-sm text-slate-900">
                              {cpn.code}
                            </div>
                            <div className="text-slate-600">
                              {cpn.discountType === 'percent'
                                ? `${formatNumber(cpn.discountValue, locale)}٪ تخفیف`
                                : `${formatPrice(cpn.discountValue, locale)} تخفیف`}{' '}
                              · حداقل سبد: {formatPrice(cpn.minOrderAmount, locale)} · مصرف کل:{' '}
                              {formatNumber(cpn.usedCount, locale)}
                              {cpn.usageLimit !== null
                                ? ` از ${formatNumber(cpn.usageLimit, locale)}`
                                : ' (نامحدود)'}
                              {cpn.perUserLimit !== null
                                ? ` · سقف هر نفر: ${formatNumber(cpn.perUserLimit, locale)} بار`
                                : ' · هر نفر نامحدود'}
                            </div>
                          </div>
  
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await api.toggleAdminCoupon(cpn.id, !cpn.isActive);
                                await fetchCouponsSection();
                              }}
                              className={`px-3 py-1.5 rounded-lg border font-medium ${
                                cpn.isActive
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 text-slate-500'
                              }`}
                            >
                              {cpn.isActive ? 'فعال' : 'غیرفعال'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteAdminCoupon(cpn.id);
                                await fetchCouponsSection();
                                showToast('کد تخفیف حذف شد', 'info');
                              }}
                              className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              aria-label={`حذف کد ${cpn.code}`}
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

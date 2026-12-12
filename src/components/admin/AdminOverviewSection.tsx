'use client';

import React from 'react';
import { Flame, Plus, TrendingUp, UserPlus } from 'lucide-react';
import { formatNumber, formatPrice, getCategoryLabel, ORDER_STATUS_LABELS } from '../../shared/i18n';
import type { AdminOverviewStats, CategoryItem, LocaleCode } from '../../shared/types';
import type { AdminSection } from './useAdminRemoteData';

interface AdminOverviewSectionProps {
  overview: AdminOverviewStats;
  taxonomyCategories: CategoryItem[];
  locale: LocaleCode;
  chartMode: 'daily' | 'monthly';
  onChartModeChange: (mode: 'daily' | 'monthly') => void;
  onSectionChange: (section: AdminSection) => void;
  onCreateProduct: () => void;
  onCreateUser: () => void;
}

export const AdminOverviewSection: React.FC<AdminOverviewSectionProps> = ({
  overview,
  taxonomyCategories,
  locale,
  chartMode,
  onChartModeChange,
  onSectionChange,
  onCreateProduct,
  onCreateUser,
}) => {
  return (
    <div className="space-y-6">
                  {/* Primary KPI Grid */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">درآمد کل فروش (غیراز لغو)</div>
                      <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                        {formatPrice(overview.totalRevenue, locale)}
                      </div>
                      <div className="text-xs text-emerald-700 mt-1 tabular-nums">
                        میانگین سبد: {formatPrice(overview.analytics?.averageOrderValue || 0, locale)}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">کل سفارش‌ها</div>
                      <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                        {formatNumber(overview.totalOrders, locale)} سفارش
                      </div>
                      <div className="text-xs text-blue-700 mt-1 tabular-nums">
                        {formatNumber(overview.analytics?.deliveredOrders || 0, locale)} تحویل‌شده ·{' '}
                        {formatNumber(overview.pendingOrders, locale)} در صف
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">محصولات و موجودی</div>
                      <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                        {formatNumber(overview.totalProducts, locale)} کالا
                      </div>
                      <div className="text-xs text-amber-700 mt-1 tabular-nums">
                        {formatNumber(overview.lowStockProducts, locale)} کم‌موجود ·{' '}
                        {formatNumber(overview.outOfStockProducts, locale)} ناموجود
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-5">
                      <div className="text-xs text-slate-500">کاربران و دیدگاه‌ها</div>
                      <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                        {formatNumber(overview.totalUsers, locale)} کاربر
                      </div>
                      <div className="text-xs text-slate-500 mt-1 tabular-nums">
                        {formatNumber(overview.totalReviews, locale)} نظر ثبت‌شده
                      </div>
                    </div>
                  </div>
    
                  {/* Sales Analytics Chart (Daily 14d / Monthly 6m SVG) */}
                  {overview.analytics && (
                    <>
                      {(() => {
                        const series =
                          chartMode === 'daily'
                            ? overview.analytics.dailySales
                            : overview.analytics.monthlySales;
                        const maxRev = Math.max(...series.map((d) => d.revenue), 1);
                        const totalSeriesOrders = series.reduce((sum, d) => sum + d.orders, 0);
                        const totalSeriesRevenue = series.reduce((sum, d) => sum + d.revenue, 0);
                        const svgW = 720;
                        const svgH = 230;
                        const padL = 24;
                        const padR = 24;
                        const padT = 26;
                        const padB = 34;
                        const plotW = svgW - padL - padR;
                        const plotH = svgH - padT - padB;
                        const slotW = plotW / Math.max(1, series.length);
                        const barW = Math.min(44, Math.max(14, slotW * 0.56));
    
                        return (
                          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                                  <TrendingUp className="w-4 h-4 text-blue-700" />
                                  <span>نمودار تحلیلی روند فروش</span>
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                                  مجموع دوره: {formatPrice(totalSeriesRevenue, locale)} ({formatNumber(totalSeriesOrders, locale)} سفارش)
                                </p>
                              </div>
    
                              <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                                <button
                                  type="button"
                                  onClick={() => onChartModeChange('daily')}
                                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                    chartMode === 'daily'
                                      ? 'bg-slate-900 text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  ۱۴ روز اخیر
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onChartModeChange('monthly')}
                                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                    chartMode === 'monthly'
                                      ? 'bg-slate-900 text-white'
                                      : 'text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  ۶ ماه اخیر
                                </button>
                              </div>
                            </div>
    
                            <div className="w-full overflow-x-auto">
                              <svg
                                viewBox={`0 0 ${svgW} ${svgH}`}
                                className="w-full min-w-[540px] h-56"
                                role="img"
                                aria-label="نمودار میله‌ای فروش"
                              >
                                {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                                  const y = padT + plotH * (1 - ratio);
                                  return (
                                    <line
                                      key={ratio}
                                      x1={padL}
                                      y1={y}
                                      x2={svgW - padR}
                                      y2={y}
                                      stroke="#e2e8f0"
                                      strokeDasharray={ratio === 0 ? undefined : '4 4'}
                                      strokeWidth="1"
                                    />
                                  );
                                })}
    
                                {series.map((pt, idx) => {
                                  const barH = pt.revenue > 0 ? Math.max(6, (pt.revenue / maxRev) * plotH) : 2;
                                  const cx = padL + slotW * idx + slotW / 2;
                                  const x = cx - barW / 2;
                                  const y = padT + plotH - barH;
                                  return (
                                    <g key={'date' in pt ? pt.date : pt.month}>
                                      <title>
                                        {`${pt.label}: ${formatPrice(pt.revenue, locale)} (${formatNumber(pt.orders, locale)} سفارش)`}
                                      </title>
                                      <rect
                                        x={x}
                                        y={y}
                                        width={barW}
                                        height={barH}
                                        rx={5}
                                        fill={pt.revenue > 0 ? '#1d4ed8' : '#cbd5e1'}
                                      />
                                      {pt.orders > 0 && (
                                        <text
                                          x={cx}
                                          y={Math.max(14, y - 6)}
                                          textAnchor="middle"
                                          fontSize="10"
                                          fontWeight="700"
                                          fill="#0f172a"
                                        >
                                          {formatNumber(pt.orders, locale)}
                                        </text>
                                      )}
                                      <text
                                        x={cx}
                                        y={svgH - 12}
                                        textAnchor="middle"
                                        fontSize="10"
                                        fill="#64748b"
                                      >
                                        {pt.label}
                                      </text>
                                    </g>
                                  );
                                })}
                              </svg>
                            </div>
                          </div>
                        );
                      })()}
    
                      {/* Category Revenue Breakdown & Order Status Distribution */}
                      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                          <h2 className="text-base font-bold text-slate-900">سهم فروش دسته‌بندی‌ها</h2>
                          {overview.analytics.categoryBreakdown.length === 0 ? (
                            <p className="text-xs text-slate-500">هنوز داده‌ای ثبت نشده است.</p>
                          ) : (
                            (() => {
                              const maxCatRev = Math.max(
                                ...overview.analytics.categoryBreakdown.map((c) => c.revenue),
                                1
                              );
                              return (
                                <div className="space-y-3.5">
                                  {overview.analytics.categoryBreakdown.map((cat) => {
                                    const pct = Math.round((cat.revenue / maxCatRev) * 100);
                                    return (
                                      <div key={cat.category} className="space-y-1.5">
                                        <div className="flex items-center justify-between text-xs">
                                          <span className="font-bold text-slate-800">
                                            {getCategoryLabel(cat.category, taxonomyCategories, locale)}
                                          </span>
                                          <span className="text-slate-600 tabular-nums">
                                            {formatPrice(cat.revenue, locale)} ({formatNumber(cat.unitsSold, locale)} عدد)
                                          </span>
                                        </div>
                                        <svg
                                          viewBox="0 0 100 6"
                                          preserveAspectRatio="none"
                                          className="w-full h-2 rounded-full overflow-hidden bg-slate-100"
                                          aria-hidden="true"
                                        >
                                          <rect
                                            x={0}
                                            y={0}
                                            width={Math.max(4, pct)}
                                            height={6}
                                            rx={3}
                                            fill="#1d4ed8"
                                          />
                                        </svg>
                                      </div>
                                    );
                                  })}
                                </div>
                              );
                            })()
                          )}
                        </div>
    
                        <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                          <h2 className="text-base font-bold text-slate-900">توزیع وضعیت سفارش‌ها</h2>
                          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                            {overview.analytics.statusBreakdown.map((st) => (
                              <div
                                key={st.status}
                                className="border border-slate-200 rounded-xl p-3 bg-slate-50/70"
                              >
                                <div className="text-[11px] text-slate-500">
                                  {ORDER_STATUS_LABELS[st.status]}
                                </div>
                                <div className="text-lg font-extrabold text-slate-900 mt-1 tabular-nums">
                                  {formatNumber(st.count, locale)}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
    
                      {/* Top Selling Products Table */}
                      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                          <h2 className="text-base font-bold text-slate-900">پرفروش‌ترین محصولات</h2>
                          <span className="text-xs text-slate-500">بر اساس مجموع فروش</span>
                        </div>
                        {overview.analytics.topProducts.length === 0 ? (
                          <p className="p-6 text-xs text-slate-500 text-center">سفارشی ثبت نشده است.</p>
                        ) : (
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm text-right">
                              <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                                <tr>
                                  <th className="py-2.5 px-4 font-semibold">محصول</th>
                                  <th className="py-2.5 px-4 font-semibold">دسته</th>
                                  <th className="py-2.5 px-4 font-semibold">تعداد فروش</th>
                                  <th className="py-2.5 px-4 font-semibold">درآمد</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-xs">
                                {overview.analytics.topProducts.map((tp) => (
                                  <tr key={tp.productId}>
                                    <td className="py-2.5 px-4">
                                      <div className="font-bold text-slate-900">{tp.title}</div>
                                      <div className="font-mono text-[11px] text-slate-400">{tp.sku}</div>
                                    </td>
                                    <td className="py-2.5 px-4 text-slate-600">
                                      {getCategoryLabel(tp.category, taxonomyCategories, locale)}
                                    </td>
                                    <td className="py-2.5 px-4 font-semibold tabular-nums">
                                      {formatNumber(tp.unitsSold, locale)} عدد
                                    </td>
                                    <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                                      {formatPrice(tp.revenue, locale)}
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        )}
                      </div>
                    </>
                  )}
    
                  {/* Quick Actions */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                    <h2 className="text-base font-bold text-slate-900">دسترسی سریع مدیر</h2>
                    <div className="flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={onCreateProduct}
                        className="px-4 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-blue-800"
                      >
                        <Plus className="w-4 h-4" />
                        <span>افزودن محصول جدید</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSectionChange('campaigns')}
                        className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-red-700"
                      >
                        <Flame className="w-4 h-4" />
                        <span>ساخت جشنواره تخفیف گروهی</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSectionChange('taxonomy')}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                      >
                        مدیریت دسته‌بندی، برند و ویژگی‌ها
                      </button>
                      <button
                        type="button"
                        onClick={() => onSectionChange('coupons')}
                        className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                      >
                        تعریف کد تخفیف
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSectionChange('users');
                          onCreateUser();
                        }}
                        className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-slate-800"
                      >
                        <UserPlus className="w-4 h-4" />
                        <span>تعریف انباردار یا کاربر جدید</span>
                      </button>
                    </div>
                  </div>
                </div>
  );
};

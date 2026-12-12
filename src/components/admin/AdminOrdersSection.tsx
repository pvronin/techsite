'use client';

import React from 'react';
import { Download, FileText, Save, Search } from 'lucide-react';
import {
  ORDER_STATUS_LABELS,
  formatDate,
  formatNumber,
  formatPrice,
} from '../../shared/i18n';
import type { LocaleCode, Order, OrderStatus, PaginatedResult } from '../../shared/types';
import { PaginationControls } from './AdminShared';
import { downloadCsv } from '../../utils/downloadCsv';

interface AdminOrdersSectionProps {
  ordersPageData: PaginatedResult<Order>;
  orders: Order[];
  ordersLoading: boolean;
  orderSearch: string;
  setOrderSearch: (value: string) => void;
  orderStatusFilter: OrderStatus | 'all';
  setOrderStatusFilter: (value: OrderStatus | 'all') => void;
  locale: LocaleCode;
  orderTrackingDrafts: Record<number, string>;
  setOrderTrackingDrafts: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  handleSaveOrderTracking: (order: Order) => Promise<void>;
  handleOrderStatusChange: (orderId: number, status: OrderStatus) => Promise<void>;
  setInvoiceOrder: (order: Order) => void;
  setOrderPage: (page: number) => void;
}

export const AdminOrdersSection: React.FC<AdminOrdersSectionProps> = ({
  ordersPageData,
  orders,
  ordersLoading,
  orderSearch,
  setOrderSearch,
  orderStatusFilter,
  setOrderStatusFilter,
  locale,
  orderTrackingDrafts,
  setOrderTrackingDrafts,
  handleSaveOrderTracking,
  handleOrderStatusChange,
  setInvoiceOrder,
  setOrderPage,
}) => (
  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">مدیریت تمامی سفارش‌ها</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        مرتب‌سازی خودکار از جدیدترین به قدیمی‌ترین سفارش · مجموع:{' '}
                        {formatNumber(ordersPageData.total, locale)} سفارش
                      </p>
                    </div>
                    {orders.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            'avatech-orders.csv',
                            ['OrderNumber', 'Customer', 'Phone', 'City', 'DeliveryMethod', 'ShippingCost', 'TotalAmount', 'Status', 'TrackingCode', 'CreatedAt'],
                            orders.map((o) => [
                              o.orderNumber,
                              o.customerName,
                              o.customerPhone,
                              o.shippingCity,
                              o.deliveryMethod,
                              o.shippingCost,
                              o.totalAmount,
                              o.status,
                              o.trackingCode || '',
                              o.createdAt,
                            ])
                          )
                        }
                        className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50"
                      >
                        <Download className="w-4 h-4" />
                        <span>خروجی CSV صفحه</span>
                      </button>
                    )}
                  </div>
  
                  {/* Search & Order Status Filter */}
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-8 relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        aria-label="جستجو در سفارش‌ها"
                        value={orderSearch}
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder="جستجو با کد سفارش (مثلاً AVA-...)، نام خریدار، شماره تماس، شهر یا کد رهگیری..."
                        className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <select
                        aria-label="فیلتر وضعیت سفارش‌ها"
                        value={orderStatusFilter}
                        onChange={(e) => setOrderStatusFilter(e.target.value as OrderStatus | 'all')}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                      >
                        <option value="all">همه وضعیت‌های سفارش</option>
                        {(
                          [
                            'pending',
                            'processing',
                            'packed',
                            'shipped',
                            'delivered',
                            'cancelled',
                          ] as OrderStatus[]
                        ).map((st) => (
                          <option key={st} value={st}>
                            {ORDER_STATUS_LABELS[st]}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
  
                <div className="p-5 sm:p-6">
                  {ordersLoading ? (
                    <div className="space-y-3">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="h-28 bg-slate-100 rounded-xl animate-pulse" />
                      ))}
                    </div>
                  ) : orders.length === 0 ? (
                    <div className="text-center py-8 space-y-2">
                      <p className="text-sm text-slate-500">سفارشی با این مشخصات پیدا نشد.</p>
                      {(orderSearch || orderStatusFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setOrderSearch('');
                            setOrderStatusFilter('all');
                          }}
                          className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          پاک‌کردن فیلترها
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {orders.map((order) => (
                        <div
                          key={order.id}
                          className="border border-slate-200 rounded-xl p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-start justify-between gap-4">
                            <div className="space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-bold text-sm text-slate-900">
                                  {order.orderNumber}
                                </span>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                  {order.deliveryMethod === 'in_person' ? 'خرید حضوری' : order.shippingCity}
                                </span>
                                <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                                  {ORDER_STATUS_LABELS[order.status]}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500">
                                {order.customerName} ({order.customerPhone}) · ارسال:{' '}
                                {order.shippingCost === 0
                                  ? 'رایگان'
                                  : formatPrice(order.shippingCost, locale)}{' '}
                                · {formatDate(order.createdAt, locale)}
                              </div>
                              <div className="text-xs text-slate-700">
                                {order.items.map((i) => `${i.productTitle} (×${i.quantity})`).join('، ')}
                              </div>
                              {order.couponCode && (
                                <div className="text-xs text-emerald-700 font-medium">
                                  کد تخفیف: {order.couponCode} (-{formatPrice(order.discountAmount, locale)})
                                </div>
                              )}
                            </div>
  
                            <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                              {formatPrice(order.totalAmount, locale)}
                            </div>
                          </div>
  
                          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                            <div className="flex items-center gap-1.5 flex-1 min-w-[210px] max-w-sm">
                              <input
                                type="text"
                                dir="ltr"
                                value={orderTrackingDrafts[order.id] ?? ''}
                                onChange={(e) =>
                                  setOrderTrackingDrafts((prev) => ({
                                    ...prev,
                                    [order.id]: e.target.value,
                                  }))
                                }
                                placeholder="کد رهگیری مرسوله (TRK-...)"
                                className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveOrderTracking(order)}
                                className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-1"
                              >
                                <Save className="w-3.5 h-3.5" />
                                <span>ذخیره</span>
                              </button>
                            </div>
  
                            <div className="flex flex-wrap items-center gap-2">
                              <select
                                aria-label={`وضعیت سفارش ${order.orderNumber}`}
                                value={order.status}
                                onChange={(e) =>
                                  void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                                }
                                className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                              >
                                {(
                                  [
                                    'pending',
                                    'processing',
                                    'packed',
                                    'shipped',
                                    'delivered',
                                    'cancelled',
                                  ] as OrderStatus[]
                                ).map((st) => (
                                  <option key={st} value={st}>
                                    {ORDER_STATUS_LABELS[st]}
                                  </option>
                                ))}
                              </select>
  
                              <button
                                type="button"
                                onClick={() => setInvoiceOrder(order)}
                                className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>چاپ فاکتور</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
  
                <PaginationControls
                  page={ordersPageData.page}
                  totalPages={ordersPageData.totalPages}
                  total={ordersPageData.total}
                  locale={locale}
                  onPageChange={setOrderPage}
                />
              </div>
);

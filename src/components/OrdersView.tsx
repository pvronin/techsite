'use client';

import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, FileText, Package } from 'lucide-react';
import { useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { formatDate, formatNumber, formatPrice, getOrderStatusLabel } from '../shared/i18n';
import type { Order, PaginatedResult } from '../shared/types';
import { InvoiceModal } from './InvoiceModal';

export const OrdersView: React.FC = () => {
  const { locale, t, navigate, showToast } = useUiStore();
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<PaginatedResult<Order>>({
    items: [], total: 0, page: 1, pageSize: 10, totalPages: 1,
  });
  const orders = pageData.items;
  const [loading, setLoading] = useState(true);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const isEn = locale === 'en';
  const BackIcon = isEn ? ArrowLeft : ArrowRight;

  useEffect(() => {
    let active = true;
    setLoading(true);
    api
      .getMyOrders(page, 10)
      .then((result) => {
        if (active) setPageData(result);
      })
      .catch(() => {
        if (active) {
          showToast(
            isEn ? 'Failed to load orders list' : 'خطا در دریافت لیست سفارش‌ها',
            'error'
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, showToast, isEn]);

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-slate-900">{t.navOrders}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {isEn
              ? 'Track warehouse processing and shipping status for your orders.'
              : 'پیگیری وضعیت پردازش انبار و ارسال سفارش‌های ثبت‌شده.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate({ view: 'store' })}
          className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <BackIcon className="w-4 h-4" />
          <span>{t.goShop}</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl h-64 animate-pulse" />
      ) : orders.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-12 text-center space-y-4">
          <Package className="w-10 h-10 text-slate-300 mx-auto" />
          <p className="text-base font-bold text-slate-900">
            {isEn ? 'You have not placed any orders yet' : 'هنوز سفارشی ثبت نکرده‌اید'}
          </p>
          <button
            type="button"
            onClick={() => navigate({ view: 'store' })}
            className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-blue-700"
          >
            {t.goShop}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {orders.map((order) => (
            <article
              key={order.id}
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
                <div className="space-y-1">
                  <div className="text-sm font-bold text-slate-900 font-mono">
                    {order.orderNumber}
                  </div>
                  <div className="text-xs text-slate-500 flex flex-wrap items-center gap-2">
                    <span>{formatDate(order.createdAt, locale)}</span>
                    <span>·</span>
                    <span>
                      {order.deliveryMethod === 'in_person'
                        ? t.shippingMethodPickup
                        : order.shippingCity}
                    </span>
                    <span>·</span>
                    <span>
                      {isEn ? 'Shipping:' : 'ارسال:'}{' '}
                      {order.shippingCost === 0
                        ? t.freeShipping
                        : formatPrice(order.shippingCost, locale)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  {order.trackingCode && (
                    <div className="text-xs">
                      <span className="text-slate-500">
                        {isEn ? 'Tracking: ' : 'کد رهگیری: '}
                      </span>
                      <span className="font-mono font-semibold text-slate-900">
                        {order.trackingCode}
                      </span>
                    </div>
                  )}
                  <span className="text-xs font-bold text-blue-700">
                    {getOrderStatusLabel(order.status, locale)}
                  </span>
                  <span className="text-base font-extrabold text-slate-900 tabular-nums">
                    {formatPrice(order.totalAmount, locale)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setInvoiceOrder(order)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileText className="w-3.5 h-3.5" />
                    <span>{t.printInvoice}</span>
                  </button>
                </div>
              </div>

              <div className="divide-y divide-slate-100">
                {order.items.map((item) => (
                  <div
                    key={item.id}
                    className="py-2.5 flex items-center justify-between text-sm"
                  >
                    <div className="text-slate-800">
                      <span className="font-medium">{item.productTitle}</span>
                      <span className="text-xs text-slate-400 ms-2 font-mono">
                        ({item.productSku})
                      </span>
                    </div>
                    <div className="text-slate-700 tabular-nums">
                      {formatNumber(item.quantity, locale)} × {formatPrice(item.unitPrice, locale)}
                    </div>
                  </div>
                ))}
              </div>
            </article>
          ))}
          {pageData.totalPages > 1 && (
            <nav aria-label={isEn ? 'Order pages' : 'صفحه‌های سفارش'} className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3">
              <span className="text-xs text-slate-500 tabular-nums">
                {isEn
                  ? `Page ${pageData.page} of ${pageData.totalPages} · ${pageData.total} orders`
                  : `صفحه ${formatNumber(pageData.page, locale)} از ${formatNumber(pageData.totalPages, locale)} · ${formatNumber(pageData.total, locale)} سفارش`}
              </span>
              <div className="flex items-center gap-2">
                <button type="button" disabled={pageData.page <= 1} onClick={() => setPage((current) => Math.max(1, current - 1))} className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold disabled:opacity-40">
                  {isEn ? 'Previous' : 'قبلی'}
                </button>
                <button type="button" disabled={pageData.page >= pageData.totalPages} onClick={() => setPage((current) => Math.min(pageData.totalPages, current + 1))} className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold disabled:opacity-40">
                  {isEn ? 'Next' : 'بعدی'}
                </button>
              </div>
            </nav>
          )}
        </div>
      )}

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      )}
    </main>
  );
};

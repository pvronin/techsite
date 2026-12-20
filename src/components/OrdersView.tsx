'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { ArrowLeft, ArrowRight, FileText, Package, RotateCcw, ShieldCheck } from 'lucide-react';
import { useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { formatDate, formatNumber, formatPrice, getOrderStatusLabel } from '../shared/i18n';
import type { Order, OrderItem, PaginatedResult, ReturnRequest } from '../shared/types';
import { ReturnTimelineCard } from './returns/ReturnTimelineCard';
import { ScrollReveal } from './ui/ScrollReveal';

const InvoiceModal = dynamic(() => import('./InvoiceModal').then((mod) => mod.InvoiceModal), {
  ssr: false,
});
const ReturnRequestModal = dynamic(
  () => import('./returns/ReturnRequestModal').then((mod) => mod.ReturnRequestModal),
  { ssr: false }
);

export const OrdersView: React.FC = () => {
  const { locale, t, navigate, showToast } = useUiStore();
  const [page, setPage] = useState(1);
  const [pageData, setPageData] = useState<PaginatedResult<Order>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  });
  const orders = pageData.items;
  const [returnsList, setReturnsList] = useState<ReturnRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);
  const [claimTarget, setClaimTarget] = useState<{
    order: Order;
    item: OrderItem;
    maxQuantity: number;
  } | null>(null);
  const [cancellingId, setCancellingId] = useState<number | null>(null);

  const isEn = locale === 'en';
  const BackIcon = isEn ? ArrowLeft : ArrowRight;

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [ordersResult, returnsResult] = await Promise.all([
        api.getMyOrders(page, 10),
        api.getMyReturns(),
      ]);
      setPageData(ordersResult);
      setReturnsList(returnsResult.requests || []);
    } catch {
      showToast(isEn ? 'Failed to load orders list' : 'خطا در دریافت لیست سفارش‌ها', 'error');
    } finally {
      setLoading(false);
    }
  }, [page, showToast, isEn]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const claimedQtyByOrderItem = useMemo(() => {
    const map = new Map<number, number>();
    for (const req of returnsList) {
      if (req.status === 'rejected' || req.status === 'cancelled') continue;
      map.set(req.orderItemId, (map.get(req.orderItemId) || 0) + req.quantity);
    }
    return map;
  }, [returnsList]);

  const handleCancelReturn = async (requestId: number) => {
    setCancellingId(requestId);
    try {
      const res = await api.cancelMyReturnRequest(requestId);
      setReturnsList((prev) => prev.map((item) => (item.id === requestId ? res.request : item)));
      showToast(
        isEn ? 'Return/warranty request cancelled' : 'درخواست مرجوعی / گارانتی لغو شد',
        'info'
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to cancel request'
            : 'لغو درخواست ناموفق بود',
        'error'
      );
    } finally {
      setCancellingId(null);
    }
  };

  return (
    <main className="max-w-[1320px] mx-auto px-3.5 sm:px-6 py-6 sm:py-8 space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900">{t.navOrders}</h1>
          <p className="text-sm text-slate-500 mt-1">
            {isEn
              ? 'Track warehouse processing, shipping status, and after-sales returns & warranty claims.'
              : 'پیگیری وضعیت پردازش انبار، ارسال سفارش‌ها و ثبت درخواست مرجوعی یا گارانتی.'}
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
          {orders.map((order, idx) => {
            const isDelivered = order.status === 'delivered';
            return (
              <ScrollReveal key={order.id} variant="subtle" eager={idx < 2}>
                <article className="bg-white border border-slate-200 rounded-xl p-4 sm:p-6 space-y-4">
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
                    {order.items.map((item) => {
                      const claimedQty = claimedQtyByOrderItem.get(item.id) || 0;
                      const remainingQty = Math.max(0, item.quantity - claimedQty);
                      return (
                        <div
                          key={item.id}
                          className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                        >
                          <div className="text-slate-800">
                            <span className="font-medium">{item.productTitle}</span>
                            <span className="text-xs text-slate-400 ms-2 font-mono">
                              ({item.productSku})
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            <div className="text-slate-700 tabular-nums">
                              {formatNumber(item.quantity, locale)} ×{' '}
                              {formatPrice(item.unitPrice, locale)}
                            </div>
                            {isDelivered && remainingQty > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setClaimTarget({
                                    order,
                                    item,
                                    maxQuantity: remainingQty,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50/70 text-xs font-semibold text-blue-800 hover:bg-blue-100 transition-colors"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>{isEn ? 'Return / Warranty' : 'ثبت مرجوعی / گارانتی'}</span>
                              </button>
                            )}
                            {isDelivered && remainingQty === 0 && claimedQty > 0 && (
                              <span className="text-[11px] font-semibold text-slate-500">
                                {isEn
                                  ? 'Active return/warranty request exists'
                                  : 'درخواست مرجوعی / گارانتی ثبت شده'}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </article>
              </ScrollReveal>
            );
          })}

          {pageData.totalPages > 1 && (
            <nav
              aria-label={isEn ? 'Order pages' : 'صفحه‌های سفارش'}
              className="flex flex-wrap items-center justify-between gap-3 bg-white border border-slate-200 rounded-xl px-4 py-3"
            >
              <span className="text-xs text-slate-500 tabular-nums">
                {isEn
                  ? `Page ${pageData.page} of ${pageData.totalPages} · ${pageData.total} orders`
                  : `صفحه ${formatNumber(pageData.page, locale)} از ${formatNumber(
                      pageData.totalPages,
                      locale
                    )} · ${formatNumber(pageData.total, locale)} سفارش`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={pageData.page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold disabled:opacity-40"
                >
                  {isEn ? 'Previous' : 'قبلی'}
                </button>
                <button
                  type="button"
                  disabled={pageData.page >= pageData.totalPages}
                  onClick={() => setPage((current) => Math.min(pageData.totalPages, current + 1))}
                  className="px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold disabled:opacity-40"
                >
                  {isEn ? 'Next' : 'بعدی'}
                </button>
              </div>
            </nav>
          )}
        </div>
      )}

      {/* After-Sales Returns & Warranty Tracking Section */}
      <ScrollReveal variant="section">
        <section id="returns-warranty" className="space-y-4 pt-4 border-t border-slate-200">
          <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-blue-700" />
                <span>
                  {isEn
                    ? 'Returns, Warranty & After-Sales History'
                    : 'سوابق مرجوعی، گارانتی و خدمات پس از فروش'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                {isEn
                  ? 'Live warranty coverage inspection, technical notes, and full service timeline.'
                  : 'پیگیری وضعیت کارشناسی فنی، بررسی پوشش گارانتی رسمی و تاریخچه کامل خدمات پس از فروش.'}
              </p>
            </div>
            {returnsList.length > 0 && (
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {isEn
                  ? `${returnsList.length} requests`
                  : `${formatNumber(returnsList.length, locale)} پرونده`}
              </span>
            )}
          </div>

          {returnsList.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-xs text-slate-500">
              {isEn
                ? 'No return or warranty claims have been submitted yet. Delivered items include a Return / Warranty button.'
                : 'هنوز درخواست مرجوعی یا گارانتی ثبت نکرده‌اید. پس از تحویل سفارش، دکمه «ثبت مرجوعی / گارانتی» کنار هر کالا فعال می‌شود.'}
            </div>
          ) : (
            <div className="space-y-4">
              {returnsList.map((req) => (
                <ReturnTimelineCard
                  key={req.id}
                  request={req}
                  locale={locale}
                  onCancel={handleCancelReturn}
                  cancelling={cancellingId === req.id}
                />
              ))}
            </div>
          )}
        </section>
      </ScrollReveal>

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}

      {claimTarget && (
        <ReturnRequestModal
          order={claimTarget.order}
          item={claimTarget.item}
          maxQuantity={claimTarget.maxQuantity}
          locale={locale}
          onClose={() => setClaimTarget(null)}
          onCreated={(created) => setReturnsList((prev) => [created, ...prev])}
          showToast={showToast}
        />
      )}
    </main>
  );
};

'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { useUiStore } from '../context/StoreContext';
import { formatDate, formatNumber, formatPrice, getOrderStatusLabel } from '../shared/i18n';
import type { Order } from '../shared/types';

interface InvoiceModalProps {
  order: Order | null;
  onClose: () => void;
}

export const InvoiceModal: React.FC<InvoiceModalProps> = ({ order, onClose }) => {
  const { settings, locale, t } = useUiStore();
  if (!order || typeof document === 'undefined') return null;

  const itemsSubtotal = order.items.reduce((acc, item) => acc + item.unitPrice * item.quantity, 0);
  const storeName = settings.storeName || t.brandName;

  const deliveryText = order.deliveryMethod === 'in_person' ? t.inPersonPickup : t.standardDelivery;

  const paymentText =
    order.paymentMethod === 'in_person'
      ? t.payInPerson
      : order.paymentMethod === 'cod'
        ? t.payCod
        : t.payOnline;

  return createPortal(
    <div
      className="print-invoice-root fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/65 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={t.invoiceTitle}
    >
      <div className="print-invoice-surface bg-white border border-slate-200 rounded-2xl w-full max-w-3xl shadow-2xl overflow-hidden my-auto">
        {/* Top Action Bar (hidden when printing) */}
        <div className="no-print px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
          <span className="text-sm font-bold text-slate-900">{t.invoiceTitle}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 inline-flex items-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              <span>{t.printInvoice}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-lg border border-slate-200 text-slate-500 hover:text-slate-900 bg-white"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Invoice Body */}
        <div className="p-6 sm:p-8 space-y-6 text-slate-900">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200">
            <div className="space-y-1">
              <div className="text-2xl font-extrabold text-slate-900">{storeName}</div>
              <div className="text-xs text-slate-500">{t.invoiceSellerNote}</div>
              <div className="text-xs text-slate-500">{t.footerAddress}</div>
            </div>
            <div className="text-xs space-y-1 text-end">
              <div className="font-bold text-sm">{t.invoiceTitle}</div>
              <div>
                <span className="text-slate-500">{t.invoiceNumber}: </span>
                <span className="font-mono font-bold">{order.orderNumber}</span>
              </div>
              <div>
                <span className="text-slate-500">{t.invoiceDate}: </span>
                <span>{formatDate(order.createdAt, locale)}</span>
              </div>
              <div>
                <span className="text-slate-500">{t.invoiceStatus}: </span>
                <span className="font-semibold text-blue-700">
                  {getOrderStatusLabel(order.status, locale)}
                </span>
              </div>
            </div>
          </div>

          {/* Buyer & Delivery Info */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4 text-xs">
            <div className="space-y-1.5">
              <div className="font-bold text-slate-800">{t.invoiceBuyer}</div>
              <div>
                <span className="text-slate-500">{t.fullName}: </span>
                <span className="font-semibold">{order.customerName}</span>
              </div>
              <div>
                <span className="text-slate-500">{t.phoneLabel}: </span>
                <span dir="ltr" className="font-mono">
                  {order.customerPhone}
                </span>
              </div>
              <div>
                <span className="text-slate-500">{t.nationalCodeInvoiceLabel}: </span>
                <span dir="ltr" className="font-mono font-semibold tabular-nums">
                  {order.customerNationalCode || t.notProvidedLabel}
                </span>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="font-bold text-slate-800">{t.deliveryMethodLabel}</div>
              <div>
                <span className="font-semibold text-blue-700">{deliveryText}</span>
                <span> · {paymentText}</span>
              </div>
              <div>
                <span className="text-slate-500">{t.cityLabel}: </span>
                <span>{order.shippingCity}</span>
              </div>
              {order.shippingAddress && (
                <div>
                  <span className="text-slate-500">{t.addressLabel}: </span>
                  <span>{order.shippingAddress}</span>
                </div>
              )}
              <div>
                <span className="text-slate-500">{t.postalCodeInvoiceLabel}: </span>
                <span dir="ltr" className="font-mono font-semibold tabular-nums">
                  {order.postalCode || t.notProvidedLabel}
                </span>
              </div>
              {order.trackingCode && (
                <div>
                  <span className="text-slate-500">{t.trackingCode}: </span>
                  <span className="font-mono font-semibold">{order.trackingCode}</span>
                </div>
              )}
            </div>
          </div>

          {/* Line Items Table */}
          <div className="border border-slate-200 rounded-xl overflow-hidden">
            <table className="w-full text-xs text-start border-collapse">
              <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3 font-bold">#</th>
                  <th className="py-2.5 px-3 font-bold">{t.itemDescription}</th>
                  <th className="py-2.5 px-3 font-bold">SKU</th>
                  <th className="py-2.5 px-3 font-bold">{t.qtyShort}</th>
                  <th className="py-2.5 px-3 font-bold">{t.unitPrice}</th>
                  <th className="py-2.5 px-3 font-bold">{t.lineTotal}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {order.items.map((item, idx) => (
                  <tr key={item.id}>
                    <td className="py-2.5 px-3 tabular-nums">{formatNumber(idx + 1, locale)}</td>
                    <td className="py-2.5 px-3 font-semibold text-slate-900">
                      {item.productTitle}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-500">{item.productSku}</td>
                    <td className="py-2.5 px-3 tabular-nums">
                      {formatNumber(item.quantity, locale)}
                    </td>
                    <td className="py-2.5 px-3 tabular-nums">
                      {formatPrice(item.unitPrice, locale)}
                    </td>
                    <td className="py-2.5 px-3 font-bold tabular-nums">
                      {formatPrice(item.unitPrice * item.quantity, locale)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Totals Summary */}
          <div className="flex justify-end">
            <div className="w-full sm:w-80 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-2 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>{t.subtotal}</span>
                <span className="tabular-nums font-medium">
                  {formatPrice(itemsSubtotal, locale)}
                </span>
              </div>
              {order.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700 font-semibold">
                  <span>
                    {t.discount} ({order.couponCode})
                  </span>
                  <span className="tabular-nums">-{formatPrice(order.discountAmount, locale)}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>{t.shippingCost}</span>
                <span className="tabular-nums font-medium">
                  {order.shippingCost === 0 ? t.free : formatPrice(order.shippingCost, locale)}
                </span>
              </div>
              <div className="flex justify-between text-sm font-extrabold text-slate-900 pt-2 border-t border-slate-200">
                <span>{t.grandTotal}</span>
                <span className="tabular-nums">{formatPrice(order.totalAmount, locale)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};

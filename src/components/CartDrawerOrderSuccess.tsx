'use client';

import React from 'react';
import { CheckCircle2, FileText } from 'lucide-react';
import { formatPrice } from '../shared/i18n';
import type { LocaleCode, Order } from '../shared/types';

interface CartDrawerOrderSuccessProps {
  order: Order;
  locale: LocaleCode;
  isEn: boolean;
  shippingMethodPickup: string;
  shippingMethodDelivery: string;
  freeShipping: string;
  printInvoice: string;
  onPrintInvoice: () => void;
  onTrackOrders: () => void;
}

export const CartDrawerOrderSuccess: React.FC<CartDrawerOrderSuccessProps> = ({
  order,
  locale,
  isEn,
  shippingMethodPickup,
  shippingMethodDelivery,
  freeShipping,
  printInvoice,
  onPrintInvoice,
  onTrackOrders,
}) => (
  <div className="py-6 text-center space-y-5">
    <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
    <div className="space-y-1">
      <h3 className="text-lg font-extrabold text-slate-900">
        {isEn ? 'Order Placed Successfully' : 'سفارش با موفقیت ثبت شد'}
      </h3>
      <p className="text-sm text-slate-600">
        {isEn ? 'Order ID: ' : 'شماره پیگیری: '}
        <span className="font-mono font-bold">{order.orderNumber}</span>
      </p>
    </div>

    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 text-start text-xs space-y-2">
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{isEn ? 'Recipient:' : 'تحویل‌گیرنده:'}</span>
        <span className="font-semibold text-slate-900 text-end">{order.customerName}</span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{isEn ? 'Delivery:' : 'شیوه تحویل:'}</span>
        <span className="font-semibold text-slate-900 text-end">
          {order.deliveryMethod === 'in_person'
            ? shippingMethodPickup
            : `${shippingMethodDelivery} (${order.shippingCity})`}
        </span>
      </div>
      <div className="flex justify-between gap-3">
        <span className="text-slate-500">{isEn ? 'Shipping:' : 'هزینه ارسال:'}</span>
        <span className="font-semibold text-slate-900 tabular-nums">
          {order.shippingCost === 0 ? freeShipping : formatPrice(order.shippingCost, locale)}
        </span>
      </div>
      {order.discountAmount > 0 && (
        <div className="flex justify-between gap-3 text-emerald-700 font-semibold">
          <span>
            {isEn ? 'Discount' : 'تخفیف'} ({order.couponCode}):
          </span>
          <span className="tabular-nums">-{formatPrice(order.discountAmount, locale)}</span>
        </div>
      )}
      <div className="flex justify-between gap-3 pt-2 border-t border-slate-200">
        <span className="text-slate-700 font-bold">{isEn ? 'Total:' : 'مبلغ کل:'}</span>
        <span className="font-extrabold text-slate-900 tabular-nums">
          {formatPrice(order.totalAmount, locale)}
        </span>
      </div>
    </div>

    <div className="space-y-2.5">
      <button
        type="button"
        onClick={onPrintInvoice}
        className="w-full py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-sm font-semibold hover:bg-slate-50 inline-flex items-center justify-center gap-2"
      >
        <FileText className="w-4 h-4" />
        <span>{printInvoice}</span>
      </button>
      <button
        type="button"
        onClick={onTrackOrders}
        className="w-full py-3 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700"
      >
        {isEn ? 'Track in My Orders' : 'پیگیری در سفارش‌های من'}
      </button>
    </div>
  </div>
);

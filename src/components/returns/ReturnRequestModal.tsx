'use client';

import React, { useState } from 'react';
import { RotateCcw, ShieldCheck, X } from 'lucide-react';
import { api } from '../../services/api';
import { formatNumber, formatPrice } from '../../shared/i18n';
import type {
  LocaleCode,
  Order,
  OrderItem,
  ReturnPreferredResolution,
  ReturnReasonCategory,
  ReturnRequest,
  ReturnRequestType,
} from '../../shared/types';

interface ReturnRequestModalProps {
  order: Order;
  item: OrderItem;
  maxQuantity: number;
  locale: LocaleCode;
  onClose: () => void;
  onCreated: (created: ReturnRequest) => void;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
}

export const ReturnRequestModal: React.FC<ReturnRequestModalProps> = ({
  order,
  item,
  maxQuantity,
  locale,
  onClose,
  onCreated,
  showToast,
}) => {
  const isEn = locale === 'en';
  const [requestType, setRequestType] = useState<ReturnRequestType>('return');
  const [reasonCategory, setReasonCategory] = useState<ReturnReasonCategory>('defective');
  const [preferredResolution, setPreferredResolution] =
    useState<ReturnPreferredResolution>('refund');
  const [quantity, setQuantity] = useState<number>(1);
  const [serialNumber, setSerialNumber] = useState('');
  const [issueDescription, setIssueDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (issueDescription.trim().length < 10) {
      showToast(
        isEn
          ? 'Please describe the issue or reason in at least 10 characters'
          : 'لطفاً شرح مشکل یا علت درخواست را حداقل در ۱۰ کاراکتر بنویسید',
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.createReturnRequest({
        orderId: order.id,
        orderItemId: item.id,
        quantity,
        requestType,
        reasonCategory,
        preferredResolution,
        issueDescription: issueDescription.trim(),
        serialNumber: serialNumber.trim() || undefined,
      });
      showToast(
        isEn
          ? `Request ${res.request.requestNumber} registered`
          : `درخواست ${res.request.requestNumber} با موفقیت ثبت شد`,
        'success'
      );
      onCreated(res.request);
      onClose();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to submit return/warranty request'
            : 'ثبت درخواست مرجوعی یا گارانتی ناموفق بود',
        'error'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
      role="dialog"
      aria-modal="true"
      aria-label={isEn ? 'Submit return or warranty claim' : 'ثبت درخواست مرجوعی یا گارانتی'}
    >
      <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              {isEn ? 'Return & Warranty Claim' : 'ثبت درخواست مرجوعی یا خدمات گارانتی'}
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              <span className="font-mono">{order.orderNumber}</span> · {item.productTitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close' : 'بستن'}
            className="p-1.5 text-slate-400 hover:text-slate-700"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Request Type */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setRequestType('return');
                if (reasonCategory === 'warranty_claim') setReasonCategory('defective');
                if (preferredResolution === 'repair') setPreferredResolution('refund');
              }}
              className={`p-3 rounded-xl border text-start transition-colors flex items-center gap-2.5 ${
                requestType === 'return'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <RotateCcw className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-bold">{isEn ? 'Product Return' : 'مرجوعی کالا'}</div>
                <div
                  className={`text-[11px] ${
                    requestType === 'return' ? 'text-slate-300' : 'text-slate-500'
                  }`}
                >
                  {isEn ? 'Refund or exchange' : 'استرداد وجه یا تعویض'}
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setRequestType('warranty');
                setReasonCategory('warranty_claim');
                setPreferredResolution('repair');
              }}
              className={`p-3 rounded-xl border text-start transition-colors flex items-center gap-2.5 ${
                requestType === 'warranty'
                  ? 'border-blue-700 bg-blue-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0" />
              <div>
                <div className="text-xs font-bold">
                  {isEn ? 'Warranty Service' : 'استفاده از گارانتی'}
                </div>
                <div
                  className={`text-[11px] ${
                    requestType === 'warranty' ? 'text-blue-100' : 'text-slate-500'
                  }`}
                >
                  {isEn ? 'Inspection & repair' : 'کارشناسی و تعمیر رسمی'}
                </div>
              </div>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="rma-reason"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn ? 'Reason' : 'علت درخواست'}
              </label>
              <select
                id="rma-reason"
                value={reasonCategory}
                onChange={(e) => setReasonCategory(e.target.value as ReturnReasonCategory)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="defective">
                  {isEn ? 'Hardware defect' : 'نقص فنی یا خرابی سخت‌افزار'}
                </option>
                <option value="wrong_item">
                  {isEn ? 'Wrong item sent' : 'ارسال کالای اشتباه / مغایرت مدل'}
                </option>
                <option value="damaged_in_transit">
                  {isEn ? 'Damaged in transit' : 'آسیب‌دیدگی فیزیکی حین ارسال'}
                </option>
                <option value="not_as_described">
                  {isEn ? 'Not as described' : 'عدم تطابق با مشخصات درج‌شده'}
                </option>
                <option value="warranty_claim">
                  {isEn ? 'Official warranty service' : 'استفاده از پوشش گارانتی رسمی'}
                </option>
                <option value="other">{isEn ? 'Other reason' : 'سایر موارد'}</option>
              </select>
            </div>

            <div>
              <label
                htmlFor="rma-resolution"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn ? 'Preferred Resolution' : 'نتیجه مورد نظر'}
              </label>
              <select
                id="rma-resolution"
                value={preferredResolution}
                onChange={(e) =>
                  setPreferredResolution(e.target.value as ReturnPreferredResolution)
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
              >
                <option value="refund">{isEn ? 'Refund' : 'استرداد وجه به حساب'}</option>
                <option value="replacement">{isEn ? 'Replacement' : 'تعویض با کالای سالم'}</option>
                <option value="repair">
                  {isEn ? 'Warranty Repair' : 'تعمیر تخصصی تحت گارانتی'}
                </option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="rma-qty" className="block text-xs font-semibold text-slate-700 mb-1">
                {isEn
                  ? `Quantity (max ${maxQuantity})`
                  : `تعداد کالا (حداکثر ${formatNumber(maxQuantity, locale)} عدد)`}
              </label>
              <input
                id="rma-qty"
                type="number"
                min={1}
                max={maxQuantity}
                required
                value={quantity}
                onChange={(e) =>
                  setQuantity(Math.min(maxQuantity, Math.max(1, Number(e.target.value) || 1)))
                }
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
              />
              <span className="text-[11px] text-slate-500 mt-1 block tabular-nums">
                {isEn ? 'Item value:' : 'ارزش انتخابی:'}{' '}
                {formatPrice(item.unitPrice * quantity, locale)}
              </span>
            </div>

            <div>
              <label
                htmlFor="rma-serial"
                className="block text-xs font-semibold text-slate-700 mb-1"
              >
                {isEn
                  ? 'Serial / Warranty Code (optional)'
                  : 'شماره سریال / کارت گارانتی (اختیاری)'}
              </label>
              <input
                id="rma-serial"
                type="text"
                dir="ltr"
                maxLength={80}
                value={serialNumber}
                onChange={(e) => setSerialNumber(e.target.value)}
                placeholder="SN-XXXX-YYYY"
                className="w-full px-3 py-2 text-sm font-mono border border-slate-200 rounded-lg"
              />
            </div>
          </div>

          <div>
            <label htmlFor="rma-desc" className="block text-xs font-semibold text-slate-700 mb-1">
              {isEn ? 'Detailed Issue Description' : 'توضیحات کامل ایراد یا علت درخواست'}
            </label>
            <textarea
              id="rma-desc"
              rows={4}
              required
              minLength={10}
              maxLength={1500}
              value={issueDescription}
              onChange={(e) => setIssueDescription(e.target.value)}
              placeholder={
                isEn
                  ? 'Describe the hardware symptom, packaging condition, or warranty issue...'
                  : 'شرح دقیق مشکل فنی، وضعیت جعبه و پلمپ کالا یا خدمات گارانتی مورد نیاز را بنویسید...'
              }
              className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {isEn ? 'Cancel' : 'انصراف'}
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
            >
              {submitting
                ? isEn
                  ? 'Submitting...'
                  : 'در حال ثبت...'
                : isEn
                  ? 'Submit Request'
                  : 'ثبت درخواست'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

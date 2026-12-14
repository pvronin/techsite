'use client';

import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Clock, ShieldCheck, XCircle } from 'lucide-react';
import {
  formatDate,
  formatNumber,
  formatPrice,
  getRefundStatusLabel,
  getReturnReasonLabel,
  getReturnResolutionLabel,
  getReturnStatusLabel,
  getReturnTypeLabel,
  getWarrantyStatusLabel,
} from '../../shared/i18n';
import type { LocaleCode, ReturnRequest } from '../../shared/types';

interface ReturnTimelineCardProps {
  request: ReturnRequest;
  locale: LocaleCode;
  onCancel?: (id: number) => void;
  cancelling?: boolean;
}

export const ReturnTimelineCard: React.FC<ReturnTimelineCardProps> = ({
  request,
  locale,
  onCancel,
  cancelling = false,
}) => {
  const isEn = locale === 'en';
  const [timelineOpen, setTimelineOpen] = useState(true);

  const statusTone =
    request.status === 'rejected' || request.status === 'cancelled'
      ? 'text-red-700'
      : request.status === 'refunded' || request.status === 'resolved'
        ? 'text-emerald-700'
        : 'text-blue-700';

  const warrantyTone =
    request.warrantyStatus === 'covered'
      ? 'text-emerald-700 bg-emerald-50 border-emerald-200'
      : request.warrantyStatus === 'out_of_warranty'
        ? 'text-red-700 bg-red-50 border-red-200'
        : 'text-slate-700 bg-slate-50 border-slate-200';

  return (
    <article className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-bold text-slate-900">{request.requestNumber}</span>
            <span className="text-slate-300">·</span>
            <span className="font-semibold text-slate-700">
              {getReturnTypeLabel(request.requestType, locale)}
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-500 font-mono">{request.orderNumber}</span>
          </div>
          <h3 className="text-sm font-bold text-slate-900">
            {request.productTitle}{' '}
            <span className="text-xs font-normal text-slate-500 tabular-nums">
              ({formatNumber(request.quantity, locale)} {isEn ? 'pcs' : 'عدد'})
            </span>
          </h3>
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
            <span>{getReturnReasonLabel(request.reasonCategory, locale)}</span>
            <span>·</span>
            <span>{getReturnResolutionLabel(request.preferredResolution, locale)}</span>
            {request.serialNumber && (
              <>
                <span>·</span>
                <span className="font-mono" dir="ltr">
                  SN: {request.serialNumber}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end gap-2">
          <span className={`text-xs font-bold ${statusTone}`}>
            {getReturnStatusLabel(request.status, locale)}
          </span>
          <span
            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md border text-[11px] font-semibold ${warrantyTone}`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>{getWarrantyStatusLabel(request.warrantyStatus, locale)}</span>
          </span>
        </div>
      </div>

      <p className="text-xs text-slate-700 leading-relaxed bg-slate-50 border border-slate-100 rounded-lg p-3">
        {request.issueDescription}
      </p>

      {(request.inspectionNotes ||
        request.refundAmount > 0 ||
        request.refundStatus !== 'none' ||
        request.isRestocked) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          {request.inspectionNotes && (
            <div className="border border-slate-200 rounded-lg p-3 bg-white">
              <div className="font-semibold text-slate-500 mb-1">
                {isEn ? 'Technical Inspection Notes' : 'نظر کارشناس فنی / مرکز خدمات'}
              </div>
              <p className="text-slate-800">{request.inspectionNotes}</p>
            </div>
          )}
          {(request.refundAmount > 0 || request.refundStatus !== 'none') && (
            <div className="border border-emerald-200 rounded-lg p-3 bg-emerald-50/50 space-y-1">
              <div className="font-semibold text-emerald-700">
                {isEn ? 'Refund & Payout Settlement' : 'مبلغ استرداد و وضعیت تسویه'}
              </div>
              {request.refundAmount > 0 && (
                <div className="text-sm font-extrabold text-emerald-800 tabular-nums">
                  {formatPrice(request.refundAmount, locale)}
                </div>
              )}
              <div className="text-[11px] text-emerald-700 flex flex-wrap items-center gap-2">
                <span>{getRefundStatusLabel(request.refundStatus, locale)}</span>
                {request.refundReference && (
                  <span className="font-mono font-semibold" dir="ltr">
                    Ref: {request.refundReference}
                  </span>
                )}
              </div>
            </div>
          )}
          {request.isRestocked && (
            <div className="border border-slate-200 rounded-lg p-3 bg-slate-50 text-slate-700">
              {isEn
                ? 'Returned item checked into warehouse inventory'
                : 'کالای مرجوعی پس از تایید به موجودی انبار بازگشت'}
            </div>
          )}
        </div>
      )}

      {/* After-Sales Timeline History */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setTimelineOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 hover:text-blue-700"
          >
            <Clock className="w-3.5 h-3.5" />
            <span>
              {isEn
                ? `After-Sales Timeline (${request.timeline.length})`
                : `تاریخچه خدمات پس از فروش (${formatNumber(request.timeline.length, locale)} رویداد)`}
            </span>
            {timelineOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          {onCancel && request.status === 'submitted' && (
            <button
              type="button"
              disabled={cancelling}
              onClick={() => onCancel(request.id)}
              className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:text-red-700 disabled:opacity-50"
            >
              <XCircle className="w-3.5 h-3.5" />
              <span>{isEn ? 'Cancel Request' : 'لغو درخواست'}</span>
            </button>
          )}
        </div>

        {timelineOpen && request.timeline.length > 0 && (
          <ol className="border-s-2 border-slate-200 ps-4 ms-1.5 space-y-2.5 pt-1">
            {request.timeline.map((evt, idx) => (
              <li key={`${evt.timestamp}-${idx}`} className="text-xs space-y-0.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-bold text-slate-900">
                    {getReturnStatusLabel(evt.status, locale)}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-600">
                    {getWarrantyStatusLabel(evt.warrantyStatus, locale)}
                  </span>
                  <span className="text-slate-400">·</span>
                  <span className="text-slate-500">{formatDate(evt.timestamp, locale)}</span>
                </div>
                <p className="text-slate-600">
                  {evt.note} <span className="text-slate-400">({evt.actorName})</span>
                </p>
              </li>
            ))}
          </ol>
        )}
      </div>
    </article>
  );
};

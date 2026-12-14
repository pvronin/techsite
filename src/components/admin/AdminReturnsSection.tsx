'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { RefreshCw, RotateCcw, Search, ShieldCheck } from 'lucide-react';
import { api } from '../../services/api';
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
import { getAllowedNextReturnStatuses, isTerminalReturnStatus } from '../../shared/returns-rules';
import type {
  LocaleCode,
  PaginatedResult,
  ReturnRequest,
  ReturnRequestStatus,
  ReturnRequestType,
  WarrantyCoverageStatus,
} from '../../shared/types';

interface AdminReturnsSectionProps {
  locale: LocaleCode;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  onDataUpdated?: () => void;
}

const STAFF_STATUS_OPTIONS: ReturnRequestStatus[] = [
  'submitted',
  'under_review',
  'approved_pickup',
  'received_inspecting',
  'warranty_repairing',
  'refunded',
  'resolved',
  'rejected',
];

const WARRANTY_OPTIONS: WarrantyCoverageStatus[] = [
  'eligible',
  'inspecting',
  'covered',
  'out_of_warranty',
];

export const AdminReturnsSection: React.FC<AdminReturnsSectionProps> = ({
  locale,
  showToast,
  onDataUpdated,
}) => {
  const [pageData, setPageData] = useState<PaginatedResult<ReturnRequest>>({
    items: [],
    total: 0,
    page: 1,
    pageSize: 10,
    totalPages: 1,
  });
  const [openCount, setOpenCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<ReturnRequestStatus | 'all'>('all');
  const [typeFilter, setTypeFilter] = useState<ReturnRequestType | 'all'>('all');
  const [warrantyFilter, setWarrantyFilter] = useState<WarrantyCoverageStatus | 'all'>('all');
  const [page, setPage] = useState(1);

  const [drafts, setDrafts] = useState<
    Record<
      number,
      {
        status: ReturnRequestStatus;
        warrantyStatus: WarrantyCoverageStatus;
        inspectionNotes: string;
        refundAmount: string;
        restock: boolean;
      }
    >
  >({});
  const [savingId, setSavingId] = useState<number | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
      setPage(1);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadReturns = useCallback(async () => {
    setLoading(true);
    try {
      const result = await api.getManageReturns({
        status: statusFilter,
        requestType: typeFilter,
        warrantyStatus: warrantyFilter,
        search: debouncedSearch || undefined,
        page,
        pageSize: 10,
      });
      setPageData(result);
      setOpenCount(result.openCount);
      setDrafts((prev) => {
        const next = { ...prev };
        for (const item of result.items) {
          next[item.id] = {
            status: item.status,
            warrantyStatus: item.warrantyStatus,
            inspectionNotes: item.inspectionNotes || '',
            refundAmount: String(item.refundAmount || 0),
            restock: false,
          };
        }
        return next;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری پرونده‌های مرجوعی', 'error');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, typeFilter, warrantyFilter, debouncedSearch, page, showToast]);

  useEffect(() => {
    void loadReturns();
  }, [loadReturns]);

  const handleSave = async (item: ReturnRequest) => {
    const draft = drafts[item.id];
    if (!draft) return;
    setSavingId(item.id);
    try {
      await api.updateManageReturnRequest(item.id, {
        status: draft.status,
        warrantyStatus: draft.warrantyStatus,
        inspectionNotes: draft.inspectionNotes,
        refundAmount: Number(draft.refundAmount) || 0,
        restock: draft.restock,
      });
      showToast(`پرونده ${item.requestNumber} به‌روزرسانی شد`, 'success');
      await loadReturns();
      onDataUpdated?.();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در به‌روزرسانی پرونده', 'error');
    } finally {
      setSavingId(null);
    }
  };

  return (
    <section className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <RotateCcw className="w-4 h-4 text-blue-700" />
              <span>مدیریت مرجوعی و کارشناسی گارانتی</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1 tabular-nums">
              {formatNumber(openCount, locale)} پرونده باز · مجموع{' '}
              {formatNumber(pageData.total, locale)} درخواست
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadReturns()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>بروزرسانی</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="جستجو شماره پرونده، سفارش، مشتری، سریال..."
              className="w-full ps-9 pe-3 py-2 text-xs border border-slate-200 rounded-lg"
            />
          </div>

          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as ReturnRequestType | 'all');
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">همه انواع (مرجوعی و گارانتی)</option>
            <option value="return">مرجوعی کالا</option>
            <option value="warranty">خدمات گارانتی</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as ReturnRequestStatus | 'all');
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">همه وضعیت‌های پرونده</option>
            {STAFF_STATUS_OPTIONS.map((st) => (
              <option key={st} value={st}>
                {getReturnStatusLabel(st, locale)}
              </option>
            ))}
            <option value="cancelled">{getReturnStatusLabel('cancelled', locale)}</option>
          </select>

          <select
            value={warrantyFilter}
            onChange={(e) => {
              setWarrantyFilter(e.target.value as WarrantyCoverageStatus | 'all');
              setPage(1);
            }}
            className="px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
          >
            <option value="all">همه وضعیت‌های گارانتی</option>
            {WARRANTY_OPTIONS.map((ws) => (
              <option key={ws} value={ws}>
                {getWarrantyStatusLabel(ws, locale)}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="bg-white border border-slate-200 rounded-2xl h-56 animate-pulse" />
      ) : pageData.items.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-10 text-center text-sm text-slate-500">
          درخواست مرجوعی یا گارانتی با این فیلترها ثبت نشده است.
        </div>
      ) : (
        <div className="space-y-4">
          {pageData.items.map((item) => {
            const draft = drafts[item.id] || {
              status: item.status,
              warrantyStatus: item.warrantyStatus,
              inspectionNotes: item.inspectionNotes,
              refundAmount: String(item.refundAmount || 0),
              restock: false,
            };
            const maxRefund = item.quantity * item.unitPrice;
            const isTerminal = isTerminalReturnStatus(item.status);
            const allowedStatuses = getAllowedNextReturnStatuses(item.status);
            const canOfferRestock =
              !item.isRestocked && (draft.status === 'refunded' || draft.status === 'resolved');

            return (
              <article
                key={item.id}
                className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-slate-900">
                        {item.requestNumber}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-semibold text-blue-700">
                        {getReturnTypeLabel(item.requestType, locale)}
                      </span>
                      <span className="text-slate-300">·</span>
                      <span className="font-mono text-slate-500">{item.orderNumber}</span>
                      <span className="text-slate-300">·</span>
                      <span className="text-slate-500">{formatDate(item.createdAt, locale)}</span>
                    </div>
                    <div className="text-sm font-bold text-slate-900">
                      {item.productTitle}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({item.productSku} · {formatNumber(item.quantity, locale)} عدد ·{' '}
                        {formatPrice(maxRefund, locale)})
                      </span>
                    </div>
                    <div className="text-xs text-slate-600 flex flex-wrap gap-2">
                      <span>
                        مشتری: <strong>{item.customerName || '—'}</strong> (
                        {item.customerPhone || '—'})
                      </span>
                      <span>·</span>
                      <span>{getReturnReasonLabel(item.reasonCategory, locale)}</span>
                      <span>·</span>
                      <span>
                        درخواست: {getReturnResolutionLabel(item.preferredResolution, locale)}
                      </span>
                      {item.serialNumber && (
                        <>
                          <span>·</span>
                          <span className="font-mono" dir="ltr">
                            SN: {item.serialNumber}
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="text-end text-xs space-y-1">
                    <div className="font-bold text-slate-900">
                      {getReturnStatusLabel(item.status, locale)}
                    </div>
                    <div className="inline-flex items-center gap-1 text-slate-600">
                      <ShieldCheck className="w-3.5 h-3.5 text-blue-700" />
                      <span>{getWarrantyStatusLabel(item.warrantyStatus, locale)}</span>
                    </div>
                    {item.isRestocked && (
                      <div className="text-[11px] font-semibold text-emerald-700">
                        به انبار بازگردانده شد
                        {item.restockedAt ? ` (${formatDate(item.restockedAt, locale)})` : ''}
                      </div>
                    )}
                    {item.refundStatus !== 'none' && (
                      <div className="text-[11px] font-semibold text-slate-700">
                        {getRefundStatusLabel(item.refundStatus, locale)}
                        {item.refundReference ? (
                          <span className="ms-1 font-mono text-emerald-700" dir="ltr">
                            ({item.refundReference})
                          </span>
                        ) : null}
                      </div>
                    )}
                  </div>
                </div>

                <p className="text-xs text-slate-700 bg-slate-50 border border-slate-100 rounded-lg p-3">
                  {item.issueDescription}
                </p>

                {isTerminal ? (
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
                    <span>
                      پرونده در وضعیت نهایی{' '}
                      <strong>{getReturnStatusLabel(item.status, locale)}</strong> بسته شده است و
                      امکان بازگشت به مراحل قبلی وجود ندارد.
                    </span>
                    {item.refundAmount > 0 && (
                      <span className="font-bold text-emerald-700 tabular-nums">
                        مبلغ استرداد: {formatPrice(item.refundAmount, locale)}
                      </span>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end pt-1">
                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        وضعیت پرونده
                      </label>
                      <select
                        value={draft.status}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: {
                              ...draft,
                              status: e.target.value as ReturnRequestStatus,
                            },
                          }))
                        }
                        className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        {allowedStatuses.map((st) => (
                          <option key={st} value={st}>
                            {getReturnStatusLabel(st, locale)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-3">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        نتیجه بررسی گارانتی
                      </label>
                      <select
                        value={draft.warrantyStatus}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: {
                              ...draft,
                              warrantyStatus: e.target.value as WarrantyCoverageStatus,
                            },
                          }))
                        }
                        className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        {WARRANTY_OPTIONS.map((ws) => (
                          <option key={ws} value={ws}>
                            {getWarrantyStatusLabel(ws, locale)}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="md:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        مبلغ استرداد (تومان)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={maxRefund}
                        disabled={item.refundStatus === 'completed'}
                        value={draft.refundAmount}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, refundAmount: e.target.value },
                          }))
                        }
                        className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg tabular-nums disabled:bg-slate-100"
                      />
                    </div>

                    <div className="md:col-span-4">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        یادداشت کارشناسی فنی (نمایش به مشتری)
                      </label>
                      <input
                        type="text"
                        value={draft.inspectionNotes}
                        onChange={(e) =>
                          setDrafts((prev) => ({
                            ...prev,
                            [item.id]: { ...draft, inspectionNotes: e.target.value },
                          }))
                        }
                        placeholder="نتیجه تست آزمایشگاه یا تایید استرداد..."
                        className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg"
                      />
                    </div>

                    <div className="md:col-span-12 flex flex-wrap items-center justify-between gap-3 pt-1">
                      {canOfferRestock ? (
                        <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={draft.restock}
                            onChange={(e) =>
                              setDrafts((prev) => ({
                                ...prev,
                                [item.id]: { ...draft, restock: e.target.checked },
                              }))
                            }
                            className="w-4 h-4 rounded accent-blue-700"
                          />
                          <span>
                            بازگشت {formatNumber(item.quantity, locale)} عدد به موجودی انبار
                          </span>
                        </label>
                      ) : (
                        <span className="text-[11px] text-slate-400">
                          تاریخچه رویدادها: {formatNumber(item.timeline.length, locale)} مرحله
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={savingId === item.id}
                        onClick={() => void handleSave(item)}
                        className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
                      >
                        {savingId === item.id ? 'در حال ثبت...' : 'ذخیره و ثبت در تاریخچه'}
                      </button>
                    </div>
                  </div>
                )}

                {item.timeline.length > 0 && (
                  <details className="text-xs text-slate-600 pt-1">
                    <summary className="cursor-pointer font-semibold text-slate-700 hover:text-blue-700">
                      مشاهده تاریخچه خدمات پس از فروش ({formatNumber(item.timeline.length, locale)})
                    </summary>
                    <ol className="mt-2 border-s-2 border-slate-200 ps-3 ms-1 space-y-1.5">
                      {item.timeline.map((evt, idx) => (
                        <li key={`${evt.timestamp}-${idx}`}>
                          <span className="font-bold text-slate-800">
                            {getReturnStatusLabel(evt.status, locale)}
                          </span>{' '}
                          ({getWarrantyStatusLabel(evt.warrantyStatus, locale)}) — {evt.note}{' '}
                          <span className="text-slate-400">
                            · {evt.actorName} · {formatDate(evt.timestamp, locale)}
                          </span>
                        </li>
                      ))}
                    </ol>
                  </details>
                )}
              </article>
            );
          })}

          {pageData.totalPages > 1 && (
            <nav className="flex items-center justify-between bg-white border border-slate-200 rounded-xl px-4 py-3 text-xs">
              <span className="text-slate-500 tabular-nums">
                صفحه {formatNumber(pageData.page, locale)} از{' '}
                {formatNumber(pageData.totalPages, locale)}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pageData.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                >
                  قبلی
                </button>
                <button
                  type="button"
                  disabled={pageData.page >= pageData.totalPages}
                  onClick={() => setPage((p) => Math.min(pageData.totalPages, p + 1))}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 disabled:opacity-40"
                >
                  بعدی
                </button>
              </div>
            </nav>
          )}
        </div>
      )}
    </section>
  );
};

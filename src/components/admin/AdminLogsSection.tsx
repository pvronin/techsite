'use client';

import React from 'react';
import { Calendar, Download, Search } from 'lucide-react';
import { formatDate, formatNumber, ROLE_LABELS } from '../../shared/i18n';
import type { InventoryLog, LocaleCode, PaginatedResult } from '../../shared/types';
import { PaginationControls } from './AdminShared';
import { downloadCsv } from '../../utils/downloadCsv';

interface AdminLogsSectionProps {
  logsPageData: PaginatedResult<InventoryLog>;
  logs: InventoryLog[];
  logsLoading: boolean;
  locale: LocaleCode;
  logExactDate: string;
  setLogExactDate: (value: string) => void;
  logFromDate: string;
  setLogFromDate: (value: string) => void;
  logToDate: string;
  setLogToDate: (value: string) => void;
  logSearch: string;
  setLogSearch: (value: string) => void;
  setLogPage: (page: number) => void;
}

export const AdminLogsSection: React.FC<AdminLogsSectionProps> = ({
  logsPageData,
  logs,
  logsLoading,
  locale,
  logExactDate,
  setLogExactDate,
  logFromDate,
  setLogFromDate,
  logToDate,
  setLogToDate,
  logSearch,
  setLogSearch,
  setLogPage,
}) => (
  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">گزارش جامع تغییرات موجودی</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        فیلتر بر اساس تاریخ دقیق یا بازه زمانی (از تاریخ تا تاریخ) · مجموع:{' '}
                        {formatNumber(logsPageData.total, locale)} رکورد
                      </p>
                    </div>
                    {logs.length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          downloadCsv(
                            'avatech-inventory-logs.csv',
                            ['Date', 'Product', 'SKU', 'Actor', 'Delta', 'NewStock', 'Reason'],
                            logs.map((l) => [
                              l.createdAt,
                              l.productTitle,
                              l.productSku,
                              l.actorName,
                              l.delta,
                              l.newStock,
                              l.reason,
                            ])
                          )
                        }
                        className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50"
                      >
                        <Download className="w-4 h-4" />
                        <span>خروجی CSV گزارش انبار</span>
                      </button>
                    )}
                  </div>
  
                  {/* Date Filters & Search */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                    <div className="lg:col-span-4 relative">
                      <label htmlFor="log-search" className="block text-[11px] font-semibold text-slate-600 mb-1">
                        جستجو (محصول، SKU، انجام‌دهنده یا علت)
                      </label>
                      <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          id="log-search"
                          type="search"
                          value={logSearch}
                          onChange={(e) => setLogSearch(e.target.value)}
                          placeholder="مثلاً: بازگشت موجودی، ASUS، LAP-..."
                          className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                        />
                      </div>
                    </div>
                    <div className="lg:col-span-3">
                      <label htmlFor="log-exact-date" className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-blue-700" />
                        <span>فیلتر تاریخ دقیق (یک روز)</span>
                      </label>
                      <input
                        id="log-exact-date"
                        type="date"
                        dir="ltr"
                        value={logExactDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLogExactDate(val);
                          if (val) {
                            setLogFromDate('');
                            setLogToDate('');
                          }
                        }}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <label htmlFor="log-from-date" className="block text-[11px] font-semibold text-slate-600 mb-1">
                        از تاریخ (بازه)
                      </label>
                      <input
                        id="log-from-date"
                        type="date"
                        dir="ltr"
                        value={logFromDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLogFromDate(val);
                          if (val) setLogExactDate('');
                        }}
                        className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <div className="lg:col-span-2">
                      <label htmlFor="log-to-date" className="block text-[11px] font-semibold text-slate-600 mb-1">
                        تا تاریخ (بازه)
                      </label>
                      <input
                        id="log-to-date"
                        type="date"
                        dir="ltr"
                        value={logToDate}
                        onChange={(e) => {
                          const val = e.target.value;
                          setLogToDate(val);
                          if (val) setLogExactDate('');
                        }}
                        className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      />
                    </div>
                    <div className="lg:col-span-1">
                      {(logExactDate || logFromDate || logToDate || logSearch) && (
                        <button
                          type="button"
                          onClick={() => {
                            setLogExactDate('');
                            setLogFromDate('');
                            setLogToDate('');
                            setLogSearch('');
                          }}
                          className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          title="حذف فیلتر تاریخ"
                        >
                          پاک
                        </button>
                      )}
                    </div>
                  </div>
                </div>
  
                {logsLoading ? (
                  <div className="p-8 space-y-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
                    ))}
                  </div>
                ) : logs.length === 0 ? (
                  <p className="text-sm text-slate-500 py-10 text-center">
                    گزارش گردش انباری در این بازه یا جستجو پیدا نشد.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-right">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-semibold">تاریخ</th>
                          <th className="py-3 px-4 font-semibold">محصول</th>
                          <th className="py-3 px-4 font-semibold">انجام‌دهنده</th>
                          <th className="py-3 px-4 font-semibold">تغییر</th>
                          <th className="py-3 px-4 font-semibold">موجودی جدید</th>
                          <th className="py-3 px-4 font-semibold">علت</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {logs.map((l) => (
                          <tr key={l.id}>
                            <td className="py-3 px-4 text-xs text-slate-500">
                              {formatDate(l.createdAt, locale)}
                            </td>
                            <td className="py-3 px-4 text-xs font-semibold text-slate-900">
                              {l.productTitle}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">
                              {l.actorName} ({ROLE_LABELS[l.actorRole]})
                            </td>
                            <td
                              className={`py-3 px-4 font-mono text-xs font-bold ${
                                l.delta >= 0 ? 'text-emerald-700' : 'text-red-600'
                              }`}
                            >
                              {l.delta >= 0 ? `+${l.delta}` : l.delta}
                            </td>
                            <td className="py-3 px-4 text-xs tabular-nums">
                              {formatNumber(l.newStock, locale)}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600">{l.reason}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
  
                <PaginationControls
                  page={logsPageData.page}
                  totalPages={logsPageData.totalPages}
                  total={logsPageData.total}
                  locale={locale}
                  onPageChange={setLogPage}
                />
              </div>
);

'use client';

import React from 'react';
import { Search } from 'lucide-react';
import { formatDate, formatNumber } from '../../shared/i18n';
import type { AuditLog, LocaleCode, PaginatedResult } from '../../shared/types';
import { PaginationControls } from './AdminShared';
import { AUDIT_ENTITY_LABELS } from '../../shared/admin-constants';

interface AdminAuditSectionProps {
  auditPageData: PaginatedResult<AuditLog>;
  auditLoading: boolean;
  auditSearch: string;
  setAuditSearch: (value: string) => void;
  auditEntityFilter: string;
  setAuditEntityFilter: (value: string) => void;
  locale: LocaleCode;
  setAuditPage: (page: number) => void;
}

export const AdminAuditSection: React.FC<AdminAuditSectionProps> = ({
  auditPageData,
  auditLoading,
  auditSearch,
  setAuditSearch,
  auditEntityFilter,
  setAuditEntityFilter,
  locale,
  setAuditPage,
}) => (
  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">تاریخچه تغییرات و عملیات مدیران</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        ثبت خودکار تمامی تغییرات محصولات، سفارش‌ها، کاربران، بنرها، تخفیف‌ها و تنظیمات فروشگاه
                      </p>
                    </div>
                    <span className="text-xs font-bold text-slate-600 tabular-nums">
                      {formatNumber(auditPageData.total, locale)} رویداد
                    </span>
                  </div>
  
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-8 relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        aria-label="جستجو در تاریخچه تغییرات"
                        value={auditSearch}
                        onChange={(e) => setAuditSearch(e.target.value)}
                        placeholder="جستجو بر اساس شرح تغییر، نام مدیر، نام کاربری یا شناسه..."
                        className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <select
                        aria-label="فیلتر بخش تاریخچه تغییرات"
                        value={auditEntityFilter}
                        onChange={(e) => setAuditEntityFilter(e.target.value)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                      >
                        {Object.entries(AUDIT_ENTITY_LABELS).map(([key, label]) => (
                          <option key={key} value={key}>
                            {label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>
  
                {auditLoading ? (
                  <div className="p-8 space-y-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
                    ))}
                  </div>
                ) : auditPageData.items.length === 0 ? (
                  <p className="text-sm text-slate-500 py-10 text-center">
                    رویدادی مطابق فیلتر انتخاب‌شده یافت نشد.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-right">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-semibold">تاریخ</th>
                          <th className="py-3 px-4 font-semibold">مدیر انجام‌دهنده</th>
                          <th className="py-3 px-4 font-semibold">بخش</th>
                          <th className="py-3 px-4 font-semibold">عملیات</th>
                          <th className="py-3 px-4 font-semibold">شرح تغییر</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {auditPageData.items.map((a) => (
                          <tr key={a.id} className="hover:bg-slate-50/60">
                            <td className="py-3 px-4 text-xs text-slate-500 whitespace-nowrap">
                              {formatDate(a.createdAt, locale)}
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <span className="font-bold text-slate-900">{a.actorName}</span>
                              <span className="block font-mono text-[11px] text-slate-400">
                                {a.actorUsername}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-700 whitespace-nowrap">
                              {AUDIT_ENTITY_LABELS[a.entityType] || a.entityType}
                              {a.entityId && (
                                <span className="font-mono text-[11px] text-slate-400 ms-1">
                                  #{a.entityId}
                                </span>
                              )}
                            </td>
                            <td className="py-3 px-4 text-xs font-mono font-semibold text-blue-700">
                              {a.action}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-800">{a.summary}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
  
                <PaginationControls
                  page={auditPageData.page}
                  totalPages={auditPageData.totalPages}
                  total={auditPageData.total}
                  locale={locale}
                  onPageChange={setAuditPage}
                />
              </div>
);

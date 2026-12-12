'use client';

import React from 'react';
import { Check, Search } from 'lucide-react';
import { api } from '../../services/api';
import { formatDate, formatNumber } from '../../shared/i18n';
import type {
  ContactMessage,
  LocaleCode,
  PaginatedResult,
  SupportTicket,
} from '../../shared/types';
import { PaginationControls } from './AdminShared';

interface AdminMessagesSectionProps {
  supportPageData: PaginatedResult<SupportTicket>;
  supportLoading: boolean;
  supportStatusFilter: 'open' | 'answered' | 'all';
  setSupportStatusFilter: (value: 'open' | 'answered' | 'all') => void;
  supportSearch: string;
  setSupportSearch: (value: string) => void;
  setSupportPage: (page: number) => void;
  messages: ContactMessage[];
  replyDrafts: Record<number, string>;
  setReplyDrafts: React.Dispatch<React.SetStateAction<Record<number, string>>>;
  replyingTicketId: number | null;
  supportTickets: SupportTicket[];
  handleReplyTicket: (ticketId: number) => Promise<void>;
  fetchSupportSection: () => Promise<void>;
  refreshOverviewCounts: () => Promise<void>;
  locale: LocaleCode;
}

export const AdminMessagesSection: React.FC<AdminMessagesSectionProps> = ({
  supportPageData,
  supportLoading,
  supportStatusFilter,
  setSupportStatusFilter,
  supportSearch,
  setSupportSearch,
  setSupportPage,
  messages,
  replyDrafts,
  setReplyDrafts,
  replyingTicketId,
  supportTickets,
  handleReplyTicket,
  fetchSupportSection,
  refreshOverviewCounts,
  locale,
}) => (
  <div className="space-y-6 min-w-0">
                <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden min-w-0">
                  <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h2 className="text-lg font-bold text-slate-900">
                          تیکت‌ها و پیام‌های پشتیبانی کاربران
                        </h2>
                        <p className="text-xs text-slate-500 mt-0.5 break-words">
                          کاربران ثبت‌نام‌شده از بخش «تماس با ما» پیام ارسال می‌کنند و پاسخ شما مستقیم در
                          حساب کاربری آن‌ها ذخیره می‌شود.
                        </p>
                      </div>
                      <span className="shrink-0 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 tabular-nums whitespace-nowrap">
                        {formatNumber(supportPageData.total, locale)} تیکت
                      </span>
                    </div>
  
                    {/* Support Filter & Search */}
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <div className="sm:col-span-7 relative">
                        <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                          type="search"
                          aria-label="جستجو در تیکت‌های پشتیبانی"
                          value={supportSearch}
                          onChange={(e) => setSupportSearch(e.target.value)}
                          placeholder="جستجو بر اساس نام کاربری، ایمیل، موبایل، نام، موضوع یا متن پیام..."
                          className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                        />
                      </div>
                      <div className="sm:col-span-5">
                        <select
                          aria-label="فیلتر وضعیت تیکت‌های پشتیبانی"
                          value={supportStatusFilter}
                          onChange={(e) =>
                            setSupportStatusFilter(e.target.value as 'open' | 'answered' | 'all')
                          }
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                        >
                          <option value="open">فقط تیکت‌های بی‌پاسخ (در انتظار بررسی)</option>
                          <option value="answered">تیکت‌های پاسخ‌داده‌شده</option>
                          <option value="all">همه تیکت‌ها</option>
                        </select>
                      </div>
                    </div>
                  </div>
  
                  <div className="p-5 sm:p-6">
                    {supportLoading ? (
                      <div className="space-y-3">
                        {Array.from({ length: 3 }).map((_, i) => (
                          <div key={i} className="h-28 bg-slate-100 rounded-xl animate-pulse" />
                        ))}
                      </div>
                    ) : supportTickets.length === 0 ? (
                      <div className="text-center py-8 space-y-2">
                        <p className="text-sm text-slate-500">
                          {supportSearch
                            ? 'تیکتی مطابق جستجوی شما پیدا نشد.'
                            : supportStatusFilter === 'open'
                            ? 'در حال حاضر تیکت بی‌پاسخی وجود ندارد.'
                            : 'هنوز پیام پشتیبانی ثبت نشده است.'}
                        </p>
                        {(supportSearch || supportStatusFilter !== 'open') && (
                          <button
                            type="button"
                            onClick={() => {
                              setSupportSearch('');
                              setSupportStatusFilter('all');
                            }}
                            className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            مشاهده همه تیکت‌ها
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {supportTickets.map((tk) => (
                          <div
                            key={tk.id}
                            className={`border rounded-xl p-4 space-y-3 min-w-0 ${
                              tk.status === 'open'
                                ? 'border-blue-300 bg-blue-50/40'
                                : 'border-slate-200 bg-white'
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2 min-w-0">
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                  <span className="text-sm font-bold text-slate-900 break-words">
                                    {tk.subject}
                                  </span>
                                  <span
                                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap ${
                                      tk.status === 'open'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-emerald-100 text-emerald-800'
                                    }`}
                                  >
                                    {tk.status === 'open' ? 'منتظر پاسخ' : 'پاسخ داده‌شده'}
                                  </span>
                                </div>
                                <div className="text-xs text-slate-500 mt-1 break-words">
                                  {tk.userFullName} ({tk.username}) · {tk.userEmail}
                                  {tk.userPhone ? ` · ${tk.userPhone}` : ''} ·{' '}
                                  {formatDate(tk.createdAt, locale)}
                                </div>
                              </div>
                            </div>
  
                            <div className="bg-white border border-slate-200 rounded-lg p-3 text-xs text-slate-800 leading-relaxed whitespace-pre-line break-words">
                              {tk.message}
                            </div>
  
                            {tk.adminReply && (
                              <div className="bg-emerald-50/70 border border-emerald-200 rounded-lg p-3 space-y-1 min-w-0">
                                <div className="text-[11px] font-bold text-emerald-800">
                                  پاسخ ثبت‌شده ({tk.repliedByName || 'پشتیبانی'} ·{' '}
                                  {tk.repliedAt ? formatDate(tk.repliedAt, locale) : ''})
                                </div>
                                <p className="text-xs text-slate-800 leading-relaxed whitespace-pre-line break-words">
                                  {tk.adminReply}
                                </p>
                              </div>
                            )}
  
                            <div className="space-y-2 pt-1 min-w-0">
                              <label
                                htmlFor={`ticket-reply-${tk.id}`}
                                className="block text-[11px] font-semibold text-slate-600"
                              >
                                {tk.status === 'answered' ? 'ویرایش یا ارسال پاسخ جدید:' : 'ثبت پاسخ پشتیبانی:'}
                              </label>
                              <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                                <textarea
                                  id={`ticket-reply-${tk.id}`}
                                  rows={2}
                                  value={replyDrafts[tk.id] ?? ''}
                                  onChange={(e) =>
                                    setReplyDrafts((prev) => ({
                                      ...prev,
                                      [tk.id]: e.target.value,
                                    }))
                                  }
                                  placeholder="پاسخ کارشناس پشتیبانی را اینجا بنویسید..."
                                  className="flex-1 min-w-0 w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                                />
                                <button
                                  type="button"
                                  disabled={replyingTicketId === tk.id}
                                  onClick={() => void handleReplyTicket(tk.id)}
                                  className="px-4 py-2 rounded-lg bg-slate-900 hover:bg-blue-700 text-white text-xs font-semibold whitespace-nowrap self-start sm:self-end disabled:opacity-50"
                                >
                                  {replyingTicketId === tk.id ? 'در حال ثبت...' : 'ثبت پاسخ پشتیبانی'}
                                </button>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
  
                  <PaginationControls
                    page={supportPageData.page}
                    totalPages={supportPageData.totalPages}
                    total={supportPageData.total}
                    locale={locale}
                    onPageChange={setSupportPage}
                  />
                </div>
  
                {messages.length > 0 && (
                  <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                    <h3 className="text-base font-bold text-slate-900">
                      پیام‌های عمومی فرم تماس قدیمی
                    </h3>
                    <div className="space-y-3">
                      {messages.map((m) => (
                        <div
                          key={m.id}
                          className={`border rounded-xl p-4 space-y-2 ${
                            m.status === 'new' ? 'border-blue-200 bg-blue-50/40' : 'border-slate-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="text-sm font-bold text-slate-900">{m.subject}</div>
                              <div className="text-xs text-slate-500">
                                {m.name} · {m.email}
                                {m.phone ? ` · ${m.phone}` : ''} · {formatDate(m.createdAt, locale)}
                              </div>
                            </div>
                            {m.status === 'new' ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.markAdminMessageRead(m.id);
                                  await Promise.all([fetchSupportSection(), refreshOverviewCounts()]);
                                }}
                                className="px-3 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-medium inline-flex items-center gap-1"
                              >
                                <Check className="w-3.5 h-3.5" />
                                <span>علامت‌گذاری خوانده‌شده</span>
                              </button>
                            ) : (
                              <span className="text-xs text-slate-400">خوانده‌شده</span>
                            )}
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">{m.message}</p>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
);

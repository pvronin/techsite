'use client';

import React from 'react';
import { KeyRound, Search, UserPlus } from 'lucide-react';
import { formatNumber, ROLE_LABELS } from '../../shared/i18n';
import type {
  LocaleCode,
  PaginatedResult,
  UserProfile,
  UserRole,
} from '../../shared/types';
import { PaginationControls } from './AdminShared';

interface AdminUsersSectionProps {
  usersPageData: PaginatedResult<UserProfile>;
  users: UserProfile[];
  usersLoading: boolean;
  userSearch: string;
  setUserSearch: (value: string) => void;
  userRoleFilter: UserRole | 'all';
  setUserRoleFilter: (value: UserRole | 'all') => void;
  locale: LocaleCode;
  currentUser: UserProfile | null;
  setUserModalOpen: (open: boolean) => void;
  setResetPwUser: (user: UserProfile | null) => void;
  setResetPwValue: (value: string) => void;
  handleUpdateUserRole: (userId: number, role: UserRole) => Promise<void>;
  handleToggleUserActive: (user: UserProfile) => Promise<void>;
  setUserPage: (page: number) => void;
}

export const AdminUsersSection: React.FC<AdminUsersSectionProps> = ({
  usersPageData,
  users,
  usersLoading,
  userSearch,
  setUserSearch,
  userRoleFilter,
  setUserRoleFilter,
  locale,
  currentUser,
  setUserModalOpen,
  setResetPwUser,
  setResetPwValue,
  handleUpdateUserRole,
  handleToggleUserActive,
  setUserPage,
}) => (
  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">مدیریت کاربران و سطوح دسترسی</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        جستجو بر اساس ایمیل، نام کاربری، شماره تماس و نام · مجموع:{' '}
                        {formatNumber(usersPageData.total, locale)} کاربر
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUserModalOpen(true)}
                      className="px-4 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-700 whitespace-nowrap"
                    >
                      <UserPlus className="w-4 h-4" />
                      <span>کاربر / انباردار جدید</span>
                    </button>
                  </div>
  
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                    <div className="sm:col-span-8 relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        aria-label="جستجو در کاربران"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="جستجو بر اساس ایمیل، نام کاربری (username)، شماره تماس، کد ملی یا نام کامل..."
                        className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <select
                        aria-label="فیلتر نقش کاربران"
                        value={userRoleFilter}
                        onChange={(e) => setUserRoleFilter(e.target.value as UserRole | 'all')}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                      >
                        <option value="all">همه نقش‌های کاربری</option>
                        <option value="customer">{ROLE_LABELS.customer}</option>
                        <option value="warehouse_keeper">{ROLE_LABELS.warehouse_keeper}</option>
                        <option value="admin">{ROLE_LABELS.admin}</option>
                      </select>
                    </div>
                  </div>
                </div>
  
                {usersLoading ? (
                  <div className="p-8 space-y-3">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
                    ))}
                  </div>
                ) : users.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <p className="text-sm text-slate-500">کاربری با این مشخصات پیدا نشد.</p>
                    {(userSearch || userRoleFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setUserSearch('');
                          setUserRoleFilter('all');
                        }}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        پاک‌کردن فیلترها
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm text-right">
                      <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                        <tr>
                          <th className="py-3 px-4 font-semibold">نام</th>
                          <th className="py-3 px-4 font-semibold">نام کاربری / ایمیل</th>
                          <th className="py-3 px-4 font-semibold">تماس / کد ملی</th>
                          <th className="py-3 px-4 font-semibold">نقش فعلی</th>
                          <th className="py-3 px-4 font-semibold">وضعیت</th>
                          <th className="py-3 px-4 font-semibold">عملیات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {users.map((u) => (
                          <tr key={u.id}>
                            <td className="py-3 px-4 font-semibold text-slate-900">{u.fullName}</td>
                            <td className="py-3 px-4 text-xs text-slate-600 font-mono">
                              {u.username} · {u.email}
                            </td>
                            <td className="py-3 px-4 text-xs text-slate-600 font-mono tabular-nums">
                              <div dir="ltr">{u.phone || '—'}</div>
                              {u.nationalCode && (
                                <div dir="ltr" className="text-[11px] text-slate-400">
                                  {u.nationalCode}
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-4">
                              <select
                                aria-label={`نقش کاربر ${u.username}`}
                                disabled={u.id === currentUser?.id}
                                value={u.role}
                                onChange={(e) =>
                                  void handleUpdateUserRole(u.id, e.target.value as UserRole)
                                }
                                className="px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white disabled:opacity-60"
                              >
                                <option value="customer">{ROLE_LABELS.customer}</option>
                                <option value="warehouse_keeper">{ROLE_LABELS.warehouse_keeper}</option>
                                <option value="admin">{ROLE_LABELS.admin}</option>
                              </select>
                            </td>
                            <td className="py-3 px-4 text-xs">
                              <span
                                className={
                                  u.isActive ? 'text-emerald-700 font-semibold' : 'text-red-600'
                                }
                              >
                                {u.isActive ? 'فعال' : 'مسدود'}
                              </span>
                            </td>
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResetPwUser(u);
                                    setResetPwValue('');
                                  }}
                                  className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 hover:bg-slate-50 inline-flex items-center gap-1"
                                >
                                  <KeyRound className="w-3.5 h-3.5" />
                                  <span>تغییر رمز</span>
                                </button>
                                <button
                                  type="button"
                                  disabled={u.id === currentUser?.id}
                                  onClick={() => void handleToggleUserActive(u)}
                                  className="px-3 py-1.5 text-xs rounded-lg border border-slate-200 hover:bg-slate-50 disabled:opacity-40"
                                >
                                  {u.isActive ? 'غیرفعال‌سازی' : 'فعال‌سازی'}
                                </button>
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
  
                <PaginationControls
                  page={usersPageData.page}
                  totalPages={usersPageData.totalPages}
                  total={usersPageData.total}
                  locale={locale}
                  onPageChange={setUserPage}
                />
              </div>
);

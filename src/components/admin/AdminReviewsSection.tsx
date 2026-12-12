'use client';

import React from 'react';
import { CheckCircle2, Search, Trash2, X, XCircle } from 'lucide-react';
import { StarRatingDisplay } from '../StarRating';
import { PaginationControls } from './AdminShared';
import { formatDate, formatNumber } from '../../shared/i18n';
import type {
  AdminReviewRatingBand,
  AdminReviewSortOption,
  LocaleCode,
  PaginatedResult,
  Review,
  ReviewModerationStatus,
} from '../../shared/types';

interface AdminReviewsSectionProps {
  reviewsPageData: PaginatedResult<Review>;
  reviews: Review[];
  reviewsLoading: boolean;
  reviewStatusFilter: ReviewModerationStatus | 'all';
  setReviewStatusFilter: (value: ReviewModerationStatus | 'all') => void;
  reviewRatingBand: AdminReviewRatingBand;
  setReviewRatingBand: (value: AdminReviewRatingBand) => void;
  reviewSort: AdminReviewSortOption;
  setReviewSort: (value: AdminReviewSortOption) => void;
  reviewSearch: string;
  setReviewSearch: (value: string) => void;
  locale: LocaleCode;
  setReviewPage: (page: number) => void;
  handleModerateReview: (review: Review, status: ReviewModerationStatus) => Promise<void>;
  handleDeleteReview: (review: Review) => Promise<void>;
}

export const AdminReviewsSection: React.FC<AdminReviewsSectionProps> = ({
  reviewsPageData,
  reviews,
  reviewsLoading,
  reviewStatusFilter,
  setReviewStatusFilter,
  reviewRatingBand,
  setReviewRatingBand,
  reviewSort,
  setReviewSort,
  reviewSearch,
  setReviewSearch,
  locale,
  setReviewPage,
  handleModerateReview,
  handleDeleteReview,
}) => (
  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">مدیریت دیدگاه‌ها و امتیازها</h2>
                      <p className="text-xs text-slate-500 mt-0.5">
                        نظرات مشتریان پیش از تایید ادمین در سایت منتشر نمی‌شوند و به ترتیب جدیدترین برای بررسی نمایش داده می‌شوند.
                      </p>
                    </div>
                    <span className="shrink-0 px-3 py-1.5 rounded-full bg-slate-100 border border-slate-200 text-xs font-bold text-slate-700 tabular-nums">
                      {formatNumber(reviewsPageData.total, locale)} دیدگاه
                    </span>
                  </div>
  
                  {/* Reviews Filters: Status, Rating Band, Sort, Search */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3">
                    <div className="lg:col-span-4 relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        aria-label="جستجو در دیدگاه‌ها"
                        value={reviewSearch}
                        onChange={(e) => setReviewSearch(e.target.value)}
                        placeholder="جستجو در نام محصول، نویسنده، عنوان یا متن نظر..."
                        className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                      />
                    </div>
                    <div className="lg:col-span-3">
                      <select
                        aria-label="فیلتر وضعیت بررسی نظر"
                        value={reviewStatusFilter}
                        onChange={(e) =>
                          setReviewStatusFilter(e.target.value as ReviewModerationStatus | 'all')
                        }
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                      >
                        <option value="pending">در انتظار بررسی و تایید</option>
                        <option value="approved">تایید و منتشرشده</option>
                        <option value="rejected">رد شده</option>
                        <option value="all">همه دیدگاه‌ها</option>
                      </select>
                    </div>
                    <div className="lg:col-span-2">
                      <select
                        aria-label="فیلتر بازه امتیاز ستاره"
                        value={reviewRatingBand}
                        onChange={(e) => setReviewRatingBand(e.target.value as AdminReviewRatingBand)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="all">همه امتیازها</option>
                        <option value="4-5">۴ تا ۵ ستاره</option>
                        <option value="3-4">۳ تا ۴ ستاره</option>
                        <option value="2-3">۲ تا ۳ ستاره</option>
                        <option value="1-2">۱ تا ۲ ستاره</option>
                      </select>
                    </div>
                    <div className="lg:col-span-3">
                      <select
                        aria-label="مرتب‌سازی دیدگاه‌ها"
                        value={reviewSort}
                        onChange={(e) => setReviewSort(e.target.value as AdminReviewSortOption)}
                        className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                      >
                        <option value="newest">مرتب‌سازی: جدیدترین</option>
                        <option value="oldest">مرتب‌سازی: قدیمی‌ترین</option>
                        <option value="rating_desc">بیشترین امتیاز</option>
                        <option value="rating_asc">کمترین امتیاز</option>
                      </select>
                    </div>
                  </div>
                </div>
  
                <div className="p-5 sm:p-6">
                  {reviewsLoading ? (
                    <div className="space-y-3">
                      {Array.from({ length: 4 }).map((_, i) => (
                        <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />
                      ))}
                    </div>
                  ) : reviews.length === 0 ? (
                    <div className="text-center py-8 space-y-2">
                      <p className="text-sm text-slate-500">
                        {reviewStatusFilter === 'pending' && !reviewSearch && reviewRatingBand === 'all'
                          ? 'در حال حاضر دیدگاهی در صف تایید وجود ندارد.'
                          : 'دیدگاهی با این فیلترها پیدا نشد.'}
                      </p>
                      {(reviewSearch || reviewRatingBand !== 'all' || reviewStatusFilter !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setReviewSearch('');
                            setReviewRatingBand('all');
                            setReviewStatusFilter('all');
                          }}
                          className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          نمایش همه دیدگاه‌ها
                        </button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {reviews.map((rev) => (
                        <div
                          key={rev.id}
                          className={`border rounded-xl p-4 space-y-2.5 ${
                            rev.moderationStatus === 'pending'
                              ? 'border-amber-300 bg-amber-50/30'
                              : rev.moderationStatus === 'rejected'
                              ? 'border-red-200 bg-red-50/20'
                              : 'border-slate-200'
                          }`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-900">
                                <span>
                                  {rev.productTitle} —{' '}
                                  <span className="font-normal text-slate-600">{rev.authorName}</span>
                                </span>
                                <span
                                  className={`text-[11px] font-semibold px-2 py-0.5 rounded-md ${
                                    rev.moderationStatus === 'approved'
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : rev.moderationStatus === 'rejected'
                                      ? 'bg-red-100 text-red-700'
                                      : 'bg-amber-100 text-amber-800'
                                  }`}
                                >
                                  {rev.moderationStatus === 'approved'
                                    ? 'تایید و منتشرشده'
                                    : rev.moderationStatus === 'rejected'
                                    ? 'رد شده'
                                    : 'در انتظار تایید'}
                                </span>
                              </div>
                              <div className="text-xs text-slate-500 mt-0.5">
                                {formatDate(rev.createdAt, locale)}
                                {rev.title ? ` · «${rev.title}»` : ''}
                              </div>
                            </div>
  
                            <div className="flex flex-wrap items-center gap-2">
                              <StarRatingDisplay rating={rev.rating} locale={locale} />
                              {rev.moderationStatus !== 'approved' && (
                                <button
                                  type="button"
                                  onClick={() => void handleModerateReview(rev, 'approved')}
                                  className="px-2.5 py-1.5 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold inline-flex items-center gap-1"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>تایید و انتشار</span>
                                </button>
                              )}
                              {rev.moderationStatus !== 'rejected' && (
                                <button
                                  type="button"
                                  onClick={() => void handleModerateReview(rev, 'rejected')}
                                  className="px-2.5 py-1.5 text-xs rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-semibold inline-flex items-center gap-1"
                                >
                                  <XCircle className="w-3.5 h-3.5" />
                                  <span>رد کردن</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => void handleDeleteReview(rev)}
                                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-200"
                                aria-label="حذف نظر"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          <p className="text-xs text-slate-700 leading-relaxed">{rev.comment}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
  
                <PaginationControls
                  page={reviewsPageData.page}
                  totalPages={reviewsPageData.totalPages}
                  total={reviewsPageData.total}
                  locale={locale}
                  onPageChange={setReviewPage}
                />
              </div>
);

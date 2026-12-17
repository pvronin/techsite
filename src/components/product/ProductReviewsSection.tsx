'use client';

import React from 'react';
import { CheckCircle2, Edit3, MinusCircle, PlusCircle, Trash2 } from 'lucide-react';
import { formatDate, formatNumber, type TranslationDict } from '../../shared/i18n';
import type {
  AdminReviewSortOption,
  LocaleCode,
  Product,
  Review,
  UserProfile,
} from '../../shared/types';
import { StarRatingDisplay, StarRatingInput } from '../StarRating';

interface ProductReviewsSectionProps {
  product: Product;
  reviews: Review[];
  reviewsTotal: number;
  hasMoreReviews: boolean;
  loadingReviews: boolean;
  reviewRatingFilter: number | null;
  reviewSort: AdminReviewSortOption;
  onReviewRatingFilterChange: (rating: number | null) => void;
  onReviewSortChange: (sort: AdminReviewSortOption) => void;
  onLoadMoreReviews: () => void;
  myReview: Review | null;
  user: UserProfile | null;
  locale: LocaleCode;
  t: TranslationDict;
  editingMyReview: boolean;
  setEditingMyReview: (value: boolean) => void;
  rating: number;
  setRating: (value: number) => void;
  reviewTitle: string;
  setReviewTitle: (value: string) => void;
  comment: string;
  setComment: (value: string) => void;
  proInput: string;
  setProInput: (value: string) => void;
  pros: string[];
  setPros: React.Dispatch<React.SetStateAction<string[]>>;
  conInput: string;
  setConInput: (value: string) => void;
  cons: string[];
  setCons: React.Dispatch<React.SetStateAction<string[]>>;
  submittingReview: boolean;
  onAddPro: () => void;
  onAddCon: () => void;
  onSubmitReview: (e: React.FormEvent) => void;
  onDeleteMyReview: () => void;
  onOpenLogin: () => void;
}

export const ProductReviewsSection: React.FC<ProductReviewsSectionProps> = ({
  product,
  reviews,
  reviewsTotal,
  hasMoreReviews,
  loadingReviews,
  reviewRatingFilter,
  reviewSort,
  onReviewRatingFilterChange,
  onReviewSortChange,
  onLoadMoreReviews,
  myReview,
  user,
  locale,
  t,
  editingMyReview,
  setEditingMyReview,
  rating,
  setRating,
  reviewTitle,
  setReviewTitle,
  comment,
  setComment,
  proInput,
  setProInput,
  pros,
  setPros,
  conInput,
  setConInput,
  cons,
  setCons,
  submittingReview,
  onAddPro,
  onAddCon,
  onSubmitReview,
  onDeleteMyReview,
  onOpenLogin,
}) => {
  const isEn = locale === 'en';

  return (
    <section
      id="reviews-section"
      className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-8 space-y-6 sm:space-y-8"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-slate-100">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900">{t.reviewsHeading}</h2>
          <p className="text-sm text-slate-500 mt-1">{t.reviewsSubtitle}</p>
        </div>
        <div
          data-testid="review-summary-stars"
          className="bg-slate-50 border border-slate-200 rounded-xl px-5 py-3.5 flex flex-col items-center sm:items-end gap-1.5"
        >
          <StarRatingDisplay rating={product.ratingAvg} locale={locale} size="lg" />
          <div className="text-xs font-medium text-slate-600 tabular-nums">
            {formatNumber(product.reviewCount, locale)} {t.reviewsLabel}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Review Submission / User's Single Review Box */}
        <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
          {!user ? (
            <div className="space-y-3 text-center py-4">
              <p className="text-sm font-semibold text-slate-800">{t.loginToReview}</p>
              <button
                type="button"
                onClick={onOpenLogin}
                className="px-5 py-2.5 rounded-lg bg-slate-900 text-white text-sm font-medium hover:bg-blue-700"
              >
                {t.loginToAccount}
              </button>
            </div>
          ) : myReview && !editingMyReview ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  className={`flex items-center gap-2 text-sm font-bold ${
                    myReview.moderationStatus === 'rejected'
                      ? 'text-red-700'
                      : myReview.moderationStatus === 'pending'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    {myReview.moderationStatus === 'rejected'
                      ? t.myReviewRejected
                      : myReview.moderationStatus === 'pending'
                        ? t.myReviewPending
                        : t.myReviewSubmitted}
                  </span>
                </div>
                <StarRatingDisplay rating={myReview.rating} locale={locale} size="md" />
              </div>

              {myReview.moderationStatus === 'pending' && (
                <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                  {t.myReviewPendingNote}
                </p>
              )}
              {myReview.moderationStatus === 'rejected' && (
                <p className="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
                  {t.myReviewRejectedNote}
                </p>
              )}

              <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-2 text-sm">
                {myReview.title && <p className="font-bold text-slate-900">{myReview.title}</p>}
                <p className="text-slate-700">{myReview.comment}</p>
                {myReview.pros.length > 0 && (
                  <div className="pt-2">
                    <span className="text-xs font-bold text-emerald-700">{t.pros}: </span>
                    <span className="text-xs text-slate-600">{myReview.pros.join(' · ')}</span>
                  </div>
                )}
                {myReview.cons.length > 0 && (
                  <div>
                    <span className="text-xs font-bold text-red-600">{t.cons}: </span>
                    <span className="text-xs text-slate-600">{myReview.cons.join(' · ')}</span>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setEditingMyReview(true)}
                  className="flex-1 py-2 px-3 rounded-lg border border-slate-300 bg-white text-slate-800 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-100"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>{t.editMyReview}</span>
                </button>
                <button
                  type="button"
                  disabled={submittingReview}
                  onClick={onDeleteMyReview}
                  className="py-2 px-3 rounded-lg border border-red-200 bg-white text-red-600 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{t.deleteLabel}</span>
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={onSubmitReview} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-slate-900">
                  {editingMyReview ? t.editReviewHeading : t.newReviewHeading}
                </h3>
                {editingMyReview && (
                  <button
                    type="button"
                    onClick={() => setEditingMyReview(false)}
                    className="text-xs text-slate-500 hover:text-slate-800"
                  >
                    {t.cancelLabel}
                  </button>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-2">
                  {t.yourStarRating}
                </label>
                <StarRatingInput value={rating} onChange={setRating} locale={locale} />
              </div>

              <div>
                <label
                  htmlFor="review-title"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {t.reviewTitleOptional}
                </label>
                <input
                  id="review-title"
                  type="text"
                  value={reviewTitle}
                  onChange={(e) => setReviewTitle(e.target.value)}
                  placeholder={
                    isEn
                      ? 'e.g. Fast performance for coding'
                      : 'مثلاً: عملکرد بی‌نقص برای برنامه‌نویسی'
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              <div>
                <label
                  htmlFor="review-comment"
                  className="block text-xs font-semibold text-slate-700 mb-1"
                >
                  {t.reviewCommentLabel}
                </label>
                <textarea
                  id="review-comment"
                  required
                  rows={3}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder={
                    isEn
                      ? 'Share your experience with build quality and daily performance...'
                      : 'تجربه کاربری خود را درباره کیفیت ساخت، عملکرد و ارزش خرید بنویسید...'
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                />
              </div>

              {/* Pros Input */}
              <div className="space-y-2 min-w-0">
                <label htmlFor="pro-input" className="block text-xs font-semibold text-emerald-800">
                  {t.pros}
                </label>
                <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                  <input
                    id="pro-input"
                    type="text"
                    value={proInput}
                    onChange={(e) => setProInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onAddPro();
                      }
                    }}
                    placeholder={isEn ? 'e.g. Long battery life' : 'مثلاً: شارژدهی طولانی باتری'}
                    className="min-w-0 w-full flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={onAddPro}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg bg-emerald-700 text-white text-xs font-semibold hover:bg-emerald-800 whitespace-nowrap shrink-0"
                  >
                    {t.addPro}
                  </button>
                </div>
                {pros.length > 0 && (
                  <ul className="space-y-1">
                    {pros.map((item) => (
                      <li
                        key={item}
                        className="flex items-center justify-between gap-2 text-xs bg-emerald-50 text-emerald-900 px-2.5 py-1.5 rounded-md min-w-0"
                      >
                        <span className="flex items-center gap-1.5 min-w-0 break-words">
                          <PlusCircle className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                          <span className="break-words">{item}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setPros((prev) => prev.filter((x) => x !== item))}
                          className="text-emerald-700 hover:text-red-600 shrink-0"
                          aria-label={item}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Cons Input */}
              <div className="space-y-2 min-w-0">
                <label htmlFor="con-input" className="block text-xs font-semibold text-red-800">
                  {t.cons}
                </label>
                <div className="flex flex-col sm:flex-row gap-2 min-w-0">
                  <input
                    id="con-input"
                    type="text"
                    value={conInput}
                    onChange={(e) => setConInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        onAddCon();
                      }
                    }}
                    placeholder={isEn ? 'e.g. Heavy chassis' : 'مثلاً: وزن نسبتاً زیاد'}
                    className="min-w-0 w-full flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                  />
                  <button
                    type="button"
                    onClick={onAddCon}
                    className="w-full sm:w-auto px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 whitespace-nowrap shrink-0"
                  >
                    {t.addCon}
                  </button>
                </div>
                {cons.length > 0 && (
                  <ul className="space-y-1">
                    {cons.map((item) => (
                      <li
                        key={item}
                        className="flex items-center justify-between gap-2 text-xs bg-red-50 text-red-900 px-2.5 py-1.5 rounded-md min-w-0"
                      >
                        <span className="flex items-center gap-1.5 min-w-0 break-words">
                          <MinusCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                          <span className="break-words">{item}</span>
                        </span>
                        <button
                          type="button"
                          onClick={() => setCons((prev) => prev.filter((x) => x !== item))}
                          className="text-red-600 hover:text-red-900 shrink-0"
                          aria-label={item}
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              <button
                type="submit"
                disabled={submittingReview}
                className="w-full py-2.5 px-4 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {submittingReview
                  ? t.submittingReview
                  : editingMyReview
                    ? t.saveReviewChanges
                    : t.submitReviewBtn}
              </button>
            </form>
          )}
        </div>

        {/* Reviews Feed */}
        <div className="lg:col-span-7 space-y-4">
          {/* Rating filter & sorting bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 pb-3 border-b border-slate-100">
            <div
              className="flex flex-wrap items-center gap-1 sm:gap-1.5"
              role="group"
              aria-label={isEn ? 'Filter reviews by rating' : 'فیلتر بر اساس امتیاز'}
            >
              <button
                type="button"
                onClick={() => onReviewRatingFilterChange(null)}
                aria-pressed={reviewRatingFilter === null}
                className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold border transition-colors whitespace-nowrap ${
                  reviewRatingFilter === null
                    ? 'bg-slate-900 text-white border-slate-900'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {isEn ? 'All' : 'همه'} ({formatNumber(product.reviewCount, locale)})
              </button>
              {[5, 4, 3, 2, 1].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => onReviewRatingFilterChange(star)}
                  aria-pressed={reviewRatingFilter === star}
                  className={`px-2 sm:px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold border transition-colors tabular-nums whitespace-nowrap ${
                    reviewRatingFilter === star
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {formatNumber(star, locale)}★
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-slate-500 tabular-nums">
                {isEn
                  ? `${reviews.length} of ${reviewsTotal}`
                  : `نمایش ${formatNumber(reviews.length, locale)} از ${formatNumber(reviewsTotal, locale)}`}
              </span>
              <select
                aria-label={isEn ? 'Sort reviews' : 'مرتب‌سازی دیدگاه‌ها'}
                value={reviewSort}
                onChange={(e) => onReviewSortChange(e.target.value as AdminReviewSortOption)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800"
              >
                <option value="newest">{isEn ? 'Newest first' : 'جدیدترین'}</option>
                <option value="rating_desc">{isEn ? 'Highest rating' : 'بیشترین امتیاز'}</option>
                <option value="rating_asc">{isEn ? 'Lowest rating' : 'کمترین امتیاز'}</option>
                <option value="oldest">{isEn ? 'Oldest first' : 'قدیمی‌ترین'}</option>
              </select>
            </div>
          </div>

          {loadingReviews && reviews.length === 0 ? (
            <div className="border border-slate-200 rounded-xl p-10 text-center text-xs text-slate-500">
              {isEn ? 'Loading reviews...' : 'در حال دریافت دیدگاه‌ها...'}
            </div>
          ) : reviews.length === 0 ? (
            <div className="border border-dashed border-slate-200 rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-800">
                {reviewRatingFilter !== null
                  ? isEn
                    ? `No ${reviewRatingFilter}-star reviews yet`
                    : `دیدگاهی با امتیاز ${formatNumber(reviewRatingFilter, locale)} ستاره ثبت نشده است`
                  : t.noReviewsYet}
              </p>
              <p className="text-xs text-slate-500">{t.beFirstReview}</p>
            </div>
          ) : (
            <>
              {reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="border border-slate-200/90 rounded-2xl p-4 sm:p-5 space-y-3 hover:border-slate-300 transition-colors bg-white"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-4">
                    <div className="min-w-0">
                      <h4 className="text-sm font-bold text-slate-900 leading-snug">
                        {rev.title || (isEn ? 'Customer Review' : 'دیدگاه کاربر')}
                      </h4>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {rev.authorName} · {formatDate(rev.createdAt, locale)}
                      </div>
                    </div>
                    <div className="shrink-0">
                      <StarRatingDisplay rating={rev.rating} locale={locale} size="md" />
                    </div>
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">{rev.comment}</p>

                  {(rev.pros.length > 0 || rev.cons.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-100 text-xs">
                      {rev.pros.length > 0 && (
                        <div className="space-y-1.5 bg-emerald-50/55 border border-emerald-200/60 rounded-xl p-3">
                          <div className="font-bold text-emerald-800">{t.pros}</div>
                          <ul className="space-y-1 text-slate-700">
                            {rev.pros.map((p) => (
                              <li key={p} className="flex items-center gap-1.5">
                                <PlusCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                <span>{p}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {rev.cons.length > 0 && (
                        <div className="space-y-1.5 bg-red-50/55 border border-red-200/60 rounded-xl p-3">
                          <div className="font-bold text-red-800">{t.cons}</div>
                          <ul className="space-y-1 text-slate-700">
                            {rev.cons.map((c) => (
                              <li key={c} className="flex items-center gap-1.5">
                                <MinusCircle className="w-3.5 h-3.5 text-red-600 shrink-0" />
                                <span>{c}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              ))}

              {hasMoreReviews && (
                <div className="pt-2 flex justify-center">
                  <button
                    type="button"
                    disabled={loadingReviews}
                    onClick={onLoadMoreReviews}
                    className="px-5 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50 active:scale-[0.98] disabled:opacity-50 transition-all"
                  >
                    {loadingReviews
                      ? isEn
                        ? 'Loading...'
                        : 'در حال بارگذاری...'
                      : isEn
                        ? `Load more reviews (${reviewsTotal - reviews.length} remaining)`
                        : `مشاهده نظرات بیشتر (${formatNumber(reviewsTotal - reviews.length, locale)} نظر دیگر)`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
};

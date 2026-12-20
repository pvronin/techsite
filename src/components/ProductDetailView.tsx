'use client';

import React from 'react';
import { useAuthStore, useCartStore, useTaxonomyStore, useUiStore } from '../context/StoreContext';
import { getCategoryLabel } from '../shared/i18n';
import type { PaginatedResult, Product, Review } from '../shared/types';
import { ProductGallerySection } from './ProductGallerySection';
import { ProductBreadcrumb } from './product/ProductBreadcrumb';
import { ProductMobileStickyBar, ProductPurchasePanel } from './product/ProductPurchasePanel';
import { ProductReviewsSection } from './product/ProductReviewsSection';
import { useProductDetail } from './product/hooks/useProductDetail';
import { ScrollReveal } from './ui/ScrollReveal';

export const ProductDetailView: React.FC<{
  slugOrId: string;
  initialProduct?: Product;
  initialReviews?: Review[];
  initialReviewsPage?: PaginatedResult<Review>;
  breadcrumbSlot?: React.ReactNode;
  specsSlot?: React.ReactNode;
}> = ({
  slugOrId,
  initialProduct,
  initialReviews,
  initialReviewsPage,
  breadcrumbSlot,
  specsSlot,
}) => {
  const { user, bookmarkIds, stockAlerts, toggleBookmark, toggleStockAlert } = useAuthStore();
  const { compareIds, toggleCompare, addToCart } = useCartStore();
  const { categories } = useTaxonomyStore();
  const { locale, t, navigate, openAuthModal } = useUiStore();

  const detail = useProductDetail({
    slugOrId,
    initialProduct,
    initialReviews,
    initialReviewsPage,
  });

  if (detail.notFound) {
    return (
      <main className="max-w-lg mx-auto my-16 bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-4">
        <h1 className="text-2xl font-extrabold text-slate-900">{t.notFoundTitle}</h1>
        <p className="text-sm text-slate-600">{t.notFoundSubtitle}</p>
        <div className="flex justify-center gap-3">
          <button
            type="button"
            onClick={() => navigate({ view: 'store' })}
            className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700"
          >
            {t.goStore}
          </button>
          <button
            type="button"
            onClick={() => navigate({ view: 'home' })}
            className="px-5 py-2.5 rounded-xl border border-slate-200 text-slate-800 text-sm font-semibold"
          >
            {t.goHome}
          </button>
        </div>
      </main>
    );
  }

  if (detail.loading || !detail.product) {
    return (
      <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          <div className="lg:col-span-7 aspect-[4/3] avatech-shimmer rounded-2xl border border-slate-200" />
          <div className="lg:col-span-5 h-96 avatech-shimmer rounded-2xl border border-slate-200" />
        </div>
      </main>
    );
  }

  const product = detail.product;
  const categoryName = getCategoryLabel(product.category, categories, locale);
  const isBookmarked = bookmarkIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);
  const isAlertSubscribed = stockAlerts.some(
    (a) => a.productId === product.id && a.status === 'pending'
  );
  const activeImage = detail.galleryImages[detail.selectedImageIndex] || product.imageUrl;

  return (
    <>
      <main className="max-w-[1320px] mx-auto px-4 sm:px-6 pt-8 pb-28 md:pb-12 space-y-12">
        {breadcrumbSlot ?? (
          <ProductBreadcrumb
            productTitle={product.title}
            productSku={product.sku}
            categorySlug={product.category}
            categoryName={categoryName}
            t={t}
            onNavigate={navigate}
          />
        )}

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-7 space-y-8">
            <ProductGallerySection
              product={product}
              galleryImages={detail.galleryImages}
              activeImage={activeImage}
              selectedImageIndex={detail.selectedImageIndex}
              onSelectImage={(index) => {
                detail.setSelectedImageIndex(index);
                detail.setImgError(false);
              }}
              imgError={detail.imgError}
              onImageError={() => detail.setImgError(true)}
              locale={locale}
            />
            {specsSlot}
          </div>

          <ProductPurchasePanel
            product={product}
            categoryName={categoryName}
            locale={locale}
            t={t}
            qty={detail.qty}
            setQty={detail.setQty}
            isCompared={isCompared}
            isBookmarked={isBookmarked}
            isAlertSubscribed={isAlertSubscribed}
            onAddToCart={() => addToCart(product, detail.qty)}
            onToggleCompare={() => toggleCompare(product.id)}
            onToggleBookmark={() => void toggleBookmark(product.id)}
            onToggleStockAlert={() => void toggleStockAlert(product.id)}
          />
        </section>

        <ScrollReveal direction="up">
          <ProductReviewsSection
            product={product}
            reviews={detail.reviews}
            reviewsTotal={detail.reviewsTotal}
            hasMoreReviews={detail.hasMoreReviews}
            loadingReviews={detail.loadingReviews}
            reviewRatingFilter={detail.reviewRatingFilter}
            reviewSort={detail.reviewSort}
            onReviewRatingFilterChange={detail.onReviewRatingFilterChange}
            onReviewSortChange={detail.onReviewSortChange}
            onLoadMoreReviews={detail.onLoadMoreReviews}
            myReview={detail.myReview}
            user={user}
            locale={locale}
            t={t}
            editingMyReview={detail.editingMyReview}
            setEditingMyReview={detail.setEditingMyReview}
            rating={detail.rating}
            setRating={detail.setRating}
            reviewTitle={detail.reviewTitle}
            setReviewTitle={detail.setReviewTitle}
            comment={detail.comment}
            setComment={detail.setComment}
            proInput={detail.proInput}
            setProInput={detail.setProInput}
            pros={detail.pros}
            setPros={detail.setPros}
            conInput={detail.conInput}
            setConInput={detail.setConInput}
            cons={detail.cons}
            setCons={detail.setCons}
            submittingReview={detail.submittingReview}
            onAddPro={detail.addProItem}
            onAddCon={detail.addConItem}
            onSubmitReview={detail.handleReviewSubmit}
            onDeleteMyReview={() => void detail.handleDeleteMyReview()}
            onOpenLogin={() => openAuthModal('login')}
          />
        </ScrollReveal>
      </main>

      <ProductMobileStickyBar
        product={product}
        locale={locale}
        t={t}
        isAlertSubscribed={isAlertSubscribed}
        onAddToCart={() => addToCart(product, detail.qty)}
        onToggleStockAlert={() => void toggleStockAlert(product.id)}
      />
    </>
  );
};

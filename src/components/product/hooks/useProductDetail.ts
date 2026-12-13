'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthStore, useCatalogStore, useUiStore } from '../../../context/StoreContext';
import { api } from '../../../services/api';
import type {
  AdminReviewSortOption,
  PaginatedResult,
  Product,
  Review,
} from '../../../shared/types';

export function useProductDetail({
  slugOrId,
  initialProduct,
  initialReviews = [],
  initialReviewsPage,
}: {
  slugOrId: string;
  initialProduct?: Product;
  initialReviews?: Review[];
  initialReviewsPage?: PaginatedResult<Review>;
}) {
  const { user } = useAuthStore();
  const { refreshProducts } = useCatalogStore();
  const { locale, openAuthModal, showToast } = useUiStore();

  const [product, setProduct] = useState<Product | null>(initialProduct ?? null);
  const [reviewsPage, setReviewsPage] = useState<PaginatedResult<Review>>(
    initialReviewsPage ?? {
      items: initialReviews,
      total: initialReviews.length,
      page: 1,
      pageSize: 5,
      totalPages: 1,
    }
  );
  const [reviewRatingFilter, setReviewRatingFilter] = useState<number | null>(null);
  const [reviewSort, setReviewSort] = useState<AdminReviewSortOption>('newest');
  const [loadingReviews, setLoadingReviews] = useState(false);

  const [myReview, setMyReview] = useState<Review | null>(null);
  const [loading, setLoading] = useState(!initialProduct);
  const [notFound, setNotFound] = useState(false);
  const [qty, setQty] = useState(1);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [imgError, setImgError] = useState(false);

  const [editingMyReview, setEditingMyReview] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [comment, setComment] = useState('');
  const [proInput, setProInput] = useState('');
  const [pros, setPros] = useState<string[]>([]);
  const [conInput, setConInput] = useState('');
  const [cons, setCons] = useState<string[]>([]);
  const [submittingReview, setSubmittingReview] = useState(false);

  const lastHydratedSlugRef = useRef<string | null>(initialProduct ? slugOrId : null);
  const lastFetchedUserIdRef = useRef<number | null>(null);

  const applyMyReviewState = useCallback((mine: Review | null) => {
    setMyReview(mine);
    if (mine) {
      setRating(mine.rating);
      setReviewTitle(mine.title);
      setComment(mine.comment);
      setPros(mine.pros);
      setCons(mine.cons);
    } else {
      setRating(5);
      setReviewTitle('');
      setComment('');
      setPros([]);
      setCons([]);
    }
    setEditingMyReview(false);
  }, []);

  const loadDetail = useCallback(
    async (backgroundOnly = false) => {
      if (!backgroundOnly) {
        setLoading(true);
        setNotFound(false);
        setSelectedImageIndex(0);
        setImgError(false);
      }
      try {
        const data = await api.getProductDetail(slugOrId);
        setProduct(data.product);
        if (data.reviewsPage) {
          setReviewsPage(data.reviewsPage);
        } else {
          setReviewsPage({
            items: data.reviews,
            total: data.reviews.length,
            page: 1,
            pageSize: Math.max(5, data.reviews.length || 5),
            totalPages: 1,
          });
        }
        applyMyReviewState(data.myReview);
      } catch {
        if (!backgroundOnly) {
          setNotFound(true);
        }
      } finally {
        if (!backgroundOnly) {
          setLoading(false);
        }
      }
    },
    [slugOrId, applyMyReviewState]
  );

  useEffect(() => {
    const currentUserId = user?.id ?? null;
    if (lastHydratedSlugRef.current === slugOrId && initialProduct) {
      if (currentUserId !== null && lastFetchedUserIdRef.current !== currentUserId) {
        lastFetchedUserIdRef.current = currentUserId;
        void loadDetail(true);
      } else if (currentUserId === null) {
        lastFetchedUserIdRef.current = null;
      }
      return;
    }
    lastHydratedSlugRef.current = slugOrId;
    lastFetchedUserIdRef.current = currentUserId;
    void loadDetail(false);
  }, [slugOrId, initialProduct, user?.id, loadDetail]);

  const fetchReviewsPage = useCallback(
    async (options: {
      page: number;
      rating: number | null;
      sort: AdminReviewSortOption;
      append?: boolean;
    }) => {
      setLoadingReviews(true);
      try {
        const res = await api.getProductReviews(slugOrId, {
          page: options.page,
          pageSize: 5,
          rating: options.rating,
          sort: options.sort,
        });
        setReviewsPage((prev) =>
          options.append
            ? {
                ...res,
                items: [
                  ...prev.items,
                  ...res.items.filter(
                    (item) => !prev.items.some((existing) => existing.id === item.id)
                  ),
                ],
              }
            : res
        );
      } catch {
        showToast(locale === 'en' ? 'Failed to load reviews' : 'خطا در دریافت دیدگاه‌ها', 'error');
      } finally {
        setLoadingReviews(false);
      }
    },
    [slugOrId, showToast, locale]
  );

  const handleReviewFilterChange = useCallback(
    (nextRating: number | null) => {
      setReviewRatingFilter(nextRating);
      void fetchReviewsPage({ page: 1, rating: nextRating, sort: reviewSort, append: false });
    },
    [fetchReviewsPage, reviewSort]
  );

  const handleReviewSortChange = useCallback(
    (nextSort: AdminReviewSortOption) => {
      setReviewSort(nextSort);
      void fetchReviewsPage({ page: 1, rating: reviewRatingFilter, sort: nextSort, append: false });
    },
    [fetchReviewsPage, reviewRatingFilter]
  );

  const handleLoadMoreReviews = useCallback(() => {
    if (loadingReviews || reviewsPage.page >= reviewsPage.totalPages) return;
    void fetchReviewsPage({
      page: reviewsPage.page + 1,
      rating: reviewRatingFilter,
      sort: reviewSort,
      append: true,
    });
  }, [
    fetchReviewsPage,
    loadingReviews,
    reviewsPage.page,
    reviewsPage.totalPages,
    reviewRatingFilter,
    reviewSort,
  ]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const list = product.images?.length ? product.images : [product.imageUrl];
    return Array.from(new Set(list.filter(Boolean)));
  }, [product]);

  const addProItem = useCallback(() => {
    const clean = proInput.trim();
    if (!clean || pros.includes(clean)) return;
    setPros((prev) => [...prev, clean]);
    setProInput('');
  }, [proInput, pros]);

  const addConItem = useCallback(() => {
    const clean = conInput.trim();
    if (!clean || cons.includes(clean)) return;
    setCons((prev) => [...prev, clean]);
    setConInput('');
  }, [conInput, cons]);

  const handleReviewSubmit = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      if (!product) return;
      if (!user) {
        openAuthModal('login');
        return;
      }
      setSubmittingReview(true);
      try {
        const payload = { rating, title: reviewTitle, comment, pros, cons };
        const res = editingMyReview
          ? await api.updateReview(product.id, payload)
          : await api.submitReview(product.id, payload);

        setProduct(res.product);
        setMyReview(res.review);
        setEditingMyReview(false);
        await Promise.all([
          refreshProducts(),
          fetchReviewsPage({
            page: 1,
            rating: reviewRatingFilter,
            sort: reviewSort,
            append: false,
          }),
        ]);
        showToast(
          res.message ||
            (locale === 'en'
              ? 'Review saved and awaiting admin approval'
              : 'دیدگاه شما ثبت شد و پس از تایید مدیریت در سایت منتشر خواهد شد'),
          'success'
        );
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'خطا در ثبت نظر', 'error');
      } finally {
        setSubmittingReview(false);
      }
    },
    [
      product,
      user,
      openAuthModal,
      rating,
      reviewTitle,
      comment,
      pros,
      cons,
      editingMyReview,
      refreshProducts,
      fetchReviewsPage,
      reviewRatingFilter,
      reviewSort,
      showToast,
      locale,
    ]
  );

  const handleDeleteMyReview = useCallback(async () => {
    if (!product) return;
    setSubmittingReview(true);
    try {
      const res = await api.deleteMyReview(product.id);
      setProduct(res.product);
      applyMyReviewState(null);
      await Promise.all([
        refreshProducts(),
        fetchReviewsPage({ page: 1, rating: reviewRatingFilter, sort: reviewSort, append: false }),
      ]);
      showToast(locale === 'en' ? 'Your review was deleted' : 'نظر شما حذف شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف نظر', 'error');
    } finally {
      setSubmittingReview(false);
    }
  }, [
    product,
    applyMyReviewState,
    refreshProducts,
    fetchReviewsPage,
    reviewRatingFilter,
    reviewSort,
    showToast,
    locale,
  ]);

  return {
    product,
    reviews: reviewsPage.items,
    reviewsTotal: reviewsPage.total,
    hasMoreReviews: reviewsPage.page < reviewsPage.totalPages,
    loadingReviews,
    reviewRatingFilter,
    reviewSort,
    onReviewRatingFilterChange: handleReviewFilterChange,
    onReviewSortChange: handleReviewSortChange,
    onLoadMoreReviews: handleLoadMoreReviews,
    myReview,
    loading,
    notFound,
    qty,
    setQty,
    selectedImageIndex,
    setSelectedImageIndex,
    imgError,
    setImgError,
    galleryImages,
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
    addProItem,
    addConItem,
    handleReviewSubmit,
    handleDeleteMyReview,
  };
}

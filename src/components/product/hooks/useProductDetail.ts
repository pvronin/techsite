'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuthStore, useCatalogStore, useUiStore } from '../../../context/StoreContext';
import { api } from '../../../services/api';
import type { Product, Review } from '../../../shared/types';

export function useProductDetail({
  slugOrId,
  initialProduct,
  initialReviews = [],
}: {
  slugOrId: string;
  initialProduct?: Product;
  initialReviews?: Review[];
}) {
  const { user } = useAuthStore();
  const { refreshProducts } = useCatalogStore();
  const { locale, openAuthModal, showToast } = useUiStore();

  const [product, setProduct] = useState<Product | null>(initialProduct ?? null);
  const [reviews, setReviews] = useState<Review[]>(initialReviews);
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
        setReviews(data.reviews);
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
        setReviews(res.reviews);
        setMyReview(res.review);
        setEditingMyReview(false);
        await refreshProducts();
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
      setReviews(res.reviews);
      applyMyReviewState(null);
      await refreshProducts();
      showToast(locale === 'en' ? 'Your review was deleted' : 'نظر شما حذف شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف نظر', 'error');
    } finally {
      setSubmittingReview(false);
    }
  }, [product, applyMyReviewState, refreshProducts, showToast, locale]);

  return {
    product,
    reviews,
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

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bell,
  BellRing,
  Bookmark,
  Calculator,
  CheckCircle2,
  Clock,
  Cpu,
  Edit3,
  Flame,
  Minus,
  MinusCircle,
  Plus,
  PlusCircle,
  ShieldCheck,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
} from 'lucide-react';
import { useAuthStore, useCatalogStore, useCartStore, useTaxonomyStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import {
  formatCountdownParts,
  getEffectivePrice,
  getProductDiscountPercent,
  getStockState,
} from '../shared/catalog';
import {
  type InstallmentTermMonths,
  calculateAllInstallmentPlans,
} from '../shared/installments';
import { formatDate, formatNumber, formatPrice, getCategoryLabel } from '../shared/i18n';
import { routeToPath } from '../shared/routing';
import type { LocaleCode, Product, Review } from '../shared/types';
import { CountdownTimer } from './CountdownTimer';
import { SeoHead } from './SeoHead';
import { StarRatingDisplay, StarRatingInput } from './StarRating';

const SPEC_LABELS: Record<LocaleCode, Record<string, string>> = {
  fa: {
    processor: 'پردازنده (CPU)',
    ram: 'حافظه رم (RAM)',
    storage: 'حافظه داخلی',
    display: 'نمایشگر',
    gpu: 'پردازنده گرافیکی (GPU)',
    camera: 'دوربین',
    battery: 'باتری و شارژ',
    connectivity: 'اتصالات و شبکه',
    weight: 'وزن',
    os: 'سیستم‌عامل',
    warranty: 'گارانتی',
  },
  en: {
    processor: 'Processor (CPU)',
    ram: 'Memory (RAM)',
    storage: 'Internal Storage',
    display: 'Display',
    gpu: 'Graphics (GPU)',
    camera: 'Camera',
    battery: 'Battery & Charging',
    connectivity: 'Connectivity',
    weight: 'Weight',
    os: 'Operating System',
    warranty: 'Warranty',
  },
  ar: {
    processor: 'المعالج (CPU)',
    ram: 'الذاكرة (RAM)',
    storage: 'السعة التخزينية',
    display: 'الشاشة',
    gpu: 'معالج الرسوميات',
    camera: 'الكاميرا',
    battery: 'البطارية والشحن',
    connectivity: 'الاتصالات',
    weight: 'الوزن',
    os: 'نظام التشغيل',
    warranty: 'الضمان',
  },
};

export const ProductDetailView: React.FC<{ slugOrId: string }> = ({ slugOrId }) => {
  const { user, bookmarkIds, stockAlerts, toggleBookmark, toggleStockAlert } = useAuthStore();
  const { compareIds, toggleCompare, addToCart } = useCartStore();
  const { refreshProducts } = useCatalogStore();
  const { categories } = useTaxonomyStore();
  const { settings, locale, t, navigate, openAuthModal, showToast } = useUiStore();

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [myReview, setMyReview] = useState<Review | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [qty, setQty] = useState(1);
  const [selectedTerm, setSelectedTerm] = useState<InstallmentTermMonths>(3);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);
  const [imgError, setImgError] = useState(false);

  // Review Form State
  const [editingMyReview, setEditingMyReview] = useState(false);
  const [rating, setRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [comment, setComment] = useState('');
  const [proInput, setProInput] = useState('');
  const [pros, setPros] = useState<string[]>([]);
  const [conInput, setConInput] = useState('');
  const [cons, setCons] = useState<string[]>([]);
  const [submittingReview, setSubmittingReview] = useState(false);

  const loadDetail = useCallback(async () => {
    setLoading(true);
    setNotFound(false);
    setSelectedImageIndex(0);
    setImgError(false);
    try {
      const data = await api.getProductDetail(slugOrId);
      setProduct(data.product);
      setReviews(data.reviews);
      setMyReview(data.myReview);
      if (data.myReview) {
        setRating(data.myReview.rating);
        setReviewTitle(data.myReview.title);
        setComment(data.myReview.comment);
        setPros(data.myReview.pros);
        setCons(data.myReview.cons);
        setEditingMyReview(false);
      } else {
        setRating(5);
        setReviewTitle('');
        setComment('');
        setPros([]);
        setCons([]);
        setEditingMyReview(false);
      }
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [slugOrId]);

  useEffect(() => {
    void loadDetail();
  }, [loadDetail]);

  const galleryImages = useMemo(() => {
    if (!product) return [];
    const list = product.images?.length ? product.images : [product.imageUrl];
    return Array.from(new Set(list.filter(Boolean)));
  }, [product]);

  const jsonLd = useMemo(() => {
    if (!product) return undefined;
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const effective = getEffectivePrice(product);
    return [
      {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.title,
        description: product.description,
        sku: product.sku,
        image: galleryImages.map((img) => (img.startsWith('http') ? img : `${origin}${img}`)),
        brand: {
          '@type': 'Brand',
          name: product.brand,
        },
        offers: {
          '@type': 'Offer',
          url: `${origin}${routeToPath({ view: 'product', slugOrId: product.slug })}`,
          priceCurrency: 'IRR',
          price: effective * 10,
          availability:
            product.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
        },
        ...(product.reviewCount > 0
          ? {
              aggregateRating: {
                '@type': 'AggregateRating',
                ratingValue: product.ratingAvg,
                reviewCount: product.reviewCount,
                bestRating: 5,
                worstRating: 0,
              },
            }
          : {}),
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: t.navHome, item: `${origin}/` },
          {
            '@type': 'ListItem',
            position: 2,
            name: getCategoryLabel(product.category, categories, locale),
            item: `${origin}${routeToPath({ view: 'category', categorySlug: product.category })}`,
          },
          {
            '@type': 'ListItem',
            position: 3,
            name: product.title,
            item: `${origin}${routeToPath({ view: 'product', slugOrId: product.slug })}`,
          },
        ],
      },
    ];
  }, [product, galleryImages, categories, locale, t.navHome]);

  const addProItem = () => {
    const clean = proInput.trim();
    if (!clean || pros.includes(clean)) return;
    setPros((prev) => [...prev, clean]);
    setProInput('');
  };

  const addConItem = () => {
    const clean = conInput.trim();
    if (!clean || cons.includes(clean)) return;
    setCons((prev) => [...prev, clean]);
    setConInput('');
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (!user) {
      openAuthModal('login');
      return;
    }
    setSubmittingReview(true);
    try {
      const payload = {
        rating,
        title: reviewTitle,
        comment,
        pros,
        cons,
      };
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
  };

  const handleDeleteMyReview = async () => {
    if (!product) return;
    setSubmittingReview(true);
    try {
      const res = await api.deleteMyReview(product.id);
      setProduct(res.product);
      setReviews(res.reviews);
      setMyReview(null);
      setRating(5);
      setReviewTitle('');
      setComment('');
      setPros([]);
      setCons([]);
      setEditingMyReview(false);
      await refreshProducts();
      showToast(locale === 'en' ? 'Your review was deleted' : 'نظر شما حذف شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف نظر', 'error');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (notFound) {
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

  if (loading || !product) {
    return (
      <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-10">
        <div className="bg-white border border-slate-200 rounded-2xl p-10 h-96 animate-pulse" />
      </main>
    );
  }

  const isEn = locale === 'en';
  const categoryName = getCategoryLabel(product.category, categories, locale);
  const isBookmarked = bookmarkIds.includes(product.id);
  const isCompared = compareIds.includes(product.id);
  const isAlertSubscribed = stockAlerts.some(
    (a) => a.productId === product.id && a.status === 'pending'
  );
  const effectivePrice = getEffectivePrice(product);
  const discountPct = getProductDiscountPercent(product);
  const stockState = getStockState(product.stock, product.lowStockThreshold);
  const activeImage = galleryImages[selectedImageIndex] || product.imageUrl;
  const specLabelMap = SPEC_LABELS[locale] || SPEC_LABELS.fa;
  const hasActiveFlash = Boolean(
    product.flashSale && !formatCountdownParts(product.flashSale.endsAt).expired
  );

  return (
    <main className="max-w-[1320px] mx-auto px-4 sm:px-6 py-8 space-y-12">
      <SeoHead
        title={`${product.title} | ${settings.storeName || t.brandName}`}
        description={product.subtitle || product.description.slice(0, 155)}
        canonicalPath={routeToPath({ view: 'product', slugOrId: product.slug })}
        ogImage={galleryImages[0]}
        jsonLd={jsonLd}
      />

      {/* Semantic Breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-2 sm:gap-4">
        <nav
          aria-label="Breadcrumb"
          className="flex flex-wrap items-center gap-x-1.5 gap-y-1 min-w-0 max-w-full text-[11px] sm:text-xs text-slate-500"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'home' });
            }}
            className="hover:text-slate-900 whitespace-nowrap"
          >
            {t.navHome}
          </a>
          <span aria-hidden="true">/</span>
          <a
            href="/shop"
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'store' });
            }}
            className="hover:text-slate-900 whitespace-nowrap"
          >
            {t.navStore}
          </a>
          <span aria-hidden="true">/</span>
          <a
            href={routeToPath({ view: 'category', categorySlug: product.category })}
            onClick={(e) => {
              e.preventDefault();
              navigate({ view: 'category', categorySlug: product.category });
            }}
            className="hover:text-slate-900 whitespace-nowrap"
          >
            {categoryName}
          </a>
          <span aria-hidden="true">/</span>
          <span className="text-slate-900 font-semibold truncate min-w-0 max-w-[165px] sm:max-w-[300px]">
            {product.title}
          </span>
        </nav>

        <div className="text-[11px] sm:text-xs text-slate-500 font-mono tabular-nums shrink-0">
          SKU: {product.sku}
        </div>
      </div>

      {/* Contiguous Purchase Module */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Multi-image Gallery & Specs */}
        <div className="lg:col-span-7 space-y-8">
          <div className="space-y-3">
            <div className="border border-slate-200 rounded-2xl overflow-hidden aspect-[4/3] flex items-center justify-center bg-slate-100">
              {!imgError ? (
                <img
                  src={activeImage}
                  alt={`${product.title} - ${formatNumber(selectedImageIndex + 1, locale)}`}
                  loading="eager"
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  onError={() => setImgError(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-400">
                  <Cpu className="w-12 h-12 mb-2" />
                  <span>{product.title}</span>
                </div>
              )}
            </div>

            {/* Interactive Thumbnail Strip */}
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {galleryImages.map((imgUrl, idx) => (
                <button
                  key={`${imgUrl}-${idx}`}
                  type="button"
                  onClick={() => {
                    setSelectedImageIndex(idx);
                    setImgError(false);
                  }}
                  className={`w-24 aspect-[4/3] rounded-xl overflow-hidden border-2 shrink-0 transition-all bg-slate-100 ${
                    selectedImageIndex === idx
                      ? 'border-blue-700 ring-2 ring-blue-700/20'
                      : 'border-slate-200 opacity-75 hover:opacity-100'
                  }`}
                  aria-label={`${idx + 1}`}
                  aria-pressed={selectedImageIndex === idx}
                >
                  <img
                    src={imgUrl}
                    alt={`${product.title} ${idx + 1}`}
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-5">
            <h2 className="text-lg font-bold text-slate-900">{t.specsHeading}</h2>
            <p className="text-sm text-slate-600 leading-relaxed">{product.description}</p>

            <div className="divide-y divide-slate-100 border-t border-slate-100 pt-2">
              {Object.entries(product.specs).map(([key, val]) => {
                if (!val) return null;
                return (
                  <div
                    key={key}
                    className="py-3 grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 text-sm"
                  >
                    <span className="text-slate-500 font-medium">
                      {specLabelMap[key] || key}
                    </span>
                    <span dir="auto" className="sm:col-span-2 text-slate-900 font-medium min-w-0 break-words">
                      {val}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Purchase Box */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6 lg:sticky lg:top-24">
          {hasActiveFlash && product.flashSale && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-red-700">
                <Flame className="w-4 h-4 shrink-0" />
                <span>{product.flashSale.campaignTitle}</span>
              </div>
              <CountdownTimer endsAt={product.flashSale.endsAt} locale={locale} compact />
            </div>
          )}

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
              <span>
                {categoryName} · {product.brand}
              </span>
              <a href="#reviews-section" className="hover:opacity-80">
                <StarRatingDisplay
                  rating={product.ratingAvg}
                  count={product.reviewCount}
                  locale={locale}
                  size="md"
                />
              </a>
            </div>
            <h1 className="text-2xl font-extrabold text-slate-900 leading-snug">
              {product.title}
            </h1>
            <p className="text-sm text-slate-500">{product.subtitle}</p>
          </div>

          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-500">{t.availabilityLabel}</span>
              <span
                className={`text-sm font-semibold ${
                  stockState === 'out_of_stock'
                    ? 'text-red-600'
                    : stockState === 'low_stock'
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {stockState === 'out_of_stock'
                  ? t.outOfStock
                  : stockState === 'low_stock'
                  ? `${t.lowStockOnly} ${formatNumber(product.stock, locale)} ${t.unitsLabel}`
                  : `${t.inStock} (${formatNumber(product.stock, locale)} ${t.unitsLabel})`}
              </span>
            </div>

            {discountPct > 0 && (
              <div className="flex items-center justify-between text-sm text-slate-400">
                <span>{t.originalPrice}</span>
                <div className="flex items-center gap-2">
                  <span className="line-through tabular-nums">
                    {formatPrice(product.price, locale)}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-red-600 text-white text-xs font-bold tabular-nums">
                    {formatNumber(discountPct, locale)}
                    {isEn ? '%' : '٪'}
                  </span>
                </div>
              </div>
            )}

            <div className="flex items-baseline justify-between">
              <span className="text-sm font-medium text-slate-700">{t.salePrice}</span>
              <span className="text-2xl font-extrabold text-slate-900 tabular-nums">
                {formatPrice(effectivePrice, locale)}
              </span>
            </div>
          </div>

          {/* Quantity & Actions */}
          <div className="space-y-3 pt-2">
            {product.stock > 0 && (
              <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5">
                <span className="text-sm font-medium text-slate-700">{t.quantityLabel}</span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setQty((prev) => Math.max(1, prev - 1))}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                    aria-label="-"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-8 text-center font-bold tabular-nums text-slate-900">
                    {formatNumber(qty, locale)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQty((prev) => Math.min(product.stock, prev + 1))}
                    className="w-8 h-8 rounded-lg bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                    aria-label="+"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            <div className="space-y-2.5">
              {product.stock <= 0 ? (
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => void toggleStockAlert(product.id)}
                    aria-pressed={isAlertSubscribed}
                    className={`w-full py-3.5 px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors border ${
                      isAlertSubscribed
                        ? 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100'
                        : 'bg-slate-900 border-slate-900 text-white hover:bg-blue-700 hover:border-blue-700'
                    }`}
                  >
                    {isAlertSubscribed ? (
                      <BellRing className="w-4 h-4 shrink-0" />
                    ) : (
                      <Bell className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {isAlertSubscribed ? t.notifySubscribed : t.notifyMeWhenAvailable}
                    </span>
                  </button>
                  <p className="text-[11px] text-slate-500 text-center">
                    {isEn
                      ? 'As soon as our warehouse restocks this SKU, a notification appears in your account bell & profile.'
                      : 'به‌محض افزایش موجودی در انبار، اعلان فوری در زنگوله حساب کاربری و پروفایل شما فعال می‌شود.'}
                  </p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => addToCart(product, qty)}
                  className="w-full py-3.5 px-5 rounded-xl text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors bg-blue-700 text-white hover:bg-blue-800"
                >
                  <ShoppingBag className="w-4 h-4 shrink-0" />
                  <span>{t.addToCart}</span>
                </button>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => toggleCompare(product.id)}
                  className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    isCompared
                      ? 'bg-blue-700 text-white border-blue-700'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                  aria-pressed={isCompared}
                  title={t.compareAction}
                >
                  <ArrowLeftRight className="w-4 h-4 shrink-0" />
                  <span>{isCompared ? t.compared : t.compareAdd}</span>
                </button>

                <button
                  type="button"
                  onClick={() => void toggleBookmark(product.id)}
                  className={`px-3 py-2.5 rounded-xl border text-xs sm:text-sm font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                    isBookmarked
                      ? 'bg-slate-900 text-white border-slate-900'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                  aria-pressed={isBookmarked}
                  title={t.bookmark}
                >
                  <Bookmark className={`w-4 h-4 shrink-0 ${isBookmarked ? 'fill-current' : ''}`} />
                  <span>{isBookmarked ? t.bookmarked : t.bookmark}</span>
                </button>
              </div>
            </div>
          </div>

          {/* Stock Status & Estimated Delivery Mini-Card (Never exposes internal warehouse shelf location) */}
          <div
            data-testid="delivery-eta-mini-card"
            className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                <Clock className="w-4 h-4 text-blue-700 shrink-0" />
                <span>{t.deliveryCardTitle}</span>
              </div>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                  stockState === 'out_of_stock'
                    ? 'bg-red-100 text-red-700'
                    : stockState === 'low_stock'
                    ? 'bg-amber-100 text-amber-800'
                    : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {stockState === 'out_of_stock'
                  ? t.outOfStock
                  : stockState === 'low_stock'
                  ? `${t.lowStockOnly} ${formatNumber(product.stock, locale)} ${t.unitsLabel}`
                  : t.inStock}
              </span>
            </div>

            <p className="text-xs font-medium text-slate-700">
              {product.stock > 0 ? t.deliveryReadyDispatch : t.deliveryRestockWait}
            </p>

            <ul className="space-y-1.5 text-[11px] text-slate-600 pt-2 border-t border-slate-200/80">
              <li className="flex items-start gap-2">
                <Truck className="w-3.5 h-3.5 text-blue-700 shrink-0 mt-0.5" />
                <span>{t.etaTehranLabel}</span>
              </li>
              <li className="flex items-start gap-2">
                <Truck className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span>{t.etaMashhadLabel}</span>
              </li>
              <li className="flex items-start gap-2">
                <Truck className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" />
                <span>{t.etaNationwideLabel}</span>
              </li>
              <li className="flex items-start gap-2">
                <Store className="w-3.5 h-3.5 text-emerald-700 shrink-0 mt-0.5" />
                <span>{t.etaPickupLabel}</span>
              </li>
            </ul>
          </div>

          {/* In-Person Store Installment Calculator */}
          {(() => {
            const baseCash = effectivePrice * Math.max(1, product.stock > 0 ? qty : 1);
            const plans = calculateAllInstallmentPlans(baseCash);
            const activePlan = plans.find((p) => p.months === selectedTerm) || plans[0];
            return (
              <div
                data-testid="pdp-installment-calculator"
                className="bg-blue-50/60 border border-blue-200 rounded-xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold text-slate-900">
                    <Calculator className="w-4 h-4 text-blue-700 shrink-0" />
                    <span>{t.installmentTitle}</span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {plans.map((plan) => {
                    const selected = plan.months === activePlan.months;
                    return (
                      <button
                        key={plan.months}
                        type="button"
                        onClick={() => setSelectedTerm(plan.months)}
                        aria-pressed={selected}
                        className={`py-2 px-2 rounded-lg text-xs font-bold border transition-colors tabular-nums ${
                          selected
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        {formatNumber(plan.months, locale)} {t.installmentMonthsUnit} (+
                        {formatNumber(plan.surchargePercent, locale)}
                        {isEn ? '%' : '٪'})
                      </button>
                    );
                  })}
                </div>

                <div className="bg-white border border-blue-100 rounded-lg p-3 space-y-1.5 text-xs">
                  <div className="flex justify-between text-slate-500">
                    <span>{t.installmentBaseLabel}</span>
                    <span className="tabular-nums font-medium">
                      {formatPrice(activePlan.baseAmount, locale)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>
                      {t.installmentSurchargeLabel} (+{formatNumber(activePlan.surchargePercent, locale)}
                      {isEn ? '%' : '٪'})
                    </span>
                    <span className="tabular-nums font-semibold">
                      +{formatPrice(activePlan.surchargeAmount, locale)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-700">
                    <span>{t.installmentTotalLabel}</span>
                    <span className="tabular-nums font-bold text-slate-900">
                      {formatPrice(activePlan.totalPayable, locale)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-1.5 border-t border-slate-100 text-blue-800 font-extrabold">
                    <span>{t.installmentMonthlyLabel}</span>
                    <span className="tabular-nums">
                      {formatPrice(activePlan.monthlyPayment, locale)}
                    </span>
                  </div>
                </div>

                <p className="text-[11px] text-slate-600 leading-relaxed">
                  {t.installmentOnlyNote}
                </p>
              </div>
            );
          })()}

          <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs text-slate-600">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>{product.specs.warranty || t.warrantyTrust}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Truck className="w-4 h-4 text-blue-700 shrink-0" />
              <span>{t.safeShippingTrust}</span>
            </div>
          </div>
        </aside>
      </section>

      {/* Reviews & 0-5 Visual Star Rating Section */}
      <section
        id="reviews-section"
        className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-8"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100">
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
                  onClick={() => openAuthModal('login')}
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
                    onClick={() => void handleDeleteMyReview()}
                    className="py-2 px-3 rounded-lg border border-red-200 bg-white text-red-600 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-red-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{t.deleteLabel}</span>
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleReviewSubmit} className="space-y-4">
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
                  <label htmlFor="review-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    {t.reviewTitleOptional}
                  </label>
                  <input
                    id="review-title"
                    type="text"
                    value={reviewTitle}
                    onChange={(e) => setReviewTitle(e.target.value)}
                    placeholder={isEn ? 'e.g. Fast performance for coding' : 'مثلاً: عملکرد بی‌نقص برای برنامه‌نویسی'}
                    className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-lg"
                  />
                </div>

                <div>
                  <label htmlFor="review-comment" className="block text-xs font-semibold text-slate-700 mb-1">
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
                          addProItem();
                        }
                      }}
                      placeholder={isEn ? 'e.g. Long battery life' : 'مثلاً: شارژدهی طولانی باتری'}
                      className="min-w-0 w-full flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={addProItem}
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
                            aria-label={`${item}`}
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
                          addConItem();
                        }
                      }}
                      placeholder={isEn ? 'e.g. Heavy chassis' : 'مثلاً: وزن نسبتاً زیاد'}
                      className="min-w-0 w-full flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={addConItem}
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
                          className="flex items-center justify-between text-xs bg-red-50 text-red-900 px-2.5 py-1.5 rounded-md"
                        >
                          <span className="flex items-center gap-1.5">
                            <MinusCircle className="w-3.5 h-3.5 text-red-600" />
                            {item}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCons((prev) => prev.filter((x) => x !== item))}
                            className="text-red-600 hover:text-red-900"
                            aria-label={`${item}`}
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
            {reviews.length === 0 ? (
              <div className="border border-dashed border-slate-200 rounded-xl p-10 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">{t.noReviewsYet}</p>
                <p className="text-xs text-slate-500">{t.beFirstReview}</p>
              </div>
            ) : (
              reviews.map((rev) => (
                <article
                  key={rev.id}
                  className="border border-slate-200 rounded-xl p-5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div>
                      <h4 className="text-sm font-bold text-slate-900">
                        {rev.title || (isEn ? 'Customer Review' : 'دیدگاه کاربر')}
                      </h4>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {rev.authorName} · {formatDate(rev.createdAt, locale)}
                      </div>
                    </div>
                    <StarRatingDisplay rating={rev.rating} locale={locale} size="md" />
                  </div>

                  <p className="text-sm text-slate-700 leading-relaxed">{rev.comment}</p>

                  {(rev.pros.length > 0 || rev.cons.length > 0) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-100 text-xs">
                      {rev.pros.length > 0 && (
                        <div className="space-y-1.5">
                          <div className="font-bold text-emerald-700">{t.pros}</div>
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
                        <div className="space-y-1.5">
                          <div className="font-bold text-red-700">{t.cons}</div>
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
              ))
            )}
          </div>
        </div>
      </section>
    </main>
  );
};

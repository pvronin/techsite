'use client';

import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  Boxes,
  ClipboardList,
  Flame,
  History,
  Image as ImageIcon,
  Inbox,
  Layers,
  MessageSquare,
  RotateCcw,
  ScrollText,
  Send,
  Settings,
  ShieldCheck,
  Tag,
  Truck,
  Users,
} from 'lucide-react';
import { useAuthStore, useCatalogStore, useUiStore } from '../context/StoreContext';
import { api } from '../services/api';
import { formatNumber } from '../shared/i18n';
import { HERO_BANNER_PRESETS } from '../shared/admin-constants';
import type {
  AdminProductSortField,
  HeroBanner,
  Order,
  OrderStatus,
  Product,
  Review,
  ReviewModerationStatus,
  SpecOptionType,
  UserProfile,
  UserRole,
} from '../shared/types';
import { optimizeImageFile } from '../utils/imageOptimize';
import { InvoiceModal } from './InvoiceModal';
import { AdminProductFormModal, type ProductModalRequest } from './admin/AdminProductFormModal';
import { AdminCreateUserModal, AdminResetPasswordModal } from './admin/AdminUserModals';
import { useAdminRemoteData, type AdminSection } from './admin/useAdminRemoteData';

const AdminOverviewSection = React.lazy(() =>
  import('./admin/AdminOverviewSection').then((module) => ({
    default: module.AdminOverviewSection,
  }))
);

const AdminProductsSection = React.lazy(() =>
  import('./admin/AdminProductsSection').then((module) => ({
    default: module.AdminProductsSection,
  }))
);

const AdminSuppliersSection = React.lazy(() =>
  import('./admin/AdminSuppliersSection').then((module) => ({
    default: module.AdminSuppliersSection,
  }))
);

const AdminLogsSection = React.lazy(() =>
  import('./admin/AdminLogsSection').then((module) => ({
    default: module.AdminLogsSection,
  }))
);

const AdminAuditSection = React.lazy(() =>
  import('./admin/AdminAuditSection').then((module) => ({
    default: module.AdminAuditSection,
  }))
);

const AdminMessagesSection = React.lazy(() =>
  import('./admin/AdminMessagesSection').then((module) => ({
    default: module.AdminMessagesSection,
  }))
);

const AdminOrdersSection = React.lazy(() =>
  import('./admin/AdminOrdersSection').then((module) => ({
    default: module.AdminOrdersSection,
  }))
);

const AdminUsersSection = React.lazy(() =>
  import('./admin/AdminUsersSection').then((module) => ({
    default: module.AdminUsersSection,
  }))
);

const AdminReviewsSection = React.lazy(() =>
  import('./admin/AdminReviewsSection').then((module) => ({
    default: module.AdminReviewsSection,
  }))
);

const AdminCouponsSection = React.lazy(() =>
  import('./admin/AdminCouponsSection').then((module) => ({
    default: module.AdminCouponsSection,
  }))
);

const AdminCampaignsSection = React.lazy(() =>
  import('./admin/AdminCampaignsSection').then((module) => ({
    default: module.AdminCampaignsSection,
  }))
);

const AdminBannersSection = React.lazy(() =>
  import('./admin/AdminBannersSection').then((module) => ({
    default: module.AdminBannersSection,
  }))
);

const AdminTaxonomySection = React.lazy(() =>
  import('./admin/AdminTaxonomySection').then((module) => ({
    default: module.AdminTaxonomySection,
  }))
);

const AdminReturnsSection = React.lazy(() =>
  import('./admin/AdminReturnsSection').then((module) => ({
    default: module.AdminReturnsSection,
  }))
);

const AdminTelegramSection = React.lazy(() =>
  import('./admin/AdminTelegramSection').then((module) => ({
    default: module.AdminTelegramSection,
  }))
);

const AdminSettingsSection = React.lazy(() =>
  import('./admin/AdminSettingsSection').then((module) => ({
    default: module.AdminSettingsSection,
  }))
);

export const AdminPanel: React.FC = () => {
  const { user: currentUser } = useAuthStore();
  const { refreshProducts, refreshBanners } = useCatalogStore();
  const { locale, navigate, refreshSettings, showToast } = useUiStore();

  const {
    section,
    setSection,
    loading,
    overview,
    storeConfig,
    setStoreConfig,
    productsPageData,
    productsLoading,
    prodSearch,
    setProdSearch,
    prodStockFilter,
    setProdStockFilter,
    prodSortBy,
    setProdSortBy,
    prodSortDir,
    setProdSortDir,
    prodPage,
    setProdPage,
    ordersPageData,
    ordersLoading,
    orderSearch,
    setOrderSearch,
    orderStatusFilter,
    setOrderStatusFilter,
    orderPage,
    setOrderPage,
    usersPageData,
    usersLoading,
    userSearch,
    setUserSearch,
    userRoleFilter,
    setUserRoleFilter,
    userPage,
    setUserPage,
    reviewsPageData,
    reviewsLoading,
    reviewStatusFilter,
    setReviewStatusFilter,
    reviewRatingBand,
    setReviewRatingBand,
    reviewSort,
    setReviewSort,
    reviewSearch,
    setReviewSearch,
    reviewPage,
    setReviewPage,
    supportPageData,
    supportLoading,
    supportStatusFilter,
    setSupportStatusFilter,
    supportSearch,
    setSupportSearch,
    supportPage,
    setSupportPage,
    messages,
    replyDrafts,
    setReplyDrafts,
    replyingTicketId,
    setReplyingTicketId,
    logsPageData,
    logsLoading,
    logExactDate,
    setLogExactDate,
    logFromDate,
    setLogFromDate,
    logToDate,
    setLogToDate,
    logSearch,
    setLogSearch,
    logPage,
    setLogPage,
    taxonomyCategories,
    setTaxonomyCategories,
    taxonomyBrands,
    setTaxonomyBrands,
    taxonomySpecs,
    setTaxonomySpecs,
    coupons,
    setCoupons,
    campaigns,
    setCampaigns,
    campaignCatalog,
    setCampaignCatalog,
    adminBanners,
    bannersLoading,
    auditPageData,
    auditLoading,
    auditEntityFilter,
    setAuditEntityFilter,
    auditSearch,
    setAuditSearch,
    auditPage,
    setAuditPage,
    orderTrackingDrafts,
    setOrderTrackingDrafts,
    products,
    orders,
    users,
    reviews,
    supportTickets,
    logs,
    fetchOverviewAndTaxonomy,
    refreshOverviewCounts,
    fetchProductsSection,
    fetchCouponsSection,
    fetchCampaignsSection,
    fetchOrdersSection,
    fetchUsersSection,
    fetchReviewsSection,
    fetchSupportSection,
    fetchLogsSection,
    fetchBannersSection,
    fetchAuditSection,
  } = useAdminRemoteData(showToast);

  // Chart display mode stays with the overview presentation.
  const [chartMode, setChartMode] = useState<'daily' | 'monthly'>('daily');

  // Banner editor state stays local to the admin presentation layer.
  const [editingBanner, setEditingBanner] = useState<HeroBanner | null>(null);
  const [bannerTitle, setBannerTitle] = useState('');
  const [bannerKicker, setBannerKicker] = useState('');
  const [bannerSubtitle, setBannerSubtitle] = useState('');
  const [bannerCtaLabel, setBannerCtaLabel] = useState('مشاهده پیشنهادها');
  const [bannerCtaPath, setBannerCtaPath] = useState('/deals');
  const [bannerImageUrl, setBannerImageUrl] = useState(HERO_BANNER_PRESETS[0].url);
  const [bannerSortOrder, setBannerSortOrder] = useState('0');
  const [bannerActive, setBannerActive] = useState(true);
  const [bannerUploading, setBannerUploading] = useState(false);

  // Taxonomy Creation Forms
  const [catSlug, setCatSlug] = useState('');
  const [catName, setCatName] = useState('');
  const [catPrefix, setCatPrefix] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [brandName, setBrandName] = useState('');
  const [brandSkuCode, setBrandSkuCode] = useState('');
  const [specType, setSpecType] = useState<SpecOptionType>('ram');
  const [specValue, setSpecValue] = useState('');

  // Coupon Creation Form
  const [couponCode, setCouponCode] = useState('');
  const [couponType, setCouponType] = useState<'percent' | 'fixed'>('percent');
  const [couponValue, setCouponValue] = useState('10');
  const [couponMinOrder, setCouponMinOrder] = useState('0');
  const [couponMaxDiscount, setCouponMaxDiscount] = useState('');
  const [couponUsageLimit, setCouponUsageLimit] = useState('');
  const [couponPerUserLimit, setCouponPerUserLimit] = useState('');
  const [couponExpiresAt, setCouponExpiresAt] = useState('');

  // Flash Campaign Creation Form
  const [campTitle, setCampTitle] = useState('');
  const [campDesc, setCampDesc] = useState('');
  const [campStartsAt, setCampStartsAt] = useState(() =>
    new Date(Date.now() - 5 * 60 * 1000).toISOString().slice(0, 16)
  );
  const [campEndsAt, setCampEndsAt] = useState(() =>
    new Date(Date.now() + 72 * 3600 * 1000).toISOString().slice(0, 16)
  );
  const [campActive, setCampActive] = useState(true);
  const [campSelection, setCampSelection] = useState<
    Record<number, { selected: boolean; flashPrice: string }>
  >({});

  // Product Form Modal Request
  const modalKeyRef = useRef(0);
  const [productModalRequest, setProductModalRequest] = useState<ProductModalRequest | null>(null);

  // User / Reset Password / Order Invoice Modal State
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [resetPwUser, setResetPwUser] = useState<UserProfile | null>(null);
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const toggleProductSort = (field: AdminProductSortField) => {
    if (prodSortBy === field) {
      setProdSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setProdSortBy(field);
      setProdSortDir(field === 'title' || field === 'sku' || field === 'category' ? 'asc' : 'desc');
    }
  };

  const openCreateProduct = () => {
    modalKeyRef.current += 1;
    setProductModalRequest({ key: modalKeyRef.current, mode: 'create', product: null });
  };

  const openEditProduct = (p: Product) => {
    modalKeyRef.current += 1;
    setProductModalRequest({ key: modalKeyRef.current, mode: 'edit', product: p });
  };

  const openDuplicateProduct = (p: Product) => {
    modalKeyRef.current += 1;
    setProductModalRequest({ key: modalKeyRef.current, mode: 'duplicate', product: p });
  };

  const handleProductSaved = async () => {
    await Promise.all([
      refreshOverviewCounts(),
      refreshProducts(),
      section === 'products' ? fetchProductsSection() : Promise.resolve(),
    ]);
  };

  const handleDeleteProduct = async (p: Product) => {
    try {
      await api.deleteAdminProduct(p.id);
      await Promise.all([refreshOverviewCounts(), refreshProducts(), fetchProductsSection()]);
      showToast(`محصول «${p.title}» حذف شد`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف محصول', 'error');
    }
  };

  const handleToggleProductActive = async (p: Product) => {
    try {
      await api.updateAdminProduct(p.id, { isActive: !p.isActive });
      await Promise.all([refreshOverviewCounts(), refreshProducts(), fetchProductsSection()]);
      showToast(p.isActive ? `محصول «${p.title}» مخفی شد` : `محصول «${p.title}» فعال شد`, 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت محصول', 'error');
    }
  };

  const handleBulkPriceAdjustment = async (payload: {
    percent: number;
    productIds?: number[];
  }): Promise<boolean> => {
    try {
      const result = await api.bulkAdjustAdminProductPrices(payload);
      await Promise.all([refreshProducts(), fetchProductsSection(), refreshOverviewCounts()]);
      showToast(result.message, 'success');
      return true;
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تعدیل گروهی قیمت محصولات', 'error');
      return false;
    }
  };

  // Taxonomy Handlers
  const handleCreateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminCategory({
        slug: catSlug,
        name: catName,
        skuPrefix: catPrefix,
        description: catDesc,
      });
      setCatSlug('');
      setCatName('');
      setCatPrefix('');
      setCatDesc('');
      await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
      showToast('دسته‌بندی جدید اضافه شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت دسته‌بندی', 'error');
    }
  };

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminBrand({ name: brandName, skuCode: brandSkuCode });
      setBrandName('');
      setBrandSkuCode('');
      await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
      showToast('برند جدید به لیست برندها اضافه شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت برند', 'error');
    }
  };

  const handleCreateSpecOption = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminSpecOption({ specType, value: specValue });
      setSpecValue('');
      await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
      showToast('مقدار استاندارد به مشخصات اضافه شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت ویژگی', 'error');
    }
  };

  // Coupon Handlers
  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.createAdminCoupon({
        code: couponCode,
        discountType: couponType,
        discountValue: Number(couponValue),
        minOrderAmount: Number(couponMinOrder) || 0,
        maxDiscountAmount: couponMaxDiscount ? Number(couponMaxDiscount) : null,
        usageLimit: couponUsageLimit ? Number(couponUsageLimit) : null,
        perUserLimit: couponPerUserLimit ? Number(couponPerUserLimit) : null,
        expiresAt: couponExpiresAt ? new Date(couponExpiresAt).toISOString() : null,
      });
      setCouponCode('');
      setCouponValue('10');
      setCouponMinOrder('0');
      setCouponMaxDiscount('');
      setCouponUsageLimit('');
      setCouponPerUserLimit('');
      setCouponExpiresAt('');
      await fetchCouponsSection();
      showToast('کد تخفیف جدید ساخته شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ساخت کد تخفیف', 'error');
    }
  };

  // Flash Campaign Handlers
  const toggleCampaignProduct = (product: Product) => {
    setCampSelection((prev) => {
      const curr = prev[product.id];
      if (curr?.selected) {
        return { ...prev, [product.id]: { ...curr, selected: false } };
      }
      const suggested =
        curr?.flashPrice ||
        String(
          Math.round((product.price * 0.9) / 10000) * 10000 ||
            Math.max(1000, product.price - 100000)
        );
      return {
        ...prev,
        [product.id]: { selected: true, flashPrice: suggested },
      };
    });
  };

  const setCampaignItemFlashPrice = (productId: number, value: string) => {
    setCampSelection((prev) => ({
      ...prev,
      [productId]: { selected: true, flashPrice: value },
    }));
  };

  const setCampaignItemDiscountPct = (product: Product, pctValue: string) => {
    const pct = Math.min(90, Math.max(1, Number(pctValue) || 0));
    const computed = Math.max(1000, Math.round((product.price * (100 - pct)) / 100));
    setCampSelection((prev) => ({
      ...prev,
      [product.id]: { selected: true, flashPrice: String(computed) },
    }));
  };

  const handleCreateCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    const selectedItems = Object.entries(campSelection)
      .filter(([, entry]) => entry.selected)
      .map(([pid, entry]) => ({
        productId: Number(pid),
        flashPrice: Number(entry.flashPrice),
      }));

    if (selectedItems.length === 0) {
      showToast('لطفاً حداقل یک محصول را برای جشنواره تخفیف انتخاب کنید', 'error');
      return;
    }

    const catalogList = campaignCatalog.length > 0 ? campaignCatalog : products;
    for (const item of selectedItems) {
      const prod = catalogList.find((p) => p.id === item.productId);
      if (
        !prod ||
        !Number.isFinite(item.flashPrice) ||
        item.flashPrice <= 0 ||
        item.flashPrice >= prod.price
      ) {
        showToast(
          `قیمت ویژه «${prod?.title || item.productId}» باید کمتر از قیمت اصلی محصول باشد`,
          'error'
        );
        return;
      }
    }

    try {
      await api.createAdminCampaign({
        title: campTitle,
        description: campDesc,
        startsAt: new Date(campStartsAt).toISOString(),
        endsAt: new Date(campEndsAt).toISOString(),
        isActive: campActive,
        items: selectedItems,
      });
      setCampTitle('');
      setCampDesc('');
      setCampSelection({});
      await Promise.all([fetchCampaignsSection(), refreshProducts()]);
      showToast('جشنواره تخفیف گروهی زمان‌دار با موفقیت ایجاد شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ایجاد جشنواره تخفیف', 'error');
    }
  };

  const handleUpdateUserRole = async (userId: number, role: UserRole) => {
    try {
      await api.updateAdminUser(userId, { role });
      await fetchUsersSection();
      showToast('نقش کاربر به‌روزرسانی شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر نقش', 'error');
    }
  };

  const handleToggleUserActive = async (target: UserProfile) => {
    try {
      await api.updateAdminUser(target.id, { isActive: !target.isActive });
      await fetchUsersSection();
      showToast(target.isActive ? 'حساب کاربری غیرفعال شد' : 'حساب کاربری فعال شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت حساب', 'error');
    }
  };

  const handleOrderStatusChange = async (orderId: number, status: OrderStatus) => {
    try {
      await api.updateAdminOrder(orderId, {
        status,
        trackingCode: orderTrackingDrafts[orderId] ?? '',
      });
      await Promise.all([fetchOrdersSection(), refreshOverviewCounts()]);
      showToast('وضعیت سفارش به‌روزرسانی شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت سفارش', 'error');
    }
  };

  const handleSaveOrderTracking = async (order: Order) => {
    try {
      await api.updateAdminOrder(order.id, {
        status: order.status,
        trackingCode: orderTrackingDrafts[order.id] ?? '',
      });
      await fetchOrdersSection();
      showToast(`کد رهگیری سفارش ${order.orderNumber} ذخیره شد`, 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره کد رهگیری', 'error');
    }
  };

  const handleModerateReview = async (rev: Review, moderationStatus: ReviewModerationStatus) => {
    try {
      await api.moderateAdminReview(rev.id, moderationStatus);
      await Promise.all([fetchReviewsSection(), refreshOverviewCounts(), refreshProducts()]);
      showToast(
        moderationStatus === 'approved'
          ? 'دیدگاه تایید و در صفحه محصول منتشر شد'
          : moderationStatus === 'rejected'
            ? 'دیدگاه رد شد و در فروشگاه نمایش داده نمی‌شود'
            : 'وضعیت دیدگاه به در انتظار بررسی برگشت',
        moderationStatus === 'approved' ? 'success' : 'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در مدیریت نظر', 'error');
    }
  };

  const handleDeleteReview = async (rev: Review) => {
    try {
      await api.deleteAdminReview(rev.id);
      await Promise.all([fetchReviewsSection(), refreshOverviewCounts(), refreshProducts()]);
      showToast('نظر حذف شد', 'info');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در حذف نظر', 'error');
    }
  };

  const handleReplyTicket = async (ticketId: number) => {
    const draft = (replyDrafts[ticketId] || '').trim();
    if (!draft) {
      showToast('متن پاسخ پشتیبانی را بنویسید', 'error');
      return;
    }
    setReplyingTicketId(ticketId);
    try {
      await api.replyAdminSupportTicket(ticketId, draft);
      await Promise.all([fetchSupportSection(), refreshOverviewCounts()]);
      showToast('پاسخ پشتیبانی ثبت شد و در حساب کاربری مشتری نمایش داده می‌شود', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ثبت پاسخ', 'error');
    } finally {
      setReplyingTicketId(null);
    }
  };

  const resetBannerForm = () => {
    setEditingBanner(null);
    setBannerTitle('');
    setBannerKicker('');
    setBannerSubtitle('');
    setBannerCtaLabel('مشاهده پیشنهادها');
    setBannerCtaPath('/deals');
    setBannerImageUrl(HERO_BANNER_PRESETS[0].url);
    setBannerSortOrder(String(adminBanners.length));
    setBannerActive(true);
  };

  const handleEditBanner = (b: HeroBanner) => {
    setEditingBanner(b);
    setBannerTitle(b.title);
    setBannerKicker(b.kicker);
    setBannerSubtitle(b.subtitle);
    setBannerCtaLabel(b.ctaLabel);
    setBannerCtaPath(b.ctaPath);
    setBannerImageUrl(b.imageUrl);
    setBannerSortOrder(String(b.sortOrder));
    setBannerActive(b.isActive);
  };

  const handleUploadBannerImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBannerUploading(true);
    try {
      const optimized = await optimizeImageFile(file, { maxDimension: 1800, quality: 0.84 });
      if (optimized.optimizedBytes > 2.5 * 1024 * 1024) {
        showToast('حجم تصویر بنر بیش از حد مجاز است', 'error');
        return;
      }
      const res = await api.uploadProductImage(optimized.dataUrl);
      setBannerImageUrl(res.url);
      showToast('تصویر بنر بهینه‌سازی و آپلود شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در آپلود تصویر بنر', 'error');
    } finally {
      setBannerUploading(false);
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        title: bannerTitle,
        kicker: bannerKicker,
        subtitle: bannerSubtitle,
        ctaLabel: bannerCtaLabel,
        ctaPath: bannerCtaPath.trim().startsWith('/') ? bannerCtaPath.trim() : '/shop',
        imageUrl: bannerImageUrl,
        sortOrder: Number(bannerSortOrder) || 0,
        isActive: bannerActive,
      };
      if (editingBanner) {
        await api.updateAdminBanner(editingBanner.id, payload);
        showToast('بنر اسلایدر ویرایش شد', 'success');
      } else {
        await api.createAdminBanner(payload);
        showToast('بنر جدید به اسلایدر صفحه اصلی اضافه شد', 'success');
      }
      resetBannerForm();
      await Promise.all([fetchBannersSection(), refreshBanners()]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره بنر', 'error');
    }
  };

  const unreadMessagesCount =
    (overview?.openSupportTickets ?? 0) + (overview?.unreadContactMessages ?? 0);
  const pendingReviewsCount = overview?.pendingReviews ?? 0;
  const openReturnsCount = overview?.openReturnsCount ?? 0;

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'نمای کلی و داشبورد فروش', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'products', label: 'مدیریت محصولات', icon: <Boxes className="w-4 h-4" /> },
    { id: 'suppliers', label: 'تأمین‌کنندگان و همگام‌سازی', icon: <Truck className="w-4 h-4" /> },
    { id: 'taxonomy', label: 'دسته، برند و ویژگی‌ها', icon: <Layers className="w-4 h-4" /> },
    { id: 'coupons', label: 'کدهای تخفیف', icon: <Tag className="w-4 h-4" /> },
    { id: 'campaigns', label: 'تخفیف‌های گروهی زمان‌دار', icon: <Flame className="w-4 h-4" /> },
    { id: 'banners', label: 'بنرهای اسلایدر صفحه اصلی', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'orders', label: 'مدیریت سفارش‌ها', icon: <ClipboardList className="w-4 h-4" /> },
    {
      id: 'returns',
      label:
        openReturnsCount > 0
          ? `مرجوعی و گارانتی (${formatNumber(openReturnsCount, locale)})`
          : 'مرجوعی و گارانتی',
      icon: <RotateCcw className="w-4 h-4" />,
    },
    { id: 'users', label: 'کاربران و نقش‌ها', icon: <Users className="w-4 h-4" /> },
    {
      id: 'reviews',
      label:
        pendingReviewsCount > 0
          ? `مدیریت نظرات (${formatNumber(pendingReviewsCount, locale)})`
          : 'مدیریت نظرات',
      icon: <MessageSquare className="w-4 h-4" />,
    },
    {
      id: 'messages',
      label:
        unreadMessagesCount > 0
          ? `پیام‌های پشتیبانی (${formatNumber(unreadMessagesCount, locale)})`
          : 'پیام‌های پشتیبانی',
      icon: <Inbox className="w-4 h-4" />,
    },
    { id: 'logs', label: 'گزارش گردش انبار', icon: <History className="w-4 h-4" /> },
    { id: 'telegram', label: 'ربات تلگرام و اعلان‌ها', icon: <Send className="w-4 h-4" /> },
    { id: 'audit', label: 'تاریخچه تغییرات مدیر', icon: <ScrollText className="w-4 h-4" /> },
    { id: 'settings', label: 'تنظیمات و زبان‌ها', icon: <Settings className="w-4 h-4" /> },
  ];

  return (
    <main className="avatech-admin-shell w-full min-h-screen px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-6 items-start">
        {/* Sidebar */}
        <aside className="avatech-admin-sidebar bg-white border border-slate-200 rounded-2xl p-4 space-y-2 lg:sticky lg:top-6 min-w-0">
          <div className="px-3 py-2 border-b border-slate-100 mb-2 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="flex items-center gap-2 text-blue-700 font-extrabold text-base">
                  <ShieldCheck className="w-5 h-5" />
                  <span>پنل مدیریت کل</span>
                </div>
                <p className="text-xs text-slate-500 mt-0.5 truncate">
                  {currentUser?.fullName} · مدیر سیستم
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => navigate({ view: 'home' })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-900 hover:text-white hover:border-slate-900 text-xs font-semibold text-slate-700 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <ArrowRight className="w-3.5 h-3.5" />
              <span>بازگشت به فروشگاه / صفحه اصلی</span>
            </button>
          </div>

          <nav
            className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0 scroll-px-2 snap-x"
            aria-label="بخش‌های پنل مدیریت"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={section === item.id ? 'page' : undefined}
                onClick={() => setSection(item.id)}
                className={`min-h-11 snap-start lg:w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2.5 text-start transition-colors whitespace-nowrap lg:whitespace-normal shrink-0 ${
                  section === item.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                <span className="shrink-0">{item.icon}</span>
                <span className="min-w-0 leading-snug">{item.label}</span>
              </button>
            ))}
          </nav>
        </aside>

        {/* Main Workspace */}
        <section className="min-w-0 space-y-6">
          {loading ? (
            <div className="bg-white border border-slate-200 rounded-2xl h-96 animate-pulse" />
          ) : section === 'overview' && overview ? (
            <React.Suspense
              fallback={
                <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminOverviewSection
                overview={overview}
                taxonomyCategories={taxonomyCategories}
                locale={locale}
                chartMode={chartMode}
                onChartModeChange={setChartMode}
                onSectionChange={setSection}
                onCreateProduct={openCreateProduct}
                onCreateUser={() => {
                  setSection('users');
                  setUserModalOpen(true);
                }}
              />
            </React.Suspense>
          ) : section === 'products' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminProductsSection
                productsPageData={productsPageData}
                products={products}
                productsLoading={productsLoading}
                locale={locale}
                taxonomyCategories={taxonomyCategories}
                prodSearch={prodSearch}
                setProdSearch={setProdSearch}
                prodStockFilter={prodStockFilter}
                setProdStockFilter={setProdStockFilter}
                prodSortBy={prodSortBy}
                prodSortDir={prodSortDir}
                toggleProductSort={toggleProductSort}
                openCreateProduct={openCreateProduct}
                handleToggleProductActive={handleToggleProductActive}
                openEditProduct={openEditProduct}
                openDuplicateProduct={openDuplicateProduct}
                handleDeleteProduct={handleDeleteProduct}
                setProdPage={setProdPage}
                onBulkPriceAdjustment={handleBulkPriceAdjustment}
              />
            </React.Suspense>
          ) : section === 'suppliers' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminSuppliersSection locale={locale} showToast={showToast} />
            </React.Suspense>
          ) : section === 'taxonomy' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminTaxonomySection
                taxonomyCategories={taxonomyCategories}
                taxonomyBrands={taxonomyBrands}
                taxonomySpecs={taxonomySpecs}
                catSlug={catSlug}
                setCatSlug={setCatSlug}
                catName={catName}
                setCatName={setCatName}
                catPrefix={catPrefix}
                setCatPrefix={setCatPrefix}
                catDesc={catDesc}
                setCatDesc={setCatDesc}
                brandName={brandName}
                setBrandName={setBrandName}
                brandSkuCode={brandSkuCode}
                setBrandSkuCode={setBrandSkuCode}
                specType={specType}
                setSpecType={setSpecType}
                specValue={specValue}
                setSpecValue={setSpecValue}
                handleCreateCategory={handleCreateCategory}
                handleCreateBrand={handleCreateBrand}
                handleCreateSpecOption={handleCreateSpecOption}
                fetchOverviewAndTaxonomy={fetchOverviewAndTaxonomy}
                refreshProducts={refreshProducts}
                showToast={showToast}
              />
            </React.Suspense>
          ) : section === 'coupons' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminCouponsSection
                coupons={coupons}
                couponCode={couponCode}
                setCouponCode={setCouponCode}
                couponType={couponType}
                setCouponType={setCouponType}
                couponValue={couponValue}
                setCouponValue={setCouponValue}
                couponMinOrder={couponMinOrder}
                setCouponMinOrder={setCouponMinOrder}
                couponMaxDiscount={couponMaxDiscount}
                setCouponMaxDiscount={setCouponMaxDiscount}
                couponUsageLimit={couponUsageLimit}
                setCouponUsageLimit={setCouponUsageLimit}
                couponPerUserLimit={couponPerUserLimit}
                setCouponPerUserLimit={setCouponPerUserLimit}
                couponExpiresAt={couponExpiresAt}
                setCouponExpiresAt={setCouponExpiresAt}
                handleCreateCoupon={handleCreateCoupon}
                fetchCouponsSection={fetchCouponsSection}
                showToast={showToast}
                locale={locale}
              />
            </React.Suspense>
          ) : section === 'campaigns' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminCampaignsSection
                campaigns={campaigns}
                campaignCatalog={campaignCatalog}
                products={products}
                campSelection={campSelection}
                campTitle={campTitle}
                setCampTitle={setCampTitle}
                campDesc={campDesc}
                setCampDesc={setCampDesc}
                campStartsAt={campStartsAt}
                setCampStartsAt={setCampStartsAt}
                campEndsAt={campEndsAt}
                setCampEndsAt={setCampEndsAt}
                campActive={campActive}
                setCampActive={setCampActive}
                handleCreateCampaign={handleCreateCampaign}
                toggleCampaignProduct={toggleCampaignProduct}
                setCampaignItemFlashPrice={setCampaignItemFlashPrice}
                setCampaignItemDiscountPct={setCampaignItemDiscountPct}
                fetchCampaignsSection={fetchCampaignsSection}
                refreshProducts={refreshProducts}
                showToast={showToast}
                locale={locale}
              />
            </React.Suspense>
          ) : section === 'banners' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminBannersSection
                adminBanners={adminBanners}
                bannersLoading={bannersLoading}
                editingBanner={editingBanner}
                bannerTitle={bannerTitle}
                setBannerTitle={setBannerTitle}
                bannerKicker={bannerKicker}
                setBannerKicker={setBannerKicker}
                bannerSubtitle={bannerSubtitle}
                setBannerSubtitle={setBannerSubtitle}
                bannerCtaLabel={bannerCtaLabel}
                setBannerCtaLabel={setBannerCtaLabel}
                bannerCtaPath={bannerCtaPath}
                setBannerCtaPath={setBannerCtaPath}
                bannerImageUrl={bannerImageUrl}
                setBannerImageUrl={setBannerImageUrl}
                bannerSortOrder={bannerSortOrder}
                setBannerSortOrder={setBannerSortOrder}
                bannerActive={bannerActive}
                setBannerActive={setBannerActive}
                bannerUploading={bannerUploading}
                handleSaveBanner={handleSaveBanner}
                resetBannerForm={resetBannerForm}
                handleEditBanner={handleEditBanner}
                handleUploadBannerImage={handleUploadBannerImage}
                fetchBannersSection={fetchBannersSection}
                refreshBanners={refreshBanners}
                showToast={showToast}
                locale={locale}
              />
            </React.Suspense>
          ) : section === 'messages' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminMessagesSection
                supportPageData={supportPageData}
                supportLoading={supportLoading}
                supportStatusFilter={supportStatusFilter}
                setSupportStatusFilter={setSupportStatusFilter}
                supportSearch={supportSearch}
                setSupportSearch={setSupportSearch}
                setSupportPage={setSupportPage}
                messages={messages}
                replyDrafts={replyDrafts}
                setReplyDrafts={setReplyDrafts}
                replyingTicketId={replyingTicketId}
                fetchSupportSection={fetchSupportSection}
                refreshOverviewCounts={refreshOverviewCounts}
                supportTickets={supportTickets}
                handleReplyTicket={handleReplyTicket}
                locale={locale}
              />
            </React.Suspense>
          ) : section === 'orders' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminOrdersSection
                ordersPageData={ordersPageData}
                orders={orders}
                ordersLoading={ordersLoading}
                orderSearch={orderSearch}
                setOrderSearch={setOrderSearch}
                orderStatusFilter={orderStatusFilter}
                setOrderStatusFilter={setOrderStatusFilter}
                locale={locale}
                orderTrackingDrafts={orderTrackingDrafts}
                setOrderTrackingDrafts={setOrderTrackingDrafts}
                handleSaveOrderTracking={handleSaveOrderTracking}
                handleOrderStatusChange={handleOrderStatusChange}
                setInvoiceOrder={setInvoiceOrder}
                setOrderPage={setOrderPage}
              />
            </React.Suspense>
          ) : section === 'returns' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminReturnsSection
                locale={locale}
                showToast={showToast}
                onDataUpdated={() => {
                  void Promise.all([refreshOverviewCounts(), refreshProducts()]);
                }}
              />
            </React.Suspense>
          ) : section === 'users' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminUsersSection
                usersPageData={usersPageData}
                users={users}
                usersLoading={usersLoading}
                userSearch={userSearch}
                setUserSearch={setUserSearch}
                userRoleFilter={userRoleFilter}
                setUserRoleFilter={setUserRoleFilter}
                locale={locale}
                currentUser={currentUser}
                setUserModalOpen={setUserModalOpen}
                setResetPwUser={setResetPwUser}
                setResetPwValue={() => {}}
                handleUpdateUserRole={handleUpdateUserRole}
                handleToggleUserActive={handleToggleUserActive}
                setUserPage={setUserPage}
              />
            </React.Suspense>
          ) : section === 'reviews' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminReviewsSection
                reviewsPageData={reviewsPageData}
                reviews={reviews}
                reviewsLoading={reviewsLoading}
                reviewStatusFilter={reviewStatusFilter}
                setReviewStatusFilter={setReviewStatusFilter}
                reviewRatingBand={reviewRatingBand}
                setReviewRatingBand={setReviewRatingBand}
                reviewSort={reviewSort}
                setReviewSort={setReviewSort}
                reviewSearch={reviewSearch}
                setReviewSearch={setReviewSearch}
                locale={locale}
                setReviewPage={setReviewPage}
                handleModerateReview={handleModerateReview}
                handleDeleteReview={handleDeleteReview}
              />
            </React.Suspense>
          ) : section === 'logs' ? (
            <React.Suspense
              fallback={
                <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminLogsSection
                logsPageData={logsPageData}
                logs={logs}
                logsLoading={logsLoading}
                locale={locale}
                logExactDate={logExactDate}
                setLogExactDate={setLogExactDate}
                logFromDate={logFromDate}
                setLogFromDate={setLogFromDate}
                logToDate={logToDate}
                setLogToDate={setLogToDate}
                logSearch={logSearch}
                setLogSearch={setLogSearch}
                setLogPage={setLogPage}
              />
            </React.Suspense>
          ) : section === 'telegram' ? (
            <React.Suspense
              fallback={
                <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminTelegramSection locale={locale} showToast={showToast} />
            </React.Suspense>
          ) : section === 'audit' ? (
            <React.Suspense
              fallback={
                <div className="h-64 rounded-2xl bg-white border border-slate-200 animate-pulse" />
              }
            >
              <AdminAuditSection
                auditPageData={auditPageData}
                auditLoading={auditLoading}
                auditSearch={auditSearch}
                setAuditSearch={setAuditSearch}
                auditEntityFilter={auditEntityFilter}
                setAuditEntityFilter={setAuditEntityFilter}
                locale={locale}
                setAuditPage={setAuditPage}
              />
            </React.Suspense>
          ) : (
            storeConfig && (
              <React.Suspense
                fallback={
                  <div className="h-72 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                }
              >
                <AdminSettingsSection
                  storeConfig={storeConfig}
                  onChange={setStoreConfig}
                  onSaved={async (settings) => {
                    setStoreConfig(settings);
                    await refreshSettings();
                  }}
                  showToast={showToast}
                />
              </React.Suspense>
            )
          )}
        </section>
      </div>

      {productModalRequest && (
        <AdminProductFormModal
          key={productModalRequest.key}
          request={productModalRequest}
          locale={locale}
          taxonomyCategories={taxonomyCategories}
          taxonomyBrands={taxonomyBrands}
          taxonomySpecs={taxonomySpecs}
          showToast={showToast}
          onClose={() => setProductModalRequest(null)}
          onSaved={handleProductSaved}
        />
      )}

      {userModalOpen && (
        <AdminCreateUserModal
          onClose={() => setUserModalOpen(false)}
          onCreated={async () => {
            await Promise.all([
              refreshOverviewCounts(),
              section === 'users' ? fetchUsersSection() : Promise.resolve(),
            ]);
          }}
          showToast={showToast}
        />
      )}

      {resetPwUser && (
        <AdminResetPasswordModal
          user={resetPwUser}
          onClose={() => setResetPwUser(null)}
          showToast={showToast}
        />
      )}

      {invoiceOrder && <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />}
    </main>
  );
};

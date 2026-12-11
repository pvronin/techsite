import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  ArrowUpDown,
  BarChart3,
  Boxes,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileText,
  Flame,
  History,
  Image as ImageIcon,
  ImagePlus,
  Inbox,
  KeyRound,
  Layers,
  MessageSquare,
  Plus,
  RefreshCw,
  Save,
  ScrollText,
  Search,
  Settings,
  ShieldCheck,
  Tag,
  Trash2,
  TrendingUp,
  Upload,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { api } from '../services/api';
import { generateProductSku } from '../shared/catalog';
import {
  ORDER_STATUS_LABELS,
  ROLE_LABELS,
  SUPPORTED_LOCALES,
  formatDate,
  formatNumber,
  formatPrice,
  getCategoryLabel,
} from '../shared/i18n';
import { isSafeAssetUrl, validatePasswordStrength } from '../shared/validators';
import { optimizeImageFile } from '../utils/imageOptimize';
import type {
  AdminOverviewStats,
  AdminProductSortField,
  AdminReviewRatingBand,
  AdminReviewSortOption,
  AdminStockFilter,
  AuditLog,
  BrandItem,
  CategoryItem,
  ContactMessage,
  Coupon,
  FlashCampaign,
  HeroBanner,
  InventoryLog,
  LocaleCode,
  Order,
  OrderStatus,
  PaginatedResult,
  Product,
  Review,
  ReviewModerationStatus,
  SpecOption,
  SpecOptionType,
  StoreSettings,
  SupportTicket,
  UserProfile,
  UserRole,
} from '../shared/types';
import { CountdownTimer } from './CountdownTimer';
import { InvoiceModal } from './InvoiceModal';
import { StarRatingDisplay } from './StarRating';

function downloadCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (cell: string | number) => `"${String(cell ?? '').replace(/"/g, '""')}"`;
  const csvBody = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join(
    '\r\n'
  );
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

const STUDIO_IMAGES = [
  {
    label: 'لپ‌تاپ اولترابوک نقره‌ای',
    url: '/src/assets/images/product_laptop_pro_1796758619144.jpg',
  },
  {
    label: 'لپ‌تاپ گیمینگ / مهندسی مشکی',
    url: '/src/assets/images/product_laptop_gaming_1796758619296.jpg',
  },
  {
    label: 'اولترابوک خاکستری مدرن (۴:۳)',
    url: '/src/assets/images/product_ultrabook_slate_1797002143753.jpg',
  },
  {
    label: 'تبلت حرفه‌ای و قلم دیجیتال (۴:۳)',
    url: '/src/assets/images/product_pro_tablet_1797002143406.jpg',
  },
  {
    label: 'گوشی پرچمدار تیتانیوم',
    url: '/src/assets/images/product_phone_flagship_1796758619926.jpg',
  },
  {
    label: 'ساعت هوشمند تیتانیوم (۴:۳)',
    url: '/src/assets/images/product_smartwatch_titanium_1797002144497.jpg',
  },
  {
    label: 'هدفون استودیویی بی‌سیم',
    url: '/src/assets/images/product_audio_headphone_1796758618192.jpg',
  },
  {
    label: 'کیبورد مکانیکال و ماوس جانبی',
    url: '/src/assets/images/product_accessory_dock_1796758619786.jpg',
  },
  {
    label: 'کیبورد مکانیکال کامپکت (۴:۳)',
    url: '/src/assets/images/product_mech_keyboard_1797002144996.jpg',
  },
  {
    label: 'مانیتور اولد فوق‌عریض (۴:۳)',
    url: '/src/assets/images/product_oled_monitor_1797002144928.jpg',
  },
  {
    label: 'کیت شارژر GaN و SSD اکسترنال (۴:۳)',
    url: '/src/assets/images/product_ssd_gan_kit_1797002145281.jpg',
  },
  {
    label: 'نمای استودیویی آواتک',
    url: '/src/assets/images/hero_tech_studio_1796758617619.jpg',
  },
];

const HERO_BANNER_PRESETS = [
  {
    label: 'کمپین پرچمداران و گوشی‌های هوشمند',
    url: '/src/assets/images/hero_campaign_flagships_1796999444243.jpg',
  },
  {
    label: 'کمپین لپ‌تاپ‌های مهندسی و طراحی',
    url: '/src/assets/images/hero_campaign_laptops_1796999443819.jpg',
  },
  {
    label: 'کمپین تجهیزات استودیویی و صوتی',
    url: '/src/assets/images/hero_campaign_audio_1796999444045.jpg',
  },
  {
    label: 'نمای استودیویی تجهیزات دیجیتال',
    url: '/src/assets/images/hero_tech_studio_1796758617619.jpg',
  },
];

const AUDIT_ENTITY_LABELS: Record<string, string> = {
  all: 'همه بخش‌ها',
  product: 'محصولات',
  order: 'سفارش‌ها',
  user: 'کاربران',
  banner: 'بنرهای اسلایدر',
  coupon: 'کدهای تخفیف',
  campaign: 'جشنواره‌های فروش',
  review: 'دیدگاه‌ها',
  support: 'پشتیبانی',
  settings: 'تنظیمات',
  taxonomy: 'دسته و برند',
};

const SPEC_TYPE_LABELS: Record<SpecOptionType, string> = {
  processor: 'مدل پردازنده (CPU)',
  ram: 'حافظه رم (RAM)',
  storage: 'حافظه داخلی',
  display: 'نمایشگر',
  gpu: 'پردازنده گرافیکی (GPU)',
};

type AdminSection =
  | 'overview'
  | 'products'
  | 'taxonomy'
  | 'coupons'
  | 'campaigns'
  | 'banners'
  | 'orders'
  | 'users'
  | 'reviews'
  | 'messages'
  | 'logs'
  | 'audit'
  | 'settings';

const ADMIN_PAGE_SIZE = 12;

const emptyPage = <T,>(): PaginatedResult<T> => ({
  items: [],
  total: 0,
  page: 1,
  pageSize: ADMIN_PAGE_SIZE,
  totalPages: 1,
});

function useDebouncedValue<T>(value: T, delayMs = 250): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(value), delayMs);
    return () => window.clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

const PaginationControls: React.FC<{
  page: number;
  totalPages: number;
  total: number;
  locale: LocaleCode;
  onPageChange: (nextPage: number) => void;
}> = ({ page, totalPages, total, locale, onPageChange }) => {
  if (total <= ADMIN_PAGE_SIZE && totalPages <= 1) return null;

  const pages: number[] = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(totalPages, page + 2);
  for (let p = start; p <= end; p += 1) pages.push(p);

  return (
    <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 flex flex-wrap items-center justify-between gap-3 text-xs">
      <div className="text-slate-600 tabular-nums">
        صفحه <span className="font-bold text-slate-900">{formatNumber(page, locale)}</span> از{' '}
        <span className="font-bold text-slate-900">{formatNumber(totalPages, locale)}</span> · مجموع:{' '}
        <span className="font-bold text-slate-900">{formatNumber(total, locale)}</span> مورد
      </div>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onPageChange(page - 1)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 inline-flex items-center gap-1"
          aria-label="صفحه قبلی"
        >
          <ChevronRight className="w-3.5 h-3.5" />
          <span>قبلی</span>
        </button>
        {start > 1 && (
          <>
            <button
              type="button"
              onClick={() => onPageChange(1)}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 tabular-nums"
            >
              {formatNumber(1, locale)}
            </button>
            {start > 2 && <span className="px-1 text-slate-400">...</span>}
          </>
        )}
        {pages.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            className={`w-8 h-8 rounded-lg border text-xs font-bold tabular-nums transition-colors ${
              p === page
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {formatNumber(p, locale)}
          </button>
        ))}
        {end < totalPages && (
          <>
            {end < totalPages - 1 && <span className="px-1 text-slate-400">...</span>}
            <button
              type="button"
              onClick={() => onPageChange(totalPages)}
              className="w-8 h-8 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 tabular-nums"
            >
              {formatNumber(totalPages, locale)}
            </button>
          </>
        )}
        <button
          type="button"
          disabled={page >= totalPages}
          onClick={() => onPageChange(page + 1)}
          className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-100 disabled:opacity-40 inline-flex items-center gap-1"
          aria-label="صفحه بعدی"
        >
          <span>بعدی</span>
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};

export const AdminPanel: React.FC = () => {
  const {
    user: currentUser,
    locale,
    navigate,
    refreshProducts,
    refreshBanners,
    refreshSettings,
    showToast,
  } = useStore();

  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [storeConfig, setStoreConfig] = useState<StoreSettings | null>(null);

  // Products server-backed query state
  const [productsPageData, setProductsPageData] = useState<PaginatedResult<Product>>(emptyPage);
  const [productsLoading, setProductsLoading] = useState(false);
  const [prodSearch, setProdSearch] = useState('');
  const debouncedProdSearch = useDebouncedValue(prodSearch, 250);
  const [prodStockFilter, setProdStockFilter] = useState<AdminStockFilter>('all');
  const [prodSortBy, setProdSortBy] = useState<AdminProductSortField>('createdAt');
  const [prodSortDir, setProdSortDir] = useState<'asc' | 'desc'>('desc');
  const [prodPage, setProdPage] = useState(1);

  // Orders server-backed query state (always newest first)
  const [ordersPageData, setOrdersPageData] = useState<PaginatedResult<Order>>(emptyPage);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const debouncedOrderSearch = useDebouncedValue(orderSearch, 250);
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orderPage, setOrderPage] = useState(1);

  // Users server-backed query state
  const [usersPageData, setUsersPageData] = useState<PaginatedResult<UserProfile>>(emptyPage);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const debouncedUserSearch = useDebouncedValue(userSearch, 250);
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | 'all'>('all');
  const [userPage, setUserPage] = useState(1);

  // Reviews server-backed query state (default: pending, newest first)
  const [reviewsPageData, setReviewsPageData] = useState<PaginatedResult<Review>>(emptyPage);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<ReviewModerationStatus | 'all'>('pending');
  const [reviewRatingBand, setReviewRatingBand] = useState<AdminReviewRatingBand>('all');
  const [reviewSort, setReviewSort] = useState<AdminReviewSortOption>('newest');
  const [reviewSearch, setReviewSearch] = useState('');
  const debouncedReviewSearch = useDebouncedValue(reviewSearch, 250);
  const [reviewPage, setReviewPage] = useState(1);

  // Support tickets & contact messages (default: open unanswered tickets only)
  const [supportPageData, setSupportPageData] = useState<PaginatedResult<SupportTicket>>(emptyPage);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportStatusFilter, setSupportStatusFilter] = useState<'open' | 'answered' | 'all'>('open');
  const [supportSearch, setSupportSearch] = useState('');
  const debouncedSupportSearch = useDebouncedValue(supportSearch, 250);
  const [supportPage, setSupportPage] = useState(1);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [replyingTicketId, setReplyingTicketId] = useState<number | null>(null);

  // Inventory Logs date filters & pagination
  const [logsPageData, setLogsPageData] = useState<PaginatedResult<InventoryLog>>(emptyPage);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logExactDate, setLogExactDate] = useState('');
  const [logFromDate, setLogFromDate] = useState('');
  const [logToDate, setLogToDate] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const debouncedLogSearch = useDebouncedValue(logSearch, 250);
  const [logPage, setLogPage] = useState(1);

  // Taxonomy, Coupons, Campaigns, Banners & Audit Logs
  const [taxonomyCategories, setTaxonomyCategories] = useState<CategoryItem[]>([]);
  const [taxonomyBrands, setTaxonomyBrands] = useState<BrandItem[]>([]);
  const [taxonomySpecs, setTaxonomySpecs] = useState<SpecOption[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [campaigns, setCampaigns] = useState<FlashCampaign[]>([]);
  const [campaignCatalog, setCampaignCatalog] = useState<Product[]>([]);
  const [chartMode, setChartMode] = useState<'daily' | 'monthly'>('daily');

  const [adminBanners, setAdminBanners] = useState<HeroBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState(false);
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

  const [auditPageData, setAuditPageData] = useState<PaginatedResult<AuditLog>>(emptyPage);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditEntityFilter, setAuditEntityFilter] = useState('all');
  const [auditSearch, setAuditSearch] = useState('');
  const debouncedAuditSearch = useDebouncedValue(auditSearch, 250);
  const [auditPage, setAuditPage] = useState(1);

  const products = productsPageData.items;
  const orders = ordersPageData.items;
  const users = usersPageData.items;
  const reviews = reviewsPageData.items;
  const supportTickets = supportPageData.items;
  const logs = logsPageData.items;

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

  // Product Form Modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [autoSku, setAutoSku] = useState(true);
  const [prodSku, setProdSku] = useState('');
  const [prodTitle, setProdTitle] = useState('');
  const [prodSubtitle, setProdSubtitle] = useState('');
  const [prodDesc, setProdDesc] = useState('');
  const [prodCategory, setProdCategory] = useState('laptop');
  const [prodBrand, setProdBrand] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodDiscountPrice, setProdDiscountPrice] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodThreshold, setProdThreshold] = useState('5');
  const [prodLocation, setProdLocation] = useState('A-01');
  const [prodImages, setProdImages] = useState<string[]>([
    STUDIO_IMAGES[0].url,
    STUDIO_IMAGES[5].url,
  ]);
  const [studioPick, setStudioPick] = useState(STUDIO_IMAGES[1].url);
  const [customImageUrl, setCustomImageUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [prodProcessor, setProdProcessor] = useState('');
  const [prodRam, setProdRam] = useState('');
  const [prodStorage, setProdStorage] = useState('');
  const [prodDisplay, setProdDisplay] = useState('');
  const [prodGpu, setProdGpu] = useState('');
  const [prodWarranty, setProdWarranty] = useState('۱۸ ماه گارانتی رسمی');
  const [prodFeatured, setProdFeatured] = useState(false);
  const [prodActive, setProdActive] = useState(true);

  // New User / Staff & Reset Password & Order Invoice/Tracking
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [newFullName, setNewFullName] = useState('');
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('warehouse_keeper');

  const [resetPwUser, setResetPwUser] = useState<UserProfile | null>(null);
  const [resetPwValue, setResetPwValue] = useState('');
  const [resettingPw, setResettingPw] = useState(false);

  const [orderTrackingDrafts, setOrderTrackingDrafts] = useState<Record<number, string>>({});
  const [invoiceOrder, setInvoiceOrder] = useState<Order | null>(null);

  const fetchOverviewAndTaxonomy = useCallback(async () => {
    const [ov, tx, st] = await Promise.all([
      api.getAdminOverview(),
      api.getAdminTaxonomy(),
      api.getSettings(),
    ]);
    setOverview(ov.stats);
    setTaxonomyCategories(tx.categories);
    setTaxonomyBrands(tx.brands);
    setTaxonomySpecs(tx.specOptions);
    setStoreConfig(st.settings);
  }, []);

  const refreshOverviewCounts = useCallback(async () => {
    try {
      const ov = await api.getAdminOverview();
      setOverview(ov.stats);
    } catch {
      // Ignore silent badge refresh error
    }
  }, []);

  const fetchProductsSection = useCallback(async () => {
    setProductsLoading(true);
    try {
      const res = await api.getAdminProducts({
        search: debouncedProdSearch || undefined,
        stockFilter: prodStockFilter,
        sortBy: prodSortBy,
        sortDir: prodSortDir,
        page: prodPage,
        pageSize: ADMIN_PAGE_SIZE,
      });
      setProductsPageData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری محصولات', 'error');
    } finally {
      setProductsLoading(false);
    }
  }, [debouncedProdSearch, prodStockFilter, prodSortBy, prodSortDir, prodPage, showToast]);

  const fetchCouponsSection = useCallback(async () => {
    try {
      const cp = await api.getAdminCoupons();
      setCoupons(cp.coupons);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری کدهای تخفیف', 'error');
    }
  }, [showToast]);

  const fetchCampaignsSection = useCallback(async () => {
    try {
      const [fm, cat] = await Promise.all([
        api.getAdminCampaigns(),
        api.getAdminProducts({ page: 1, pageSize: 100 }),
      ]);
      setCampaigns(fm.campaigns);
      setCampaignCatalog(cat.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری جشنواره‌ها', 'error');
    }
  }, [showToast]);

  const fetchOrdersSection = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const res = await api.getAdminOrders({
        search: debouncedOrderSearch || undefined,
        status: orderStatusFilter,
        page: orderPage,
        pageSize: ADMIN_PAGE_SIZE,
      });
      setOrdersPageData(res);
      const drafts: Record<number, string> = {};
      for (const o of res.items) {
        drafts[o.id] = o.trackingCode || '';
      }
      setOrderTrackingDrafts((prev) => ({ ...prev, ...drafts }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری سفارش‌ها', 'error');
    } finally {
      setOrdersLoading(false);
    }
  }, [debouncedOrderSearch, orderStatusFilter, orderPage, showToast]);

  const fetchUsersSection = useCallback(async () => {
    setUsersLoading(true);
    try {
      const res = await api.getAdminUsers({
        search: debouncedUserSearch || undefined,
        role: userRoleFilter,
        page: userPage,
        pageSize: ADMIN_PAGE_SIZE,
      });
      setUsersPageData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری کاربران', 'error');
    } finally {
      setUsersLoading(false);
    }
  }, [debouncedUserSearch, userRoleFilter, userPage, showToast]);

  const fetchReviewsSection = useCallback(async () => {
    setReviewsLoading(true);
    try {
      const res = await api.getAdminReviews({
        status: reviewStatusFilter,
        ratingBand: reviewRatingBand,
        sort: reviewSort,
        search: debouncedReviewSearch || undefined,
        page: reviewPage,
        pageSize: ADMIN_PAGE_SIZE,
      });
      setReviewsPageData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری دیدگاه‌ها', 'error');
    } finally {
      setReviewsLoading(false);
    }
  }, [reviewStatusFilter, reviewRatingBand, reviewSort, debouncedReviewSearch, reviewPage, showToast]);

  const fetchSupportSection = useCallback(async () => {
    setSupportLoading(true);
    try {
      const [sp, ms] = await Promise.all([
        api.getAdminSupportTickets({
          status: supportStatusFilter,
          search: debouncedSupportSearch || undefined,
          page: supportPage,
          pageSize: ADMIN_PAGE_SIZE,
        }),
        api.getAdminMessages(),
      ]);
      setSupportPageData(sp);
      setMessages(ms.messages);
      setReplyDrafts((prev) => {
        const next = { ...prev };
        for (const tk of sp.items) {
          if (tk.adminReply && next[tk.id] === undefined) {
            next[tk.id] = tk.adminReply;
          }
        }
        return next;
      });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری پیام‌های پشتیبانی', 'error');
    } finally {
      setSupportLoading(false);
    }
  }, [supportStatusFilter, debouncedSupportSearch, supportPage, showToast]);

  const fetchLogsSection = useCallback(async () => {
    setLogsLoading(true);
    try {
      const res = await api.getAdminLogs({
        exactDate: logExactDate || undefined,
        fromDate: !logExactDate && logFromDate ? logFromDate : undefined,
        toDate: !logExactDate && logToDate ? logToDate : undefined,
        search: debouncedLogSearch || undefined,
        page: logPage,
        pageSize: ADMIN_PAGE_SIZE,
      });
      setLogsPageData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری گزارش گردش انبار', 'error');
    } finally {
      setLogsLoading(false);
    }
  }, [logExactDate, logFromDate, logToDate, debouncedLogSearch, logPage, showToast]);

  const fetchBannersSection = useCallback(async () => {
    setBannersLoading(true);
    try {
      const res = await api.getAdminBanners();
      setAdminBanners(res.banners || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری بنرهای اسلایدر', 'error');
    } finally {
      setBannersLoading(false);
    }
  }, [showToast]);

  const fetchAuditSection = useCallback(async () => {
    setAuditLoading(true);
    try {
      const res = await api.getAdminAuditLogs({
        entityType: auditEntityFilter,
        search: debouncedAuditSearch || undefined,
        page: auditPage,
        pageSize: ADMIN_PAGE_SIZE,
      });
      setAuditPageData(res);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری تاریخچه تغییرات', 'error');
    } finally {
      setAuditLoading(false);
    }
  }, [auditEntityFilter, debouncedAuditSearch, auditPage, showToast]);

  // Initial mount: only lightweight overview, taxonomy, and settings
  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        await fetchOverviewAndTaxonomy();
      } catch (err) {
        if (active) {
          showToast(err instanceof Error ? err.message : 'خطا در بارگذاری پنل مدیریت', 'error');
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchOverviewAndTaxonomy, showToast]);

  // Reset pages on filter/search changes
  useEffect(() => {
    setProdPage(1);
  }, [debouncedProdSearch, prodStockFilter, prodSortBy, prodSortDir]);

  useEffect(() => {
    setOrderPage(1);
  }, [debouncedOrderSearch, orderStatusFilter]);

  useEffect(() => {
    setUserPage(1);
  }, [debouncedUserSearch, userRoleFilter]);

  useEffect(() => {
    setReviewPage(1);
  }, [reviewStatusFilter, reviewRatingBand, reviewSort, debouncedReviewSearch]);

  useEffect(() => {
    setSupportPage(1);
  }, [supportStatusFilter, debouncedSupportSearch]);

  useEffect(() => {
    setLogPage(1);
  }, [logExactDate, logFromDate, logToDate, debouncedLogSearch]);

  useEffect(() => {
    setAuditPage(1);
  }, [auditEntityFilter, debouncedAuditSearch]);

  // On-demand section loading
  useEffect(() => {
    if (section === 'products') void fetchProductsSection();
  }, [section, fetchProductsSection]);

  useEffect(() => {
    if (section === 'coupons') void fetchCouponsSection();
  }, [section, fetchCouponsSection]);

  useEffect(() => {
    if (section === 'campaigns') void fetchCampaignsSection();
  }, [section, fetchCampaignsSection]);

  useEffect(() => {
    if (section === 'banners') void fetchBannersSection();
  }, [section, fetchBannersSection]);

  useEffect(() => {
    if (section === 'orders') void fetchOrdersSection();
  }, [section, fetchOrdersSection]);

  useEffect(() => {
    if (section === 'users') void fetchUsersSection();
  }, [section, fetchUsersSection]);

  useEffect(() => {
    if (section === 'reviews') void fetchReviewsSection();
  }, [section, fetchReviewsSection]);

  useEffect(() => {
    if (section === 'messages') void fetchSupportSection();
  }, [section, fetchSupportSection]);

  useEffect(() => {
    if (section === 'logs') void fetchLogsSection();
  }, [section, fetchLogsSection]);

  useEffect(() => {
    if (section === 'audit') void fetchAuditSection();
  }, [section, fetchAuditSection]);

  const toggleProductSort = (field: AdminProductSortField) => {
    if (prodSortBy === field) {
      setProdSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setProdSortBy(field);
      setProdSortDir(field === 'title' || field === 'sku' || field === 'category' ? 'asc' : 'desc');
    }
  };

  const specsByType = useMemo(() => {
    const map: Record<SpecOptionType, string[]> = {
      processor: [],
      ram: [],
      storage: [],
      display: [],
      gpu: [],
    };
    for (const opt of taxonomySpecs) {
      map[opt.specType].push(opt.value);
    }
    return map;
  }, [taxonomySpecs]);

  // Live Auto-SKU computation when enabled
  useEffect(() => {
    if (!productModalOpen || !autoSku) return;
    const catObj = taxonomyCategories.find((c) => c.slug === prodCategory);
    const brandObj = taxonomyBrands.find((b) => b.name === prodBrand);
    const computed = generateProductSku({
      categoryPrefix: catObj?.skuPrefix || prodCategory.slice(0, 3),
      brandCode: brandObj?.skuCode || prodBrand.slice(0, 3),
      ram: prodRam,
      storage: prodStorage,
      modelHint: prodTitle,
    });
    setProdSku(computed);
  }, [
    productModalOpen,
    autoSku,
    prodCategory,
    prodBrand,
    prodRam,
    prodStorage,
    prodTitle,
    taxonomyCategories,
    taxonomyBrands,
  ]);

  const openCreateProduct = () => {
    const activeCats = taxonomyCategories.filter((c) => c.isActive);
    const activeBrands = taxonomyBrands.filter((b) => b.isActive);
    setEditingProduct(null);
    setAutoSku(true);
    setProdSku('');
    setProdTitle('');
    setProdSubtitle('');
    setProdDesc('');
    setProdCategory(activeCats[0]?.slug || 'laptop');
    setProdBrand(activeBrands[0]?.name || 'ASUS');
    setProdPrice('');
    setProdDiscountPrice('');
    setProdStock('10');
    setProdThreshold('5');
    setProdLocation('A-01');
    setProdImages([STUDIO_IMAGES[0].url, STUDIO_IMAGES[5].url]);
    setProdProcessor('');
    setProdRam('');
    setProdStorage('');
    setProdDisplay('');
    setProdGpu('');
    setProdWarranty('۱۸ ماه گارانتی رسمی');
    setProdFeatured(false);
    setProdActive(true);
    setProductModalOpen(true);
  };

  const openEditProduct = (p: Product) => {
    setEditingProduct(p);
    setAutoSku(false);
    setProdSku(p.sku);
    setProdTitle(p.title);
    setProdSubtitle(p.subtitle);
    setProdDesc(p.description);
    setProdCategory(p.category);
    setProdBrand(p.brand);
    setProdPrice(String(p.price));
    setProdDiscountPrice(p.discountPrice ? String(p.discountPrice) : '');
    setProdStock(String(p.stock));
    setProdThreshold(String(p.lowStockThreshold));
    setProdLocation(p.warehouseLocation);
    setProdImages(
      p.images?.length >= 2 ? p.images : [p.imageUrl, STUDIO_IMAGES[5].url]
    );
    setProdProcessor(p.specs.processor || '');
    setProdRam(p.specs.ram || '');
    setProdStorage(p.specs.storage || '');
    setProdDisplay(p.specs.display || '');
    setProdGpu(p.specs.gpu || '');
    setProdWarranty(p.specs.warranty || '');
    setProdFeatured(p.isFeatured);
    setProdActive(p.isActive);
    setProductModalOpen(true);
  };

  const openDuplicateProduct = (p: Product) => {
    setEditingProduct(null);
    setAutoSku(true);
    setProdTitle(`${p.title} (نسخه جدید)`);
    setProdSubtitle(p.subtitle);
    setProdDesc(p.description);
    setProdCategory(p.category);
    setProdBrand(p.brand);
    setProdPrice(String(p.price));
    setProdDiscountPrice(p.discountPrice ? String(p.discountPrice) : '');
    setProdStock(String(p.stock));
    setProdThreshold(String(p.lowStockThreshold));
    setProdLocation(p.warehouseLocation);
    setProdImages(
      p.images?.length >= 2 ? [...p.images] : [p.imageUrl, STUDIO_IMAGES[5].url]
    );
    setProdProcessor(p.specs.processor || '');
    setProdRam(p.specs.ram || '');
    setProdStorage(p.specs.storage || '');
    setProdDisplay(p.specs.display || '');
    setProdGpu(p.specs.gpu || '');
    setProdWarranty(p.specs.warranty || '');
    setProdFeatured(false);
    setProdActive(true);
    setProductModalOpen(true);
  };

  const handleUploadFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      showToast('حجم تصویر اولیه نباید بیشتر از ۱۰ مگابایت باشد', 'error');
      return;
    }
    setUploadingImage(true);
    try {
      const optimized = await optimizeImageFile(file, { maxDimension: 1600, quality: 0.82 });
      if (optimized.optimizedBytes > 2.5 * 1024 * 1024) {
        showToast('حجم تصویر حتی پس از فشرده‌سازی بیش از ۲.۵ مگابایت است', 'error');
        return;
      }
      const res = await api.uploadProductImage(optimized.dataUrl);
      setProdImages((prev) => (prev.includes(res.url) ? prev : [...prev, res.url]));
      const origKb = Math.max(1, Math.round(optimized.originalBytes / 1024));
      const optKb = Math.max(1, Math.round(optimized.optimizedBytes / 1024));
      showToast(
        optKb < origKb
          ? `تصویر بهینه (${formatNumber(origKb, locale)} ← ${formatNumber(optKb, locale)} کیلوبایت) و آپلود شد`
          : 'تصویر با موفقیت آپلود و به گالری محصول اضافه شد',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در آپلود تصویر', 'error');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleAddStudioImage = () => {
    if (!studioPick) return;
    setProdImages((prev) => (prev.includes(studioPick) ? prev : [...prev, studioPick]));
  };

  const handleAddCustomImageUrl = () => {
    const clean = customImageUrl.trim();
    if (!isSafeAssetUrl(clean)) {
      showToast('لطفاً یک آدرس معتبر https:// یا /... وارد کنید', 'error');
      return;
    }
    setProdImages((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setCustomImageUrl('');
  };

  const handleMakePrimaryImage = (idx: number) => {
    if (idx <= 0 || idx >= prodImages.length) return;
    setProdImages((prev) => {
      const next = [...prev];
      const [picked] = next.splice(idx, 1);
      return [picked, ...next];
    });
  };

  const handleRemoveImage = (idx: number) => {
    setProdImages((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (prodImages.length < 2) {
      showToast('هر محصول باید حداقل ۲ تصویر داشته باشد', 'error');
      return;
    }
    const payload = {
      sku: prodSku,
      title: prodTitle,
      subtitle: prodSubtitle,
      description: prodDesc,
      category: prodCategory,
      brand: prodBrand,
      price: Number(prodPrice),
      discountPrice: prodDiscountPrice ? Number(prodDiscountPrice) : null,
      stock: Number(prodStock),
      lowStockThreshold: Number(prodThreshold),
      warehouseLocation: prodLocation,
      images: prodImages,
      specs: {
        ...(editingProduct?.specs || {}),
        processor: prodProcessor || undefined,
        ram: prodRam || undefined,
        storage: prodStorage || undefined,
        display: prodDisplay || undefined,
        gpu: prodGpu || undefined,
        warranty: prodWarranty || undefined,
      },
      isFeatured: prodFeatured,
      isActive: prodActive,
    };

    try {
      if (editingProduct) {
        await api.updateAdminProduct(editingProduct.id, payload);
        showToast('محصول با موفقیت ویرایش شد', 'success');
      } else {
        await api.createAdminProduct(payload);
        showToast('محصول جدید به فروشگاه اضافه شد', 'success');
      }
      setProductModalOpen(false);
      await Promise.all([
        refreshOverviewCounts(),
        refreshProducts(),
        section === 'products' ? fetchProductsSection() : Promise.resolve(),
      ]);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره محصول', 'error');
    }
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
        String(Math.round((product.price * 0.9) / 10000) * 10000 || Math.max(1000, product.price - 100000));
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
      if (!prod || !Number.isFinite(item.flashPrice) || item.flashPrice <= 0 || item.flashPrice >= prod.price) {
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

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    const pw = validatePasswordStrength(newPassword);
    if (!pw.valid) {
      showToast(pw.errors[0], 'error');
      return;
    }
    try {
      await api.createAdminUser({
        fullName: newFullName,
        username: newUsername,
        email: newEmail,
        password: newPassword,
        role: newRole,
      });
      setUserModalOpen(false);
      setNewFullName('');
      setNewUsername('');
      setNewEmail('');
      setNewPassword('');
      await Promise.all([
        refreshOverviewCounts(),
        section === 'users' ? fetchUsersSection() : Promise.resolve(),
      ]);
      showToast('حساب کاربری جدید با موفقیت ایجاد شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ایجاد کاربر', 'error');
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
      showToast(
        target.isActive ? 'حساب کاربری غیرفعال شد' : 'حساب کاربری فعال شد',
        'info'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در تغییر وضعیت حساب', 'error');
    }
  };

  const handleResetUserPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetPwUser) return;
    const pw = validatePasswordStrength(resetPwValue);
    if (!pw.valid) {
      showToast(pw.errors[0], 'error');
      return;
    }
    setResettingPw(true);
    try {
      await api.adminResetUserPassword(resetPwUser.id, resetPwValue);
      showToast(`رمز عبور کاربر «${resetPwUser.username}» بازنشانی شد`, 'success');
      setResetPwUser(null);
      setResetPwValue('');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بازنشانی رمز عبور', 'error');
    } finally {
      setResettingPw(false);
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

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storeConfig) return;
    try {
      const res = await api.updateAdminSettings(storeConfig);
      setStoreConfig(res.settings);
      await refreshSettings();
      showToast('تنظیمات کل فروشگاه ذخیره شد', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در ذخیره تنظیمات', 'error');
    }
  };

  const toggleLocaleEnabled = (code: LocaleCode) => {
    if (!storeConfig || code === 'fa') return;
    const exists = storeConfig.enabledLocales.includes(code);
    const next = exists
      ? storeConfig.enabledLocales.filter((c) => c !== code)
      : [...storeConfig.enabledLocales, code];
    setStoreConfig({ ...storeConfig, enabledLocales: next });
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

  const navItems: Array<{ id: AdminSection; label: string; icon: React.ReactNode }> = [
    { id: 'overview', label: 'نمای کلی و داشبورد فروش', icon: <BarChart3 className="w-4 h-4" /> },
    { id: 'products', label: 'مدیریت محصولات', icon: <Boxes className="w-4 h-4" /> },
    { id: 'taxonomy', label: 'دسته، برند و ویژگی‌ها', icon: <Layers className="w-4 h-4" /> },
    { id: 'coupons', label: 'کدهای تخفیف', icon: <Tag className="w-4 h-4" /> },
    { id: 'campaigns', label: 'تخفیف‌های گروهی زمان‌دار', icon: <Flame className="w-4 h-4" /> },
    { id: 'banners', label: 'بنرهای اسلایدر صفحه اصلی', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'orders', label: 'مدیریت سفارش‌ها', icon: <ClipboardList className="w-4 h-4" /> },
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
    { id: 'audit', label: 'تاریخچه تغییرات مدیر', icon: <ScrollText className="w-4 h-4" /> },
    { id: 'settings', label: 'تنظیمات و زبان‌ها', icon: <Settings className="w-4 h-4" /> },
  ];

  // Helper to ensure existing spec value is still selectable if not yet in taxonomySpecs
  const buildSelectOptions = (type: SpecOptionType, currentValue: string) => {
    const base = specsByType[type] || [];
    if (currentValue && !base.includes(currentValue)) {
      return [currentValue, ...base];
    }
    return base;
  };

  return (
    <main className="w-full min-h-screen px-4 sm:px-6 lg:px-8 py-5 sm:py-6">
      <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)] gap-6 items-start">
        {/* Sidebar */}
        <aside className="bg-white border border-slate-200 rounded-2xl p-4 space-y-2 lg:sticky lg:top-6 min-w-0">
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
            className="flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible pb-1 lg:pb-0"
            aria-label="بخش‌های پنل مدیریت"
          >
            {navItems.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`lg:w-full px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2.5 text-start transition-colors whitespace-nowrap lg:whitespace-normal shrink-0 ${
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
            <div className="space-y-6">
              {/* Primary KPI Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">درآمد کل فروش (غیراز لغو)</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {formatPrice(overview.totalRevenue, locale)}
                  </div>
                  <div className="text-xs text-emerald-700 mt-1 tabular-nums">
                    میانگین سبد: {formatPrice(overview.analytics?.averageOrderValue || 0, locale)}
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">کل سفارش‌ها</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {formatNumber(overview.totalOrders, locale)} سفارش
                  </div>
                  <div className="text-xs text-blue-700 mt-1 tabular-nums">
                    {formatNumber(overview.analytics?.deliveredOrders || 0, locale)} تحویل‌شده ·{' '}
                    {formatNumber(overview.pendingOrders, locale)} در صف
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">محصولات و موجودی</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {formatNumber(overview.totalProducts, locale)} کالا
                  </div>
                  <div className="text-xs text-amber-700 mt-1 tabular-nums">
                    {formatNumber(overview.lowStockProducts, locale)} کم‌موجود ·{' '}
                    {formatNumber(overview.outOfStockProducts, locale)} ناموجود
                  </div>
                </div>
                <div className="bg-white border border-slate-200 rounded-xl p-5">
                  <div className="text-xs text-slate-500">کاربران و دیدگاه‌ها</div>
                  <div className="text-xl font-extrabold text-slate-900 mt-1 tabular-nums">
                    {formatNumber(overview.totalUsers, locale)} کاربر
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    {formatNumber(overview.totalReviews, locale)} نظر ثبت‌شده
                  </div>
                </div>
              </div>

              {/* Sales Analytics Chart (Daily 14d / Monthly 6m SVG) */}
              {overview.analytics && (
                <>
                  {(() => {
                    const series =
                      chartMode === 'daily'
                        ? overview.analytics.dailySales
                        : overview.analytics.monthlySales;
                    const maxRev = Math.max(...series.map((d) => d.revenue), 1);
                    const totalSeriesOrders = series.reduce((sum, d) => sum + d.orders, 0);
                    const totalSeriesRevenue = series.reduce((sum, d) => sum + d.revenue, 0);
                    const svgW = 720;
                    const svgH = 230;
                    const padL = 24;
                    const padR = 24;
                    const padT = 26;
                    const padB = 34;
                    const plotW = svgW - padL - padR;
                    const plotH = svgH - padT - padB;
                    const slotW = plotW / Math.max(1, series.length);
                    const barW = Math.min(44, Math.max(14, slotW * 0.56));

                    return (
                      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div>
                            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                              <TrendingUp className="w-4 h-4 text-blue-700" />
                              <span>نمودار تحلیلی روند فروش</span>
                            </h2>
                            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                              مجموع دوره: {formatPrice(totalSeriesRevenue, locale)} ({formatNumber(totalSeriesOrders, locale)} سفارش)
                            </p>
                          </div>

                          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
                            <button
                              type="button"
                              onClick={() => setChartMode('daily')}
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                chartMode === 'daily'
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              ۱۴ روز اخیر
                            </button>
                            <button
                              type="button"
                              onClick={() => setChartMode('monthly')}
                              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors ${
                                chartMode === 'monthly'
                                  ? 'bg-slate-900 text-white'
                                  : 'text-slate-600 hover:text-slate-900'
                              }`}
                            >
                              ۶ ماه اخیر
                            </button>
                          </div>
                        </div>

                        <div className="w-full overflow-x-auto">
                          <svg
                            viewBox={`0 0 ${svgW} ${svgH}`}
                            className="w-full min-w-[540px] h-56"
                            role="img"
                            aria-label="نمودار میله‌ای فروش"
                          >
                            {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
                              const y = padT + plotH * (1 - ratio);
                              return (
                                <line
                                  key={ratio}
                                  x1={padL}
                                  y1={y}
                                  x2={svgW - padR}
                                  y2={y}
                                  stroke="#e2e8f0"
                                  strokeDasharray={ratio === 0 ? undefined : '4 4'}
                                  strokeWidth="1"
                                />
                              );
                            })}

                            {series.map((pt, idx) => {
                              const barH = pt.revenue > 0 ? Math.max(6, (pt.revenue / maxRev) * plotH) : 2;
                              const cx = padL + slotW * idx + slotW / 2;
                              const x = cx - barW / 2;
                              const y = padT + plotH - barH;
                              return (
                                <g key={'date' in pt ? pt.date : pt.month}>
                                  <title>
                                    {`${pt.label}: ${formatPrice(pt.revenue, locale)} (${formatNumber(pt.orders, locale)} سفارش)`}
                                  </title>
                                  <rect
                                    x={x}
                                    y={y}
                                    width={barW}
                                    height={barH}
                                    rx={5}
                                    fill={pt.revenue > 0 ? '#1d4ed8' : '#cbd5e1'}
                                  />
                                  {pt.orders > 0 && (
                                    <text
                                      x={cx}
                                      y={Math.max(14, y - 6)}
                                      textAnchor="middle"
                                      fontSize="10"
                                      fontWeight="700"
                                      fill="#0f172a"
                                    >
                                      {formatNumber(pt.orders, locale)}
                                    </text>
                                  )}
                                  <text
                                    x={cx}
                                    y={svgH - 12}
                                    textAnchor="middle"
                                    fontSize="10"
                                    fill="#64748b"
                                  >
                                    {pt.label}
                                  </text>
                                </g>
                              );
                            })}
                          </svg>
                        </div>
                      </div>
                    );
                  })()}

                  {/* Category Revenue Breakdown & Order Status Distribution */}
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-900">سهم فروش دسته‌بندی‌ها</h2>
                      {overview.analytics.categoryBreakdown.length === 0 ? (
                        <p className="text-xs text-slate-500">هنوز داده‌ای ثبت نشده است.</p>
                      ) : (
                        (() => {
                          const maxCatRev = Math.max(
                            ...overview.analytics.categoryBreakdown.map((c) => c.revenue),
                            1
                          );
                          return (
                            <div className="space-y-3.5">
                              {overview.analytics.categoryBreakdown.map((cat) => {
                                const pct = Math.round((cat.revenue / maxCatRev) * 100);
                                return (
                                  <div key={cat.category} className="space-y-1.5">
                                    <div className="flex items-center justify-between text-xs">
                                      <span className="font-bold text-slate-800">
                                        {getCategoryLabel(cat.category, taxonomyCategories, locale)}
                                      </span>
                                      <span className="text-slate-600 tabular-nums">
                                        {formatPrice(cat.revenue, locale)} ({formatNumber(cat.unitsSold, locale)} عدد)
                                      </span>
                                    </div>
                                    <svg
                                      viewBox="0 0 100 6"
                                      preserveAspectRatio="none"
                                      className="w-full h-2 rounded-full overflow-hidden bg-slate-100"
                                      aria-hidden="true"
                                    >
                                      <rect
                                        x={0}
                                        y={0}
                                        width={Math.max(4, pct)}
                                        height={6}
                                        rx={3}
                                        fill="#1d4ed8"
                                      />
                                    </svg>
                                  </div>
                                );
                              })}
                            </div>
                          );
                        })()
                      )}
                    </div>

                    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                      <h2 className="text-base font-bold text-slate-900">توزیع وضعیت سفارش‌ها</h2>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {overview.analytics.statusBreakdown.map((st) => (
                          <div
                            key={st.status}
                            className="border border-slate-200 rounded-xl p-3 bg-slate-50/70"
                          >
                            <div className="text-[11px] text-slate-500">
                              {ORDER_STATUS_LABELS[st.status]}
                            </div>
                            <div className="text-lg font-extrabold text-slate-900 mt-1 tabular-nums">
                              {formatNumber(st.count, locale)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Top Selling Products Table */}
                  <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                    <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                      <h2 className="text-base font-bold text-slate-900">پرفروش‌ترین محصولات</h2>
                      <span className="text-xs text-slate-500">بر اساس مجموع فروش</span>
                    </div>
                    {overview.analytics.topProducts.length === 0 ? (
                      <p className="p-6 text-xs text-slate-500 text-center">سفارشی ثبت نشده است.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-sm text-right">
                          <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 px-4 font-semibold">محصول</th>
                              <th className="py-2.5 px-4 font-semibold">دسته</th>
                              <th className="py-2.5 px-4 font-semibold">تعداد فروش</th>
                              <th className="py-2.5 px-4 font-semibold">درآمد</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100 text-xs">
                            {overview.analytics.topProducts.map((tp) => (
                              <tr key={tp.productId}>
                                <td className="py-2.5 px-4">
                                  <div className="font-bold text-slate-900">{tp.title}</div>
                                  <div className="font-mono text-[11px] text-slate-400">{tp.sku}</div>
                                </td>
                                <td className="py-2.5 px-4 text-slate-600">
                                  {getCategoryLabel(tp.category, taxonomyCategories, locale)}
                                </td>
                                <td className="py-2.5 px-4 font-semibold tabular-nums">
                                  {formatNumber(tp.unitsSold, locale)} عدد
                                </td>
                                <td className="py-2.5 px-4 font-extrabold text-slate-900 tabular-nums">
                                  {formatPrice(tp.revenue, locale)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </>
              )}

              {/* Quick Actions */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
                <h2 className="text-base font-bold text-slate-900">دسترسی سریع مدیر</h2>
                <div className="flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={openCreateProduct}
                    className="px-4 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-blue-800"
                  >
                    <Plus className="w-4 h-4" />
                    <span>افزودن محصول جدید</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('campaigns')}
                    className="px-4 py-2.5 rounded-xl bg-red-600 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-red-700"
                  >
                    <Flame className="w-4 h-4" />
                    <span>ساخت جشنواره تخفیف گروهی</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('taxonomy')}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                  >
                    مدیریت دسته‌بندی، برند و ویژگی‌ها
                  </button>
                  <button
                    type="button"
                    onClick={() => setSection('coupons')}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-slate-800 text-xs font-semibold hover:bg-slate-50"
                  >
                    تعریف کد تخفیف
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSection('users');
                      setUserModalOpen(true);
                    }}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-semibold inline-flex items-center gap-2 hover:bg-slate-800"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>تعریف انباردار یا کاربر جدید</span>
                  </button>
                </div>
              </div>
            </div>
          ) : section === 'products' ? (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">مدیریت کاتالوگ محصولات</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      جستجو، مرتب‌سازی روی سرستون‌های جدول، فیلتر موجودی و مدیریت کامل کالاها ({formatNumber(productsPageData.total, locale)} کالا)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          'avatech-products.csv',
                          ['SKU', 'Title', 'Category', 'Brand', 'Price', 'DiscountPrice', 'Stock', 'Shelf', 'Active'],
                          products.map((p) => [
                            p.sku,
                            p.title,
                            p.category,
                            p.brand,
                            p.price,
                            p.discountPrice ?? '',
                            p.stock,
                            p.warehouseLocation,
                            p.isActive ? 'Yes' : 'No',
                          ])
                        )
                      }
                      className="px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Download className="w-4 h-4" />
                      <span>خروجی CSV صفحه</span>
                    </button>
                    <button
                      type="button"
                      onClick={openCreateProduct}
                      className="px-4 py-2.5 rounded-lg bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      <span>محصول جدید</span>
                    </button>
                  </div>
                </div>

                {/* Search & Stock Filter Bar */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-6 relative">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      aria-label="جستجو در محصولات"
                      value={prodSearch}
                      onChange={(e) => setProdSearch(e.target.value)}
                      placeholder="جستجو بر اساس عنوان، SKU، برند، دسته‌بندی یا کد قفسه..."
                      className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <select
                      aria-label="فیلتر موجودی محصولات"
                      value={prodStockFilter}
                      onChange={(e) => setProdStockFilter(e.target.value as AdminStockFilter)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="all">همه وضعیت‌های موجودی</option>
                      <option value="in_stock">فقط کالاهای موجود</option>
                      <option value="low">کم‌موجود (در آستانه اتمام)</option>
                      <option value="out">ناموجود (موجودی صفر)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => toggleProductSort('createdAt')}
                      className={`px-3 py-2 text-xs rounded-lg border inline-flex items-center gap-1.5 ${
                        prodSortBy === 'createdAt'
                          ? 'border-blue-600 bg-blue-50 text-blue-800 font-semibold'
                          : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      <span>ترتیب ثبت</span>
                      {prodSortBy === 'createdAt' ? (
                        prodSortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5" /> : <ArrowDown className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpDown className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {productsLoading ? (
                <div className="p-8 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-11 bg-slate-100 rounded-lg animate-pulse" />
                  ))}
                </div>
              ) : products.length === 0 ? (
                <div className="p-10 text-center space-y-2">
                  <p className="text-sm text-slate-500">محصولی با این فیلتر یا جستجو پیدا نشد.</p>
                  {(prodSearch || prodStockFilter !== 'all') && (
                    <button
                      type="button"
                      onClick={() => {
                        setProdSearch('');
                        setProdStockFilter('all');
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
                    <thead className="bg-slate-50 text-xs text-slate-600 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4 font-semibold">
                          <button
                            type="button"
                            onClick={() => toggleProductSort('title')}
                            className="inline-flex items-center gap-1 hover:text-blue-700"
                          >
                            <span>محصول</span>
                            {prodSortBy === 'title' ? (
                              prodSortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-blue-700" /> : <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                            ) : (
                              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => toggleProductSort('sku')}
                            className="mr-2 text-[11px] text-slate-400 hover:text-blue-700 inline-flex items-center gap-0.5"
                          >
                            <span>(SKU)</span>
                            {prodSortBy === 'sku' && (
                              prodSortDir === 'asc' ? <ArrowUp className="w-3 h-3 text-blue-700" /> : <ArrowDown className="w-3 h-3 text-blue-700" />
                            )}
                          </button>
                        </th>
                        <th className="py-3 px-4 font-semibold">
                          <button
                            type="button"
                            onClick={() => toggleProductSort('category')}
                            className="inline-flex items-center gap-1 hover:text-blue-700"
                          >
                            <span>دسته / برند</span>
                            {prodSortBy === 'category' ? (
                              prodSortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-blue-700" /> : <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                            ) : (
                              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        </th>
                        <th className="py-3 px-4 font-semibold">
                          <button
                            type="button"
                            onClick={() => toggleProductSort('price')}
                            className="inline-flex items-center gap-1 hover:text-blue-700"
                          >
                            <span>قیمت فروش</span>
                            {prodSortBy === 'price' ? (
                              prodSortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-blue-700" /> : <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                            ) : (
                              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        </th>
                        <th className="py-3 px-4 font-semibold">
                          <button
                            type="button"
                            onClick={() => toggleProductSort('stock')}
                            className="inline-flex items-center gap-1 hover:text-blue-700"
                          >
                            <span>موجودی</span>
                            {prodSortBy === 'stock' ? (
                              prodSortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-blue-700" /> : <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                            ) : (
                              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        </th>
                        <th className="py-3 px-4 font-semibold">قفسه / آستانه هشدار</th>
                        <th className="py-3 px-4 font-semibold">
                          <button
                            type="button"
                            onClick={() => toggleProductSort('rating')}
                            className="inline-flex items-center gap-1 hover:text-blue-700"
                          >
                            <span>امتیاز</span>
                            {prodSortBy === 'rating' ? (
                              prodSortDir === 'asc' ? <ArrowUp className="w-3.5 h-3.5 text-blue-700" /> : <ArrowDown className="w-3.5 h-3.5 text-blue-700" />
                            ) : (
                              <ArrowUpDown className="w-3.5 h-3.5 text-slate-400" />
                            )}
                          </button>
                        </th>
                        <th className="py-3 px-4 font-semibold">وضعیت</th>
                        <th className="py-3 px-4 font-semibold">عملیات</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {products.map((p) => (
                        <tr key={p.id} className="hover:bg-slate-50/60">
                          <td className="py-3 px-4">
                            <div className="font-semibold text-slate-900">{p.title}</div>
                            <div className="font-mono text-xs text-slate-400">{p.sku}</div>
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {getCategoryLabel(p.category, taxonomyCategories)} · {p.brand}
                          </td>
                          <td className="py-3 px-4 text-xs font-bold tabular-nums text-slate-900">
                            {formatPrice(p.discountPrice ?? p.price, locale)}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold tabular-nums">
                            <span
                              className={
                                p.stock === 0
                                  ? 'text-red-600'
                                  : p.stock <= p.lowStockThreshold
                                  ? 'text-amber-700'
                                  : 'text-slate-900'
                              }
                            >
                              {formatNumber(p.stock, locale)} عدد
                            </span>
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <div className="flex flex-col gap-0.5">
                              <span dir="ltr" className="font-mono font-bold text-slate-800 w-fit">
                                {p.warehouseLocation || '—'}
                              </span>
                              <span className="text-[11px] text-slate-500 tabular-nums">
                                آستانه: {formatNumber(p.lowStockThreshold, locale)}
                                {p.stock === 0 ? (
                                  <span className="text-red-600 font-semibold ms-1.5">· اتمام موجودی</span>
                                ) : p.stock <= p.lowStockThreshold ? (
                                  <span className="text-amber-700 font-semibold ms-1.5">· زیر آستانه</span>
                                ) : null}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 text-xs tabular-nums text-slate-700">
                            {p.reviewCount > 0 ? `${p.ratingAvg.toFixed(1)} (${formatNumber(p.reviewCount, locale)})` : '—'}
                          </td>
                          <td className="py-3 px-4 text-xs">
                            <button
                              type="button"
                              onClick={() => void handleToggleProductActive(p)}
                              className={`px-2.5 py-1 rounded-md border font-medium inline-flex items-center gap-1 ${
                                p.isActive
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 bg-slate-100 text-slate-500'
                              }`}
                            >
                              {p.isActive ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                              <span>{p.isActive ? 'فعال' : 'مخفی'}</span>
                            </button>
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openEditProduct(p)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                                title="ویرایش"
                                aria-label={`ویرایش ${p.title}`}
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openDuplicateProduct(p)}
                                className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                                title="کپی محصول"
                                aria-label={`کپی ${p.title}`}
                              >
                                <Copy className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void handleDeleteProduct(p)}
                                className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                title="حذف"
                                aria-label={`حذف ${p.title}`}
                              >
                                <Trash2 className="w-4 h-4" />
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
                page={productsPageData.page}
                totalPages={productsPageData.totalPages}
                total={productsPageData.total}
                locale={locale}
                onPageChange={setProdPage}
              />
            </div>
          ) : section === 'taxonomy' ? (
            <div className="space-y-6">
              {/* Categories Management */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">مدیریت دسته‌بندی‌ها</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    دسته‌بندی‌های تعریف‌شده هم در مسیر URL فروشگاه (/category/slug) و هم در فرم ساخت محصول و SKU خودکار استفاده می‌شوند.
                  </p>
                </div>

                <form onSubmit={handleCreateCategory} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-3">
                    <label htmlFor="tax-cat-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      نام فارسی دسته
                    </label>
                    <input
                      id="tax-cat-name"
                      type="text"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      placeholder="مثلاً: تبلت"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor="tax-cat-slug" className="block text-xs font-semibold text-slate-700 mb-1">
                      اسلاگ URL (انگلیسی)
                    </label>
                    <input
                      id="tax-cat-slug"
                      type="text"
                      required
                      dir="ltr"
                      value={catSlug}
                      onChange={(e) => setCatSlug(e.target.value)}
                      placeholder="tablet"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor="tax-cat-prefix" className="block text-xs font-semibold text-slate-700 mb-1">
                      پیشوند SKU
                    </label>
                    <input
                      id="tax-cat-prefix"
                      type="text"
                      required
                      dir="ltr"
                      value={catPrefix}
                      onChange={(e) => setCatPrefix(e.target.value.toUpperCase())}
                      placeholder="TAB"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4 flex gap-2">
                    <input
                      type="text"
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      placeholder="توضیح کوتاه سئو (اختیاری)"
                      className="flex-1 px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 whitespace-nowrap"
                    >
                      افزودن دسته
                    </button>
                  </div>
                </form>

                <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {taxonomyCategories.map((c) => (
                    <div key={c.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-bold text-slate-900">
                          {c.name}{' '}
                          <span className="font-mono text-slate-500">(/category/{c.slug} · {c.skuPrefix})</span>
                        </div>
                        {c.description && <p className="text-slate-500">{c.description}</p>}
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.toggleAdminCategory(c.id, !c.isActive);
                            await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
                          }}
                          className={`px-2.5 py-1 rounded-md border ${
                            c.isActive
                              ? 'border-emerald-200 text-emerald-700 bg-emerald-50'
                              : 'border-slate-200 text-slate-500'
                          }`}
                        >
                          {c.isActive ? 'فعال' : 'غیرفعال'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteAdminCategory(c.id);
                            await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
                            showToast('دسته‌بندی حذف شد', 'info');
                          }}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          aria-label={`حذف دسته ${c.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Brands Management */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">لیست برندهای مجاز</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    جلوگیری از تایپ نادرست نام برندها در فیلترهای فروشگاه و تولید یکنواخت کد SKU
                  </p>
                </div>

                <form onSubmit={handleCreateBrand} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label htmlFor="tax-brand-name" className="block text-xs font-semibold text-slate-700 mb-1">
                      نام استاندارد برند
                    </label>
                    <input
                      id="tax-brand-name"
                      type="text"
                      required
                      dir="ltr"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="HP / MSI / Logitech"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <label htmlFor="tax-brand-code" className="block text-xs font-semibold text-slate-700 mb-1">
                      کد کوتاه برند در SKU
                    </label>
                    <input
                      id="tax-brand-code"
                      type="text"
                      required
                      dir="ltr"
                      value={brandSkuCode}
                      onChange={(e) => setBrandSkuCode(e.target.value.toUpperCase())}
                      placeholder="MSI"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      افزودن برند
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {taxonomyBrands.map((b) => (
                    <div
                      key={b.id}
                      className="border border-slate-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-bold text-slate-900">{b.name}</span>
                        <span className="text-slate-400 font-mono mr-2">({b.skuCode})</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={async () => {
                            await api.toggleAdminBrand(b.id, !b.isActive);
                            await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
                          }}
                          className={`px-2 py-0.5 rounded text-[11px] ${
                            b.isActive ? 'text-emerald-700 bg-emerald-50' : 'text-slate-400 bg-slate-100'
                          }`}
                        >
                          {b.isActive ? 'فعال' : 'مخفی'}
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await api.deleteAdminBrand(b.id);
                            await Promise.all([fetchOverviewAndTaxonomy(), refreshProducts()]);
                          }}
                          className="p-1 text-red-600 hover:bg-red-50 rounded"
                          aria-label={`حذف برند ${b.name}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Standardized Spec Options */}
              <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
                <div>
                  <h2 className="text-base font-bold text-slate-900">مقادیر استاندارد مشخصات فنی</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    انتخاب رم، حافظه، پردازنده و نمایشگر از لیست استاندارد برای فیلترینگ بدون خطا در فروشگاه
                  </p>
                </div>

                <form onSubmit={handleCreateSpecOption} className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-4">
                    <label htmlFor="tax-spec-type" className="block text-xs font-semibold text-slate-700 mb-1">
                      نوع مشخصه
                    </label>
                    <select
                      id="tax-spec-type"
                      value={specType}
                      onChange={(e) => setSpecType(e.target.value as SpecOptionType)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {(Object.keys(SPEC_TYPE_LABELS) as SpecOptionType[]).map((k) => (
                        <option key={k} value={k}>
                          {SPEC_TYPE_LABELS[k]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-5">
                    <label htmlFor="tax-spec-value" className="block text-xs font-semibold text-slate-700 mb-1">
                      مقدار استاندارد
                    </label>
                    <input
                      id="tax-spec-value"
                      type="text"
                      required
                      dir="ltr"
                      value={specValue}
                      onChange={(e) => setSpecValue(e.target.value)}
                      placeholder="مثلاً: 48GB یا 4TB SSD"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <button
                      type="submit"
                      className="w-full px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                    >
                      افزودن مقدار
                    </button>
                  </div>
                </form>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(Object.keys(SPEC_TYPE_LABELS) as SpecOptionType[]).map((tKey) => {
                    const opts = taxonomySpecs.filter((s) => s.specType === tKey);
                    return (
                      <div key={tKey} className="border border-slate-200 rounded-xl p-4 space-y-2.5">
                        <h3 className="text-xs font-bold text-slate-900">{SPEC_TYPE_LABELS[tKey]}</h3>
                        <div className="divide-y divide-slate-100">
                          {opts.map((opt) => (
                            <div
                              key={opt.id}
                              className="py-1.5 flex items-center justify-between text-xs"
                            >
                              <span dir="ltr" className="font-mono text-slate-700">
                                {opt.value}
                              </span>
                              <button
                                type="button"
                                onClick={async () => {
                                  await api.deleteAdminSpecOption(opt.id);
                                  await fetchOverviewAndTaxonomy();
                                }}
                                className="text-slate-400 hover:text-red-600 p-1"
                                aria-label={`حذف ${opt.value}`}
                              >
                                <X className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ) : section === 'coupons' ? (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateCoupon}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900">ساخت کد تخفیف جدید</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    ایجاد کد تخفیف درصدی یا مبلغ ثابت با کنترل حداقل مبلغ خرید و محدودیت تعداد مصرف
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label htmlFor="cpn-code" className="block text-xs font-semibold text-slate-700 mb-1">
                      کد تخفیف (انگلیسی)
                    </label>
                    <input
                      id="cpn-code"
                      type="text"
                      required
                      dir="ltr"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder="AVA10"
                      className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-type" className="block text-xs font-semibold text-slate-700 mb-1">
                      نوع تخفیف
                    </label>
                    <select
                      id="cpn-type"
                      value={couponType}
                      onChange={(e) => setCouponType(e.target.value as 'percent' | 'fixed')}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="percent">درصدی (٪)</option>
                      <option value="fixed">مبلغ ثابت (تومان)</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor="cpn-value" className="block text-xs font-semibold text-slate-700 mb-1">
                      {couponType === 'percent' ? 'درصد تخفیف' : 'مبلغ تخفیف (تومان)'}
                    </label>
                    <input
                      id="cpn-value"
                      type="number"
                      min={1}
                      max={couponType === 'percent' ? 95 : undefined}
                      required
                      value={couponValue}
                      onChange={(e) => setCouponValue(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                  <div>
                    <label htmlFor="cpn-min" className="block text-xs text-slate-600 mb-1">
                      حداقل سبد (تومان)
                    </label>
                    <input
                      id="cpn-min"
                      type="number"
                      min={0}
                      value={couponMinOrder}
                      onChange={(e) => setCouponMinOrder(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-cap" className="block text-xs text-slate-600 mb-1">
                      سقف تخفیف (تومان)
                    </label>
                    <input
                      id="cpn-cap"
                      type="number"
                      min={0}
                      placeholder="اختیاری"
                      value={couponMaxDiscount}
                      onChange={(e) => setCouponMaxDiscount(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-limit" className="block text-xs text-slate-600 mb-1">
                      ظرفیت کل استفاده (همه اعضا)
                    </label>
                    <input
                      id="cpn-limit"
                      type="number"
                      min={1}
                      placeholder="نامحدود"
                      value={couponUsageLimit}
                      onChange={(e) => setCouponUsageLimit(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-per-user" className="block text-xs text-slate-600 mb-1">
                      سقف مجاز برای هر کاربر
                    </label>
                    <input
                      id="cpn-per-user"
                      type="number"
                      min={1}
                      placeholder="نامحدود (مثلاً ۱)"
                      value={couponPerUserLimit}
                      onChange={(e) => setCouponPerUserLimit(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="cpn-exp" className="block text-xs text-slate-600 mb-1">
                      تاریخ انقضا (میلادی)
                    </label>
                    <input
                      id="cpn-exp"
                      type="date"
                      dir="ltr"
                      value={couponExpiresAt}
                      onChange={(e) => setCouponExpiresAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800"
                >
                  ثبت کد تخفیف
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h2 className="text-base font-bold text-slate-900">کدهای تخفیف تعریف‌شده</h2>
                </div>
                {coupons.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">هنوز کد تخفیفی ساخته نشده است.</p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {coupons.map((cpn) => (
                      <div
                        key={cpn.id}
                        className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs"
                      >
                        <div className="space-y-1">
                          <div className="font-mono font-extrabold text-sm text-slate-900">
                            {cpn.code}
                          </div>
                          <div className="text-slate-600">
                            {cpn.discountType === 'percent'
                              ? `${formatNumber(cpn.discountValue, locale)}٪ تخفیف`
                              : `${formatPrice(cpn.discountValue, locale)} تخفیف`}{' '}
                            · حداقل سبد: {formatPrice(cpn.minOrderAmount, locale)} · مصرف کل:{' '}
                            {formatNumber(cpn.usedCount, locale)}
                            {cpn.usageLimit !== null
                              ? ` از ${formatNumber(cpn.usageLimit, locale)}`
                              : ' (نامحدود)'}
                            {cpn.perUserLimit !== null
                              ? ` · سقف هر نفر: ${formatNumber(cpn.perUserLimit, locale)} بار`
                              : ' · هر نفر نامحدود'}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.toggleAdminCoupon(cpn.id, !cpn.isActive);
                              await fetchCouponsSection();
                            }}
                            className={`px-3 py-1.5 rounded-lg border font-medium ${
                              cpn.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 text-slate-500'
                            }`}
                          >
                            {cpn.isActive ? 'فعال' : 'غیرفعال'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteAdminCoupon(cpn.id);
                              await fetchCouponsSection();
                              showToast('کد تخفیف حذف شد', 'info');
                            }}
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                            aria-label={`حذف کد ${cpn.code}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : section === 'campaigns' ? (
            <div className="space-y-6">
              <form
                onSubmit={handleCreateCampaign}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div>
                  <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
                    <Flame className="w-4 h-4 text-red-600" />
                    <span>ایجاد جشنواره تخفیف گروهی زمان‌دار</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    چند محصول را هم‌زمان زیر یک تایمر شمارش معکوس قرار دهید و برای هر کالا قیمت یا درصد تخفیف دلخواه تعیین کنید.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="camp-title" className="block text-xs font-semibold text-slate-700 mb-1">
                      عنوان جشنواره
                    </label>
                    <input
                      id="camp-title"
                      type="text"
                      required
                      value={campTitle}
                      onChange={(e) => setCampTitle(e.target.value)}
                      placeholder="مثلاً: فروش ویژه پایان هفته سخت‌افزار"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="camp-desc" className="block text-xs font-semibold text-slate-700 mb-1">
                      توضیح کوتاه جشنواره
                    </label>
                    <input
                      id="camp-desc"
                      type="text"
                      value={campDesc}
                      onChange={(e) => setCampDesc(e.target.value)}
                      placeholder="توضیح نمایش‌داده‌شده در بنر صفحه تخفیف‌ها"
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
                  <div>
                    <label htmlFor="camp-start" className="block text-xs font-semibold text-slate-700 mb-1">
                      شروع جشنواره
                    </label>
                    <input
                      id="camp-start"
                      type="datetime-local"
                      required
                      dir="ltr"
                      value={campStartsAt}
                      onChange={(e) => setCampStartsAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <div>
                    <label htmlFor="camp-end" className="block text-xs font-semibold text-slate-700 mb-1">
                      پایان جشنواره (تایمر)
                    </label>
                    <input
                      id="camp-end"
                      type="datetime-local"
                      required
                      dir="ltr"
                      value={campEndsAt}
                      onChange={(e) => setCampEndsAt(e.target.value)}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono"
                    />
                  </div>
                  <label className="inline-flex items-center gap-2 py-2 text-xs font-medium cursor-pointer">
                    <input
                      type="checkbox"
                      checked={campActive}
                      onChange={(e) => setCampActive(e.target.checked)}
                      className="w-4 h-4 accent-red-600"
                    />
                    <span>انتشار فوری جشنواره در صفحه اصلی و /deals</span>
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-bold text-slate-900">
                    انتخاب گروهی محصولات و قیمت تخفیف‌خورده ({formatNumber(Object.values(campSelection).filter((x) => x.selected).length, locale)} کالا انتخاب شده)
                  </div>
                  <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-72 overflow-y-auto">
                    {(campaignCatalog.length > 0 ? campaignCatalog : products)
                      .filter((p) => p.isActive)
                      .map((p) => {
                        const sel = campSelection[p.id];
                        const isSelected = Boolean(sel?.selected);
                        const flashVal = Number(sel?.flashPrice || 0);
                        const pctVal =
                          isSelected && flashVal > 0 && flashVal < p.price
                            ? Math.round(((p.price - flashVal) / p.price) * 100)
                            : 0;

                        return (
                          <div
                            key={p.id}
                            className={`p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs ${
                              isSelected ? 'bg-red-50/40' : ''
                            }`}
                          >
                            <label className="flex items-center gap-2.5 cursor-pointer flex-1 min-w-0">
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={() => toggleCampaignProduct(p)}
                                className="w-4 h-4 accent-red-600 shrink-0"
                              />
                              <div className="min-w-0">
                                <div className="font-bold text-slate-900 truncate">{p.title}</div>
                                <div className="text-[11px] text-slate-500 tabular-nums">
                                  قیمت پایه: {formatPrice(p.price, locale)}
                                </div>
                              </div>
                            </label>

                            {isSelected && (
                              <div className="flex items-center gap-2 shrink-0">
                                <div className="w-20">
                                  <label className="sr-only">درصد تخفیف</label>
                                  <input
                                    type="number"
                                    min={1}
                                    max={90}
                                    value={pctVal || ''}
                                    onChange={(e) => setCampaignItemDiscountPct(p, e.target.value)}
                                    placeholder="٪"
                                    className="w-full px-2 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums"
                                  />
                                </div>
                                <span className="text-slate-400">٪</span>
                                <div className="w-36">
                                  <label className="sr-only">قیمت ویژه (تومان)</label>
                                  <input
                                    type="number"
                                    min={1000}
                                    max={p.price - 1}
                                    required={isSelected}
                                    value={sel?.flashPrice ?? ''}
                                    onChange={(e) => setCampaignItemFlashPrice(p.id, e.target.value)}
                                    placeholder="قیمت جشنواره"
                                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white tabular-nums font-bold"
                                  />
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-red-600 text-white text-xs font-bold hover:bg-red-700"
                >
                  ثبت و شروع جشنواره تخفیف
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 border-b border-slate-200">
                  <h2 className="text-base font-bold text-slate-900">جشنواره‌های تعریف‌شده</h2>
                </div>
                {campaigns.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">
                    هنوز جشنواره تخفیف گروهی ثبت نشده است.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {campaigns.map((camp) => (
                      <div key={camp.id} className="p-5 space-y-3">
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-bold text-sm text-slate-900">{camp.title}</span>
                              <CountdownTimer endsAt={camp.endsAt} locale={locale} compact />
                            </div>
                            {camp.description && (
                              <p className="text-xs text-slate-500">{camp.description}</p>
                            )}
                            <p className="text-[11px] text-slate-400">
                              {formatNumber(camp.items.length, locale)} محصول در جشنواره · پایان:{' '}
                              {formatDate(camp.endsAt, locale)}
                            </p>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                await api.toggleAdminCampaign(camp.id, !camp.isActive);
                                await Promise.all([fetchCampaignsSection(), refreshProducts()]);
                              }}
                              className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                                camp.isActive
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                  : 'border-slate-200 text-slate-500'
                              }`}
                            >
                              {camp.isActive ? 'فعال' : 'غیرفعال'}
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await api.deleteAdminCampaign(camp.id);
                                await Promise.all([fetchCampaignsSection(), refreshProducts()]);
                                showToast('جشنواره تخفیف حذف شد', 'info');
                              }}
                              className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              aria-label={`حذف جشنواره ${camp.title}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                          {camp.items.map((item) => (
                            <div
                              key={`${camp.id}-${item.productId}`}
                              className="flex items-center justify-between text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2"
                            >
                              <span className="font-medium text-slate-800 truncate max-w-[60%]">
                                {item.productTitle || `#${item.productId}`}
                              </span>
                              <div className="text-left tabular-nums">
                                <span className="font-bold text-red-600">
                                  {formatPrice(item.flashPrice, locale)}
                                </span>
                                {item.originalPrice && (
                                  <span className="block text-[10px] text-slate-400 line-through">
                                    {formatPrice(item.originalPrice, locale)}
                                  </span>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : section === 'banners' ? (
            <div className="space-y-6">
              <form
                onSubmit={handleSaveBanner}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {editingBanner ? 'ویرایش بنر اسلایدر' : 'افزودن بنر جدید به اسلایدر صفحه اصلی'}
                    </h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      تصاویر عریض ۱۶:۹ آپلودی به‌صورت خودکار بهینه‌سازی می‌شوند و مستقیم در اسلایدر بالای صفحه اصلی نمایش داده خواهند شد.
                    </p>
                  </div>
                  {editingBanner && (
                    <button
                      type="button"
                      onClick={resetBannerForm}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                    >
                      انصراف از ویرایش
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="bn-title" className="block text-xs font-semibold text-slate-700 mb-1">
                      عنوان اصلی بنر
                    </label>
                    <input
                      id="bn-title"
                      type="text"
                      required
                      value={bannerTitle}
                      onChange={(e) => setBannerTitle(e.target.value)}
                      placeholder="مثلاً: جشنواره فروش ویژه پرچمداران و تجهیزات استودیویی"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="bn-kicker" className="block text-xs font-semibold text-slate-700 mb-1">
                      برچسب بالای تیتر (Kicker)
                    </label>
                    <input
                      id="bn-kicker"
                      type="text"
                      value={bannerKicker}
                      onChange={(e) => setBannerKicker(e.target.value)}
                      placeholder="کمپین فصلی آواتک · تخفیف ویژه"
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="bn-subtitle" className="block text-xs font-semibold text-slate-700 mb-1">
                    توضیح کوتاه بنر
                  </label>
                  <input
                    id="bn-subtitle"
                    type="text"
                    value={bannerSubtitle}
                    onChange={(e) => setBannerSubtitle(e.target.value)}
                    placeholder="تخفیف‌های شگفت‌انگیز محدود همراه با ضمانت اصالت و ارسال سریع"
                    className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div>
                    <label htmlFor="bn-cta-label" className="block text-xs font-semibold text-slate-700 mb-1">
                      متن دکمه اقدام (CTA)
                    </label>
                    <input
                      id="bn-cta-label"
                      type="text"
                      value={bannerCtaLabel}
                      onChange={(e) => setBannerCtaLabel(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="bn-cta-path" className="block text-xs font-semibold text-slate-700 mb-1">
                      مسیر مقصد لینک
                    </label>
                    <select
                      id="bn-cta-path"
                      value={bannerCtaPath}
                      onChange={(e) => setBannerCtaPath(e.target.value)}
                      className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="/deals">تخفیف‌های ویژه (/deals)</option>
                      <option value="/shop">همه محصولات فروشگاه (/shop)</option>
                      <option value="/category/laptop">لپ‌تاپ‌ها (/category/laptop)</option>
                      <option value="/category/mobile">موبایل‌ها (/category/mobile)</option>
                      <option value="/category/accessory">لوازم جانبی (/category/accessory)</option>
                      <option value="/compare">مقایسه محصولات (/compare)</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-2 gap-3 items-end">
                    <div>
                      <label htmlFor="bn-sort" className="block text-xs font-semibold text-slate-700 mb-1">
                        ترتیب نمایش
                      </label>
                      <input
                        id="bn-sort"
                        type="number"
                        min={0}
                        value={bannerSortOrder}
                        onChange={(e) => setBannerSortOrder(e.target.value)}
                        className="w-full px-3 py-2 text-xs sm:text-sm border border-slate-200 rounded-lg tabular-nums"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 pb-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={bannerActive}
                        onChange={(e) => setBannerActive(e.target.checked)}
                        className="w-4 h-4 accent-blue-700"
                      />
                      <span>فعال</span>
                    </label>
                  </div>
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-3 bg-slate-50/50">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-900">تصویر پس‌زمینه بنر</span>
                    <label className="px-3 py-1.5 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer inline-flex items-center gap-1.5">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{bannerUploading ? 'در حال بهینه‌سازی...' : 'آپلود و بهینه‌سازی تصویر'}</span>
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={bannerUploading}
                        onChange={handleUploadBannerImage}
                        className="hidden"
                      />
                    </label>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    <div className="md:col-span-5 aspect-[16/9] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                      <img
                        src={bannerImageUrl}
                        alt="پیش‌نمایش بنر"
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="md:col-span-7 space-y-2.5">
                      <div>
                        <label htmlFor="bn-preset" className="block text-[11px] font-semibold text-slate-600 mb-1">
                          انتخاب از تصاویر آماده استودیو
                        </label>
                        <select
                          id="bn-preset"
                          value={
                            HERO_BANNER_PRESETS.some((x) => x.url === bannerImageUrl)
                              ? bannerImageUrl
                              : ''
                          }
                          onChange={(e) => {
                            if (e.target.value) setBannerImageUrl(e.target.value);
                          }}
                          className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                        >
                          <option value="">آدرس سفارشی / آپلودشده</option>
                          {HERO_BANNER_PRESETS.map((p) => (
                            <option key={p.url} value={p.url}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label htmlFor="bn-img-url" className="block text-[11px] font-semibold text-slate-600 mb-1">
                          آدرس مستقیم تصویر
                        </label>
                        <input
                          id="bn-img-url"
                          type="text"
                          required
                          dir="ltr"
                          value={bannerImageUrl}
                          onChange={(e) => setBannerImageUrl(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono border border-slate-200 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-5 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold hover:bg-blue-700"
                >
                  {editingBanner ? 'ذخیره تغییرات بنر' : 'ثبت بنر جدید'}
                </button>
              </form>

              <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex items-center justify-between">
                  <h3 className="text-base font-bold text-slate-900">بنرهای اسلایدر ثبت‌شده</h3>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {formatNumber(adminBanners.length, locale)} بنر
                  </span>
                </div>
                {bannersLoading ? (
                  <div className="p-6 space-y-3">
                    {Array.from({ length: 3 }).map((_, i) => (
                      <div key={i} className="h-24 bg-slate-100 rounded-xl animate-pulse" />
                    ))}
                  </div>
                ) : adminBanners.length === 0 ? (
                  <p className="p-8 text-center text-xs text-slate-500">
                    هیچ بنری ثبت نشده است.
                  </p>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {adminBanners.map((b) => (
                      <div
                        key={b.id}
                        className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                      >
                        <div className="flex items-start gap-4 min-w-0 flex-1">
                          <img
                            src={b.imageUrl}
                            alt={b.title}
                            referrerPolicy="no-referrer"
                            className="w-32 aspect-[16/9] rounded-lg object-cover bg-slate-100 shrink-0 border border-slate-200"
                          />
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-bold text-slate-900">{b.title}</span>
                              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                                ترتیب: {formatNumber(b.sortOrder, locale)}
                              </span>
                            </div>
                            {b.kicker && (
                              <p className="text-[11px] font-semibold text-blue-700">{b.kicker}</p>
                            )}
                            <p className="text-xs text-slate-500 line-clamp-1">{b.subtitle}</p>
                            <p className="text-[11px] text-slate-400 font-mono">
                              {b.ctaLabel} → {b.ctaPath}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={async () => {
                              await api.updateAdminBanner(b.id, { isActive: !b.isActive });
                              await Promise.all([fetchBannersSection(), refreshBanners()]);
                            }}
                            className={`px-3 py-1.5 rounded-lg border text-xs font-medium ${
                              b.isActive
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                                : 'border-slate-200 text-slate-500'
                            }`}
                          >
                            {b.isActive ? 'فعال' : 'غیرفعال'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleEditBanner(b)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100"
                            aria-label={`ویرایش ${b.title}`}
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await api.deleteAdminBanner(b.id);
                              await Promise.all([fetchBannersSection(), refreshBanners()]);
                              showToast('بنر حذف شد', 'info');
                            }}
                            className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                            aria-label={`حذف ${b.title}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : section === 'messages' ? (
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
          ) : section === 'orders' ? (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">مدیریت تمامی سفارش‌ها</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      مرتب‌سازی خودکار از جدیدترین به قدیمی‌ترین سفارش · مجموع:{' '}
                      {formatNumber(ordersPageData.total, locale)} سفارش
                    </p>
                  </div>
                  {orders.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          'avatech-orders.csv',
                          ['OrderNumber', 'Customer', 'Phone', 'City', 'DeliveryMethod', 'ShippingCost', 'TotalAmount', 'Status', 'TrackingCode', 'CreatedAt'],
                          orders.map((o) => [
                            o.orderNumber,
                            o.customerName,
                            o.customerPhone,
                            o.shippingCity,
                            o.deliveryMethod,
                            o.shippingCost,
                            o.totalAmount,
                            o.status,
                            o.trackingCode || '',
                            o.createdAt,
                          ])
                        )
                      }
                      className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50"
                    >
                      <Download className="w-4 h-4" />
                      <span>خروجی CSV صفحه</span>
                    </button>
                  )}
                </div>

                {/* Search & Order Status Filter */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <div className="sm:col-span-8 relative">
                    <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="search"
                      aria-label="جستجو در سفارش‌ها"
                      value={orderSearch}
                      onChange={(e) => setOrderSearch(e.target.value)}
                      placeholder="جستجو با کد سفارش (مثلاً AVA-...)، نام خریدار، شماره تماس، شهر یا کد رهگیری..."
                      className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                    />
                  </div>
                  <div className="sm:col-span-4">
                    <select
                      aria-label="فیلتر وضعیت سفارش‌ها"
                      value={orderStatusFilter}
                      onChange={(e) => setOrderStatusFilter(e.target.value as OrderStatus | 'all')}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                    >
                      <option value="all">همه وضعیت‌های سفارش</option>
                      {(
                        [
                          'pending',
                          'processing',
                          'packed',
                          'shipped',
                          'delivered',
                          'cancelled',
                        ] as OrderStatus[]
                      ).map((st) => (
                        <option key={st} value={st}>
                          {ORDER_STATUS_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6">
                {ordersLoading ? (
                  <div className="space-y-3">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <div key={i} className="h-28 bg-slate-100 rounded-xl animate-pulse" />
                    ))}
                  </div>
                ) : orders.length === 0 ? (
                  <div className="text-center py-8 space-y-2">
                    <p className="text-sm text-slate-500">سفارشی با این مشخصات پیدا نشد.</p>
                    {(orderSearch || orderStatusFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setOrderSearch('');
                          setOrderStatusFilter('all');
                        }}
                        className="px-3.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        پاک‌کردن فیلترها
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {orders.map((order) => (
                      <div
                        key={order.id}
                        className="border border-slate-200 rounded-xl p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-4">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono font-bold text-sm text-slate-900">
                                {order.orderNumber}
                              </span>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                {order.deliveryMethod === 'in_person' ? 'خرید حضوری' : order.shippingCity}
                              </span>
                              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                                {ORDER_STATUS_LABELS[order.status]}
                              </span>
                            </div>
                            <div className="text-xs text-slate-500">
                              {order.customerName} ({order.customerPhone}) · ارسال:{' '}
                              {order.shippingCost === 0
                                ? 'رایگان'
                                : formatPrice(order.shippingCost, locale)}{' '}
                              · {formatDate(order.createdAt, locale)}
                            </div>
                            <div className="text-xs text-slate-700">
                              {order.items.map((i) => `${i.productTitle} (×${i.quantity})`).join('، ')}
                            </div>
                            {order.couponCode && (
                              <div className="text-xs text-emerald-700 font-medium">
                                کد تخفیف: {order.couponCode} (-{formatPrice(order.discountAmount, locale)})
                              </div>
                            )}
                          </div>

                          <div className="text-sm font-extrabold text-slate-900 tabular-nums">
                            {formatPrice(order.totalAmount, locale)}
                          </div>
                        </div>

                        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-1.5 flex-1 min-w-[210px] max-w-sm">
                            <input
                              type="text"
                              dir="ltr"
                              value={orderTrackingDrafts[order.id] ?? ''}
                              onChange={(e) =>
                                setOrderTrackingDrafts((prev) => ({
                                  ...prev,
                                  [order.id]: e.target.value,
                                }))
                              }
                              placeholder="کد رهگیری مرسوله (TRK-...)"
                              className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg font-mono"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveOrderTracking(order)}
                              className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 inline-flex items-center gap-1"
                            >
                              <Save className="w-3.5 h-3.5" />
                              <span>ذخیره</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <select
                              aria-label={`وضعیت سفارش ${order.orderNumber}`}
                              value={order.status}
                              onChange={(e) =>
                                void handleOrderStatusChange(order.id, e.target.value as OrderStatus)
                              }
                              className="px-3 py-1.5 text-xs border border-slate-200 rounded-lg bg-white font-semibold"
                            >
                              {(
                                [
                                  'pending',
                                  'processing',
                                  'packed',
                                  'shipped',
                                  'delivered',
                                  'cancelled',
                                ] as OrderStatus[]
                              ).map((st) => (
                                <option key={st} value={st}>
                                  {ORDER_STATUS_LABELS[st]}
                                </option>
                              ))}
                            </select>

                            <button
                              type="button"
                              onClick={() => setInvoiceOrder(order)}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 inline-flex items-center gap-1.5"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              <span>چاپ فاکتور</span>
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <PaginationControls
                page={ordersPageData.page}
                totalPages={ordersPageData.totalPages}
                total={ordersPageData.total}
                locale={locale}
                onPageChange={setOrderPage}
              />
            </div>
          ) : section === 'users' ? (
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
          ) : section === 'reviews' ? (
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
          ) : section === 'logs' ? (
            <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
              <div className="p-5 border-b border-slate-200 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">گزارش جامع تغییرات موجودی</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      فیلتر بر اساس تاریخ دقیق یا بازه زمانی (از تاریخ تا تاریخ) · مجموع:{' '}
                      {formatNumber(logsPageData.total, locale)} رکورد
                    </p>
                  </div>
                  {logs.length > 0 && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadCsv(
                          'avatech-inventory-logs.csv',
                          ['Date', 'Product', 'SKU', 'Actor', 'Delta', 'NewStock', 'Reason'],
                          logs.map((l) => [
                            l.createdAt,
                            l.productTitle,
                            l.productSku,
                            l.actorName,
                            l.delta,
                            l.newStock,
                            l.reason,
                          ])
                        )
                      }
                      className="px-3.5 py-2 rounded-lg border border-slate-200 bg-white text-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-slate-50"
                    >
                      <Download className="w-4 h-4" />
                      <span>خروجی CSV گزارش انبار</span>
                    </button>
                  )}
                </div>

                {/* Date Filters & Search */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
                  <div className="lg:col-span-4 relative">
                    <label htmlFor="log-search" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      جستجو (محصول، SKU، انجام‌دهنده یا علت)
                    </label>
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        id="log-search"
                        type="search"
                        value={logSearch}
                        onChange={(e) => setLogSearch(e.target.value)}
                        placeholder="مثلاً: بازگشت موجودی، ASUS، LAP-..."
                        className="w-full pr-9 pl-3 py-2 text-xs border border-slate-200 rounded-lg bg-slate-50/50 focus:bg-white focus:border-blue-600 outline-none"
                      />
                    </div>
                  </div>
                  <div className="lg:col-span-3">
                    <label htmlFor="log-exact-date" className="block text-[11px] font-semibold text-slate-600 mb-1 flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5 text-blue-700" />
                      <span>فیلتر تاریخ دقیق (یک روز)</span>
                    </label>
                    <input
                      id="log-exact-date"
                      type="date"
                      dir="ltr"
                      value={logExactDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLogExactDate(val);
                        if (val) {
                          setLogFromDate('');
                          setLogToDate('');
                        }
                      }}
                      className="w-full px-3 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label htmlFor="log-from-date" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      از تاریخ (بازه)
                    </label>
                    <input
                      id="log-from-date"
                      type="date"
                      dir="ltr"
                      value={logFromDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLogFromDate(val);
                        if (val) setLogExactDate('');
                      }}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <div className="lg:col-span-2">
                    <label htmlFor="log-to-date" className="block text-[11px] font-semibold text-slate-600 mb-1">
                      تا تاریخ (بازه)
                    </label>
                    <input
                      id="log-to-date"
                      type="date"
                      dir="ltr"
                      value={logToDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setLogToDate(val);
                        if (val) setLogExactDate('');
                      }}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                  <div className="lg:col-span-1">
                    {(logExactDate || logFromDate || logToDate || logSearch) && (
                      <button
                        type="button"
                        onClick={() => {
                          setLogExactDate('');
                          setLogFromDate('');
                          setLogToDate('');
                          setLogSearch('');
                        }}
                        className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        title="حذف فیلتر تاریخ"
                      >
                        پاک
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {logsLoading ? (
                <div className="p-8 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div key={i} className="h-10 bg-slate-100 rounded-lg animate-pulse" />
                  ))}
                </div>
              ) : logs.length === 0 ? (
                <p className="text-sm text-slate-500 py-10 text-center">
                  گزارش گردش انباری در این بازه یا جستجو پیدا نشد.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm text-right">
                    <thead className="bg-slate-50 text-xs text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4 font-semibold">تاریخ</th>
                        <th className="py-3 px-4 font-semibold">محصول</th>
                        <th className="py-3 px-4 font-semibold">انجام‌دهنده</th>
                        <th className="py-3 px-4 font-semibold">تغییر</th>
                        <th className="py-3 px-4 font-semibold">موجودی جدید</th>
                        <th className="py-3 px-4 font-semibold">علت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {logs.map((l) => (
                        <tr key={l.id}>
                          <td className="py-3 px-4 text-xs text-slate-500">
                            {formatDate(l.createdAt, locale)}
                          </td>
                          <td className="py-3 px-4 text-xs font-semibold text-slate-900">
                            {l.productTitle}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">
                            {l.actorName} ({ROLE_LABELS[l.actorRole]})
                          </td>
                          <td
                            className={`py-3 px-4 font-mono text-xs font-bold ${
                              l.delta >= 0 ? 'text-emerald-700' : 'text-red-600'
                            }`}
                          >
                            {l.delta >= 0 ? `+${l.delta}` : l.delta}
                          </td>
                          <td className="py-3 px-4 text-xs tabular-nums">
                            {formatNumber(l.newStock, locale)}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{l.reason}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <PaginationControls
                page={logsPageData.page}
                totalPages={logsPageData.totalPages}
                total={logsPageData.total}
                locale={locale}
                onPageChange={setLogPage}
              />
            </div>
          ) : section === 'audit' ? (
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
          ) : (
            storeConfig && (
              <form
                onSubmit={handleSaveSettings}
                className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
              >
                <div>
                  <h2 className="text-lg font-bold text-slate-900">تنظیمات کل فروشگاه و زبان‌ها</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    مدیریت نام برند، پیام اطلاع‌رسانی، هزینه ارسال و آماده‌سازی چندزبانه
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      نام فروشگاه
                    </label>
                    <input
                      type="text"
                      value={storeConfig.storeName}
                      onChange={(e) =>
                        setStoreConfig({ ...storeConfig, storeName: e.target.value })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      سقف ارسال رایگان (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={storeConfig.freeShippingThreshold}
                      onChange={(e) =>
                        setStoreConfig({
                          ...storeConfig,
                          freeShippingThreshold: Number(e.target.value),
                        })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                    />
                    <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                      اگر جمع سبد خرید پس از تخفیف به این مبلغ برسد، هزینه ارسال صفر می‌شود؛ برای
                      مشهد و نیشابور زیر این سقف ۵۰٪ تخفیف ارسال اعمال می‌شود و در خرید حضوری همیشه
                      رایگان است.
                    </p>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    متن نوار اطلاع‌رسانی بالای سایت
                  </label>
                  <input
                    type="text"
                    value={storeConfig.announcementText}
                    onChange={(e) =>
                      setStoreConfig({ ...storeConfig, announcementText: e.target.value })
                    }
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      هزینه ارسال عادی (تومان)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={storeConfig.shippingFee}
                      onChange={(e) =>
                        setStoreConfig({ ...storeConfig, shippingFee: Number(e.target.value) })
                      }
                      className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                    />
                  </div>
                  <label className="flex items-center gap-2.5 pt-5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={storeConfig.allowRegistration}
                      onChange={(e) =>
                        setStoreConfig({ ...storeConfig, allowRegistration: e.target.checked })
                      }
                      className="w-4 h-4 accent-blue-700"
                    />
                    <span className="text-sm font-medium text-slate-800">
                      امکان ثبت‌نام کاربران جدید فعال باشد
                    </span>
                  </label>
                </div>

                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <span className="block text-xs font-semibold text-slate-700">
                    زبان‌های فعال فروشگاه (فارسی پیش‌فرض + آماده توسعه برای دو زبان دیگر)
                  </span>
                  <div className="flex flex-wrap gap-3">
                    {(['fa', 'en', 'ar'] as LocaleCode[]).map((code) => (
                      <label
                        key={code}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-slate-200 text-xs font-medium cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          disabled={code === 'fa'}
                          checked={storeConfig.enabledLocales.includes(code)}
                          onChange={() => toggleLocaleEnabled(code)}
                          className="w-4 h-4 accent-blue-700"
                        />
                        <span>{SUPPORTED_LOCALES[code].label}</span>
                      </label>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-slate-900 text-white text-sm font-semibold hover:bg-blue-700"
                >
                  ذخیره تنظیمات فروشگاه
                </button>
              </form>
            )
          )}
        </section>
      </div>

      {/* Product Create / Edit Modal with Auto-SKU, Controlled Taxonomy Lists, & >=2 Images Upload */}
      {productModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
          role="dialog"
          aria-modal="true"
          aria-label="فرم محصول"
        >
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-3xl max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">
                {editingProduct ? 'ویرایش محصول' : 'افزودن محصول جدید'}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="بستن فرم محصول"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="space-y-5">
              {/* Category, Brand, & Auto-Generated SKU */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label htmlFor="prod-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                    دسته‌بندی (از لیست استاندارد)
                  </label>
                  <select
                    id="prod-cat"
                    value={prodCategory}
                    onChange={(e) => setProdCategory(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {taxonomyCategories
                      .filter((c) => c.isActive || c.slug === prodCategory)
                      .map((c) => (
                        <option key={c.slug} value={c.slug}>
                          {c.name} ({c.skuPrefix})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="prod-brand" className="block text-xs font-semibold text-slate-700 mb-1">
                    برند (از لیست استاندارد)
                  </label>
                  <select
                    id="prod-brand"
                    required
                    value={prodBrand}
                    onChange={(e) => setProdBrand(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                  >
                    {taxonomyBrands
                      .filter((b) => b.isActive || b.name === prodBrand)
                      .map((b) => (
                        <option key={b.slug} value={b.name}>
                          {b.name} ({b.skuCode})
                        </option>
                      ))}
                  </select>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label htmlFor="prod-sku" className="block text-xs font-semibold text-slate-700">
                      کد کالا (SKU)
                    </label>
                    <label className="inline-flex items-center gap-1 text-[11px] text-blue-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={autoSku}
                        onChange={(e) => setAutoSku(e.target.checked)}
                        className="w-3.5 h-3.5 accent-blue-700"
                      />
                      <span>ساخت خودکار</span>
                    </label>
                  </div>
                  <div className="flex gap-1.5">
                    <input
                      id="prod-sku"
                      type="text"
                      required
                      dir="ltr"
                      readOnly={autoSku}
                      value={prodSku}
                      onChange={(e) => setProdSku(e.target.value.toUpperCase())}
                      placeholder="LAP-ASU-16G-1TB"
                      className={`w-full px-3 py-2 text-xs border border-slate-200 rounded-lg font-mono ${
                        autoSku ? 'bg-slate-50 text-slate-700' : 'bg-white'
                      }`}
                    />
                    {!autoSku && (
                      <button
                        type="button"
                        onClick={() => setAutoSku(true)}
                        title="ساخت خودکار از مشخصات"
                        className="px-2.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                      >
                        <RefreshCw className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-title" className="block text-xs font-semibold text-slate-700 mb-1">
                    عنوان محصول
                  </label>
                  <input
                    id="prod-title"
                    type="text"
                    required
                    value={prodTitle}
                    onChange={(e) => setProdTitle(e.target.value)}
                    placeholder="مثلاً: لپ‌تاپ ایسوس Vivobook Pro 15"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
                <div>
                  <label htmlFor="prod-sub" className="block text-xs font-semibold text-slate-700 mb-1">
                    زیرعنوان کوتاه
                  </label>
                  <input
                    id="prod-sub"
                    type="text"
                    value={prodSubtitle}
                    onChange={(e) => setProdSubtitle(e.target.value)}
                    placeholder="خلاصه کلیدی‌ترین ویژگی‌ها"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                  />
                </div>
              </div>

              {/* Standardized Hardware Specs Selectors */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900">
                    مشخصات فنی استاندارد (برای دقت فیلترها و ساخت خودکار SKU)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    موارد جدید از تب «دسته، برند و ویژگی‌ها» قابل افزودن است
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">پردازنده (CPU)</label>
                    <select
                      value={prodProcessor}
                      onChange={(e) => setProdProcessor(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('processor', prodProcessor).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">حافظه رم (RAM)</label>
                    <select
                      value={prodRam}
                      onChange={(e) => setProdRam(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('ram', prodRam).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">حافظه داخلی</label>
                    <select
                      value={prodStorage}
                      onChange={(e) => setProdStorage(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('storage', prodStorage).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">نمایشگر</label>
                    <select
                      value={prodDisplay}
                      onChange={(e) => setProdDisplay(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('display', prodDisplay).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">گرافیک (GPU)</label>
                    <select
                      value={prodGpu}
                      onChange={(e) => setProdGpu(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      <option value="">انتخاب نشده</option>
                      {buildSelectOptions('gpu', prodGpu).map((val) => (
                        <option key={val} value={val}>
                          {val}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-slate-600 mb-1">گارانتی</label>
                    <input
                      type="text"
                      value={prodWarranty}
                      onChange={(e) => setProdWarranty(e.target.value)}
                      className="w-full px-2.5 py-2 text-xs border border-slate-200 rounded-lg bg-white"
                    />
                  </div>
                </div>
              </div>

              {/* Price, Stock, Threshold, Shelf Code */}
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">قیمت (تومان)</label>
                  <input
                    type="number"
                    min={1000}
                    required
                    value={prodPrice}
                    onChange={(e) => setProdPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">قیمت با تخفیف</label>
                  <input
                    type="number"
                    min={0}
                    value={prodDiscountPrice}
                    onChange={(e) => setProdDiscountPrice(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">موجودی</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={prodStock}
                    onChange={(e) => setProdStock(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">آستانه هشدار</label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={prodThreshold}
                    onChange={(e) => setProdThreshold(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg tabular-nums"
                  />
                </div>
                <div className="col-span-2 sm:col-span-1">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    کد قفسه انبار
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={prodLocation}
                    onChange={(e) => setProdLocation(e.target.value)}
                    placeholder="A-01"
                    className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg font-mono"
                  />
                </div>
              </div>

              {/* Multi-Image Manager (>= 2 images required, supports File Upload + Studio Presets + URL) */}
              <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-bold text-slate-900">
                      گالری تصاویر محصول ({formatNumber(prodImages.length, locale)} تصویر انتخاب‌شده)
                    </div>
                    <p className="text-[11px] text-slate-500">
                      حداقل ۲ تصویر الزامی است (تصویر اول: تصویر اصلی · تصویر دوم: نمای هاور و گالری)
                    </p>
                  </div>
                  <label className="px-3 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold hover:bg-blue-800 cursor-pointer inline-flex items-center gap-1.5">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploadingImage ? 'در حال آپلود...' : 'آپلود عکس از سیستم'}</span>
                    <input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      disabled={uploadingImage}
                      onChange={handleUploadFile}
                      className="hidden"
                    />
                  </label>
                </div>

                {/* Image Previews */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {prodImages.map((imgUrl, idx) => (
                    <div
                      key={`${imgUrl}-${idx}`}
                      className={`border rounded-lg overflow-hidden bg-slate-50 ${
                        idx === 0 ? 'border-blue-600 ring-1 ring-blue-600/30' : 'border-slate-200'
                      }`}
                    >
                      <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                        <img
                          src={imgUrl}
                          alt={`تصویر ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="p-1.5 flex items-center justify-between gap-1 text-[11px]">
                        <span className="font-semibold text-slate-700 truncate">
                          {idx === 0 ? 'اصلی' : `نمای ${idx + 1}`}
                        </span>
                        <div className="flex items-center gap-1">
                          {idx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleMakePrimaryImage(idx)}
                              title="انتخاب به‌عنوان تصویر اصلی"
                              className="p-1 text-slate-500 hover:text-blue-700"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleRemoveImage(idx)}
                            title="حذف تصویر"
                            className="p-1 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Add from Studio Presets or Custom URL */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                  <div className="flex gap-1.5">
                    <select
                      aria-label="تصاویر آماده استودیو"
                      value={studioPick}
                      onChange={(e) => setStudioPick(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg bg-white"
                    >
                      {STUDIO_IMAGES.map((img) => (
                        <option key={img.url} value={img.url}>
                          {img.label}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={handleAddStudioImage}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 inline-flex items-center gap-1 whitespace-nowrap"
                    >
                      <ImagePlus className="w-3.5 h-3.5" />
                      <span>افزودن آماده</span>
                    </button>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="url"
                      dir="ltr"
                      value={customImageUrl}
                      onChange={(e) => setCustomImageUrl(e.target.value)}
                      placeholder="https://... لینک مستقیم عکس"
                      className="flex-1 px-2.5 py-1.5 text-xs border border-slate-200 rounded-lg"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomImageUrl}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap"
                    >
                      افزودن لینک
                    </button>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">توضیحات کامل</label>
                <textarea
                  rows={3}
                  value={prodDesc}
                  onChange={(e) => setProdDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>

              <div className="flex flex-wrap gap-6">
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodFeatured}
                    onChange={(e) => setProdFeatured(e.target.checked)}
                    className="w-4 h-4 accent-blue-700"
                  />
                  <span>نمایش در محصولات ویژه صفحه اصلی</span>
                </label>
                <label className="inline-flex items-center gap-2 text-xs font-medium cursor-pointer">
                  <input
                    type="checkbox"
                    checked={prodActive}
                    onChange={(e) => setProdActive(e.target.checked)}
                    className="w-4 h-4 accent-blue-700"
                  />
                  <span>فعال در فروشگاه</span>
                </label>
              </div>

              <div className="flex gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="px-5 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  {editingProduct ? 'ذخیره تغییرات محصول' : 'ثبت محصول جدید'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Staff / User Modal */}
      {userModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
          role="dialog"
          aria-modal="true"
          aria-label="ایجاد کاربر یا انباردار"
        >
          <form
            onSubmit={handleCreateUser}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">تعریف کاربر یا انباردار جدید</h2>
              <button
                type="button"
                onClick={() => setUserModalOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="بستن فرم"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="adm-new-fullname" className="block text-xs font-semibold text-slate-700 mb-1">
                نام و نام خانوادگی
              </label>
              <input
                id="adm-new-fullname"
                type="text"
                required
                value={newFullName}
                onChange={(e) => setNewFullName(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="adm-new-username" className="block text-xs font-semibold text-slate-700 mb-1">
                  نام کاربری
                </label>
                <input
                  id="adm-new-username"
                  type="text"
                  required
                  dir="ltr"
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
                />
              </div>
              <div>
                <label htmlFor="adm-new-role" className="block text-xs font-semibold text-slate-700 mb-1">
                  نقش کاربری
                </label>
                <select
                  id="adm-new-role"
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value as UserRole)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg bg-white"
                >
                  <option value="warehouse_keeper">{ROLE_LABELS.warehouse_keeper}</option>
                  <option value="customer">{ROLE_LABELS.customer}</option>
                  <option value="admin">{ROLE_LABELS.admin}</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="adm-new-email" className="block text-xs font-semibold text-slate-700 mb-1">
                ایمیل
              </label>
              <input
                id="adm-new-email"
                type="email"
                required
                dir="ltr"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div>
              <label htmlFor="adm-new-password" className="block text-xs font-semibold text-slate-700 mb-1">
                رمز عبور (حداقل ۸ کاراکتر + حروف کوچک و بزرگ + عدد)
              </label>
              <input
                id="adm-new-password"
                type="password"
                required
                dir="ltr"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setUserModalOpen(false)}
                  className="px-4 py-2.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
                >
                  انصراف
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700"
                >
                  ایجاد حساب کاربری
                </button>
              </div>
            </form>
          </div>
        )}

      {/* Admin Reset Password Modal */}
      {resetPwUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60"
          role="dialog"
          aria-modal="true"
          aria-label="بازنشانی رمز عبور کاربر"
        >
          <form
            onSubmit={handleResetUserPassword}
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-sm p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h2 className="text-base font-bold text-slate-900">
                بازنشانی رمز عبور ({resetPwUser.username})
              </h2>
              <button
                type="button"
                onClick={() => setResetPwUser(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
                aria-label="بستن فرم"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label htmlFor="adm-reset-pw" className="block text-xs font-semibold text-slate-700 mb-1">
                رمز عبور جدید (حداقل ۸ کاراکتر + حروف بزرگ و کوچک + عدد)
              </label>
              <input
                id="adm-reset-pw"
                type="password"
                required
                dir="ltr"
                value={resetPwValue}
                onChange={(e) => setResetPwValue(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-lg"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setResetPwUser(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700"
              >
                انصراف
              </button>
              <button
                type="submit"
                disabled={resettingPw}
                className="flex-1 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-blue-700 disabled:opacity-50"
              >
                {resettingPw ? 'در حال ذخیره...' : 'ثبت رمز عبور جدید'}
              </button>
            </div>
          </form>
        </div>
      )}

      {invoiceOrder && (
        <InvoiceModal order={invoiceOrder} onClose={() => setInvoiceOrder(null)} />
      )}
    </main>
  );
};

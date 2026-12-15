import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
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
  Order,
  OrderStatus,
  PaginatedResult,
  Product,
  Review,
  ReviewModerationStatus,
  SpecOption,
  SupportTicket,
  UserProfile,
  UserRole,
  StoreSettings,
} from '../../shared/types';
import { ADMIN_PAGE_SIZE, emptyPage, useDebouncedValue } from './AdminShared';

export type AdminSection =
  | 'overview'
  | 'products'
  | 'suppliers'
  | 'taxonomy'
  | 'coupons'
  | 'campaigns'
  | 'banners'
  | 'orders'
  | 'returns'
  | 'users'
  | 'reviews'
  | 'messages'
  | 'logs'
  | 'telegram'
  | 'audit'
  | 'settings';

export function useAdminRemoteData(
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void
) {
  const [section, setSection] = useState<AdminSection>('overview');
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<AdminOverviewStats | null>(null);
  const [storeConfig, setStoreConfig] = useState<StoreSettings | null>(null);

  const [productsPageData, setProductsPageData] = useState<PaginatedResult<Product>>(emptyPage);
  const [productsLoading, setProductsLoading] = useState(false);
  const [prodSearch, setProdSearch] = useState('');
  const debouncedProdSearch = useDebouncedValue(prodSearch, 250);
  const [prodStockFilter, setProdStockFilter] = useState<AdminStockFilter>('all');
  const [prodSortBy, setProdSortBy] = useState<AdminProductSortField>('createdAt');
  const [prodSortDir, setProdSortDir] = useState<'asc' | 'desc'>('desc');
  const [prodPage, setProdPage] = useState(1);

  const [ordersPageData, setOrdersPageData] = useState<PaginatedResult<Order>>(emptyPage);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [orderSearch, setOrderSearch] = useState('');
  const debouncedOrderSearch = useDebouncedValue(orderSearch, 250);
  const [orderStatusFilter, setOrderStatusFilter] = useState<OrderStatus | 'all'>('all');
  const [orderPage, setOrderPage] = useState(1);

  const [usersPageData, setUsersPageData] = useState<PaginatedResult<UserProfile>>(emptyPage);
  const [usersLoading, setUsersLoading] = useState(false);
  const [userSearch, setUserSearch] = useState('');
  const debouncedUserSearch = useDebouncedValue(userSearch, 250);
  const [userRoleFilter, setUserRoleFilter] = useState<UserRole | 'all'>('all');
  const [userPage, setUserPage] = useState(1);

  const [reviewsPageData, setReviewsPageData] = useState<PaginatedResult<Review>>(emptyPage);
  const [reviewsLoading, setReviewsLoading] = useState(false);
  const [reviewStatusFilter, setReviewStatusFilter] = useState<ReviewModerationStatus | 'all'>(
    'pending'
  );
  const [reviewRatingBand, setReviewRatingBand] = useState<AdminReviewRatingBand>('all');
  const [reviewSort, setReviewSort] = useState<AdminReviewSortOption>('newest');
  const [reviewSearch, setReviewSearch] = useState('');
  const debouncedReviewSearch = useDebouncedValue(reviewSearch, 250);
  const [reviewPage, setReviewPage] = useState(1);

  const [supportPageData, setSupportPageData] = useState<PaginatedResult<SupportTicket>>(emptyPage);
  const [supportLoading, setSupportLoading] = useState(false);
  const [supportStatusFilter, setSupportStatusFilter] = useState<'open' | 'answered' | 'all'>(
    'open'
  );
  const [supportSearch, setSupportSearch] = useState('');
  const debouncedSupportSearch = useDebouncedValue(supportSearch, 250);
  const [supportPage, setSupportPage] = useState(1);
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<number, string>>({});
  const [replyingTicketId, setReplyingTicketId] = useState<number | null>(null);

  const [logsPageData, setLogsPageData] = useState<PaginatedResult<InventoryLog>>(emptyPage);
  const [logsLoading, setLogsLoading] = useState(false);
  const [logExactDate, setLogExactDate] = useState('');
  const [logFromDate, setLogFromDate] = useState('');
  const [logToDate, setLogToDate] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const debouncedLogSearch = useDebouncedValue(logSearch, 250);
  const [logPage, setLogPage] = useState(1);

  const [taxonomyCategories, setTaxonomyCategories] = useState<CategoryItem[]>([]);
  const [taxonomyBrands, setTaxonomyBrands] = useState<BrandItem[]>([]);
  const [taxonomySpecs, setTaxonomySpecs] = useState<SpecOption[]>([]);
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [campaigns, setCampaigns] = useState<FlashCampaign[]>([]);
  const [campaignCatalog, setCampaignCatalog] = useState<Product[]>([]);
  const [adminBanners, setAdminBanners] = useState<HeroBanner[]>([]);
  const [bannersLoading, setBannersLoading] = useState(false);
  const [auditPageData, setAuditPageData] = useState<PaginatedResult<AuditLog>>(emptyPage);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditEntityFilter, setAuditEntityFilter] = useState('all');
  const [auditSearch, setAuditSearch] = useState('');
  const debouncedAuditSearch = useDebouncedValue(auditSearch, 250);
  const [auditPage, setAuditPage] = useState(1);
  const [orderTrackingDrafts, setOrderTrackingDrafts] = useState<Record<number, string>>({});

  const products = productsPageData.items;
  const orders = ordersPageData.items;
  const users = usersPageData.items;
  const reviews = reviewsPageData.items;
  const supportTickets = supportPageData.items;
  const logs = logsPageData.items;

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
      setProductsPageData(
        await api.getAdminProducts({
          search: debouncedProdSearch || undefined,
          stockFilter: prodStockFilter,
          sortBy: prodSortBy,
          sortDir: prodSortDir,
          page: prodPage,
          pageSize: ADMIN_PAGE_SIZE,
        })
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری محصولات', 'error');
    } finally {
      setProductsLoading(false);
    }
  }, [debouncedProdSearch, prodStockFilter, prodSortBy, prodSortDir, prodPage, showToast]);

  const fetchCouponsSection = useCallback(async () => {
    try {
      setCoupons((await api.getAdminCoupons()).coupons);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری کدهای تخفیف', 'error');
    }
  }, [showToast]);

  const fetchCampaignsSection = useCallback(async () => {
    try {
      const [campaignResult, catalogResult] = await Promise.all([
        api.getAdminCampaigns(),
        api.getAdminProducts({ page: 1, pageSize: 100 }),
      ]);
      setCampaigns(campaignResult.campaigns);
      setCampaignCatalog(catalogResult.items);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری جشنواره‌ها', 'error');
    }
  }, [showToast]);

  const fetchOrdersSection = useCallback(async () => {
    setOrdersLoading(true);
    try {
      const result = await api.getAdminOrders({
        search: debouncedOrderSearch || undefined,
        status: orderStatusFilter,
        page: orderPage,
        pageSize: ADMIN_PAGE_SIZE,
      });
      setOrdersPageData(result);
      const drafts: Record<number, string> = {};
      for (const order of result.items) drafts[order.id] = order.trackingCode || '';
      setOrderTrackingDrafts((previous) => ({ ...previous, ...drafts }));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری سفارش‌ها', 'error');
    } finally {
      setOrdersLoading(false);
    }
  }, [debouncedOrderSearch, orderStatusFilter, orderPage, showToast]);

  const fetchUsersSection = useCallback(async () => {
    setUsersLoading(true);
    try {
      setUsersPageData(
        await api.getAdminUsers({
          search: debouncedUserSearch || undefined,
          role: userRoleFilter,
          page: userPage,
          pageSize: ADMIN_PAGE_SIZE,
        })
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری کاربران', 'error');
    } finally {
      setUsersLoading(false);
    }
  }, [debouncedUserSearch, userRoleFilter, userPage, showToast]);

  const fetchReviewsSection = useCallback(async () => {
    setReviewsLoading(true);
    try {
      setReviewsPageData(
        await api.getAdminReviews({
          status: reviewStatusFilter,
          ratingBand: reviewRatingBand,
          sort: reviewSort,
          search: debouncedReviewSearch || undefined,
          page: reviewPage,
          pageSize: ADMIN_PAGE_SIZE,
        })
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری دیدگاه‌ها', 'error');
    } finally {
      setReviewsLoading(false);
    }
  }, [
    reviewStatusFilter,
    reviewRatingBand,
    reviewSort,
    debouncedReviewSearch,
    reviewPage,
    showToast,
  ]);

  const fetchSupportSection = useCallback(async () => {
    setSupportLoading(true);
    try {
      const [supportResult, messageResult] = await Promise.all([
        api.getAdminSupportTickets({
          status: supportStatusFilter,
          search: debouncedSupportSearch || undefined,
          page: supportPage,
          pageSize: ADMIN_PAGE_SIZE,
        }),
        api.getAdminMessages(),
      ]);
      setSupportPageData(supportResult);
      setMessages(messageResult.messages);
      setReplyDrafts((previous) => {
        const next = { ...previous };
        for (const ticket of supportResult.items) {
          if (ticket.adminReply && next[ticket.id] === undefined)
            next[ticket.id] = ticket.adminReply;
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
      setLogsPageData(
        await api.getAdminLogs({
          exactDate: logExactDate || undefined,
          fromDate: !logExactDate && logFromDate ? logFromDate : undefined,
          toDate: !logExactDate && logToDate ? logToDate : undefined,
          search: debouncedLogSearch || undefined,
          page: logPage,
          pageSize: ADMIN_PAGE_SIZE,
        })
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری گزارش گردش انبار', 'error');
    } finally {
      setLogsLoading(false);
    }
  }, [logExactDate, logFromDate, logToDate, debouncedLogSearch, logPage, showToast]);

  const fetchBannersSection = useCallback(async () => {
    setBannersLoading(true);
    try {
      setAdminBanners((await api.getAdminBanners()).banners || []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری بنرهای اسلایدر', 'error');
    } finally {
      setBannersLoading(false);
    }
  }, [showToast]);

  const fetchAuditSection = useCallback(async () => {
    setAuditLoading(true);
    try {
      setAuditPageData(
        await api.getAdminAuditLogs({
          entityType: auditEntityFilter,
          search: debouncedAuditSearch || undefined,
          page: auditPage,
          pageSize: ADMIN_PAGE_SIZE,
        })
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'خطا در بارگذاری تاریخچه تغییرات', 'error');
    } finally {
      setAuditLoading(false);
    }
  }, [auditEntityFilter, debouncedAuditSearch, auditPage, showToast]);

  useEffect(() => {
    let active = true;
    (async () => {
      setLoading(true);
      try {
        await fetchOverviewAndTaxonomy();
      } catch (err) {
        if (active)
          showToast(err instanceof Error ? err.message : 'خطا در بارگذاری پنل مدیریت', 'error');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [fetchOverviewAndTaxonomy, showToast]);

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

  return {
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
  };
}

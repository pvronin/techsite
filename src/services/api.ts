import type {
  AdminAuditLogsQuery,
  AdminLogsQuery,
  AdminOrdersQuery,
  AdminOverviewStats,
  AdminProductsQuery,
  AdminReturnsQuery,
  AdminReviewSortOption,
  AdminReviewsQuery,
  AdminSupportQuery,
  AdminUsersQuery,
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
  ProductCategory,
  ProductReviewsQuery,
  ProductSpecs,
  ProductSuggestion,
  ReturnPreferredResolution,
  ReturnReasonCategory,
  ReturnRequest,
  ReturnRequestStatus,
  ReturnRequestType,
  StorefrontFacets,
  StorefrontProductsQuery,
  Review,
  ReviewModerationStatus,
  SpecOption,
  SpecOptionType,
  StockAlert,
  StoreSettings,
  Supplier,
  SupplierCatalogProduct,
  SupplierSourceType,
  SupplierSyncRun,
  SupportTicket,
  TelegramAdminConfig,
  TelegramDeliveryLog,
  TelegramLinkInfo,
  TelegramPollerStatus,
  TelegramProfileStatus,
  TelegramSubscriber,
  UserAddress,
  UserProfile,
  UserRole,
  WarrantyCoverageStatus,
  WarehouseOverviewStats,
} from '../shared/types';
import type { TelegramEventDefinition } from '../shared/telegram';

function toQueryString(params: Record<string, string | number | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== '') {
      qs.set(k, String(v));
    }
  }
  const str = qs.toString();
  return str ? `?${str}` : '';
}

class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number
  ) {
    super(message);
  }
}

async function request<T>(url: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('X-Requested-With', 'XMLHttpRequest');
  if (options.body && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(url, {
    ...options,
    headers,
    credentials: 'include',
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new ApiError(data?.error || 'خطای غیرمنتظره در ارتباط با سرور', res.status);
  }
  return data as T;
}

export const api = {
  // Auth & Profile
  getMe: () => request<{ user: UserProfile | null }>('/api/auth/me'),
  getBootstrapStatus: () =>
    request<{ hasAdmin: boolean; allowRegistration: boolean }>('/api/auth/bootstrap-status'),
  bootstrapAdmin: (payload: {
    username: string;
    email: string;
    fullName: string;
    phone?: string;
    nationalCode?: string;
    password: string;
    confirmPassword?: string;
  }) =>
    request<{ user: UserProfile }>('/api/auth/bootstrap-admin', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  register: (payload: {
    username: string;
    email: string;
    fullName: string;
    phone: string;
    nationalCode?: string;
    password: string;
    confirmPassword: string;
  }) =>
    request<{ user: UserProfile }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  login: (payload: { identifier: string; password: string }) =>
    request<{ user: UserProfile }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  logout: () => request<{ ok: boolean }>('/api/auth/logout', { method: 'POST' }),
  updateProfile: (payload: {
    fullName: string;
    phone: string;
    nationalCode?: string;
    city: string;
    address: string;
    postalCode: string;
    currentPassword?: string;
    newPassword?: string;
  }) =>
    request<{ user: UserProfile }>('/api/auth/profile', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Multi-Address Book
  getAddresses: () => request<{ addresses: UserAddress[] }>('/api/auth/addresses'),
  createAddress: (payload: {
    label: string;
    recipientName: string;
    phone: string;
    city: string;
    address: string;
    postalCode: string;
    isDefault?: boolean;
  }) =>
    request<{ address: UserAddress; addresses: UserAddress[] }>('/api/auth/addresses', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAddress: (
    id: number,
    payload: {
      label: string;
      recipientName: string;
      phone: string;
      city: string;
      address: string;
      postalCode: string;
      isDefault?: boolean;
    }
  ) =>
    request<{ address: UserAddress; addresses: UserAddress[] }>(`/api/auth/addresses/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  setDefaultAddress: (id: number) =>
    request<{ address: UserAddress; addresses: UserAddress[] }>(
      `/api/auth/addresses/${id}/default`,
      {
        method: 'PATCH',
      }
    ),
  deleteAddress: (id: number) =>
    request<{ ok: boolean; addresses: UserAddress[] }>(`/api/auth/addresses/${id}`, {
      method: 'DELETE',
    }),

  // Back-in-Stock Alerts
  getMyAlerts: () => request<{ alerts: StockAlert[] }>('/api/alerts'),
  markAlertsRead: (alertId?: number) =>
    request<{ alerts: StockAlert[] }>('/api/alerts/read', {
      method: 'PATCH',
      body: JSON.stringify(alertId ? { alertId } : {}),
    }),
  subscribeStockAlert: (productId: number) =>
    request<{ subscribed: boolean; alerts: StockAlert[] }>(`/api/products/${productId}/notify`, {
      method: 'POST',
    }),
  unsubscribeStockAlert: (productId: number) =>
    request<{ subscribed: boolean; alerts: StockAlert[] }>(`/api/products/${productId}/notify`, {
      method: 'DELETE',
    }),

  // Storefront Settings & Public Pages
  getSettings: () => request<{ settings: StoreSettings }>('/api/settings'),
  getCampaigns: () => request<{ campaigns: FlashCampaign[] }>('/api/campaigns'),
  getBanners: () => request<{ banners: HeroBanner[] }>('/api/banners'),
  getTaxonomy: () =>
    request<{
      categories: CategoryItem[];
      brands: BrandItem[];
      specOptions: SpecOption[];
    }>('/api/taxonomy'),
  submitContact: (payload: {
    name: string;
    email: string;
    phone: string;
    subject: string;
    message: string;
  }) =>
    request<{ message: ContactMessage }>('/api/contact', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Account-bound Support Messaging
  getMySupportTickets: () => request<{ tickets: SupportTicket[] }>('/api/support/my'),
  createSupportTicket: (payload: { subject: string; message: string }) =>
    request<{ ticket: SupportTicket }>('/api/support', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  markSupportRepliesRead: () =>
    request<{ ok: boolean }>('/api/support/mark-read', { method: 'POST' }),

  // Catalog & Live Search Suggestions
  suggestProducts: (q: string, signal?: AbortSignal, limit = 7) =>
    request<{ suggestions: ProductSuggestion[] }>(
      `/api/products/suggest${toQueryString({ q, limit })}`,
      { signal }
    ),
  getProducts: (query: StorefrontProductsQuery = {}, signal?: AbortSignal) =>
    request<{
      products: Product[];
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
      campaigns?: FlashCampaign[];
      categories: CategoryItem[];
      brandsList: BrandItem[];
      specOptions: SpecOption[];
      facets: StorefrontFacets;
    }>(
      `/api/products${toQueryString({
        search: query.search,
        category: query.category,
        brands: query.brands?.join(','),
        minPrice: query.minPrice ?? undefined,
        maxPrice: query.maxPrice ?? undefined,
        inStockOnly: query.inStockOnly ? 'true' : undefined,
        discountedOnly: query.discountedOnly ? 'true' : undefined,
        minRating: query.minRating,
        rams: query.rams?.join(','),
        storages: query.storages?.join(','),
        oses: query.oses?.join(','),
        sort: query.sort,
        page: query.page,
        pageSize: query.pageSize,
      })}`,
      { signal }
    ),
  getHomepageProducts: (signal?: AbortSignal) =>
    request<{
      featuredOrDiscounted: Product[];
      laptopProducts: Product[];
      mobileProducts: Product[];
      accessoryProducts: Product[];
      categoryTotals: Record<string, number>;
    }>('/api/products/homepage', { signal }),
  getProductsByIds: (ids: number[]) =>
    request<{ products: Product[] }>('/api/products/by-ids', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    }),
  getProductDetail: (slugOrId: string | number) =>
    request<{
      product: Product;
      reviews: Review[];
      reviewsPage?: PaginatedResult<Review>;
      isBookmarked: boolean;
      myReview: Review | null;
    }>(`/api/products/${encodeURIComponent(String(slugOrId))}`),
  getProductReviews: (
    slugOrId: string | number,
    query: ProductReviewsQuery & { sort?: AdminReviewSortOption } = {}
  ) =>
    request<PaginatedResult<Review>>(
      `/api/products/${encodeURIComponent(String(slugOrId))}/reviews${toQueryString({
        page: query.page,
        pageSize: query.pageSize,
        rating: query.rating ?? undefined,
        sort: query.sort,
      })}`
    ),

  // Bookmarks
  getBookmarks: () => request<{ productIds: number[]; products: Product[] }>('/api/bookmarks'),
  addBookmark: (productId: number) =>
    request<{ productIds: number[]; bookmarked: boolean }>(`/api/bookmarks/${productId}`, {
      method: 'POST',
    }),
  removeBookmark: (productId: number) =>
    request<{ productIds: number[]; bookmarked: boolean }>(`/api/bookmarks/${productId}`, {
      method: 'DELETE',
    }),

  // Reviews
  submitReview: (
    productId: number,
    payload: { rating: number; title: string; comment: string; pros: string[]; cons: string[] }
  ) =>
    request<{ review: Review; product: Product; reviews: Review[]; message?: string }>(
      `/api/products/${productId}/reviews`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  updateReview: (
    productId: number,
    payload: { rating: number; title: string; comment: string; pros: string[]; cons: string[] }
  ) =>
    request<{ review: Review; product: Product; reviews: Review[]; message?: string }>(
      `/api/products/${productId}/reviews`,
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),
  deleteMyReview: (productId: number) =>
    request<{ ok: boolean; product: Product; reviews: Review[] }>(
      `/api/products/${productId}/reviews`,
      {
        method: 'DELETE',
      }
    ),

  // Orders & Coupons
  getMyOrders: (page = 1, pageSize = 10) =>
    request<PaginatedResult<Order>>(`/api/orders/my${toQueryString({ page, pageSize })}`),
  validateCoupon: (code: string, subtotal: number) =>
    request<{
      coupon: { code: string; discountType: 'percent' | 'fixed'; discountValue: number };
      discountAmount: number;
    }>('/api/orders/validate-coupon', {
      method: 'POST',
      body: JSON.stringify({ code, subtotal }),
    }),
  createOrder: (payload: {
    customerName: string;
    customerPhone: string;
    customerNationalCode?: string;
    shippingCity: string;
    shippingAddress: string;
    postalCode: string;
    paymentMethod: 'online' | 'cod' | 'in_person';
    deliveryMethod?: 'delivery' | 'in_person';
    couponCode?: string;
    notes?: string;
    items: Array<{ productId: number; quantity: number }>;
  }) =>
    request<{ order: Order }>('/api/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Returns & Warranty
  getMyReturns: () => request<{ requests: ReturnRequest[]; openCount: number }>('/api/returns/my'),
  createReturnRequest: (payload: {
    orderId: number;
    orderItemId: number;
    quantity: number;
    requestType: ReturnRequestType;
    reasonCategory: ReturnReasonCategory;
    preferredResolution: ReturnPreferredResolution;
    issueDescription: string;
    serialNumber?: string;
  }) =>
    request<{ request: ReturnRequest }>('/api/returns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  cancelMyReturnRequest: (id: number) =>
    request<{ request: ReturnRequest }>(`/api/returns/${id}`, {
      method: 'DELETE',
    }),
  getManageReturns: (query: AdminReturnsQuery = {}) =>
    request<PaginatedResult<ReturnRequest> & { openCount: number }>(
      `/api/returns${toQueryString({
        status: query.status,
        requestType: query.requestType,
        warrantyStatus: query.warrantyStatus,
        search: query.search,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  updateManageReturnRequest: (
    id: number,
    payload: {
      status?: ReturnRequestStatus;
      warrantyStatus?: WarrantyCoverageStatus;
      inspectionNotes?: string;
      refundAmount?: number;
      timelineNote?: string;
      restock?: boolean;
    }
  ) =>
    request<{ request: ReturnRequest }>(`/api/returns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Warehouse Keeper
  getWarehouseOverview: () =>
    request<{ stats: WarehouseOverviewStats; logs: InventoryLog[] }>('/api/warehouse/overview'),
  getWarehouseProducts: (
    query: {
      search?: string;
      stockFilter?: 'all' | 'low' | 'out';
      page?: number;
      pageSize?: number;
    } = {}
  ) =>
    request<PaginatedResult<Product>>(
      `/api/warehouse/products${toQueryString({
        search: query.search,
        stockFilter: query.stockFilter,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  getWarehouseOrders: (query: { page?: number; pageSize?: number } = {}) =>
    request<PaginatedResult<Order>>(
      `/api/warehouse/orders${toQueryString({
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  updateWarehouseInventory: (
    productId: number,
    payload: {
      stock?: number;
      delta?: number;
      lowStockThreshold?: number;
      warehouseLocation?: string;
      reason?: string;
    }
  ) =>
    request<{ product: Product }>(`/api/warehouse/inventory/${productId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  updateWarehouseOrder: (
    orderId: number,
    payload: { status: OrderStatus; trackingCode?: string }
  ) =>
    request<{ order: Order }>(`/api/warehouse/orders/${orderId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  // Admin
  getAdminOverview: () => request<{ stats: AdminOverviewStats }>('/api/admin/overview'),
  uploadProductImage: (dataUrl: string) =>
    request<{ url: string }>('/api/admin/upload', {
      method: 'POST',
      body: JSON.stringify({ dataUrl }),
    }),
  getAdminProducts: (query: AdminProductsQuery = {}) =>
    request<PaginatedResult<Product>>(
      `/api/admin/products${toQueryString({
        search: query.search,
        stockFilter: query.stockFilter,
        sortBy: query.sortBy,
        sortDir: query.sortDir,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  bulkAdjustAdminProductPrices: (payload: { percent: number; productIds?: number[] }) =>
    request<{ updatedCount: number; percent: number; scope: 'all' | 'selected'; message: string }>(
      '/api/admin/products/bulk-price-adjustment',
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  createAdminProduct: (payload: {
    sku: string;
    title: string;
    subtitle: string;
    description: string;
    category: ProductCategory;
    brand: string;
    pricingMode?: 'direct' | 'cost_plus';
    price: number;
    costPrice?: number | null;
    profitMarginPercent?: number | null;
    discountPrice: number | null;
    stock: number;
    lowStockThreshold: number;
    warehouseLocation: string;
    images: string[];
    specs: ProductSpecs;
    isFeatured: boolean;
    isActive: boolean;
  }) =>
    request<{ product: Product }>('/api/admin/products', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminProduct: (
    id: number,
    payload: Partial<{
      sku: string;
      title: string;
      subtitle: string;
      description: string;
      category: ProductCategory;
      brand: string;
      pricingMode: 'direct' | 'cost_plus';
      price: number;
      costPrice: number | null;
      profitMarginPercent: number | null;
      discountPrice: number | null;
      stock: number;
      lowStockThreshold: number;
      warehouseLocation: string;
      images: string[];
      specs: ProductSpecs;
      isFeatured: boolean;
      isActive: boolean;
    }>
  ) =>
    request<{ product: Product }>(`/api/admin/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAdminProduct: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/products/${id}`, { method: 'DELETE' }),

  // Admin Taxonomy
  getAdminTaxonomy: () =>
    request<{
      categories: CategoryItem[];
      brands: BrandItem[];
      specOptions: SpecOption[];
    }>('/api/admin/taxonomy'),
  createAdminCategory: (payload: {
    slug: string;
    name: string;
    skuPrefix: string;
    description: string;
  }) =>
    request<{ category: CategoryItem }>('/api/admin/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleAdminCategory: (id: number, isActive: boolean) =>
    request<{ ok: boolean }>(`/api/admin/categories/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  deleteAdminCategory: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/categories/${id}`, { method: 'DELETE' }),
  createAdminBrand: (payload: { name: string; skuCode: string }) =>
    request<{ brand: BrandItem }>('/api/admin/brands', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleAdminBrand: (id: number, isActive: boolean) =>
    request<{ ok: boolean }>(`/api/admin/brands/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  deleteAdminBrand: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/brands/${id}`, { method: 'DELETE' }),
  createAdminSpecOption: (payload: { specType: SpecOptionType; value: string }) =>
    request<{ option: SpecOption }>('/api/admin/spec-options', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  deleteAdminSpecOption: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/spec-options/${id}`, { method: 'DELETE' }),

  // Admin Coupons
  getAdminCoupons: () => request<{ coupons: Coupon[] }>('/api/admin/coupons'),
  createAdminCoupon: (payload: {
    code: string;
    discountType: 'percent' | 'fixed';
    discountValue: number;
    minOrderAmount: number;
    maxDiscountAmount: number | null;
    usageLimit: number | null;
    perUserLimit?: number | null;
    expiresAt: string | null;
  }) =>
    request<{ coupon: Coupon }>('/api/admin/coupons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleAdminCoupon: (id: number, isActive: boolean) =>
    request<{ ok: boolean }>(`/api/admin/coupons/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  deleteAdminCoupon: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/coupons/${id}`, { method: 'DELETE' }),

  // Admin Flash Campaigns
  getAdminCampaigns: () => request<{ campaigns: FlashCampaign[] }>('/api/admin/campaigns'),
  createAdminCampaign: (payload: {
    title: string;
    description: string;
    startsAt: string;
    endsAt: string;
    isActive: boolean;
    items: Array<{ productId: number; flashPrice: number }>;
  }) =>
    request<{ campaign: FlashCampaign }>('/api/admin/campaigns', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  toggleAdminCampaign: (id: number, isActive: boolean) =>
    request<{ ok: boolean }>(`/api/admin/campaigns/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ isActive }),
    }),
  deleteAdminCampaign: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/campaigns/${id}`, { method: 'DELETE' }),

  // Admin Contact Messages & Support Tickets
  getAdminMessages: () => request<{ messages: ContactMessage[] }>('/api/admin/messages'),
  markAdminMessageRead: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/messages/${id}`, { method: 'PATCH' }),
  getAdminSupportTickets: (query: AdminSupportQuery = {}) =>
    request<PaginatedResult<SupportTicket>>(
      `/api/admin/support${toQueryString({
        status: query.status,
        search: query.search,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  replyAdminSupportTicket: (id: number, adminReply: string) =>
    request<{ ticket: SupportTicket }>(`/api/admin/support/${id}/reply`, {
      method: 'POST',
      body: JSON.stringify({ adminReply }),
    }),

  // Admin Users / Orders / Reviews / Logs / Settings
  getAdminUsers: (query: AdminUsersQuery = {}) =>
    request<PaginatedResult<UserProfile>>(
      `/api/admin/users${toQueryString({
        role: query.role,
        search: query.search,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  createAdminUser: (payload: {
    username: string;
    email: string;
    fullName: string;
    password: string;
    role: UserRole;
  }) =>
    request<{ user: UserProfile }>('/api/admin/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminUser: (
    id: number,
    payload: { role?: UserRole; isActive?: boolean; fullName?: string }
  ) =>
    request<{ user: UserProfile }>(`/api/admin/users/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  adminResetUserPassword: (id: number, newPassword: string) =>
    request<{ ok: boolean }>(`/api/admin/users/${id}/reset-password`, {
      method: 'POST',
      body: JSON.stringify({ newPassword }),
    }),
  getAdminOrders: (query: AdminOrdersQuery = {}) =>
    request<PaginatedResult<Order>>(
      `/api/admin/orders${toQueryString({
        status: query.status,
        search: query.search,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  updateAdminOrder: (id: number, payload: { status?: OrderStatus; trackingCode?: string }) =>
    request<{ order: Order }>(`/api/admin/orders/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  getAdminReviews: (query: AdminReviewsQuery = {}) =>
    request<PaginatedResult<Review>>(
      `/api/admin/reviews${toQueryString({
        status: query.status,
        ratingBand: query.ratingBand,
        sort: query.sort,
        search: query.search,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  moderateAdminReview: (id: number, moderationStatus: ReviewModerationStatus) =>
    request<{ review: Review }>(`/api/admin/reviews/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ moderationStatus }),
    }),
  deleteAdminReview: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/reviews/${id}`, { method: 'DELETE' }),
  // Admin Hero Banners
  getAdminBanners: () => request<{ banners: HeroBanner[] }>('/api/admin/banners'),
  createAdminBanner: (payload: {
    title: string;
    subtitle: string;
    kicker: string;
    ctaLabel: string;
    ctaPath: string;
    imageUrl: string;
    sortOrder: number;
    isActive: boolean;
  }) =>
    request<{ banner: HeroBanner }>('/api/admin/banners', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminBanner: (
    id: number,
    payload: Partial<{
      title: string;
      subtitle: string;
      kicker: string;
      ctaLabel: string;
      ctaPath: string;
      imageUrl: string;
      sortOrder: number;
      isActive: boolean;
    }>
  ) =>
    request<{ banner: HeroBanner }>(`/api/admin/banners/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAdminBanner: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/banners/${id}`, { method: 'DELETE' }),

  // Admin Audit & Inventory Logs & Settings
  getAdminAuditLogs: (query: AdminAuditLogsQuery = {}) =>
    request<PaginatedResult<AuditLog>>(
      `/api/admin/audit-logs${toQueryString({
        entityType: query.entityType,
        search: query.search,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  getAdminLogs: (query: AdminLogsQuery = {}) =>
    request<PaginatedResult<InventoryLog>>(
      `/api/admin/logs${toQueryString({
        exactDate: query.exactDate,
        fromDate: query.fromDate,
        toDate: query.toDate,
        search: query.search,
        page: query.page,
        pageSize: query.pageSize,
      })}`
    ),
  // Admin Supplier Catalog & Inventory Synchronization
  getAdminSuppliers: () => request<{ suppliers: Supplier[] }>('/api/admin/suppliers'),
  seedAdminSuppliers: () =>
    request<{ success: boolean; added: number; suppliers: Supplier[] }>(
      '/api/admin/suppliers/seed-defaults',
      { method: 'POST' }
    ),
  createAdminSupplier: (payload: {
    name: string;
    websiteUrl: string;
    sourceType: SupplierSourceType;
    sourceConfig?: Record<string, unknown>;
    syncIntervalMinutes?: number;
    priceFactor?: number;
    markupPercent?: number;
    markupFixed?: number;
    stockBuffer?: number;
    fallbackStockQuantity?: number;
    autoPublishNewProducts?: boolean;
  }) =>
    request<{ supplier: Supplier }>('/api/admin/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminSupplier: (
    id: number,
    payload: Partial<{
      name: string;
      websiteUrl: string;
      sourceType: SupplierSourceType;
      sourceConfig: Record<string, unknown>;
      isActive: boolean;
      autoPublishNewProducts: boolean;
      syncIntervalMinutes: number;
      priceFactor: number;
      markupPercent: number;
      markupFixed: number;
      stockBuffer: number;
      fallbackStockQuantity: number;
    }>
  ) =>
    request<{ supplier: Supplier }>('/api/admin/suppliers/' + id, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAdminSupplier: (id: number) =>
    request<{ ok: boolean }>('/api/admin/suppliers/' + id, { method: 'DELETE' }),
  syncAdminSupplier: (id: number) =>
    request<{
      result: {
        supplierId: number;
        runId: number;
        status: 'success' | 'partial';
        discoveredCount: number;
        updatedCount: number;
        pendingCount: number;
        errorCount: number;
      };
    }>('/api/admin/suppliers/' + id + '/sync', { method: 'POST' }),
  getAdminSupplierProducts: (
    id: number,
    query: { status?: 'pending' | 'linked' | 'ignored'; page?: number; pageSize?: number } = {}
  ) =>
    request<{
      products: SupplierCatalogProduct[];
      page: number;
      pageSize: number;
      total: number;
      totalPages: number;
    }>(
      '/api/admin/suppliers/' +
        id +
        '/products' +
        toQueryString({
          status: query.status,
          page: query.page,
          pageSize: query.pageSize,
        })
    ),
  reviewAdminSupplierProduct: (
    id: number,
    payload: {
      action: 'create' | 'link' | 'ignore';
      productId?: number;
      title?: string;
      description?: string;
    }
  ) =>
    request<{ result: { supplierProductId: number; product?: Product } }>(
      '/api/admin/suppliers/products/' + id + '/review',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      }
    ),
  bulkReviewAdminSupplierProducts: (id: number, action: 'create' | 'ignore') =>
    request<{
      total: number;
      succeeded: number;
      failed: number;
      errors: Array<{ id: number; error: string }>;
    }>('/api/admin/suppliers/' + id + '/products/bulk-review', {
      method: 'POST',
      body: JSON.stringify({ action }),
    }),
  getAdminSupplierRuns: (id: number) =>
    request<{ runs: SupplierSyncRun[] }>('/api/admin/suppliers/' + id + '/runs'),
  exportAdminSupplierProducts: (id: number) =>
    request<{ csv: string }>('/api/admin/suppliers/' + id + '/export'),

  updateAdminSettings: (payload: Partial<StoreSettings>) =>
    request<{ settings: StoreSettings }>('/api/admin/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  // Telegram Bot Pairing & Admin Management
  getTelegramProfileStatus: () => request<TelegramProfileStatus>('/api/telegram/link'),
  createTelegramLinkCode: () =>
    request<{ link: TelegramLinkInfo }>('/api/telegram/link', { method: 'POST' }),
  unlinkTelegramAccount: () =>
    request<{ ok: boolean; removed: boolean }>('/api/telegram/link', { method: 'DELETE' }),
  getAdminTelegramOverview: () =>
    request<{
      config: TelegramAdminConfig;
      pollerStatus: TelegramPollerStatus;
      subscribers: TelegramSubscriber[];
      logs: TelegramDeliveryLog[];
      workerTemplate: string;
      eventDefinitions: TelegramEventDefinition[];
    }>('/api/admin/telegram'),
  updateAdminTelegramConfig: (payload: Record<string, unknown>) =>
    request<{ config: TelegramAdminConfig; pollerStatus: TelegramPollerStatus; warning?: string }>(
      '/api/admin/telegram',
      {
        method: 'PUT',
        body: JSON.stringify(payload),
      }
    ),
  runAdminTelegramAction: (payload: Record<string, unknown>) =>
    request<{
      ok?: boolean;
      error?: string;
      botUsername?: string;
      botName?: string;
      testMessageSent?: boolean;
      webhookUrl?: string;
      processed?: number;
      sent?: number;
      skippedReason?: string;
      subscriber?: TelegramSubscriber;
      config?: TelegramAdminConfig;
      pollerStatus?: TelegramPollerStatus;
    }>('/api/admin/telegram/actions', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAdminTelegramSubscriber: (
    id: number,
    payload: { isActive?: boolean; displayLabel?: string; preferences?: Record<string, boolean> }
  ) =>
    request<{ subscriber: TelegramSubscriber }>(`/api/admin/telegram/subscribers/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteAdminTelegramSubscriber: (id: number) =>
    request<{ ok: boolean }>(`/api/admin/telegram/subscribers/${id}`, { method: 'DELETE' }),
};

export type UserRole = 'customer' | 'warehouse_keeper' | 'admin';

export type ProductCategory = string;

export type OrderStatus =
  'pending' | 'processing' | 'packed' | 'shipped' | 'delivered' | 'cancelled';

export type DeliveryMethod = 'delivery' | 'in_person';
export type PaymentMethod = 'online' | 'cod' | 'in_person';

export type LocaleCode = 'fa' | 'en' | 'ar';

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  fullName: string;
  phone: string;
  nationalCode: string;
  city: string;
  address: string;
  postalCode: string;
  role: UserRole;
  isActive: boolean;
  createdAt: string;
}

export interface UserAddress {
  id: number;
  userId: number;
  label: string;
  recipientName: string;
  phone: string;
  city: string;
  address: string;
  postalCode: string;
  isDefault: boolean;
  createdAt: string;
}

export interface ProductFlashSaleInfo {
  campaignId: number;
  campaignTitle: string;
  endsAt: string;
  flashPrice: number;
}

export interface FlashCampaignItem {
  campaignId: number;
  productId: number;
  flashPrice: number;
  productTitle?: string;
  productSlug?: string;
  originalPrice?: number;
}

export interface FlashCampaign {
  id: number;
  title: string;
  slug: string;
  description: string;
  startsAt: string;
  endsAt: string;
  isActive: boolean;
  items: FlashCampaignItem[];
  createdAt: string;
}

export interface StockAlert {
  id: number;
  userId: number;
  productId: number;
  productTitle: string;
  productSlug: string;
  productImage: string;
  productPrice: number;
  stock: number;
  status: 'pending' | 'notified';
  isRead: boolean;
  createdAt: string;
  notifiedAt: string | null;
}

export interface CategoryItem {
  id: number;
  slug: string;
  name: string;
  skuPrefix: string;
  description: string;
  isActive: boolean;
}

export interface BrandItem {
  id: number;
  slug: string;
  name: string;
  skuCode: string;
  isActive: boolean;
}

export type SpecOptionType = 'processor' | 'ram' | 'storage' | 'display' | 'gpu';

export interface SpecOption {
  id: number;
  specType: SpecOptionType;
  value: string;
  sortOrder: number;
}

export interface ProductSpecs {
  processor?: string;
  ram?: string;
  storage?: string;
  display?: string;
  gpu?: string;
  battery?: string;
  camera?: string;
  connectivity?: string;
  weight?: string;
  os?: string;
  warranty?: string;
  [key: string]: string | undefined;
}

export type ProductPricingMode = 'direct' | 'cost_plus';

export interface Product {
  id: number;
  sku: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: ProductCategory;
  brand: string;
  price: number;
  discountPrice: number | null;
  costPrice?: number | null;
  profitMarginPercent?: number | null;
  flashSale?: ProductFlashSaleInfo | null;
  stock: number;
  lowStockThreshold: number;
  warehouseLocation: string;
  imageUrl: string;
  images: string[];
  specs: ProductSpecs;
  ratingAvg: number;
  reviewCount: number;
  isFeatured: boolean;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ReviewModerationStatus = 'pending' | 'approved' | 'rejected';

export interface Review {
  id: number;
  productId: number;
  productTitle?: string;
  userId: number;
  authorName: string;
  authorUsername: string;
  rating: number;
  title: string;
  comment: string;
  pros: string[];
  cons: string[];
  isApproved: boolean;
  moderationStatus: ReviewModerationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface CartItem {
  product: Product;
  quantity: number;
}

export interface OrderItem {
  id: number;
  orderId: number;
  productId: number;
  productTitle: string;
  productSku: string;
  unitPrice: number;
  quantity: number;
}

export interface Order {
  id: number;
  orderNumber: string;
  userId: number;
  customerName: string;
  customerPhone: string;
  customerNationalCode: string;
  shippingCity: string;
  shippingAddress: string;
  postalCode: string;
  deliveryMethod: DeliveryMethod;
  paymentMethod: PaymentMethod;
  status: OrderStatus;
  trackingCode: string | null;
  couponCode: string | null;
  discountAmount: number;
  shippingCost: number;
  totalAmount: number;
  notes: string | null;
  items: OrderItem[];
  createdAt: string;
  updatedAt: string;
}

export interface Coupon {
  id: number;
  code: string;
  discountType: 'percent' | 'fixed';
  discountValue: number;
  minOrderAmount: number;
  maxDiscountAmount: number | null;
  usageLimit: number | null;
  perUserLimit: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  status: 'new' | 'read';
  createdAt: string;
}

export interface SupportTicket {
  id: number;
  userId: number;
  username: string;
  userFullName: string;
  userEmail: string;
  userPhone: string;
  subject: string;
  message: string;
  status: 'open' | 'answered';
  adminReply: string | null;
  repliedByName: string | null;
  repliedAt: string | null;
  userHasUnreadReply: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface InventoryLog {
  id: number;
  productId: number;
  productTitle: string;
  productSku: string;
  actorId: number;
  actorName: string;
  actorRole: UserRole;
  previousStock: number;
  newStock: number;
  delta: number;
  reason: string;
  createdAt: string;
}

export interface StoreSettings {
  storeName: string;
  announcementText: string;
  freeShippingThreshold: number;
  shippingFee: number;
  defaultLocale: LocaleCode;
  enabledLocales: LocaleCode[];
  allowRegistration: boolean;
}

export type SortOption = 'featured' | 'newest' | 'price_asc' | 'price_desc' | 'rating_desc';

export interface StorefrontFacets {
  brands: string[];
  ramOptions: string[];
  storageOptions: string[];
  osOptions: string[];
}

export interface ProductFilters {
  search: string;
  category: ProductCategory | 'all';
  brands: string[];
  minPrice: number | null;
  maxPrice: number | null;
  inStockOnly: boolean;
  discountedOnly: boolean;
  minRating: number;
  rams: string[];
  storages: string[];
  oses: string[];
  sort: SortOption;
}

export interface StorefrontProductsQuery {
  search?: string;
  category?: string;
  brands?: string[];
  minPrice?: number | null;
  maxPrice?: number | null;
  inStockOnly?: boolean;
  discountedOnly?: boolean;
  featuredOnly?: boolean;
  minRating?: number;
  rams?: string[];
  storages?: string[];
  oses?: string[];
  sort?: SortOption;
  page?: number;
  pageSize?: number;
}

export interface SalesAnalytics {
  averageOrderValue: number;
  deliveredOrders: number;
  dailySales: Array<{ date: string; label: string; revenue: number; orders: number }>;
  monthlySales: Array<{ month: string; label: string; revenue: number; orders: number }>;
  topProducts: Array<{
    productId: number;
    title: string;
    sku: string;
    category: string;
    unitsSold: number;
    revenue: number;
  }>;
  categoryBreakdown: Array<{ category: string; unitsSold: number; revenue: number }>;
  statusBreakdown: Array<{ status: OrderStatus; count: number }>;
}

export interface AdminOverviewStats {
  totalRevenue: number;
  totalOrders: number;
  pendingOrders: number;
  totalProducts: number;
  lowStockProducts: number;
  outOfStockProducts: number;
  totalUsers: number;
  totalReviews: number;
  pendingReviews?: number;
  openSupportTickets?: number;
  unreadContactMessages?: number;
  openReturnsCount?: number;
  analytics?: SalesAnalytics;
}

export interface PaginatedResult<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export type AdminProductSortField =
  'title' | 'sku' | 'category' | 'price' | 'stock' | 'rating' | 'createdAt';

export type AdminStockFilter = 'all' | 'in_stock' | 'low' | 'out';

export interface AdminProductsQuery {
  search?: string;
  stockFilter?: AdminStockFilter;
  sortBy?: AdminProductSortField;
  sortDir?: 'asc' | 'desc';
  page?: number;
  pageSize?: number;
}

export interface AdminOrdersQuery {
  search?: string;
  status?: OrderStatus | 'all';
  page?: number;
  pageSize?: number;
}

export interface AdminUsersQuery {
  search?: string;
  role?: UserRole | 'all';
  page?: number;
  pageSize?: number;
}

export type AdminReviewRatingBand = 'all' | '1-2' | '2-3' | '3-4' | '4-5';
export type AdminReviewSortOption = 'newest' | 'oldest' | 'rating_desc' | 'rating_asc';

export interface AdminReviewsQuery {
  status?: ReviewModerationStatus | 'all';
  ratingBand?: AdminReviewRatingBand;
  sort?: AdminReviewSortOption;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminSupportQuery {
  status?: 'open' | 'answered' | 'all';
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminLogsQuery {
  exactDate?: string;
  fromDate?: string;
  toDate?: string;
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface WarehouseOverviewStats {
  totalSkus: number;
  totalUnits: number;
  lowStockCount: number;
  outOfStockCount: number;
  ordersToPack: number;
  shippedOrders: number;
}

export interface ProductSuggestion {
  id: number;
  slug: string;
  title: string;
  brand: string;
  category: ProductCategory;
  price: number;
  discountPrice: number | null;
  flashSale?: ProductFlashSaleInfo | null;
  imageUrl: string;
  stock: number;
}

export interface HeroBanner {
  id: number;
  title: string;
  subtitle: string;
  kicker: string;
  ctaLabel: string;
  ctaPath: string;
  imageUrl: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export type AuditEntityType =
  | 'product'
  | 'order'
  | 'user'
  | 'banner'
  | 'coupon'
  | 'campaign'
  | 'review'
  | 'support'
  | 'settings'
  | 'taxonomy'
  | 'return'
  | 'supplier'
  | 'telegram';

export interface AuditLog {
  id: number;
  actorId: number;
  actorName: string;
  actorUsername: string;
  action: string;
  entityType: string;
  entityId: string | null;
  summary: string;
  createdAt: string;
}

export interface ProductReviewsQuery {
  rating?: number | null;
  sort?: AdminReviewSortOption;
  page?: number;
  pageSize?: number;
}

export type ReturnRequestType = 'return' | 'warranty';

export type ReturnReasonCategory =
  | 'defective'
  | 'wrong_item'
  | 'damaged_in_transit'
  | 'not_as_described'
  | 'warranty_claim'
  | 'other';

export type ReturnPreferredResolution = 'refund' | 'replacement' | 'repair';

export type ReturnRequestStatus =
  | 'submitted'
  | 'under_review'
  | 'approved_pickup'
  | 'received_inspecting'
  | 'warranty_repairing'
  | 'refunded'
  | 'resolved'
  | 'rejected'
  | 'cancelled';

export type WarrantyCoverageStatus = 'eligible' | 'inspecting' | 'covered' | 'out_of_warranty';

export type ReturnRefundStatus = 'none' | 'pending_payout' | 'completed' | 'failed';

export interface ReturnTimelineEvent {
  status: ReturnRequestStatus;
  warrantyStatus: WarrantyCoverageStatus;
  note: string;
  actorName: string;
  actorRole: UserRole;
  timestamp: string;
}

export interface ReturnRequest {
  id: number;
  requestNumber: string;
  orderId: number;
  orderNumber: string;
  orderItemId: number;
  productId: number;
  productTitle: string;
  productSku: string;
  userId: number;
  customerName?: string;
  customerPhone?: string;
  quantity: number;
  unitPrice: number;
  requestType: ReturnRequestType;
  reasonCategory: ReturnReasonCategory;
  preferredResolution: ReturnPreferredResolution;
  issueDescription: string;
  serialNumber: string;
  status: ReturnRequestStatus;
  warrantyStatus: WarrantyCoverageStatus;
  inspectionNotes: string;
  refundAmount: number;
  isRestocked: boolean;
  restockedAt: string | null;
  refundStatus: ReturnRefundStatus;
  refundReference: string;
  refundedAt: string | null;
  timeline: ReturnTimelineEvent[];
  createdAt: string;
  updatedAt: string;
}

export interface AdminReturnsQuery {
  status?: ReturnRequestStatus | 'all';
  requestType?: ReturnRequestType | 'all';
  warrantyStatus?: WarrantyCoverageStatus | 'all';
  search?: string;
  page?: number;
  pageSize?: number;
}

export interface AdminAuditLogsQuery {
  search?: string;
  entityType?: string;
  page?: number;
  pageSize?: number;
}

export type SupplierSourceType = 'website' | 'telegram_public' | 'manual';
export type SupplierProductStatus = 'pending' | 'linked' | 'ignored';

export interface SupplierSummary {
  products: number;
  pending: number;
  runs: number;
}

export interface Supplier {
  id: number;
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
  isSyncing: boolean;
  lastSyncStartedAt: string | null;
  lastSyncSucceededAt: string | null;
  lastSyncError: string | null;
  createdAt: string;
  updatedAt: string;
  counts?: SupplierSummary;
}

export interface SupplierCatalogProduct {
  id: number;
  supplierId: number;
  externalId: string;
  sourceUrl: string;
  title: string;
  description: string;
  supplierPrice: number | null;
  stockQuantity: number | null;
  isInStock: boolean | null;
  thumbnailUrl: string;
  currency: string;
  status: SupplierProductStatus;
  productId: number | null;
  lastSeenAt: string;
  lastSyncedAt: string;
}

export interface SupplierSyncRun {
  id: number;
  supplier_id: number;
  status: 'running' | 'success' | 'partial' | 'failed';
  discovered_count: number;
  updated_count: number;
  pending_count: number;
  error_count: number;
  message: string;
  started_at: string;
  finished_at: string | null;
}

export interface TelegramPollerStatus {
  running: boolean;
  lastPollAt: string | null;
  lastUpdateAt: string | null;
  lastError: string | null;
  processedCount: number;
}

export interface TelegramAdminConfig {
  enabled: boolean;
  connectionMode: 'direct' | 'cloudflare_worker';
  receiveMode: 'polling' | 'webhook';
  botUsername: string;
  proxyUrl: string;
  storeChannelId: string;
  nightlyReportHour: number;
  nightlyReportMinute: number;
  lastNightlyReportDate: string | null;
  channelAutoPostCampaigns: boolean;
  channelAutoPostCoupons: boolean;
  hasBotToken: boolean;
  botTokenMasked: string;
  botTokenSource: 'env' | 'panel' | 'none';
  hasProxySecret: boolean;
  hasWebhookSecret: boolean;
  hasCronSecret: boolean;
  webhookPath: string;
  recommendedWebhookUrl: string;
  updatedAt: string;
}

export interface TelegramSubscriber {
  id: number;
  userId: number;
  username: string;
  fullName: string;
  userRole: UserRole;
  chatId: string;
  telegramUsername: string;
  displayLabel: string;
  isActive: boolean;
  preferences: Record<string, boolean>;
  linkedAt: string;
  updatedAt: string;
}

export interface TelegramDeliveryLog {
  id: number;
  eventType: string;
  chatId: string;
  status: 'sent' | 'failed' | 'skipped';
  summary: string;
  errorMessage: string | null;
  createdAt: string;
}

export interface TelegramLinkInfo {
  code: string;
  command: string;
  deepLinkUrl: string | null;
  expiresAt: string;
}

export interface TelegramProfileStatus {
  botEnabled: boolean;
  botUsername: string;
  linked: boolean;
  subscriber: {
    chatId: string;
    telegramUsername: string;
    isActive: boolean;
    preferences: Record<string, boolean>;
    linkedAt: string;
  } | null;
}

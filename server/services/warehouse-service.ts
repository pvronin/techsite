import { ENV } from '../config/env';
import { getServerContext } from '../db/bootstrap';
import { asyncSqliteBatch } from '../db/async-sqlite';
import { withTransaction } from '../db/sqlite';
import type {
  InventoryLog,
  Order,
  OrderStatus,
  PaginatedResult,
  Product,
  WarehouseOverviewStats,
} from '../../src/shared/types';
import type { ServiceJsonResult } from './auth-service';
import {
  notifyTelegramLowStock,
  notifyTelegramOrderStatusChanged,
  notifyTelegramRestockedToUsers,
} from './telegram-notifications';

const WAREHOUSE_ALLOWED_STATUSES: OrderStatus[] = [
  'pending',
  'processing',
  'packed',
  'shipped',
  'delivered',
];

const PRODUCT_STATS_SQL = `SELECT
  COUNT(*) AS totalSkus,
  COALESCE(SUM(stock), 0) AS totalUnits,
  COALESCE(SUM(CASE WHEN stock > 0 AND stock <= low_stock_threshold THEN 1 ELSE 0 END), 0) AS lowStockCount,
  COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS outOfStockCount
 FROM products`;

const ORDER_STATS_SQL = `SELECT
  COALESCE(SUM(CASE WHEN status IN ('pending', 'processing') THEN 1 ELSE 0 END), 0) AS ordersToPack,
  COALESCE(SUM(CASE WHEN status IN ('shipped', 'delivered') THEN 1 ELSE 0 END), 0) AS shippedOrders
 FROM orders`;

export async function getWarehouseOverview(): Promise<{
  stats: WarehouseOverviewStats;
  logs: InventoryLog[];
}> {
  const { db, inventoryRepo } = getServerContext();

  let productStats: Omit<WarehouseOverviewStats, 'ordersToPack' | 'shippedOrders'>;
  let orderStats: Pick<WarehouseOverviewStats, 'ordersToPack' | 'shippedOrders'>;

  if (ENV.SQLITE_DB_PATH !== ':memory:') {
    const [pRow, oRow] = await asyncSqliteBatch<
      [
        Omit<WarehouseOverviewStats, 'ordersToPack' | 'shippedOrders'> | null,
        Pick<WarehouseOverviewStats, 'ordersToPack' | 'shippedOrders'> | null,
      ]
    >([
      { op: 'get', sql: PRODUCT_STATS_SQL },
      { op: 'get', sql: ORDER_STATS_SQL },
    ]);
    productStats = pRow || { totalSkus: 0, totalUnits: 0, lowStockCount: 0, outOfStockCount: 0 };
    orderStats = oRow || { ordersToPack: 0, shippedOrders: 0 };
  } else {
    productStats = db.prepare(PRODUCT_STATS_SQL).get() as Omit<
      WarehouseOverviewStats,
      'ordersToPack' | 'shippedOrders'
    >;
    orderStats = db.prepare(ORDER_STATS_SQL).get() as Pick<
      WarehouseOverviewStats,
      'ordersToPack' | 'shippedOrders'
    >;
  }

  const stats: WarehouseOverviewStats = { ...productStats, ...orderStats };
  const logs = inventoryRepo.listLogs(50);
  return { stats, logs };
}

export function listWarehouseProducts(params: URLSearchParams): PaginatedResult<Product> {
  const rawFilter = params.get('stockFilter');
  const stockFilter = rawFilter === 'low' || rawFilter === 'out' ? rawFilter : 'all';
  const { productRepo } = getServerContext();
  return productRepo.listPaginatedForAdmin({
    search: (params.get('search') || '').trim().slice(0, 100),
    stockFilter,
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 12,
  });
}

export function listWarehouseOrders(params: URLSearchParams): PaginatedResult<Order> {
  const rawStatus = params.get('status');
  const { orderRepo } = getServerContext();
  return orderRepo.listPaginatedForAdmin({
    search: (params.get('search') || '').trim().slice(0, 100),
    status: rawStatus ? (rawStatus as OrderStatus) : 'all',
    page: Number(params.get('page')) || 1,
    pageSize: Number(params.get('pageSize')) || 10,
  });
}

export function updateWarehouseInventory(options: {
  actorId: number;
  productId: number;
  body: unknown;
}): ServiceJsonResult<{ product?: Product; error?: string }> {
  if (!Number.isInteger(options.productId) || options.productId <= 0) {
    return { status: 400, body: { error: 'شناسه محصول نامعتبر است' } };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { stock, delta, lowStockThreshold, warehouseLocation, reason } = raw;

  const { db, productRepo, inventoryRepo, alertRepo } = getServerContext();
  let previousStockSnapshot = 0;
  let restockedUserIds: number[] = [];

  const updated = withTransaction(db, () => {
    const existing = productRepo.findById(options.productId);
    if (!existing) return null;
    previousStockSnapshot = existing.stock;

    let nextStock = existing.stock;
    if (typeof delta === 'number' && Number.isFinite(delta)) {
      nextStock = Math.max(0, existing.stock + Math.round(delta));
    } else if (typeof stock === 'number' && Number.isFinite(stock)) {
      nextStock = Math.max(0, Math.round(stock));
    }

    const nextThreshold =
      typeof lowStockThreshold === 'number' && Number.isFinite(lowStockThreshold)
        ? Math.max(1, Math.round(lowStockThreshold))
        : existing.lowStockThreshold;
    const nextLocation =
      typeof warehouseLocation === 'string' && warehouseLocation.trim()
        ? warehouseLocation.trim().slice(0, 32)
        : existing.warehouseLocation;

    const product = productRepo.updateInventoryFields(
      options.productId,
      nextStock,
      nextThreshold,
      nextLocation
    );
    if (product && nextStock !== existing.stock) {
      inventoryRepo.recordLog({
        productId: options.productId,
        actorId: options.actorId,
        previousStock: existing.stock,
        newStock: nextStock,
        reason:
          typeof reason === 'string' && reason.trim()
            ? reason.trim().slice(0, 180)
            : 'به‌روزرسانی موجودی توسط انباردار',
      });
      if (existing.stock <= 0 && nextStock > 0) {
        restockedUserIds = alertRepo.listPendingUserIdsByProduct(options.productId);
        alertRepo.notifyProductRestocked(options.productId);
      }
    }
    return product;
  });

  if (!updated) {
    return { status: 404, body: { error: 'محصول یافت نشد' } };
  }

  notifyTelegramLowStock(db, { product: updated, previousStock: previousStockSnapshot });
  if (restockedUserIds.length > 0) {
    notifyTelegramRestockedToUsers(db, { product: updated, userIds: restockedUserIds });
  }

  return { status: 200, body: { product: updated } };
}

export function updateWarehouseOrderStatus(options: {
  orderId: number;
  body: unknown;
}): ServiceJsonResult<{ order?: Order; error?: string }> {
  if (!Number.isInteger(options.orderId) || options.orderId <= 0) {
    return { status: 400, body: { error: 'شناسه سفارش نامعتبر است' } };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;
  const { status, trackingCode } = raw;
  if (typeof status !== 'string' || !WAREHOUSE_ALLOWED_STATUSES.includes(status as OrderStatus)) {
    return { status: 400, body: { error: 'وضعیت ارسال نامعتبر است' } };
  }

  const { db, orderRepo } = getServerContext();
  const existing = orderRepo.findById(options.orderId);
  if (!existing) {
    return { status: 404, body: { error: 'سفارش یافت نشد' } };
  }
  if (existing.status === 'cancelled') {
    return { status: 409, body: { error: 'سفارش لغوشده قابل پردازش در انبار نیست' } };
  }

  const cleanTracking =
    typeof trackingCode === 'string' ? trackingCode.trim().slice(0, 64) || null : undefined;

  const updated = orderRepo.updateStatus(options.orderId, status as OrderStatus, cleanTracking);
  if (!updated) {
    return { status: 404, body: { error: 'سفارش یافت نشد' } };
  }

  notifyTelegramOrderStatusChanged(db, {
    order: updated,
    previousStatus: existing.status,
    previousTrackingCode: existing.trackingCode,
    actorName: 'انباردار',
  });

  return { status: 200, body: { order: updated } };
}

import { Router } from '../next/mini-router';
import type { DatabaseSync } from 'node:sqlite';
import { withTransaction } from '../db/sqlite';
import { SqliteProductRepository } from '../repositories/product.repository';
import { SqliteInventoryRepository } from '../repositories/inventory.repository';
import { SqliteOrderRepository } from '../repositories/order.repository';
import { SqliteAlertRepository } from '../repositories/alert.repository';
import { requireRole, type AuthenticatedRequest } from '../middleware/auth.middleware';
import type { OrderStatus, WarehouseOverviewStats } from '../../src/shared/types';

const WAREHOUSE_ALLOWED_STATUSES: OrderStatus[] = [
  'pending',
  'processing',
  'packed',
  'shipped',
  'delivered',
];

export function createWarehouseRouter(
  db: DatabaseSync,
  productRepo: SqliteProductRepository,
  inventoryRepo: SqliteInventoryRepository,
  orderRepo: SqliteOrderRepository,
  alertRepo: SqliteAlertRepository
): Router {
  const router = Router();
  router.use(requireRole(['warehouse_keeper', 'admin']));

  router.get('/overview', (_req, res) => {
    const productStats = db
      .prepare(
        `SELECT
          COUNT(*) AS totalSkus,
          COALESCE(SUM(stock), 0) AS totalUnits,
          COALESCE(SUM(CASE WHEN stock > 0 AND stock <= low_stock_threshold THEN 1 ELSE 0 END), 0) AS lowStockCount,
          COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS outOfStockCount
         FROM products`
      )
      .get() as Omit<WarehouseOverviewStats, 'ordersToPack' | 'shippedOrders'>;

    const orderStats = db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN status IN ('pending', 'processing') THEN 1 ELSE 0 END), 0) AS ordersToPack,
          COALESCE(SUM(CASE WHEN status IN ('shipped', 'delivered') THEN 1 ELSE 0 END), 0) AS shippedOrders
         FROM orders`
      )
      .get() as Pick<WarehouseOverviewStats, 'ordersToPack' | 'shippedOrders'>;

    const stats: WarehouseOverviewStats = { ...productStats, ...orderStats };
    const logs = inventoryRepo.listLogs(50);
    res.json({ stats, logs });
  });

  // Warehouse lists are independently paginated so dashboard statistics never hydrate every row.
  router.get('/products', (req, res) => {
    const stockFilter =
      req.query.stockFilter === 'low' || req.query.stockFilter === 'out'
        ? req.query.stockFilter
        : 'all';
    const result = productRepo.listPaginatedForAdmin({
      search: typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '',
      stockFilter,
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 12,
    });
    res.json(result);
  });

  router.get('/orders', (req, res) => {
    const result = orderRepo.listPaginatedForAdmin({
      search: typeof req.query.search === 'string' ? req.query.search.trim().slice(0, 100) : '',
      status: typeof req.query.status === 'string' ? (req.query.status as OrderStatus) : 'all',
      page: Number(req.query.page) || 1,
      pageSize: Number(req.query.pageSize) || 10,
    });
    res.json(result);
  });

  router.patch('/inventory/:productId', (req: AuthenticatedRequest, res) => {
    const productId = Number(req.params.productId);
    if (!Number.isInteger(productId) || productId <= 0) {
      res.status(400).json({ error: 'شناسه محصول نامعتبر است' });
      return;
    }

    const { stock, delta, lowStockThreshold, warehouseLocation, reason } = req.body || {};
    const updated = withTransaction(db, () => {
      const existing = productRepo.findById(productId);
      if (!existing) return null;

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
        productId,
        nextStock,
        nextThreshold,
        nextLocation
      );
      if (product && nextStock !== existing.stock) {
        inventoryRepo.recordLog({
          productId,
          actorId: req.user!.id,
          previousStock: existing.stock,
          newStock: nextStock,
          reason:
            typeof reason === 'string' && reason.trim()
              ? reason.trim().slice(0, 180)
              : 'به‌روزرسانی موجودی توسط انباردار',
        });
        if (existing.stock <= 0 && nextStock > 0) {
          alertRepo.notifyProductRestocked(productId);
        }
      }
      return product;
    });

    if (!updated) {
      res.status(404).json({ error: 'محصول یافت نشد' });
      return;
    }

    res.json({ product: updated });
  });

  router.patch('/orders/:orderId', (req, res) => {
    const orderId = Number(req.params.orderId);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      res.status(400).json({ error: 'شناسه سفارش نامعتبر است' });
      return;
    }

    const { status, trackingCode } = req.body || {};
    if (!WAREHOUSE_ALLOWED_STATUSES.includes(status)) {
      res.status(400).json({ error: 'وضعیت ارسال نامعتبر است' });
      return;
    }

    const existing = orderRepo.findById(orderId);
    if (!existing) {
      res.status(404).json({ error: 'سفارش یافت نشد' });
      return;
    }
    if (existing.status === 'cancelled') {
      res.status(409).json({ error: 'سفارش لغوشده قابل پردازش در انبار نیست' });
      return;
    }

    const cleanTracking =
      typeof trackingCode === 'string' ? trackingCode.trim().slice(0, 64) || null : undefined;

    const updated = orderRepo.updateStatus(orderId, status, cleanTracking);
    if (!updated) {
      res.status(404).json({ error: 'سفارش یافت نشد' });
      return;
    }

    res.json({ order: updated });
  });

  return router;
}

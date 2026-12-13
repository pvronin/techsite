import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type {
  AdminOrdersQuery,
  DeliveryMethod,
  Order,
  OrderItem,
  OrderStatus,
  PaginatedResult,
  PaymentMethod,
  SalesAnalytics,
} from '../../src/shared/types';

interface RawOrderRow {
  id: number;
  order_number: string;
  user_id: number;
  customer_name: string;
  customer_phone: string;
  customer_national_code: string;
  shipping_city: string;
  shipping_address: string;
  postal_code: string;
  payment_method: PaymentMethod;
  delivery_method: DeliveryMethod;
  status: OrderStatus;
  tracking_code: string | null;
  coupon_code: string | null;
  discount_amount: number;
  shipping_cost: number;
  total_amount: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

interface RawOrderItemRow {
  id: number;
  order_id: number;
  product_id: number;
  product_title: string;
  product_sku: string;
  unit_price: number;
  quantity: number;
}

function mapOrderItem(row: RawOrderItemRow): OrderItem {
  return {
    id: row.id,
    orderId: row.order_id,
    productId: row.product_id,
    productTitle: row.product_title,
    productSku: row.product_sku,
    unitPrice: row.unit_price,
    quantity: row.quantity,
  };
}

export class SqliteOrderRepository {
  constructor(private readonly db: DatabaseSync) {}

  private hydrateOrders(rows: RawOrderRow[]): Order[] {
    if (!rows.length) return [];
    // Fetch order items in bounded batches instead of issuing one SQL query per order.
    const itemsByOrderId = new Map<number, RawOrderItemRow[]>();
    for (let offset = 0; offset < rows.length; offset += 400) {
      const batch = rows.slice(offset, offset + 400);
      const placeholders = batch.map(() => '?').join(', ');
      const itemRows = this.db
        .prepare(
          `SELECT * FROM order_items WHERE order_id IN (${placeholders}) ORDER BY order_id ASC, id ASC`
        )
        .all(...batch.map((row) => row.id)) as unknown as RawOrderItemRow[];
      for (const item of itemRows) {
        const current = itemsByOrderId.get(item.order_id) || [];
        current.push(item);
        itemsByOrderId.set(item.order_id, current);
      }
    }

    return rows.map((row) => {
      const items = (itemsByOrderId.get(row.id) || []).map(mapOrderItem);
      return {
        id: row.id,
        orderNumber: row.order_number,
        userId: row.user_id,
        customerName: row.customer_name,
        customerPhone: row.customer_phone,
        customerNationalCode: row.customer_national_code || '',
        shippingCity: row.shipping_city,
        shippingAddress: row.shipping_address,
        postalCode: row.postal_code,
        paymentMethod: row.payment_method,
        deliveryMethod: row.delivery_method || 'delivery',
        status: row.status,
        trackingCode: row.tracking_code,
        couponCode: row.coupon_code || null,
        discountAmount: row.discount_amount || 0,
        shippingCost: row.shipping_cost || 0,
        totalAmount: row.total_amount,
        notes: row.notes,
        items,
        createdAt: row.created_at,
        updatedAt: row.updated_at,
      };
    });
  }

  listByUser(userId: number): Order[] {
    const rows = this.db
      .prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC')
      .all(userId) as unknown as RawOrderRow[];
    return this.hydrateOrders(rows);
  }

  listPaginatedByUser(
    userId: number,
    query: { page?: number; pageSize?: number } = {}
  ): PaginatedResult<Order> {
    const pageSize = Math.min(50, Math.max(1, Math.round(Number(query.pageSize) || 10)));
    const countRow = this.db
      .prepare('SELECT COUNT(*) AS cnt FROM orders WHERE user_id = ?')
      .get(userId) as { cnt: number };
    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Math.round(Number(query.page) || 1)));
    const offset = (page - 1) * pageSize;
    const rows = this.db
      .prepare(
        'SELECT * FROM orders WHERE user_id = ? ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?'
      )
      .all(userId, pageSize, offset) as unknown as RawOrderRow[];

    return {
      items: this.hydrateOrders(rows),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  listAll(): Order[] {
    const rows = this.db
      .prepare('SELECT * FROM orders ORDER BY created_at DESC, id DESC')
      .all() as unknown as RawOrderRow[];
    return this.hydrateOrders(rows);
  }

  getOverviewCounts(): { totalRevenue: number; totalOrders: number; pendingOrders: number } {
    const row = this.db
      .prepare(
        `SELECT
          COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS totalRevenue,
          COUNT(*) AS totalOrders,
          COALESCE(SUM(CASE WHEN status IN ('pending', 'processing') THEN 1 ELSE 0 END), 0) AS pendingOrders
         FROM orders`
      )
      .get() as { totalRevenue: number; totalOrders: number; pendingOrders: number };
    return row;
  }

  listPaginatedForAdmin(query: AdminOrdersQuery = {}): PaginatedResult<Order> {
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 12));
    const whereClauses: string[] = [];
    const params: SQLInputValue[] = [];

    if (query.status && query.status !== 'all') {
      whereClauses.push('status = ?');
      params.push(query.status);
    }

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search) {
      const pattern = `%${search}%`;
      whereClauses.push(
        "(order_number LIKE ? OR customer_name LIKE ? OR customer_phone LIKE ? OR COALESCE(customer_national_code, '') LIKE ? OR postal_code LIKE ? OR shipping_city LIKE ? OR COALESCE(tracking_code, '') LIKE ?)"
      );
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(`SELECT COUNT(*) AS cnt FROM orders ${whereSql}`)
      .get(...params) as { cnt: number };
    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
    const offset = (page - 1) * pageSize;

    const rows = this.db
      .prepare(
        `SELECT * FROM orders ${whereSql}
         ORDER BY created_at DESC, id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawOrderRow[];

    return {
      items: this.hydrateOrders(rows),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  findById(id: number): Order | null {
    const row = this.db.prepare('SELECT * FROM orders WHERE id = ? LIMIT 1').get(id) as unknown as
      RawOrderRow | undefined;
    if (!row) return null;
    return this.hydrateOrders([row])[0];
  }

  createOrder(input: {
    orderNumber: string;
    userId: number;
    customerName: string;
    customerPhone: string;
    customerNationalCode?: string;
    shippingCity: string;
    shippingAddress: string;
    postalCode: string;
    paymentMethod: PaymentMethod;
    deliveryMethod: DeliveryMethod;
    couponCode: string | null;
    discountAmount: number;
    shippingCost: number;
    totalAmount: number;
    notes: string | null;
    items: Array<{
      productId: number;
      productTitle: string;
      productSku: string;
      unitPrice: number;
      quantity: number;
    }>;
  }): Order {
    const now = new Date().toISOString();
    const orderRes = this.db
      .prepare(
        `INSERT INTO orders (
          order_number, user_id, customer_name, customer_phone, customer_national_code,
          shipping_city, shipping_address, postal_code, payment_method, delivery_method,
          status, tracking_code, coupon_code, discount_amount, shipping_cost, total_amount, notes, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', NULL, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        input.orderNumber,
        input.userId,
        input.customerName,
        input.customerPhone,
        (input.customerNationalCode || '').trim(),
        input.shippingCity,
        input.shippingAddress,
        input.postalCode,
        input.paymentMethod,
        input.deliveryMethod,
        input.couponCode,
        Math.round(input.discountAmount),
        Math.round(input.shippingCost),
        Math.round(input.totalAmount),
        input.notes,
        now,
        now
      );

    const orderId = Number(orderRes.lastInsertRowid);
    const itemStmt = this.db.prepare(
      `INSERT INTO order_items (order_id, product_id, product_title, product_sku, unit_price, quantity)
       VALUES (?, ?, ?, ?, ?, ?)`
    );

    for (const item of input.items) {
      itemStmt.run(
        orderId,
        item.productId,
        item.productTitle,
        item.productSku,
        Math.round(item.unitPrice),
        item.quantity
      );
    }

    const created = this.findById(orderId);
    if (!created) throw new Error('Failed to load created order');
    return created;
  }

  updateStatus(id: number, status: OrderStatus, trackingCode?: string | null): Order | null {
    const existing = this.findById(id);
    if (!existing) return null;
    const now = new Date().toISOString();
    const nextTracking = trackingCode !== undefined ? trackingCode : existing.trackingCode;

    this.db
      .prepare('UPDATE orders SET status = ?, tracking_code = ?, updated_at = ? WHERE id = ?')
      .run(status, nextTracking, now, id);

    return this.findById(id);
  }

  getSalesAnalytics(): SalesAnalytics {
    const validOrders = this.db
      .prepare("SELECT total_amount, status, created_at FROM orders WHERE status != 'cancelled'")
      .all() as unknown as Array<{ total_amount: number; status: OrderStatus; created_at: string }>;

    const totalRevenue = validOrders.reduce((acc, o) => acc + (o.total_amount || 0), 0);
    const averageOrderValue =
      validOrders.length > 0 ? Math.round(totalRevenue / validOrders.length) : 0;
    const deliveredOrders = validOrders.filter((o) => o.status === 'delivered').length;

    // Daily sales for last 14 days
    const dailyMap = new Map<string, { revenue: number; orders: number }>();
    const today = new Date();
    const dailyKeys: string[] = [];
    for (let i = 13; i >= 0; i -= 1) {
      const d = new Date(today.getTime() - i * 86400_000);
      const key = d.toISOString().slice(0, 10);
      dailyKeys.push(key);
      dailyMap.set(key, { revenue: 0, orders: 0 });
    }

    for (const o of validOrders) {
      const dayKey = (o.created_at || '').slice(0, 10);
      const bucket = dailyMap.get(dayKey);
      if (bucket) {
        bucket.revenue += o.total_amount || 0;
        bucket.orders += 1;
      }
    }

    const dailySales = dailyKeys.map((date) => {
      const bucket = dailyMap.get(date) || { revenue: 0, orders: 0 };
      let label = date.slice(5);
      try {
        label = new Intl.DateTimeFormat('fa-IR', { month: 'numeric', day: 'numeric' }).format(
          new Date(date)
        );
      } catch {
        // fallback to MM-DD
      }
      return {
        date,
        label,
        revenue: bucket.revenue,
        orders: bucket.orders,
      };
    });

    // Monthly sales for last 6 months
    const monthKeys: string[] = [];
    const monthlyMap = new Map<string, { revenue: number; orders: number }>();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - i, 1));
      const key = d.toISOString().slice(0, 7);
      monthKeys.push(key);
      monthlyMap.set(key, { revenue: 0, orders: 0 });
    }
    for (const o of validOrders) {
      const mKey = (o.created_at || '').slice(0, 7);
      const bucket = monthlyMap.get(mKey);
      if (bucket) {
        bucket.revenue += o.total_amount || 0;
        bucket.orders += 1;
      }
    }
    const monthlySales = monthKeys.map((month) => {
      const bucket = monthlyMap.get(month) || { revenue: 0, orders: 0 };
      let label = month;
      try {
        label = new Intl.DateTimeFormat('fa-IR', { year: '2-digit', month: 'short' }).format(
          new Date(`${month}-15T00:00:00Z`)
        );
      } catch {
        // fallback
      }
      return {
        month,
        label,
        revenue: bucket.revenue,
        orders: bucket.orders,
      };
    });

    // Top selling products
    const topProducts = this.db
      .prepare(
        `SELECT oi.product_id AS productId,
                MAX(oi.product_title) AS title,
                MAX(oi.product_sku) AS sku,
                COALESCE(MAX(p.category), 'other') AS category,
                SUM(oi.quantity) AS unitsSold,
                SUM(oi.unit_price * oi.quantity) AS revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE o.status != 'cancelled'
         GROUP BY oi.product_id
         ORDER BY revenue DESC, unitsSold DESC
         LIMIT 6`
      )
      .all() as unknown as Array<{
      productId: number;
      title: string;
      sku: string;
      category: string;
      unitsSold: number;
      revenue: number;
    }>;

    // Revenue by category
    const categoryBreakdown = this.db
      .prepare(
        `SELECT COALESCE(p.category, 'other') AS category,
                SUM(oi.quantity) AS unitsSold,
                SUM(oi.unit_price * oi.quantity) AS revenue
         FROM order_items oi
         JOIN orders o ON o.id = oi.order_id
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE o.status != 'cancelled'
         GROUP BY COALESCE(p.category, 'other')
         ORDER BY revenue DESC`
      )
      .all() as unknown as Array<{ category: string; unitsSold: number; revenue: number }>;

    // Order status counts
    const statusBreakdown = this.db
      .prepare('SELECT status, COUNT(*) AS count FROM orders GROUP BY status ORDER BY count DESC')
      .all() as unknown as Array<{ status: OrderStatus; count: number }>;

    return {
      averageOrderValue,
      deliveredOrders,
      dailySales,
      monthlySales,
      topProducts,
      categoryBreakdown,
      statusBreakdown,
    };
  }
}

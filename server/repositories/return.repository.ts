import type { DatabaseSync, SQLInputValue } from 'node:sqlite';
import type {
  AdminReturnsQuery,
  PaginatedResult,
  ReturnPreferredResolution,
  ReturnReasonCategory,
  ReturnRefundStatus,
  ReturnRequest,
  ReturnRequestStatus,
  ReturnRequestType,
  ReturnTimelineEvent,
  WarrantyCoverageStatus,
} from '../../src/shared/types';

interface RawReturnRow {
  id: number;
  request_number: string;
  order_id: number;
  order_number: string;
  order_item_id: number;
  product_id: number;
  product_title: string;
  product_sku: string;
  user_id: number;
  customer_name: string | null;
  customer_phone: string | null;
  quantity: number;
  unit_price: number;
  request_type: ReturnRequestType;
  reason_category: ReturnReasonCategory;
  preferred_resolution: ReturnPreferredResolution;
  issue_description: string;
  serial_number: string;
  status: ReturnRequestStatus;
  warranty_status: WarrantyCoverageStatus;
  inspection_notes: string;
  refund_amount: number;
  is_restocked: number;
  restocked_at: string | null;
  refund_status: ReturnRefundStatus;
  refund_reference: string;
  refunded_at: string | null;
  timeline_json: string;
  created_at: string;
  updated_at: string;
}

function parseTimeline(raw: string): ReturnTimelineEvent[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ReturnTimelineEvent[]) : [];
  } catch {
    return [];
  }
}

function mapReturnRow(row: RawReturnRow): ReturnRequest {
  return {
    id: row.id,
    requestNumber: row.request_number,
    orderId: row.order_id,
    orderNumber: row.order_number,
    orderItemId: row.order_item_id,
    productId: row.product_id,
    productTitle: row.product_title,
    productSku: row.product_sku,
    userId: row.user_id,
    customerName: row.customer_name || undefined,
    customerPhone: row.customer_phone || undefined,
    quantity: row.quantity,
    unitPrice: row.unit_price,
    requestType: row.request_type,
    reasonCategory: row.reason_category,
    preferredResolution: row.preferred_resolution,
    issueDescription: row.issue_description,
    serialNumber: row.serial_number || '',
    status: row.status,
    warrantyStatus: row.warranty_status,
    inspectionNotes: row.inspection_notes || '',
    refundAmount: row.refund_amount || 0,
    isRestocked: row.is_restocked === 1,
    restockedAt: row.restocked_at || null,
    refundStatus: row.refund_status || 'none',
    refundReference: row.refund_reference || '',
    refundedAt: row.refunded_at || null,
    timeline: parseTimeline(row.timeline_json),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const BASE_SELECT = `
  SELECT r.*,
         o.order_number AS order_number,
         o.customer_name AS customer_name,
         o.customer_phone AS customer_phone,
         oi.product_title AS product_title,
         oi.product_sku AS product_sku
  FROM return_requests r
  JOIN orders o ON o.id = r.order_id
  JOIN order_items oi ON oi.id = r.order_item_id
`;

export class SqliteReturnRepository {
  constructor(private readonly db: DatabaseSync) {}

  findById(id: number): ReturnRequest | null {
    const row = this.db.prepare(`${BASE_SELECT} WHERE r.id = ? LIMIT 1`).get(id) as unknown as
      RawReturnRow | undefined;
    return row ? mapReturnRow(row) : null;
  }

  listByUser(userId: number): ReturnRequest[] {
    const rows = this.db
      .prepare(`${BASE_SELECT} WHERE r.user_id = ? ORDER BY r.created_at DESC, r.id DESC`)
      .all(userId) as unknown as RawReturnRow[];
    return rows.map(mapReturnRow);
  }

  getClaimedQuantityForOrderItem(orderItemId: number): number {
    const row = this.db
      .prepare(
        `SELECT COALESCE(SUM(quantity), 0) AS qty
         FROM return_requests
         WHERE order_item_id = ? AND status NOT IN ('rejected', 'cancelled')`
      )
      .get(orderItemId) as { qty: number };
    return Number(row?.qty || 0);
  }

  countOpen(): number {
    const row = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM return_requests
         WHERE status NOT IN ('refunded', 'resolved', 'rejected', 'cancelled')`
      )
      .get() as { cnt: number };
    return Number(row?.cnt || 0);
  }

  listPaginatedForAdmin(query: AdminReturnsQuery = {}): PaginatedResult<ReturnRequest> {
    const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 12));
    const whereClauses: string[] = [];
    const params: SQLInputValue[] = [];

    if (query.status && query.status !== 'all') {
      whereClauses.push('r.status = ?');
      params.push(query.status);
    }
    if (query.requestType && query.requestType !== 'all') {
      whereClauses.push('r.request_type = ?');
      params.push(query.requestType);
    }
    if (query.warrantyStatus && query.warrantyStatus !== 'all') {
      whereClauses.push('r.warranty_status = ?');
      params.push(query.warrantyStatus);
    }

    const search = typeof query.search === 'string' ? query.search.trim() : '';
    if (search) {
      const pattern = `%${search}%`;
      whereClauses.push(
        '(r.request_number LIKE ? OR o.order_number LIKE ? OR o.customer_name LIKE ? OR o.customer_phone LIKE ? OR oi.product_title LIKE ? OR oi.product_sku LIKE ? OR r.serial_number LIKE ?)'
      );
      params.push(pattern, pattern, pattern, pattern, pattern, pattern, pattern);
    }

    const whereSql = whereClauses.length > 0 ? `WHERE ${whereClauses.join(' AND ')}` : '';
    const countRow = this.db
      .prepare(
        `SELECT COUNT(*) AS cnt
         FROM return_requests r
         JOIN orders o ON o.id = r.order_id
         JOIN order_items oi ON oi.id = r.order_item_id
         ${whereSql}`
      )
      .get(...params) as { cnt: number };

    const total = countRow.cnt;
    const totalPages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(totalPages, Math.max(1, Number(query.page) || 1));
    const offset = (page - 1) * pageSize;

    const rows = this.db
      .prepare(
        `${BASE_SELECT}
         ${whereSql}
         ORDER BY r.created_at DESC, r.id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, pageSize, offset) as unknown as RawReturnRow[];

    return {
      items: rows.map(mapReturnRow),
      total,
      page,
      pageSize,
      totalPages,
    };
  }

  create(input: {
    requestNumber: string;
    orderId: number;
    orderItemId: number;
    productId: number;
    userId: number;
    quantity: number;
    unitPrice: number;
    requestType: ReturnRequestType;
    reasonCategory: ReturnReasonCategory;
    preferredResolution: ReturnPreferredResolution;
    issueDescription: string;
    serialNumber: string;
    initialEvent: ReturnTimelineEvent;
  }): ReturnRequest {
    const now = input.initialEvent.timestamp || new Date().toISOString();
    const res = this.db
      .prepare(
        `INSERT INTO return_requests (
          request_number, order_id, order_item_id, product_id, user_id,
          quantity, unit_price, request_type, reason_category, preferred_resolution,
          issue_description, serial_number, status, warranty_status,
          inspection_notes, refund_amount, timeline_json, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'submitted', 'eligible', '', 0, ?, ?, ?)`
      )
      .run(
        input.requestNumber,
        input.orderId,
        input.orderItemId,
        input.productId,
        input.userId,
        input.quantity,
        Math.round(input.unitPrice),
        input.requestType,
        input.reasonCategory,
        input.preferredResolution,
        input.issueDescription,
        input.serialNumber,
        JSON.stringify([input.initialEvent]),
        now,
        now
      );

    const created = this.findById(Number(res.lastInsertRowid));
    if (!created) throw new Error('Failed to load created return request');
    return created;
  }

  markRestockedIfUnset(id: number): boolean {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE return_requests
         SET is_restocked = 1,
             restocked_at = ?,
             updated_at = ?
         WHERE id = ? AND is_restocked = 0`
      )
      .run(now, now, id);
    return Number(res.changes) > 0;
  }

  updateByStaff(
    id: number,
    input: {
      status: ReturnRequestStatus;
      warrantyStatus: WarrantyCoverageStatus;
      inspectionNotes: string;
      refundAmount: number;
      refundStatus?: ReturnRefundStatus;
      refundReference?: string;
      refundedAt?: string | null;
      timeline: ReturnTimelineEvent[];
    }
  ): ReturnRequest | null {
    const now = new Date().toISOString();
    const existing = this.findById(id);
    if (!existing) return null;

    const nextRefundStatus = input.refundStatus ?? existing.refundStatus;
    const nextRefundReference = input.refundReference ?? existing.refundReference;
    const nextRefundedAt = input.refundedAt !== undefined ? input.refundedAt : existing.refundedAt;

    const res = this.db
      .prepare(
        `UPDATE return_requests
         SET status = ?,
             warranty_status = ?,
             inspection_notes = ?,
             refund_amount = ?,
             refund_status = ?,
             refund_reference = ?,
             refunded_at = ?,
             timeline_json = ?,
             updated_at = ?
         WHERE id = ?`
      )
      .run(
        input.status,
        input.warrantyStatus,
        input.inspectionNotes,
        Math.round(input.refundAmount),
        nextRefundStatus,
        nextRefundReference,
        nextRefundedAt,
        JSON.stringify(input.timeline),
        now,
        id
      );

    if (res.changes === 0) return null;
    return this.findById(id);
  }

  cancelByCustomer(
    id: number,
    userId: number,
    timeline: ReturnTimelineEvent[]
  ): ReturnRequest | null {
    const now = new Date().toISOString();
    const res = this.db
      .prepare(
        `UPDATE return_requests
         SET status = 'cancelled',
             timeline_json = ?,
             updated_at = ?
         WHERE id = ? AND user_id = ? AND status = 'submitted'`
      )
      .run(JSON.stringify(timeline), now, id, userId);

    if (res.changes === 0) return null;
    return this.findById(id);
  }
}

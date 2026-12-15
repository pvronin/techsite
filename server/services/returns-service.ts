import crypto from 'node:crypto';
import { getServerContext } from '../db/bootstrap';
import { withTransaction } from '../db/sqlite';
import { invalidateStoreCache } from '../utils/cache';
import { revalidateStorefrontCache } from '../utils/revalidate';
import { canTransitionReturnStatus, isTerminalReturnStatus } from '../../src/shared/returns-rules';
import { processReturnRefundPayout } from './refund-gateway';
import { notifyTelegramReturnRequestCreated } from './telegram-notifications';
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
  UserProfile,
  WarrantyCoverageStatus,
} from '../../src/shared/types';
import type { ServiceJsonResult } from './auth-service';

const VALID_REQUEST_TYPES = new Set<ReturnRequestType>(['return', 'warranty']);
const VALID_REASONS = new Set<ReturnReasonCategory>([
  'defective',
  'wrong_item',
  'damaged_in_transit',
  'not_as_described',
  'warranty_claim',
  'other',
]);
const VALID_RESOLUTIONS = new Set<ReturnPreferredResolution>(['refund', 'replacement', 'repair']);
const VALID_STAFF_STATUSES = new Set<ReturnRequestStatus>([
  'submitted',
  'under_review',
  'approved_pickup',
  'received_inspecting',
  'warranty_repairing',
  'refunded',
  'resolved',
  'rejected',
]);
const VALID_WARRANTY_STATUSES = new Set<WarrantyCoverageStatus>([
  'eligible',
  'inspecting',
  'covered',
  'out_of_warranty',
]);

export function listCustomerReturnRequests(userId: number): {
  requests: ReturnRequest[];
  openCount: number;
} {
  const { returnRepo } = getServerContext();
  const requests = returnRepo.listByUser(userId);
  const openCount = requests.filter(
    (item) => !['refunded', 'resolved', 'rejected', 'cancelled'].includes(item.status)
  ).length;
  return { requests, openCount };
}

export function createCustomerReturnRequest(options: {
  user: UserProfile;
  body: unknown;
}): ServiceJsonResult<{ request?: ReturnRequest; error?: string }> {
  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;

  const orderId = Number(raw.orderId);
  const orderItemId = Number(raw.orderItemId);
  const quantity = Number(raw.quantity ?? 1);
  const requestType = typeof raw.requestType === 'string' ? raw.requestType : '';
  const reasonCategory = typeof raw.reasonCategory === 'string' ? raw.reasonCategory : '';
  const preferredResolution =
    typeof raw.preferredResolution === 'string' ? raw.preferredResolution : '';
  const issueDescription =
    typeof raw.issueDescription === 'string' ? raw.issueDescription.trim() : '';
  const serialNumber = typeof raw.serialNumber === 'string' ? raw.serialNumber.trim() : '';

  if (
    !Number.isSafeInteger(orderId) ||
    orderId <= 0 ||
    !Number.isSafeInteger(orderItemId) ||
    orderItemId <= 0
  ) {
    return { status: 400, body: { error: 'شناسه سفارش یا ردیف کالا معتبر نیست' } };
  }
  if (!Number.isSafeInteger(quantity) || quantity <= 0) {
    return {
      status: 400,
      body: { error: 'تعداد کالای انتخابی برای مرجوعی یا گارانتی معتبر نیست' },
    };
  }
  if (!VALID_REQUEST_TYPES.has(requestType as ReturnRequestType)) {
    return { status: 400, body: { error: 'نوع درخواست (مرجوعی یا گارانتی) معتبر نیست' } };
  }
  if (!VALID_REASONS.has(reasonCategory as ReturnReasonCategory)) {
    return { status: 400, body: { error: 'دلیل انتخاب‌شده معتبر نیست' } };
  }
  if (!VALID_RESOLUTIONS.has(preferredResolution as ReturnPreferredResolution)) {
    return { status: 400, body: { error: 'نتیجه درخواستی معتبر نیست' } };
  }
  if (issueDescription.length < 10 || issueDescription.length > 1500) {
    return {
      status: 400,
      body: { error: 'شرح مشکل یا علت درخواست باید بین ۱۰ تا ۱۵۰۰ کاراکتر باشد' },
    };
  }
  if (serialNumber.length > 80) {
    return { status: 400, body: { error: 'شماره سریال کالا نباید بیش از ۸۰ کاراکتر باشد' } };
  }

  const { db, orderRepo, returnRepo } = getServerContext();

  try {
    const created = withTransaction(db, () => {
      const order = orderRepo.findById(orderId);
      if (!order || order.userId !== options.user.id) {
        throw new Error('ORDER_NOT_FOUND');
      }
      if (order.status !== 'delivered') {
        throw new Error('ORDER_NOT_DELIVERED');
      }

      const item = order.items.find((entry) => entry.id === orderItemId);
      if (!item) {
        throw new Error('ORDER_ITEM_NOT_FOUND');
      }

      const alreadyClaimed = returnRepo.getClaimedQuantityForOrderItem(item.id);
      const remaining = Math.max(0, item.quantity - alreadyClaimed);
      if (quantity > remaining) {
        throw new Error(`QTY_EXCEEDED:${remaining}`);
      }

      const requestNumber = `RMA-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999)}`;
      const now = new Date().toISOString();
      const initialEvent: ReturnTimelineEvent = {
        status: 'submitted',
        warrantyStatus: 'eligible',
        note:
          requestType === 'warranty'
            ? 'درخواست خدمات گارانتی توسط مشتری ثبت شد'
            : 'درخواست مرجوعی کالا توسط مشتری ثبت شد',
        actorName: options.user.fullName || options.user.username,
        actorRole: options.user.role,
        timestamp: now,
      };

      return returnRepo.create({
        requestNumber,
        orderId: order.id,
        orderItemId: item.id,
        productId: item.productId,
        userId: options.user.id,
        quantity,
        unitPrice: item.unitPrice,
        requestType: requestType as ReturnRequestType,
        reasonCategory: reasonCategory as ReturnReasonCategory,
        preferredResolution: preferredResolution as ReturnPreferredResolution,
        issueDescription,
        serialNumber,
        initialEvent,
      });
    });

    notifyTelegramReturnRequestCreated(db, created);
    return { status: 201, body: { request: created } };
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg === 'ORDER_NOT_FOUND' || msg === 'ORDER_ITEM_NOT_FOUND') {
      return { status: 404, body: { error: 'سفارش یا ردیف کالای مورد نظر یافت نشد' } };
    }
    if (msg === 'ORDER_NOT_DELIVERED') {
      return {
        status: 400,
        body: { error: 'ثبت مرجوعی یا گارانتی فقط برای سفارش‌های تحویل‌شده امکان‌پذیر است' },
      };
    }
    if (msg.startsWith('QTY_EXCEEDED:')) {
      const remaining = Number(msg.split(':')[1] || 0);
      return {
        status: 409,
        body: {
          error:
            remaining === 0
              ? 'برای تمام تعداد این کالا قبلاً درخواست فعال ثبت شده است'
              : `حداکثر تعداد مجاز برای این کالا ${remaining} عدد است`,
        },
      };
    }
    return { status: 500, body: { error: 'خطا در ثبت درخواست مرجوعی یا گارانتی' } };
  }
}

export function cancelCustomerReturnRequest(options: {
  user: UserProfile;
  requestId: number;
}): ServiceJsonResult<{ request?: ReturnRequest; error?: string }> {
  if (!Number.isSafeInteger(options.requestId) || options.requestId <= 0) {
    return { status: 400, body: { error: 'شناسه درخواست نامعتبر است' } };
  }

  const { returnRepo } = getServerContext();
  const existing = returnRepo.findById(options.requestId);
  if (!existing || existing.userId !== options.user.id) {
    return { status: 404, body: { error: 'درخواست مورد نظر یافت نشد' } };
  }
  if (existing.status !== 'submitted') {
    return {
      status: 409,
      body: { error: 'تنها درخواست‌های در انتظار بررسی اولیه توسط مشتری قابل لغو هستند' },
    };
  }

  const nextTimeline: ReturnTimelineEvent[] = [
    ...existing.timeline,
    {
      status: 'cancelled',
      warrantyStatus: existing.warrantyStatus,
      note: 'درخواست توسط مشتری لغو شد',
      actorName: options.user.fullName || options.user.username,
      actorRole: options.user.role,
      timestamp: new Date().toISOString(),
    },
  ];

  const updated = returnRepo.cancelByCustomer(existing.id, options.user.id, nextTimeline);
  if (!updated) {
    return { status: 409, body: { error: 'امکان لغو این درخواست وجود ندارد' } };
  }
  return { status: 200, body: { request: updated } };
}

export function listStaffReturns(params: URLSearchParams): PaginatedResult<ReturnRequest> & {
  openCount: number;
} {
  const readNumber = (key: string): number | undefined => {
    const raw = params.get(key);
    if (!raw || !raw.trim()) return undefined;
    const val = Number(raw);
    return Number.isFinite(val) ? val : undefined;
  };
  const status = (params.get('status') || 'all') as AdminReturnsQuery['status'];
  const requestType = (params.get('requestType') || 'all') as AdminReturnsQuery['requestType'];
  const warrantyStatus = (params.get('warrantyStatus') ||
    'all') as AdminReturnsQuery['warrantyStatus'];
  const search = params.get('search') || '';

  const { returnRepo } = getServerContext();
  const result = returnRepo.listPaginatedForAdmin({
    status,
    requestType,
    warrantyStatus,
    search,
    page: readNumber('page'),
    pageSize: readNumber('pageSize'),
  });

  return {
    ...result,
    openCount: returnRepo.countOpen(),
  };
}

export async function updateStaffReturnRequest(options: {
  actor: UserProfile;
  requestId: number;
  body: unknown;
}): Promise<ServiceJsonResult<{ request?: ReturnRequest; error?: string }>> {
  if (!Number.isSafeInteger(options.requestId) || options.requestId <= 0) {
    return { status: 400, body: { error: 'شناسه درخواست نامعتبر است' } };
  }

  const raw = (options.body && typeof options.body === 'object' ? options.body : {}) as Record<
    string,
    unknown
  >;

  const { db, returnRepo, productRepo, inventoryRepo, auditRepo } = getServerContext();
  const existing = returnRepo.findById(options.requestId);
  if (!existing) {
    return { status: 404, body: { error: 'درخواست مورد نظر یافت نشد' } };
  }
  if (existing.status === 'cancelled') {
    return { status: 409, body: { error: 'درخواست لغوشده توسط مشتری قابل ویرایش نیست' } };
  }

  const nextStatus =
    typeof raw.status === 'string' && raw.status.trim()
      ? (raw.status.trim() as ReturnRequestStatus)
      : existing.status;
  if (!VALID_STAFF_STATUSES.has(nextStatus)) {
    return { status: 400, body: { error: 'وضعیت انتخاب‌شده برای درخواست نامعتبر است' } };
  }

  if (!canTransitionReturnStatus(existing.status, nextStatus)) {
    return {
      status: 409,
      body: {
        error: isTerminalReturnStatus(existing.status)
          ? 'پرونده در وضعیت نهایی قرار دارد و تغییر وضعیت به مراحل قبلی مجاز نیست'
          : `انتقال وضعیت از ${existing.status} به ${nextStatus} در گردش کار مجاز نیست`,
      },
    };
  }

  const nextWarrantyStatus =
    typeof raw.warrantyStatus === 'string' && raw.warrantyStatus.trim()
      ? (raw.warrantyStatus.trim() as WarrantyCoverageStatus)
      : existing.warrantyStatus;
  if (!VALID_WARRANTY_STATUSES.has(nextWarrantyStatus)) {
    return { status: 400, body: { error: 'وضعیت پوشش گارانتی نامعتبر است' } };
  }

  const inspectionNotes =
    typeof raw.inspectionNotes === 'string'
      ? raw.inspectionNotes.trim().slice(0, 1000)
      : existing.inspectionNotes;

  const maxRefund = existing.quantity * existing.unitPrice;
  let refundAmount = existing.refundAmount;
  if (raw.refundAmount !== undefined && raw.refundAmount !== null && raw.refundAmount !== '') {
    const parsedRefund = Number(raw.refundAmount);
    if (!Number.isFinite(parsedRefund) || parsedRefund < 0 || parsedRefund > maxRefund) {
      return {
        status: 400,
        body: {
          error: `مبلغ استرداد باید بین ۰ تا ${maxRefund.toLocaleString('en-US')} تومان باشد`,
        },
      };
    }
    if (
      existing.refundStatus === 'completed' &&
      Math.round(parsedRefund) !== existing.refundAmount
    ) {
      return {
        status: 409,
        body: { error: 'پس از تسویه نهایی وجه، مبلغ استرداد قابل تغییر نیست' },
      };
    }
    refundAmount = Math.round(parsedRefund);
  } else if (nextStatus === 'refunded' && refundAmount === 0) {
    refundAmount = maxRefund;
  }

  let refundStatus: ReturnRefundStatus = existing.refundStatus;
  let refundReference = existing.refundReference;
  let refundedAt: string | null = existing.refundedAt;

  if (nextStatus === 'refunded' && existing.refundStatus !== 'completed') {
    const payout = await processReturnRefundPayout({
      requestNumber: existing.requestNumber,
      orderNumber: existing.orderNumber,
      userId: existing.userId,
      amount: refundAmount,
      customerPhone: existing.customerPhone,
    });
    if (payout.refundStatus === 'failed') {
      return {
        status: 502,
        body: { error: payout.error || 'خطا در اتصال به درگاه تسویه استرداد وجه' },
      };
    }
    refundStatus = payout.refundStatus;
    refundReference = payout.refundReference;
    refundedAt = payout.refundedAt;
  }

  const restock = raw.restock === true;
  const noteInput =
    typeof raw.timelineNote === 'string' && raw.timelineNote.trim()
      ? raw.timelineNote.trim().slice(0, 300)
      : '';
  const payoutNote =
    refundStatus === 'completed' && refundReference && !existing.refundReference
      ? ` · کد پیگیری تسویه: ${refundReference}`
      : '';
  const eventNote =
    (noteInput ||
      inspectionNotes ||
      `به‌روزرسانی پرونده توسط ${options.actor.fullName || options.actor.username}`) + payoutNote;

  const nextTimeline: ReturnTimelineEvent[] = [
    ...existing.timeline,
    {
      status: nextStatus,
      warrantyStatus: nextWarrantyStatus,
      note: eventNote,
      actorName: options.actor.fullName || options.actor.username,
      actorRole: options.actor.role,
      timestamp: new Date().toISOString(),
    },
  ];

  let didRestock = false;
  const updated = withTransaction(db, () => {
    const canRestockStatus = nextStatus === 'refunded' || nextStatus === 'resolved';
    if (restock && canRestockStatus && !existing.isRestocked) {
      const claimed = returnRepo.markRestockedIfUnset(existing.id);
      if (claimed) {
        const product = productRepo.findById(existing.productId);
        if (product) {
          const nextStock = product.stock + existing.quantity;
          productRepo.updateInventoryFields(product.id, nextStock);
          inventoryRepo.recordLog({
            productId: product.id,
            actorId: options.actor.id,
            previousStock: product.stock,
            newStock: nextStock,
            reason: `بازگشت کالا به انبار بابت مرجوعی ${existing.requestNumber}`,
          });
          didRestock = true;
        }
      }
    }

    const saved = returnRepo.updateByStaff(existing.id, {
      status: nextStatus,
      warrantyStatus: nextWarrantyStatus,
      inspectionNotes,
      refundAmount,
      refundStatus,
      refundReference,
      refundedAt,
      timeline: nextTimeline,
    });

    if (saved) {
      auditRepo.record({
        actorId: options.actor.id,
        actorName: options.actor.fullName || options.actor.username,
        actorUsername: options.actor.username,
        action: 'update_return_request',
        entityType: 'return',
        entityId: saved.id,
        summary: `به‌روزرسانی ${saved.requestNumber}: وضعیت ${nextStatus} · گارانتی ${nextWarrantyStatus}${didRestock ? ' · بازگشت به انبار' : ''}${refundReference && !existing.refundReference ? ` · تسویه ${refundReference}` : ''}`,
      });
    }

    return saved;
  });

  if (!updated) {
    return { status: 404, body: { error: 'درخواست مورد نظر یافت نشد' } };
  }

  if (didRestock) {
    invalidateStoreCache();
    revalidateStorefrontCache();
  }

  return { status: 200, body: { request: updated } };
}

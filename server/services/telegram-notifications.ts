import type { DatabaseSync } from 'node:sqlite';
import { getPublicOrigin } from '../config/env';
import type {
  ContactMessage,
  Coupon,
  FlashCampaign,
  Order,
  OrderStatus,
  Product,
  ReturnRequest,
  Review,
  SupportTicket,
  UserProfile,
  UserRole,
} from '../../src/shared/types';
import { escapeTelegramHtml, type TelegramEventKey } from '../../src/shared/telegram';
import {
  getEffectiveTelegramConfig,
  recordTelegramDeliveryLog,
  sendTelegramMessage,
  type TelegramInlineKeyboardMarkup,
} from './telegram-transport';
import { findSubscribersForTelegramEvent } from './telegram-subscribers';

const ORDER_STATUS_FA: Record<OrderStatus, string> = {
  pending: 'در انتظار تایید',
  processing: 'در حال آماده‌سازی',
  packed: 'بسته‌بندی شده',
  shipped: 'ارسال شده',
  delivered: 'تحویل شده',
  cancelled: 'لغو شده',
};

const PAYMENT_METHOD_FA: Record<string, string> = {
  online: 'پرداخت آنلاین',
  cod: 'پرداخت در محل',
  in_person: 'پرداخت حضوری',
};

const ROLE_FA: Record<UserRole, string> = {
  admin: 'مدیر سیستم',
  warehouse_keeper: 'انباردار',
  customer: 'مشتری',
};

function formatToman(amount: number): string {
  return `${Math.round(amount).toLocaleString('fa-IR')} تومان`;
}

function formatTehranDateTime(iso = new Date().toISOString()): string {
  try {
    return new Intl.DateTimeFormat('fa-IR', {
      timeZone: 'Asia/Tehran',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function getTehranDateAndTime(now = new Date()): {
  dateKey: string;
  hour: number;
  minute: number;
} {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Tehran',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const get = (type: string) => parts.find((p) => p.type === type)?.value || '00';
    return {
      dateKey: `${get('year')}-${get('month')}-${get('day')}`,
      hour: Number(get('hour')),
      minute: Number(get('minute')),
    };
  } catch {
    return {
      dateKey: now.toISOString().slice(0, 10),
      hour: now.getUTCHours(),
      minute: now.getUTCMinutes(),
    };
  }
}

function runFireAndForget(task: () => Promise<void>): void {
  void task().catch((err) => {
    console.error('[telegram-notify] background task failed:', err);
  });
}

async function broadcastToEventSubscribers(
  db: DatabaseSync,
  eventKey: TelegramEventKey,
  params: {
    text: string;
    summary: string;
    replyMarkup?: TelegramInlineKeyboardMarkup;
    userId?: number;
  }
): Promise<number> {
  const cfg = getEffectiveTelegramConfig(db);
  if (!cfg.enabled || !cfg.botToken) return 0;

  const recipients = findSubscribersForTelegramEvent(db, eventKey, {
    userId: params.userId,
  });
  if (recipients.length === 0) return 0;

  let sentCount = 0;
  for (const sub of recipients) {
    const res = await sendTelegramMessage(db, {
      chatId: sub.chatId,
      text: params.text,
      replyMarkup: params.replyMarkup,
      eventType: eventKey,
      summary: params.summary,
    });
    if (res.ok) sentCount += 1;
  }
  return sentCount;
}

export function buildOrderActionKeyboard(order: Order): TelegramInlineKeyboardMarkup | undefined {
  if (order.status === 'cancelled' || order.status === 'delivered') return undefined;
  const row1: TelegramInlineKeyboardMarkup['inline_keyboard'][number] = [];
  if (order.status === 'pending') {
    row1.push({ text: '⚙️ در حال آماده‌سازی', callback_data: `ord:status:processing:${order.id}` });
  }
  if (order.status === 'pending' || order.status === 'processing') {
    row1.push({ text: '📦 بسته‌بندی شد', callback_data: `ord:status:packed:${order.id}` });
  }
  const row2: TelegramInlineKeyboardMarkup['inline_keyboard'][number] = [];
  if (order.status !== 'shipped') {
    row2.push({ text: '🚚 ارسال و ثبت کد رهگیری', callback_data: `ord:ship_prompt:${order.id}` });
  } else {
    row2.push({ text: '✅ تحویل داده شد', callback_data: `ord:status:delivered:${order.id}` });
  }
  const keyboard = [row1, row2].filter((r) => r.length > 0);
  return keyboard.length > 0 ? { inline_keyboard: keyboard } : undefined;
}

export function notifyTelegramOrderCreated(db: DatabaseSync, order: Order): void {
  runFireAndForget(async () => {
    const itemLines = order.items
      .slice(0, 6)
      .map(
        (item) =>
          `• ${escapeTelegramHtml(item.productTitle)} × ${item.quantity} (${formatToman(item.unitPrice)})`
      )
      .join('\n');
    const moreCount = order.items.length > 6 ? `\n... و ${order.items.length - 6} کالای دیگر` : '';

    const text = [
      '🛒 <b>سفارش جدید ثبت شد</b>',
      `شماره سفارش: <code>${escapeTelegramHtml(order.orderNumber)}</code>`,
      `مشتری: ${escapeTelegramHtml(order.customerName)} (${escapeTelegramHtml(order.customerPhone)})`,
      `شهر و تحویل: ${escapeTelegramHtml(order.shippingCity)} · ${order.deliveryMethod === 'in_person' ? 'تحویل حضوری' : 'ارسال پستی/پیک'}`,
      `پرداخت: ${PAYMENT_METHOD_FA[order.paymentMethod] || order.paymentMethod}`,
      `مبلغ کل: <b>${formatToman(order.totalAmount)}</b>`,
      '',
      '<b>اقلام سفارش:</b>',
      `${itemLines}${moreCount}`,
      order.notes ? `\nیادداشت مشتری: ${escapeTelegramHtml(order.notes)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'order_created', {
      text,
      summary: `سفارش جدید ${order.orderNumber} (${formatToman(order.totalAmount)})`,
      replyMarkup: buildOrderActionKeyboard(order),
    });
  });
}

export function notifyTelegramOrderStatusChanged(
  db: DatabaseSync,
  options: {
    order: Order;
    previousStatus: OrderStatus;
    previousTrackingCode?: string | null;
    actorName?: string;
  }
): void {
  const { order, previousStatus, previousTrackingCode, actorName } = options;
  const statusChanged = order.status !== previousStatus;
  const trackingChanged = (order.trackingCode || '') !== (previousTrackingCode || '');
  if (!statusChanged && !trackingChanged) return;

  runFireAndForget(async () => {
    const statusLabel = ORDER_STATUS_FA[order.status] || order.status;
    const prevLabel = ORDER_STATUS_FA[previousStatus] || previousStatus;

    const staffText = [
      '📦 <b>به‌روزرسانی وضعیت سفارش</b>',
      `شماره سفارش: <code>${escapeTelegramHtml(order.orderNumber)}</code>`,
      statusChanged
        ? `تغییر وضعیت: ${escapeTelegramHtml(prevLabel)} ← <b>${escapeTelegramHtml(statusLabel)}</b>`
        : `وضعیت فعلی: <b>${escapeTelegramHtml(statusLabel)}</b>`,
      order.trackingCode ? `کد رهگیری: <code>${escapeTelegramHtml(order.trackingCode)}</code>` : '',
      actorName ? `توسط: ${escapeTelegramHtml(actorName)}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'order_status_changed', {
      text: staffText,
      summary: `تغییر وضعیت سفارش ${order.orderNumber} به ${statusLabel}`,
      replyMarkup: buildOrderActionKeyboard(order),
    });

    const customerText = [
      '📬 <b>به‌روزرسانی سفارش شما در فروشگاه آواتک</b>',
      `شماره سفارش: <code>${escapeTelegramHtml(order.orderNumber)}</code>`,
      `وضعیت جدید: <b>${escapeTelegramHtml(statusLabel)}</b>`,
      order.trackingCode
        ? `کد رهگیری مرسوله: <code>${escapeTelegramHtml(order.trackingCode)}</code>`
        : '',
      `مبلغ کل: ${formatToman(order.totalAmount)}`,
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'my_order_updates', {
      userId: order.userId,
      text: customerText,
      summary: `اعلان وضعیت سفارش ${order.orderNumber} برای مشتری`,
    });
  });
}

export function notifyTelegramSensitiveLogin(
  db: DatabaseSync,
  options: {
    user: UserProfile;
    clientIp: string;
    userAgent?: string;
  }
): void {
  if (options.user.role === 'customer') return;

  runFireAndForget(async () => {
    const text = [
      '🔐 <b>ورود به حساب مدیریتی / انبار</b>',
      `کاربر: <b>${escapeTelegramHtml(options.user.fullName)}</b> (<code>${escapeTelegramHtml(options.user.username)}</code>)`,
      `نقش: ${ROLE_FA[options.user.role] || options.user.role}`,
      `زمان (تهران): ${formatTehranDateTime()}`,
      `IP: <code>${escapeTelegramHtml(options.clientIp || 'نامشخص')}</code>`,
      options.userAgent
        ? `دستگاه/مرورگر: <code>${escapeTelegramHtml(options.userAgent.slice(0, 140))}</code>`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'sensitive_login', {
      text,
      summary: `ورود ${options.user.username} (${options.user.role})`,
    });
  });
}

export function notifyTelegramSuspiciousLogin(
  db: DatabaseSync,
  options: {
    identifier: string;
    clientIp: string;
    userAgent?: string;
    reason: string;
    targetRole?: UserRole;
  }
): void {
  runFireAndForget(async () => {
    const text = [
      '🚨 <b>هشدار تلاش ناموفق مشکوک برای ورود</b>',
      `شناسه واردشده: <code>${escapeTelegramHtml(options.identifier.slice(0, 80))}</code>`,
      options.targetRole
        ? `نقش حساب هدف: ${ROLE_FA[options.targetRole] || options.targetRole}`
        : '',
      `دلیل: ${escapeTelegramHtml(options.reason)}`,
      `زمان (تهران): ${formatTehranDateTime()}`,
      `IP: <code>${escapeTelegramHtml(options.clientIp || 'نامشخص')}</code>`,
      options.userAgent
        ? `دستگاه/مرورگر: <code>${escapeTelegramHtml(options.userAgent.slice(0, 140))}</code>`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'suspicious_login', {
      text,
      summary: `تلاش مشکوک ورود برای ${options.identifier.slice(0, 40)}`,
    });
  });
}

export function notifyTelegramDangerousChange(
  db: DatabaseSync,
  options: {
    actor: UserProfile;
    actionTitle: string;
    summary: string;
  }
): void {
  runFireAndForget(async () => {
    const text = [
      `⚠️ <b>${escapeTelegramHtml(options.actionTitle)}</b>`,
      `شرح تغییر: ${escapeTelegramHtml(options.summary)}`,
      `انجام‌دهنده: ${escapeTelegramHtml(options.actor.fullName)} (<code>${escapeTelegramHtml(options.actor.username)}</code>)`,
      `زمان (تهران): ${formatTehranDateTime()}`,
    ].join('\n');

    await broadcastToEventSubscribers(db, 'dangerous_changes', {
      text,
      summary: options.summary,
    });
  });
}

export function notifyTelegramLowStock(
  db: DatabaseSync,
  options: { product: Product; previousStock?: number }
): void {
  const { product, previousStock } = options;
  const crossedOutOfStock =
    product.stock <= 0 && (previousStock === undefined || previousStock > 0);
  const crossedLowThreshold =
    product.stock > 0 &&
    product.stock <= product.lowStockThreshold &&
    (previousStock === undefined || previousStock > product.lowStockThreshold);

  if (!crossedOutOfStock && !crossedLowThreshold) return;

  runFireAndForget(async () => {
    const origin = getPublicOrigin();
    const text = [
      crossedOutOfStock
        ? '❗ <b>اتمام موجودی کالا در انبار</b>'
        : '📉 <b>هشدار کاهش موجودی کالا</b>',
      `محصول: <b>${escapeTelegramHtml(product.title)}</b>`,
      `کد کالا (SKU): <code>${escapeTelegramHtml(product.sku)}</code>`,
      `موجودی فعلی: <b>${product.stock}</b> عدد (آستانه هشدار: ${product.lowStockThreshold})`,
      `محل در انبار: <code>${escapeTelegramHtml(product.warehouseLocation)}</code>`,
      `لینک: ${origin}/product/${encodeURIComponent(product.slug)}`,
    ].join('\n');

    await broadcastToEventSubscribers(db, 'low_stock', {
      text,
      summary: `موجودی ${product.sku}: ${product.stock}`,
    });
  });
}

export function notifyTelegramReturnRequestCreated(db: DatabaseSync, req: ReturnRequest): void {
  runFireAndForget(async () => {
    const text = [
      '↩️ <b>ثبت درخواست مرجوعی / گارانتی جدید</b>',
      `شماره پرونده: <code>${escapeTelegramHtml(req.requestNumber)}</code>`,
      `نوع درخواست: ${req.requestType === 'warranty' ? 'خدمات گارانتی' : 'مرجوعی کالا'}`,
      `شماره سفارش: <code>${escapeTelegramHtml(req.orderNumber)}</code>`,
      `کالا: ${escapeTelegramHtml(req.productTitle)} × ${req.quantity}`,
      req.customerName ? `مشتری: ${escapeTelegramHtml(req.customerName)}` : '',
      `شرح مشکل: ${escapeTelegramHtml(req.issueDescription.slice(0, 350))}`,
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'return_request', {
      text,
      summary: `درخواست مرجوعی/گارانتی ${req.requestNumber}`,
    });
  });
}

export function notifyTelegramSupplierSync(
  db: DatabaseSync,
  options: {
    supplierName: string;
    status: 'success' | 'partial' | 'failed';
    discoveredCount: number;
    updatedCount: number;
    pendingCount: number;
    errorCount: number;
    errorMessage?: string;
  }
): void {
  runFireAndForget(async () => {
    const badge =
      options.status === 'failed'
        ? '❌ <b>خطا در همگام‌سازی تأمین‌کننده</b>'
        : options.status === 'partial'
          ? '⚠️ <b>همگام‌سازی تأمین‌کننده با خطای جزئی</b>'
          : '🔄 <b>گزارش همگام‌سازی تأمین‌کننده</b>';

    const text = [
      badge,
      `منبع: <b>${escapeTelegramHtml(options.supplierName)}</b>`,
      `کالاهای شناسایی‌شده: ${options.discoveredCount}`,
      `به‌روزرسانی قیمت/موجودی یا انتشار خودکار: ${options.updatedCount}`,
      `در انتظار بررسی مدیر: ${options.pendingCount}`,
      options.errorCount > 0 ? `تعداد خطا: ${options.errorCount}` : '',
      options.errorMessage
        ? `متن خطا: <code>${escapeTelegramHtml(options.errorMessage.slice(0, 350))}</code>`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'supplier_sync', {
      text,
      summary: `همگام‌سازی ${options.supplierName} (${options.status})`,
    });
  });
}

export function notifyTelegramReviewPending(
  db: DatabaseSync,
  options: {
    review: Review;
    productTitle: string;
  }
): void {
  const { review, productTitle } = options;
  runFireAndForget(async () => {
    const text = [
      '💬 <b>دیدگاه جدید در انتظار تایید</b>',
      `محصول: <b>${escapeTelegramHtml(productTitle)}</b>`,
      `نویسنده: ${escapeTelegramHtml(review.authorName)}`,
      `امتیاز: ${review.rating} از ۵`,
      review.title ? `عنوان: ${escapeTelegramHtml(review.title)}` : '',
      `متن دیدگاه:\n${escapeTelegramHtml(review.comment.slice(0, 800))}`,
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'review_submitted', {
      text,
      summary: `دیدگاه #${review.id} برای ${productTitle}`,
      replyMarkup: {
        inline_keyboard: [
          [
            { text: '✅ تایید و انتشار در سایت', callback_data: `rev:approve:${review.id}` },
            { text: '❌ رد دیدگاه', callback_data: `rev:reject:${review.id}` },
          ],
        ],
      },
    });
  });
}

export function notifyTelegramSupportTicket(
  db: DatabaseSync,
  options: { ticket: SupportTicket; user?: UserProfile }
): void {
  const { ticket, user } = options;
  runFireAndForget(async () => {
    const text = [
      '🎫 <b>تیکت پشتیبانی جدید ثبت شد</b>',
      `شناسه تیکت: <code>#${ticket.id}</code>`,
      `کاربر: ${escapeTelegramHtml(user?.fullName || ticket.userFullName)} (<code>${escapeTelegramHtml(user?.username || ticket.username)}</code>)`,
      `موضوع: <b>${escapeTelegramHtml(ticket.subject)}</b>`,
      `پیام:\n${escapeTelegramHtml(ticket.message.slice(0, 1000))}`,
    ].join('\n');

    await broadcastToEventSubscribers(db, 'support_ticket', {
      text,
      summary: `تیکت پشتیبانی #${ticket.id}`,
      replyMarkup: {
        inline_keyboard: [
          [{ text: '✍️ پاسخ مستقیم از داخل تلگرام', callback_data: `sup:reply:${ticket.id}` }],
        ],
      },
    });
  });
}

export function notifyTelegramContactMessage(db: DatabaseSync, msg: ContactMessage): void {
  runFireAndForget(async () => {
    const text = [
      '📩 <b>پیام جدید از فرم تماس با ما</b>',
      `فرستنده: ${escapeTelegramHtml(msg.name)}`,
      `ایمیل: <code>${escapeTelegramHtml(msg.email)}</code>`,
      msg.phone ? `تلفن: <code>${escapeTelegramHtml(msg.phone)}</code>` : '',
      `موضوع: <b>${escapeTelegramHtml(msg.subject)}</b>`,
      `متن پیام:\n${escapeTelegramHtml(msg.message.slice(0, 1000))}`,
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'support_ticket', {
      text,
      summary: `پیام تماس با ما: ${msg.subject}`,
    });
  });
}

export function notifyTelegramRestockedToUsers(
  db: DatabaseSync,
  options: { product: Product; userIds: number[] }
): void {
  if (!options.userIds.length) return;
  const { product, userIds } = options;
  runFireAndForget(async () => {
    const origin = getPublicOrigin();
    const effectivePrice = product.discountPrice ?? product.price;
    const text = [
      '🔔 <b>کالای مورد انتظار شما موجود شد!</b>',
      `محصول: <b>${escapeTelegramHtml(product.title)}</b>`,
      `موجودی فعلی: ${product.stock} عدد`,
      `قیمت: <b>${formatToman(effectivePrice)}</b>`,
      `خرید سریع: ${origin}/product/${encodeURIComponent(product.slug)}`,
    ].join('\n');

    for (const userId of userIds) {
      await broadcastToEventSubscribers(db, 'my_stock_alerts', {
        userId,
        text,
        summary: `اطلاع موجودی ${product.sku} برای کاربر #${userId}`,
      });
    }
  });
}

export function notifyTelegramChannelCampaign(
  db: DatabaseSync,
  campaign: FlashCampaign,
  products: Array<{ title: string; slug: string; price: number; flashPrice: number }>
): void {
  runFireAndForget(async () => {
    const cfg = getEffectiveTelegramConfig(db);
    if (!cfg.enabled || !cfg.botToken || !cfg.storeChannelId || !cfg.channelAutoPostCampaigns) {
      return;
    }

    const origin = getPublicOrigin();
    const lines = products.slice(0, 8).map((item) => {
      const pct =
        item.price > 0
          ? Math.max(1, Math.round(((item.price - item.flashPrice) / item.price) * 100))
          : 0;
      return [
        `🔸 <b>${escapeTelegramHtml(item.title)}</b>`,
        `   قیمت قبلی: <s>${formatToman(item.price)}</s>`,
        `   🔥 قیمت ویژه: <b>${formatToman(item.flashPrice)}</b> (${pct}٪ تخفیف)`,
        `   🔗 ${origin}/product/${encodeURIComponent(item.slug)}`,
      ].join('\n');
    });

    const text = [
      `🔥 <b>جشنواره تخفیف ویژه: ${escapeTelegramHtml(campaign.title)}</b>`,
      campaign.description ? escapeTelegramHtml(campaign.description) : '',
      `⏳ مهلت استفاده تا: ${formatTehranDateTime(campaign.endsAt)}`,
      '',
      ...lines,
      '',
      `🛍 مشاهده همه پیشنهادهای شگفت‌انگیز:\n${origin}/deals`,
    ]
      .filter(Boolean)
      .join('\n');

    await sendTelegramMessage(db, {
      chatId: cfg.storeChannelId,
      text,
      eventType: 'channel_campaign',
      summary: `انتشار جشنواره ${campaign.title} در کانال`,
    });
  });
}

export function notifyTelegramChannelCoupon(db: DatabaseSync, coupon: Coupon): void {
  runFireAndForget(async () => {
    const cfg = getEffectiveTelegramConfig(db);
    if (!cfg.enabled || !cfg.botToken || !cfg.storeChannelId || !cfg.channelAutoPostCoupons) {
      return;
    }

    const origin = getPublicOrigin();
    const discountLabel =
      coupon.discountType === 'percent'
        ? `${coupon.discountValue}٪ تخفیف`
        : `${formatToman(coupon.discountValue)} تخفیف`;

    const text = [
      '🎁 <b>کد تخفیف جدید فروشگاه آواتک منتشر شد!</b>',
      `کد تخفیف: <code>${escapeTelegramHtml(coupon.code)}</code>`,
      `مقدار تخفیف: <b>${discountLabel}</b>`,
      coupon.minOrderAmount > 0 ? `حداقل مبلغ سبد خرید: ${formatToman(coupon.minOrderAmount)}` : '',
      coupon.maxDiscountAmount ? `سقف تخفیف: ${formatToman(coupon.maxDiscountAmount)}` : '',
      coupon.expiresAt ? `⏳ اعتبار تا: ${formatTehranDateTime(coupon.expiresAt)}` : '',
      '',
      `🛒 خرید از فروشگاه:\n${origin}/shop`,
    ]
      .filter(Boolean)
      .join('\n');

    await sendTelegramMessage(db, {
      chatId: cfg.storeChannelId,
      text,
      eventType: 'channel_coupon',
      summary: `انتشار کد تخفیف ${coupon.code} در کانال`,
    });
  });
}

export function buildDailySummaryText(db: DatabaseSync): string {
  const { dateKey } = getTehranDateAndTime();
  // Window covering recent 24h & current Tehran day prefix match
  const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();

  const salesRow = db
    .prepare(
      `SELECT
         COUNT(*) AS ordersCount,
         COALESCE(SUM(CASE WHEN status != 'cancelled' THEN total_amount ELSE 0 END), 0) AS revenue
       FROM orders
       WHERE created_at >= ?`
    )
    .get(sinceIso) as { ordersCount: number; revenue: number };

  const openOrdersRow = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM orders WHERE status IN ('pending', 'processing', 'packed')"
    )
    .get() as { cnt: number };

  const openReturnsRow = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM return_requests WHERE status NOT IN ('refunded', 'resolved', 'rejected', 'cancelled')"
    )
    .get() as { cnt: number };

  const lowStockItems = db
    .prepare(
      `SELECT title, sku, stock, low_stock_threshold
       FROM products
       WHERE is_active = 1 AND stock <= low_stock_threshold
       ORDER BY stock ASC, id ASC
       LIMIT 8`
    )
    .all() as Array<{ title: string; sku: string; stock: number; low_stock_threshold: number }>;

  const lowLines =
    lowStockItems.length > 0
      ? lowStockItems
          .map(
            (item) =>
              `• ${escapeTelegramHtml(item.title)} (<code>${escapeTelegramHtml(item.sku)}</code>): ${item.stock} عدد`
          )
          .join('\n')
      : 'همه کالاهای فعال در وضعیت موجودی مطلوب هستند.';

  return [
    `📊 <b>گزارش خلاصه فروشگاه (${dateKey})</b>`,
    `سفارش‌های ۲۴ ساعت اخیر: <b>${salesRow.ordersCount}</b> سفارش`,
    `فروش ۲۴ ساعت اخیر: <b>${formatToman(salesRow.revenue)}</b>`,
    `سفارش‌های باز (در انتظار ارسال): <b>${openOrdersRow.cnt}</b>`,
    `پرونده‌های باز مرجوعی/گارانتی: <b>${openReturnsRow.cnt}</b>`,
    '',
    '<b>کالاهای رو به اتمام یا ناموجود:</b>',
    lowLines,
  ].join('\n');
}

export async function runNightlyTelegramReport(
  db: DatabaseSync,
  options: { force?: boolean } = {}
): Promise<{ sent: number; skippedReason?: string; dateKey: string }> {
  const cfg = getEffectiveTelegramConfig(db);
  const { dateKey, hour, minute } = getTehranDateAndTime();

  if (!cfg.enabled || !cfg.botToken) {
    return { sent: 0, skippedReason: 'ربات تلگرام غیرفعال است یا توکن ندارد.', dateKey };
  }

  if (!options.force) {
    if (cfg.lastNightlyReportDate === dateKey) {
      return { sent: 0, skippedReason: 'گزارش امشب قبلاً ارسال شده است.', dateKey };
    }
    const nowMinutes = hour * 60 + minute;
    const targetMinutes = cfg.nightlyReportHour * 60 + cfg.nightlyReportMinute;
    if (nowMinutes < targetMinutes) {
      return { sent: 0, skippedReason: 'هنوز به ساعت تنظیم‌شده گزارش شبانه نرسیده است.', dateKey };
    }
  }

  const text = buildDailySummaryText(db);
  const sent = await broadcastToEventSubscribers(db, 'nightly_summary', {
    text,
    summary: `گزارش شبانه ${dateKey}`,
  });

  if (sent > 0) {
    db.prepare(
      'UPDATE telegram_config SET last_nightly_report_date = ?, updated_at = ? WHERE id = 1'
    ).run(dateKey, new Date().toISOString());
  } else if (!options.force) {
    recordTelegramDeliveryLog(db, {
      eventType: 'nightly_summary',
      chatId: '-',
      status: 'skipped',
      summary: `گزارش شبانه ${dateKey}`,
      errorMessage: 'هیچ گیرنده فعالی برای گزارش شبانه یافت نشد.',
    });
  }

  return { sent, dateKey };
}

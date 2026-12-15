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
  formatFaNumber,
  formatTehranDateOnly,
  formatTehranDateTime,
  formatToman,
  formatUserAgentSummary,
  getStockBadgeInfo,
  ORDER_STATUS_EMOJI,
  ORDER_STATUS_FA,
  PAYMENT_METHOD_FA,
  renderRatingStars,
  ROLE_FA,
  TG_DIVIDER,
} from './telegram-formatters';
import {
  getEffectiveTelegramConfig,
  recordTelegramDeliveryLog,
  sendTelegramMessage,
  type TelegramInlineKeyboardMarkup,
} from './telegram-transport';
import { findSubscribersForTelegramEvent } from './telegram-subscribers';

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
          `• <b>${escapeTelegramHtml(item.productTitle)}</b>\n   تعداد: <b>${formatFaNumber(item.quantity)} عدد</b> · فی ${formatToman(item.unitPrice)} · جمع <b>${formatToman(item.unitPrice * item.quantity)}</b>`
      )
      .join('\n');
    const moreCount =
      order.items.length > 6
        ? `\n• <i>و ${formatFaNumber(order.items.length - 6)} قلم کالای دیگر...</i>`
        : '';

    const lines = [
      '🛒 <b>سفارش جدید ثبت شد</b>',
      TG_DIVIDER,
      `🧾 <b>شماره سفارش:</b> <code>${escapeTelegramHtml(order.orderNumber)}</code>`,
      `👤 <b>مشتری:</b> ${escapeTelegramHtml(order.customerName)} (<code>${escapeTelegramHtml(order.customerPhone)}</code>)`,
      `📍 <b>مقصد و ارسال:</b> ${escapeTelegramHtml(order.shippingCity)} · ${order.deliveryMethod === 'in_person' ? 'تحویل حضوری' : 'ارسال پستی / پیک'}`,
      `💳 <b>روش پرداخت:</b> ${PAYMENT_METHOD_FA[order.paymentMethod] || order.paymentMethod}`,
      `💰 <b>مبلغ کل سفارش:</b> <b>${formatToman(order.totalAmount)}</b>`,
      '',
      `📦 <b>اقلام سفارش (${formatFaNumber(order.items.length)} ردیف):</b>`,
      `${itemLines}${moreCount}`,
    ];

    if (order.notes) {
      lines.push(
        '',
        `📝 <b>یادداشت مشتری:</b>\n<blockquote>${escapeTelegramHtml(order.notes)}</blockquote>`
      );
    }

    lines.push(TG_DIVIDER, `🕒 <b>زمان ثبت:</b> ${formatTehranDateTime(order.createdAt)}`);

    await broadcastToEventSubscribers(db, 'order_created', {
      text: lines.join('\n'),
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
    const statusEmoji = ORDER_STATUS_EMOJI[order.status] || '📦';
    const prevLabel = ORDER_STATUS_FA[previousStatus] || previousStatus;

    const staffLines = [
      `${statusEmoji} <b>به‌روزرسانی وضعیت سفارش</b>`,
      TG_DIVIDER,
      `🧾 <b>شماره سفارش:</b> <code>${escapeTelegramHtml(order.orderNumber)}</code>`,
      `👤 <b>مشتری:</b> ${escapeTelegramHtml(order.customerName)} · ${escapeTelegramHtml(order.shippingCity)}`,
      statusChanged
        ? `🔄 <b>تغییر وضعیت:</b> ${escapeTelegramHtml(prevLabel)} ⬅️ <b>${statusEmoji} ${escapeTelegramHtml(statusLabel)}</b>`
        : `📌 <b>وضعیت فعلی:</b> <b>${statusEmoji} ${escapeTelegramHtml(statusLabel)}</b>`,
      order.trackingCode
        ? `🚚 <b>کد رهگیری مرسوله:</b> <code>${escapeTelegramHtml(order.trackingCode)}</code>`
        : '',
      `💰 <b>مبلغ سفارش:</b> ${formatToman(order.totalAmount)}`,
      TG_DIVIDER,
      actorName ? `👨‍💼 <b>توسط:</b> ${escapeTelegramHtml(actorName)}` : '',
      `🕒 <b>زمان:</b> ${formatTehranDateTime()}`,
    ].filter(Boolean);

    await broadcastToEventSubscribers(db, 'order_status_changed', {
      text: staffLines.join('\n'),
      summary: `تغییر وضعیت سفارش ${order.orderNumber} به ${statusLabel}`,
      replyMarkup: buildOrderActionKeyboard(order),
    });

    const origin = getPublicOrigin();
    const customerLines = [
      `📬 <b>به‌روزرسانی سفارش شما در فروشگاه آواتک</b>`,
      TG_DIVIDER,
      `🧾 <b>شماره سفارش:</b> <code>${escapeTelegramHtml(order.orderNumber)}</code>`,
      `${statusEmoji} <b>وضعیت جدید:</b> <b>${escapeTelegramHtml(statusLabel)}</b>`,
      order.trackingCode
        ? `🚚 <b>کد رهگیری مرسوله:</b> <code>${escapeTelegramHtml(order.trackingCode)}</code>`
        : '',
      `💰 <b>مبلغ کل:</b> ${formatToman(order.totalAmount)}`,
      TG_DIVIDER,
      `🔗 مشاهده جزئیات: ${origin}/profile`,
    ].filter(Boolean);

    await broadcastToEventSubscribers(db, 'my_order_updates', {
      userId: order.userId,
      text: customerLines.join('\n'),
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
    const deviceSummary = formatUserAgentSummary(options.userAgent);
    const text = [
      '🔐 <b>ورود به حساب مدیریتی / انبار</b>',
      TG_DIVIDER,
      `👤 <b>کاربر:</b> <b>${escapeTelegramHtml(options.user.fullName)}</b> (<code>${escapeTelegramHtml(options.user.username)}</code>)`,
      `🛡 <b>نقش:</b> ${ROLE_FA[options.user.role] || options.user.role}`,
      `📱 <b>دستگاه / مرورگر:</b> ${escapeTelegramHtml(deviceSummary)}`,
      `🌐 <b>آی‌پی (IP):</b> <code>${escapeTelegramHtml(options.clientIp || 'نامشخص')}</code>`,
      TG_DIVIDER,
      `🕒 <b>زمان (تهران):</b> ${formatTehranDateTime()}`,
    ].join('\n');

    await broadcastToEventSubscribers(db, 'sensitive_login', {
      text,
      summary: `ورود ${options.user.username} (${ROLE_FA[options.user.role] || options.user.role})`,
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
    const deviceSummary = formatUserAgentSummary(options.userAgent);
    const text = [
      '🚨 <b>هشدار امنیتی: تلاش ناموفق ورود</b>',
      TG_DIVIDER,
      `🔑 <b>شناسه واردشده:</b> <code>${escapeTelegramHtml(options.identifier.slice(0, 80))}</code>`,
      options.targetRole
        ? `🛡 <b>حساب هدف:</b> ${ROLE_FA[options.targetRole] || options.targetRole}`
        : '',
      `⚠️ <b>دلیل هشدار:</b> ${escapeTelegramHtml(options.reason)}`,
      `📱 <b>دستگاه / مرورگر:</b> ${escapeTelegramHtml(deviceSummary)}`,
      `🌐 <b>آی‌پی (IP):</b> <code>${escapeTelegramHtml(options.clientIp || 'نامشخص')}</code>`,
      TG_DIVIDER,
      `🕒 <b>زمان (تهران):</b> ${formatTehranDateTime()}`,
    ]
      .filter(Boolean)
      .join('\n');

    await broadcastToEventSubscribers(db, 'suspicious_login', {
      text,
      summary: `تلاش مشکوک ورود برای ${options.identifier.slice(0, 40)}`,
    });
  });
}

function hasLeadingEmoji(text: string): boolean {
  return /^[\u2600-\u27BF\uD83C-\uDBFF\uDC00-\uDFFF]/.test(text.trim());
}

export function notifyTelegramDangerousChange(
  db: DatabaseSync,
  options: {
    actor: UserProfile;
    actionTitle: string;
    summary: string;
    subject?: string;
    sku?: string;
    details?: string[];
    linkUrl?: string;
  }
): void {
  runFireAndForget(async () => {
    const titleHeader = hasLeadingEmoji(options.actionTitle)
      ? `<b>${escapeTelegramHtml(options.actionTitle)}</b>`
      : `⚠️ <b>${escapeTelegramHtml(options.actionTitle)}</b>`;

    const lines = [titleHeader, TG_DIVIDER];

    if (options.subject) {
      lines.push(`📦 <b>محصول / مورد:</b> <b>${escapeTelegramHtml(options.subject)}</b>`);
    }
    if (options.sku) {
      lines.push(`🏷 <b>کد کالا (SKU):</b> <code>${escapeTelegramHtml(options.sku)}</code>`);
    }

    if (options.details && options.details.length > 0) {
      lines.push('', '📝 <b>جزئیات تغییرات:</b>');
      for (const detailLine of options.details) {
        lines.push(`• ${detailLine}`);
      }
    } else {
      lines.push(`📝 <b>شرح تغییر:</b> ${escapeTelegramHtml(options.summary)}`);
    }

    lines.push(
      TG_DIVIDER,
      `👤 <b>انجام‌دهنده:</b> ${escapeTelegramHtml(options.actor.fullName)} (<code>${escapeTelegramHtml(options.actor.username)}</code>)`,
      `🕒 <b>زمان (تهران):</b> ${formatTehranDateTime()}`
    );

    if (options.linkUrl) {
      lines.push(`🔗 ${options.linkUrl}`);
    }

    await broadcastToEventSubscribers(db, 'dangerous_changes', {
      text: lines.join('\n'),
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
    const stockChangeLine =
      previousStock !== undefined
        ? `📊 <b>تغییر موجودی:</b> <b>${formatFaNumber(previousStock)}</b> ⬅️ <b>${formatFaNumber(product.stock)} عدد</b>`
        : `📊 <b>موجودی فعلی:</b> <b>${formatFaNumber(product.stock)} عدد</b>`;

    const text = [
      crossedOutOfStock
        ? '🔴 <b>هشدار فوری: اتمام موجودی کالا در انبار</b>'
        : '🟠 <b>هشدار کاهش موجودی کالا</b>',
      TG_DIVIDER,
      `📦 <b>محصول:</b> <b>${escapeTelegramHtml(product.title)}</b>`,
      `🏷 <b>کد کالا (SKU):</b> <code>${escapeTelegramHtml(product.sku)}</code>`,
      stockChangeLine,
      `⚠️ <b>آستانه هشدار:</b> ${formatFaNumber(product.lowStockThreshold)} عدد`,
      `📍 <b>محل در انبار:</b> <code>${escapeTelegramHtml(product.warehouseLocation)}</code>`,
      TG_DIVIDER,
      `🔗 ${origin}/product/${encodeURIComponent(product.slug)}`,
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
      TG_DIVIDER,
      `🗂 <b>شماره پرونده:</b> <code>${escapeTelegramHtml(req.requestNumber)}</code>`,
      `🛡 <b>نوع درخواست:</b> ${req.requestType === 'warranty' ? 'خدمات گارانتی' : 'مرجوعی کالا'}`,
      `🧾 <b>شماره سفارش:</b> <code>${escapeTelegramHtml(req.orderNumber)}</code>`,
      `📦 <b>کالا:</b> ${escapeTelegramHtml(req.productTitle)} × ${formatFaNumber(req.quantity)}`,
      req.customerName ? `👤 <b>مشتری:</b> ${escapeTelegramHtml(req.customerName)}` : '',
      '',
      `📝 <b>شرح مشکل مشتری:</b>\n<blockquote>${escapeTelegramHtml(req.issueDescription.slice(0, 350))}</blockquote>`,
      TG_DIVIDER,
      `🕒 <b>زمان ثبت:</b> ${formatTehranDateTime(req.createdAt)}`,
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
        ? '🔴 <b>خطا در همگام‌سازی تأمین‌کننده</b>'
        : options.status === 'partial'
          ? '🟠 <b>همگام‌سازی تأمین‌کننده با خطای جزئی</b>'
          : '🟢 <b>همگام‌سازی تأمین‌کننده با موفقیت انجام شد</b>';

    const lines = [
      badge,
      TG_DIVIDER,
      `🏭 <b>منبع تأمین:</b> <b>${escapeTelegramHtml(options.supplierName)}</b>`,
      `🔎 <b>کالاهای شناسایی‌شده:</b> ${formatFaNumber(options.discoveredCount)} مورد`,
      `🔄 <b>به‌روزرسانی یا انتشار خودکار:</b> ${formatFaNumber(options.updatedCount)} مورد`,
      `⏳ <b>در انتظار تایید مدیر:</b> ${formatFaNumber(options.pendingCount)} مورد`,
      options.errorCount > 0
        ? `❌ <b>تعداد خطا:</b> ${formatFaNumber(options.errorCount)} مورد`
        : '',
    ].filter(Boolean);

    if (options.errorMessage) {
      lines.push(
        '',
        `⚠️ <b>جزئیات خطا:</b>\n<blockquote>${escapeTelegramHtml(options.errorMessage.slice(0, 350))}</blockquote>`
      );
    }

    lines.push(TG_DIVIDER, `🕒 <b>زمان اجرا:</b> ${formatTehranDateTime()}`);

    await broadcastToEventSubscribers(db, 'supplier_sync', {
      text: lines.join('\n'),
      summary: `همگام‌سازی ${options.supplierName} (${options.status})`,
    });
  });
}

export function buildReviewMessageText(options: {
  review: Review;
  productTitle: string;
  moderationStamp?: string;
}): string {
  const { review, productTitle, moderationStamp } = options;
  const lines = [
    '💬 <b>دیدگاه جدید در انتظار تایید</b>',
    TG_DIVIDER,
    `📦 <b>محصول:</b> <b>${escapeTelegramHtml(productTitle)}</b>`,
    `👤 <b>نویسنده:</b> ${escapeTelegramHtml(review.authorName)}`,
    `⭐ <b>امتیاز:</b> ${renderRatingStars(review.rating)}`,
    review.title ? `🏷 <b>عنوان دیدگاه:</b> ${escapeTelegramHtml(review.title)}` : '',
    '',
    `💭 <b>متن دیدگاه:</b>\n<blockquote>${escapeTelegramHtml(review.comment.slice(0, 800))}</blockquote>`,
  ].filter(Boolean);

  if (moderationStamp) {
    lines.push(TG_DIVIDER, moderationStamp);
  }
  return lines.join('\n');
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
    const text = buildReviewMessageText({ review, productTitle });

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
      TG_DIVIDER,
      `🔖 <b>شناسه تیکت:</b> <code>#${ticket.id}</code>`,
      `👤 <b>کاربر:</b> ${escapeTelegramHtml(user?.fullName || ticket.userFullName)} (<code>${escapeTelegramHtml(user?.username || ticket.username)}</code>)`,
      `📌 <b>موضوع:</b> <b>${escapeTelegramHtml(ticket.subject)}</b>`,
      '',
      `💬 <b>متن پیام:</b>\n<blockquote>${escapeTelegramHtml(ticket.message.slice(0, 1000))}</blockquote>`,
      TG_DIVIDER,
      `🕒 <b>زمان ثبت:</b> ${formatTehranDateTime(ticket.createdAt)}`,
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
      TG_DIVIDER,
      `👤 <b>فرستنده:</b> ${escapeTelegramHtml(msg.name)}`,
      `📧 <b>ایمیل:</b> <code>${escapeTelegramHtml(msg.email)}</code>`,
      msg.phone ? `📞 <b>تلفن:</b> <code>${escapeTelegramHtml(msg.phone)}</code>` : '',
      `📌 <b>موضوع:</b> <b>${escapeTelegramHtml(msg.subject)}</b>`,
      '',
      `💬 <b>متن پیام:</b>\n<blockquote>${escapeTelegramHtml(msg.message.slice(0, 1000))}</blockquote>`,
      TG_DIVIDER,
      `🕒 <b>زمان ثبت:</b> ${formatTehranDateTime(msg.createdAt)}`,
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
    const stockBadge = getStockBadgeInfo(product.stock, product.lowStockThreshold);
    const priceLine =
      product.discountPrice !== null && product.discountPrice < product.price
        ? `💰 <b>قیمت ویژه:</b> <s>${formatToman(product.price)}</s> ⬅️ <b>${formatToman(product.discountPrice)}</b>`
        : `💰 <b>قیمت:</b> <b>${formatToman(effectivePrice)}</b>`;

    const text = [
      '🟢 🔔 <b>مژده! کالای مورد انتظار شما موجود شد</b>',
      TG_DIVIDER,
      `📦 <b>محصول:</b> <b>${escapeTelegramHtml(product.title)}</b>`,
      `📊 <b>وضعیت انبار:</b> ${stockBadge.badgeHtml}`,
      priceLine,
      TG_DIVIDER,
      `🛍 <b>مشاهده و خرید سریع:</b>\n${origin}/product/${encodeURIComponent(product.slug)}`,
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
        `   🔥 قیمت جشنواره: <b>${formatToman(item.flashPrice)}</b> (${formatFaNumber(pct)}٪ تخفیف)`,
        `   🔗 ${origin}/product/${encodeURIComponent(item.slug)}`,
      ].join('\n');
    });

    const text = [
      `🔥 <b>جشنواره تخفیف ویژه: ${escapeTelegramHtml(campaign.title)}</b>`,
      campaign.description ? `<i>${escapeTelegramHtml(campaign.description)}</i>` : '',
      `⏳ <b>مهلت استفاده تا:</b> ${formatTehranDateTime(campaign.endsAt)}`,
      TG_DIVIDER,
      lines.join('\n\n'),
      TG_DIVIDER,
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
        ? `${formatFaNumber(coupon.discountValue)}٪ تخفیف`
        : `${formatToman(coupon.discountValue)} تخفیف`;

    const text = [
      '🎁 <b>کد تخفیف جدید فروشگاه آواتک منتشر شد!</b>',
      TG_DIVIDER,
      `🏷 <b>کد تخفیف (برای کپی لمس کنید):</b> <code>${escapeTelegramHtml(coupon.code)}</code>`,
      `💰 <b>مقدار تخفیف:</b> <b>${discountLabel}</b>`,
      coupon.minOrderAmount > 0
        ? `🛒 <b>حداقل مبلغ سبد خرید:</b> ${formatToman(coupon.minOrderAmount)}`
        : '',
      coupon.maxDiscountAmount
        ? `🔝 <b>سقف تخفیف:</b> ${formatToman(coupon.maxDiscountAmount)}`
        : '',
      coupon.expiresAt ? `⏳ <b>اعتبار تا:</b> ${formatTehranDateTime(coupon.expiresAt)}` : '',
      TG_DIVIDER,
      `🛍 ورود به فروشگاه:\n${origin}/shop`,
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

  const orderBreakdown = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END), 0) AS pendingCount,
         COALESCE(SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END), 0) AS processingCount,
         COALESCE(SUM(CASE WHEN status = 'packed' THEN 1 ELSE 0 END), 0) AS packedCount
       FROM orders`
    )
    .get() as { pendingCount: number; processingCount: number; packedCount: number };

  const openOrdersTotal =
    orderBreakdown.pendingCount + orderBreakdown.processingCount + orderBreakdown.packedCount;

  const openReturnsRow = db
    .prepare(
      "SELECT COUNT(*) AS cnt FROM return_requests WHERE status NOT IN ('refunded', 'resolved', 'rejected', 'cancelled')"
    )
    .get() as { cnt: number };

  const openTicketsRow = db
    .prepare("SELECT COUNT(*) AS cnt FROM support_messages WHERE status = 'open'")
    .get() as { cnt: number };

  const stockCounts = db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN stock <= 0 THEN 1 ELSE 0 END), 0) AS outCount,
         COALESCE(SUM(CASE WHEN stock > 0 AND stock <= low_stock_threshold THEN 1 ELSE 0 END), 0) AS lowCount,
         COALESCE(SUM(CASE WHEN stock > low_stock_threshold THEN 1 ELSE 0 END), 0) AS okCount
       FROM products
       WHERE is_active = 1`
    )
    .get() as { outCount: number; lowCount: number; okCount: number };

  const criticalItems = db
    .prepare(
      `SELECT title, sku, stock, low_stock_threshold, warehouse_location
       FROM products
       WHERE is_active = 1 AND stock <= low_stock_threshold
       ORDER BY stock ASC, id ASC
       LIMIT 10`
    )
    .all() as Array<{
    title: string;
    sku: string;
    stock: number;
    low_stock_threshold: number;
    warehouse_location: string;
  }>;

  const criticalLines =
    criticalItems.length > 0
      ? criticalItems
          .map((item) => {
            const badge = getStockBadgeInfo(item.stock, item.low_stock_threshold);
            const qtyDetail =
              item.stock <= 0
                ? '<b>۰ عدد (ناموجود)</b>'
                : `<b>${formatFaNumber(item.stock)}</b> از ${formatFaNumber(item.low_stock_threshold)} عدد`;
            return `${badge.emoji} <b>${escapeTelegramHtml(item.title)}</b>\n   کد: <code>${escapeTelegramHtml(item.sku)}</code> · موجودی: ${qtyDetail} · انبار: <code>${escapeTelegramHtml(item.warehouse_location || 'A-01')}</code>`;
          })
          .join('\n')
      : '🟢 همه کالاهای فعال فروشگاه در وضعیت موجودی مطلوب هستند.';

  const avgOrder =
    salesRow.ordersCount > 0 ? Math.round(salesRow.revenue / salesRow.ordersCount) : 0;

  return [
    `📊 <b>گزارش وضعیت فروشگاه آواتک</b>`,
    `🗓 <b>تاریخ:</b> ${formatTehranDateOnly()} · 🕒 ${formatTehranDateTime()}`,
    TG_DIVIDER,
    `💰 <b>فروش ۲۴ ساعت اخیر:</b>`,
    `• تعداد سفارش: <b>${formatFaNumber(salesRow.ordersCount)} سفارش</b>`,
    `• مبلغ کل فروش: <b>${formatToman(salesRow.revenue)}</b>`,
    avgOrder > 0 ? `• میانگین هر سفارش: ${formatToman(avgOrder)}` : '',
    '',
    `📦 <b>سفارش‌ها و پشتیبانی باز:</b>`,
    `• سفارش‌های در صف پردازش: <b>${formatFaNumber(openOrdersTotal)} مورد</b> (⏳ ${formatFaNumber(orderBreakdown.pendingCount)} تایید · ⚙️ ${formatFaNumber(orderBreakdown.processingCount)} آماده‌سازی · 📦 ${formatFaNumber(orderBreakdown.packedCount)} آماده ارسال)`,
    `• پرونده‌های باز مرجوعی/گارانتی: <b>${formatFaNumber(openReturnsRow.cnt)} مورد</b>`,
    `• تیکت‌های در انتظار پاسخ: <b>${formatFaNumber(openTicketsRow.cnt)} تیکت</b>`,
    '',
    `🏭 <b>وضعیت انبار (کالاهای فعال):</b>`,
    `🟢 موجود نرمال: <b>${formatFaNumber(stockCounts.okCount)}</b>  |  🟠 موجودی کم: <b>${formatFaNumber(stockCounts.lowCount)}</b>  |  🔴 ناموجود: <b>${formatFaNumber(stockCounts.outCount)}</b>`,
    TG_DIVIDER,
    `🚨 <b>کالاهای ناموجود یا رو به اتمام:</b>`,
    criticalLines,
  ]
    .filter(Boolean)
    .join('\n');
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

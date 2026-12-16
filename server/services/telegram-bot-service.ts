import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getPublicOrigin } from '../config/env';
import { getServerContext } from '../db/bootstrap';
import { invalidateStoreCache } from '../utils/cache';
import { revalidateStorefrontCache } from '../utils/revalidate';
import type { Order, OrderStatus, UserProfile, UserRole } from '../../src/shared/types';
import {
  escapeTelegramHtml,
  getAllowedTelegramEventsForRole,
  type TelegramEventKey,
} from '../../src/shared/telegram';
import {
  answerTelegramCallbackQuery,
  callTelegramApi,
  editTelegramMessageReplyMarkup,
  editTelegramMessageText,
  getEffectiveTelegramConfig,
  sendTelegramMessage,
  updateTelegramAdminConfig,
  type TelegramInlineKeyboardMarkup,
  type TelegramReplyKeyboardMarkup,
} from './telegram-transport';
import {
  applySubscriberPresetByChatId,
  consumeTelegramLinkToken,
  getSubscriberByChatId,
  setSubscriberPendingAction,
  toggleSubscriberPreferenceByChatId,
  type InternalSubscriberRecord,
} from './telegram-subscribers';
import {
  formatFaNumber,
  formatToman,
  getStockBadgeInfo,
  ORDER_STATUS_EMOJI,
  ORDER_STATUS_FA,
  ROLE_FA,
  TG_DIVIDER,
} from './telegram-formatters';
import {
  buildDailySummaryText,
  buildOrderActionKeyboard,
  buildReviewMessageText,
  notifyTelegramOrderStatusChanged,
} from './telegram-notifications';
import { moderateAdminReview, replyAdminSupportTicket, updateAdminOrder } from './admin-service';

export interface TelegramChat {
  id: number | string;
  type?: string;
  username?: string;
  first_name?: string;
  last_name?: string;
  title?: string;
}

export interface TelegramMessage {
  message_id: number;
  from?: { id: number | string; username?: string; first_name?: string; last_name?: string };
  chat: TelegramChat;
  text?: string;
}

export interface TelegramCallbackQuery {
  id: string;
  from: { id: number | string; username?: string; first_name?: string; last_name?: string };
  message?: TelegramMessage;
  data?: string;
}

export interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

function buildMainReplyKeyboard(role: UserRole): TelegramReplyKeyboardMarkup {
  const rows: Array<Array<{ text: string }>> = [
    [{ text: '⚙️ تنظیمات اعلان‌های من' }, { text: '📦 پیگیری سفارش' }],
    [{ text: '🔎 استعلام قیمت و موجودی' }],
  ];
  if (role === 'admin' || role === 'warehouse_keeper') {
    rows[1].push({ text: '📊 گزارش فوری امروز' });
  }
  return {
    keyboard: rows,
    resize_keyboard: true,
    is_persistent: true,
  };
}

export function buildPersonalPreferencesKeyboard(
  subscriber: InternalSubscriberRecord
): TelegramInlineKeyboardMarkup {
  const allowed = getAllowedTelegramEventsForRole(subscriber.userRole);
  const rows: TelegramInlineKeyboardMarkup['inline_keyboard'] = [];

  for (let i = 0; i < allowed.length; i += 2) {
    const chunk = allowed.slice(i, i + 2).map((def) => {
      const enabled = subscriber.preferences[def.key] === true;
      return {
        text: `${enabled ? '✅' : '❌'} ${def.shortLabelFa}`,
        callback_data: `tg_pref:${def.key}`,
      };
    });
    rows.push(chunk);
  }

  rows.push([
    { text: '🔔 فعال کردن همه', callback_data: 'tg_preset:all' },
    { text: '🛒 فقط سفارش‌ها', callback_data: 'tg_preset:orders_only' },
    { text: '🔕 خاموش کردن همه', callback_data: 'tg_preset:none' },
  ]);

  return { inline_keyboard: rows };
}

function formatSubscriberSettingsHeader(sub: InternalSubscriberRecord): string {
  const allowed = getAllowedTelegramEventsForRole(sub.userRole);
  const activeCount = allowed.filter((d) => sub.preferences[d.key] === true).length;
  return [
    '⚙️ <b>تنظیمات شخصی اعلان‌های تلگرام</b>',
    TG_DIVIDER,
    `👤 <b>حساب متصل:</b> ${escapeTelegramHtml(sub.fullName)} (${ROLE_FA[sub.userRole] || sub.userRole})`,
    `🔔 <b>اعلان‌های فعال شما:</b> <b>${formatFaNumber(activeCount)}</b> از ${formatFaNumber(allowed.length)} مورد`,
    TG_DIVIDER,
    'روی هر دکمه کلیک کنید تا همان اعلان فقط برای اکانت تلگرام خودتان روشن یا خاموش شود:',
  ].join('\n');
}

function toOrderText(order: Order): string {
  const statusEmoji = ORDER_STATUS_EMOJI[order.status] || '📦';
  const itemsText = order.items
    .slice(0, 6)
    .map(
      (item) =>
        `• ${escapeTelegramHtml(item.productTitle)} × <b>${formatFaNumber(item.quantity)}</b>`
    )
    .join('\n');
  const moreText =
    order.items.length > 6
      ? `\n• <i>و ${formatFaNumber(order.items.length - 6)} کالای دیگر...</i>`
      : '';

  return [
    `${statusEmoji} <b>جزئیات سفارش <code>${escapeTelegramHtml(order.orderNumber)}</code></b>`,
    TG_DIVIDER,
    `📌 <b>وضعیت فعلی:</b> <b>${escapeTelegramHtml(ORDER_STATUS_FA[order.status] || order.status)}</b>`,
    `👤 <b>مشتری:</b> ${escapeTelegramHtml(order.customerName)} · ${escapeTelegramHtml(order.shippingCity)}`,
    `💰 <b>مبلغ کل:</b> <b>${formatToman(order.totalAmount)}</b>`,
    order.trackingCode
      ? `🚚 <b>کد رهگیری مرسوله:</b> <code>${escapeTelegramHtml(order.trackingCode)}</code>`
      : '🚚 <b>کد رهگیری:</b> <i>هنوز ثبت نشده است</i>',
    TG_DIVIDER,
    `📦 <b>اقلام سفارش:</b>`,
    `${itemsText}${moreText}`,
  ].join('\n');
}

async function sendUnlinkedPrompt(db: DatabaseSync, chatId: string): Promise<void> {
  const origin = getPublicOrigin();
  await sendTelegramMessage(db, {
    chatId,
    bypassEnabledCheck: true,
    text: [
      '👋 <b>به ربات رسمی فروشگاه آواتک خوش آمدید</b>',
      TG_DIVIDER,
      'این اکانت تلگرام هنوز به حساب کاربری شما در سایت متصل نشده است.',
      '',
      `برای اتصال، وارد حساب کاربری خود در سایت (${origin}/profile) یا پنل مدیریت شوید و دکمه «ساخت لینک اتصال به ربات تلگرام» را بزنید، سپس کد <code>/start link_...</code> را همین‌جا ارسال کنید.`,
    ].join('\n'),
  });
}

async function sendMainMenu(
  db: DatabaseSync,
  sub: InternalSubscriberRecord,
  greetingPrefix?: string
): Promise<void> {
  const lines = [
    greetingPrefix || `👋 سلام <b>${escapeTelegramHtml(sub.fullName)}</b>!`,
    `🛡 <b>نقش متصل:</b> ${ROLE_FA[sub.userRole] || sub.userRole}`,
    TG_DIVIDER,
    '📌 <b>امکانات و دستورهای سریع:</b>',
    '• /settings — روشن و خاموش کردن اعلان‌های شخصی',
    '• /track — پیگیری وضعیت و کد رهگیری سفارش',
    '• /stock نام کالا — استعلام قیمت و وضعیت موجودی',
  ];
  if (sub.userRole === 'admin' || sub.userRole === 'warehouse_keeper') {
    lines.push('• /report — گزارش فوری فروش و کالاهای کم‌موجود');
  }

  await sendTelegramMessage(db, {
    chatId: sub.chatId,
    bypassEnabledCheck: true,
    text: lines.join('\n'),
    replyMarkup: buildMainReplyKeyboard(sub.userRole),
  });
}

async function handleTrackLookup(
  db: DatabaseSync,
  sub: InternalSubscriberRecord,
  rawQuery?: string
): Promise<void> {
  const cleanQuery = (rawQuery || '').trim();
  const isStaff = sub.userRole === 'admin' || sub.userRole === 'warehouse_keeper';

  if (!cleanQuery) {
    const recentRows = db
      .prepare(
        isStaff
          ? 'SELECT order_number, status, total_amount FROM orders ORDER BY id DESC LIMIT 5'
          : 'SELECT order_number, status, total_amount FROM orders WHERE user_id = ? ORDER BY id DESC LIMIT 5'
      )
      .all(...(isStaff ? [] : [sub.userId])) as Array<{
      order_number: string;
      status: OrderStatus;
      total_amount: number;
    }>;

    setSubscriberPendingAction(db, sub.chatId, 'awaiting_order_number');
    const quickHint =
      recentRows.length > 0
        ? `\n${TG_DIVIDER}\n<b>سفارش‌های اخیر:</b>\n${recentRows
            .map(
              (r) =>
                `${ORDER_STATUS_EMOJI[r.status] || '•'} <code>${escapeTelegramHtml(r.order_number)}</code> — ${ORDER_STATUS_FA[r.status] || r.status} (<b>${formatToman(r.total_amount)}</b>)`
            )
            .join('\n')}`
        : '';

    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: `🔎 لطفاً <b>شماره سفارش</b> (مثلاً <code>AVA-123456-789</code>) را ارسال کنید:${quickHint}`,
    });
    return;
  }

  const { orderRepo } = getServerContext();
  const row = db
    .prepare('SELECT id, user_id FROM orders WHERE UPPER(order_number) = UPPER(?) LIMIT 1')
    .get(cleanQuery) as { id: number; user_id: number } | undefined;

  if (!row || (!isStaff && row.user_id !== sub.userId)) {
    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: '❌ سفارشی با این شماره برای حساب شما یافت نشد. لطفاً شماره سفارش را دقیق بررسی کنید.',
    });
    return;
  }

  const order = orderRepo.findById(row.id);
  if (!order) return;

  await sendTelegramMessage(db, {
    chatId: sub.chatId,
    bypassEnabledCheck: true,
    text: toOrderText(order),
    replyMarkup: isStaff ? buildOrderActionKeyboard(order) : undefined,
  });
}

interface StockQueryProductRow {
  title: string;
  slug: string;
  sku: string;
  price: number;
  discount_price: number | null;
  stock: number;
  low_stock_threshold: number;
  warehouse_location: string;
}

function formatStockProductRows(
  rows: StockQueryProductRow[],
  options: { isStaff: boolean }
): string {
  const origin = getPublicOrigin();
  return rows
    .map((p) => {
      const badge = getStockBadgeInfo(p.stock, p.low_stock_threshold);
      const hasDiscount = p.discount_price !== null && p.discount_price < p.price;
      const priceText = hasDiscount
        ? `<s>${formatToman(p.price)}</s> ⬅️ <b>${formatToman(p.discount_price!)}</b>`
        : `<b>${formatToman(p.price)}</b>`;
      const staffLocation = options.isStaff
        ? ` · 📍 انبار: <code>${escapeTelegramHtml(p.warehouse_location || 'A-01')}</code>`
        : '';

      return [
        `${badge.emoji} <b>${escapeTelegramHtml(p.title)}</b>`,
        `   🏷 کد: <code>${escapeTelegramHtml(p.sku)}</code>${staffLocation}`,
        `   📊 وضعیت: ${badge.badgeHtml}`,
        `   💰 قیمت: ${priceText}`,
        `   🔗 ${origin}/product/${encodeURIComponent(p.slug)}`,
      ].join('\n');
    })
    .join(`\n${TG_DIVIDER}\n`);
}

async function handleStockAlertsReport(
  db: DatabaseSync,
  sub: InternalSubscriberRecord,
  mode: 'alerts' | 'out'
): Promise<void> {
  const isStaff = sub.userRole === 'admin' || sub.userRole === 'warehouse_keeper';
  if (!isStaff) {
    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: '⛔ فهرست هشدار موجودی انبار فقط برای مدیر و انباردار قابل مشاهده است.',
    });
    return;
  }

  const whereClause =
    mode === 'out'
      ? 'is_active = 1 AND stock <= 0'
      : 'is_active = 1 AND stock <= low_stock_threshold';

  const rows = db
    .prepare(
      `SELECT title, slug, sku, price, discount_price, stock, low_stock_threshold, warehouse_location
       FROM products
       WHERE ${whereClause}
       ORDER BY stock ASC, id ASC
       LIMIT 12`
    )
    .all() as unknown as StockQueryProductRow[];

  if (rows.length === 0) {
    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text:
        mode === 'out'
          ? '🟢 در حال حاضر هیچ کالای فعالی با موجودی صفر (ناموجود) وجود ندارد.'
          : '🟢 همه کالاهای فعال فروشگاه دارای موجودی بالاتر از آستانه هشدار هستند.',
    });
    return;
  }

  const header =
    mode === 'out'
      ? `🔴 <b>کالاهای ناموجود فروشگاه (${formatFaNumber(rows.length)} مورد)</b>`
      : `🚨 <b>کالاهای ناموجود و با موجودی کم (${formatFaNumber(rows.length)} مورد)</b>`;

  await sendTelegramMessage(db, {
    chatId: sub.chatId,
    bypassEnabledCheck: true,
    text: `${header}\n${TG_DIVIDER}\n${formatStockProductRows(rows, { isStaff: true })}`,
  });
}

async function handleStockSearch(
  db: DatabaseSync,
  sub: InternalSubscriberRecord,
  rawQuery?: string
): Promise<void> {
  const query = (rawQuery || '').trim();
  const isStaff = sub.userRole === 'admin' || sub.userRole === 'warehouse_keeper';

  if (!query) {
    setSubscriberPendingAction(db, sub.chatId, 'awaiting_stock_query');
    const staffMarkup: TelegramInlineKeyboardMarkup | undefined = isStaff
      ? {
          inline_keyboard: [
            [
              { text: '🚨 لیست ناموجود و موجودی کم', callback_data: 'stock:alerts' },
              { text: '🔴 فقط کالاهای ناموجود', callback_data: 'stock:out' },
            ],
          ],
        }
      : undefined;

    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: [
        '🔎 <b>استعلام سریع قیمت و موجودی کالا</b>',
        TG_DIVIDER,
        'نام مدل، برند یا کد SKU کالای مورد نظر را بنویسید و بفرستید:',
        '<i>(مثال: آیفون، سامسونگ، شارژر یا کد SKU)</i>',
        isStaff ? '\nیا از دکمه‌های زیر وضعیت کالاهای نیازمند تامین را ببینید:' : '',
      ]
        .filter(Boolean)
        .join('\n'),
      replyMarkup: staffMarkup,
    });
    return;
  }

  const like = `%${query.replace(/[%_]/g, '')}%`;
  const rows = db
    .prepare(
      `SELECT title, slug, sku, price, discount_price, stock, low_stock_threshold, warehouse_location
       FROM products
       WHERE is_active = 1 AND (title LIKE ? OR sku LIKE ? OR brand LIKE ?)
       ORDER BY stock ASC, id DESC
       LIMIT 6`
    )
    .all(like, like, like) as unknown as StockQueryProductRow[];

  if (rows.length === 0) {
    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: `🔍 کالایی مطابق با «<b>${escapeTelegramHtml(query)}</b>» یافت نشد.`,
    });
    return;
  }

  await sendTelegramMessage(db, {
    chatId: sub.chatId,
    bypassEnabledCheck: true,
    text: `🛍 <b>نتیجه استعلام برای «${escapeTelegramHtml(query)}»</b>\n${TG_DIVIDER}\n${formatStockProductRows(rows, { isStaff })}`,
  });
}

function getActorProfileForSubscriber(sub: InternalSubscriberRecord): UserProfile | null {
  const { userRepo } = getServerContext();
  const rec = userRepo.findById(sub.userId);
  if (!rec || !rec.isActive) return null;
  return {
    id: rec.id,
    username: rec.username,
    email: rec.email,
    fullName: rec.fullName,
    phone: rec.phone,
    nationalCode: rec.nationalCode,
    city: rec.city,
    address: rec.address,
    postalCode: rec.postalCode,
    role: rec.role,
    isActive: rec.isActive,
    createdAt: rec.createdAt,
  };
}

async function handlePendingReply(
  db: DatabaseSync,
  sub: InternalSubscriberRecord,
  text: string
): Promise<boolean> {
  if (!sub.pendingAction) return false;
  const action = sub.pendingAction;
  setSubscriberPendingAction(db, sub.chatId, null);

  if (action === 'awaiting_order_number') {
    await handleTrackLookup(db, sub, text);
    return true;
  }

  if (action === 'awaiting_stock_query') {
    await handleStockSearch(db, sub, text);
    return true;
  }

  if (action.startsWith('order_track:')) {
    if (sub.userRole !== 'admin' && sub.userRole !== 'warehouse_keeper') {
      await sendTelegramMessage(db, {
        chatId: sub.chatId,
        bypassEnabledCheck: true,
        text: '⛔ شما مجوز تغییر وضعیت سفارش را ندارید.',
      });
      return true;
    }
    const orderId = Number(action.slice('order_track:'.length));
    const trackingCode = text.trim() === '-' ? '' : text.trim();
    const actor = getActorProfileForSubscriber(sub);
    if (!actor) return true;

    const { orderRepo } = getServerContext();
    const prev = orderRepo.findById(orderId);
    const result = updateAdminOrder({
      actor,
      orderId,
      body: { status: 'shipped', trackingCode },
    });
    if (result.status >= 400 || !result.body.order) {
      await sendTelegramMessage(db, {
        chatId: sub.chatId,
        bypassEnabledCheck: true,
        text: `❌ ${escapeTelegramHtml(result.body.error || 'خطا در به‌روزرسانی سفارش')}`,
      });
      return true;
    }

    invalidateStoreCache();
    revalidateStorefrontCache();
    notifyTelegramOrderStatusChanged(db, {
      order: result.body.order,
      previousStatus: prev?.status || 'packed',
      previousTrackingCode: prev?.trackingCode,
      actorName: actor.fullName,
    });

    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: `🚚 سفارش <code>${escapeTelegramHtml(result.body.order.orderNumber)}</code> به وضعیت <b>ارسال شده</b> تغییر یافت${
        result.body.order.trackingCode
          ? ` (کد رهگیری: <code>${escapeTelegramHtml(result.body.order.trackingCode)}</code>)`
          : ''
      }.`,
    });
    return true;
  }

  if (action.startsWith('reply_ticket:')) {
    if (sub.userRole !== 'admin') {
      await sendTelegramMessage(db, {
        chatId: sub.chatId,
        bypassEnabledCheck: true,
        text: '⛔ فقط مدیر سایت می‌تواند پاسخ تیکت ثبت کند.',
      });
      return true;
    }
    const ticketId = Number(action.slice('reply_ticket:'.length));
    const actor = getActorProfileForSubscriber(sub);
    if (!actor) return true;

    const res = replyAdminSupportTicket({
      actor,
      ticketId,
      body: { adminReply: text.trim() },
    });
    if (res.status >= 400 || !res.body.ticket) {
      await sendTelegramMessage(db, {
        chatId: sub.chatId,
        bypassEnabledCheck: true,
        text: `❌ ${escapeTelegramHtml(res.body.error || 'ثبت پاسخ ناموفق بود')}`,
      });
      return true;
    }

    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: `✅ پاسخ شما روی تیکت <code>#${ticketId}</code> («${escapeTelegramHtml(res.body.ticket.subject)}») در سایت ثبت شد و برای مشتری نمایش داده می‌شود.`,
    });
    return true;
  }

  return false;
}

async function handleCallbackQuery(db: DatabaseSync, query: TelegramCallbackQuery): Promise<void> {
  const data = query.data || '';
  const chatId = String(query.message?.chat.id || query.from.id);
  const messageId = query.message?.message_id;
  const sub = getSubscriberByChatId(db, chatId);

  if (!sub || !sub.isActive || !sub.userIsActive) {
    await answerTelegramCallbackQuery(
      db,
      query.id,
      'حساب کاربری شما متصل یا فعال نیست. ابتدا با /start اکانت خود را متصل کنید.',
      true
    );
    return;
  }

  // Personal per-event preference toggle inside Telegram
  if (data.startsWith('tg_pref:')) {
    const eventKey = data.slice('tg_pref:'.length) as TelegramEventKey;
    const result = toggleSubscriberPreferenceByChatId(db, chatId, eventKey);
    if (!result || !result.changed) {
      await answerTelegramCallbackQuery(
        db,
        query.id,
        'این گزینه برای نقش شما قابل تغییر نیست.',
        true
      );
      return;
    }

    if (messageId) {
      await editTelegramMessageText(db, {
        chatId,
        messageId,
        text: formatSubscriberSettingsHeader(result.subscriber),
        replyMarkup: buildPersonalPreferencesKeyboard(result.subscriber),
      });
    }
    await answerTelegramCallbackQuery(
      db,
      query.id,
      result.enabled ? '✅ برای حساب شما فعال شد' : '❌ برای حساب شما غیرفعال شد'
    );
    return;
  }

  if (data.startsWith('tg_preset:')) {
    const preset = data.slice('tg_preset:'.length);
    if (preset !== 'all' && preset !== 'orders_only' && preset !== 'none') {
      await answerTelegramCallbackQuery(db, query.id, 'دستور نامعتبر است.');
      return;
    }
    const updated = applySubscriberPresetByChatId(db, chatId, preset);
    if (updated && messageId) {
      await editTelegramMessageText(db, {
        chatId,
        messageId,
        text: formatSubscriberSettingsHeader(updated),
        replyMarkup: buildPersonalPreferencesKeyboard(updated),
      });
    }
    await answerTelegramCallbackQuery(
      db,
      query.id,
      preset === 'all'
        ? '🔔 همه اعلان‌ها برای شما فعال شد'
        : preset === 'orders_only'
          ? '🛒 فقط اعلان سفارش‌ها فعال شد'
          : '🔕 همه اعلان‌ها خاموش شد'
    );
    return;
  }

  // Review inline moderation (admin only)
  if (data.startsWith('rev:approve:') || data.startsWith('rev:reject:')) {
    if (sub.userRole !== 'admin') {
      await answerTelegramCallbackQuery(
        db,
        query.id,
        '⛔ فقط مدیر می‌تواند دیدگاه‌ها را تایید/رد کند.',
        true
      );
      return;
    }
    const isApprove = data.startsWith('rev:approve:');
    const reviewId = Number(data.split(':')[2]);
    const actor = getActorProfileForSubscriber(sub);
    if (!actor) return;

    const result = moderateAdminReview({
      actor,
      reviewId,
      body: { moderationStatus: isApprove ? 'approved' : 'rejected' },
    });

    if (result.status >= 400) {
      await answerTelegramCallbackQuery(
        db,
        query.id,
        result.body.error || 'خطا در ثبت وضعیت دیدگاه',
        true
      );
      return;
    }

    invalidateStoreCache();
    revalidateStorefrontCache();

    const statusStamp = isApprove
      ? `✅ <b>تایید و در سایت منتشر شد</b> · توسط ${escapeTelegramHtml(actor.fullName)}`
      : `❌ <b>رد شد</b> · توسط ${escapeTelegramHtml(actor.fullName)}`;

    if (messageId && result.body.review) {
      const product = getServerContext().productRepo.findById(result.body.review.productId);
      const updatedText = buildReviewMessageText({
        review: result.body.review,
        productTitle: product?.title || `محصول #${result.body.review.productId}`,
        moderationStamp: statusStamp,
      });
      await editTelegramMessageText(db, {
        chatId,
        messageId,
        text: updatedText,
      });
    } else if (messageId) {
      await editTelegramMessageReplyMarkup(db, { chatId, messageId });
    }

    await answerTelegramCallbackQuery(
      db,
      query.id,
      isApprove ? '✅ دیدگاه تایید و منتشر شد' : '❌ دیدگاه رد شد'
    );
    return;
  }

  // Staff stock alert quick lists
  if (data === 'stock:alerts' || data === 'stock:out') {
    setSubscriberPendingAction(db, chatId, null);
    await answerTelegramCallbackQuery(db, query.id);
    await handleStockAlertsReport(db, sub, data === 'stock:out' ? 'out' : 'alerts');
    return;
  }

  // Order status quick action (admin or warehouse_keeper)
  if (data.startsWith('ord:status:')) {
    if (sub.userRole !== 'admin' && sub.userRole !== 'warehouse_keeper') {
      await answerTelegramCallbackQuery(db, query.id, '⛔ مجوز تغییر وضعیت سفارش ندارید.', true);
      return;
    }
    const parts = data.split(':');
    const nextStatus = parts[2] as OrderStatus;
    const orderId = Number(parts[3]);
    const actor = getActorProfileForSubscriber(sub);
    if (!actor) return;

    const { orderRepo } = getServerContext();
    const prev = orderRepo.findById(orderId);
    const result = updateAdminOrder({
      actor,
      orderId,
      body: { status: nextStatus },
    });
    if (result.status >= 400 || !result.body.order) {
      await answerTelegramCallbackQuery(
        db,
        query.id,
        result.body.error || 'خطا در تغییر وضعیت',
        true
      );
      return;
    }

    invalidateStoreCache();
    revalidateStorefrontCache();
    notifyTelegramOrderStatusChanged(db, {
      order: result.body.order,
      previousStatus: prev?.status || 'pending',
      previousTrackingCode: prev?.trackingCode,
      actorName: actor.fullName,
    });

    if (messageId) {
      await editTelegramMessageReplyMarkup(db, {
        chatId,
        messageId,
        replyMarkup: buildOrderActionKeyboard(result.body.order),
      });
    }
    await answerTelegramCallbackQuery(
      db,
      query.id,
      `وضعیت سفارش به «${ORDER_STATUS_FA[nextStatus] || nextStatus}» تغییر کرد`
    );
    return;
  }

  if (data.startsWith('ord:ship_prompt:')) {
    if (sub.userRole !== 'admin' && sub.userRole !== 'warehouse_keeper') {
      await answerTelegramCallbackQuery(db, query.id, '⛔ مجوز ندارید.', true);
      return;
    }
    const orderId = Number(data.slice('ord:ship_prompt:'.length));
    setSubscriberPendingAction(db, chatId, `order_track:${orderId}`);
    await answerTelegramCallbackQuery(db, query.id, 'کد رهگیری پستی را در چت بفرستید');
    await sendTelegramMessage(db, {
      chatId,
      bypassEnabledCheck: true,
      text: '🚚 لطفاً <b>کد رهگیری مرسوله</b> را بفرستید تا سفارش به وضعیت «ارسال شده» تغییر کند (یا عدد <code>-</code> بفرستید تا بدون کد رهگیری ارسال ثبت شود):',
    });
    return;
  }

  // Support ticket inline reply trigger
  if (data.startsWith('sup:reply:')) {
    if (sub.userRole !== 'admin') {
      await answerTelegramCallbackQuery(db, query.id, '⛔ فقط مدیر سایت می‌تواند پاسخ بدهد.', true);
      return;
    }
    const ticketId = Number(data.slice('sup:reply:'.length));
    setSubscriberPendingAction(db, chatId, `reply_ticket:${ticketId}`);
    await answerTelegramCallbackQuery(db, query.id, 'متن پاسخ خود را تایپ و ارسال کنید');
    await sendTelegramMessage(db, {
      chatId,
      bypassEnabledCheck: true,
      text: `✍️ متن پاسخ خود برای تیکت <code>#${ticketId}</code> را در پیام بعدی بنویسید تا مستقیم در حساب مشتری ثبت شود:`,
    });
    return;
  }

  await answerTelegramCallbackQuery(db, query.id);
}

export async function handleTelegramUpdate(
  db: DatabaseSync,
  update: TelegramUpdate
): Promise<void> {
  if (update.callback_query) {
    await handleCallbackQuery(db, update.callback_query);
    return;
  }

  const msg = update.message;
  if (!msg || !msg.text) return;

  const chatId = String(msg.chat.id);
  const text = msg.text.trim();
  const tgUsername = msg.from?.username || msg.chat.username || '';
  const displayLabel = [msg.from?.first_name, msg.from?.last_name].filter(Boolean).join(' ').trim();

  // Handle pairing via /start link_xxx or direct link_xxx text
  const startMatch = /^\/start(?:\s+(link_[A-Za-z0-9_-]+))?$/i.exec(text);
  const directLinkMatch = /^(link_[A-Za-z0-9_-]+)$/i.exec(text);
  const linkToken = startMatch?.[1] || directLinkMatch?.[1];

  if (linkToken) {
    const consumed = consumeTelegramLinkToken(db, linkToken, {
      chatId,
      telegramUsername: tgUsername,
      displayLabel,
    });
    if (!consumed.ok) {
      await sendTelegramMessage(db, {
        chatId,
        bypassEnabledCheck: true,
        text: `❌ ${escapeTelegramHtml(consumed.error)}`,
      });
      return;
    }

    await sendMainMenu(
      db,
      consumed.subscriber,
      `✅ اتصال با موفقیت انجام شد! سلام <b>${escapeTelegramHtml(consumed.subscriber.fullName)}</b>`
    );
    await sendTelegramMessage(db, {
      chatId,
      bypassEnabledCheck: true,
      text: formatSubscriberSettingsHeader(consumed.subscriber),
      replyMarkup: buildPersonalPreferencesKeyboard(consumed.subscriber),
    });
    return;
  }

  const sub = getSubscriberByChatId(db, chatId);
  if (!sub || !sub.isActive || !sub.userIsActive) {
    await sendUnlinkedPrompt(db, chatId);
    return;
  }

  if (startMatch || text === '/menu') {
    setSubscriberPendingAction(db, chatId, null);
    await sendMainMenu(db, sub);
    return;
  }

  if (text === '/settings' || text === '/notifications' || text === '⚙️ تنظیمات اعلان‌های من') {
    setSubscriberPendingAction(db, chatId, null);
    await sendTelegramMessage(db, {
      chatId,
      bypassEnabledCheck: true,
      text: formatSubscriberSettingsHeader(sub),
      replyMarkup: buildPersonalPreferencesKeyboard(sub),
    });
    return;
  }

  if (text === '/report' || text === '📊 گزارش فوری امروز') {
    setSubscriberPendingAction(db, chatId, null);
    if (sub.userRole !== 'admin' && sub.userRole !== 'warehouse_keeper') {
      await sendTelegramMessage(db, {
        chatId,
        bypassEnabledCheck: true,
        text: '⛔ گزارش فروش و انبار فقط برای مدیر و انباردار قابل مشاهده است.',
      });
      return;
    }
    await sendTelegramMessage(db, {
      chatId,
      bypassEnabledCheck: true,
      text: buildDailySummaryText(db),
    });
    return;
  }

  if (text.startsWith('/track') || text === '📦 پیگیری سفارش') {
    const arg = text.startsWith('/track') ? text.slice('/track'.length).trim() : '';
    setSubscriberPendingAction(db, chatId, null);
    await handleTrackLookup(db, sub, arg);
    return;
  }

  if (text.startsWith('/stock') || text === '🔎 استعلام قیمت و موجودی') {
    const arg = text.startsWith('/stock') ? text.slice('/stock'.length).trim() : '';
    setSubscriberPendingAction(db, chatId, null);
    await handleStockSearch(db, sub, arg);
    return;
  }

  if (await handlePendingReply(db, sub, text)) {
    return;
  }

  await sendMainMenu(db, sub);
}

const UPDATE_PROCESSING_STALE_MS = 2 * 60 * 1000;
const UPDATE_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;

export async function processTelegramUpdateIdempotent(
  db: DatabaseSync,
  update: TelegramUpdate,
  source: 'webhook' | 'polling'
): Promise<{ processed: boolean; duplicate: boolean }> {
  const updateId = Number(update?.update_id);
  if (!Number.isSafeInteger(updateId) || updateId <= 0) {
    throw new Error('شناسه پیام تلگرام (update_id) نامعتبر است.');
  }

  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const staleCutoffIso = new Date(nowMs - UPDATE_PROCESSING_STALE_MS).toISOString();
  const retentionCutoffIso = new Date(nowMs - UPDATE_RETENTION_MS).toISOString();

  // Release crashed/stale in-flight claims and prune old completed records.
  db.prepare(
    `DELETE FROM telegram_processed_updates
     WHERE (status = 'processing' AND created_at < ?)
        OR (status = 'completed' AND created_at < ?)`
  ).run(staleCutoffIso, retentionCutoffIso);

  const claim = db
    .prepare(
      `INSERT OR IGNORE INTO telegram_processed_updates (
        update_id, source, status, created_at
      ) VALUES (?, ?, 'processing', ?)`
    )
    .run(updateId, source, nowIso);

  if (Number(claim.changes || 0) === 0) {
    return { processed: false, duplicate: true };
  }

  try {
    await handleTelegramUpdate(db, update);
    db.prepare(
      `UPDATE telegram_processed_updates
       SET status = 'completed', processed_at = ?
       WHERE update_id = ?`
    ).run(new Date().toISOString(), updateId);
    return { processed: true, duplicate: false };
  } catch (err) {
    db.prepare(
      `DELETE FROM telegram_processed_updates
       WHERE update_id = ? AND status = 'processing'`
    ).run(updateId);
    throw err;
  }
}

export async function testTelegramBotConnection(
  db: DatabaseSync,
  options: { chatId?: string } = {}
): Promise<{
  ok: boolean;
  botUsername?: string;
  botName?: string;
  testMessageSent?: boolean;
  error?: string;
}> {
  const me = await callTelegramApi<{ id: number; username?: string; first_name?: string }>(
    db,
    'getMe',
    {},
    { bypassEnabledCheck: true }
  );
  if (!me.ok || !me.result) {
    return { ok: false, error: me.description || 'ارتباط با ربات تلگرام برقرار نشد.' };
  }

  if (me.result.username) {
    updateTelegramAdminConfig(db, { botUsername: me.result.username });
  }

  let testMessageSent = false;
  const targetChatId = options.chatId?.trim();
  if (targetChatId) {
    const sendRes = await sendTelegramMessage(db, {
      chatId: targetChatId,
      bypassEnabledCheck: true,
      eventType: 'test_message',
      summary: 'تست اتصال ربات تلگرام',
      text: [
        '✅ <b>تست اتصال ربات فروشگاه آواتک موفق بود!</b>',
        TG_DIVIDER,
        `🤖 <b>ربات:</b> @${escapeTelegramHtml(me.result.username || me.result.first_name || 'bot')}`,
        'از این لحظه همه اعلان‌ها، گزارش‌های انبار و دکمه‌های مدیریتی برای شما آماده هستند.',
      ].join('\n'),
    });
    testMessageSent = sendRes.ok;
    if (!sendRes.ok) {
      return {
        ok: false,
        botUsername: me.result.username,
        botName: me.result.first_name,
        testMessageSent: false,
        error: sendRes.error,
      };
    }
  }

  return {
    ok: true,
    botUsername: me.result.username,
    botName: me.result.first_name,
    testMessageSent,
  };
}

export async function configureTelegramWebhook(
  db: DatabaseSync,
  options: { webhookUrl?: string } = {}
): Promise<{ ok: boolean; webhookUrl?: string; error?: string }> {
  const cfg = getEffectiveTelegramConfig(db);
  const webhookUrl = (options.webhookUrl || `${getPublicOrigin()}/api/telegram/webhook`).trim();
  if (!/^https:\/\//i.test(webhookUrl)) {
    return {
      ok: false,
      error:
        'تلگرام برای Webhook فقط آدرس HTTPS عمومی می‌پذیرد. اگر روی لوکال تست می‌کنید از دکمه «دریافت دستی پیام‌های ربات» استفاده کنید.',
    };
  }

  let secret = cfg.webhookSecret;
  if (!secret) {
    secret = crypto.randomBytes(24).toString('base64url');
    updateTelegramAdminConfig(db, { webhookSecret: secret });
  }

  const res = await callTelegramApi(
    db,
    'setWebhook',
    {
      url: webhookUrl,
      secret_token: secret,
      allowed_updates: ['message', 'callback_query'],
    },
    { bypassEnabledCheck: true }
  );

  if (res.ok) {
    updateTelegramAdminConfig(db, { receiveMode: 'webhook' });
    return { ok: true, webhookUrl };
  }

  return { ok: false, error: res.description || 'ثبت Webhook در تلگرام ناموفق بود.' };
}

export async function clearTelegramWebhookIfNeeded(
  db: DatabaseSync
): Promise<{ ok: boolean; error?: string }> {
  const cfg = getEffectiveTelegramConfig(db);
  if (!cfg.botToken) {
    return { ok: true };
  }
  const res = await callTelegramApi(
    db,
    'deleteWebhook',
    { drop_pending_updates: false },
    { bypassEnabledCheck: true, timeoutMs: 8000 }
  );
  if (res.ok) {
    return { ok: true };
  }
  return {
    ok: false,
    error: res.description || 'حذف خودکار Webhook در سمت تلگرام ناموفق بود.',
  };
}

export async function pollTelegramUpdatesOnce(
  db: DatabaseSync,
  options: { timeoutSeconds?: number; signal?: AbortSignal; autoDeleteWebhook?: boolean } = {}
): Promise<{
  ok: boolean;
  processed: number;
  error?: string;
}> {
  const cfg = getEffectiveTelegramConfig(db);
  if (!cfg.enabled) {
    return {
      ok: false,
      processed: 0,
      error: 'ربات تلگرام غیرفعال است. برای دریافت پیام‌ها ابتدا ربات را فعال کنید.',
    };
  }
  if (!cfg.botToken) {
    return { ok: false, processed: 0, error: 'ابتدا توکن ربات را وارد و ذخیره کنید.' };
  }
  if (cfg.receiveMode !== 'polling') {
    return {
      ok: false,
      processed: 0,
      error: 'حالت دریافت فعلی روی Webhook است و Polling در این حالت مجاز نیست.',
    };
  }

  const pollTimeout = Math.max(0, Math.min(25, Math.trunc(options.timeoutSeconds ?? 0)));
  const requestTimeoutMs = pollTimeout > 0 ? (pollTimeout + 8) * 1000 : 8000;

  let res = await callTelegramApi<TelegramUpdate[]>(
    db,
    'getUpdates',
    {
      offset: cfg.lastUpdateOffset,
      limit: 50,
      timeout: pollTimeout,
      allowed_updates: ['message', 'callback_query'],
    },
    {
      bypassEnabledCheck: true,
      timeoutMs: requestTimeoutMs,
      signal: options.signal,
    }
  );

  if (
    !res.ok &&
    options.autoDeleteWebhook !== false &&
    cfg.receiveMode === 'polling' &&
    (res.error_code === 409 ||
      (res.description && res.description.toLowerCase().includes('webhook')))
  ) {
    const cleared = await callTelegramApi(
      db,
      'deleteWebhook',
      { drop_pending_updates: false },
      { bypassEnabledCheck: true, signal: options.signal }
    );
    if (cleared.ok) {
      res = await callTelegramApi<TelegramUpdate[]>(
        db,
        'getUpdates',
        {
          offset: cfg.lastUpdateOffset,
          limit: 50,
          timeout: pollTimeout,
          allowed_updates: ['message', 'callback_query'],
        },
        {
          bypassEnabledCheck: true,
          timeoutMs: requestTimeoutMs,
          signal: options.signal,
        }
      );
    }
  }

  if (!res.ok) {
    return {
      ok: false,
      processed: 0,
      error:
        res.description || 'دریافت پیام‌ها ناموفق بود (اگر Webhook فعال است، ابتدا باید حذف شود).',
    };
  }

  const updates = Array.isArray(res.result) ? res.result : [];
  let maxId = cfg.lastUpdateOffset;
  let processed = 0;
  let failedError: string | null = null;

  for (const upd of updates) {
    try {
      const outcome = await processTelegramUpdateIdempotent(db, upd, 'polling');
      if (outcome.processed) {
        processed += 1;
      }
      if (typeof upd.update_id === 'number' && upd.update_id + 1 > maxId) {
        maxId = upd.update_id + 1;
      }
    } catch (err) {
      console.error('[telegram-poller] Failed handling update:', upd.update_id, err);
      failedError =
        err instanceof Error && err.message ? err.message : 'خطا در پردازش پیام دریافتی از تلگرام.';
      // Stop advancing watermark at the first failed update so Telegram/SQLite can retry it cleanly
      break;
    }
  }

  if (maxId !== cfg.lastUpdateOffset) {
    db.prepare(
      'UPDATE telegram_config SET last_update_offset = ?, updated_at = ? WHERE id = 1'
    ).run(maxId, new Date().toISOString());
  }

  if (failedError !== null) {
    return { ok: false, processed, error: failedError };
  }

  return { ok: true, processed };
}

export function getCloudflareWorkerTemplate(): string {
  return `// Cloudflare Worker — پل امن تلگرام برای عبور از فیلترینگ و اتصال به فروشگاه
// متغیر الزامی در تنظیمات Worker (Settings -> Variables and Secrets):
// PROXY_SECRET = همان رمز امنیتی بخش پروکسی در پنل فروشگاه (برای جلوگیری از سوءاستفاده عمومی)

function timingSafeMatch(a, b) {
  const enc = new TextEncoder();
  const ab = enc.encode(String(a || ''));
  const bb = enc.encode(String(b || ''));
  if (ab.length === 0 || ab.length !== bb.length) return false;
  let diff = 0;
  for (let i = 0; i < ab.length; i++) {
    diff |= ab[i] ^ bb[i];
  }
  return diff === 0;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // مسیر خروجی امن: سایت -> Worker -> api.telegram.org
    if (url.pathname.startsWith('/bot')) {
      const configuredSecret = typeof env.PROXY_SECRET === 'string' ? env.PROXY_SECRET.trim() : '';
      if (!configuredSecret) {
        return new Response(
          JSON.stringify({ ok: false, description: 'Worker PROXY_SECRET is not configured' }),
          {
            status: 500,
            headers: { 'Content-Type': 'application/json' },
          }
        );
      }

      const supplied = request.headers.get('X-Telegram-Proxy-Secret') || '';
      if (!timingSafeMatch(supplied, configuredSecret)) {
        return new Response(JSON.stringify({ ok: false, description: 'Unauthorized proxy' }), {
          status: 401,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const upstreamUrl = 'https://api.telegram.org' + url.pathname + url.search;
      const upstreamRes = await fetch(upstreamUrl, {
        method: request.method,
        headers: { 'Content-Type': request.headers.get('Content-Type') || 'application/json' },
        body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      });

      return new Response(upstreamRes.body, {
        status: upstreamRes.status,
        headers: { 'Content-Type': upstreamRes.headers.get('Content-Type') || 'application/json' },
      });
    }

    return new Response('AvaTech Telegram Relay Active', { status: 200 });
  },
};`;
}

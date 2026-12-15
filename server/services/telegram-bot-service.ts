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
  buildDailySummaryText,
  buildOrderActionKeyboard,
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

const ORDER_STATUS_FA: Record<OrderStatus, string> = {
  pending: 'در انتظار تایید',
  processing: 'در حال آماده‌سازی',
  packed: 'بسته‌بندی شده',
  shipped: 'ارسال شده',
  delivered: 'تحویل شده',
  cancelled: 'لغو شده',
};

const ROLE_FA: Record<UserRole, string> = {
  admin: 'مدیر سیستم',
  warehouse_keeper: 'انباردار',
  customer: 'مشتری',
};

function formatToman(amount: number): string {
  return `${Math.round(amount).toLocaleString('fa-IR')} تومان`;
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
    `حساب متصل: <b>${escapeTelegramHtml(sub.fullName)}</b> (${ROLE_FA[sub.userRole] || sub.userRole})`,
    `تعداد اعلان‌های فعال برای شما: <b>${activeCount}</b> از ${allowed.length}`,
    '',
    'روی هر دکمه کلیک کنید تا همان اعلان فقط برای اکانت تلگرام خودتان فعال یا غیرفعال شود:',
  ].join('\n');
}

function toOrderText(order: Order): string {
  const itemsText = order.items
    .slice(0, 6)
    .map((item) => `• ${escapeTelegramHtml(item.productTitle)} × ${item.quantity}`)
    .join('\n');

  return [
    `📦 <b>وضعیت سفارش <code>${escapeTelegramHtml(order.orderNumber)}</code></b>`,
    `وضعیت فعلی: <b>${escapeTelegramHtml(ORDER_STATUS_FA[order.status] || order.status)}</b>`,
    `مشتری: ${escapeTelegramHtml(order.customerName)}`,
    `مبلغ کل: <b>${formatToman(order.totalAmount)}</b>`,
    order.trackingCode
      ? `کد رهگیری مرسوله: <code>${escapeTelegramHtml(order.trackingCode)}</code>`
      : 'کد رهگیری هنوز ثبت نشده است.',
    '',
    itemsText,
  ].join('\n');
}

async function sendUnlinkedPrompt(db: DatabaseSync, chatId: string): Promise<void> {
  const origin = getPublicOrigin();
  await sendTelegramMessage(db, {
    chatId,
    bypassEnabledCheck: true,
    text: [
      '👋 <b>به ربات رسمی فروشگاه آواتک خوش آمدید</b>',
      'این اکانت تلگرام هنوز به حساب کاربری شما در سایت متصل نشده است.',
      '',
      `برای اتصال، وارد حساب کاربری خود در سایت (${origin}/profile) یا پنل مدیریت شوید و دکمه «ساخت لینک اتصال به ربات تلگرام» را بزنید، سپس لینک یا کد <code>/start link_...</code> را همین‌جا ارسال کنید.`,
    ].join('\n'),
  });
}

async function sendMainMenu(
  db: DatabaseSync,
  sub: InternalSubscriberRecord,
  greetingPrefix?: string
): Promise<void> {
  const lines = [
    greetingPrefix || `سلام <b>${escapeTelegramHtml(sub.fullName)}</b>!`,
    `حساب شما با نقش <b>${ROLE_FA[sub.userRole] || sub.userRole}</b> به ربات متصل است.`,
    '',
    'از منوی پایین یا دستورهای زیر استفاده کنید:',
    '• /settings — روشن/خاموش کردن هر اعلان برای حساب خودتان',
    '• /track — پیگیری وضعیت و کد رهگیری سفارش',
    '• /stock نام کالا — استعلام سریع قیمت و موجودی',
  ];
  if (sub.userRole === 'admin' || sub.userRole === 'warehouse_keeper') {
    lines.push('• /report — دریافت فوری گزارش خلاصه فروش و انبار');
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
        ? `\n\n<b>سفارش‌های اخیر:</b>\n${recentRows
            .map(
              (r) =>
                `• <code>${escapeTelegramHtml(r.order_number)}</code> — ${ORDER_STATUS_FA[r.status] || r.status} (${formatToman(r.total_amount)})`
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

async function handleStockSearch(
  db: DatabaseSync,
  sub: InternalSubscriberRecord,
  rawQuery?: string
): Promise<void> {
  const query = (rawQuery || '').trim();
  if (!query) {
    setSubscriberPendingAction(db, sub.chatId, 'awaiting_stock_query');
    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: '🔎 نام مدل، برند یا کد SKU کالای مورد نظر را بفرستید:',
    });
    return;
  }

  const like = `%${query.replace(/[%_]/g, '')}%`;
  const rows = db
    .prepare(
      `SELECT title, slug, sku, price, discount_price, stock
       FROM products
       WHERE is_active = 1 AND (title LIKE ? OR sku LIKE ? OR brand LIKE ?)
       ORDER BY stock DESC, id DESC
       LIMIT 6`
    )
    .all(like, like, like) as Array<{
    title: string;
    slug: string;
    sku: string;
    price: number;
    discount_price: number | null;
    stock: number;
  }>;

  if (rows.length === 0) {
    await sendTelegramMessage(db, {
      chatId: sub.chatId,
      bypassEnabledCheck: true,
      text: `کالایی مطابق با «${escapeTelegramHtml(query)}» یافت نشد.`,
    });
    return;
  }

  const origin = getPublicOrigin();
  const lines = rows.map((p) => {
    const finalPrice = p.discount_price ?? p.price;
    const stockBadge = p.stock > 0 ? `✅ موجود (${p.stock} عدد)` : '❌ ناموجود';
    return [
      `• <b>${escapeTelegramHtml(p.title)}</b>`,
      `  قیمت: <b>${formatToman(finalPrice)}</b> · ${stockBadge}`,
      `  ${origin}/product/${encodeURIComponent(p.slug)}`,
    ].join('\n');
  });

  await sendTelegramMessage(db, {
    chatId: sub.chatId,
    bypassEnabledCheck: true,
    text: `🛍 <b>نتیجه جستجو برای «${escapeTelegramHtml(query)}»:</b>\n\n${lines.join('\n\n')}`,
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

    const statusBadge = isApprove
      ? `\n\n✅ <b>تایید و در سایت منتشر شد</b> (توسط ${escapeTelegramHtml(actor.fullName)})`
      : `\n\n❌ <b>رد شد</b> (توسط ${escapeTelegramHtml(actor.fullName)})`;

    if (messageId && query.message?.text) {
      await editTelegramMessageText(db, {
        chatId,
        messageId,
        text: `${escapeTelegramHtml(query.message.text)}${statusBadge}`,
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
        `ربات: @${escapeTelegramHtml(me.result.username || me.result.first_name || 'bot')}`,
        'از این لحظه اعلان‌ها و دکمه‌های مدیریتی برای شما آماده هستند.',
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

export async function pollTelegramUpdatesOnce(
  db: DatabaseSync,
  options: { timeoutSeconds?: number; signal?: AbortSignal; autoDeleteWebhook?: boolean } = {}
): Promise<{
  ok: boolean;
  processed: number;
  error?: string;
}> {
  const cfg = getEffectiveTelegramConfig(db);
  if (!cfg.botToken) {
    return { ok: false, processed: 0, error: 'ابتدا توکن ربات را وارد و ذخیره کنید.' };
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

  for (const upd of updates) {
    try {
      await handleTelegramUpdate(db, upd);
    } catch (err) {
      console.error('[telegram-poller] Failed handling update:', upd.update_id, err);
    }
    processed += 1;
    if (upd.update_id + 1 > maxId) {
      maxId = upd.update_id + 1;
    }
  }

  if (maxId !== cfg.lastUpdateOffset) {
    db.prepare(
      'UPDATE telegram_config SET last_update_offset = ?, updated_at = ? WHERE id = 1'
    ).run(maxId, new Date().toISOString());
  }

  return { ok: true, processed };
}

export function getCloudflareWorkerTemplate(): string {
  return `// Cloudflare Worker — پل امن تلگرام برای عبور از فیلترینگ و اتصال به فروشگاه
// متغیر اختیاری در تنظیمات Worker (Environment Variables):
// PROXY_SECRET = همان رمز اختیاری بخش پروکسی در پنل فروشگاه

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // 1) مسیر خروجی: سایت -> Worker -> api.telegram.org
    if (url.pathname.startsWith('/bot')) {
      if (env.PROXY_SECRET) {
        const supplied = request.headers.get('X-Telegram-Proxy-Secret') || '';
        if (supplied !== env.PROXY_SECRET) {
          return new Response(JSON.stringify({ ok: false, description: 'Unauthorized proxy' }), {
            status: 401,
            headers: { 'Content-Type': 'application/json' },
          });
        }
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

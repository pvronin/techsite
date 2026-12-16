import type { DatabaseSync } from 'node:sqlite';
import { getPublicOrigin } from '../config/env';
import { initializeTelegramSchema } from '../db/telegram-schema';
import type { TelegramAdminConfig, TelegramDeliveryLog } from '../../src/shared/types';
import type { TelegramConnectionMode, TelegramReceiveMode } from '../../src/shared/telegram';
import {
  decryptTelegramSecret,
  encryptTelegramSecret,
  maskTelegramSecret,
} from '../utils/telegram-crypto';

export interface TelegramConfigRow {
  id: number;
  enabled: number;
  connection_mode: TelegramConnectionMode;
  receive_mode?: TelegramReceiveMode;
  bot_token_enc: string;
  bot_username: string;
  proxy_url: string;
  proxy_secret_enc: string;
  webhook_secret_enc: string;
  store_channel_id: string;
  nightly_report_hour: number;
  nightly_report_minute: number;
  last_nightly_report_date: string | null;
  last_update_offset: number;
  channel_auto_post_campaigns: number;
  channel_auto_post_coupons: number;
  updated_at: string;
}

export interface EffectiveTelegramConfig {
  enabled: boolean;
  connectionMode: TelegramConnectionMode;
  receiveMode: TelegramReceiveMode;
  botToken: string;
  botTokenSource: 'env' | 'panel' | 'none';
  botUsername: string;
  proxyUrl: string;
  proxySecret: string;
  webhookSecret: string;
  storeChannelId: string;
  nightlyReportHour: number;
  nightlyReportMinute: number;
  lastNightlyReportDate: string | null;
  lastUpdateOffset: number;
  channelAutoPostCampaigns: boolean;
  channelAutoPostCoupons: boolean;
  updatedAt: string;
}

export interface TelegramApiResponse<T = unknown> {
  ok: boolean;
  result?: T;
  description?: string;
  error_code?: number;
}

export interface TelegramInlineButton {
  text: string;
  callback_data?: string;
  url?: string;
}

export interface TelegramInlineKeyboardMarkup {
  inline_keyboard: TelegramInlineButton[][];
}

export interface TelegramReplyKeyboardMarkup {
  keyboard: Array<Array<{ text: string }>>;
  resize_keyboard?: boolean;
  is_persistent?: boolean;
}

export function normalizeTelegramProxyUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('آدرس Cloudflare Worker یا پروکسی معتبر نیست.');
  }
  const hostname = parsed.hostname.toLowerCase();
  const isLocal = hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  if (parsed.protocol !== 'https:' && !(isLocal && parsed.protocol === 'http:')) {
    throw new Error('آدرس واسط تلگرام باید با https:// شروع شود.');
  }
  if (parsed.username || parsed.password) {
    throw new Error('آدرس واسط نباید شامل نام کاربری یا رمز عبور در URL باشد.');
  }
  if (
    !isLocal &&
    (hostname.endsWith('.local') ||
      hostname === '169.254.169.254' ||
      hostname.startsWith('10.') ||
      hostname.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(hostname))
  ) {
    throw new Error('استفاده از آدرس شبکه داخلی برای پروکسی تلگرام مجاز نیست.');
  }
  return `${parsed.origin}${parsed.pathname.replace(/\/+$/, '')}`;
}

export function normalizeTelegramUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^A-Za-z0-9_]/g, '')
    .slice(0, 64);
}

export function isValidTelegramChatId(value: string): boolean {
  const clean = value.trim();
  return /^-?\d{5,20}$/.test(clean) || /^@[A-Za-z][A-Za-z0-9_]{3,63}$/.test(clean);
}

export function getTelegramConfigRow(db: DatabaseSync): TelegramConfigRow {
  initializeTelegramSchema(db);
  return db
    .prepare('SELECT * FROM telegram_config WHERE id = 1')
    .get() as unknown as TelegramConfigRow;
}

export function getEffectiveTelegramConfig(db: DatabaseSync): EffectiveTelegramConfig {
  const row = getTelegramConfigRow(db);
  const envToken = process.env.TELEGRAM_BOT_TOKEN?.trim() || '';
  const panelToken = decryptTelegramSecret(row.bot_token_enc);
  const botToken = envToken || panelToken;
  const botTokenSource: 'env' | 'panel' | 'none' = envToken ? 'env' : panelToken ? 'panel' : 'none';

  const envMode = process.env.TELEGRAM_CONNECTION_MODE?.trim();
  const connectionMode: TelegramConnectionMode =
    row.connection_mode === 'cloudflare_worker' ||
    (row.connection_mode === 'direct' && !row.proxy_url && envMode === 'cloudflare_worker')
      ? 'cloudflare_worker'
      : row.connection_mode;

  const proxyUrl = row.proxy_url.trim() || process.env.TELEGRAM_PROXY_URL?.trim() || '';
  const proxySecret =
    decryptTelegramSecret(row.proxy_secret_enc) || process.env.TELEGRAM_PROXY_SECRET?.trim() || '';
  const webhookSecret =
    decryptTelegramSecret(row.webhook_secret_enc) ||
    process.env.TELEGRAM_WEBHOOK_SECRET?.trim() ||
    '';
  const botUsername = normalizeTelegramUsername(
    row.bot_username || process.env.TELEGRAM_BOT_USERNAME || ''
  );
  const storeChannelId =
    row.store_channel_id.trim() || process.env.TELEGRAM_STORE_CHANNEL_ID?.trim() || '';

  const envReceiveMode = process.env.TELEGRAM_RECEIVE_MODE?.trim();
  const receiveMode: TelegramReceiveMode =
    row.receive_mode === 'webhook'
      ? 'webhook'
      : row.receive_mode === 'polling'
        ? 'polling'
        : envReceiveMode === 'webhook'
          ? 'webhook'
          : 'polling';

  return {
    enabled: row.enabled === 1,
    connectionMode,
    receiveMode,
    botToken,
    botTokenSource,
    botUsername,
    proxyUrl,
    proxySecret,
    webhookSecret,
    storeChannelId,
    nightlyReportHour: row.nightly_report_hour,
    nightlyReportMinute: row.nightly_report_minute,
    lastNightlyReportDate: row.last_nightly_report_date,
    lastUpdateOffset: row.last_update_offset,
    channelAutoPostCampaigns: row.channel_auto_post_campaigns === 1,
    channelAutoPostCoupons: row.channel_auto_post_coupons === 1,
    updatedAt: row.updated_at,
  };
}

export function getTelegramAdminConfigView(db: DatabaseSync): TelegramAdminConfig {
  const cfg = getEffectiveTelegramConfig(db);
  const origin = getPublicOrigin();
  const webhookPath = '/api/telegram/webhook';
  const hasCronSecret =
    (process.env.CRON_SECRET?.trim() || process.env.SUPPLIER_SYNC_SECRET?.trim() || '').length >=
    32;

  return {
    enabled: cfg.enabled,
    connectionMode: cfg.connectionMode,
    receiveMode: cfg.receiveMode,
    botUsername: cfg.botUsername,
    proxyUrl: cfg.proxyUrl,
    storeChannelId: cfg.storeChannelId,
    nightlyReportHour: cfg.nightlyReportHour,
    nightlyReportMinute: cfg.nightlyReportMinute,
    lastNightlyReportDate: cfg.lastNightlyReportDate,
    channelAutoPostCampaigns: cfg.channelAutoPostCampaigns,
    channelAutoPostCoupons: cfg.channelAutoPostCoupons,
    hasBotToken: Boolean(cfg.botToken),
    botTokenMasked: cfg.botToken ? maskTelegramSecret(cfg.botToken) : '',
    botTokenSource: cfg.botTokenSource,
    hasProxySecret: Boolean(cfg.proxySecret),
    hasWebhookSecret: Boolean(cfg.webhookSecret),
    hasCronSecret,
    webhookPath,
    recommendedWebhookUrl: `${origin}${webhookPath}`,
    updatedAt: cfg.updatedAt,
  };
}

export function updateTelegramAdminConfig(
  db: DatabaseSync,
  raw: Record<string, unknown>
): TelegramAdminConfig {
  initializeTelegramSchema(db);
  const current = getTelegramConfigRow(db);

  const enabled = raw.enabled !== undefined ? (raw.enabled ? 1 : 0) : current.enabled;
  const connectionMode: TelegramConnectionMode =
    raw.connectionMode === 'cloudflare_worker' || raw.connectionMode === 'direct'
      ? raw.connectionMode
      : current.connection_mode;
  const receiveMode: TelegramReceiveMode =
    raw.receiveMode === 'polling' || raw.receiveMode === 'webhook'
      ? raw.receiveMode
      : current.receive_mode === 'webhook'
        ? 'webhook'
        : 'polling';

  let nextProxyUrl = current.proxy_url;
  if (typeof raw.proxyUrl === 'string') {
    nextProxyUrl = raw.proxyUrl.trim() ? normalizeTelegramProxyUrl(raw.proxyUrl) : '';
  }

  if (connectionMode === 'cloudflare_worker' && !nextProxyUrl && !process.env.TELEGRAM_PROXY_URL) {
    throw new Error('در حالت Cloudflare Worker، وارد کردن آدرس ورکر الزامی است.');
  }

  let nextBotTokenEnc = current.bot_token_enc;
  if (raw.clearBotToken === true) {
    nextBotTokenEnc = '';
  } else if (typeof raw.botToken === 'string' && raw.botToken.trim()) {
    const cleanToken = raw.botToken.trim();
    if (!/^\d{5,15}:[A-Za-z0-9_-]{20,}$/.test(cleanToken)) {
      throw new Error('فرمت توکن ربات تلگرام معتبر نیست (مثال: 123456789:AAH...).');
    }
    nextBotTokenEnc = encryptTelegramSecret(cleanToken);
  }

  let nextProxySecretEnc = current.proxy_secret_enc;
  if (raw.clearProxySecret === true) {
    nextProxySecretEnc = '';
  } else if (typeof raw.proxySecret === 'string' && raw.proxySecret.trim()) {
    const cleanProxySecret = raw.proxySecret.trim().slice(0, 200);
    if (cleanProxySecret.length < 8) {
      throw new Error('رمز امنیتی پروکسی Cloudflare Worker باید حداقل ۸ کاراکتر باشد.');
    }
    nextProxySecretEnc = encryptTelegramSecret(cleanProxySecret);
  }

  if (
    connectionMode === 'cloudflare_worker' &&
    !nextProxySecretEnc &&
    !(process.env.TELEGRAM_PROXY_SECRET || '').trim()
  ) {
    throw new Error(
      'در حالت Cloudflare Worker، تنظیم رمز امنیتی پروکسی (PROXY_SECRET) برای جلوگیری از سوءاستفاده عمومی الزامی است.'
    );
  }

  let nextWebhookSecretEnc = current.webhook_secret_enc;
  if (raw.clearWebhookSecret === true) {
    nextWebhookSecretEnc = '';
  } else if (typeof raw.webhookSecret === 'string' && raw.webhookSecret.trim()) {
    const cleanSecret = raw.webhookSecret.trim();
    if (!/^[A-Za-z0-9_-]{12,256}$/.test(cleanSecret)) {
      throw new Error(
        'رمز وب‌هوک باید بین ۱۲ تا ۲۵۶ کاراکتر شامل حروف انگلیسی، عدد، خط تیره یا آندرلاین باشد.'
      );
    }
    nextWebhookSecretEnc = encryptTelegramSecret(cleanSecret);
  }

  const nextBotUsername =
    typeof raw.botUsername === 'string'
      ? normalizeTelegramUsername(raw.botUsername)
      : current.bot_username;

  let nextChannelId = current.store_channel_id;
  if (typeof raw.storeChannelId === 'string') {
    const trimmed = raw.storeChannelId.trim();
    if (trimmed && !isValidTelegramChatId(trimmed)) {
      throw new Error('شناسه کانال فروشگاه باید با @ یا عدد منفی (مثل -1001234567890) باشد.');
    }
    nextChannelId = trimmed;
  }

  const nextHour =
    raw.nightlyReportHour !== undefined
      ? Math.max(0, Math.min(23, Math.trunc(Number(raw.nightlyReportHour) || 0)))
      : current.nightly_report_hour;
  const nextMinute =
    raw.nightlyReportMinute !== undefined
      ? Math.max(0, Math.min(59, Math.trunc(Number(raw.nightlyReportMinute) || 0)))
      : current.nightly_report_minute;

  const autoCampaigns =
    raw.channelAutoPostCampaigns !== undefined
      ? raw.channelAutoPostCampaigns
        ? 1
        : 0
      : current.channel_auto_post_campaigns;
  const autoCoupons =
    raw.channelAutoPostCoupons !== undefined
      ? raw.channelAutoPostCoupons
        ? 1
        : 0
      : current.channel_auto_post_coupons;

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE telegram_config SET
      enabled = ?,
      connection_mode = ?,
      receive_mode = ?,
      bot_token_enc = ?,
      bot_username = ?,
      proxy_url = ?,
      proxy_secret_enc = ?,
      webhook_secret_enc = ?,
      store_channel_id = ?,
      nightly_report_hour = ?,
      nightly_report_minute = ?,
      channel_auto_post_campaigns = ?,
      channel_auto_post_coupons = ?,
      updated_at = ?
     WHERE id = 1`
  ).run(
    enabled,
    connectionMode,
    receiveMode,
    nextBotTokenEnc,
    nextBotUsername,
    nextProxyUrl,
    nextProxySecretEnc,
    nextWebhookSecretEnc,
    nextChannelId,
    nextHour,
    nextMinute,
    autoCampaigns,
    autoCoupons,
    now
  );

  return getTelegramAdminConfigView(db);
}

export function recordTelegramDeliveryLog(
  db: DatabaseSync,
  entry: {
    eventType: string;
    chatId: string;
    status: 'sent' | 'failed' | 'skipped';
    summary: string;
    errorMessage?: string | null;
  }
): void {
  try {
    initializeTelegramSchema(db);
    db.prepare(
      `INSERT INTO telegram_delivery_logs (event_type, chat_id, status, summary, error_message, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(
      entry.eventType.slice(0, 64),
      entry.chatId.slice(0, 64),
      entry.status,
      entry.summary.slice(0, 300),
      entry.errorMessage ? entry.errorMessage.slice(0, 400) : null,
      new Date().toISOString()
    );
    db.prepare(
      `DELETE FROM telegram_delivery_logs WHERE id NOT IN (
        SELECT id FROM telegram_delivery_logs ORDER BY id DESC LIMIT 200
      )`
    ).run();
  } catch {
    // Logging should never crash request flow
  }
}

export function listTelegramDeliveryLogs(db: DatabaseSync, limit = 40): TelegramDeliveryLog[] {
  initializeTelegramSchema(db);
  const rows = db
    .prepare(
      `SELECT id, event_type, chat_id, status, summary, error_message, created_at
       FROM telegram_delivery_logs
       ORDER BY id DESC
       LIMIT ?`
    )
    .all(Math.max(1, Math.min(100, limit))) as unknown as Array<{
    id: number;
    event_type: string;
    chat_id: string;
    status: 'sent' | 'failed' | 'skipped';
    summary: string;
    error_message: string | null;
    created_at: string;
  }>;

  return rows.map((row) => ({
    id: row.id,
    eventType: row.event_type,
    chatId: row.chat_id,
    status: row.status,
    summary: row.summary,
    errorMessage: row.error_message,
    createdAt: row.created_at,
  }));
}

export async function callTelegramApi<T = unknown>(
  db: DatabaseSync,
  method: string,
  payload?: Record<string, unknown>,
  options: { timeoutMs?: number; bypassEnabledCheck?: boolean; signal?: AbortSignal } = {}
): Promise<TelegramApiResponse<T>> {
  const cfg = getEffectiveTelegramConfig(db);
  if (!options.bypassEnabledCheck && !cfg.enabled) {
    return { ok: false, description: 'اتصال ربات تلگرام در تنظیمات غیرفعال است.' };
  }
  if (!cfg.botToken) {
    return { ok: false, description: 'توکن ربات تلگرام تنظیم نشده است.' };
  }

  const useWorker = cfg.connectionMode === 'cloudflare_worker' && Boolean(cfg.proxyUrl);
  const baseUrl = useWorker ? cfg.proxyUrl.replace(/\/+$/, '') : 'https://api.telegram.org';
  const endpoint = `${baseUrl}/bot${cfg.botToken}/${method}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (useWorker && cfg.proxySecret) {
    headers['X-Telegram-Proxy-Secret'] = cfg.proxySecret;
  }

  try {
    const timeoutSignal = AbortSignal.timeout(options.timeoutMs ?? 6000);
    const signal = options.signal
      ? AbortSignal.any([timeoutSignal, options.signal])
      : timeoutSignal;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload ?? {}),
      signal,
    });

    const text = await response.text();
    let parsed: TelegramApiResponse<T>;
    try {
      parsed = JSON.parse(text) as TelegramApiResponse<T>;
    } catch {
      return {
        ok: false,
        error_code: response.status,
        description: `پاسخ نامعتبر از سرور تلگرام (HTTP ${response.status})`,
      };
    }
    return parsed;
  } catch (err) {
    return {
      ok: false,
      description: err instanceof Error ? err.message : 'خطای شبکه هنگام برقراری ارتباط با تلگرام',
    };
  }
}

export async function sendTelegramMessage(
  db: DatabaseSync,
  params: {
    chatId: string;
    text: string;
    replyMarkup?: TelegramInlineKeyboardMarkup | TelegramReplyKeyboardMarkup;
    eventType?: string;
    summary?: string;
    bypassEnabledCheck?: boolean;
  }
): Promise<{ ok: boolean; messageId?: number; error?: string }> {
  const res = await callTelegramApi<{ message_id: number }>(
    db,
    'sendMessage',
    {
      chat_id: params.chatId,
      text: params.text.slice(0, 4096),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
    },
    { bypassEnabledCheck: params.bypassEnabledCheck }
  );

  if (params.eventType) {
    recordTelegramDeliveryLog(db, {
      eventType: params.eventType,
      chatId: params.chatId,
      status: res.ok ? 'sent' : 'failed',
      summary: params.summary || params.eventType,
      errorMessage: res.ok ? null : res.description || 'ارسال ناموفق',
    });
  }

  return res.ok
    ? { ok: true, messageId: res.result?.message_id }
    : { ok: false, error: res.description || 'خطا در ارسال پیام تلگرام' };
}

export async function editTelegramMessageText(
  db: DatabaseSync,
  params: {
    chatId: string | number;
    messageId: number;
    text: string;
    replyMarkup?: TelegramInlineKeyboardMarkup;
  }
): Promise<boolean> {
  const res = await callTelegramApi(
    db,
    'editMessageText',
    {
      chat_id: params.chatId,
      message_id: params.messageId,
      text: params.text.slice(0, 4096),
      parse_mode: 'HTML',
      disable_web_page_preview: true,
      ...(params.replyMarkup ? { reply_markup: params.replyMarkup } : {}),
    },
    { bypassEnabledCheck: true }
  );
  return res.ok;
}

export async function editTelegramMessageReplyMarkup(
  db: DatabaseSync,
  params: {
    chatId: string | number;
    messageId: number;
    replyMarkup?: TelegramInlineKeyboardMarkup;
  }
): Promise<boolean> {
  const res = await callTelegramApi(
    db,
    'editMessageReplyMarkup',
    {
      chat_id: params.chatId,
      message_id: params.messageId,
      reply_markup: params.replyMarkup ?? { inline_keyboard: [] },
    },
    { bypassEnabledCheck: true }
  );
  return res.ok;
}

export async function answerTelegramCallbackQuery(
  db: DatabaseSync,
  callbackQueryId: string,
  text?: string,
  showAlert = false
): Promise<void> {
  await callTelegramApi(
    db,
    'answerCallbackQuery',
    {
      callback_query_id: callbackQueryId,
      ...(text ? { text: text.slice(0, 190) } : {}),
      show_alert: showAlert,
    },
    { bypassEnabledCheck: true, timeoutMs: 4000 }
  );
}

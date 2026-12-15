import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { initializeTelegramSchema } from '../db/telegram-schema';
import type { TelegramLinkInfo, TelegramSubscriber, UserRole } from '../../src/shared/types';
import {
  applyTelegramPreferencePreset,
  isTelegramEventAllowedForRole,
  resolveTelegramPreferences,
  toggleTelegramPreference,
  type TelegramEventKey,
} from '../../src/shared/telegram';
import { getEffectiveTelegramConfig, isValidTelegramChatId } from './telegram-transport';

interface RawSubscriberJoinedRow {
  id: number;
  user_id: number;
  chat_id: string;
  telegram_username: string;
  display_label: string;
  is_active: number;
  preferences_json: string;
  pending_action: string | null;
  linked_at: string;
  updated_at: string;
  username: string;
  full_name: string;
  user_role: UserRole;
  user_is_active: number;
}

export interface InternalSubscriberRecord extends TelegramSubscriber {
  pendingAction: string | null;
  userIsActive: boolean;
}

function parsePreferencesJson(raw: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(raw || '{}');
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

function mapSubscriberRow(row: RawSubscriberJoinedRow): InternalSubscriberRecord {
  const resolved = resolveTelegramPreferences(
    row.user_role,
    parsePreferencesJson(row.preferences_json)
  );
  return {
    id: row.id,
    userId: row.user_id,
    username: row.username,
    fullName: row.full_name,
    userRole: row.user_role,
    chatId: row.chat_id,
    telegramUsername: row.telegram_username,
    displayLabel: row.display_label || row.full_name || row.username,
    isActive: row.is_active === 1,
    preferences: resolved,
    linkedAt: row.linked_at,
    updatedAt: row.updated_at,
    pendingAction: row.pending_action,
    userIsActive: row.user_is_active === 1,
  };
}

export function hashPairingToken(token: string): string {
  return crypto.createHash('sha256').update(token.trim()).digest('hex');
}

export function createTelegramLinkToken(db: DatabaseSync, userId: number): TelegramLinkInfo {
  initializeTelegramSchema(db);
  const token = crypto.randomBytes(12).toString('base64url');
  const tokenHash = hashPairingToken(token);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 15 * 60 * 1000).toISOString();

  db.prepare('DELETE FROM telegram_link_tokens WHERE user_id = ? OR expires_at <= ?').run(
    userId,
    now.toISOString()
  );
  db.prepare(
    'INSERT INTO telegram_link_tokens (token_hash, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)'
  ).run(tokenHash, userId, expiresAt, now.toISOString());

  const cfg = getEffectiveTelegramConfig(db);
  const code = `link_${token}`;
  const command = `/start ${code}`;
  const deepLinkUrl = cfg.botUsername ? `https://t.me/${cfg.botUsername}?start=${code}` : null;

  return {
    code,
    command,
    deepLinkUrl,
    expiresAt,
  };
}

export function consumeTelegramLinkToken(
  db: DatabaseSync,
  rawTokenOrCode: string,
  telegramChat: { chatId: string; telegramUsername?: string; displayLabel?: string }
): { ok: true; subscriber: InternalSubscriberRecord } | { ok: false; error: string } {
  initializeTelegramSchema(db);
  const cleanCode = rawTokenOrCode.trim().replace(/^link_/i, '');
  if (!cleanCode || cleanCode.length < 8) {
    return { ok: false, error: 'کد اتصال معتبر نیست.' };
  }

  const nowIso = new Date().toISOString();
  const tokenHash = hashPairingToken(cleanCode);
  const row = db
    .prepare('SELECT user_id, expires_at FROM telegram_link_tokens WHERE token_hash = ? LIMIT 1')
    .get(tokenHash) as { user_id: number; expires_at: string } | undefined;

  if (!row) {
    return { ok: false, error: 'این کد اتصال نامعتبر است یا قبلاً استفاده شده است.' };
  }
  if (row.expires_at <= nowIso) {
    db.prepare('DELETE FROM telegram_link_tokens WHERE token_hash = ?').run(tokenHash);
    return { ok: false, error: 'مهلت این کد اتصال تمام شده است. لطفاً لینک جدیدی بسازید.' };
  }

  const user = db
    .prepare('SELECT id, username, full_name, role, is_active FROM users WHERE id = ? LIMIT 1')
    .get(row.user_id) as
    | { id: number; username: string; full_name: string; role: UserRole; is_active: number }
    | undefined;

  if (!user || user.is_active !== 1) {
    db.prepare('DELETE FROM telegram_link_tokens WHERE token_hash = ?').run(tokenHash);
    return { ok: false, error: 'حساب کاربری مرتبط فعال نیست.' };
  }

  db.prepare('DELETE FROM telegram_link_tokens WHERE token_hash = ?').run(tokenHash);

  const subscriber = upsertTelegramSubscriberBinding(db, {
    userId: user.id,
    chatId: telegramChat.chatId,
    telegramUsername: telegramChat.telegramUsername || '',
    displayLabel: telegramChat.displayLabel || user.full_name || user.username,
    isActive: true,
  });

  return { ok: true, subscriber };
}

export function upsertTelegramSubscriberBinding(
  db: DatabaseSync,
  params: {
    userId: number;
    chatId: string;
    telegramUsername?: string;
    displayLabel?: string;
    isActive?: boolean;
  }
): InternalSubscriberRecord {
  initializeTelegramSchema(db);
  const cleanChatId = params.chatId.trim();
  if (!isValidTelegramChatId(cleanChatId)) {
    throw new Error('شناسه چت تلگرام (Chat ID) معتبر نیست.');
  }

  const user = db
    .prepare('SELECT id, username, full_name, role FROM users WHERE id = ? LIMIT 1')
    .get(params.userId) as
    { id: number; username: string; full_name: string; role: UserRole } | undefined;
  if (!user) {
    throw new Error('کاربر مورد نظر در سیستم یافت نشد.');
  }

  const existingByUser = db
    .prepare('SELECT preferences_json FROM telegram_subscribers WHERE user_id = ? LIMIT 1')
    .get(params.userId) as { preferences_json: string } | undefined;

  const existingPrefs = existingByUser ? parsePreferencesJson(existingByUser.preferences_json) : {};
  const nextPrefs = resolveTelegramPreferences(user.role, existingPrefs);

  // If this chat_id was previously bound to another user, reassign cleanly.
  db.prepare('DELETE FROM telegram_subscribers WHERE chat_id = ? AND user_id != ?').run(
    cleanChatId,
    params.userId
  );

  const now = new Date().toISOString();
  const label = (params.displayLabel || user.full_name || user.username).trim().slice(0, 120);
  const tgUsername = (params.telegramUsername || '').trim().replace(/^@+/, '').slice(0, 64);

  db.prepare(
    `INSERT INTO telegram_subscribers (
      user_id, chat_id, telegram_username, display_label, is_active, preferences_json,
      pending_action, linked_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?)
    ON CONFLICT(user_id) DO UPDATE SET
      chat_id = excluded.chat_id,
      telegram_username = CASE WHEN excluded.telegram_username != '' THEN excluded.telegram_username ELSE telegram_subscribers.telegram_username END,
      display_label = excluded.display_label,
      is_active = excluded.is_active,
      preferences_json = excluded.preferences_json,
      pending_action = NULL,
      updated_at = excluded.updated_at`
  ).run(
    params.userId,
    cleanChatId,
    tgUsername,
    label,
    params.isActive !== false ? 1 : 0,
    JSON.stringify(nextPrefs),
    now,
    now
  );

  return getSubscriberByUserId(db, params.userId)!;
}

const BASE_SUBSCRIBER_SELECT = `
  SELECT s.*, u.username, u.full_name, u.role AS user_role, u.is_active AS user_is_active
  FROM telegram_subscribers s
  JOIN users u ON u.id = s.user_id
`;

export function listTelegramSubscribers(db: DatabaseSync): InternalSubscriberRecord[] {
  initializeTelegramSchema(db);
  const rows = db
    .prepare(
      `${BASE_SUBSCRIBER_SELECT}
       ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'warehouse_keeper' THEN 1 ELSE 2 END, s.id DESC`
    )
    .all() as unknown as RawSubscriberJoinedRow[];
  return rows.map(mapSubscriberRow);
}

export function getSubscriberByChatId(
  db: DatabaseSync,
  chatId: string | number
): InternalSubscriberRecord | null {
  initializeTelegramSchema(db);
  const row = db
    .prepare(`${BASE_SUBSCRIBER_SELECT} WHERE s.chat_id = ? LIMIT 1`)
    .get(String(chatId)) as unknown as RawSubscriberJoinedRow | undefined;
  return row ? mapSubscriberRow(row) : null;
}

export function getSubscriberByUserId(
  db: DatabaseSync,
  userId: number
): InternalSubscriberRecord | null {
  initializeTelegramSchema(db);
  const row = db
    .prepare(`${BASE_SUBSCRIBER_SELECT} WHERE s.user_id = ? LIMIT 1`)
    .get(userId) as unknown as RawSubscriberJoinedRow | undefined;
  return row ? mapSubscriberRow(row) : null;
}

export function setSubscriberPendingAction(
  db: DatabaseSync,
  chatId: string | number,
  pendingAction: string | null
): void {
  initializeTelegramSchema(db);
  db.prepare(
    'UPDATE telegram_subscribers SET pending_action = ?, updated_at = ? WHERE chat_id = ?'
  ).run(pendingAction, new Date().toISOString(), String(chatId));
}

export function toggleSubscriberPreferenceByChatId(
  db: DatabaseSync,
  chatId: string | number,
  eventKey: TelegramEventKey
): {
  subscriber: InternalSubscriberRecord;
  enabled: boolean;
  changed: boolean;
} | null {
  const subscriber = getSubscriberByChatId(db, chatId);
  if (!subscriber || !subscriber.userIsActive) return null;

  const toggled = toggleTelegramPreference(subscriber.userRole, subscriber.preferences, eventKey);
  if (toggled.changed) {
    db.prepare(
      'UPDATE telegram_subscribers SET preferences_json = ?, updated_at = ? WHERE id = ?'
    ).run(JSON.stringify(toggled.preferences), new Date().toISOString(), subscriber.id);
  }

  return {
    subscriber: getSubscriberByChatId(db, chatId)!,
    enabled: toggled.enabled,
    changed: toggled.changed,
  };
}

export function applySubscriberPresetByChatId(
  db: DatabaseSync,
  chatId: string | number,
  preset: 'all' | 'orders_only' | 'none'
): InternalSubscriberRecord | null {
  const subscriber = getSubscriberByChatId(db, chatId);
  if (!subscriber || !subscriber.userIsActive) return null;

  const nextPrefs = applyTelegramPreferencePreset(subscriber.userRole, preset);
  db.prepare(
    'UPDATE telegram_subscribers SET preferences_json = ?, updated_at = ? WHERE id = ?'
  ).run(JSON.stringify(nextPrefs), new Date().toISOString(), subscriber.id);

  return getSubscriberByChatId(db, chatId);
}

export function updateTelegramSubscriberById(
  db: DatabaseSync,
  subscriberId: number,
  payload: {
    isActive?: boolean;
    displayLabel?: string;
    preferences?: Record<string, unknown>;
  }
): InternalSubscriberRecord | null {
  initializeTelegramSchema(db);
  const existingRow = db
    .prepare(`${BASE_SUBSCRIBER_SELECT} WHERE s.id = ? LIMIT 1`)
    .get(subscriberId) as unknown as RawSubscriberJoinedRow | undefined;
  if (!existingRow) return null;

  const current = mapSubscriberRow(existingRow);
  const nextActive =
    payload.isActive !== undefined ? (payload.isActive ? 1 : 0) : existingRow.is_active;
  const nextLabel =
    typeof payload.displayLabel === 'string' && payload.displayLabel.trim()
      ? payload.displayLabel.trim().slice(0, 120)
      : current.displayLabel;
  const nextPrefs =
    payload.preferences !== undefined
      ? resolveTelegramPreferences(current.userRole, {
          ...current.preferences,
          ...payload.preferences,
        })
      : current.preferences;

  db.prepare(
    `UPDATE telegram_subscribers
     SET is_active = ?, display_label = ?, preferences_json = ?, updated_at = ?
     WHERE id = ?`
  ).run(nextActive, nextLabel, JSON.stringify(nextPrefs), new Date().toISOString(), subscriberId);

  const updatedRow = db
    .prepare(`${BASE_SUBSCRIBER_SELECT} WHERE s.id = ? LIMIT 1`)
    .get(subscriberId) as unknown as RawSubscriberJoinedRow | undefined;
  return updatedRow ? mapSubscriberRow(updatedRow) : null;
}

export function deleteTelegramSubscriberById(db: DatabaseSync, subscriberId: number): boolean {
  initializeTelegramSchema(db);
  const res = db.prepare('DELETE FROM telegram_subscribers WHERE id = ?').run(subscriberId);
  return Number(res.changes) > 0;
}

export function unlinkTelegramSubscriberByUserId(db: DatabaseSync, userId: number): boolean {
  initializeTelegramSchema(db);
  const res = db.prepare('DELETE FROM telegram_subscribers WHERE user_id = ?').run(userId);
  return Number(res.changes) > 0;
}

export function findSubscribersForTelegramEvent(
  db: DatabaseSync,
  eventKey: TelegramEventKey,
  options: { userId?: number } = {}
): InternalSubscriberRecord[] {
  initializeTelegramSchema(db);
  if (options.userId !== undefined) {
    const sub = getSubscriberByUserId(db, options.userId);
    if (
      !sub ||
      !sub.isActive ||
      !sub.userIsActive ||
      !isTelegramEventAllowedForRole(sub.userRole, eventKey) ||
      sub.preferences[eventKey] !== true
    ) {
      return [];
    }
    return [sub];
  }

  const all = listTelegramSubscribers(db);
  return all.filter(
    (sub) =>
      sub.isActive &&
      sub.userIsActive &&
      isTelegramEventAllowedForRole(sub.userRole, eventKey) &&
      sub.preferences[eventKey] === true
  );
}

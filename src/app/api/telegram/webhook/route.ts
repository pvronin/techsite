import { NextResponse } from 'next/server';
import { getServerContext } from '../../../../../server/db/bootstrap';
import { parseJsonBodyWithLimit } from '../../../../../server/next/route-helpers';
import { getEffectiveTelegramConfig } from '../../../../../server/services/telegram-transport';
import {
  processTelegramUpdateIdempotent,
  type TelegramUpdate,
} from '../../../../../server/services/telegram-bot-service';
import { timingSafeTokenEqual } from '../../../../../server/utils/telegram-crypto';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json({ ok: true });
}

export async function POST(request: Request) {
  const { db } = getServerContext();
  const cfg = getEffectiveTelegramConfig(db);

  if (!cfg.enabled || cfg.receiveMode !== 'webhook') {
    return NextResponse.json(
      { error: 'دریافت پیام از طریق Webhook در تنظیمات ربات غیرفعال است.' },
      { status: 403 }
    );
  }

  if (!cfg.webhookSecret) {
    return NextResponse.json(
      { error: 'رمز امنیتی Webhook تلگرام هنوز تنظیم نشده است.' },
      { status: 401 }
    );
  }

  const suppliedSecret = request.headers.get('x-telegram-bot-api-secret-token') || '';
  if (!timingSafeTokenEqual(suppliedSecret, cfg.webhookSecret)) {
    return NextResponse.json({ error: 'درخواست نامعتبر است.' }, { status: 401 });
  }

  const parsed = await parseJsonBodyWithLimit(request, 256 * 1024);
  if ('errorResponse' in parsed) {
    return parsed.errorResponse;
  }

  const payload = parsed.data;
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return NextResponse.json({ error: 'ساختار پیام نامعتبر است.' }, { status: 400 });
  }

  const updateId = Number((payload as { update_id?: unknown }).update_id);
  if (!Number.isSafeInteger(updateId) || updateId <= 0) {
    return NextResponse.json(
      { error: 'شناسه پیام تلگرام (update_id) نامعتبر است.' },
      { status: 400 }
    );
  }

  try {
    const result = await processTelegramUpdateIdempotent(db, payload as TelegramUpdate, 'webhook');
    return NextResponse.json({ ok: true, duplicate: result.duplicate });
  } catch (error) {
    console.error('[telegram-webhook] handleTelegramUpdate failed:', error);
    return NextResponse.json({ ok: false, error: 'خطا در پردازش پیام تلگرام.' }, { status: 500 });
  }
}

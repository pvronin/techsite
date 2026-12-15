import { NextResponse } from 'next/server';
import { getServerContext } from '../../../../../server/db/bootstrap';
import {
  parseAuthenticatedMutation,
  requireAuthUser,
  verifyNextCsrfOrigin,
} from '../../../../../server/next/route-helpers';
import { getEffectiveTelegramConfig } from '../../../../../server/services/telegram-transport';
import {
  createTelegramLinkToken,
  getSubscriberByUserId,
  unlinkTelegramSubscriberByUserId,
} from '../../../../../server/services/telegram-subscribers';
import type { TelegramProfileStatus } from '../../../../../src/shared/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { db } = getServerContext();
  const cfg = getEffectiveTelegramConfig(db);
  const sub = getSubscriberByUserId(db, auth.user.id);

  const payload: TelegramProfileStatus = {
    botEnabled: cfg.enabled && Boolean(cfg.botToken),
    botUsername: cfg.botUsername,
    linked: Boolean(sub),
    subscriber: sub
      ? {
          chatId: sub.chatId,
          telegramUsername: sub.telegramUsername,
          isActive: sub.isActive,
          preferences: sub.preferences,
          linkedAt: sub.linkedAt,
        }
      : null,
  };

  return NextResponse.json(payload);
}

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { allowEmptyBody: true });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { db } = getServerContext();
  const cfg = getEffectiveTelegramConfig(db);
  if (!cfg.botToken) {
    return NextResponse.json(
      { error: 'ربات تلگرام هنوز توسط مدیر فروشگاه پیکربندی نشده است.' },
      { status: 400 }
    );
  }

  const link = createTelegramLinkToken(db, parsed.user.id);
  return NextResponse.json({ link });
}

export async function DELETE(request: Request) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireAuthUser(request);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { db } = getServerContext();
  const removed = unlinkTelegramSubscriberByUserId(db, auth.user.id);
  return NextResponse.json({ ok: true, removed });
}

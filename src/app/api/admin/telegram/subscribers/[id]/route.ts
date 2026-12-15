import { NextResponse } from 'next/server';
import { getServerContext } from '../../../../../../../server/db/bootstrap';
import {
  parseAuthenticatedMutation,
  requireRolesUser,
  verifyNextCsrfOrigin,
} from '../../../../../../../server/next/route-helpers';
import {
  deleteTelegramSubscriberById,
  updateTelegramSubscriberById,
} from '../../../../../../../server/services/telegram-subscribers';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const { id } = await context.params;
  const subscriberId = Number(id);
  if (!Number.isInteger(subscriberId) || subscriberId <= 0) {
    return NextResponse.json({ error: 'شناسه مشترک نامعتبر است.' }, { status: 400 });
  }

  const raw =
    parsed.body && typeof parsed.body === 'object' && !Array.isArray(parsed.body)
      ? (parsed.body as Record<string, unknown>)
      : {};

  const { db, auditRepo } = getServerContext();
  const updated = updateTelegramSubscriberById(db, subscriberId, {
    isActive: typeof raw.isActive === 'boolean' ? raw.isActive : undefined,
    displayLabel: typeof raw.displayLabel === 'string' ? raw.displayLabel : undefined,
    preferences:
      raw.preferences && typeof raw.preferences === 'object' && !Array.isArray(raw.preferences)
        ? (raw.preferences as Record<string, unknown>)
        : undefined,
  });

  if (!updated) {
    return NextResponse.json({ error: 'مشترک تلگرام یافت نشد.' }, { status: 404 });
  }

  auditRepo.record({
    actorId: parsed.user.id,
    actorName: parsed.user.fullName || parsed.user.username,
    actorUsername: parsed.user.username,
    action: 'update_subscriber',
    entityType: 'telegram',
    entityId: subscriberId,
    summary: `ویرایش وضعیت/تنظیمات مشترک تلگرام «${updated.username}» (فعال: ${updated.isActive ? 'بله' : 'خیر'})`,
  });

  return NextResponse.json({ subscriber: updated });
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const csrfError = verifyNextCsrfOrigin(request);
  if (csrfError) return csrfError;

  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { id } = await context.params;
  const subscriberId = Number(id);
  if (!Number.isInteger(subscriberId) || subscriberId <= 0) {
    return NextResponse.json({ error: 'شناسه مشترک نامعتبر است.' }, { status: 400 });
  }

  const { db, auditRepo } = getServerContext();
  const removed = deleteTelegramSubscriberById(db, subscriberId);
  if (!removed) {
    return NextResponse.json({ error: 'مشترک تلگرام یافت نشد.' }, { status: 404 });
  }

  auditRepo.record({
    actorId: auth.user.id,
    actorName: auth.user.fullName || auth.user.username,
    actorUsername: auth.user.username,
    action: 'delete_subscriber',
    entityType: 'telegram',
    entityId: subscriberId,
    summary: `حذف اتصال تلگرام شناسه ${subscriberId}`,
  });

  return NextResponse.json({ ok: true });
}

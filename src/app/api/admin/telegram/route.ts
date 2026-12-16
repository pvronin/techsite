import { NextResponse } from 'next/server';
import { getServerContext } from '../../../../../server/db/bootstrap';
import {
  parseAuthenticatedMutation,
  requireRolesUser,
} from '../../../../../server/next/route-helpers';
import {
  getEffectiveTelegramConfig,
  getTelegramAdminConfigView,
  listTelegramDeliveryLogs,
  updateTelegramAdminConfig,
} from '../../../../../server/services/telegram-transport';
import { listTelegramSubscribers } from '../../../../../server/services/telegram-subscribers';
import {
  clearTelegramWebhookIfNeeded,
  getCloudflareWorkerTemplate,
} from '../../../../../server/services/telegram-bot-service';
import {
  restartTelegramBackgroundWorker,
  syncTelegramBackgroundWorker,
} from '../../../../../server/services/telegram-poller';
import { TELEGRAM_EVENT_DEFINITIONS } from '../../../../../src/shared/telegram';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const auth = requireRolesUser(request, ['admin']);
  if ('errorResponse' in auth) return auth.errorResponse;

  const { db } = getServerContext();
  const pollerStatus = syncTelegramBackgroundWorker();
  return NextResponse.json({
    config: getTelegramAdminConfigView(db),
    pollerStatus,
    subscribers: listTelegramSubscribers(db),
    logs: listTelegramDeliveryLogs(db, 60),
    workerTemplate: getCloudflareWorkerTemplate(),
    eventDefinitions: TELEGRAM_EVENT_DEFINITIONS,
  });
}

export async function PUT(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const raw =
    parsed.body && typeof parsed.body === 'object' && !Array.isArray(parsed.body)
      ? (parsed.body as Record<string, unknown>)
      : {};

  const { db, auditRepo } = getServerContext();
  try {
    const previousCfg = getEffectiveTelegramConfig(db);
    const config = updateTelegramAdminConfig(db, raw);

    let warning: string | undefined;
    const leavingActiveWebhook =
      previousCfg.receiveMode === 'webhook' &&
      (!config.enabled || config.receiveMode !== 'webhook');
    if (leavingActiveWebhook && previousCfg.botToken) {
      const clearRes = await clearTelegramWebhookIfNeeded(db);
      if (!clearRes.ok && clearRes.error) {
        warning = `تنظیمات ذخیره شد، اما حذف Webhook از سمت تلگرام خطا داد: ${clearRes.error}`;
      }
    }

    const pollerStatus = restartTelegramBackgroundWorker();
    auditRepo.record({
      actorId: parsed.user.id,
      actorName: parsed.user.fullName || parsed.user.username,
      actorUsername: parsed.user.username,
      action: 'update',
      entityType: 'telegram',
      entityId: 'config',
      summary: `به‌روزرسانی تنظیمات ربات تلگرام (وضعیت: ${config.enabled ? 'فعال' : 'غیرفعال'}، دریافت: ${config.receiveMode}، اتصال: ${config.connectionMode})`,
    });
    return NextResponse.json({ config, pollerStatus, ...(warning ? { warning } : {}) });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'خطا در ذخیره تنظیمات تلگرام' },
      { status: 400 }
    );
  }
}

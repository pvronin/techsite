import { NextResponse } from 'next/server';
import { getServerContext } from '../../../../../../server/db/bootstrap';
import { parseAuthenticatedMutation } from '../../../../../../server/next/route-helpers';
import {
  configureTelegramWebhook,
  testTelegramBotConnection,
} from '../../../../../../server/services/telegram-bot-service';
import {
  getTelegramPollerStatus,
  runManualTelegramPollOnce,
  syncTelegramBackgroundWorker,
} from '../../../../../../server/services/telegram-poller';
import { runNightlyTelegramReport } from '../../../../../../server/services/telegram-notifications';
import { upsertTelegramSubscriberBinding } from '../../../../../../server/services/telegram-subscribers';
import {
  getEffectiveTelegramConfig,
  getTelegramAdminConfigView,
} from '../../../../../../server/services/telegram-transport';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const parsed = await parseAuthenticatedMutation(request, { roles: ['admin'] });
  if ('errorResponse' in parsed) return parsed.errorResponse;

  const body =
    parsed.body && typeof parsed.body === 'object' && !Array.isArray(parsed.body)
      ? (parsed.body as Record<string, unknown>)
      : {};

  const action = typeof body.action === 'string' ? body.action.trim() : '';
  const { db, auditRepo } = getServerContext();

  switch (action) {
    case 'test': {
      const chatId = typeof body.chatId === 'string' ? body.chatId : undefined;
      const result = await testTelegramBotConnection(db, { chatId });
      const pollerStatus = syncTelegramBackgroundWorker();
      return NextResponse.json(
        {
          ...result,
          config: getTelegramAdminConfigView(db),
          pollerStatus,
        },
        { status: result.ok ? 200 : 400 }
      );
    }

    case 'set_webhook': {
      const webhookUrl = typeof body.webhookUrl === 'string' ? body.webhookUrl : undefined;
      const result = await configureTelegramWebhook(db, { webhookUrl });
      const pollerStatus = syncTelegramBackgroundWorker();
      if (result.ok) {
        auditRepo.record({
          actorId: parsed.user.id,
          actorName: parsed.user.fullName || parsed.user.username,
          actorUsername: parsed.user.username,
          action: 'set_webhook',
          entityType: 'telegram',
          entityId: 'webhook',
          summary: `ثبت Webhook ربات تلگرام (${result.webhookUrl || ''})`,
        });
      }
      return NextResponse.json(
        {
          ...result,
          config: getTelegramAdminConfigView(db),
          pollerStatus,
        },
        { status: result.ok ? 200 : 400 }
      );
    }

    case 'poll_updates': {
      const cfg = getEffectiveTelegramConfig(db);
      if (!cfg.enabled) {
        return NextResponse.json(
          {
            ok: false,
            error: 'ربات تلگرام غیرفعال است. برای همگام‌سازی دستی ابتدا ربات را فعال و ذخیره کنید.',
            config: getTelegramAdminConfigView(db),
            pollerStatus: getTelegramPollerStatus(),
          },
          { status: 400 }
        );
      }
      if (cfg.receiveMode !== 'polling') {
        return NextResponse.json(
          {
            ok: false,
            error:
              'حالت دریافت فعلی روی Webhook تنظیم شده است. برای همگام‌سازی دستی ابتدا حالت دریافت را به Polling تغییر داده و ذخیره کنید.',
            config: getTelegramAdminConfigView(db),
            pollerStatus: getTelegramPollerStatus(),
          },
          { status: 400 }
        );
      }
      const result = await runManualTelegramPollOnce({ db });
      return NextResponse.json(
        {
          ...result,
          config: getTelegramAdminConfigView(db),
          pollerStatus: getTelegramPollerStatus(),
        },
        { status: result.ok ? 200 : 400 }
      );
    }

    case 'send_nightly_report': {
      const result = await runNightlyTelegramReport(db, { force: true });
      return NextResponse.json({
        ok: result.sent > 0,
        ...result,
        config: getTelegramAdminConfigView(db),
        pollerStatus: getTelegramPollerStatus(),
      });
    }

    case 'upsert_subscriber': {
      const userId = Number(body.userId);
      const chatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
      const displayLabel = typeof body.displayLabel === 'string' ? body.displayLabel.trim() : '';
      if (!Number.isInteger(userId) || userId <= 0) {
        return NextResponse.json({ error: 'کاربر انتخاب‌شده معتبر نیست.' }, { status: 400 });
      }
      try {
        const subscriber = upsertTelegramSubscriberBinding(db, {
          userId,
          chatId,
          displayLabel,
          isActive: true,
        });
        auditRepo.record({
          actorId: parsed.user.id,
          actorName: parsed.user.fullName || parsed.user.username,
          actorUsername: parsed.user.username,
          action: 'bind_subscriber',
          entityType: 'telegram',
          entityId: subscriber.id,
          summary: `اتصال دستی تلگرام برای کاربر «${subscriber.username}» (${subscriber.chatId})`,
        });
        return NextResponse.json({ ok: true, subscriber });
      } catch (error) {
        return NextResponse.json(
          { error: error instanceof Error ? error.message : 'ثبت مشترک تلگرام ناموفق بود.' },
          { status: 400 }
        );
      }
    }

    default:
      return NextResponse.json({ error: 'عملیات درخواستی معتبر نیست.' }, { status: 400 });
  }
}

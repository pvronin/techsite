import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getServerContext } from '../db/bootstrap';
import {
  decryptTelegramSecret,
  encryptTelegramSecret,
  maskTelegramSecret,
  timingSafeTokenEqual,
} from '../utils/telegram-crypto';
import {
  getTelegramAdminConfigView,
  normalizeTelegramProxyUrl,
  updateTelegramAdminConfig,
} from './telegram-transport';
import {
  consumeTelegramLinkToken,
  createTelegramLinkToken,
  findSubscribersForTelegramEvent,
  getSubscriberByChatId,
} from './telegram-subscribers';
import {
  configureTelegramWebhook,
  handleTelegramUpdate,
  pollTelegramUpdatesOnce,
} from './telegram-bot-service';
import { releasePollerLease, tryAcquireOrRenewPollerLease } from './telegram-poller';
import { POST as webhookPost } from '../../src/app/api/telegram/webhook/route';
import { runNightlyTelegramReport } from './telegram-notifications';
import { updateAdminProduct } from './admin-service';

function setupIsolatedDb() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'avatech-telegram-test-'));
  const prevDbPath = process.env.SQLITE_DB_PATH;
  process.env.SQLITE_DB_PATH = path.join(tempDir, 'store.sqlite');
  const ctx = getServerContext();
  return {
    ctx,
    cleanup() {
      if (prevDbPath === undefined) delete process.env.SQLITE_DB_PATH;
      else process.env.SQLITE_DB_PATH = prevDbPath;
      fs.rmSync(tempDir, { recursive: true, force: true });
    },
  };
}

test('AES-256-GCM telegram secret encryption round-trips and masks raw token', () => {
  const rawToken = '123456789:AAH_super_secret_bot_token_value_12345';
  const encrypted = encryptTelegramSecret(rawToken);
  assert.equal(encrypted.split('.').length, 3);
  assert.notEqual(encrypted, rawToken);
  assert.equal(decryptTelegramSecret(encrypted), rawToken);
  assert.equal(maskTelegramSecret(rawToken), '123456789:AAH••••2345');
  assert.equal(timingSafeTokenEqual('abc-secret-123', 'abc-secret-123'), true);
  assert.equal(timingSafeTokenEqual('abc-secret-123', 'abc-secret-999'), false);
});

test('normalizeTelegramProxyUrl enforces HTTPS and rejects internal SSRF hosts', () => {
  assert.equal(
    normalizeTelegramProxyUrl('https://relay.example.workers.dev/'),
    'https://relay.example.workers.dev'
  );
  assert.throws(() => normalizeTelegramProxyUrl('http://relay.example.com'));
  assert.throws(() => normalizeTelegramProxyUrl('https://192.168.1.50'));
  assert.throws(() => normalizeTelegramProxyUrl('https://169.254.169.254/latest'));
  assert.throws(() => normalizeTelegramProxyUrl('https://10.0.0.5'));
});

test('Telegram config encryption, one-time linking, per-person independent preference toggles inside Telegram, and inline moderation', async () => {
  const { ctx, cleanup } = setupIsolatedDb();
  const originalFetch = globalThis.fetch;
  const sentCalls: Array<{ url: string; body: Record<string, unknown> }> = [];

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const body =
      typeof init?.body === 'string' ? (JSON.parse(init.body) as Record<string, unknown>) : {};
    sentCalls.push({ url, body });
    return new Response(JSON.stringify({ ok: true, result: { message_id: 99 } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const updatedCfg = updateTelegramAdminConfig(ctx.db, {
      enabled: true,
      connectionMode: 'cloudflare_worker',
      proxyUrl: 'https://worker.example.workers.dev',
      proxySecret: 'proxy-secret-xyz',
      botToken: '987654321:AAH_testing_token_abcdef123456',
      botUsername: '@AvaTechBot',
      webhookSecret: 'webhook_secret_token_12345',
      nightlyReportHour: 0,
      nightlyReportMinute: 0,
    });

    assert.equal(updatedCfg.enabled, true);
    assert.equal(updatedCfg.connectionMode, 'cloudflare_worker');
    assert.equal(updatedCfg.botUsername, 'AvaTechBot');
    assert.equal(updatedCfg.hasBotToken, true);
    assert.equal(updatedCfg.botTokenMasked.includes('••••'), true);
    const viewCheck = getTelegramAdminConfigView(ctx.db);
    assert.equal('botToken' in viewCheck, false);

    // Create two distinct admins + one customer
    const admin1 = ctx.userRepo.create({
      username: 'admin_ali',
      email: 'ali@example.com',
      fullName: 'علی مدیر',
      passwordHash: 'salt:hash',
      role: 'admin',
    });
    const admin2 = ctx.userRepo.create({
      username: 'admin_sara',
      email: 'sara@example.com',
      fullName: 'سارا مدیر',
      passwordHash: 'salt:hash',
      role: 'admin',
    });
    const customer = ctx.userRepo.create({
      username: 'reza_cust',
      email: 'reza@example.com',
      fullName: 'رضا مشتری',
      passwordHash: 'salt:hash',
      role: 'customer',
    });

    // Pair admin1 via deep-link /start code
    const link1 = createTelegramLinkToken(ctx.db, admin1.id);
    await handleTelegramUpdate(ctx.db, {
      update_id: 1,
      message: {
        message_id: 10,
        chat: { id: 100000001, type: 'private', username: 'ali_tg', first_name: 'Ali' },
        text: link1.command,
      },
    });
    // Token is one-time only
    const reuseAttempt = consumeTelegramLinkToken(ctx.db, link1.code, { chatId: '100000999' });
    assert.equal(reuseAttempt.ok, false);

    // Pair admin2 and customer via /start link
    const link2 = createTelegramLinkToken(ctx.db, admin2.id);
    await handleTelegramUpdate(ctx.db, {
      update_id: 2,
      message: {
        message_id: 11,
        chat: { id: 100000002, type: 'private', username: 'sara_tg', first_name: 'Sara' },
        text: link2.command,
      },
    });
    const link3 = createTelegramLinkToken(ctx.db, customer.id);
    await handleTelegramUpdate(ctx.db, {
      update_id: 3,
      message: {
        message_id: 12,
        chat: { id: 100000003, type: 'private', username: 'reza_tg', first_name: 'Reza' },
        text: link3.command,
      },
    });

    // Admin 1 opens /settings inside Telegram and disables ONLY their own sensitive_login & order_created
    await handleTelegramUpdate(ctx.db, {
      update_id: 4,
      message: {
        message_id: 13,
        chat: { id: 100000001, type: 'private' },
        text: '/settings',
      },
    });
    await handleTelegramUpdate(ctx.db, {
      update_id: 5,
      callback_query: {
        id: 'cb-1',
        from: { id: 100000001 },
        message: { message_id: 99, chat: { id: 100000001, type: 'private' }, text: 'settings' },
        data: 'tg_pref:sensitive_login',
      },
    });
    await handleTelegramUpdate(ctx.db, {
      update_id: 6,
      callback_query: {
        id: 'cb-2',
        from: { id: 100000001 },
        message: { message_id: 99, chat: { id: 100000001, type: 'private' }, text: 'settings' },
        data: 'tg_pref:order_created',
      },
    });

    const sub1 = getSubscriberByChatId(ctx.db, '100000001')!;
    const sub2 = getSubscriberByChatId(ctx.db, '100000002')!;
    const sub3 = getSubscriberByChatId(ctx.db, '100000003')!;

    assert.equal(sub1.preferences.sensitive_login, false);
    assert.equal(sub1.preferences.order_created, false);
    // Admin 2 remains completely unaffected
    assert.equal(sub2.preferences.sensitive_login, true);
    assert.equal(sub2.preferences.order_created, true);

    // Event broadcast targets ONLY Admin 2 for sensitive_login
    const sensitiveRecipients = findSubscribersForTelegramEvent(ctx.db, 'sensitive_login');
    assert.deepEqual(
      sensitiveRecipients.map((s) => s.chatId),
      ['100000002']
    );

    // Customer cannot turn on admin-only event via spoofed callback
    await handleTelegramUpdate(ctx.db, {
      update_id: 7,
      callback_query: {
        id: 'cb-3',
        from: { id: 100000003 },
        message: { message_id: 100, chat: { id: 100000003, type: 'private' }, text: 'settings' },
        data: 'tg_pref:sensitive_login',
      },
    });
    assert.equal(getSubscriberByChatId(ctx.db, '100000003')!.preferences.sensitive_login, false);
    assert.equal(sub3.preferences.my_order_updates, true);

    // Inline review moderation from Telegram callback approves review in DB
    const product = ctx.productRepo.listAll(false)[0];
    assert.ok(product);
    const review = ctx.reviewRepo.create({
      productId: product.id,
      userId: customer.id,
      rating: 5,
      title: 'عالی',
      comment: 'بسیار باکیفیت و سریع ارسال شد',
      pros: ['کیفیت عالی'],
      cons: [],
      moderationStatus: 'pending',
    });
    await handleTelegramUpdate(ctx.db, {
      update_id: 8,
      callback_query: {
        id: 'cb-rev',
        from: { id: 100000002 },
        message: { message_id: 101, chat: { id: 100000002, type: 'private' }, text: 'دیدگاه جدید' },
        data: `rev:approve:${review.id}`,
      },
    });
    assert.equal(ctx.reviewRepo.findById(review.id)?.moderationStatus, 'approved');

    // Inline support ticket direct reply from Telegram stores adminReply on ticket
    const ticket = ctx.supportRepo.create({
      userId: customer.id,
      subject: 'سوال درباره گارانتی',
      message: 'آیا گارانتی تعویض دارد؟',
    });
    await handleTelegramUpdate(ctx.db, {
      update_id: 9,
      callback_query: {
        id: 'cb-sup',
        from: { id: 100000002 },
        message: { message_id: 102, chat: { id: 100000002, type: 'private' }, text: 'تیکت جدید' },
        data: `sup:reply:${ticket.id}`,
      },
    });
    await handleTelegramUpdate(ctx.db, {
      update_id: 10,
      message: {
        message_id: 14,
        chat: { id: 100000002, type: 'private' },
        text: 'بله، دارای ۱۸ ماه گارانتی تعویض معتبر است.',
      },
    });
    const updatedTicket = ctx.supportRepo.findById(ticket.id);
    assert.equal(updatedTicket?.status, 'answered');
    assert.equal(updatedTicket?.adminReply, 'بله، دارای ۱۸ ماه گارانتی تعویض معتبر است.');

    // Nightly report sends once per day and skips duplicate runs same Tehran day
    const firstNightly = await runNightlyTelegramReport(ctx.db);
    assert.equal(firstNightly.sent, 2);
    const secondNightly = await runNightlyTelegramReport(ctx.db);
    assert.equal(secondNightly.sent, 0);
    assert.ok(secondNightly.skippedReason);

    // Review approval re-renders formatted HTML (keeps blockquote instead of stripping tags)
    const revEditCall = sentCalls.find(
      (c) =>
        c.url.endsWith('/editMessageText') &&
        String(c.body.text || '').includes('تایید و در سایت منتشر شد')
    );
    assert.ok(revEditCall);
    assert.ok(String(revEditCall.body.text).includes('<blockquote>'));

    // Staff /stock query and stock:alerts callback show traffic-light badges
    ctx.productRepo.update(product.id, { stock: 0 });
    await handleTelegramUpdate(ctx.db, {
      update_id: 11,
      callback_query: {
        id: 'cb-stock-alerts',
        from: { id: 100000002 },
        message: { message_id: 105, chat: { id: 100000002, type: 'private' }, text: 'stock' },
        data: 'stock:alerts',
      },
    });
    const alertMsg = sentCalls.find(
      (c) =>
        c.url.endsWith('/sendMessage') &&
        String(c.body.text || '').includes('کالاهای ناموجود و با موجودی کم')
    );
    assert.ok(alertMsg);
    assert.ok(String(alertMsg.body.text).includes('🔴'));

    // Incrementing stock via updateAdminProduct sends explicit before -> after stock diff
    const adminProfile = {
      id: admin2.id,
      username: admin2.username,
      email: admin2.email,
      fullName: admin2.fullName,
      phone: '',
      nationalCode: '',
      city: '',
      address: '',
      postalCode: '',
      role: admin2.role,
      isActive: true,
      createdAt: admin2.createdAt,
    };
    const prevSentCount = sentCalls.length;
    updateAdminProduct({
      actor: adminProfile,
      productId: product.id,
      body: { stock: 1 },
    });
    // Allow fire-and-forget async notify task to flush
    await new Promise((resolve) => setTimeout(resolve, 30));
    const stockDiffCalls = sentCalls
      .slice(prevSentCount)
      .filter(
        (c) =>
          c.url.endsWith('/sendMessage') &&
          String(c.body.text || '').includes('شارژ مجدد موجودی محصول')
      );
    assert.ok(stockDiffCalls.length >= 1);
    assert.ok(String(stockDiffCalls[0].body.text).includes('⬅️'));

    // Ensure calls went through Cloudflare Worker URL
    assert.ok(sentCalls.some((c) => c.url.startsWith('https://worker.example.workers.dev/bot')));
  } finally {
    globalThis.fetch = originalFetch;
    cleanup();
  }
});

test('Telegram receiveMode defaults to polling, recovers from 409 webhook conflict automatically, and switches to webhook on setWebhook', async () => {
  const { ctx, cleanup } = setupIsolatedDb();
  const originalFetch = globalThis.fetch;
  let getUpdatesAttempt = 0;
  const calledMethods: string[] = [];

  globalThis.fetch = (async (input: RequestInfo | URL) => {
    const url = typeof input === 'string' ? input : input.toString();
    const method = url.split('/').pop() || '';
    calledMethods.push(method);

    if (method === 'getUpdates') {
      getUpdatesAttempt += 1;
      if (getUpdatesAttempt === 1) {
        return new Response(
          JSON.stringify({
            ok: false,
            error_code: 409,
            description: "Conflict: can't use getUpdates method while webhook is active",
          }),
          { status: 409, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          ok: true,
          result: [
            {
              update_id: 500,
              message: {
                message_id: 1,
                chat: { id: 100000055, type: 'private' },
                text: '/start',
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify({ ok: true, result: { message_id: 101 } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const cfg = updateTelegramAdminConfig(ctx.db, {
      enabled: true,
      botToken: '111222333:AAH_polling_test_token_abcdef123',
    });
    assert.equal(cfg.receiveMode, 'polling');

    const pollRes = await pollTelegramUpdatesOnce(ctx.db, { timeoutSeconds: 15 });
    assert.equal(pollRes.ok, true);
    assert.equal(pollRes.processed, 1);
    assert.ok(calledMethods.includes('deleteWebhook'));
    assert.ok(calledMethods.includes('sendMessage'));

    const afterPollRow = ctx.db
      .prepare('SELECT last_update_offset FROM telegram_config WHERE id = 1')
      .get() as { last_update_offset: number };
    assert.equal(afterPollRow.last_update_offset, 501);

    const webhookRes = await configureTelegramWebhook(ctx.db, {
      webhookUrl: 'https://shop.example.com/api/telegram/webhook',
    });
    assert.equal(webhookRes.ok, true);
    assert.equal(getTelegramAdminConfigView(ctx.db).receiveMode, 'webhook');
  } finally {
    globalThis.fetch = originalFetch;
    cleanup();
  }
});

test('Telegram webhook validates update_id, returns HTTP 500 on failure so Telegram can retry, and deduplicates repeat updates', async () => {
  const { ctx, cleanup } = setupIsolatedDb();
  const originalFetch = globalThis.fetch;
  let sendCount = 0;

  globalThis.fetch = (async () => {
    sendCount += 1;
    return new Response(JSON.stringify({ ok: true, result: { message_id: 300 + sendCount } }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const secret = 'webhook_secret_for_idempotency_test_123';
    updateTelegramAdminConfig(ctx.db, {
      enabled: true,
      receiveMode: 'webhook',
      botToken: '111222333:AAH_webhook_test_token_abcdef123',
      webhookSecret: secret,
    });

    const postWebhook = (body: unknown) =>
      webhookPost(
        new Request('http://localhost:3000/api/telegram/webhook', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-telegram-bot-api-secret-token': secret,
          },
          body: JSON.stringify(body),
        })
      );

    // Invalid update_id returns HTTP 400
    const badRes = await postWebhook({ update_id: 'not-a-number', message: { text: 'hi' } });
    assert.equal(badRes.status, 400);

    // Force an unhandled runtime error on first attempt to verify HTTP 500 + claim rollback
    const brokenUpdate = {
      update_id: 88001,
      message: {
        message_id: 1,
        text: '/start',
      },
    };
    const validUpdate = {
      update_id: 88001,
      message: {
        message_id: 1,
        chat: { id: 100000077, type: 'private' },
        text: '/start',
      },
    };
    const errRes = await postWebhook(brokenUpdate);
    assert.equal(errRes.status, 500);
    const claimAfterFail = ctx.db
      .prepare('SELECT * FROM telegram_processed_updates WHERE update_id = 88001')
      .get();
    assert.equal(claimAfterFail, undefined);

    // Retry the same update_id with valid payload -> should succeed with HTTP 200
    const retryRes = await postWebhook(validUpdate);
    assert.equal(retryRes.status, 200);
    const retryJson = (await retryRes.json()) as { ok: boolean; duplicate: boolean };
    assert.equal(retryJson.ok, true);
    assert.equal(retryJson.duplicate, false);
    assert.equal(sendCount, 1);

    // Duplicate delivery of same update_id is ignored safely
    const dupRes = await postWebhook(validUpdate);
    assert.equal(dupRes.status, 200);
    const dupJson = (await dupRes.json()) as { ok: boolean; duplicate: boolean };
    assert.equal(dupJson.ok, true);
    assert.equal(dupJson.duplicate, true);
    assert.equal(sendCount, 1);
  } finally {
    globalThis.fetch = originalFetch;
    cleanup();
  }
});

test('SQLite poller leader lease allows only one active owner until expiration or explicit release', () => {
  const { ctx, cleanup } = setupIsolatedDb();
  try {
    const t0 = 1_700_000_000_000;
    assert.equal(tryAcquireOrRenewPollerLease(ctx.db, 'worker-a', 30_000, t0), true);
    // Competing worker is blocked while lease is live
    assert.equal(tryAcquireOrRenewPollerLease(ctx.db, 'worker-b', 30_000, t0 + 10_000), false);
    // Current owner can renew
    assert.equal(tryAcquireOrRenewPollerLease(ctx.db, 'worker-a', 30_000, t0 + 15_000), true);
    // Competing worker still blocked until t0 + 45_000
    assert.equal(tryAcquireOrRenewPollerLease(ctx.db, 'worker-b', 30_000, t0 + 40_000), false);
    // After expiry, competing worker takes over cleanly
    assert.equal(tryAcquireOrRenewPollerLease(ctx.db, 'worker-b', 30_000, t0 + 46_000), true);
    // Releasing by wrong owner is a no-op
    assert.equal(releasePollerLease(ctx.db, 'worker-a'), false);
    // Releasing by current owner frees the lease immediately
    assert.equal(releasePollerLease(ctx.db, 'worker-b'), true);
    assert.equal(tryAcquireOrRenewPollerLease(ctx.db, 'worker-a', 30_000, t0 + 47_000), true);
  } finally {
    cleanup();
  }
});

import crypto from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import { getServerContext } from '../db/bootstrap';
import type { TelegramPollerStatus } from '../../src/shared/types';
import { pollTelegramUpdatesOnce } from './telegram-bot-service';
import { runNightlyTelegramReport } from './telegram-notifications';
import { getEffectiveTelegramConfig } from './telegram-transport';

const POLLER_LEASE_TTL_MS = 45_000;

interface PollerRuntimeState {
  ownerId: string;
  running: boolean;
  generation: number;
  abortController: AbortController | null;
  cronTimer: ReturnType<typeof setInterval> | null;
  lastPollAt: string | null;
  lastUpdateAt: string | null;
  lastError: string | null;
  processedCount: number;
}

const globalForPoller = globalThis as typeof globalThis & {
  __avatechTelegramPollerState?: PollerRuntimeState;
};

function getState(): PollerRuntimeState {
  if (!globalForPoller.__avatechTelegramPollerState) {
    globalForPoller.__avatechTelegramPollerState = {
      ownerId: crypto.randomUUID(),
      running: false,
      generation: 0,
      abortController: null,
      cronTimer: null,
      lastPollAt: null,
      lastUpdateAt: null,
      lastError: null,
      processedCount: 0,
    };
  }
  return globalForPoller.__avatechTelegramPollerState;
}

export function tryAcquireOrRenewPollerLease(
  db: DatabaseSync,
  ownerId: string,
  ttlMs = POLLER_LEASE_TTL_MS,
  nowMs = Date.now()
): boolean {
  const leaseUntilMs = nowMs + ttlMs;
  const nowIso = new Date(nowMs).toISOString();
  const res = db
    .prepare(
      `INSERT INTO telegram_poller_lease (id, owner_id, lease_until_ms, updated_at)
       VALUES (1, ?, ?, ?)
       ON CONFLICT(id) DO UPDATE SET
         owner_id = excluded.owner_id,
         lease_until_ms = excluded.lease_until_ms,
         updated_at = excluded.updated_at
       WHERE telegram_poller_lease.owner_id = excluded.owner_id
          OR telegram_poller_lease.lease_until_ms <= ?`
    )
    .run(ownerId, leaseUntilMs, nowIso, nowMs);
  return Number(res.changes || 0) > 0;
}

export function releasePollerLease(db: DatabaseSync, ownerId: string): boolean {
  const res = db
    .prepare('DELETE FROM telegram_poller_lease WHERE id = 1 AND owner_id = ?')
    .run(ownerId);
  return Number(res.changes || 0) > 0;
}

function isPollingDisabledByEnv(): boolean {
  return (
    process.env.NODE_ENV === 'test' ||
    process.argv.includes('--test') ||
    process.env.DISABLE_TELEGRAM_POLLER === '1' ||
    process.env.TELEGRAM_POLLER_MODE === 'external' ||
    process.env.NEXT_PHASE === 'phase-production-build'
  );
}

function sleepAbortable(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) return Promise.resolve();
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      resolve();
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

async function runPollLoop(generation: number, controller: AbortController): Promise<void> {
  const state = getState();
  let errorStreak = 0;

  while (state.generation === generation && state.running && !controller.signal.aborted) {
    try {
      const { db } = getServerContext();
      const cfg = getEffectiveTelegramConfig(db);

      if (!cfg.enabled || !cfg.botToken || cfg.receiveMode !== 'polling') {
        if (state.generation === generation) {
          state.running = false;
        }
        break;
      }

      if (!tryAcquireOrRenewPollerLease(db, state.ownerId, POLLER_LEASE_TTL_MS)) {
        // Another Node instance holds the active DB leader lease; wait cleanly without calling getUpdates.
        await sleepAbortable(5000, controller.signal);
        continue;
      }

      const result = await pollTelegramUpdatesOnce(db, {
        timeoutSeconds: 15,
        signal: controller.signal,
        autoDeleteWebhook: true,
      });

      if (state.generation !== generation || controller.signal.aborted) {
        break;
      }

      state.lastPollAt = new Date().toISOString();

      if (result.ok) {
        errorStreak = 0;
        state.lastError = null;
        if (result.processed > 0) {
          state.processedCount += result.processed;
          state.lastUpdateAt = state.lastPollAt;
        }
        // Small yield before immediately re-opening the next long-poll request
        await sleepAbortable(150, controller.signal);
      } else {
        errorStreak += 1;
        state.lastError = result.error || 'خطا در دریافت پیام‌های ربات';
        const backoffMs = Math.min(15000, 3000 * Math.pow(1.5, Math.min(errorStreak - 1, 4)));
        await sleepAbortable(backoffMs, controller.signal);
      }
    } catch (err) {
      if (state.generation !== generation || controller.signal.aborted) {
        break;
      }
      errorStreak += 1;
      state.lastError = err instanceof Error ? err.message : 'خطای غیرمنتظره در ارتباط با تلگرام';
      const backoffMs = Math.min(15000, 3000 * Math.pow(1.5, Math.min(errorStreak - 1, 4)));
      await sleepAbortable(backoffMs, controller.signal);
    }
  }
}

function ensureSchedulerTimer(): void {
  const state = getState();
  if (state.cronTimer) return;
  state.cronTimer = setInterval(() => {
    void (async () => {
      try {
        const { db } = getServerContext();
        const cfg = getEffectiveTelegramConfig(db);
        if (!cfg.enabled || !cfg.botToken) return;
        if (!tryAcquireOrRenewPollerLease(db, state.ownerId, POLLER_LEASE_TTL_MS)) return;
        await runNightlyTelegramReport(db, { force: false });
      } catch (err) {
        console.error('[telegram-scheduler] Nightly report check failed:', err);
      }
    })();
  }, 60_000);
  if (typeof state.cronTimer.unref === 'function') {
    state.cronTimer.unref();
  }
}

export function stopTelegramBackgroundWorker(): void {
  const state = getState();
  state.generation += 1;
  state.running = false;
  if (state.abortController) {
    state.abortController.abort();
    state.abortController = null;
  }
  if (state.cronTimer) {
    clearInterval(state.cronTimer);
    state.cronTimer = null;
  }
  try {
    const { db } = getServerContext();
    releasePollerLease(db, state.ownerId);
  } catch {
    // Ignore DB errors during shutdown/test teardown
  }
}

export function syncTelegramBackgroundWorker(): TelegramPollerStatus {
  const state = getState();
  if (isPollingDisabledByEnv()) {
    stopTelegramBackgroundWorker();
    return getTelegramPollerStatus();
  }

  const { db } = getServerContext();
  const cfg = getEffectiveTelegramConfig(db);

  if (!cfg.enabled || !cfg.botToken) {
    stopTelegramBackgroundWorker();
    state.lastError = null;
    return getTelegramPollerStatus();
  }

  ensureSchedulerTimer();

  if (cfg.receiveMode !== 'polling') {
    state.generation += 1;
    state.running = false;
    if (state.abortController) {
      state.abortController.abort();
      state.abortController = null;
    }
    return getTelegramPollerStatus();
  }

  if (state.running && state.abortController && !state.abortController.signal.aborted) {
    return getTelegramPollerStatus();
  }

  state.generation += 1;
  const generation = state.generation;
  const controller = new AbortController();
  state.running = true;
  state.abortController = controller;
  state.lastError = null;

  void runPollLoop(generation, controller);
  return getTelegramPollerStatus();
}

export function restartTelegramBackgroundWorker(): TelegramPollerStatus {
  const state = getState();
  state.generation += 1;
  state.running = false;
  if (state.abortController) {
    state.abortController.abort();
    state.abortController = null;
  }
  return syncTelegramBackgroundWorker();
}

export async function runManualTelegramPollOnce(options: { db?: DatabaseSync } = {}): Promise<{
  ok: boolean;
  processed: number;
  error?: string;
}> {
  const db = options.db || getServerContext().db;
  const cfg = getEffectiveTelegramConfig(db);
  if (!cfg.enabled) {
    return {
      ok: false,
      processed: 0,
      error: 'ربات تلگرام غیرفعال است. برای دریافت دستی ابتدا ربات را فعال و ذخیره کنید.',
    };
  }
  if (!cfg.botToken) {
    return { ok: false, processed: 0, error: 'ابتدا توکن ربات را وارد و ذخیره کنید.' };
  }
  if (cfg.receiveMode !== 'polling') {
    return {
      ok: false,
      processed: 0,
      error:
        'حالت دریافت فعلی روی Webhook است. برای همگام‌سازی دستی ابتدا حالت دریافت را روی Polling ذخیره کنید.',
    };
  }

  const state = getState();
  if (!tryAcquireOrRenewPollerLease(db, state.ownerId, POLLER_LEASE_TTL_MS)) {
    return {
      ok: false,
      processed: 0,
      error:
        'یک نمونه سرور دیگر هم‌اکنون قفل دریافت خودکار تلگرام را در اختیار دارد؛ برای جلوگیری از تداخل، همگام‌سازی دستی متوقف شد.',
    };
  }

  try {
    const wasPolling = state.running;
    state.generation += 1;
    state.running = false;
    if (state.abortController) {
      state.abortController.abort();
      state.abortController = null;
    }

    if (wasPolling) {
      await new Promise((resolve) => setTimeout(resolve, 120));
    }

    if (!tryAcquireOrRenewPollerLease(db, state.ownerId, POLLER_LEASE_TTL_MS)) {
      return {
        ok: false,
        processed: 0,
        error:
          'یک نمونه سرور دیگر هم‌اکنون قفل دریافت خودکار تلگرام را در اختیار دارد؛ برای جلوگیری از تداخل، همگام‌سازی دستی متوقف شد.',
      };
    }

    const result = await pollTelegramUpdatesOnce(db, {
      timeoutSeconds: 0,
      autoDeleteWebhook: true,
    });
    state.lastPollAt = new Date().toISOString();
    if (result.ok) {
      state.lastError = null;
      if (result.processed > 0) {
        state.processedCount += result.processed;
        state.lastUpdateAt = state.lastPollAt;
      }
    } else {
      state.lastError = result.error || null;
    }
    return result;
  } finally {
    syncTelegramBackgroundWorker();
  }
}

export function getTelegramPollerStatus(): TelegramPollerStatus {
  const state = getState();
  return {
    running: state.running,
    lastPollAt: state.lastPollAt,
    lastUpdateAt: state.lastUpdateAt,
    lastError: state.lastError,
    processedCount: state.processedCount,
  };
}

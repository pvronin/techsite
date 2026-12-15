import { getServerContext } from '../db/bootstrap';
import type { TelegramPollerStatus } from '../../src/shared/types';
import { pollTelegramUpdatesOnce } from './telegram-bot-service';
import { runNightlyTelegramReport } from './telegram-notifications';
import { getEffectiveTelegramConfig } from './telegram-transport';

interface PollerRuntimeState {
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

function isPollingDisabledByEnv(): boolean {
  return (
    process.env.NODE_ENV === 'test' ||
    process.env.DISABLE_TELEGRAM_POLLER === '1' ||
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

export async function runManualTelegramPollOnce(): Promise<{
  ok: boolean;
  processed: number;
  error?: string;
}> {
  const state = getState();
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

  const { db } = getServerContext();
  try {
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

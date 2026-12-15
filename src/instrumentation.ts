export async function register() {
  if (
    process.env.NEXT_RUNTIME === 'nodejs' &&
    process.env.NODE_ENV !== 'test' &&
    process.env.NEXT_PHASE !== 'phase-production-build'
  ) {
    const { syncTelegramBackgroundWorker } = await import('../server/services/telegram-poller');
    syncTelegramBackgroundWorker();
  }
}

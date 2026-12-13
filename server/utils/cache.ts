import { ENV } from '../config/env';

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

const globalForCache = globalThis as typeof globalThis & {
  __avatechStoreCache?: Map<string, CacheEntry<unknown>>;
};

function getCacheMap(): Map<string, CacheEntry<unknown>> {
  if (!globalForCache.__avatechStoreCache) {
    globalForCache.__avatechStoreCache = new Map();
  }
  return globalForCache.__avatechStoreCache;
}

function buildKey(key: string): string {
  return `${ENV.SQLITE_DB_PATH}::${key}`;
}

export function getCachedValue<T>(key: string, ttlMs: number, compute: () => T): T {
  const store = getCacheMap();
  const fullKey = buildKey(key);
  const now = Date.now();
  const hit = store.get(fullKey) as CacheEntry<T> | undefined;
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  const value = compute();
  store.set(fullKey, {
    value,
    expiresAt: now + Math.max(250, ttlMs),
  });
  return value;
}

export function invalidateStoreCache(prefix?: string): void {
  const store = getCacheMap();
  if (!prefix) {
    store.clear();
    return;
  }
  const fullPrefix = buildKey(prefix);
  for (const key of store.keys()) {
    if (key.startsWith(fullPrefix)) {
      store.delete(key);
    }
  }
}

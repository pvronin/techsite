import net from 'node:net';
import type { DatabaseSync } from 'node:sqlite';
import { getDatabase, withTransaction } from '../db/sqlite';

interface Bucket {
  timestamps: number[];
}

interface AccountBackoffBucket {
  failures: number;
  windowStart: number;
  blockedUntil: number;
}

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface ClientIpOptions {
  trustProxy?: boolean;
  trustedProxyHops?: number;
}

const DEFAULT_PROGRESSIVE_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000] as const;

type StorageMode = boolean | DatabaseSync;

function runAtomic<T>(db: DatabaseSync, fn: () => T): T {
  const maybeTx = db as DatabaseSync & { isTransaction?: boolean };
  if (typeof maybeTx.isTransaction === 'boolean') {
    return maybeTx.isTransaction ? fn() : withTransaction(db, fn);
  }
  try {
    return withTransaction(db, fn);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('cannot start a transaction within a transaction')) {
      return fn();
    }
    throw err;
  }
}

export class SlidingWindowRateLimiter {
  private readonly memoryBuckets: Map<string, Bucket> | null;
  private readonly fixedDb: DatabaseSync | null;
  private readonly useSqlite: boolean;

  constructor(
    private readonly windowMs: number,
    private readonly maxRequests: number,
    storage: StorageMode = true
  ) {
    if (storage === false) {
      this.memoryBuckets = new Map();
      this.fixedDb = null;
      this.useSqlite = false;
    } else if (storage === true) {
      this.memoryBuckets = null;
      this.fixedDb = null;
      this.useSqlite = true;
    } else {
      this.memoryBuckets = null;
      this.fixedDb = storage;
      this.useSqlite = true;
    }
  }

  private resolveDb(): DatabaseSync {
    return this.fixedDb ?? getDatabase();
  }

  private pruneExpired(bucket: Bucket, now: number): void {
    const cutoff = now - this.windowMs;
    while (bucket.timestamps.length > 0 && bucket.timestamps[0] <= cutoff) {
      bucket.timestamps.shift();
    }
  }

  private parseTimestamps(rawJson: string | undefined, now: number): number[] {
    if (!rawJson) return [];
    const cutoff = now - this.windowMs;
    try {
      const parsed = JSON.parse(rawJson) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > cutoff)
        .sort((a, b) => a - b);
    } catch {
      return [];
    }
  }

  check(key: string, now = Date.now()): RateLimitCheckResult {
    if (!this.useSqlite && this.memoryBuckets) {
      const bucket = this.memoryBuckets.get(key);
      if (!bucket) {
        return { allowed: true, remaining: this.maxRequests, retryAfterSeconds: 0 };
      }
      this.pruneExpired(bucket, now);
      if (bucket.timestamps.length === 0) {
        this.memoryBuckets.delete(key);
        return { allowed: true, remaining: this.maxRequests, retryAfterSeconds: 0 };
      }

      if (bucket.timestamps.length >= this.maxRequests) {
        const oldest = bucket.timestamps[0];
        const retryMs = Math.max(1000, oldest + this.windowMs - now);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryMs / 1000),
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - bucket.timestamps.length),
        retryAfterSeconds: 0,
      };
    }

    const db = this.resolveDb();
    const row = db
      .prepare('SELECT timestamps_json FROM rate_limit_buckets WHERE key = ?')
      .get(key) as { timestamps_json: string } | undefined;

    if (!row) {
      return { allowed: true, remaining: this.maxRequests, retryAfterSeconds: 0 };
    }

    const timestamps = this.parseTimestamps(row.timestamps_json, now);
    if (timestamps.length === 0) {
      db.prepare('DELETE FROM rate_limit_buckets WHERE key = ?').run(key);
      return { allowed: true, remaining: this.maxRequests, retryAfterSeconds: 0 };
    }

    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0];
      const retryMs = Math.max(1000, oldest + this.windowMs - now);
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.ceil(retryMs / 1000),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.maxRequests - timestamps.length),
      retryAfterSeconds: 0,
    };
  }

  record(key: string, now = Date.now()): RateLimitCheckResult {
    if (!this.useSqlite && this.memoryBuckets) {
      let bucket = this.memoryBuckets.get(key);
      if (!bucket) {
        bucket = { timestamps: [] };
        this.memoryBuckets.set(key, bucket);
      }
      this.pruneExpired(bucket, now);
      bucket.timestamps.push(now);

      if (this.memoryBuckets.size > 5000) {
        const firstKey = this.memoryBuckets.keys().next().value;
        if (firstKey) this.memoryBuckets.delete(firstKey);
      }

      if (bucket.timestamps.length > this.maxRequests) {
        const oldest = bucket.timestamps[0];
        const retryMs = Math.max(1000, oldest + this.windowMs - now);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryMs / 1000),
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - bucket.timestamps.length),
        retryAfterSeconds: 0,
      };
    }

    const db = this.resolveDb();
    return runAtomic(db, () => {
      db.prepare('DELETE FROM rate_limit_buckets WHERE expires_at_ms <= ?').run(now);

      const row = db
        .prepare('SELECT timestamps_json FROM rate_limit_buckets WHERE key = ?')
        .get(key) as { timestamps_json: string } | undefined;

      const timestamps = this.parseTimestamps(row?.timestamps_json, now);
      timestamps.push(now);
      timestamps.sort((a, b) => a - b);

      const maxRetained = Math.max(this.maxRequests * 2, 100);
      const trimmed =
        timestamps.length > maxRetained
          ? timestamps.slice(timestamps.length - maxRetained)
          : timestamps;
      const expiresAtMs = trimmed[trimmed.length - 1] + this.windowMs;

      db.prepare(
        `INSERT INTO rate_limit_buckets (key, timestamps_json, expires_at_ms)
         VALUES (?, ?, ?)
         ON CONFLICT(key) DO UPDATE SET
           timestamps_json = excluded.timestamps_json,
           expires_at_ms = excluded.expires_at_ms`
      ).run(key, JSON.stringify(trimmed), expiresAtMs);

      if (trimmed.length > this.maxRequests) {
        const oldest = trimmed[0];
        const retryMs = Math.max(1000, oldest + this.windowMs - now);
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(retryMs / 1000),
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, this.maxRequests - trimmed.length),
        retryAfterSeconds: 0,
      };
    });
  }

  reset(key: string): void {
    if (!this.useSqlite && this.memoryBuckets) {
      this.memoryBuckets.delete(key);
      return;
    }
    const db = this.resolveDb();
    db.prepare('DELETE FROM rate_limit_buckets WHERE key = ?').run(key);
  }
}

/**
 * Tracks failed login attempts per account identifier independently of IP address,
 * applying capped progressive cooldowns instead of long-term account lockouts.
 * Persists across restarts and multi-instance processes via SQLite when storage != false.
 */
export class ProgressiveAccountLimiter {
  private readonly memoryBuckets: Map<string, AccountBackoffBucket> | null;
  private readonly fixedDb: DatabaseSync | null;
  private readonly useSqlite: boolean;

  constructor(
    private readonly windowMs = 15 * 60 * 1000,
    private readonly graceFailures = 5,
    private readonly delaysMs: readonly number[] = DEFAULT_PROGRESSIVE_DELAYS_MS,
    storage: StorageMode = true
  ) {
    if (storage === false) {
      this.memoryBuckets = new Map();
      this.fixedDb = null;
      this.useSqlite = false;
    } else if (storage === true) {
      this.memoryBuckets = null;
      this.fixedDb = null;
      this.useSqlite = true;
    } else {
      this.memoryBuckets = null;
      this.fixedDb = storage;
      this.useSqlite = true;
    }
  }

  private resolveDb(): DatabaseSync {
    return this.fixedDb ?? getDatabase();
  }

  check(key: string, now = Date.now()): RateLimitCheckResult {
    if (!this.useSqlite && this.memoryBuckets) {
      const bucket = this.memoryBuckets.get(key);
      if (!bucket) {
        return { allowed: true, remaining: this.graceFailures, retryAfterSeconds: 0 };
      }

      if (now - bucket.windowStart > this.windowMs) {
        this.memoryBuckets.delete(key);
        return { allowed: true, remaining: this.graceFailures, retryAfterSeconds: 0 };
      }

      if (bucket.blockedUntil > now) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil((bucket.blockedUntil - now) / 1000)),
        };
      }

      return {
        allowed: true,
        remaining: Math.max(0, this.graceFailures - bucket.failures),
        retryAfterSeconds: 0,
      };
    }

    const db = this.resolveDb();
    const row = db
      .prepare(
        `SELECT failures, window_start_ms, blocked_until_ms
         FROM account_backoff_buckets
         WHERE key = ?`
      )
      .get(key) as
      { failures: number; window_start_ms: number; blocked_until_ms: number } | undefined;

    if (!row) {
      return { allowed: true, remaining: this.graceFailures, retryAfterSeconds: 0 };
    }

    if (now - row.window_start_ms > this.windowMs) {
      db.prepare('DELETE FROM account_backoff_buckets WHERE key = ?').run(key);
      return { allowed: true, remaining: this.graceFailures, retryAfterSeconds: 0 };
    }

    if (row.blocked_until_ms > now) {
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil((row.blocked_until_ms - now) / 1000)),
      };
    }

    return {
      allowed: true,
      remaining: Math.max(0, this.graceFailures - row.failures),
      retryAfterSeconds: 0,
    };
  }

  recordFailure(key: string, now = Date.now()): RateLimitCheckResult {
    if (!this.useSqlite && this.memoryBuckets) {
      let bucket = this.memoryBuckets.get(key);
      if (!bucket || now - bucket.windowStart > this.windowMs) {
        bucket = { failures: 0, windowStart: now, blockedUntil: 0 };
        this.memoryBuckets.set(key, bucket);
      }

      if (this.memoryBuckets.size > 5000) {
        const firstKey = this.memoryBuckets.keys().next().value;
        if (firstKey) this.memoryBuckets.delete(firstKey);
      }

      bucket.failures += 1;
      if (bucket.failures <= this.graceFailures) {
        bucket.blockedUntil = 0;
        return {
          allowed: true,
          remaining: Math.max(0, this.graceFailures - bucket.failures),
          retryAfterSeconds: 0,
        };
      }

      const stepIndex = Math.min(
        this.delaysMs.length - 1,
        Math.max(0, bucket.failures - this.graceFailures - 1)
      );
      const delayMs = this.delaysMs[stepIndex] ?? 60_000;
      bucket.blockedUntil = now + delayMs;
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds: Math.max(1, Math.ceil(delayMs / 1000)),
      };
    }

    const db = this.resolveDb();
    return runAtomic(db, () => {
      db.prepare('DELETE FROM account_backoff_buckets WHERE expires_at_ms <= ?').run(now);

      const existing = db
        .prepare(
          `SELECT failures, window_start_ms, blocked_until_ms
           FROM account_backoff_buckets
           WHERE key = ?`
        )
        .get(key) as
        { failures: number; window_start_ms: number; blocked_until_ms: number } | undefined;

      const isActiveWindow = Boolean(existing && now - existing.window_start_ms <= this.windowMs);
      const windowStart = isActiveWindow ? existing!.window_start_ms : now;
      const failures = (isActiveWindow ? existing!.failures : 0) + 1;

      let blockedUntil = 0;
      let result: RateLimitCheckResult;

      if (failures <= this.graceFailures) {
        result = {
          allowed: true,
          remaining: Math.max(0, this.graceFailures - failures),
          retryAfterSeconds: 0,
        };
      } else {
        const stepIndex = Math.min(
          this.delaysMs.length - 1,
          Math.max(0, failures - this.graceFailures - 1)
        );
        const delayMs = this.delaysMs[stepIndex] ?? 60_000;
        blockedUntil = now + delayMs;
        result = {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Math.ceil(delayMs / 1000)),
        };
      }

      const expiresAtMs = Math.max(windowStart + this.windowMs, blockedUntil);
      db.prepare(
        `INSERT INTO account_backoff_buckets (
          key, failures, window_start_ms, blocked_until_ms, expires_at_ms
        ) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(key) DO UPDATE SET
          failures = excluded.failures,
          window_start_ms = excluded.window_start_ms,
          blocked_until_ms = excluded.blocked_until_ms,
          expires_at_ms = excluded.expires_at_ms`
      ).run(key, failures, windowStart, blockedUntil, expiresAtMs);

      return result;
    });
  }

  reset(key: string): void {
    if (!this.useSqlite && this.memoryBuckets) {
      this.memoryBuckets.delete(key);
      return;
    }
    const db = this.resolveDb();
    db.prepare('DELETE FROM account_backoff_buckets WHERE key = ?').run(key);
  }
}

export function normalizeClientIp(raw: string | null | undefined): string {
  if (!raw) return '';
  let candidate = raw.trim();
  if (!candidate || candidate.length > 64) return '';

  if (candidate.startsWith('[')) {
    const closeIdx = candidate.indexOf(']');
    if (closeIdx > 1) {
      candidate = candidate.slice(1, closeIdx);
    }
  } else if (net.isIP(candidate) === 0 && candidate.includes('.') && candidate.includes(':')) {
    const lastColon = candidate.lastIndexOf(':');
    if (lastColon > 0) {
      candidate = candidate.slice(0, lastColon);
    }
  }

  if (candidate.toLowerCase().startsWith('::ffff:')) {
    const mapped = candidate.slice(7);
    if (net.isIP(mapped) === 4) {
      candidate = mapped;
    }
  }

  return net.isIP(candidate) !== 0 ? candidate.toLowerCase() : '';
}

function readHeader(
  headers: {
    get?: (name: string) => string | null;
    [key: string]: unknown;
  },
  name: string
): string | null {
  if (typeof headers.get === 'function') {
    return headers.get(name);
  }
  const direct = headers[name] ?? headers[name.toLowerCase()];
  return typeof direct === 'string' ? direct : null;
}

export function isTrustedProxyActive(
  fallbackRemote = '',
  explicitTrust?: boolean,
  env: NodeJS.ProcessEnv = process.env
): boolean {
  if (typeof explicitTrust === 'boolean') return explicitTrust;
  const raw = env.TRUST_PROXY?.trim().toLowerCase() || '';
  if (raw === '0' || raw === 'false' || raw === 'no') return false;
  if (raw === '1' || raw === 'true' || raw === 'yes') return true;
  // Fail closed by default unless behind managed Cloud Run frontend proxy on non-local host
  return Boolean(env.K_SERVICE) && !fallbackRemote;
}

export function getClientIpFromHeaders(
  headers: {
    get?: (name: string) => string | null;
    ['x-forwarded-for']?: string;
    ['x-real-ip']?: string;
    ['cf-connecting-ip']?: string;
  },
  fallbackRemote = '',
  options: ClientIpOptions = {}
): string {
  const safeFallback = normalizeClientIp(fallbackRemote);
  const trustProxy = isTrustedProxyActive(safeFallback, options.trustProxy);

  if (!trustProxy) {
    return safeFallback || 'unknown';
  }

  const cfConnectingIp = normalizeClientIp(readHeader(headers, 'cf-connecting-ip'));
  if (cfConnectingIp) return cfConnectingIp;

  const xRealIp = normalizeClientIp(readHeader(headers, 'x-real-ip'));
  if (xRealIp) return xRealIp;

  const xff = readHeader(headers, 'x-forwarded-for');
  if (xff) {
    const validIps = xff
      .split(',')
      .map((part) => normalizeClientIp(part))
      .filter(Boolean);
    if (validIps.length > 0) {
      const hopsRaw = options.trustedProxyHops ?? Number(process.env.TRUST_PROXY_HOPS || 1);
      const hops = Number.isFinite(hopsRaw) && hopsRaw >= 1 ? Math.trunc(hopsRaw) : 1;
      // Read from the rightmost edge appended by the trusted proxy rather than attacker-controlled leftmost entry
      return validIps[Math.max(0, validIps.length - hops)];
    }
  }

  return safeFallback || 'unknown';
}

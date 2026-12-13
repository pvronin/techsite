import type { Request } from '../next/mini-router';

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

const DEFAULT_PROGRESSIVE_DELAYS_MS = [2_000, 5_000, 15_000, 30_000, 60_000] as const;

const globalForRateLimit = globalThis as typeof globalThis & {
  __avatechRateLimiterBuckets?: Map<string, Bucket>;
  __avatechAccountBackoffBuckets?: Map<string, AccountBackoffBucket>;
};

export class SlidingWindowRateLimiter {
  private readonly buckets: Map<string, Bucket>;

  constructor(
    private readonly windowMs: number,
    private readonly maxRequests: number,
    useSharedGlobal = true
  ) {
    if (useSharedGlobal) {
      if (!globalForRateLimit.__avatechRateLimiterBuckets) {
        globalForRateLimit.__avatechRateLimiterBuckets = new Map();
      }
      this.buckets = globalForRateLimit.__avatechRateLimiterBuckets;
    } else {
      this.buckets = new Map();
    }
  }

  private pruneExpired(bucket: Bucket, now: number): void {
    const cutoff = now - this.windowMs;
    while (bucket.timestamps.length > 0 && bucket.timestamps[0] <= cutoff) {
      bucket.timestamps.shift();
    }
  }

  check(key: string, now = Date.now()): RateLimitCheckResult {
    const bucket = this.buckets.get(key);
    if (!bucket) {
      return { allowed: true, remaining: this.maxRequests, retryAfterSeconds: 0 };
    }
    this.pruneExpired(bucket, now);
    if (bucket.timestamps.length === 0) {
      this.buckets.delete(key);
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

  record(key: string, now = Date.now()): RateLimitCheckResult {
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = { timestamps: [] };
      this.buckets.set(key, bucket);
    }
    this.pruneExpired(bucket, now);
    bucket.timestamps.push(now);

    if (this.buckets.size > 5000) {
      const firstKey = this.buckets.keys().next().value;
      if (firstKey) this.buckets.delete(firstKey);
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

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

/**
 * Tracks failed login attempts per account identifier independently of IP address,
 * applying capped progressive cooldowns instead of long-term account lockouts.
 */
export class ProgressiveAccountLimiter {
  private readonly buckets: Map<string, AccountBackoffBucket>;

  constructor(
    private readonly windowMs = 15 * 60 * 1000,
    private readonly graceFailures = 5,
    private readonly delaysMs: readonly number[] = DEFAULT_PROGRESSIVE_DELAYS_MS,
    useSharedGlobal = true
  ) {
    if (useSharedGlobal) {
      if (!globalForRateLimit.__avatechAccountBackoffBuckets) {
        globalForRateLimit.__avatechAccountBackoffBuckets = new Map();
      }
      this.buckets = globalForRateLimit.__avatechAccountBackoffBuckets;
    } else {
      this.buckets = new Map();
    }
  }

  check(key: string, now = Date.now()): RateLimitCheckResult {
    const bucket = this.buckets.get(key);
    if (!bucket) {
      return { allowed: true, remaining: this.graceFailures, retryAfterSeconds: 0 };
    }

    if (now - bucket.windowStart > this.windowMs) {
      this.buckets.delete(key);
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

  recordFailure(key: string, now = Date.now()): RateLimitCheckResult {
    let bucket = this.buckets.get(key);
    if (!bucket || now - bucket.windowStart > this.windowMs) {
      bucket = { failures: 0, windowStart: now, blockedUntil: 0 };
      this.buckets.set(key, bucket);
    }

    if (this.buckets.size > 5000) {
      const firstKey = this.buckets.keys().next().value;
      if (firstKey) this.buckets.delete(firstKey);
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

  reset(key: string): void {
    this.buckets.delete(key);
  }
}

export function getClientIpFromHeaders(
  headers: {
    get?: (name: string) => string | null;
    ['x-forwarded-for']?: string;
  },
  fallbackRemote = ''
): string {
  const xff =
    typeof headers.get === 'function' ? headers.get('x-forwarded-for') : headers['x-forwarded-for'];
  const forwarded = xff?.split(',')[0]?.trim();
  const raw = forwarded || fallbackRemote || 'unknown';
  return raw.toLowerCase();
}

export function getClientIp(req: Request): string {
  return getClientIpFromHeaders(req.headers, req.socket.remoteAddress);
}

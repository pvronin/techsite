import type { Request } from '../next/mini-router';

interface Bucket {
  timestamps: number[];
}

export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

const globalForRateLimit = globalThis as typeof globalThis & {
  __avatechRateLimiterBuckets?: Map<string, Bucket>;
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

    // Bound total tracked buckets so memory cannot grow unboundedly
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

export function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for']?.split(',')[0]?.trim();
  const raw = forwarded || req.socket.remoteAddress || 'unknown';
  return raw.toLowerCase();
}

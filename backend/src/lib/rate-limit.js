import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { getEnv, getProviderCapabilities } from '@placepilot/backend/config/env';
import { RateLimitError } from '@placepilot/backend/lib/errors';

const memoryBuckets = new Map();
const limiterCache = new Map();
let nextBucketCleanup = 0;

function getUpstashLimiter(prefix, limit, windowSeconds) {
  const key = `${prefix}:${limit}:${windowSeconds}`;
  if (limiterCache.has(key)) return limiterCache.get(key);
  const env = getEnv();
  const redis = new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  });
  const limiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
    prefix: `rl:${prefix}`,
  });
  limiterCache.set(key, limiter);
  return limiter;
}

function checkMemoryRateLimit(key, limit, windowSeconds) {
  const now = Date.now();
  const windowMs = windowSeconds * 1000;
  if (now >= nextBucketCleanup) {
    for (const [bucketKey, bucket] of memoryBuckets) {
      if (bucket.expiresAt <= now) memoryBuckets.delete(bucketKey);
    }
    nextBucketCleanup = now + 60_000;
  }
  const entries = (memoryBuckets.get(key)?.entries || []).filter((ts) => now - ts < windowMs);
  if (entries.length >= limit) {
    const oldest = entries[0];
    const retryAfter = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    return { allowed: false, remaining: 0, retryAfter };
  }
  entries.push(now);
  memoryBuckets.set(key, { entries, expiresAt: now + windowMs });
  return { allowed: true, remaining: Math.max(0, limit - entries.length), retryAfter: 0 };
}

export async function enforceRateLimit({
  prefix = 'api',
  identifier = 'anonymous',
  limit = 60,
  windowSeconds = 60,
}) {
  const caps = getProviderCapabilities();
  const bucketKey = `${prefix}:${identifier}`;

  if (caps.redis) {
    try {
      const limiter = getUpstashLimiter(prefix, limit, windowSeconds);
      const res = await limiter.limit(identifier);
      if (!res.success) {
        const retryAfter = Math.max(1, Math.ceil((res.reset - Date.now()) / 1000));
        throw new RateLimitError('Rate limit exceeded. Please slow down and try again.', retryAfter);
      }
      return { remaining: res.remaining };
    } catch (err) {
      if (err instanceof RateLimitError) throw err;
      // Fail open to memory limiter if Upstash encounters transient outage
    }
  }

  const mem = checkMemoryRateLimit(bucketKey, limit, windowSeconds);
  if (!mem.allowed) {
    throw new RateLimitError('Rate limit exceeded. Please try again shortly.', mem.retryAfter);
  }
  return { remaining: mem.remaining };
}

export function clearMemoryRateLimits() {
  memoryBuckets.clear();
}

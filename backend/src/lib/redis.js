import { Redis } from '@upstash/redis';
import { getEnv, getProviderCapabilities } from '@placepilot/backend/config/env';

class InMemoryRedisFallback {
  constructor() {
    this.store = new Map();
    this.nextExpirySweep = 0;
  }

  async get(key) {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt && Date.now() >= entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return entry.value;
  }

  async set(key, value, opts = {}) {
    const now = Date.now();
    if (now >= this.nextExpirySweep) {
      for (const [storedKey, entry] of this.store) {
        if (entry.expiresAt && entry.expiresAt <= now) this.store.delete(storedKey);
      }
      this.nextExpirySweep = now + 60_000;
    }
    const expiresAt = opts.ex ? now + opts.ex * 1000 : null;
    this.store.set(key, { value, expiresAt });
    return 'OK';
  }

  async del(...keys) {
    let removed = 0;
    for (const k of keys) {
      if (this.store.delete(k)) removed += 1;
    }
    return removed;
  }

  async incr(key) {
    const current = Number((await this.get(key)) || 0);
    const next = current + 1;
    const prev = this.store.get(key);
    this.store.set(key, { value: next, expiresAt: prev?.expiresAt || null });
    return next;
  }

  async expire(key, seconds) {
    const prev = this.store.get(key);
    if (!prev) return 0;
    prev.expiresAt = Date.now() + seconds * 1000;
    return 1;
  }
}

const globalForRedis = globalThis;

export function getRedisClient() {
  if (globalForRedis.__placepilotRedis) {
    return globalForRedis.__placepilotRedis;
  }
  const caps = getProviderCapabilities();
  if (caps.redis) {
    const env = getEnv();
    globalForRedis.__placepilotRedis = new Redis({
      url: env.UPSTASH_REDIS_REST_URL,
      token: env.UPSTASH_REDIS_REST_TOKEN,
    });
  } else {
    globalForRedis.__placepilotRedis = new InMemoryRedisFallback();
  }
  return globalForRedis.__placepilotRedis;
}

export async function cacheGet(key) {
  try {
    const redis = getRedisClient();
    const raw = await redis.get(key);
    if (!raw) return null;
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return null;
  }
}

export async function cacheSet(key, value, ttlSeconds = 300) {
  try {
    const redis = getRedisClient();
    await redis.set(key, JSON.stringify(value), { ex: ttlSeconds });
  } catch {
    // Non-fatal cache write failure
  }
}

export async function cacheDel(...keys) {
  if (!keys.length) return;
  try {
    const redis = getRedisClient();
    await redis.del(...keys);
  } catch {
    // Non-fatal cache delete failure
  }
}

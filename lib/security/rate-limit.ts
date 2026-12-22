export interface RateLimitConfig {
  /** Maximum requests allowed within the window. */
  limit: number;
  /** Sliding window length in milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export const RATE_LIMITS = {
  LOGIN: { limit: 10, windowMs: 15 * 60 * 1000 },
  SIGNUP: { limit: 5, windowMs: 15 * 60 * 1000 },
  PASSWORD_CHANGE: { limit: 5, windowMs: 15 * 60 * 1000 },
  AI_CATEGORIZE: { limit: 40, windowMs: 60 * 1000 },
  AI_INSIGHTS: { limit: 10, windowMs: 15 * 60 * 1000 },
  FX_RATE: { limit: 60, windowMs: 60 * 1000 },
} as const satisfies Record<string, RateLimitConfig>;

// Sliding-window timestamp store (per-process; pair with Vercel Firewall / Redis at multi-region scale)
const buckets = new Map<string, number[]>();
const MAX_TRACKED_KEYS = 5000;

function pruneStore(now: number, maxWindowMs: number) {
  if (buckets.size <= MAX_TRACKED_KEYS) return;
  const cutoff = now - maxWindowMs;
  buckets.forEach((timestamps, key) => {
    const recent = timestamps.filter((t) => t > cutoff);
    if (recent.length === 0) {
      buckets.delete(key);
    } else {
      buckets.set(key, recent);
    }
  });
}

export function checkRateLimit(
  key: string,
  config: RateLimitConfig
): RateLimitResult {
  const now = Date.now();
  const windowStart = now - config.windowMs;

  pruneStore(now, config.windowMs);

  const existing = buckets.get(key) ?? [];
  const active = existing.filter((ts) => ts > windowStart);

  if (active.length >= config.limit) {
    const oldest = active[0] ?? now;
    const retryAfterMs = Math.max(1000, oldest + config.windowMs - now);
    buckets.set(key, active);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  active.push(now);
  buckets.set(key, active);

  return {
    allowed: true,
    remaining: Math.max(0, config.limit - active.length),
    retryAfterSeconds: 0,
  };
}

export function clearRateLimitStore() {
  buckets.clear();
}

export function extractClientIpFromHeaders(headersLike: {
  get(name: string): string | null;
}): string {
  const xff = headersLike.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = headersLike.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "local";
}

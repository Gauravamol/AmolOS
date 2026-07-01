// In-memory token-bucket rate limiter — REAL enforcement.
// Used by middleware to throttle abusive IPs. State lives in a module-level Map
// (resets on server restart — acceptable for this scope; in production back with Redis).
//
// Algorithm: fixed-window counter per (ip + route-class). Reset every WINDOW_MS.

const WINDOW_MS = 60_000; // 1 minute
const DEFAULT_LIMIT = 120; // requests per window per IP
const AUTH_LIMIT = 20; // stricter for auth endpoints

type Bucket = { count: number; resetAt: number };

const buckets = new Map<string, Bucket>();

// Periodic cleanup so the map doesn't grow unboundedly.
let lastCleanup = Date.now();
function cleanup() {
  const now = Date.now();
  if (now - lastCleanup < 5 * 60_000) return;
  lastCleanup = now;
  for (const [k, b] of buckets) {
    if (b.resetAt < now) buckets.delete(k);
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: number;
}

export function rateLimit(ip: string, routeClass: "default" | "auth" | "api" = "default"): RateLimitResult {
  cleanup();
  const limit = routeClass === "auth" ? AUTH_LIMIT : routeClass === "api" ? DEFAULT_LIMIT : DEFAULT_LIMIT;
  const key = `${ip}:${routeClass}`;
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || b.resetAt < now) {
    b = { count: 0, resetAt: now + WINDOW_MS };
    buckets.set(key, b);
  }
  b.count += 1;
  return {
    allowed: b.count <= limit,
    remaining: Math.max(0, limit - b.count),
    limit,
    resetAt: b.resetAt,
  };
}

/** Reset a single IP's buckets (e.g. after an admin unblocks). */
export function resetIp(ip: string) {
  for (const k of buckets.keys()) {
    if (k.startsWith(ip + ":")) buckets.delete(k);
  }
}

/**
 * Fixed-window rate limiter for the /api/parse endpoint.
 *  - With UPSTASH_REDIS_REST_URL/TOKEN set: shared across all serverless instances.
 *  - Otherwise: in-memory per instance (best effort — fine for a hobby deployment,
 *    add Upstash for real protection).
 */

export interface LimitResult {
  ok: boolean;
  remaining: number;
  retryAfter: number; // seconds
}

export interface LimitOptions {
  max?: number;
  windowSec?: number;
}

const mem = new Map<string, { count: number; reset: number }>();

export function memoryLimit(key: string, max: number, windowSec: number, now = Date.now()): LimitResult {
  if (mem.size > 5000) {
    for (const [k, v] of mem) if (v.reset <= now) mem.delete(k);
  }
  const cur = mem.get(key);
  if (!cur || cur.reset <= now) {
    mem.set(key, { count: 1, reset: now + windowSec * 1000 });
    return { ok: true, remaining: max - 1, retryAfter: 0 };
  }
  cur.count++;
  const retryAfter = Math.max(1, Math.ceil((cur.reset - now) / 1000));
  return cur.count > max ? { ok: false, remaining: 0, retryAfter } : { ok: true, remaining: max - cur.count, retryAfter: 0 };
}

export function _resetMemoryLimiter() {
  mem.clear();
}

async function upstashLimit(key: string, max: number, windowSec: number): Promise<LimitResult | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) return null;
  try {
    const k = `formfit:rl:${key}`;
    const res = await fetch(`${url.replace(/\/$/, '')}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([['INCR', k], ['EXPIRE', k, windowSec, 'NX'], ['TTL', k]]),
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { result?: number }[];
    const count = Number(data?.[0]?.result);
    const ttl = Number(data?.[2]?.result);
    if (!Number.isFinite(count)) return null;
    return count > max
      ? { ok: false, remaining: 0, retryAfter: Number.isFinite(ttl) && ttl > 0 ? ttl : windowSec }
      : { ok: true, remaining: max - count, retryAfter: 0 };
  } catch {
    return null;
  }
}

export async function rateLimit(key: string, opts: LimitOptions = {}): Promise<LimitResult> {
  const max = opts.max ?? (Number(process.env.RATE_LIMIT_MAX) || 20);
  const windowSec = opts.windowSec ?? (Number(process.env.RATE_LIMIT_WINDOW_SECONDS) || 600);
  return (await upstashLimit(key, max, windowSec)) ?? memoryLimit(key, max, windowSec);
}

export function clientIp(headers: Headers): string {
  const fwd = headers.get('x-forwarded-for');
  return (fwd?.split(',')[0] ?? headers.get('x-real-ip') ?? 'unknown').trim() || 'unknown';
}

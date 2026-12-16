/**
 * 进程内滑动窗口限流。
 * 单实例部署足够；多实例时替换为 Redis 实现（接口保持不变）。
 */
export type RateLimitOptions = {
  /** 窗口内允许的次数 */
  limit: number;
  /** 窗口长度（毫秒） */
  windowMs: number;
};

type Bucket = { hits: number[] };

const buckets = new Map<string, Bucket>();
let lastSweep = Date.now();

function sweep(now: number, windowMs: number) {
  // 每 10 分钟清理一次过期桶，避免内存无界增长
  if (now - lastSweep < 10 * 60_000) return;
  lastSweep = now;
  for (const [key, bucket] of buckets) {
    if (!bucket.hits.length || bucket.hits[bucket.hits.length - 1] < now - windowMs) buckets.delete(key);
  }
}

export type RateLimitResult = {
  ok: boolean;
  remaining: number;
  /** 需要等待的秒数（ok=false 时有意义） */
  retryAfter: number;
};

export function rateLimit(key: string, { limit, windowMs }: RateLimitOptions, now = Date.now()): RateLimitResult {
  sweep(now, windowMs);
  const bucket = buckets.get(key) ?? { hits: [] };
  bucket.hits = bucket.hits.filter((t) => t > now - windowMs);
  if (bucket.hits.length >= limit) {
    buckets.set(key, bucket);
    const oldest = bucket.hits[0] ?? now;
    return { ok: false, remaining: 0, retryAfter: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000)) };
  }
  bucket.hits.push(now);
  buckets.set(key, bucket);
  return { ok: true, remaining: limit - bucket.hits.length, retryAfter: 0 };
}

/** 登录限流：同一 IP 每分钟 10 次，同一用户名每分钟 5 次，IP 每小时 30 次 */
export function checkLoginRate(ip: string, username: string, now = Date.now()): RateLimitResult {
  const perIpHour = rateLimit(`login:ip:${ip}:h`, { limit: 30, windowMs: 60 * 60_000 }, now);
  if (!perIpHour.ok) return perIpHour;
  const perIp = rateLimit(`login:ip:${ip}`, { limit: 10, windowMs: 60_000 }, now);
  if (!perIp.ok) return perIp;
  return rateLimit(`login:user:${username.toLowerCase()}`, { limit: 5, windowMs: 60_000 }, now);
}

/** 测试用：清空所有桶 */
export function resetRateLimits() {
  buckets.clear();
}
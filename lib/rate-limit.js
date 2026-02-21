import { Ratelimit } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { env } from "./env";

const config = env();
const fallbackMemory = new Map();

function inMemoryLimit(key, max, windowSeconds) {
  const now = Date.now();
  const windowStart = now - windowSeconds * 1000;
  const records = fallbackMemory.get(key) ?? [];
  const active = records.filter((value) => value >= windowStart);
  active.push(now);
  fallbackMemory.set(key, active);
  return { success: active.length <= max, remaining: Math.max(0, max - active.length) };
}

let upstashLimiter = null;

if (config.UPSTASH_REDIS_REST_URL && config.UPSTASH_REDIS_REST_TOKEN) {
  const redis = new Redis({
    url: config.UPSTASH_REDIS_REST_URL,
    token: config.UPSTASH_REDIS_REST_TOKEN,
  });
  upstashLimiter = new Ratelimit({
    redis,
    limiter: Ratelimit.slidingWindow(
      config.GALLERY_DOWNLOAD_RATE_LIMIT,
      `${config.GALLERY_DOWNLOAD_WINDOW_SECONDS} s`,
    ),
    analytics: true,
    prefix: "msa-gallery",
  });
}

export async function rateLimitDownloads(ip) {
  const key = `download:${ip || "unknown"}`;
  if (!upstashLimiter) {
    return inMemoryLimit(
      key,
      config.GALLERY_DOWNLOAD_RATE_LIMIT,
      config.GALLERY_DOWNLOAD_WINDOW_SECONDS,
    );
  }
  const result = await upstashLimiter.limit(key);
  return {
    success: result.success,
    remaining: result.remaining,
    reset: result.reset,
  };
}

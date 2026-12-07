// src/lib/rate-limit.ts
// Rate limiting oparty o natywne bindingi Cloudflare Workers Rate Limiting
// (AUTH_RATE_LIMITER, API_RATE_LIMITER, UPLOAD_RATE_LIMITER) z bezpiecznym
// fallbackiem in-memory dla testów jednostkowych (Vitest).

import { env as workerEnv } from "cloudflare:workers";

export type RateLimiterTier = "auth" | "api" | "upload";

export interface RateLimitResult {
  allowed: boolean;
  retryAfterSeconds: number;
}

interface CfRateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

const BINDING_BY_TIER: Record<RateLimiterTier, string> = {
  auth: "AUTH_RATE_LIMITER",
  api: "API_RATE_LIMITER",
  upload: "UPLOAD_RATE_LIMITER",
};

const FALLBACK_LIMITS: Record<RateLimiterTier, { limit: number; windowMs: number }> = {
  auth: { limit: 20, windowMs: 60_000 },
  api: { limit: 60, windowMs: 60_000 },
  upload: { limit: 15, windowMs: 60_000 },
};

const fallbackBuckets = new Map<string, number[]>();

export async function checkRateLimit(
  key: string,
  tier: RateLimiterTier = "api",
): Promise<RateLimitResult> {
  const source = workerEnv as unknown as Record<string, unknown>;
  const binding = source[BINDING_BY_TIER[tier]] as CfRateLimiter | undefined;

  if (binding && typeof binding.limit === "function") {
    try {
      const { success } = await binding.limit({ key });
      return {
        allowed: success,
        retryAfterSeconds: success ? 0 : 60,
      };
    } catch (error) {
      console.error(
        JSON.stringify({
          message: "Cloudflare RateLimit binding error",
          tier,
          error: error instanceof Error ? error.message : String(error),
        }),
      );
      // Fail-open w razie awarii bindingu, żeby nie blokować legalnych użytkowników
      return { allowed: true, retryAfterSeconds: 0 };
    }
  }

  // Fallback dla testów lokalnych (Vitest bez Miniflare)
  const { limit, windowMs } = FALLBACK_LIMITS[tier];
  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = (fallbackBuckets.get(key) ?? []).filter(
    (ts) => ts > windowStart,
  );

  if (timestamps.length >= limit) {
    const retryAfterMs = Math.max(1000, timestamps[0] + windowMs - now);
    fallbackBuckets.set(key, timestamps);
    return {
      allowed: false,
      retryAfterSeconds: Math.ceil(retryAfterMs / 1000),
    };
  }

  timestamps.push(now);
  fallbackBuckets.set(key, timestamps);
  return { allowed: true, retryAfterSeconds: 0 };
}

export function getClientIp(request: Request): string {
  const cfIp = request.headers.get("CF-Connecting-IP");
  if (cfIp) return cfIp.trim();

  const forwardedFor = request.headers.get("X-Forwarded-For");
  if (forwardedFor) {
    return forwardedFor.split(",")[0].trim();
  }

  return "unknown";
}

export function resetRateLimitStore(): void {
  fallbackBuckets.clear();
}

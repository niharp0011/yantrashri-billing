/**
 * High-Performance In-Memory Sliding Window Rate Limiter
 * Provides brute-force protection, IP/User throttling, and cooldown tracking.
 */

interface RateLimitRecord {
  count: number;
  resetAt: number;
}

const stores = new Map<string, Map<string, RateLimitRecord>>();

/**
 * Checks and increments rate limit for a given key within a namespace.
 * @param namespace e.g. 'login-email', 'ai-insights', 'resend-otp'
 * @param identifier e.g. IP address, user email, or session id
 * @param maxAttempts maximum allowed attempts within window
 * @param windowSeconds duration of rate limit window in seconds
 */
export function checkRateLimit(
  namespace: string,
  identifier: string,
  maxAttempts: number,
  windowSeconds: number
): { allowed: boolean; remaining: number; retryAfterSeconds: number } {
  if (!stores.has(namespace)) {
    stores.set(namespace, new Map<string, RateLimitRecord>());
  }

  const store = stores.get(namespace)!;
  const now = Date.now();
  const cleanId = identifier.trim() || 'anonymous';
  const record = store.get(cleanId);

  // Expired or fresh window
  if (!record || now > record.resetAt) {
    store.set(cleanId, {
      count: 1,
      resetAt: now + windowSeconds * 1000,
    });
    return {
      allowed: true,
      remaining: maxAttempts - 1,
      retryAfterSeconds: 0,
    };
  }

  // Active window
  if (record.count >= maxAttempts) {
    const retryAfterSeconds = Math.max(1, Math.ceil((record.resetAt - now) / 1000));
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds,
    };
  }

  record.count += 1;
  return {
    allowed: true,
    remaining: maxAttempts - record.count,
    retryAfterSeconds: 0,
  };
}

/**
 * Resets/clears rate limit counter on successful authentication
 */
export function resetRateLimit(namespace: string, identifier: string): void {
  const store = stores.get(namespace);
  if (store) {
    store.delete(identifier.trim());
  }
}

/**
 * Extracts client IP safely from request headers (x-forwarded-for, x-real-ip)
 */
export function getClientIp(request: Request): string {
  const forwardedFor = request.headers.get('x-forwarded-for');
  if (forwardedFor) {
    return forwardedFor.split(',')[0].trim();
  }
  const realIp = request.headers.get('x-real-ip');
  if (realIp) {
    return realIp.trim();
  }
  return '127.0.0.1';
}

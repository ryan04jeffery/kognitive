import { AppError } from './errors'

/**
 * Small in-memory sliding-window limiter, keyed by anything (user id, IP hash…).
 * Good enough for a single-instance demo; a multi-instance deploy would move this to Redis.
 */
export function createRateLimiter({ limit, windowMs }: { limit: number; windowMs: number }) {
  const hits = new Map<string, number[]>()

  return {
    /** Records a hit, throwing 429 if the key is over its limit. */
    consume(key: string, now = Date.now()) {
      const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs)
      if (recent.length >= limit) {
        const retryInSeconds = Math.ceil((windowMs - (now - recent[0]!)) / 1000)
        hits.set(key, recent)
        throw new AppError(
          429,
          'RATE_LIMITED',
          `Slow down a little. Try again in ${retryInSeconds}s.`,
        )
      }
      recent.push(now)
      hits.set(key, recent)
      // Opportunistic cleanup so idle keys do not accumulate forever.
      if (hits.size > 10_000) {
        for (const [k, times] of hits) if (times.every((t) => now - t >= windowMs)) hits.delete(k)
      }
    },
  }
}

import { createHash } from 'node:crypto'
import { createError, getRequestHeader, setResponseHeader } from 'h3'
import type { H3Event } from 'h3'

interface RateLimitBucket {
  count: number
  expiresAt: number
}

const buckets = new Map<string, RateLimitBucket>()
let requestsSinceCleanup = 0

export function getClientIp(event: H3Event): string {
  const cloudflareIp = getRequestHeader(event, 'cf-connecting-ip')?.trim()
  return cloudflareIp && !cloudflareIp.includes(',')
    ? cloudflareIp
    : event.node.req.socket.remoteAddress || 'unknown'
}

export function consumeRateLimit(
  namespace: string,
  identity: string,
  maxAttempts: number,
  windowMs: number,
): number | null {
  const now = Date.now()
  const identityHash = createHash('sha256').update(identity.trim().toLowerCase()).digest('hex')
  const key = `${namespace}:${identityHash}`
  const current = buckets.get(key)

  requestsSinceCleanup++
  if (requestsSinceCleanup >= 256) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.expiresAt <= now)
        buckets.delete(bucketKey)
    }
    while (buckets.size > 10_000) {
      const oldestKey = buckets.keys().next().value
      if (!oldestKey)
        break
      buckets.delete(oldestKey)
    }
    requestsSinceCleanup = 0
  }

  if (!current || current.expiresAt <= now) {
    buckets.set(key, { count: 1, expiresAt: now + windowMs })
    return null
  }

  if (current.count >= maxAttempts)
    return Math.max(1, Math.ceil((current.expiresAt - now) / 1000))

  current.count++
  return null
}

export function throwRateLimitError(event: H3Event, retryAfter: number): never {
  setResponseHeader(event, 'Retry-After', String(retryAfter))
  throw createError({
    statusCode: 429,
    statusMessage: 'Too Many Requests',
    message: 'Muitas tentativas. Tente novamente mais tarde.',
    data: { code: 'rate_limited', retryAfter },
  })
}

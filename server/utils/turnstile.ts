import { createError, getRequestHeader } from 'h3'
import type { H3Event } from 'h3'

const SITEVERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

export function turnstileSecretKey(): string {
  return String(useRuntimeConfig().turnstileSecretKey || '').trim()
}

function remoteIp(event: H3Event): string | undefined {
  try {
    const forwarded = getRequestHeader(event, 'x-forwarded-for')
    const ip = forwarded?.split(',')[0]?.trim() || getRequestHeader(event, 'x-real-ip')?.trim()
    return ip || undefined
  }
  catch {
    return undefined
  }
}

/**
 * Valida o token do Cloudflare Turnstile junto ao siteverify.
 *
 * Sem chave secreta configurada, o cadastro segue sem a verificação (dev e
 * testes). Em produção, porém, recusamos: melhor falhar fechado do que abrir
 * o cadastro para robôs por falta de configuração.
 */
export async function verifyTurnstileToken(event: H3Event, token: unknown, secret: string = turnstileSecretKey()): Promise<void> {
  if (!secret) {
    const testMode = process.env.NODE_ENV === 'test' || Boolean(process.env.VITEST)
    if (process.env.NODE_ENV === 'production' && !testMode) {
      throw createError({
        statusCode: 503,
        message: 'A verificação anti-robô não está configurada. Tente novamente mais tarde.',
        data: { code: 'turnstile_not_configured' },
      })
    }
    return
  }

  if (typeof token !== 'string' || !token.trim() || token.length > 2048) {
    throw createError({
      statusCode: 400,
      message: 'Confirme que você não é um robô e tente novamente.',
      data: { code: 'turnstile_failed' },
    })
  }

  const ip = remoteIp(event)
  let result: { success?: boolean } | null = null
  try {
    const response = await fetch(SITEVERIFY_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        secret,
        response: token,
        ...(ip ? { remoteip: ip } : {}),
      }),
      signal: AbortSignal.timeout(5000),
    })
    result = await response.json() as { success?: boolean }
  }
  catch (cause) {
    console.error('[turnstile] falha ao verificar o token:', cause)
    throw createError({
      statusCode: 503,
      message: 'Não foi possível confirmar que você não é um robô. Tente novamente em instantes.',
      data: { code: 'turnstile_unavailable' },
    })
  }

  if (!result?.success) {
    throw createError({
      statusCode: 400,
      message: 'Confirme que você não é um robô e tente novamente.',
      data: { code: 'turnstile_failed' },
    })
  }
}

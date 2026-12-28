import { resolveMx } from 'node:dns/promises'

const GMAIL_DOMAINS = new Set(['gmail.com', 'googlemail.com'])

/**
 * Normaliza o e-mail para comparação de duplicidade.
 *
 * No Gmail o provedor ignora pontos e o sufixo `+tag` no local-part, então
 * `Nome.Sobrenome+teste@gmail.com` e `nomesobrenome@gmail.com` são a mesma
 * caixa de entrada. Nos demais domínios só normalizamos caixa e espaços.
 */
export function normalizeEmail(email: string): string {
  const trimmed = email.trim().toLowerCase()
  const at = trimmed.lastIndexOf('@')
  if (at <= 0) return trimmed

  const domain = trimmed.slice(at + 1)
  if (!GMAIL_DOMAINS.has(domain)) return trimmed

  const local = trimmed.slice(0, at)
  const withoutTag = local.split('+')[0] ?? ''
  const collapsed = withoutTag.replace(/\./g, '')
  return `${collapsed}@gmail.com`
}

/** Extrai o domínio do e-mail (`''` quando o endereço não tem `@`). */
export function domainOf(email: string): string {
  const at = email.lastIndexOf('@')
  return at < 0 ? '' : email.slice(at + 1).trim().toLowerCase().replace(/\.+$/, '')
}

export type MxRecordsResolver = (domain: string) => Promise<Array<{ exchange: string }>>
export type MailDomainStatus =
  | { status: 'ok' }
  | { status: 'invalid', reason: 'malformed' | 'no_records' }
  | { status: 'unavailable', cause: unknown }

const MX_CACHE_TTL_MS = 60 * 60_000
const MX_CACHE_LIMIT = 5000
const mxCache = new Map<string, { ok: boolean, expiresAt: number }>()

/** Códigos de erro de DNS que significam "este domínio não recebe e-mail". */
const MISSING_RECORD_CODES = new Set(['ENOTFOUND', 'ENODATA', 'EBADNAME', 'ESERVFAIL'])

export function clearMxCache(): void {
  mxCache.clear()
}

function readCached(domain: string): boolean | null {
  const entry = mxCache.get(domain)
  if (!entry) return null
  if (entry.expiresAt <= Date.now()) {
    mxCache.delete(domain)
    return null
  }
  return entry.ok
}

function writeCached(domain: string, ok: boolean): void {
  if (mxCache.size >= MX_CACHE_LIMIT) mxCache.clear()
  mxCache.set(domain, { ok, expiresAt: Date.now() + MX_CACHE_TTL_MS })
}

function errorCode(cause: unknown): string | null {
  if (cause && typeof cause === 'object' && 'code' in cause) {
    const code = (cause as { code?: unknown }).code
    return typeof code === 'string' ? code : null
  }
  return null
}

/**
 * Confere se o domínio tem registros MX válidos (ou seja, se pode receber
 * e-mail). Resultados definitivos ficam em cache por 1h para não repetir DNS
 * a cada tentativa de cadastro; falhas de rede não são cacheadas.
 */
export async function checkMailDomain(domain: string, resolver: MxRecordsResolver = resolveMx): Promise<MailDomainStatus> {
  const candidate = domain.trim().toLowerCase().replace(/\.+$/, '')
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(candidate)) {
    return { status: 'invalid', reason: 'malformed' }
  }

  const cached = readCached(candidate)
  if (cached !== null) {
    return cached ? { status: 'ok' } : { status: 'invalid', reason: 'no_records' }
  }

  try {
    const records = await resolver(candidate)
    const usable = Array.isArray(records)
      && records.some(record => typeof record?.exchange === 'string' && record.exchange.trim() !== '' && record.exchange.trim() !== '.')

    writeCached(candidate, usable)
    return usable ? { status: 'ok' } : { status: 'invalid', reason: 'no_records' }
  }
  catch (cause) {
    const code = errorCode(cause)
    if (code && MISSING_RECORD_CODES.has(code)) {
      writeCached(candidate, false)
      return { status: 'invalid', reason: 'no_records' }
    }
    // Sem código conhecido (timeout, EAI_AGAIN, DNS fora do ar): não decide agora.
    return { status: 'unavailable', cause }
  }
}

/**
 * A validação de MX fica desligada nos testes: os domínios usados ali
 * (`dashacave.test`) não têm registros DNS públicos.
 */
export function mxValidationEnabled(): boolean {
  if (process.env.NODE_ENV === 'test' || process.env.VITEST) return false

  let configured = ''
  try {
    configured = String(useRuntimeConfig().emailMxValidation ?? '').trim().toLowerCase()
  }
  catch {
    return true
  }
  if (!configured) return true
  return configured !== 'false' && configured !== '0' && configured !== 'off'
}

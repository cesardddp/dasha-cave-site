import { resolveMx } from 'node:dns/promises'
import { mxValidationEnabled } from '../utils/email-validation'

const PROBE_DOMAIN = 'gmail.com'
const PROBE_TIMEOUT_MS = 5000

/**
 * Sonda o DNS na subida do servidor para avisar no log quando a consulta de MX
 * (usada no cadastro) não funciona neste host — porta 53 bloqueada, resolver
 * inacessível, etc. Sem isso a falha só apareceria no primeiro cadastro, como
 * 503 `email_domain_unavailable`.
 */
export default defineNitroPlugin(() => {
  if (!mxValidationEnabled()) {
    console.info('[mx] Validação de MX desligada (NUXT_EMAIL_MX_VALIDATION): o cadastro não fará consultas DNS.')
    return
  }

  void probeMx()
})

async function probeMx(): Promise<void> {
  const startedAt = Date.now()
  let timer: ReturnType<typeof setTimeout> | undefined

  try {
    const records = await Promise.race([
      resolveMx(PROBE_DOMAIN),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error('timeout de DNS'), { code: 'ETIMEOUT' })), PROBE_TIMEOUT_MS)
      }),
    ])
    const exchange = records.find(record => record.exchange && record.exchange !== '.')?.exchange
    console.info(`[mx] DNS OK: ${PROBE_DOMAIN} possui MX (${exchange ?? 'sem exchange útil'}) em ${Date.now() - startedAt}ms.`)
  }
  catch (cause) {
    const code = cause && typeof cause === 'object' && 'code' in cause
      ? String((cause as { code?: unknown }).code)
      : 'desconhecido'
    const blocked = ['ETIMEOUT', 'EAI_AGAIN', 'ESERVFAIL', 'ECONNREFUSED', 'ECONNRESET'].includes(code)
    const hint = blocked
      ? ' O cadastro vai responder 503 (email_domain_unavailable): libere a saída UDP/TCP 53 ou defina NUXT_EMAIL_MX_VALIDATION=false.'
      : ''
    console.warn(`[mx] Falha ao consultar MX de ${PROBE_DOMAIN} (${code}) em ${Date.now() - startedAt}ms.${hint}`)
  }
  finally {
    if (timer) clearTimeout(timer)
  }
}

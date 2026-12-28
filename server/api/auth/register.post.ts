import type { H3Event } from 'h3'
import { issueAuthToken } from '../../utils/auth-tokens'
import { createUserAccount, findAccountByNormalizedEmail } from '../../utils/db'
import { sendVerificationEmail } from '../../utils/mail'
import { ensureDisposableDomains, isDisposableEmail } from '../../utils/disposable-email'
import { checkMailDomain, domainOf, mxValidationEnabled, normalizeEmail } from '../../utils/email-validation'
import { verifyTurnstileToken } from '../../utils/turnstile'
import { consumeRateLimit, getClientIp, throwRateLimitError } from '../../utils/rate-limit'

function uniqueEmailError(cause: unknown): cause is Error & { errcode: number } {
  return cause instanceof Error
    && 'errcode' in cause
    && cause.errcode === 2067
}

const registerMessage = 'Se o cadastro puder ser concluído, enviaremos um e-mail de confirmação.'
// Mensagem única para qualquer endereço recusado por política interna: não
// revela se o bloqueio veio da blocklist de descartáveis ou de MX ausente.
const blockedEmailMessage = 'Este endereço de e-mail não pode ser usado. Escolha outro.'

export default defineEventHandler(async (event) => {
  const retryAfter = consumeRateLimit('auth:register:ip', getClientIp(event), 5, 60_000)
  if (retryAfter)
    throwRateLimitError(event, retryAfter)

  return proceedWithRegister(event)
})

async function proceedWithRegister(event: H3Event) {
  const body: unknown = await readBody(event)
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw createError({ statusCode: 400, message: 'Dados de cadastro inválidos' })
  }

  const input = body as Record<string, unknown>
  const name = typeof input.name === 'string' ? input.name.trim() : ''
  const email = typeof input.email === 'string' ? input.email.trim().toLowerCase() : ''
  const password = typeof input.password === 'string' ? input.password : ''
  const turnstileToken = typeof input.turnstileToken === 'string' ? input.turnstileToken.trim() : ''

  if (name.length < 2 || name.length > 100) {
    throw createError({ statusCode: 400, message: 'O nome deve ter entre 2 e 100 caracteres' })
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw createError({ statusCode: 400, message: 'Informe um e-mail válido' })
  }
  if (password.length < 8 || password.length > 128) {
    throw createError({ statusCode: 400, message: 'A senha deve ter entre 8 e 128 caracteres' })
  }

  // Atualiza a blocklist em segundo plano e nunca bloqueia o cadastro se falhar.
  await ensureDisposableDomains()
  if (isDisposableEmail(email)) {
    throw createError({ statusCode: 400, message: blockedEmailMessage })
  }

  const emailRetryAfter = consumeRateLimit('auth:register:email', email, 5, 60 * 60_000)
  if (emailRetryAfter) {
    setResponseStatus(event, 201)
    return { message: registerMessage }
  }

  const normalized = normalizeEmail(email)
  // Aliases do Gmail (`+tag`, pontos) levam à mesma caixa de entrada: recusar
  // evita contas duplicadas apontando para o mesmo endereço. A checagem só
  // vale para aliases — endereços idênticos seguem o fluxo genérico abaixo,
  // que não revela se a conta já existe.
  if (normalized !== email && await findAccountByNormalizedEmail(email)) {
    throw createError({
      statusCode: 400,
      message: 'Este e-mail já está cadastrado. Use o mesmo endereço para entrar ou recuperar a senha.',
    })
  }

  if (mxValidationEnabled()) {
    const mailDomain = await checkMailDomain(domainOf(email))
    if (mailDomain.status === 'invalid') {
      throw createError({ statusCode: 400, message: blockedEmailMessage })
    }
    if (mailDomain.status === 'unavailable') {
      console.error('[register] consulta DNS indisponível:', mailDomain.cause)
      throw createError({
        statusCode: 503,
        message: 'Não foi possível validar o e-mail agora. Tente novamente em instantes.',
        data: { code: 'email_domain_unavailable' },
      })
    }
  }

  // Verify Turnstile token
  await verifyTurnstileToken(event, turnstileToken)

  const passwordHash = await hashPassword(password)
  let account
  try {
    account = await createUserAccount({ name, email, passwordHash })
  }
  catch (cause) {
    if (uniqueEmailError(cause)) {
      setResponseStatus(event, 201)
      return { message: registerMessage }
    }
    throw cause
  }

  const { token } = await issueAuthToken(account.id, 'email_verification')
  void sendVerificationEmail(event, { name: account.name, email: account.email }, token)
    .catch(cause => console.error(`[mail] confirmação não enviada para ${account.email}:`, cause))

  setResponseStatus(event, 201)
  return { message: registerMessage }
}

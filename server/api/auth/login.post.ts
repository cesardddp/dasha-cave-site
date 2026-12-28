import type { H3Event } from 'h3'
import { eq } from 'drizzle-orm'
import { users } from '../../database/schema'
import { readUserRole } from '../../utils/user-roles'
import { incrementUserSessionVersion, useDatabase } from '../../utils/db'
import { consumeRateLimit, getClientIp, throwRateLimitError } from '../../utils/rate-limit'

export default defineEventHandler(async (event) => {
  const retryAfter = consumeRateLimit('auth:login:ip', getClientIp(event), 5, 60_000)
  if (retryAfter)
    throwRateLimitError(event, retryAfter)

  return proceedWithLogin(event)
})

async function proceedWithLogin(event: H3Event) {
  const body = await readBody<{ email?: string, password?: string }>(event)
  const email = body?.email?.trim().toLowerCase()
  const password = body?.password ?? ''

  if (!email || !password) {
    throw createError({ statusCode: 400, message: 'E-mail e senha são obrigatórios' })
  }

  const emailRetryAfter = consumeRateLimit('auth:login:email', email, 20, 60 * 60_000)
  if (emailRetryAfter)
    throwRateLimitError(event, emailRetryAfter)

  const db = await useDatabase()
  const [account] = await db.select().from(users).where(eq(users.email, email)).limit(1)

  if (!account || !(await verifyPassword(account.passwordHash, password))) {
    throw createError({ statusCode: 401, message: 'E-mail ou senha inválidos' })
  }

  if (!account.emailVerifiedAt) {
    throw createError({
      statusCode: 403,
      message: 'Confirme seu e-mail antes de entrar',
      data: { code: 'email_not_verified' },
    })
  }

  const sessionVersion = await incrementUserSessionVersion(account.id)
  if (sessionVersion === null) {
    throw createError({ statusCode: 401, message: 'A conta não está mais disponível' })
  }

  const role = await readUserRole(event, account.id)
  const user = {
    id: account.id,
    name: account.name,
    email: account.email,
    avatar: account.avatar,
    role,
  }

  await setUserSession(event, {
    user,
    loggedInAt: new Date().toISOString(),
    sessionVersion,
  })

  return user
}

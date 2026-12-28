import type { H3Event } from 'h3'
import { getUserSessionVersion } from './db'

export async function getValidUserSession(event: H3Event) {
  const session = await getUserSession(event)
  const user = session.user

  if (!user)
    return null

  const sessionVersion = await getUserSessionVersion(user.id)
  if (sessionVersion !== session.sessionVersion) {
    await clearUserSession(event)
    return null
  }

  return session
}

export async function requireValidUserSession(event: H3Event) {
  const session = await getValidUserSession(event)
  if (!session?.user) {
    throw createError({ statusCode: 401, message: 'A sessão expirou. Entre novamente.' })
  }

  return session
}

import { incrementUserSessionVersion } from '../../utils/db'
import { getValidUserSession } from '../../utils/user-session'

export default defineEventHandler(async (event) => {
  const session = await getValidUserSession(event)
  if (session?.user)
    await incrementUserSessionVersion(session.user.id)
  await clearUserSession(event)
  return { ok: true }
})

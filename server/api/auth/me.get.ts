import { readUserRole } from '../../utils/user-roles'
import { getValidUserSession } from '../../utils/user-session'

export default defineEventHandler(async (event) => {
  const session = await getValidUserSession(event)
  if (!session?.user) return null

  const role = await readUserRole(event, session.user.id)
  return { ...session.user, role }
})

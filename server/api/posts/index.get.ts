import { selectPosts } from '../../utils/posts'
import { readUserRole } from '../../utils/user-roles'
import { getValidUserSession } from '../../utils/user-session'

export default defineEventHandler(async (event) => {
  const db = await useDatabase()
  const query = getQuery(event)
  const readParam = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)

  const session = await getValidUserSession(event)
  const isAdmin = session?.user ? await readUserRole(event, session.user.id) === 'admin' : false

  // Rascunhos só entram na listagem para administradores; visitantes nunca os veem.
  return await selectPosts(db, undefined, {
    type: readParam(query.type),
    bookSlug: readParam(query.bookSlug),
    includeDrafts: isAdmin,
  })
})

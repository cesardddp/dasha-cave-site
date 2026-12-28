import { selectPosts } from '../../utils/posts'
import { readUserRole } from '../../utils/user-roles'
import { getValidUserSession } from '../../utils/user-session'

export default defineEventHandler(async (event) => {
  const slug = getRouterParam(event, 'slug')

  if (!slug) {
    throw createError({ statusCode: 400, message: 'Slug obrigatório' })
  }

  const session = await getValidUserSession(event)
  const isAdmin = session?.user ? await readUserRole(event, session.user.id) === 'admin' : false

  // Rascunho existe, mas só o admin pode ler. Para os demais é como se não existisse.
  const db = await useDatabase()
  const [post] = await selectPosts(db, slug, { includeDrafts: isAdmin })

  if (!post) {
    throw createError({ statusCode: 404, message: 'Post não encontrado' })
  }

  return post
})

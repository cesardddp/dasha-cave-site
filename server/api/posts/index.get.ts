import { selectPosts } from '../../utils/posts'

export default defineEventHandler(async (event) => {
  const db = await useDatabase()
  const query = getQuery(event)
  const readParam = (value: unknown) => (typeof value === 'string' && value.trim() ? value.trim() : null)

  return await selectPosts(db, undefined, {
    type: readParam(query.type),
    bookSlug: readParam(query.bookSlug),
  })
})

import { posts } from '../../database/schema'
import { normalizePostInput, uniquePostSlug } from '../../utils/post-input'
import { postRowValues, selectPosts } from '../../utils/posts'
import { requireAdminSession } from '../../utils/user-roles'

export default defineEventHandler(async (event) => {
  const user = await requireAdminSession(event)
  const values = normalizePostInput(await readBody(event))

  const db = await useDatabase()
  const slug = await uniquePostSlug(db, values.title)

  const [created] = await db
    .insert(posts)
    .values({
      slug,
      ...postRowValues(values),
      authorId: user.id,
    })
    .returning({ slug: posts.slug })

  setResponseStatus(event, 201)

  const [post] = await selectPosts(db, created.slug, { includeDrafts: true })
  return post ?? created
})

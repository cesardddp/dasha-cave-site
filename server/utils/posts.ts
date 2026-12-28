import { type SQL, and, desc, eq, ne } from 'drizzle-orm'
import { posts, users } from '../database/schema'
import type { PostInput } from './post-input'

type Database = Awaited<ReturnType<typeof useDatabase>>

export interface PostFilter {
  type?: string | null
  bookSlug?: string | null
  /**
   * Rascunhos só entram na consulta quando explicitamente pedidos. O padrão é
   * negá-los, então nenhuma rota pública precisa lembrar de filtrar.
   */
  includeDrafts?: boolean
}

function decodeImages(value: string | null): string[] {
  if (!value) return []
  try {
    const parsed = JSON.parse(value) as unknown
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : []
  }
  catch {
    return []
  }
}

/**
 * A galeria vive como JSON em uma coluna de texto: serializamos antes de
 * gravar para o Drizzle não tentar vincular o array direto no SQLite.
 */
export function postRowValues(values: PostInput) {
  return { ...values, images: JSON.stringify(values.images) }
}

/**
 * Helper compartilhado entre os handlers REST e os resolvers GraphQL:
 * seleciona os campos de post + autor em uma única query com join.
 */
export async function selectPosts(db: Database, slug?: string, filter: PostFilter = {}) {
  const query = db
    .select({
      id: posts.id,
      slug: posts.slug,
      title: posts.title,
      description: posts.description,
      content: posts.content,
      image: posts.image,
      images: posts.images,
      badge: posts.badge,
      type: posts.type,
      bookSlug: posts.bookSlug,
      imagePosition: posts.imagePosition,
      status: posts.status,
      publishedAt: posts.publishedAt,
      authorName: users.name,
      authorAvatar: users.avatar,
      authorBio: users.bio,
    })
    .from(posts)
    .innerJoin(users, eq(posts.authorId, users.id))
    .$dynamic()

  const conditions = [
    slug ? eq(posts.slug, slug) : undefined,
    filter.type ? eq(posts.type, filter.type) : undefined,
    filter.bookSlug ? eq(posts.bookSlug, filter.bookSlug) : undefined,
    filter.includeDrafts ? undefined : ne(posts.status, 'draft'),
  ].filter((condition): condition is SQL => condition !== undefined)

  if (conditions.length) {
    query.where(conditions.length === 1 ? conditions[0]! : and(...conditions))
  }

  const rows = slug
    ? await query.limit(1)
    : await query.orderBy(desc(posts.publishedAt))

  return rows.map(row => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    content: row.content,
    image: row.image,
    images: decodeImages(row.images),
    badge: row.badge,
    type: row.type,
    bookSlug: row.bookSlug,
    imagePosition: row.imagePosition,
    status: row.status,
    publishedAt: row.publishedAt,
    author: { name: row.authorName, avatar: row.authorAvatar, bio: row.authorBio },
  }))
}

/**
 * Atualiza um post existente. O slug é preservado: editar o texto (mesmo o
 * título) não invalida links já publicados.
 */
export async function updatePost(db: Database, slug: string, values: PostInput) {
  const [updated] = await db
    .update(posts)
    .set(postRowValues(values))
    .where(eq(posts.slug, slug))
    .returning({ id: posts.id })

  if (!updated) return null

  const [post] = await selectPosts(db, slug, { includeDrafts: true })
  return post ?? null
}

export async function removePost(db: Database, slug: string) {
  const removed = await db
    .delete(posts)
    .where(eq(posts.slug, slug))
    .returning({ id: posts.id })

  return removed.length > 0
}

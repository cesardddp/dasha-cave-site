import { and, asc, eq, isNull, isNotNull } from 'drizzle-orm'
import { commentRevisions, comments, posts, users } from '../database/schema'
import type { CommentStatus } from '../database/schema'
import { shouldRequireReapproval } from './text-diff'

type Database = Awaited<ReturnType<typeof useDatabase>>

export const COMMENT_MAX_LENGTH = 2000

export interface CommentViewer {
  id: number
  isAdmin: boolean
}

export interface PublicComment {
  id: number
  content: string | null
  status: CommentStatus
  createdAt: string
  updatedAt: string
  editedAt: string | null
  deleted: boolean
  canEdit: boolean
  canDelete: boolean
  author: { id: number, name: string, avatar: string | null }
  replies: PublicComment[]
}

interface CommentRow {
  id: number
  postId: number
  parentId: number | null
  content: string
  status: CommentStatus
  createdAt: string
  updatedAt: string
  editedAt: string | null
  deletedAt: string | null
  authorId: number
  authorName: string
  authorAvatar: string | null
}

const commentColumns = {
  id: comments.id,
  postId: comments.postId,
  parentId: comments.parentId,
  content: comments.content,
  status: comments.status,
  createdAt: comments.createdAt,
  updatedAt: comments.updatedAt,
  editedAt: comments.editedAt,
  deletedAt: comments.deletedAt,
  authorId: comments.authorId,
  authorName: users.name,
  authorAvatar: users.avatar,
}

function selectComments(db: Database) {
  return db
    .select(commentColumns)
    .from(comments)
    .innerJoin(users, eq(comments.authorId, users.id))
    .$dynamic()
}

/** Conteúdo é sempre texto puro: normaliza espaços e limita o tamanho. */
export function normalizeCommentContent(value: string): string {
  const content = value.replace(/\r\n/g, '\n').trim()

  if (!content) {
    throw createError({ statusCode: 400, message: 'Escreva um comentário antes de enviar.' })
  }
  if (content.length > COMMENT_MAX_LENGTH) {
    throw createError({
      statusCode: 400,
      message: `O comentário pode ter no máximo ${COMMENT_MAX_LENGTH} caracteres.`,
    })
  }

  return content
}

export async function findPostIdBySlug(db: Database, slug: string): Promise<number | null> {
  const [post] = await db
    .select({ id: posts.id })
    .from(posts)
    .where(eq(posts.slug, slug))
    .limit(1)

  return post?.id ?? null
}

function toPublicComment(row: CommentRow, viewer: CommentViewer | null): PublicComment {
  const deleted = row.deletedAt !== null
  const isAuthor = viewer !== null && viewer.id === row.authorId

  return {
    id: row.id,
    content: deleted ? null : row.content,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    editedAt: row.editedAt,
    deleted,
    canEdit: !deleted && isAuthor,
    canDelete: !deleted && (isAuthor || viewer?.isAdmin === true),
    author: { id: row.authorId, name: row.authorName, avatar: row.authorAvatar },
    replies: [],
  }
}

/**
 * Monta a árvore de no máximo dois níveis. Comentários removidos aparecem como
 * placeholder apenas enquanto tiverem respostas; caso contrário somem da lista.
 */
function buildCommentTree(rows: CommentRow[], viewer: CommentViewer | null): PublicComment[] {
  const roots: PublicComment[] = []
  const byId = new Map<number, PublicComment>()
  const repliesByParent = new Map<number, PublicComment[]>()

  for (const row of rows) {
    if (row.parentId === null) {
      const comment = toPublicComment(row, viewer)
      byId.set(row.id, comment)
      roots.push(comment)
      continue
    }

    const reply = toPublicComment(row, viewer)
    const bucket = repliesByParent.get(row.parentId) ?? []
    bucket.push(reply)
    repliesByParent.set(row.parentId, bucket)
  }

  return roots
    .filter((root) => {
      root.replies = repliesByParent.get(root.id) ?? []
      return !(root.deleted && root.replies.length === 0)
    })
}

/**
 * Comentários visíveis para um post: os aprovados de todo mundo + os do próprio
 * visitante em qualquer estado (para ele acompanhar a moderação).
 */
export async function listPostComments(
  db: Database,
  postId: number,
  viewer: CommentViewer | null,
): Promise<PublicComment[]> {
  const rows = await selectComments(db)
    .where(eq(comments.postId, postId))
    .orderBy(asc(comments.createdAt), asc(comments.id))

  const visible = (rows as CommentRow[]).filter((row) => {
    if (row.status === 'approved') return true
    if (viewer === null) return false
    // Administradores enxergam a fila de moderação direto no post.
    return viewer.isAdmin || row.authorId === viewer.id
  })

  return buildCommentTree(visible, viewer)
}

export async function listCommentsForModeration(
  db: Database,
  status: CommentStatus | null,
  filter: { editedOnly?: boolean } = {},
): Promise<(PublicComment & { postSlug: string, postTitle: string, revisionCount: number })[]> {
  const query = db
    .select({ ...commentColumns, postSlug: posts.slug, postTitle: posts.title })
    .from(comments)
    .innerJoin(users, eq(comments.authorId, users.id))
    .innerJoin(posts, eq(comments.postId, posts.id))
    .$dynamic()

  const conditions = []
  if (status) conditions.push(eq(comments.status, status))
  if (filter.editedOnly) conditions.push(isNotNull(comments.editedAt))
  if (conditions.length) query.where(and(...conditions))

  const rows = await query.orderBy(asc(comments.createdAt), asc(comments.id))

  const revisionRows = await db
    .select({ commentId: commentRevisions.commentId })
    .from(commentRevisions)

  const revisionCounts = new Map<number, number>()
  for (const row of revisionRows) {
    revisionCounts.set(row.commentId, (revisionCounts.get(row.commentId) ?? 0) + 1)
  }

  return (rows as (CommentRow & { postSlug: string, postTitle: string })[]).map(row => ({
    ...toPublicComment(row, null),
    postSlug: row.postSlug,
    postTitle: row.postTitle,
    revisionCount: revisionCounts.get(row.id) ?? 0,
  }))
}

export async function createComment(
  db: Database,
  input: { postId: number, authorId: number, parentId: number | null, content: string, isAdmin?: boolean },
): Promise<PublicComment> {
  const content = normalizeCommentContent(input.content)
  const isAdmin = input.isAdmin === true

  if (input.parentId !== null) {
    const [parent] = await db
      .select({ id: comments.id, parentId: comments.parentId, postId: comments.postId })
      .from(comments)
      .where(and(eq(comments.id, input.parentId), isNull(comments.deletedAt)))
      .limit(1)

    if (!parent || parent.postId !== input.postId) {
      throw createError({ statusCode: 404, message: 'O comentário respondido não existe mais.' })
    }
    // Respostas têm apenas um nível: não é possível responder uma resposta.
    if (parent.parentId !== null) {
      throw createError({ statusCode: 400, message: 'Só é possível responder ao comentário principal.' })
    }
  }

  const now = new Date().toISOString()
  const [created] = await db
    .insert(comments)
    .values({
      postId: input.postId,
      authorId: input.authorId,
      parentId: input.parentId,
      content,
      // Comentários de administradores já nascem publicados.
      status: isAdmin ? 'approved' : 'pending',
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: comments.id })

  if (!created) {
    throw createError({ statusCode: 500, message: 'Não foi possível salvar o comentário.' })
  }

  const [row] = await selectComments(db).where(eq(comments.id, created.id)).limit(1)
  return toPublicComment(row as CommentRow, { id: input.authorId, isAdmin })
}

export async function updateComment(
  db: Database,
  input: { id: number, authorId: number, content: string, isAdmin?: boolean },
): Promise<PublicComment> {
  const content = normalizeCommentContent(input.content)
  const isAdmin = input.isAdmin === true

  const [existing] = await db
    .select({
      id: comments.id,
      authorId: comments.authorId,
      content: comments.content,
      status: comments.status,
      deletedAt: comments.deletedAt,
    })
    .from(comments)
    .where(eq(comments.id, input.id))
    .limit(1)

  if (!existing || existing.deletedAt !== null) {
    throw createError({ statusCode: 404, message: 'Comentário não encontrado.' })
  }
  if (existing.authorId !== input.authorId) {
    throw createError({ statusCode: 403, message: 'Você só pode editar seus próprios comentários.' })
  }

  const now = new Date().toISOString()

  // Guarda o texto anterior para o histórico de edições do painel.
  if (existing.content !== content) {
    await db.insert(commentRevisions).values({
      commentId: existing.id,
      authorId: existing.authorId,
      content: existing.content,
      status: existing.status,
      createdAt: now,
    })
  }

  // Edições grandes voltam para a fila de moderação; ajustes pequenos mantêm
  // o status atual. Administradores nunca precisam de nova aprovação.
  let status: CommentStatus = existing.status
  if (isAdmin) {
    status = 'approved'
  }
  else if (shouldRequireReapproval(existing.content, content)) {
    status = 'pending'
  }

  await db
    .update(comments)
    .set({ content, status, editedAt: now, updatedAt: now })
    .where(eq(comments.id, input.id))

  const [row] = await selectComments(db).where(eq(comments.id, input.id)).limit(1)
  return toPublicComment(row as CommentRow, { id: input.authorId, isAdmin })
}

export interface CommentRevisionView {
  id: number
  content: string
  status: CommentStatus
  createdAt: string
  author: { id: number, name: string, avatar: string | null }
}

/** Histórico de edições de um comentário, do mais antigo ao mais recente. */
export async function listCommentRevisions(
  db: Database,
  commentId: number,
): Promise<CommentRevisionView[]> {
  const rows = await db
    .select({
      id: commentRevisions.id,
      content: commentRevisions.content,
      status: commentRevisions.status,
      createdAt: commentRevisions.createdAt,
      authorId: users.id,
      authorName: users.name,
      authorAvatar: users.avatar,
    })
    .from(commentRevisions)
    .innerJoin(users, eq(commentRevisions.authorId, users.id))
    .where(eq(commentRevisions.commentId, commentId))
    .orderBy(asc(commentRevisions.createdAt), asc(commentRevisions.id))

  return rows.map(row => ({
    id: row.id,
    content: row.content,
    status: row.status,
    createdAt: row.createdAt,
    author: { id: row.authorId, name: row.authorName, avatar: row.authorAvatar },
  }))
}

/** Soft delete: preserva a linha para não quebrar a conversa das respostas. */
export async function softDeleteComment(
  db: Database,
  input: { id: number, actorId: number, isAdmin: boolean },
): Promise<boolean> {
  const [existing] = await db
    .select({ id: comments.id, authorId: comments.authorId, deletedAt: comments.deletedAt })
    .from(comments)
    .where(eq(comments.id, input.id))
    .limit(1)

  if (!existing || existing.deletedAt !== null) return false
  if (existing.authorId !== input.actorId && !input.isAdmin) {
    throw createError({ statusCode: 403, message: 'Você só pode excluir seus próprios comentários.' })
  }

  const now = new Date().toISOString()
  await db
    .update(comments)
    .set({ deletedAt: now, updatedAt: now })
    .where(eq(comments.id, input.id))

  return true
}

export async function setCommentStatus(
  db: Database,
  input: { id: number, status: CommentStatus },
): Promise<PublicComment | null> {
  const now = new Date().toISOString()
  const updated = await db
    .update(comments)
    .set({ status: input.status, updatedAt: now })
    .where(eq(comments.id, input.id))
    .returning({ id: comments.id })

  if (!updated.length) return null

  const [row] = await selectComments(db).where(eq(comments.id, input.id)).limit(1)
  return toPublicComment(row as CommentRow, null)
}

/** Versão para o painel: inclui o post ao qual o comentário pertence. */
export async function getModeratedComment(
  db: Database,
  id: number,
): Promise<(PublicComment & { postSlug: string, postTitle: string }) | null> {
  const [row] = await db
    .select({ ...commentColumns, postSlug: posts.slug, postTitle: posts.title })
    .from(comments)
    .innerJoin(users, eq(comments.authorId, users.id))
    .innerJoin(posts, eq(comments.postId, posts.id))
    .where(eq(comments.id, id))
    .limit(1)

  if (!row) return null

  const comment = row as CommentRow & { postSlug: string, postTitle: string }
  return { ...toPublicComment(comment, null), postSlug: comment.postSlug, postTitle: comment.postTitle }
}

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { closeDatabase, useDatabase } from '../server/utils/db'
import { posts, users } from '../server/database/schema'
import {
  COMMENT_MAX_LENGTH,
  createComment,
  findPostIdBySlug,
  getModeratedComment,
  listCommentsForModeration,
  listCommentRevisions,
  listPostComments,
  normalizeCommentContent,
  setCommentStatus,
  softDeleteComment,
  updateComment,
} from '../server/utils/comments'

const databaseDir = mkdtempSync(join(tmpdir(), 'dasha-comments-'))
let databasePath = ''
let databaseNumber = 0

/** `createError` é auto-importado no Nuxt; aqui o stub preserva o statusCode. */
class TestHttpError extends Error {
  statusCode: number

  constructor(input: { statusCode: number, message: string }) {
    super(input.message)
    this.statusCode = input.statusCode
  }
}

beforeEach(() => {
  closeDatabase()
  databasePath = join(databaseDir, `database-${databaseNumber++}.sqlite`)
  process.env.SEED_PASSWORD = ''
  vi.stubGlobal('useRuntimeConfig', () => ({ databasePath }))
  vi.stubGlobal('hashPassword', async () => 'isolated-comment-password-hash')
  vi.stubGlobal('createError', (input: { statusCode: number, message: string }) => new TestHttpError(input))
})

afterEach(() => {
  closeDatabase()
  vi.unstubAllGlobals()
})

afterAll(() => {
  rmSync(databaseDir, { recursive: true, force: true })
})

interface Fixture {
  db: Awaited<ReturnType<typeof useDatabase>>
  postId: number
  otherPostId: number
  authorId: number
  otherAuthorId: number
}

async function fixture(): Promise<Fixture> {
  const db = await useDatabase()
  const now = new Date().toISOString()

  const [author] = await db
    .insert(users)
    .values({ name: 'Ana Autora', email: 'ana@dashacave.test', passwordHash: 'x', createdAt: now })
    .returning({ id: users.id })
  const [other] = await db
    .insert(users)
    .values({ name: 'Bruno Leitor', email: 'bruno@dashacave.test', passwordHash: 'x', createdAt: now })
    .returning({ id: users.id })

  const [post] = await db
    .insert(posts)
    .values({
      slug: 'post-comentado',
      title: 'Post comentado',
      description: 'Descrição',
      content: '# Conteúdo',
      publishedAt: now,
      authorId: author!.id,
    })
    .returning({ id: posts.id })
  const [otherPost] = await db
    .insert(posts)
    .values({
      slug: 'outro-post',
      title: 'Outro post',
      description: 'Descrição',
      content: '# Conteúdo',
      publishedAt: now,
      authorId: author!.id,
    })
    .returning({ id: posts.id })

  return {
    db,
    postId: post!.id,
    otherPostId: otherPost!.id,
    authorId: author!.id,
    otherAuthorId: other!.id,
  }
}

describe('normalizeCommentContent', () => {
  it('recusa conteúdo vazio', () => {
    expect(() => normalizeCommentContent('   \n  ')).toThrowError(/Escreva um comentário/)
  })

  it('normaliza quebras de linha e apara as pontas', () => {
    expect(normalizeCommentContent('  linha 1\r\nlinha 2  ')).toBe('linha 1\nlinha 2')
  })

  it('recusa conteúdo acima do limite', () => {
    const tooLong = 'a'.repeat(COMMENT_MAX_LENGTH + 1)
    expect(() => normalizeCommentContent(tooLong)).toThrowError(/no máximo/)
    expect(normalizeCommentContent('a'.repeat(COMMENT_MAX_LENGTH))).toHaveLength(COMMENT_MAX_LENGTH)
  })
})

describe('criação de comentários', () => {
  it('nasce pendente e visível apenas para o autor', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'Olá!' })
    expect(created.status).toBe('pending')
    expect(created.content).toBe('Olá!')

    const anonymous = await listPostComments(db, postId, null)
    expect(anonymous).toHaveLength(0)

    const own = await listPostComments(db, postId, { id: authorId, isAdmin: false })
    expect(own).toHaveLength(1)
    expect(own[0]!.canEdit).toBe(true)
  })

  it('recusa responder uma resposta (apenas um nível)', async () => {
    const { db, postId, authorId } = await fixture()

    const root = await createComment(db, { postId, authorId, parentId: null, content: 'raiz' })
    const reply = await createComment(db, { postId, authorId, parentId: root.id, content: 'resposta' })

    await expect(
      createComment(db, { postId, authorId, parentId: reply.id, content: 'resposta da resposta' }),
    ).rejects.toThrowError(/Só é possível responder ao comentário principal/)
  })

  it('recusa responder comentário de outro post', async () => {
    const { db, postId, otherPostId, authorId } = await fixture()

    const root = await createComment(db, { postId, authorId, parentId: null, content: 'raiz' })

    await expect(
      createComment(db, { postId: otherPostId, authorId, parentId: root.id, content: 'fora do post' }),
    ).rejects.toThrowError(/não existe mais/)
  })

  it('recusa responder comentário removido', async () => {
    const { db, postId, authorId } = await fixture()

    const root = await createComment(db, { postId, authorId, parentId: null, content: 'raiz' })
    await softDeleteComment(db, { id: root.id, actorId: authorId, isAdmin: false })

    await expect(
      createComment(db, { postId, authorId, parentId: root.id, content: 'tarde demais' }),
    ).rejects.toThrowError(/não existe mais/)
  })
})

describe('árvore de comentários', () => {
  it('agrupa respostas sob o comentário principal', async () => {
    const { db, postId, authorId, otherAuthorId } = await fixture()

    const root = await createComment(db, { postId, authorId, parentId: null, content: 'raiz' })
    const reply = await createComment(db, { postId, authorId: otherAuthorId, parentId: root.id, content: 'resposta' })
    await setCommentStatus(db, { id: root.id, status: 'approved' })
    await setCommentStatus(db, { id: reply.id, status: 'approved' })

    const tree = await listPostComments(db, postId, null)
    expect(tree).toHaveLength(1)
    expect(tree[0]!.replies).toHaveLength(1)
    expect(tree[0]!.replies[0]!.content).toBe('resposta')
  })

  it('esconde o conteúdo removido mas mantém a conversa', async () => {
    const { db, postId, authorId, otherAuthorId } = await fixture()

    const root = await createComment(db, { postId, authorId, parentId: null, content: 'raiz' })
    const reply = await createComment(db, { postId, authorId: otherAuthorId, parentId: root.id, content: 'resposta' })
    await setCommentStatus(db, { id: root.id, status: 'approved' })
    await setCommentStatus(db, { id: reply.id, status: 'approved' })
    await softDeleteComment(db, { id: root.id, actorId: authorId, isAdmin: false })

    const tree = await listPostComments(db, postId, null)
    expect(tree).toHaveLength(1)
    expect(tree[0]!.deleted).toBe(true)
    expect(tree[0]!.content).toBeNull()
    expect(tree[0]!.replies).toHaveLength(1)
  })

  it('descarta comentário removido que não tem respostas', async () => {
    const { db, postId, authorId } = await fixture()

    const root = await createComment(db, { postId, authorId, parentId: null, content: 'raiz' })
    await setCommentStatus(db, { id: root.id, status: 'approved' })
    await softDeleteComment(db, { id: root.id, actorId: authorId, isAdmin: false })

    expect(await listPostComments(db, postId, null)).toHaveLength(0)
  })
})

describe('edição e exclusão', () => {
  it('editar volta o comentário para a fila de moderação', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'antes' })
    await setCommentStatus(db, { id: created.id, status: 'approved' })

    const edited = await updateComment(db, { id: created.id, authorId, content: 'depois' })
    expect(edited.content).toBe('depois')
    expect(edited.status).toBe('pending')
    expect(edited.editedAt).toBeTruthy()
  })

  it('recusa editar comentário de outra pessoa', async () => {
    const { db, postId, authorId, otherAuthorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'meu' })
    await expect(
      updateComment(db, { id: created.id, authorId: otherAuthorId, content: 'invasão' }),
    ).rejects.toThrowError(/só pode editar/)
  })

  it('recusa excluir comentário de outra pessoa sem ser admin', async () => {
    const { db, postId, authorId, otherAuthorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'meu' })
    await expect(
      softDeleteComment(db, { id: created.id, actorId: otherAuthorId, isAdmin: false }),
    ).rejects.toThrowError(/só pode excluir/)

    expect(await softDeleteComment(db, { id: created.id, actorId: otherAuthorId, isAdmin: true })).toBe(true)
  })

  it('excluir duas vezes devolve false', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'meu' })
    expect(await softDeleteComment(db, { id: created.id, actorId: authorId, isAdmin: false })).toBe(true)
    expect(await softDeleteComment(db, { id: created.id, actorId: authorId, isAdmin: false })).toBe(false)
  })
})

describe('moderação', () => {
  it('filtra por status e traz o post de origem', async () => {
    const { db, postId, authorId } = await fixture()

    const approved = await createComment(db, { postId, authorId, parentId: null, content: 'aprovado' })
    await createComment(db, { postId, authorId, parentId: null, content: 'pendente' })
    await setCommentStatus(db, { id: approved.id, status: 'approved' })

    const pending = await listCommentsForModeration(db, 'pending')
    expect(pending).toHaveLength(1)
    expect(pending[0]!.content).toBe('pendente')
    expect(pending[0]!.postSlug).toBe('post-comentado')
    expect(pending[0]!.postTitle).toBe('Post comentado')

    expect(await listCommentsForModeration(db, 'approved')).toHaveLength(1)
    expect(await listCommentsForModeration(db, null)).toHaveLength(2)
  })

  it('setCommentStatus devolve null para id inexistente', async () => {
    const { db } = await fixture()
    expect(await setCommentStatus(db, { id: 9999, status: 'approved' })).toBeNull()
  })

  it('getModeratedComment inclui o slug do post', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'olha' })
    const moderated = await getModeratedComment(db, created.id)
    expect(moderated?.postSlug).toBe('post-comentado')
    expect(await getModeratedComment(db, 9999)).toBeNull()
  })
})

describe('comportamento de administradores', () => {
  it('publica comentários de administradores sem aprovação', async () => {
    const { db, postId, otherAuthorId } = await fixture()

    const created = await createComment(db, {
      postId,
      authorId: otherAuthorId,
      parentId: null,
      content: 'falo como admin',
      isAdmin: true,
    })

    expect(created.status).toBe('approved')
    expect(created.author.id).toBe(otherAuthorId)

    const anonymous = await listPostComments(db, postId, null)
    expect(anonymous).toHaveLength(1)
    expect(anonymous[0]!.status).toBe('approved')
    expect(anonymous[0]!.canDelete).toBe(false)
  })

  it('respostas de administradores também nascem aprovadas', async () => {
    const { db, postId, authorId, otherAuthorId } = await fixture()

    const root = await createComment(db, { postId, authorId, parentId: null, content: 'raiz' })
    await setCommentStatus(db, { id: root.id, status: 'approved' })

    const reply = await createComment(db, {
      postId,
      authorId: otherAuthorId,
      parentId: root.id,
      content: 'resposta do admin',
      isAdmin: true,
    })
    expect(reply.status).toBe('approved')
  })

  it('edição por administrador mantém o comentário aprovado', async () => {
    const { db, postId, authorId, otherAuthorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'olha' })
    await setCommentStatus(db, { id: created.id, status: 'approved' })

    const edited = await updateComment(db, {
      id: created.id,
      authorId,
      content: 'olha de novo',
      isAdmin: true,
    })
    expect(edited?.status).toBe('approved')
  })

  it('edição por leitor devolve o comentário para a fila de aprovação', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'olha' })
    await setCommentStatus(db, { id: created.id, status: 'approved' })

    const edited = await updateComment(db, { id: created.id, authorId, content: 'olha de novo' })
    expect(edited?.status).toBe('pending')
  })

  it('administrador enxerga comentários pendentes na lista do post', async () => {
    const { db, postId, authorId, otherAuthorId } = await fixture()

    const pending = await createComment(db, { postId, authorId, parentId: null, content: 'pendente' })

    const anonymous = await listPostComments(db, postId, null)
    expect(anonymous).toHaveLength(0)

    const reader = await listPostComments(db, postId, { id: otherAuthorId, isAdmin: false })
    expect(reader).toHaveLength(0)

    const admin = await listPostComments(db, postId, { id: otherAuthorId, isAdmin: true })
    expect(admin).toHaveLength(1)
    expect(admin[0]!.id).toBe(pending.id)
    expect(admin[0]!.status).toBe('pending')
    expect(admin[0]!.canEdit).toBe(false)
    expect(admin[0]!.canDelete).toBe(true)
  })

  it('administrador enxerga respostas pendentes junto do comentário raiz aprovado', async () => {
    const { db, postId, authorId, otherAuthorId } = await fixture()

    const root = await createComment(db, { postId, authorId, parentId: null, content: 'raiz' })
    await setCommentStatus(db, { id: root.id, status: 'approved' })
    await createComment(db, { postId, authorId: otherAuthorId, parentId: root.id, content: 'pendente' })

    const admin = await listPostComments(db, postId, { id: otherAuthorId, isAdmin: true })
    expect(admin).toHaveLength(1)
    expect(admin[0]!.replies).toHaveLength(1)
    expect(admin[0]!.replies[0]!.status).toBe('pending')

    const anonymous = await listPostComments(db, postId, null)
    expect(anonymous[0]!.replies).toHaveLength(0)
  })
})

describe('histórico de edições', () => {
  it('guarda o texto anterior ao editar', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'texto original' })
    await setCommentStatus(db, { id: created.id, status: 'approved' })
    await updateComment(db, { id: created.id, authorId, content: 'texto original revisado' })

    const revisions = await listCommentRevisions(db, created.id)
    expect(revisions).toHaveLength(1)
    expect(revisions[0]!.content).toBe('texto original')
    expect(revisions[0]!.status).toBe('approved')
    expect(revisions[0]!.author.id).toBe(authorId)
    expect(revisions[0]!.createdAt).toBeTruthy()
  })

  it('não cria revisão quando o texto não muda', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'igual' })
    await updateComment(db, { id: created.id, authorId, content: 'igual' })

    expect(await listCommentRevisions(db, created.id)).toHaveLength(0)
  })

  it('acumula revisões em ordem cronológica', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'v1' })
    await updateComment(db, { id: created.id, authorId, content: 'v2' })
    await updateComment(db, { id: created.id, authorId, content: 'v3' })

    const revisions = await listCommentRevisions(db, created.id)
    expect(revisions.map(revision => revision.content)).toEqual(['v1', 'v2'])
  })

  it('edição pequena de leitor mantém o comentário aprovado', async () => {
    const { db, postId, authorId } = await fixture()

    const original = 'Achei o texto muito bom e recomendo a leitura para todos os amigos.'
    const created = await createComment(db, { postId, authorId, parentId: null, content: original })
    await setCommentStatus(db, { id: created.id, status: 'approved' })

    const edited = await updateComment(db, { id: created.id, authorId, content: `${original}!` })
    expect(edited.status).toBe('approved')
  })

  it('edição grande de leitor volta para a fila de moderação', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, {
      postId,
      authorId,
      parentId: null,
      content: 'Achei o texto muito bom e recomendo a leitura para todos os amigos.',
    })
    await setCommentStatus(db, { id: created.id, status: 'approved' })

    const edited = await updateComment(db, {
      id: created.id,
      authorId,
      content: 'Discordo completamente de tudo o que foi dito aqui.',
    })
    expect(edited.status).toBe('pending')
  })

  it('edição de administrador continua aprovada mesmo sendo grande', async () => {
    const { db, postId, authorId } = await fixture()

    const created = await createComment(db, { postId, authorId, parentId: null, content: 'curto' })
    await updateComment(db, {
      id: created.id,
      authorId,
      content: 'Um texto completamente diferente e muito mais longo do que o anterior.',
      isAdmin: true,
    })

    expect((await getModeratedComment(db, created.id))?.status).toBe('approved')
  })

  it('filtro de editados lista apenas comentários com histórico', async () => {
    const { db, postId, authorId } = await fixture()

    const edited = await createComment(db, { postId, authorId, parentId: null, content: 'v1' })
    await updateComment(db, { id: edited.id, authorId, content: 'v2' })
    await createComment(db, { postId, authorId, parentId: null, content: 'intocado' })

    const rows = await listCommentsForModeration(db, null, { editedOnly: true })
    expect(rows).toHaveLength(1)
    expect(rows[0]!.id).toBe(edited.id)
    expect(rows[0]!.revisionCount).toBe(1)
    expect(rows[0]!.editedAt).toBeTruthy()
  })

  it('revisionCount fica zerado para quem nunca foi editado', async () => {
    const { db, postId, authorId } = await fixture()

    await createComment(db, { postId, authorId, parentId: null, content: 'sem edição' })

    const rows = await listCommentsForModeration(db, null)
    expect(rows[0]!.revisionCount).toBe(0)
  })
})

describe('findPostIdBySlug', () => {
  it('devolve null para slug inexistente', async () => {
    const { db, postId } = await fixture()
    expect(await findPostIdBySlug(db, 'post-comentado')).toBe(postId)
    expect(await findPostIdBySlug(db, 'nao-existe')).toBeNull()
  })
})

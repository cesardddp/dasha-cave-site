import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it } from 'vitest'
import { fetch, setup } from '@nuxt/test-utils/e2e'

// Seam 1: comentários via GraphQL. Testa o contrato observável por HTTP —
// guarda de sessão, moderação por administrador e o fluxo completo de
// criação → aprovação → leitura pública.
const databaseDir = mkdtempSync(join(tmpdir(), 'dasha-comments-gql-'))
const databasePath = join(databaseDir, 'blog.sqlite')

await setup({
  server: true,
  setupTimeout: 120_000,
  env: {
    NUXT_DATABASE_PATH: databasePath,
    NUXT_APP_SECRET: 'teste-de-integracao-de-comentarios-1234567890',
    NUXT_ADMIN_USER_IDS: '',
    NUXT_SMTP_HOST: '',
  },
})

afterAll(() => {
  rmSync(databaseDir, { recursive: true, force: true })
})

const PASSWORD = 'senha-forte-123'

interface GqlResponse {
  data?: Record<string, any>
  errors?: { message: string, extensions?: { code?: string } }[]
}

async function gql(query: string, variables?: Record<string, unknown>, cookie?: string): Promise<GqlResponse> {
  const headers: Record<string, string> = { 'content-type': 'application/json' }
  if (cookie) headers.cookie = cookie

  const response = await fetch('/api/graphql', {
    method: 'POST',
    headers,
    body: JSON.stringify({ query, variables }),
  })

  return await response.json() as GqlResponse
}

async function api(
  path: string,
  options: { method?: string, body?: unknown, cookie?: string, ip?: string } = {},
): Promise<{ status: number, data: any, cookie: string }> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (options.body !== undefined)
    headers['content-type'] = 'application/json'
  if (options.cookie)
    headers.cookie = options.cookie
  // O limite de cadastro é por IP; cada bloco usa um IP próprio para não
  // esbarrar no balde compartilhado dos testes anteriores.
  if (options.ip)
    headers['cf-connecting-ip'] = options.ip

  const response = await fetch(path, {
    method: options.method ?? 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  })
  const text = await response.text()

  let data: any = null
  try {
    data = text ? JSON.parse(text) : null
  }
  catch {
    data = text
  }

  const sessionCookie = response.headers
    .getSetCookie()
    .map(value => value.split(';')[0])
    .find(value => value.startsWith('nuxt-auth-session='))

  return { status: response.status, data, cookie: sessionCookie ?? '' }
}

function withDatabase<T>(operation: (db: DatabaseSync) => T): T {
  const db = new DatabaseSync(databasePath)
  try {
    return operation(db)
  }
  finally {
    db.close()
  }
}

function confirmEmail(email: string): number {
  return withDatabase((db) => {
    db.prepare('update users set email_verified_at = ? where email = ?')
      .run(new Date().toISOString(), email)
    const row = db.prepare('select id from users where email = ?').get(email) as { id: number }
    return row.id
  })
}

function promote(id: number) {
  withDatabase((db) => {
    db.prepare('update users set role = ? where id = ?').run('admin', id)
  })
}

async function createAccount(name: string, email: string): Promise<number> {
  const response = await api('/api/auth/register', {
    method: 'POST',
    ip: `10.${hashIp(email)}`,
    body: { name, email, password: PASSWORD },
  })
  expect(response.status).toBe(201)
  return confirmEmail(email)
}

function hashIp(seed: string): string {
  let hash = 0
  for (const char of seed)
    hash = (hash * 31 + char.charCodeAt(0)) % 65_536
  return `${Math.floor(hash / 256) % 256}.${hash % 256}`
}

async function login(email: string): Promise<string> {
  const response = await api('/api/auth/login', {
    method: 'POST',
    ip: `10.${hashIp(email)}`,
    body: { email, password: PASSWORD },
  })
  expect(response.status).toBe(200)
  expect(response.cookie).toBeTruthy()
  return response.cookie
}

const CREATE_COMMENT = `
  mutation CreateComment($postSlug: String!, $content: String!, $parentId: Int) {
    createComment(postSlug: $postSlug, content: $content, parentId: $parentId) {
      id
      content
      status
      canEdit
      canDelete
      author { name }
    }
  }
`

const COMMENTS_BY_SLUG = `
  query Comments($postSlug: String!) {
    comments(postSlug: $postSlug) {
      id
      content
      status
      deleted
      author { name }
      replies { id content }
    }
  }
`

const MODERATE = `
  mutation Moderate($id: Int!, $status: CommentStatus!) {
    moderateComment(id: $id, status: $status) { id status postSlug }
  }
`

describe('GraphQL: comentários exigem sessão', () => {
  it('recusa criar comentário sem sessão', async () => {
    const { errors } = await gql(CREATE_COMMENT, { postSlug: 'qualquer', content: 'oi' })
    expect(errors).toBeDefined()
    expect(errors![0]!.extensions?.code).toBe('UNAUTHENTICATED')
  })

  it('recusa listar a fila de moderação sem sessão', async () => {
    const { errors } = await gql('{ commentsForModeration(status: pending) { id } }')
    expect(errors).toBeDefined()
    expect(errors![0]!.extensions?.code).toBe('UNAUTHENTICATED')
  })

  it('recusa moderação para quem não é administrador', async () => {
    const email = 'leitora.comentarios@dashacave.test'
    await createAccount('Leitora Comum', email)
    const cookie = await login(email)

    const { errors } = await gql('{ commentsForModeration { id } }', undefined, cookie)
    expect(errors).toBeDefined()
    expect(errors![0]!.extensions?.code).toBe('FORBIDDEN')
  })

  it('valida o schema (campo inexistente = erro)', async () => {
    const { errors } = await gql('{ comments(postSlug: "x") { campoQueNaoExiste } }')
    expect(errors).toBeDefined()
    expect(errors![0]!.message).toContain('Cannot query field')
  })
})

describe('GraphQL: fluxo completo de comentário', () => {
  let adminCookie = ''
  let readerCookie = ''
  let slug = ''

  it('prepara administrador, post e leitora', async () => {
    const adminId = await createAccount('Ana Admin', 'ana.comentarios@dashacave.test')
    promote(adminId)
    adminCookie = await login('ana.comentarios@dashacave.test')

    const created = await api('/api/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Post com comentários',
        description: 'Descrição',
        content: '# Conteúdo',
        image: null,
        badge: '',
      },
    })
    expect(created.status).toBe(201)
    slug = created.data.slug
    expect(slug).toBeTruthy()

    await createAccount('Bruno Leitor', 'bruno.comentarios@dashacave.test')
    readerCookie = await login('bruno.comentarios@dashacave.test')
  })

  it('comentário novo nasce pendente e não aparece para visitantes', async () => {
    const created = await gql(CREATE_COMMENT, { postSlug: slug, content: 'Primeiro comentário' }, readerCookie)
    expect(created.errors).toBeUndefined()
    const comment = created.data!.createComment
    expect(comment.status).toBe('pending')
    expect(comment.canEdit).toBe(true)
    expect(comment.author.name).toBe('Bruno Leitor')

    const anonymous = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    expect(anonymous.errors).toBeUndefined()
    expect(anonymous.data!.comments).toHaveLength(0)

    const own = await gql(COMMENTS_BY_SLUG, { postSlug: slug }, readerCookie)
    expect(own.data!.comments).toHaveLength(1)
  })

  it('administrador aprova e o comentário fica público', async () => {
    const queue = await gql('{ commentsForModeration(status: pending) { id content postSlug } }', undefined, adminCookie)
    expect(queue.errors).toBeUndefined()
    const rows = queue.data!.commentsForModeration as Array<{ id: number, content: string, postSlug: string }>
    const target = rows.find(row => row.content === 'Primeiro comentário')!
    expect(target.postSlug).toBe(slug)

    const moderated = await gql(MODERATE, { id: target.id, status: 'approved' }, adminCookie)
    expect(moderated.errors).toBeUndefined()
    expect(moderated.data!.moderateComment.status).toBe('approved')

    const anonymous = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    expect(anonymous.data!.comments).toHaveLength(1)
  })

  it('resposta entra como filha do comentário principal', async () => {
    const root = (await gql(COMMENTS_BY_SLUG, { postSlug: slug })).data!.comments[0] as { id: number }

    const reply = await gql(
      CREATE_COMMENT,
      { postSlug: slug, content: 'Concordo', parentId: root.id },
      adminCookie,
    )
    expect(reply.errors).toBeUndefined()

    await gql(MODERATE, { id: reply.data!.createComment.id, status: 'approved' }, adminCookie)

    const tree = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    const comments = tree.data!.comments as Array<{ replies: Array<{ content: string }> }>
    expect(comments).toHaveLength(1)
    expect(comments[0]!.replies.some(item => item.content === 'Concordo')).toBe(true)
  })

  it('não permite responder uma resposta', async () => {
    const tree = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    const replyId = (tree.data!.comments[0] as { replies: Array<{ id: number }> }).replies[0]!.id

    const { errors } = await gql(
      CREATE_COMMENT,
      { postSlug: slug, content: 'Resposta da resposta', parentId: replyId },
      adminCookie,
    )
    expect(errors).toBeDefined()
    expect(errors![0]!.message).toContain('comentário principal')
  })

  it('slug inexistente não cria comentário', async () => {
    const { errors } = await gql(
      CREATE_COMMENT,
      { postSlug: 'post-que-nao-existe', content: 'oi' },
      readerCookie,
    )
    expect(errors).toBeDefined()
    expect(errors![0]!.extensions?.code).toBe('FORBIDDEN')
  })

  it('excluir esvazia o conteúdo mas preserva a linha', async () => {
    const tree = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    const rootId = (tree.data!.comments[0] as { id: number }).id

    const removed = await gql(
      'mutation Delete($id: Int!) { deleteComment(id: $id) }',
      { id: rootId },
      adminCookie,
    )
    expect(removed.errors).toBeUndefined()
    expect(removed.data!.deleteComment).toBe(true)

    const after = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    const root = after.data!.comments[0] as { content: string | null, deleted: boolean }
    expect(root.deleted).toBe(true)
    expect(root.content).toBeNull()
  })
})

describe('GraphQL: administradores e a fila de moderação', () => {
  let adminCookie = ''
  let readerCookie = ''
  let slug = ''

  it('prepara administrador, post e leitora', async () => {
    const adminId = await createAccount('Admin Visibilidade', 'admin.visibilidade@dashacave.test')
    promote(adminId)
    adminCookie = await login('admin.visibilidade@dashacave.test')

    const created = await api('/api/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Post para visibilidade',
        description: 'Descrição',
        content: '# Conteúdo',
        image: null,
        badge: '',
      },
    })
    expect(created.status).toBe(201)
    slug = created.data.slug

    await createAccount('Leitor Pendente', 'leitor.pendente@dashacave.test')
    readerCookie = await login('leitor.pendente@dashacave.test')
  })

  it('administrador vê o comentário pendente na listagem do post', async () => {
    const created = await gql(CREATE_COMMENT, { postSlug: slug, content: 'Aguardando' }, readerCookie)
    expect(created.errors).toBeUndefined()
    expect(created.data!.createComment.status).toBe('pending')

    const anonymous = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    expect(anonymous.data!.comments).toHaveLength(0)

    const admin = await gql(COMMENTS_BY_SLUG, { postSlug: slug }, adminCookie)
    expect(admin.errors).toBeUndefined()
    const comments = admin.data!.comments as Array<{ content: string | null, status: string }>
    expect(comments).toHaveLength(1)
    expect(comments[0]!.content).toBe('Aguardando')
    expect(comments[0]!.status).toBe('pending')
  })

  it('comentário de administrador nasce aprovado e já aparece para visitantes', async () => {
    const created = await gql(CREATE_COMMENT, { postSlug: slug, content: 'Falo como admin' }, adminCookie)
    expect(created.errors).toBeUndefined()
    expect(created.data!.createComment.status).toBe('approved')

    const anonymous = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    const contents = (anonymous.data!.comments as Array<{ content: string | null }>).map(row => row.content)
    expect(contents).toContain('Falo como admin')
    expect(contents).not.toContain('Aguardando')
  })

  it('resposta de administrador nasce aprovada', async () => {
    const created = await gql(CREATE_COMMENT, { postSlug: slug, content: 'Raiz do admin' }, adminCookie)
    const rootId = created.data!.createComment.id as number

    const reply = await gql(
      CREATE_COMMENT,
      { postSlug: slug, content: 'Resposta do admin', parentId: rootId },
      adminCookie,
    )
    expect(reply.errors).toBeUndefined()
    expect(reply.data!.createComment.status).toBe('approved')

    const anonymous = await gql(COMMENTS_BY_SLUG, { postSlug: slug })
    const comments = anonymous.data!.comments as Array<{ content: string | null, replies: Array<{ content: string | null }> }>
    const root = comments.find(row => row.content === 'Raiz do admin')!
    expect(root.replies.map(row => row.content)).toContain('Resposta do admin')
  })
})

describe('GraphQL: histórico de edições', () => {
  let adminCookie = ''
  let readerCookie = ''
  let slug = ''
  let commentId = 0

  const UPDATE_COMMENT = `
    mutation UpdateComment($id: Int!, $content: String!) {
      updateComment(id: $id, content: $content) { id content status editedAt }
    }
  `

  const REVISIONS = `
    query Revisions($commentId: Int!) {
      commentRevisions(commentId: $commentId) {
        id
        content
        status
        createdAt
        author { name }
      }
    }
  `

  const MODERATED = `
    query Moderated($status: CommentStatus, $editedOnly: Boolean) {
      commentsForModeration(status: $status, editedOnly: $editedOnly) {
        id
        content
        status
        editedAt
        revisionCount
        postSlug
      }
    }
  `

  it('prepara administrador, leitora e comentário aprovado', async () => {
    const adminId = await createAccount('Admin Histórico', 'admin.historico@dashacave.test')
    promote(adminId)
    adminCookie = await login('admin.historico@dashacave.test')

    const created = await api('/api/posts', {
      method: 'POST',
      cookie: adminCookie,
      body: {
        title: 'Post com histórico',
        description: 'Descrição',
        content: '# Conteúdo',
        image: null,
        badge: '',
      },
    })
    expect(created.status).toBe(201)
    slug = created.data.slug

    await createAccount('Leitora Histórico', 'leitora.historico@dashacave.test')
    readerCookie = await login('leitora.historico@dashacave.test')

    const comment = await gql(CREATE_COMMENT, { postSlug: slug, content: 'versão inicial' }, readerCookie)
    expect(comment.errors).toBeUndefined()
    commentId = comment.data!.createComment.id as number
    await gql(MODERATE, { id: commentId, status: 'approved' }, adminCookie)
  })

  it('leitora não acessa o histórico de edições', async () => {
    const { errors } = await gql(REVISIONS, { commentId }, readerCookie)
    expect(errors?.[0]?.extensions?.code).toBe('FORBIDDEN')
  })

  it('visitante não acessa o histórico de edições', async () => {
    const { errors } = await gql(REVISIONS, { commentId })
    expect(errors?.[0]?.extensions?.code).toBe('UNAUTHENTICATED')
  })

  it('administrador vê o histórico depois de uma edição', async () => {
    const updated = await gql(UPDATE_COMMENT, { id: commentId, content: 'versão final' }, readerCookie)
    expect(updated.errors).toBeUndefined()
    expect(updated.data!.updateComment.editedAt).toBeTruthy()

    const { data, errors } = await gql(REVISIONS, { commentId }, adminCookie)
    expect(errors).toBeUndefined()
    const revisions = data!.commentRevisions as Array<{ content: string, status: string, author: { name: string } }>
    expect(revisions).toHaveLength(1)
    expect(revisions[0]!.content).toBe('versão inicial')
    expect(revisions[0]!.status).toBe('approved')
    expect(revisions[0]!.author.name).toBe('Leitora Histórico')
  })

  it('fila de moderação filtra apenas comentários editados', async () => {
    const edited = await gql(MODERATED, { status: null, editedOnly: true }, adminCookie)
    expect(edited.errors).toBeUndefined()
    const editedRows = edited.data!.commentsForModeration as Array<{ id: number, revisionCount: number }>
    expect(editedRows).toHaveLength(1)
    expect(editedRows[0]!.id).toBe(commentId)
    expect(editedRows[0]!.revisionCount).toBe(1)

    const all = await gql(MODERATED, { status: null, editedOnly: false }, adminCookie)
    const allRows = all.data!.commentsForModeration as Array<{ id: number, revisionCount: number }>
    expect(allRows.length).toBeGreaterThan(editedRows.length)
    expect(allRows.filter(row => row.revisionCount > 0)).toHaveLength(1)
  })
})

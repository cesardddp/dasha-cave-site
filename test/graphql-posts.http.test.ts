import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it } from 'vitest'
import { $fetch, fetch, setup } from '@nuxt/test-utils/e2e'

// Seam 1: API GraphQL. Testa o comportamento observável por HTTP —
// validação do schema, forma da resposta e o autor aninhado.
// Usa um servidor Nuxt real (server: true), sem mock de internals.
// setup() precisa ser chamado no top-level do arquivo (padrão da doc),
// não dentro de beforeAll — ele registra os hooks do runner ele mesmo.
const databaseDir = mkdtempSync(join(tmpdir(), 'dasha-graphql-posts-'))
const databasePath = join(databaseDir, 'blog.sqlite')

await setup({
  server: true,
  setupTimeout: 120_000,
  env: {
    // Banco temporário: os testes de rascunho gravam posts e mexem em papéis.
    NUXT_DATABASE_PATH: databasePath,
    NUXT_APP_SECRET: 'teste-de-integracao-do-graphql-de-posts-1234567890',
    // Sem senha semeada o banco temporário nasce vazio e não há post nenhum.
    SEED_PASSWORD: 'senha-forte-123',
    // Nenhum administrador fixado por configuração; o teste promove no banco.
    NUXT_ADMIN_USER_IDS: '',
    // Sem SMTP: o cadastro não pode depender do servidor real do `.env`.
    NUXT_SMTP_HOST: '',
  },
})

afterAll(() => {
  rmSync(databaseDir, { recursive: true, force: true })
})

async function gql(query: string, cookie?: string) {
  return await $fetch('/api/graphql', {
    method: 'POST',
    body: { query },
    headers: cookie ? { cookie } : undefined,
  }) as { data?: Record<string, unknown>, errors?: { message: string }[] }
}

const PASSWORD = 'senha-forte-123'

interface ApiResponse<T = any> {
  status: number
  data: T
  cookie: string
}

async function api<T = any>(
  path: string,
  options: { method?: string, body?: unknown, cookie?: string } = {},
): Promise<ApiResponse<T>> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (options.body !== undefined)
    headers['content-type'] = 'application/json'
  if (options.cookie)
    headers.cookie = options.cookie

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

/** Confirma o e-mail direto no arquivo SQLite e devolve o id da conta. */
function confirmEmailDirectly(email: string): number {
  const db = new DatabaseSync(databasePath)
  try {
    db.prepare('update users set email_verified_at = ? where email = ?')
      .run(new Date().toISOString(), email)
    const row = db.prepare('select id from users where email = ?').get(email) as { id: number }
    return row.id
  }
  finally {
    db.close()
  }
}

/** Promove a conta direto no arquivo SQLite, simulando um admin já existente. */
function promoteDirectly(id: number) {
  const db = new DatabaseSync(databasePath)
  try {
    db.prepare('update users set role = ? where id = ?').run('admin', id)
  }
  finally {
    db.close()
  }
}

/** Cadastra pelo endpoint público, confirma o e-mail no banco e entra na conta. */
async function register(name: string, email: string) {
  const response = await api('/api/auth/register', {
    method: 'POST',
    body: { name, email, password: PASSWORD },
  })
  expect(response.status).toBe(201)

  const id = confirmEmailDirectly(email)
  const session = await api<{ id: number, role: string }>('/api/auth/login', {
    method: 'POST',
    body: { email, password: PASSWORD },
  })
  expect(session.status).toBe(200)
  return { id, cookie: session.cookie }
}

describe('sanity: servidor e2e no ar', () => {
  it('REST /api/posts responde (prova que o server subiu)', async () => {
    const posts = await $fetch('/api/posts') as Array<{ slug: string }>
    expect(posts.length).toBeGreaterThan(0)
  })
})

describe('REST: criação de post exige administrador', () => {
  it('rejeita POST /api/posts sem sessão (401/403)', async () => {
    // Só o caminho não autorizado: criar post de verdade deixaria lixo no banco.
    const error = await $fetch('/api/posts', {
      method: 'POST',
      body: { title: 'Intruso', description: 'Sem permissão', content: 'Nada aqui.' },
    }).then(
      () => null,
      (caught: { status?: number, statusCode?: number }) => caught,
    )

    expect(error).toBeTruthy()
    expect([401, 403]).toContain(error!.status ?? error!.statusCode)
  })
})
describe('GraphQL: query posts', () => {
  it('retorna os posts seedados com autor aninhado', async () => {
    const { data, errors } = await gql('{ posts { slug title badge author { name } } }')
    expect(errors).toBeUndefined()
    const posts = data!.posts as Array<{ slug: string, title: string, badge: string | null, author: { name: string } }>
    expect(posts.length).toBeGreaterThan(0)
    for (const post of posts) {
      // Valida o contrato do schema: campos obrigatórios presentes
      expect(post.slug).toBeTruthy()
      expect(post.title).toBeTruthy()
      expect(post.author.name).toBeTruthy()
    }
  })

  it('valida a query contra o schema (campo inexistente = erro)', async () => {
    // Campo inexistente deve vir como erro de validação do schema,
    // provando que a query passou pelo GraphQL (e não por um echo REST)
    const { errors } = await gql('{ posts { campoQueNaoExiste } }')
    expect(errors).toBeDefined()
    expect(errors![0].message).toContain('Cannot query field')
  })
})

describe('GraphQL: corpo idêntico ao enviado pelo browser', () => {
  it('aceita query nomeada com variables (formato do gqlFetch)', async () => {
    // gqlFetch() manda sempre { query, variables }. O corpo precisa chegar
    // intacto ao Yoga em qualquer runtime — no preset `bun` o Nitro entrega o
    // body como ArrayBuffer e a ponte antiga (req/res do Node) o descartava,
    // devolvendo 400 em toda navegação do cliente.
    const response = await $fetch('/api/graphql', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: {
        query: 'query PostsQuery { posts { id slug title } }',
        variables: {},
      },
    }) as { data?: { posts?: Array<{ slug: string }> }, errors?: unknown[] }

    expect(response.errors).toBeUndefined()
    expect(response.data?.posts?.length).toBeGreaterThan(0)
  })
})

describe('GraphQL: query postBySlug', () => {
  it('retorna um post pelo slug', async () => {
    const { data, errors } = await gql('{ postBySlug(slug: "zen-do-python") { title description author { bio } } }')
    expect(errors).toBeUndefined()
    const post = data!.postBySlug as { title: string, description: string, author: { bio: string } }
    expect(post.title).toBe('Zen do Python')
    expect(post.author.bio).toBeTruthy()
  })

  it('retorna null (não erro) para slug inexistente', async () => {
    const { data, errors } = await gql('{ postBySlug(slug: "slug-inexistente") { title } }')
    expect(errors).toBeUndefined()
    expect(data!.postBySlug).toBeNull()
  })
})

describe('GraphQL: tipo, livro relacionado e galeria', () => {
  it('expõe type, bookSlug, images e imagePosition em todo post', async () => {
    const { data, errors } = await gql('{ posts { slug type bookSlug images imagePosition } }')
    expect(errors).toBeUndefined()
    const posts = data!.posts as Array<{ slug: string, type: string, bookSlug: string | null, images: string[], imagePosition: string }>
    expect(posts.length).toBeGreaterThan(0)
    for (const post of posts) {
      // O banco do e2e pode ter posts de outras execuções, então validamos a
      // forma do contrato em vez de valores fixos do seed.
      expect(typeof post.type).toBe('string')
      expect(post.type.length).toBeGreaterThan(0)
      expect(post.bookSlug === null || typeof post.bookSlug === 'string').toBe(true)
      expect(Array.isArray(post.images)).toBe(true)
      expect(['above', 'below']).toContain(post.imagePosition)
    }
  })

  it('filtra por type e bookSlug sem quebrar a query', async () => {
    const todos = await gql('{ posts { type } }')
    expect(todos.errors).toBeUndefined()
    const tipo = (todos.data!.posts as Array<{ type: string }>)[0]!.type

    const { data, errors } = await gql(`{ posts(type: "${tipo}") { slug type } }`)
    expect(errors).toBeUndefined()
    const posts = data!.posts as Array<{ slug: string, type: string }>
    expect(posts.length).toBeGreaterThan(0)
    expect(posts.every(post => post.type === tipo)).toBe(true)

    const semResultado = await gql('{ posts(type: "conteudo-extra-de-livro", bookSlug: "livro-inexistente") { slug } }')
    expect(semResultado.errors).toBeUndefined()
    expect(semResultado.data!.posts).toEqual([])
  })

  it('entrega a galeria como lista no post individual', async () => {
    const { data, errors } = await gql('{ postBySlug(slug: "zen-do-python") { type images } }')
    expect(errors).toBeUndefined()
    const post = data!.postBySlug as { type: string, images: string[] }
    expect(typeof post.type).toBe('string')
    expect(Array.isArray(post.images)).toBe(true)
  })
})

const VALID_POST = {
  title: 'Post de passagem do GraphQL',
  description: 'Descrição do post de teste',
  content: '# Conteúdo do post de teste',
  image: null,
  badge: 'Single',
}

describe('GraphQL: rascunhos só para administradores', () => {
  let adminCookie = ''
  let commenterCookie = ''
  let draftSlug = ''

  it('prepara um administrador e cria um post como rascunho', async () => {
    const admin = await register('Gabi Graphql', 'gabi.graphql@dashacave.com.br')
    promoteDirectly(admin.id)
    const adminSession = await api<{ role: string }>('/api/auth/login', {
      method: 'POST',
      body: { email: 'gabi.graphql@dashacave.com.br', password: PASSWORD },
    })
    expect(adminSession.status).toBe(200)
    adminCookie = adminSession.cookie
    expect(adminCookie).toBeTruthy()

    const commenter = await register('Caio Comentarista', 'caio.graphql@dashacave.com.br')
    expect(commenter.id).toBeGreaterThan(0)
    const commenterSession = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'caio.graphql@dashacave.com.br', password: PASSWORD },
    })
    expect(commenterSession.status).toBe(200)
    commenterCookie = commenterSession.cookie
    expect(commenterCookie).toBeTruthy()

    const created = await api('/api/posts', {
      method: 'POST',
      body: { ...VALID_POST, title: 'Rascunho invisível no GraphQL', status: 'draft' },
      cookie: adminCookie,
    })
    expect(created.status).toBe(201)
    expect(created.data.status).toBe('draft')
    draftSlug = created.data.slug
  })

  it('expõe status no contrato do tipo Post', async () => {
    const { data, errors } = await gql('{ posts { slug status } }')
    expect(errors).toBeUndefined()
    const posts = data!.posts as Array<{ slug: string, status: string }>
    expect(posts.length).toBeGreaterThan(0)
    for (const post of posts) expect(['draft', 'published']).toContain(post.status)
  })

  it('esconde o rascunho de visitantes e de comentadores', async () => {
    for (const cookie of [undefined, commenterCookie]) {
      const listing = await gql('{ posts { slug status } }', cookie)
      expect(listing.errors).toBeUndefined()
      const slugs = (listing.data!.posts as Array<{ slug: string }>).map(post => post.slug)
      expect(slugs).not.toContain(draftSlug)

      const single = await gql(`{ postBySlug(slug: "${draftSlug}") { slug status } }`, cookie)
      expect(single.errors).toBeUndefined()
      expect(single.data!.postBySlug).toBeNull()
    }
  })

  it('mostra o rascunho para o administrador com status "draft"', async () => {
    const listing = await gql('{ posts { slug status } }', adminCookie)
    expect(listing.errors).toBeUndefined()
    const draft = (listing.data!.posts as Array<{ slug: string, status: string }>)
      .find(post => post.slug === draftSlug)
    expect(draft?.status).toBe('draft')

    const single = await gql(`{ postBySlug(slug: "${draftSlug}") { slug status title } }`, adminCookie)
    expect(single.errors).toBeUndefined()
    const post = single.data!.postBySlug as { slug: string, status: string, title: string }
    expect(post.status).toBe('draft')
    expect(post.title).toBe('Rascunho invisível no GraphQL')
  })

  it('ao publicar pela edição o rascunho entra no feed público', async () => {
    const update = await api(`/api/posts/${draftSlug}`, {
      method: 'PUT',
      body: { ...VALID_POST, title: 'Rascunho invisível no GraphQL', status: 'published' },
      cookie: adminCookie,
    })
    expect(update.status).toBe(200)
    expect(update.data.status).toBe('published')

    const listing = await gql('{ posts { slug status } }')
    expect(listing.errors).toBeUndefined()
    const published = (listing.data!.posts as Array<{ slug: string, status: string }>)
      .find(post => post.slug === draftSlug)
    expect(published?.status).toBe('published')

    expect((await api(`/api/posts/${draftSlug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })
})

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it } from 'vitest'
import { fetch, setup } from '@nuxt/test-utils/e2e'

// Seam 1: edição e exclusão de post. Testa o comportamento observável por
// HTTP — guarda de sessão, validação do corpo, 404 para slug inexistente e a
// regra de negócio principal: editar não muda o slug publicado.
const databaseDir = mkdtempSync(join(tmpdir(), 'dasha-posts-crud-'))
const databasePath = join(databaseDir, 'blog.sqlite')

await setup({
  server: true,
  setupTimeout: 120_000,
  env: {
    NUXT_DATABASE_PATH: databasePath,
    NUXT_APP_SECRET: 'teste-de-integracao-de-edicao-de-post-1234567890',
    NUXT_ADMIN_USER_IDS: '',
    // Sem SMTP: o cadastro não pode depender do servidor real do `.env`.
    NUXT_SMTP_HOST: '',
  },
})

afterAll(() => {
  rmSync(databaseDir, { recursive: true, force: true })
})

const PASSWORD = 'senha-forte-123'

async function api(
  path: string,
  options: { method?: string, body?: unknown, cookie?: string } = {},
): Promise<{ status: number, data: any, cookie: string }> {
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

function errorMessage(data: unknown): string {
  if (!data || typeof data !== 'object')
    return ''
  const record = data as Record<string, unknown>
  return String(record.message ?? record.message ?? '')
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

async function createAccount(name: string, email: string) {
  const response = await api('/api/auth/register', {
    method: 'POST',
    body: { name, email, password: PASSWORD },
  })
  expect(response.status).toBe(201)
  expect(response.data.verificationSent).toBe(true)
  expect(response.cookie).toBe('')
  return confirmEmailDirectly(email)
}

function promote(id: number) {
  const db = new DatabaseSync(databasePath)
  try {
    db.prepare('update users set role = ? where id = ?').run('admin', id)
  }
  finally {
    db.close()
  }
}

const VALID_POST = {
  title: 'Post de passagem',
  description: 'Descrição original',
  content: '# Conteúdo original',
  image: null,
  badge: 'Single',
}

describe('edição e exclusão de post: guarda de sessão', () => {
  it('recusa visitantes anônimos com 401', async () => {
    expect((await api('/api/posts/qualquer', { method: 'PUT', body: VALID_POST })).status).toBe(401)
    expect((await api('/api/posts/qualquer', { method: 'DELETE' })).status).toBe(401)
  })
})

describe('edição e exclusão de post: administrador', () => {
  let adminCookie = ''
  let commenterCookie = ''

  it('prepara um administrador e um comentador', async () => {
    const adminId = await createAccount('Ana Admin', 'ana.crud@dashacave.com.br')
    promote(adminId)
    const session = await api<{ role: string }>('/api/auth/login', {
      method: 'POST',
      body: { email: 'ana.crud@dashacave.com.br', password: PASSWORD },
    })
    expect(session.status).toBe(200)
    expect(session.data.role).toBe('admin')
    adminCookie = session.cookie
    expect(adminCookie).toBeTruthy()

    await createAccount('Bruno Comentador', 'bruno.crud@dashacave.com.br')
    const commenter = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'bruno.crud@dashacave.com.br', password: PASSWORD },
    })
    expect(commenter.status).toBe(200)
    commenterCookie = commenter.cookie
    expect(commenterCookie).toBeTruthy()
  })

  it('recusa comentadores com 403', async () => {
    const created = await api<{ slug: string }>('/api/posts', {
      method: 'POST',
      body: VALID_POST,
      cookie: adminCookie,
    })
    expect(created.status).toBe(201)
    const slug = created.data.slug

    const update = await api(`/api/posts/${slug}`, {
      method: 'PUT',
      body: { ...VALID_POST, title: 'Tentativa de comentador' },
      cookie: commenterCookie,
    })
    expect(update.status).toBe(403)

    const removal = await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: commenterCookie })
    expect(removal.status).toBe(403)

    // O post continua intacto depois das tentativas.
    expect((await api(`/api/posts/${slug}`)).status).toBe(200)
  })

  it('edita o post preservando o slug publicado', async () => {
    const created = await api<{ slug: string }>('/api/posts', {
      method: 'POST',
      body: { ...VALID_POST, title: 'Post preservado' },
      cookie: adminCookie,
    })
    expect(created.status).toBe(201)
    const slug = created.data.slug
    expect(slug).toBe('post-preservado')

    const update = await api(`/api/posts/${slug}`, {
      method: 'PUT',
      body: {
        title: 'Título completamente diferente',
        description: 'Descrição revisada',
        content: '# Conteúdo revisado',
        image: '/api/posts/images/abc.webp',
        badge: '',
      },
      cookie: adminCookie,
    })
    expect(update.status).toBe(200)
    expect(update.data.slug).toBe(slug)
    expect(update.data.title).toBe('Título completamente diferente')
    expect(update.data.description).toBe('Descrição revisada')
    expect(update.data.content).toBe('# Conteúdo revisado')
    expect(update.data.image).toBe('/api/posts/images/abc.webp')
    // Badge vazio vira null, como na criação.
    expect(update.data.badge).toBeNull()
    expect(update.data.author.name).toBe('Ana Admin')

    // O endereço antigo continua servindo o post atualizado.
    const fetched = await api(`/api/posts/${slug}`)
    expect(fetched.status).toBe(200)
    expect(fetched.data.title).toBe('Título completamente diferente')

    // E o slug novo (derivado do título) não foi criado.
    expect((await api('/api/posts/titulo-completamente-diferente')).status).toBe(404)

    expect((await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })

  it('responde 400 quando título ou conteúdo faltam', async () => {
    const created = await api<{ slug: string }>('/api/posts', {
      method: 'POST',
      body: VALID_POST,
      cookie: adminCookie,
    })
    const slug = created.data.slug

    const missing = await api(`/api/posts/${slug}`, {
      method: 'PUT',
      body: { title: 'Só o título', description: '', content: '' },
      cookie: adminCookie,
    })
    expect(missing.status).toBe(400)
    expect(errorMessage(missing.data)).toContain('obrigatórios')

    // A validação roda antes da escrita: o post segue como estava.
    expect((await api(`/api/posts/${slug}`)).data.description).toBe('Descrição original')

    expect((await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })

  it('aceita post sem descrição', async () => {
    const created = await api<{ slug: string, description: string }>('/api/posts', {
      method: 'POST',
      body: { title: 'Post sem descrição', content: '# Só conteúdo', badge: '', image: null },
      cookie: adminCookie,
    })
    expect(created.status).toBe(201)
    expect(created.data.description).toBe('')

    const fetched = await api<{ description: string }>(`/api/posts/${created.data.slug}`)
    expect(fetched.status).toBe(200)
    expect(fetched.data.description).toBe('')

    expect((await api(`/api/posts/${created.data.slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })

  it('responde 404 para slug inexistente', async () => {
    const update = await api('/api/posts/post-que-nao-existe', {
      method: 'PUT',
      body: VALID_POST,
      cookie: adminCookie,
    })
    expect(update.status).toBe(404)
    expect(errorMessage(update.data)).toContain('não encontrado')

    const removal = await api('/api/posts/post-que-nao-existe', { method: 'DELETE', cookie: adminCookie })
    expect(removal.status).toBe(404)
    expect(errorMessage(removal.data)).toContain('não encontrado')
  })

  it('apaga o post e ele sai da listagem', async () => {
    const created = await api<{ slug: string }>('/api/posts', {
      method: 'POST',
      body: { ...VALID_POST, title: 'Post descartável' },
      cookie: adminCookie,
    })
    const slug = created.data.slug

    const removal = await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: adminCookie })
    expect(removal.status).toBe(200)
    expect(removal.data).toEqual({ deleted: true })

    expect((await api(`/api/posts/${slug}`)).status).toBe(404)

    const listing = await api<{ slug: string }[]>('/api/posts')
    expect(listing.status).toBe(200)
    expect(listing.data.map(post => post.slug)).not.toContain(slug)

    // Apagar duas vezes é 404, não 500.
    expect((await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(404)
  })
})

describe('tipo, livro relacionado e galeria de imagens', () => {
  let adminCookie = ''

  it('prepara um administrador', async () => {
    const adminId = await createAccount('Carla Curadora', 'carla.crud@dashacave.com.br')
    promote(adminId)
    const session = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'carla.crud@dashacave.com.br', password: PASSWORD },
    })
    expect(session.status).toBe(200)
    adminCookie = session.cookie
    expect(adminCookie).toBeTruthy()
  })

  it('guarda a galeria e espelha a primeira imagem no campo legado', async () => {
    const created = await api<{ slug: string, image: string | null, images: string[] }>('/api/posts', {
      method: 'POST',
      body: {
        title: 'Post com galeria',
        description: 'Três imagens',
        content: '# Galeria',
        image: null,
        images: ['/api/posts/images/um.webp', '/api/posts/images/dois.webp'],
        badge: '',
      },
      cookie: adminCookie,
    })
    expect(created.status).toBe(201)
    expect(created.data.images).toEqual([
      '/api/posts/images/um.webp',
      '/api/posts/images/dois.webp',
    ])
    expect(created.data.image).toBe('/api/posts/images/um.webp')

    const fetched = await api<{ image: string | null, images: string[] }>(`/api/posts/${created.data.slug}`)
    expect(fetched.data.images).toHaveLength(2)
    expect(fetched.data.image).toBe('/api/posts/images/um.webp')

    expect((await api(`/api/posts/${created.data.slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })

  it('aceita o campo legado image e o promove a galeria', async () => {
    const created = await api<{ slug: string, images: string[] }>('/api/posts', {
      method: 'POST',
      body: {
        title: 'Post de imagem única',
        description: '',
        content: '# Uma imagem',
        image: '/api/posts/images/unica.webp',
        badge: '',
      },
      cookie: adminCookie,
    })
    expect(created.status).toBe(201)
    expect(created.data.images).toEqual(['/api/posts/images/unica.webp'])

    expect((await api(`/api/posts/${created.data.slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })

  it('guarda a posição da imagem e usa "below" como padrão', async () => {
    const acima = await api<{ slug: string, imagePosition: string }>('/api/posts', {
      method: 'POST',
      body: {
        title: 'Post com imagem acima',
        description: '',
        content: '# Acima',
        imagePosition: 'above',
        badge: '',
      },
      cookie: adminCookie,
    })
    expect(acima.status).toBe(201)
    expect(acima.data.imagePosition).toBe('above')

    const padrao = await api<{ slug: string, imagePosition: string }>('/api/posts', {
      method: 'POST',
      body: {
        title: 'Post sem posição de imagem',
        description: '',
        content: '# Padrão',
        badge: '',
      },
      cookie: adminCookie,
    })
    expect(padrao.status).toBe(201)
    expect(padrao.data.imagePosition).toBe('below')

    const invalida = await api<{ slug: string, imagePosition: string }>('/api/posts', {
      method: 'POST',
      body: {
        title: 'Post com posição inválida',
        description: '',
        content: '# Inválida',
        imagePosition: 'do-lado',
        badge: '',
      },
      cookie: adminCookie,
    })
    expect(invalida.status).toBe(201)
    expect(invalida.data.imagePosition).toBe('below')

    for (const slug of [acima.data.slug, padrao.data.slug, invalida.data.slug]) {
      expect((await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
    }
  })

  it('normaliza tipo e livro relacionado e usa "post" como padrão', async () => {
    const extra = await api<{ slug: string, type: string, bookSlug: string | null }>('/api/posts', {
      method: 'POST',
      body: {
        title: 'Extra do Trick Me',
        description: 'Conteúdo extra',
        content: '# Extra',
        badge: '',
        type: 'Conteúdo Extra de Livro',
        bookSlug: 'Trick Me',
      },
      cookie: adminCookie,
    })
    expect(extra.status).toBe(201)
    expect(extra.data.type).toBe('conteudo-extra-de-livro')
    expect(extra.data.bookSlug).toBe('trick-me')

    const plain = await api<{ slug: string, type: string, bookSlug: string | null }>('/api/posts', {
      method: 'POST',
      body: { title: 'Post comum', description: '', content: '# Comum', badge: '', type: '   ' },
      cookie: adminCookie,
    })
    expect(plain.status).toBe(201)
    expect(plain.data.type).toBe('post')
    expect(plain.data.bookSlug).toBeNull()

    expect((await api(`/api/posts/${extra.data.slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
    expect((await api(`/api/posts/${plain.data.slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })

  it('filtra a listagem por tipo e por livro', async () => {
    const extra = await api<{ slug: string }>('/api/posts', {
      method: 'POST',
      body: {
        title: 'Extra filtrável',
        description: '',
        content: '# Filtro',
        badge: '',
        type: 'conteudo-extra-de-livro',
        bookSlug: 'la-calamita',
      },
      cookie: adminCookie,
    })
    expect(extra.status).toBe(201)

    const graphql = async (query: string) => {
      const response = await fetch('/api/graphql', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ query }),
      })
      return await response.json() as { data?: any, errors?: unknown[] }
    }

    const byType = await graphql('{ posts(type: "conteudo-extra-de-livro") { slug type } }')
    expect(byType.errors).toBeUndefined()
    expect(byType.data.posts.length).toBeGreaterThan(0)
    for (const post of byType.data.posts) expect(post.type).toBe('conteudo-extra-de-livro')

    const byBook = await graphql('{ posts(bookSlug: "la-calamita") { slug bookSlug } }')
    expect(byBook.errors).toBeUndefined()
    expect(byBook.data.posts.map((post: { slug: string }) => post.slug)).toContain(extra.data.slug)
    for (const post of byBook.data.posts) expect(post.bookSlug).toBe('la-calamita')

    expect((await api(`/api/posts/${extra.data.slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })
})
describe('rascunhos: visibilidade no feed e no post individual', () => {
  let adminCookie = ''
  let commenterCookie = ''

  it('prepara um administrador e um comentador', async () => {
    const adminId = await createAccount('Davi Dono', 'davi.crud@dashacave.com.br')
    promote(adminId)
    const session = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'davi.crud@dashacave.com.br', password: PASSWORD },
    })
    expect(session.status).toBe(200)
    adminCookie = session.cookie
    expect(adminCookie).toBeTruthy()

    await createAccount('Elisa Leitora', 'elisa.crud@dashacave.com.br')
    const commenter = await api('/api/auth/login', {
      method: 'POST',
      body: { email: 'elisa.crud@dashacave.com.br', password: PASSWORD },
    })
    expect(commenter.status).toBe(200)
    commenterCookie = commenter.cookie
    expect(commenterCookie).toBeTruthy()
  })

  async function graphql(query: string, cookie?: string) {
    const response = await fetch('/api/graphql', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify({ query }),
    })
    return await response.json() as { data?: any, errors?: { message: string }[] }
  }

  it('cria post como rascunho e o esconde do feed público', async () => {
    const created = await api('/api/posts', {
      method: 'POST',
      body: { ...VALID_POST, title: 'Rascunho escondido', status: 'draft' },
      cookie: adminCookie,
    })
    expect(created.status).toBe(201)
    expect(created.data.status).toBe('draft')
    const slug = created.data.slug

    // Feed público (REST e GraphQL) não lista o rascunho.
    const publicListing = await api('/api/posts')
    expect(publicListing.status).toBe(200)
    expect(publicListing.data.map(post => post.slug)).not.toContain(slug)

    const publicQuery = await graphql('{ posts { slug } }')
    expect(publicQuery.errors).toBeUndefined()
    expect(publicQuery.data.posts.map((post: { slug: string }) => post.slug)).not.toContain(slug)

    // Post individual é 404 para quem não é admin.
    expect((await api(`/api/posts/${slug}`)).status).toBe(404)
    const publicSingle = await graphql(`{ postBySlug(slug: "${slug}") { slug } }`)
    expect(publicSingle.errors).toBeUndefined()
    expect(publicSingle.data.postBySlug).toBeNull()

    // Comentador autenticado também não enxerga.
    expect((await api(`/api/posts/${slug}`, { cookie: commenterCookie })).status).toBe(404)
    const commenterListing = await api('/api/posts', { cookie: commenterCookie })
    expect(commenterListing.data.map(post => post.slug)).not.toContain(slug)

    // O administrador enxerga o rascunho no feed e no post individual.
    const adminListing = await api('/api/posts', { cookie: adminCookie })
    const draftInFeed = adminListing.data.find(post => post.slug === slug)
    expect(draftInFeed?.status).toBe('draft')

    const adminSingle = await api(`/api/posts/${slug}`, { cookie: adminCookie })
    expect(adminSingle.status).toBe(200)
    expect(adminSingle.data.status).toBe('draft')

    const adminQuery = await graphql('{ posts { slug status } }', adminCookie)
    expect(adminQuery.errors).toBeUndefined()
    const adminDraft = adminQuery.data.posts.find((post: { slug: string }) => post.slug === slug)
    expect(adminDraft?.status).toBe('draft')

    const adminSingleQuery = await graphql(`{ postBySlug(slug: "${slug}") { slug status } }`, adminCookie)
    expect(adminSingleQuery.errors).toBeUndefined()
    expect(adminSingleQuery.data.postBySlug.status).toBe('draft')

    expect((await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })

  it('publica o rascunho pela edição e ele aparece no feed', async () => {
    const created = await api('/api/posts', {
      method: 'POST',
      body: { ...VALID_POST, title: 'Rascunho que vira post', status: 'draft' },
      cookie: adminCookie,
    })
    expect(created.status).toBe(201)
    const slug = created.data.slug
    expect((await api(`/api/posts/${slug}`)).status).toBe(404)

    const update = await api(`/api/posts/${slug}`, {
      method: 'PUT',
      body: { ...VALID_POST, title: 'Rascunho que vira post', status: 'published' },
      cookie: adminCookie,
    })
    expect(update.status).toBe(200)
    expect(update.data.status).toBe('published')

    expect((await api(`/api/posts/${slug}`)).status).toBe(200)
    const listing = await api('/api/posts')
    expect(listing.data.map(post => post.slug)).toContain(slug)

    // Voltar para rascunho esconde de novo.
    const back = await api(`/api/posts/${slug}`, {
      method: 'PUT',
      body: { ...VALID_POST, title: 'Rascunho que vira post', status: 'draft' },
      cookie: adminCookie,
    })
    expect(back.data.status).toBe('draft')
    expect((await api(`/api/posts/${slug}`)).status).toBe(404)

    expect((await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
  })

  it('usa "published" quando o corpo não manda status ou manda valor inválido', async () => {
    const semStatus = await api('/api/posts', {
      method: 'POST',
      body: { ...VALID_POST, title: 'Post sem status no corpo' },
      cookie: adminCookie,
    })
    expect(semStatus.status).toBe(201)
    expect(semStatus.data.status).toBe('published')
    expect((await api(`/api/posts/${semStatus.data.slug}`)).status).toBe(200)

    const invalido = await api('/api/posts', {
      method: 'POST',
      body: { ...VALID_POST, title: 'Post com status inválido', status: 'arquivado' },
      cookie: adminCookie,
    })
    expect(invalido.status).toBe(201)
    expect(invalido.data.status).toBe('published')

    for (const slug of [semStatus.data.slug, invalido.data.slug]) {
      expect((await api(`/api/posts/${slug}`, { method: 'DELETE', cookie: adminCookie })).status).toBe(200)
    }
  })
})

import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, describe, expect, it } from 'vitest'
import { fetch, setup } from '@nuxt/test-utils/e2e'

const databaseDir = mkdtempSync(join(tmpdir(), 'dasha-book-cover-refresh-'))
const databasePath = join(databaseDir, 'blog.sqlite')
const booksDatabasePath = join(databaseDir, 'books.sqlite')
const endpoint = '/api/admin/book-cover-refresh'

await setup({
  server: true,
  setupTimeout: 120_000,
  env: {
    NUXT_DATABASE_PATH: databasePath,
    NUXT_BOOKS_DATABASE_PATH: booksDatabasePath,
    NUXT_APP_SECRET: 'teste-de-integracao-da-atualizacao-de-capas-1234567890',
    NUXT_ADMIN_USER_IDS: '',
    NUXT_SMTP_HOST: '',
  },
})

afterAll(() => {
  rmSync(databaseDir, { recursive: true, force: true })
})

async function api(
  options: { method?: string, body?: unknown, cookie?: string } = {},
  path = endpoint,
): Promise<{ status: number, data: any, cookie: string }> {
  const headers: Record<string, string> = { accept: 'application/json' }
  if (options.body !== undefined) headers['content-type'] = 'application/json'
  if (options.cookie) headers.cookie = options.cookie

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

  const cookie = response.headers
    .getSetCookie()
    .map(value => value.split(';')[0])
    .find(value => value.startsWith('nuxt-auth-session='))
  return { status: response.status, data, cookie: cookie ?? '' }
}

let adminCookie = ''

async function createAdminSession() {
  if (adminCookie) return adminCookie

  const email = 'admin.covers@dashacave.com.br'
  const password = 'senha-forte-123'
  const registration = await api({
    method: 'POST',
    body: { name: 'Admin Capas', email, password },
  }, '/api/auth/register')
  expect(registration.status).toBe(201)

  const db = new DatabaseSync(databasePath)
  try {
    db.prepare('update users set email_verified_at = ?, role = ? where email = ?')
      .run(new Date().toISOString(), 'admin', email)
  }
  finally {
    db.close()
  }

  const login = await api({
    method: 'POST',
    body: { email, password },
  }, '/api/auth/login')
  expect(login.status).toBe(200)
  expect(login.cookie).toBeTruthy()
  adminCookie = login.cookie
  return adminCookie
}

describe('atualização administrativa de capas', () => {
  it('exige sessão de administrador para consultar ou iniciar', async () => {
    expect((await api()).status).toBe(401)
    expect((await api({ method: 'POST', body: { force: false } })).status).toBe(401)
  })

  it('inclui Ange no progresso e não relança um lote já concluído', async () => {
    const cookie = await createAdminSession()

    const initial = await api({ cookie })
    expect(initial.status).toBe(200)
    expect(initial.data.ok).toBe(true)
    expect(initial.data).toMatchObject({
      total: expect.any(Number),
      completed: 0,
      pending: expect.any(Number),
      books: expect.any(Array),
    })

    const db = new DatabaseSync(booksDatabasePath)
    try {
      db.prepare(`
        insert into books (slug, title, amazon_url, updated_at)
        values (?, ?, ?, ?)
      `).run('ange', 'Ange', 'https://www.amazon.com.br/dp/B000000001', new Date().toISOString())
      const targetSlugs = db.prepare('select slug from books').all() as { slug: string }[]
      const insert = db.prepare('insert into books_meta (key, value) values (?, ?) on conflict(key) do update set value = excluded.value')
      targetSlugs.forEach(({ slug }) => insert.run(`amazon_cover_refresh_v1:${slug}`, 'done'))
      insert.run('amazon_cover_refresh_all_books_v2', 'done')
    }
    finally {
      db.close()
    }

    const completed = await api({ cookie })
    expect(completed.status).toBe(200)
    expect(completed.data.books.some((book: { slug: string, status: string }) =>
      book.slug === 'ange' && book.status === 'completed',
    )).toBe(true)
    expect(completed.data.status).toBe('completed')
    expect(completed.data.completed).toBe(completed.data.total)
    expect(completed.data.excluded).toEqual([])

    const start = await api({
      method: 'POST',
      body: { force: false },
      cookie,
    })
    expect(start.status).toBe(200)
    expect(start.data.status).toBe('already_completed')
    expect(start.data.started).toBe(false)
  })

  it('exige force booleano para iniciar ou forçar a tarefa', async () => {
    const cookie = await createAdminSession()

    const invalid = await api({
      method: 'POST',
      body: { force: 'true' },
      cookie,
    })
    expect(invalid.status).toBe(400)
    expect(invalid.data.message).toContain('force')
  })
})

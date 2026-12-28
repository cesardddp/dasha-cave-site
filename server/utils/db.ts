import { randomBytes } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, isAbsolute, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/sqlite-proxy'
import * as schema from '../database/schema'
import { normalizeEmail } from './email-validation'
import type { ManagedUserRole } from '../../shared/types/user'

/**
 * Drizzle ORM sobre `node:sqlite`: sem build nativo, funciona em Node e Bun.
 * O proxy traduz cada query gerada pelo Drizzle em uma prepared statement.
 */
function createDrizzle(sqlite: DatabaseSync) {
  return drizzle(
    async (query, params, method) => {
      const statement = sqlite.prepare(query)
      statement.setReturnArrays(true)

      switch (method) {
        case 'run':
          statement.run(...params)
          return { rows: [] }
        case 'all':
        case 'values':
          return { rows: statement.all(...params) as unknown[][] }
        default:
          return { rows: statement.get(...params) as unknown[] | undefined }
      }
    },
    { schema },
  )
}

export type Database = ReturnType<typeof createDrizzle>
export type { ManagedUserRole }

interface Connection {
  db: Database
  sqlite: DatabaseSync
}

let connection: Connection | undefined
let booting: Promise<Connection> | undefined

function connect(file: string): Connection {
  mkdirSync(dirname(file), { recursive: true })
  const sqlite = new DatabaseSync(file)
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;')

  return { db: createDrizzle(sqlite), sqlite }
}

async function initialize(): Promise<Connection> {
  const configured = useRuntimeConfig().databasePath
  const file = isAbsolute(configured) ? configured : resolve(process.cwd(), configured)
  const instance = connect(file)

  await createTables(instance.db, instance.sqlite)
  await seed(instance.db)

  return instance
}

/** Cliente Drizzle pronto para uso, inicializado uma única vez por processo. */
export async function useDatabase(): Promise<Database> {
  if (connection) return connection.db

  booting ??= initialize().then((instance) => {
    connection = instance
    return instance
  })

  return (await booting).db
}

/** Conexão SQLite crua, útil para prepared statements que o Drizzle não cobre. */
export async function useSqlite(): Promise<DatabaseSync> {
  await useDatabase()

  if (!connection) {
    throw new Error('O banco de dados não foi inicializado')
  }

  return connection.sqlite
}

/** Fecha a conexão SQLite (usado no encerramento do processo). */
export function closeDatabase() {
  connection?.sqlite.close()
  connection = undefined
  booting = undefined
}

async function createTables(db: Database, sqlite: DatabaseSync) {
  await db.run(sql`
    create table if not exists users (
      id integer primary key autoincrement,
      name text not null,
      email text not null unique,
      password_hash text not null,
      avatar text,
      bio text,
      role text not null default 'commenter' check (role in ('admin', 'commenter')),
      created_at text not null
    )
  `)

  const userColumns = sqlite.prepare('pragma table_info(users)').all()
  if (!userColumns.some(column => column.name === 'role')) {
    sqlite.exec("alter table users add column role text not null default 'commenter' check (role in ('admin', 'commenter'))")
  }

  if (!userColumns.some(column => column.name === 'email_verified_at')) {
    sqlite.exec('alter table users add column email_verified_at text')
    // Contas criadas antes da verificação de e-mail continuam entrando normalmente.
    sqlite.exec('update users set email_verified_at = created_at where email_verified_at is null')
  }
  if (!userColumns.some(column => column.name === 'session_version')) {
    sqlite.exec('alter table users add column session_version integer not null default 0')
  }

  if (!userColumns.some(column => column.name === 'email_normalized')) {
    sqlite.exec('alter table users add column email_normalized text')
    // Preenche as contas antigas para que a checagem de duplicidade funcione nelas.
    const rows = sqlite.prepare('select id, email from users').all() as Array<{ id: number, email: string }>
    const update = sqlite.prepare('update users set email_normalized = ? where id = ?')
    for (const row of rows) update.run(normalizeEmail(row.email), row.id)
  }
  // Não é `unique`: aliases do Gmail podem colidir com o e-mail literal de outra
  // conta antiga. A checagem em `findAccountByNormalizedEmail` cobre o cadastro.
  sqlite.exec('create index if not exists users_email_normalized_idx on users (email_normalized)')

  await db.run(sql`
    create table if not exists auth_tokens (
      id integer primary key autoincrement,
      user_id integer not null references users (id) on delete cascade,
      purpose text not null check (purpose in ('email_verification', 'password_reset')),
      token_hash text not null unique,
      expires_at text not null,
      created_at text not null
    )
  `)

  await db.run(sql`create index if not exists auth_tokens_user_purpose_idx on auth_tokens (user_id, purpose)`)

  await db.run(sql`
    create table if not exists posts (
      id integer primary key autoincrement,
      slug text not null unique,
      title text not null,
      description text not null,
      content text not null,
      image text,
      images text not null default '[]',
      badge text,
      type text not null default 'post',
      book_slug text,
      image_position text not null default 'below',
      status text not null default 'published',
      published_at text not null,
      author_id integer not null references users (id) on delete cascade
    )
  `)

  const postColumns = sqlite.prepare('pragma table_info(posts)').all()
  if (!postColumns.some(column => column.name === 'images')) {
    sqlite.exec("alter table posts add column images text not null default '[]'")
    // Posts antigos tinham uma única imagem; ela passa a ser a primeira do carrossel.
    sqlite.exec("update posts set images = json_array(image) where image is not null and image != ''")
  }

  if (!postColumns.some(column => column.name === 'type')) {
    sqlite.exec("alter table posts add column type text not null default 'post'")
  }

  if (!postColumns.some(column => column.name === 'book_slug')) {
    sqlite.exec('alter table posts add column book_slug text')
  }

  if (!postColumns.some(column => column.name === 'image_position')) {
    sqlite.exec("alter table posts add column image_position text not null default 'below'")
  }

  if (!postColumns.some(column => column.name === 'status')) {
    sqlite.exec("alter table posts add column status text not null default 'published'")
  }

  await db.run(sql`
    create table if not exists oauth_accounts (
      id integer primary key autoincrement,
      provider text not null,
      provider_user_id text not null,
      user_id integer not null references users (id) on delete cascade,
      created_at text not null,
      unique (provider, provider_user_id),
      unique (user_id, provider)
    )
  `)

  await db.run(sql`create index if not exists posts_published_at_idx on posts (published_at desc)`)
  await db.run(sql`create index if not exists posts_status_published_at_idx on posts (status, published_at desc)`)

  // Migração aditiva: apenas cria a tabela nova e seus índices. Nenhum `alter
  // table posts`, nenhum backfill — posts existentes continuam iguais.
  await db.run(sql`
    create table if not exists comments (
      id integer primary key autoincrement,
      post_id integer not null references posts (id) on delete cascade,
      author_id integer not null references users (id) on delete cascade,
      parent_id integer references comments (id) on delete cascade,
      content text not null,
      status text not null default 'pending' check (status in ('pending', 'approved')),
      created_at text not null,
      updated_at text not null,
      edited_at text,
      deleted_at text
    )
  `)

  await db.run(sql`create index if not exists comments_post_status_created_idx on comments (post_id, status, created_at)`)
  await db.run(sql`create index if not exists comments_parent_idx on comments (parent_id)`)

  await db.run(sql`
    create table if not exists comment_revisions (
      id integer primary key autoincrement,
      comment_id integer not null references comments (id) on delete cascade,
      author_id integer not null references users (id) on delete cascade,
      content text not null,
      status text not null default 'pending' check (status in ('pending', 'approved')),
      created_at text not null
    )
  `)

  await db.run(sql`create index if not exists comment_revisions_comment_idx on comment_revisions (comment_id, created_at)`)
}

export interface GoogleAccountProfile {
  id: string
  email: string
  name: string
  avatar: string | null
}

export interface AuthAccount {
  id: number
  name: string
  email: string
  avatar: string | null
}

function findGoogleAccount(sqlite: DatabaseSync, googleId: string): AuthAccount | undefined {
  return sqlite.prepare(`
    select users.id, users.name, users.email, users.avatar
    from oauth_accounts
    join users on users.id = oauth_accounts.user_id
    where oauth_accounts.provider = 'google' and oauth_accounts.provider_user_id = ?
  `).get(googleId) as AuthAccount | undefined
}

function findAccountByEmail(sqlite: DatabaseSync, email: string): AuthAccount | undefined {
  return sqlite.prepare(`
    select id, name, email, avatar from users where email = ?
  `).get(email) as AuthAccount | undefined
}

/**
 * Procura contas que apontam para a mesma caixa de entrada. No Gmail isso
 * inclui variações com pontos e sufixo `+tag`; nos outros domínios equivale a
 * comparar o e-mail em minúsculas.
 */
export async function findAccountByNormalizedEmail(email: string): Promise<AuthAccount | undefined> {
  const sqlite = await useSqlite()
  const normalized = normalizeEmail(email)
  return sqlite.prepare(`
    select id, name, email, avatar from users
    where email_normalized = ? or email = ?
    order by id
    limit 1
  `).get(normalized, email.trim().toLowerCase()) as AuthAccount | undefined
}

export function withDatabaseTransaction<T>(sqlite: DatabaseSync, write: () => T): T {
  sqlite.exec('BEGIN IMMEDIATE;')
  try {
    const result = write()
    sqlite.exec('COMMIT;')
    return result
  }
  catch (cause) {
    sqlite.exec('ROLLBACK;')
    throw cause
  }
}

export async function createUserAccount(account: {
  name: string
  email: string
  passwordHash: string
  role?: ManagedUserRole
  emailVerified?: boolean
}): Promise<AuthAccount> {
  const sqlite = await useSqlite()

  const now = new Date().toISOString()
  const result = sqlite.prepare(`
    insert into users (name, email, email_normalized, password_hash, role, email_verified_at, created_at)
    values (?, ?, ?, ?, ?, ?, ?)
  `).run(
    account.name,
    account.email,
    normalizeEmail(account.email),
    account.passwordHash,
    account.role ?? 'commenter',
    account.emailVerified ? now : null,
    now,
  )

  return {
    id: Number(result.lastInsertRowid),
    name: account.name,
    email: account.email,
    avatar: null,
  }
}

export async function updateManagedUserRole(
  id: number,
  role: ManagedUserRole,
  configuredAdminIds: readonly number[],
): Promise<'updated' | 'not-found' | 'config-admin' | 'last-admin'> {
  const sqlite = await useSqlite()

  return withDatabaseTransaction(sqlite, () => {
    const users = sqlite.prepare('select id, role from users').all() as { id: number, role: ManagedUserRole }[]
    const target = users.find(user => user.id === id)
    if (!target) return 'not-found'
    if (configuredAdminIds.includes(id) && role !== 'admin') return 'config-admin'

    const effectiveAdminCount = users.filter(user =>
      user.role === 'admin' || configuredAdminIds.includes(user.id),
    ).length
    const isAdmin = target.role === 'admin' || configuredAdminIds.includes(id)
    if (isAdmin && role !== 'admin' && effectiveAdminCount <= 1) return 'last-admin'

    sqlite.prepare('update users set role = ? where id = ?').run(role, id)
    return 'updated'
  })
}

export async function deleteManagedUser(
  id: number,
  configuredAdminIds: readonly number[],
): Promise<'deleted' | 'not-found' | 'config-admin' | 'last-admin'> {
  const sqlite = await useSqlite()

  return withDatabaseTransaction(sqlite, () => {
    const users = sqlite.prepare('select id, role from users').all() as { id: number, role: ManagedUserRole }[]
    const target = users.find(user => user.id === id)
    if (!target) return 'not-found'
    if (configuredAdminIds.includes(id)) return 'config-admin'

    const effectiveAdminCount = users.filter(user =>
      user.role === 'admin' || configuredAdminIds.includes(user.id),
    ).length
    if (target.role === 'admin' && effectiveAdminCount <= 1) return 'last-admin'

    sqlite.prepare('delete from users where id = ?').run(id)
    return 'deleted'
  })
}

export async function updateManagedUserPassword(id: number, passwordHash: string): Promise<boolean> {
  const sqlite = await useSqlite()

  const result = sqlite.prepare(`
    update users
    set password_hash = ?, session_version = session_version + 1
    where id = ?
  `).run(passwordHash, id)
  return result.changes > 0
}

export async function incrementUserSessionVersion(id: number): Promise<number | null> {
  const sqlite = await useSqlite()
  const row = sqlite.prepare(`
    update users
    set session_version = session_version + 1
    where id = ?
    returning session_version as sessionVersion
  `).get(id) as { sessionVersion: number } | undefined

  return row?.sessionVersion ?? null
}

export async function getUserSessionVersion(id: number): Promise<number | null> {
  const sqlite = await useSqlite()
  const row = sqlite.prepare(`
    select session_version as sessionVersion from users where id = ?
  `).get(id) as { sessionVersion: number } | undefined

  return row?.sessionVersion ?? null
}

export interface AccountCredentials {
  id: number
  name: string
  email: string
  avatar: string | null
  passwordHash: string
  emailVerifiedAt: string | null
}

export async function findCredentialsByEmail(email: string): Promise<AccountCredentials | undefined> {
  const sqlite = await useSqlite()

  return sqlite.prepare(`
    select id, name, email, avatar, password_hash as passwordHash, email_verified_at as emailVerifiedAt
    from users
    where email = ?
  `).get(email) as AccountCredentials | undefined
}

export async function markEmailVerified(id: number): Promise<void> {
  const sqlite = await useSqlite()

  sqlite.prepare('update users set email_verified_at = ? where id = ? and email_verified_at is null')
    .run(new Date().toISOString(), id)
}

export async function getOrCreateGoogleAccount(profile: GoogleAccountProfile): Promise<AuthAccount> {
  const sqlite = await useSqlite()

  const existingAccount = findGoogleAccount(sqlite, profile.id)
  if (existingAccount) {
    return existingAccount
  }

  const generatedPasswordHash = await hashPassword(randomBytes(32).toString('base64url'))

  return withDatabaseTransaction(sqlite, () => {
    const linkedAccount = findGoogleAccount(sqlite, profile.id)
    if (linkedAccount) {
      return linkedAccount
    }

    let account = findAccountByEmail(sqlite, profile.email)
    if (!account) {
      // Nova conta: criar usuário com hash de senha aleatório
      const now = new Date().toISOString()
      const inserted = sqlite.prepare(`
        insert into users (name, email, email_normalized, password_hash, avatar, email_verified_at, created_at)
        values (?, ?, ?, ?, ?, ?, ?)
      `).run(
        profile.name,
        profile.email,
        normalizeEmail(profile.email),
        generatedPasswordHash,
        profile.avatar,
        now,
        now,
      )
      account = {
        id: Number(inserted.lastInsertRowid),
        name: profile.name,
        email: profile.email,
        avatar: profile.avatar,
      }
    }
    else {
      // E-mail já existe (pre-squatting prevention):
      // Remover a senha local para forçar login via Google OAuth apenas
      sqlite.prepare('update users set password_hash = null where id = ? and email = ?')
        .run(account.id, profile.email)

      // Marcar e-mail como verificado via Google
      sqlite.prepare('update users set email_verified_at = ? where id = ? and email_verified_at is null')
        .run(new Date().toISOString(), account.id)
    }

    sqlite.prepare(`
      insert into oauth_accounts (provider, provider_user_id, user_id, created_at)
      values ('google', ?, ?, ?)
    `).run(profile.id, account.id, new Date().toISOString())

    return account
  })
}

const SEED_POSTS = [
  {
    slug: 'zen-do-python',
    title: 'Zen do Python',
    description: 'Os 19 aforismos de Tim Peters.',
    image: null,
    badge: 'Código',
    publishedAt: '2025-11-14T21:00:00.000Z',
    content: `## Zen do Python

Digite \`import this\` em qualquer interpretador Python e você recebe **O Zen do Python**,
de Tim Peters: 19 aforismos sobre como escrever código bonito. Dominio público, sabedoria eterna.

### Os aforismos

1. **Bonito é melhor que feio.**
2. **Explícito é melhor que implícito.**
3. **Simples é melhor que complexo.**
4. **Complexo é melhor que complicado.**
5. **Plano é melhor que aninhado.**
6. **Esparso é melhor que denso.**
7. **Legibilidade conta.**
8. **Casos especiais não são especiais o suficiente para quebrar as regras.**
9. *Embora praticidade vença pureza.*
10. **Erros nunca devem passar em silêncio.**
11. *A menos que sejam silenciados explicitamente.*
12. **Diante da ambiguidade, recuse a tentação de adivinhar.**
13. **Deveria haver um — e preferencialmente apenas um — jeito óbvio de fazer isso.**
14. *Embora esse jeito pode não ser óbvio a princípio, a menos que você seja holandês.*
15. **Agora é melhor que nunca.**
16. *Embora nunca frequentemente seja melhor que* ***agora*** *mesmo.*
17. **Se a implementação é difícil de explicar, é uma má ideia.**
18. **Se a implementação é fácil de explicar, pode ser uma boa ideia.**
19. **Namespaces são uma ideia genial — vamos fazer mais desses!**

> Bonito é melhor que feio. — Tim Peters

É um manifesto para qualquer linguagem, não só Python.`,
  },
]

async function seed(db: Database) {
  const [existing] = await db.select({ id: schema.posts.id }).from(schema.posts).limit(1)
  if (existing) return

  let [author] = await db.select({ id: schema.users.id }).from(schema.users).limit(1)

  if (!author) {
    const password = process.env.SEED_PASSWORD

    if (!password) {
      console.warn('[seed] SEED_PASSWORD ausente; usuário inicial não foi criado.')
      return
    }

    ;[author] = await db
      .insert(schema.users)
      .values({
        name: 'Dasha',
        email: 'dasha@dashacave.com.br',
        passwordHash: await hashPassword(password),
        avatar: '/imagens/dasha_icon.webp',
        bio: 'Escritore de mundos sombrios e romances.',
        // A conta inicial já nasce confirmada: ela existe antes do fluxo de verificação.
        emailVerifiedAt: new Date().toISOString(),
      })
      .returning({ id: schema.users.id })
  }

  await db.insert(schema.posts).values(SEED_POSTS.map(post => ({ ...post, authorId: author.id })))
}

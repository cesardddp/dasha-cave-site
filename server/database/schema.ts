import type { AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core'

export const users = sqliteTable('users', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailNormalized: text('email_normalized'),
  passwordHash: text('password_hash').notNull(),
  avatar: text('avatar'),
  bio: text('bio'),
  role: text('role', { enum: ['admin', 'commenter'] }).notNull().default('commenter'),
  emailVerifiedAt: text('email_verified_at'),
  createdAt: text('created_at')
    .notNull()
    .$defaultFn(() => new Date().toISOString()),
}, table => [index('users_email_normalized_idx').on(table.emailNormalized)])

export const authTokens = sqliteTable(
  'auth_tokens',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    purpose: text('purpose', { enum: ['email_verification', 'password_reset'] }).notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiresAt: text('expires_at').notNull(),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  table => [index('auth_tokens_user_purpose_idx').on(table.userId, table.purpose)],
)

export const oauthAccounts = sqliteTable(
  'oauth_accounts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    provider: text('provider').notNull(),
    providerUserId: text('provider_user_id').notNull(),
    userId: integer('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  table => [
    uniqueIndex('oauth_accounts_provider_identity_unique').on(table.provider, table.providerUserId),
    uniqueIndex('oauth_accounts_user_provider_unique').on(table.userId, table.provider),
  ],
)

export const posts = sqliteTable(
  'posts',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    slug: text('slug').notNull().unique(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    content: text('content').notNull(),
    image: text('image'),
    images: text('images').notNull().default('[]'),
    badge: text('badge'),
    // Tipo livre do post ("post", "conteudo-extra-de-livro"…). Filtra a listagem.
    type: text('type').notNull().default('post'),
    // Livro relacionado; habilita o filtro por livro na listagem do blog.
    bookSlug: text('book_slug'),
    // Onde a imagem aparece em relação ao texto: 'above' ou 'below'.
    imagePosition: text('image_position').notNull().default('below'),
    // Rascunho não aparece no feed público; só admin o enxerga.
    status: text('status', { enum: ['draft', 'published'] }).notNull().default('published'),
    publishedAt: text('published_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    authorId: integer('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
  },
  table => [
    index('posts_published_at_idx').on(table.publishedAt),
    index('posts_status_published_at_idx').on(table.status, table.publishedAt),
  ],
)

// Comentários dos posts. Tabela nova e independente: nenhum `alter table` em
// `posts`, então posts publicados antes desta feature seguem intactos.
export const comments = sqliteTable(
  'comments',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    postId: integer('post_id')
      .notNull()
      .references(() => posts.id, { onDelete: 'cascade' }),
    authorId: integer('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    // Respostas têm apenas um nível: o pai nunca pode ser, ele mesmo, resposta.
    parentId: integer('parent_id').references((): AnySQLiteColumn => comments.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    status: text('status', { enum: ['pending', 'approved'] }).notNull().default('pending'),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    updatedAt: text('updated_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
    editedAt: text('edited_at'),
    deletedAt: text('deleted_at'),
  },
  table => [
    index('comments_post_status_created_idx').on(table.postId, table.status, table.createdAt),
    index('comments_parent_idx').on(table.parentId),
  ],
)

// Histórico de edições. Cada linha guarda o conteúdo ANTERIOR do comentário,
// no momento em que ele foi editado. Tabela nova: nenhum `alter table` em
// `comments`, então comentários existentes seguem intactos.
export const commentRevisions = sqliteTable(
  'comment_revisions',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    commentId: integer('comment_id')
      .notNull()
      .references(() => comments.id, { onDelete: 'cascade' }),
    authorId: integer('author_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    content: text('content').notNull(),
    status: text('status', { enum: ['pending', 'approved'] }).notNull().default('pending'),
    createdAt: text('created_at')
      .notNull()
      .$defaultFn(() => new Date().toISOString()),
  },
  table => [index('comment_revisions_comment_idx').on(table.commentId, table.createdAt)],
)

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert
export type AuthToken = typeof authTokens.$inferSelect
export type AuthTokenPurpose = AuthToken['purpose']
export type Post = typeof posts.$inferSelect
export type NewPost = typeof posts.$inferInsert
export type Comment = typeof comments.$inferSelect
export type NewComment = typeof comments.$inferInsert
export type CommentStatus = Comment['status']
export type CommentRevision = typeof commentRevisions.$inferSelect
export type NewCommentRevision = typeof commentRevisions.$inferInsert

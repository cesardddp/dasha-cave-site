import { createRequire } from 'node:module'
import { type H3Event, getRequestURL, readRawBody } from 'h3'
import { GraphQLError } from 'graphql'
import { createSchema, createYoga, type Plugin } from 'graphql-yoga'
import { typeDefs } from '../../graphql/posts-schema'
import { selectPosts } from '../../utils/posts'
import {
  createComment,
  findPostIdBySlug,
  getModeratedComment,
  listCommentsForModeration,
  listCommentRevisions,
  listPostComments,
  setCommentStatus,
  softDeleteComment,
  updateComment,
} from '../../utils/comments'
import type { CommentStatus } from '../../database/schema'
import { getValidUserSession, requireValidUserSession } from '../../utils/user-session'
import { readUserRole } from '../../utils/user-roles'
import { consumeRateLimit, getClientIp } from '../../utils/rate-limit'

// Servido por GraphQL Yoga (mantido pela The Guild) no endpoint /api/graphql.
// Substitui o módulo nitro-graphql, que foi marcado como comprometido.
const require = createRequire(import.meta.url)
const { NoSchemaIntrospectionCustomRule } = require('graphql/validation') as typeof import('graphql/validation')

interface GraphQLContext {
  event: H3Event
}

function forbidden(message: string): GraphQLError {
  return new GraphQLError(message, { extensions: { code: 'FORBIDDEN' } })
}

/**
 * Converte os `createError` da camada de domínio em GraphQLError, para o cliente
 * receber `code`/`message` no formato GraphQL em vez de um 500 genérico.
 */
async function run<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation()
  }
  catch (error) {
    if (error instanceof GraphQLError) throw error

    const status = (error as { statusCode?: number }).statusCode
    if (!status) throw error

    const code = status === 401
      ? 'UNAUTHENTICATED'
      : status === 403
        ? 'FORBIDDEN'
        : status === 404
          ? 'NOT_FOUND'
          : 'BAD_USER_INPUT'

    throw new GraphQLError((error as Error).message, { extensions: { code } })
  }
}

/** Sessão opcional: na leitura serve para exibir os próprios comentários. */
async function readViewer(event: H3Event) {
  const session = await getValidUserSession(event)
  if (!session?.user) return null

  const role = await readUserRole(event, session.user.id)
  return { id: session.user.id, isAdmin: role === 'admin' }
}

async function requireViewer(event: H3Event) {
  const session = await requireValidUserSession(event)
  const role = await readUserRole(event, session.user.id)
  return { id: session.user.id, isAdmin: role === 'admin' }
}

const resolvers = {
  Query: {
    posts: async (
      _parent: unknown,
      args: { type?: string | null, bookSlug?: string | null },
      context: GraphQLContext,
    ) => {
      const db = await useDatabase()
      const viewer = await readViewer(context.event)

      return await selectPosts(db, undefined, {
        type: args.type?.trim() || null,
        bookSlug: args.bookSlug?.trim() || null,
        includeDrafts: viewer?.isAdmin === true,
      })
    },

    postBySlug: async (_parent: unknown, args: { slug: string }, context: GraphQLContext) => {
      const db = await useDatabase()
      const viewer = await readViewer(context.event)

      const [post] = await selectPosts(db, args.slug, { includeDrafts: viewer?.isAdmin === true })
      return post ?? null
    },

    comments: async (_parent: unknown, args: { postSlug: string }, context: GraphQLContext) => {
      const db = await useDatabase()
      const postId = await findPostIdBySlug(db, args.postSlug)
      if (postId === null) return []

      return await listPostComments(db, postId, await readViewer(context.event))
    },

    commentsForModeration: async (
      _parent: unknown,
      args: { status?: CommentStatus | null, editedOnly?: boolean | null },
      context: GraphQLContext,
    ) => {
      const viewer = await run(() => requireViewer(context.event))
      if (!viewer.isAdmin) throw forbidden('Apenas administradores podem moderar comentários.')

      const db = await useDatabase()
      return await listCommentsForModeration(db, args.status ?? null, {
        editedOnly: args.editedOnly === true,
      })
    },

    commentRevisions: async (
      _parent: unknown,
      args: { commentId: number },
      context: GraphQLContext,
    ) => {
      const viewer = await run(() => requireViewer(context.event))
      if (!viewer.isAdmin) throw forbidden('Apenas administradores podem ver o histórico de edições.')

      const db = await useDatabase()
      return await listCommentRevisions(db, args.commentId)
    },
  },

  Mutation: {
    createComment: async (
      _parent: unknown,
      args: { postSlug: string, content: string, parentId?: number | null },
      context: GraphQLContext,
    ) => {
      const event = context.event
      const viewer = await run(() => requireViewer(event))

      const retryAfter = consumeRateLimit('comments:create', `${viewer.id}:${getClientIp(event)}`, 5, 60_000)
      if (retryAfter !== null) {
        throw new GraphQLError('Muitos comentários em pouco tempo. Aguarde um instante.', {
          extensions: { code: 'RATE_LIMITED', retryAfter },
        })
      }

      const db = await useDatabase()
      const postId = await findPostIdBySlug(db, args.postSlug)
      if (postId === null) throw forbidden('O post comentado não existe.')

      return await run(() => createComment(db, {
        postId,
        authorId: viewer.id,
        parentId: args.parentId ?? null,
        content: args.content,
        isAdmin: viewer.isAdmin,
      }))
    },

    updateComment: async (
      _parent: unknown,
      args: { id: number, content: string },
      context: GraphQLContext,
    ) => {
      const viewer = await run(() => requireViewer(context.event))
      const db = await useDatabase()

      return await run(() => updateComment(db, {
        id: args.id,
        authorId: viewer.id,
        content: args.content,
        isAdmin: viewer.isAdmin,
      }))
    },

    deleteComment: async (_parent: unknown, args: { id: number }, context: GraphQLContext) => {
      const viewer = await run(() => requireViewer(context.event))
      const db = await useDatabase()

      return await run(() => softDeleteComment(db, {
        id: args.id,
        actorId: viewer.id,
        isAdmin: viewer.isAdmin,
      }))
    },

    moderateComment: async (
      _parent: unknown,
      args: { id: number, status: CommentStatus },
      context: GraphQLContext,
    ) => {
      const viewer = await run(() => requireViewer(context.event))
      if (!viewer.isAdmin) throw forbidden('Apenas administradores podem moderar comentários.')

      const db = await useDatabase()
      const updated = await run(() => setCommentStatus(db, { id: args.id, status: args.status }))
      if (!updated) return null

      return await getModeratedComment(db, args.id)
    },
  },
}

const disableIntrospection: Plugin = {
  onValidate({ addValidationRule }) {
    addValidationRule(NoSchemaIntrospectionCustomRule)
  },
}

const yoga = createYoga<GraphQLContext>({
  schema: createSchema({
    typeDefs,
    resolvers,
  }),
  context: initialContext => ({ event: initialContext.event }),
  logging: false,
  graphiql: false,
  plugins: [disableIntrospection],
})

// A ponte crua `yoga(event.node.req, event.node.res)` quebra no preset `bun`:
// ali o Nitro entrega uma requisição mock (node-mock-http) cujo body é um
// ArrayBuffer, que o @whatwg-node/server não reconhece como BodyInit e acaba
// respondendo 400 em todo POST. Montamos uma Request/Response da Web a partir
// dos helpers do h3, que normalizam o body em qualquer runtime.
export default defineEventHandler(async (event) => {
  const method = event.method.toUpperCase()
  const hasBody = method !== 'GET' && method !== 'HEAD'

  const request = new Request(getRequestURL(event), {
    method,
    headers: event.headers,
    body: hasBody ? await readRawBody(event, false) : undefined,
  })

  // O segundo argumento é o `TServerContext`: é ele que chega em `context`.
  const response = await yoga.fetch(request, { event })

  // Materializamos o body antes de devolver: o stream só sobrevive enquanto a
  // requisição original estiver aberta.
  const body = await response.arrayBuffer()

  return new Response(body, {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  })
})

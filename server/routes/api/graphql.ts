import { createRequire } from 'node:module'
import { type H3Event, getRequestURL, readRawBody } from 'h3'
import { createSchema, createYoga, type Plugin } from 'graphql-yoga'
import { typeDefs } from '../../graphql/posts-schema'
import { selectPosts } from '../../utils/posts'
import { getValidUserSession } from '../../utils/user-session'
import { readUserRole } from '../../utils/user-roles'

// Servido por GraphQL Yoga (mantido pela The Guild) no endpoint /api/graphql.
// Substitui o módulo nitro-graphql, que foi marcado como comprometido.
const require = createRequire(import.meta.url)
const { NoSchemaIntrospectionCustomRule } = require('graphql/validation') as typeof import('graphql/validation')

interface GraphQLContext {
  event: H3Event
}

/** Sessão opcional: o papel do visitante decide se rascunhos aparecem. */
async function readViewer(event: H3Event) {
  const session = await getValidUserSession(event)
  if (!session?.user) return null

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

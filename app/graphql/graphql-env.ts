import { createClient } from 'villus'

/**
 * Tipos do resultado espelhando o schema em server/graphql/posts.graphql.
 * A inferência automática via gql.tada exige o plugin TS @0no-co/graphqlsp
 * no editor; para o build usar tipos 100% confiáveis, declaramos os
 * resultados explicitamente — o contrato é o mesmo SDL validado nos testes
 * e2e (test/graphql-posts.http.test.ts), que falha se o schema divergir.
 */
/**
 * Visibilidade do post, espelhando o enum do servidor.
 * `draft` só é devolvido pela API para administradores.
 */
export type GqlPostStatus = 'draft' | 'published'

export interface GqlPostSummary {
  id: number
  slug: string
  title: string
  description: string
  content: string | null
  image: string | null
  images: string[]
  badge: string | null
  type: string
  bookSlug: string | null
  imagePosition: string
  status: GqlPostStatus
  publishedAt: string
  author: { name: string, avatar: string | null }
}

/** Campos de um post, compartilhados por todos os documentos. */
const POST_FIELDS = /* GraphQL */ `
  id
  slug
  title
  description
  content
  image
  images
  badge
  type
  bookSlug
  imagePosition
  status
  publishedAt
  author {
    name
    avatar
  }
`

/** Documentos GraphQL usados pelas páginas. */
export const PostsQuery = /* GraphQL */ `
  query Posts($type: String, $bookSlug: String) {
    posts(type: $type, bookSlug: $bookSlug) {
      ${POST_FIELDS}
    }
  }
`

export const PostBySlugQuery = /* GraphQL */ `
  query PostBySlug($slug: String!) {
    postBySlug(slug: $slug) {
      ${POST_FIELDS}
    }
  }
`

export interface PostBySlugResult {
  postBySlug: GqlPostSummary | null
}

interface GqlResponse<T> {
  data?: T
  errors?: { message: string }[]
}

/** Executa uma query contra /api/graphql usando o fetch do Nuxt. */
export async function gqlFetch<T>(query: string, variables?: Record<string, unknown>): Promise<T> {
  const response = await $fetch<GqlResponse<T>>('/api/graphql', {
    method: 'POST',
    body: { query, variables },
  })

  const firstError = response.errors?.[0]
  if (firstError) {
    throw new Error(`GraphQL: ${firstError.message}`)
  }

  return response.data as T
}

/**
 * Cliente villus compartilhado (para composables que usam useQuery).
 * SSR-friendly: roda no servidor durante o render e no client nas navegações.
 */
export function useGqlClient() {
  return createClient({
    url: '/api/graphql',
  })
}

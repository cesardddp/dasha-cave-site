import { PostBySlugQuery, PostsQuery, gqlFetch, type GqlPostSummary, type PostBySlugResult } from '~/graphql/graphql-env'

export interface BlogFilters {
  type?: string | null
  bookSlug?: string | null
}

/**
 * Lista de posts, ordenada do mais recente para o mais antigo.
 * Envolvida em useAsyncData para SSR + dedupe entre componentes.
 * Os filtros vão como variáveis GraphQL: a filtragem acontece no servidor.
 */
export function useBlogPosts(filters: MaybeRefOrGetter<BlogFilters> = {}, key = 'blog-posts') {
  return useAsyncData(
    key,
    async () => {
      const { type, bookSlug } = toValue(filters)
      const { posts } = await gqlFetch<{ posts: GqlPostSummary[] }>(PostsQuery, {
        type: type || null,
        bookSlug: bookSlug || null,
      })
      return posts
    },
    { watch: [() => toValue(filters)] },
  )
}

/**
 * Um único post pelo slug, usado pela página de leitura.
 * Retorna `null` quando o slug não existe (o servidor responde null, não erro).
 */
export function useBlogPost(slug: MaybeRefOrGetter<string>) {
  return useAsyncData(
    () => `blog-post-${toValue(slug)}`,
    async () => {
      const { postBySlug } = await gqlFetch<PostBySlugResult>(PostBySlugQuery, {
        slug: toValue(slug),
      })
      return postBySlug
    },
    { watch: [() => toValue(slug)] },
  )
}

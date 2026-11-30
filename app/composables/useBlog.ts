import { PostsQuery, gqlFetch, type GqlPostSummary } from '~/graphql/graphql-env'

/**
 * Lista de posts, ordenada do mais recente para o mais antigo.
 * Envolvida em useAsyncData para SSR + dedupe entre componentes.
 */
export function useBlogPosts() {
  return useAsyncData(
    'blog-posts',
    async () => {
      const { posts } = await gqlFetch<{ posts: GqlPostSummary[] }>(PostsQuery)
      return posts
    },
  )
}

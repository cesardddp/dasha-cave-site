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

export interface GqlCommentAuthor {
  id: number
  name: string
  avatar: string | null
}

export type GqlCommentStatus = 'pending' | 'approved'

export interface GqlComment {
  id: number
  content: string | null
  status: GqlCommentStatus
  createdAt: string
  updatedAt: string
  editedAt: string | null
  deleted: boolean
  canEdit: boolean
  canDelete: boolean
  author: GqlCommentAuthor
  replies: GqlComment[]
}

export interface GqlModeratedComment {
  id: number
  content: string | null
  status: GqlCommentStatus
  createdAt: string
  editedAt: string | null
  revisionCount: number
  deleted: boolean
  author: GqlCommentAuthor
  postSlug: string
  postTitle: string
}

export interface GqlCommentRevision {
  id: number
  content: string
  status: GqlCommentStatus
  createdAt: string
  author: GqlCommentAuthor
}

/** Campos de um comentário, compartilhados por todos os documentos. */
const COMMENT_FIELDS = /* GraphQL */ `
  id
  content
  status
  createdAt
  updatedAt
  editedAt
  deleted
  canEdit
  canDelete
  author {
    id
    name
    avatar
  }
`

export const CommentsQuery = /* GraphQL */ `
  query Comments($postSlug: String!) {
    comments(postSlug: $postSlug) {
      ${COMMENT_FIELDS}
      replies {
        ${COMMENT_FIELDS}
      }
    }
  }
`

export const CreateCommentMutation = /* GraphQL */ `
  mutation CreateComment($postSlug: String!, $content: String!, $parentId: Int) {
    createComment(postSlug: $postSlug, content: $content, parentId: $parentId) {
      ${COMMENT_FIELDS}
    }
  }
`

export const UpdateCommentMutation = /* GraphQL */ `
  mutation UpdateComment($id: Int!, $content: String!) {
    updateComment(id: $id, content: $content) {
      ${COMMENT_FIELDS}
    }
  }
`

export const DeleteCommentMutation = /* GraphQL */ `
  mutation DeleteComment($id: Int!) {
    deleteComment(id: $id)
  }
`

export const ModeratedCommentsQuery = /* GraphQL */ `
  query ModeratedComments($status: CommentStatus, $editedOnly: Boolean) {
    commentsForModeration(status: $status, editedOnly: $editedOnly) {
      id
      content
      status
      createdAt
      editedAt
      revisionCount
      deleted
      postSlug
      postTitle
      author {
        id
        name
        avatar
      }
    }
  }
`

export const CommentRevisionsQuery = /* GraphQL */ `
  query CommentRevisions($commentId: Int!) {
    commentRevisions(commentId: $commentId) {
      id
      content
      status
      createdAt
      author {
        id
        name
        avatar
      }
    }
  }
`

export const ModerateCommentMutation = /* GraphQL */ `
  mutation ModerateComment($id: Int!, $status: CommentStatus!) {
    moderateComment(id: $id, status: $status) {
      id
      status
    }
  }
`

export interface CommentsResult {
  comments: GqlComment[]
}

export interface CreateCommentResult {
  createComment: GqlComment
}

export interface UpdateCommentResult {
  updateComment: GqlComment
}

export interface DeleteCommentResult {
  deleteComment: boolean
}

export interface ModeratedCommentsResult {
  commentsForModeration: GqlModeratedComment[]
}

export interface CommentRevisionsResult {
  commentRevisions: GqlCommentRevision[]
}

export interface ModerateCommentResult {
  moderateComment: { id: number, status: GqlCommentStatus } | null
}

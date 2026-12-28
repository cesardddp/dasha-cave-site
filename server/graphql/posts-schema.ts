// Schema SDL do blog. Definido em TS (e não em arquivo .graphql) para ser
// empacotado junto do build do Nitro sem depender de leitura de arquivos
// em runtime. Servido por GraphQL Yoga em server/routes/api/graphql.ts.
export const typeDefs = /* GraphQL */ `
  type Author {
    name: String!
    avatar: String
    bio: String
  }

  type Post {
    id: Int!
    slug: String!
    title: String!
    description: String!
    content: String
    image: String
    images: [String!]!
    badge: String
    type: String!
    bookSlug: String
    imagePosition: String!
    """Visibilidade do post: rascunhos só são devolvidos para administradores."""
    status: String!
    publishedAt: String!
    author: Author!
  }

  type Query {
    """
    Posts ordenados por data de publicação (mais recente primeiro).
    Os argumentos type e bookSlug filtram, respectivamente, pelo tipo do post
    e pelo livro relacionado (conteúdo extra de livro).
    Rascunhos ficam de fora, exceto para administradores autenticados.
    """
    posts(type: String, bookSlug: String): [Post!]!
    """
    Um único post pelo slug; null se não existir.
    Rascunhos só são devolvidos para administradores autenticados.
    """
    postBySlug(slug: String!): Post
    """
    Comentários de um post em árvore de no máximo dois níveis.
    Inclui os aprovados de todos + os do próprio visitante em qualquer estado.
    """
    comments(postSlug: String!): [Comment!]!
    """Fila de moderação (somente administradores)."""
    commentsForModeration(status: CommentStatus, editedOnly: Boolean): [ModeratedComment!]!
    """Histórico de edições de um comentário (somente administradores)."""
    commentRevisions(commentId: Int!): [CommentRevision!]!
  }

  """
  Autor de um comentário. O e-mail nunca é exposto: o avatar é derivado do nome
  no cliente quando a conta não tem imagem.
  """
  type CommentAuthor {
    id: Int!
    name: String!
    avatar: String
  }

  enum CommentStatus {
    pending
    approved
  }

  type Comment {
    id: Int!
    content: String
    status: CommentStatus!
    createdAt: String!
    updatedAt: String!
    editedAt: String
    deleted: Boolean!
    canEdit: Boolean!
    canDelete: Boolean!
    author: CommentAuthor!
    replies: [Comment!]!
  }

  type ModeratedComment {
    id: Int!
    content: String
    status: CommentStatus!
    createdAt: String!
    editedAt: String
    revisionCount: Int!
    deleted: Boolean!
    author: CommentAuthor!
    postSlug: String!
    postTitle: String!
  }

  """Versão anterior de um comentário, guardada a cada edição."""
  type CommentRevision {
    id: Int!
    content: String!
    status: CommentStatus!
    createdAt: String!
    author: CommentAuthor!
  }

  type Mutation {
    """Cria um comentário pendente de aprovação. Exige sessão válida."""
    createComment(postSlug: String!, content: String!, parentId: Int): Comment!
    """Edita o próprio comentário; ele volta para a fila de moderação."""
    updateComment(id: Int!, content: String!): Comment!
    """Soft delete do próprio comentário (ou de qualquer um, se administrador)."""
    deleteComment(id: Int!): Boolean!
    """Aprova ou rejeita um comentário (somente administradores)."""
    moderateComment(id: Int!, status: CommentStatus!): ModeratedComment
  }
`

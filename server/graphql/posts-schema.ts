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
  }
`

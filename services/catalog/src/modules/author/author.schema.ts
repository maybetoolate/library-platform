export const authorTypeDefs = /* GraphQL */ `
  type Author @key(fields: "id") {
    id: ID!
    name: String!
    bio: String
    birthYear: Int
    nationality: String
    books(first: Int = 20): [Book!]!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  input CreateAuthorInput {
    name: String!
    bio: String
    birthYear: Int
    "ISO 3166-1 alpha-2 country code."
    nationality: String
  }

  input UpdateAuthorInput {
    name: String
    bio: String
    birthYear: Int
    nationality: String
  }

  type AuthorEdge {
    cursor: String!
    node: Author!
  }

  type AuthorConnection {
    edges: [AuthorEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  extend type Query {
    author(id: ID!): Author
    authors(first: Int, after: String, search: String): AuthorConnection!
  }

  extend type Mutation {
    createAuthor(input: CreateAuthorInput!): Author!
    updateAuthor(id: ID!, input: UpdateAuthorInput!): Author!
  }
`;

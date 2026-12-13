export const genreTypeDefs = /* GraphQL */ `
  type Genre @key(fields: "id") {
    id: ID!
    name: String!
    slug: String!
    description: String
    books(first: Int = 20): [Book!]!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  input CreateGenreInput {
    name: String!
    "Optional custom slug; derived from the name when omitted."
    slug: String
    description: String
  }

  input UpdateGenreInput {
    name: String
    slug: String
    description: String
  }

  extend type Query {
    genre(id: ID!): Genre
    genreBySlug(slug: String!): Genre
    genres: [Genre!]!
  }

  extend type Mutation {
    createGenre(input: CreateGenreInput!): Genre!
    updateGenre(id: ID!, input: UpdateGenreInput!): Genre!
  }
`;

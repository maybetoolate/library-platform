export const publisherTypeDefs = /* GraphQL */ `
  type Publisher @key(fields: "id") {
    id: ID!
    name: String!
    website: String
    country: String
    books(first: Int = 20): [Book!]!
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  input CreatePublisherInput {
    name: String!
    website: String
    "ISO 3166-1 alpha-2 country code."
    country: String
  }

  input UpdatePublisherInput {
    name: String
    website: String
    country: String
  }

  type PublisherEdge {
    cursor: String!
    node: Publisher!
  }

  type PublisherConnection {
    edges: [PublisherEdge!]!
    pageInfo: PageInfo!
    totalCount: Int!
  }

  extend type Query {
    publisher(id: ID!): Publisher
    publishers(first: Int, after: String, search: String): PublisherConnection!
  }

  extend type Mutation {
    createPublisher(input: CreatePublisherInput!): Publisher!
    updatePublisher(id: ID!, input: UpdatePublisherInput!): Publisher!
  }
`;

/**
 * Book GraphQL SDL.
 */
export const bookTypeDefs = /* GraphQL */ `
  type Book @key(fields: "id") {
    id: ID!
    isbn13: String
    title: String!
    subtitle: String
    description: String
    language: String!
    publishedYear: Int
    pageCount: Int
    publisher: Publisher
    authors: [BookAuthor!]!
    genres: [Genre!]!
    "Asset id owned by the files service."
    coverFileId: ID
    cover: FileAsset
    createdAt: DateTime!
    updatedAt: DateTime!
  }

  extend type FileAsset @key(fields: "id") {
    id: ID! @external
  }

  type BookAuthor {
    author: Author!
    role: AuthorRole!
  }

  enum AuthorRole {
    AUTHOR
    COAUTHOR
    TRANSLATOR
    EDITOR
    ILLUSTRATOR
  }

  input BookAuthorInput {
    authorId: ID!
    role: AuthorRole = AUTHOR
  }

  input BookFilterInput {
    "Full-text search across title, subtitle and description."
    search: String
    authorId: ID
    genreId: ID
    publisherId: ID
    language: String
    publishedFrom: Int
    publishedTo: Int
  }

  input CreateBookInput {
    title: String!
    subtitle: String
    isbn13: String
    description: String
    language: String
    publishedYear: Int
    pageCount: Int
    publisherId: ID
    authors: [BookAuthorInput!]
    genreIds: [ID!]
  }

  input UpdateBookInput {
    title: String
    subtitle: String
    isbn13: String
    description: String
    language: String
    publishedYear: Int
    pageCount: Int
    publisherId: ID
    authors: [BookAuthorInput!]
    genreIds: [ID!]
  }

  type BookPageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type BookEdge {
    cursor: String!
    node: Book!
  }

  type BookConnection {
    edges: [BookEdge!]!
    pageInfo: BookPageInfo!
    totalCount: Int!
  }

  extend type Query {
    book(id: ID!): Book
    bookByIsbn(isbn13: String!): Book
    books(first: Int, after: String, filter: BookFilterInput): BookConnection!
  }

  extend type Mutation {
    createBook(input: CreateBookInput!): Book!
    updateBook(id: ID!, input: UpdateBookInput!): Book!
    deleteBook(id: ID!): Boolean!
    "Associates (or clears, with null) a file asset as the book cover."
    setBookCover(bookId: ID!, fileId: ID): Book!
  }
`;

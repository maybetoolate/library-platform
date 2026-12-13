/**
 * Files subgraph SDL.
 */
export const filesTypeDefs = /* GraphQL */ `
  enum FilePurpose {
    BOOK_COVER
    EBOOK
    AVATAR
    ATTACHMENT
  }

  enum FileStatus {
    PENDING
    READY
    DELETED
  }

  type FileAsset @key(fields: "id") {
    id: ID!
    ownerAccountId: ID!
    purpose: FilePurpose!
    status: FileStatus!
    originalName: String!
    contentType: String!
    "Verified size once uploaded; otherwise the size declared on the ticket."
    sizeBytes: Int!
    declaredSizeBytes: Int!
    uploadedAt: DateTime
    createdAt: DateTime!
    updatedAt: DateTime!
    "Short-lived presigned download URL."
    url: String!
    "Presigned download URL with an optional custom lifetime (60-3600 seconds)."
    downloadUrl(expiresInSeconds: Int): String!
  }

  type UploadTicket {
    file: FileAsset!
    "Presigned PUT URL. The client must send the same Content-Type."
    uploadUrl: String!
    expiresAt: DateTime!
    contentType: String!
  }

  type FilePageInfo {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }

  type FileEdge {
    cursor: String!
    node: FileAsset!
  }

  type FileConnection {
    edges: [FileEdge!]!
    pageInfo: FilePageInfo!
    totalCount: Int!
  }

  input RequestUploadInput {
    purpose: FilePurpose!
    fileName: String!
    contentType: String!
    sizeBytes: Int!
  }

  input FileFilterInput {
    ownerAccountId: ID
    purpose: FilePurpose
    status: FileStatus
  }

  extend type Query {
    file(id: ID!): FileAsset
    "Files owned by the authenticated account."
    myFiles(first: Int, after: String, purpose: FilePurpose): FileConnection!
    "Staff only: all file metadata."
    files(first: Int, after: String, filter: FileFilterInput): FileConnection!
  }

  extend type Mutation {
    "Creates a pending file and returns a presigned upload URL."
    requestUpload(input: RequestUploadInput!): UploadTicket!
    "Verifies the stored object and marks the file ready."
    completeUpload(fileId: ID!): FileAsset!
    "Deletes the stored object and marks the metadata as deleted."
    deleteFile(fileId: ID!): Boolean!
  }
`;

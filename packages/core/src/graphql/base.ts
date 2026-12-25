/**
 * SDL every subgraph shares.
 *
 * Federation opt-ins, the root operation types, custom scalars and the Relay
 * page-info shape are identical across subgraphs. Keeping them here means a
 * federation upgrade or a pagination change happens once, not five times.
 *
 * `PageInfo` is `@shareable`: every subgraph returns the same value type under
 * its own connection types, and composition merges it into one schema type.
 */
export const baseTypeDefs = /* GraphQL */ `
  extend schema
    @link(
      url: "https://specs.apollo.dev/federation/v2.3"
      import: ["@key", "@external", "@shareable"]
    )

  type Query
  type Mutation

  scalar DateTime
  scalar EmailAddress
  scalar JSON

  "Relay-style cursor pagination metadata."
  type PageInfo @shareable {
    hasNextPage: Boolean!
    hasPreviousPage: Boolean!
    startCursor: String
    endCursor: String
  }
`;

/**
 * Relay connection SDL for a node type.
 *
 * Every connection in the platform has the same edge/page-info shape, so it is
 * generated here next to `PageInfo` instead of being repeated in each subgraph.
 */
export function connectionTypeDefs(connectionName: string, nodeType = connectionName): string {
  return /* GraphQL */ `
    type ${connectionName}Edge {
      cursor: String!
      node: ${nodeType}!
    }

    type ${connectionName}Connection {
      edges: [${connectionName}Edge!]!
      pageInfo: PageInfo!
      totalCount: Int!
    }
  `;
}

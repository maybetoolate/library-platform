/**
 * Custom scalar implementations shared by every subgraph.
 *
 * The same resolver map must be present in each subgraph that declares the
 * scalar so that federation composition succeeds.
 */
import {
  GraphQLDateTime,
  GraphQLEmailAddress,
  GraphQLJSON,
  GraphQLURL,
  GraphQLPositiveInt,
} from 'graphql-scalars';

export const scalarResolvers = {
  DateTime: GraphQLDateTime,
  EmailAddress: GraphQLEmailAddress,
  JSON: GraphQLJSON,
  URL: GraphQLURL,
  PositiveInt: GraphQLPositiveInt,
};

/** SDL snippets for the scalars above, ready to be concatenated into a schema. */
export const scalarTypeDefs = /* GraphQL */ `
  scalar DateTime
  scalar EmailAddress
  scalar JSON
  scalar URL
`;

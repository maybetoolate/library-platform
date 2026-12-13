/**
 * Custom scalar implementations shared by every subgraph.
 *
 * The same resolver map must be present in each subgraph that declares the
 * scalar so that federation composition succeeds.
 */
import { GraphQLDateTime, GraphQLEmailAddress, GraphQLJSON } from 'graphql-scalars';

export const scalarResolvers = {
  DateTime: GraphQLDateTime,
  EmailAddress: GraphQLEmailAddress,
  JSON: GraphQLJSON,
};

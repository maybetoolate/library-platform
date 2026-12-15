/**
 * Author role conversion between the GraphQL and database enums.
 *
 * The forward map is exhaustive, and the inverse map is derived from it, so the
 * two directions cannot drift.
 */
import { enumKeys, invertEnum } from '@lib/core';
import type { AuthorRole } from '../../db/schema.js';
import type { GqlAuthorRole } from '../../generated/graphql.js';

const ROLE_TO_GRAPHQL = {
  author: 'AUTHOR',
  coauthor: 'COAUTHOR',
  translator: 'TRANSLATOR',
  editor: 'EDITOR',
  illustrator: 'ILLUSTRATOR',
} as const satisfies Record<AuthorRole, GqlAuthorRole>;

const ROLE_FROM_GRAPHQL = invertEnum(ROLE_TO_GRAPHQL) satisfies Record<GqlAuthorRole, AuthorRole>;

/** GraphQL role names, used to validate `BookAuthorInput.role`. */
export const GRAPHQL_AUTHOR_ROLES = enumKeys(ROLE_FROM_GRAPHQL);

export function toGraphqlRole(role: AuthorRole): GqlAuthorRole {
  return ROLE_TO_GRAPHQL[role];
}

export function fromGraphqlRole(role: GqlAuthorRole): AuthorRole {
  return ROLE_FROM_GRAPHQL[role];
}

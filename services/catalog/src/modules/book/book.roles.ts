/**
 * Author role conversion between the GraphQL and database enums.
 *
 * Both directions are declared as exhaustive records, so adding a role to
 * either enum fails to compile until the mapping is updated.
 */
import type { AuthorRole } from '../../db/schema.js';
import type { GqlAuthorRole } from '../../generated/graphql.js';

const ROLE_TO_GRAPHQL = {
  author: 'AUTHOR',
  coauthor: 'COAUTHOR',
  translator: 'TRANSLATOR',
  editor: 'EDITOR',
  illustrator: 'ILLUSTRATOR',
} as const satisfies Record<AuthorRole, GqlAuthorRole>;

const ROLE_FROM_GRAPHQL = {
  AUTHOR: 'author',
  COAUTHOR: 'coauthor',
  TRANSLATOR: 'translator',
  EDITOR: 'editor',
  ILLUSTRATOR: 'illustrator',
} as const satisfies Record<GqlAuthorRole, AuthorRole>;

/** GraphQL role names, used to validate `BookAuthorInput.role`. */
export const GRAPHQL_AUTHOR_ROLES = Object.keys(ROLE_FROM_GRAPHQL) as [
  GqlAuthorRole,
  ...GqlAuthorRole[],
];

export function toGraphqlRole(role: AuthorRole): GqlAuthorRole {
  return ROLE_TO_GRAPHQL[role];
}

export function fromGraphqlRole(role: GqlAuthorRole): AuthorRole {
  return ROLE_FROM_GRAPHQL[role];
}

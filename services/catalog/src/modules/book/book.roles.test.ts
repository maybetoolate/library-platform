import { describe, expect, it } from 'vitest';
import { GRAPHQL_AUTHOR_ROLES, fromGraphqlRole, toGraphqlRole } from './book.roles.js';

describe('author roles', () => {
  it('round-trips every GraphQL role', () => {
    for (const role of GRAPHQL_AUTHOR_ROLES) {
      expect(toGraphqlRole(fromGraphqlRole(role))).toBe(role);
    }
  });

  it('maps between the upper-case GraphQL and lower-case database enums', () => {
    expect(toGraphqlRole('coauthor')).toBe('COAUTHOR');
    expect(fromGraphqlRole('TRANSLATOR')).toBe('translator');
  });
});

import { describe, expect, it } from 'vitest';
import { AUTHOR_ROLES, fromGraphqlRole, toGraphqlRole } from './book.roles.js';

describe('author roles', () => {
  it('round-trips every role', () => {
    for (const role of AUTHOR_ROLES) {
      expect(fromGraphqlRole(toGraphqlRole(role))).toBe(role);
    }
  });

  it('maps between the upper-case GraphQL and lower-case database enums', () => {
    expect(toGraphqlRole('coauthor')).toBe('COAUTHOR');
    expect(fromGraphqlRole('TRANSLATOR')).toBe('translator');
  });
});

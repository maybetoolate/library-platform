import { buildSchema, parse, validate } from 'graphql';
import { describe, expect, it } from 'vitest';
import { createOperationLimitsRule, DEFAULT_OPERATION_LIMITS } from './limits.js';

const schema = buildSchema(/* GraphQL */ `
  type Query {
    book: Book
    author: Author
  }
  type Book {
    title: String
    author: Author
    sequel: Book
  }
  type Author {
    name: String
    books: [Book!]!
  }
`);

function errorsFor(query: string, limits = DEFAULT_OPERATION_LIMITS) {
  return validate(schema, parse(query), [createOperationLimitsRule(limits)]);
}

describe('operation limits', () => {
  it('accepts a reasonably shaped query', () => {
    expect(
      errorsFor(/* GraphQL */ `
        query {
          book {
            title
            author {
              name
            }
          }
        }
      `),
    ).toEqual([]);
  });

  it('rejects excessive depth', () => {
    const errors = errorsFor(
      /* GraphQL */ `
        query {
          book {
            sequel {
              sequel {
                sequel {
                  title
                }
              }
            }
          }
        }
      `,
      { maxDepth: 2, maxAliases: 10, maxRootFields: 10 },
    );
    expect(errors[0]?.message).toMatch(/too deep/);
  });

  it('rejects alias amplification through fragments', () => {
    const errors = errorsFor(
      /* GraphQL */ `
        query {
          ...ManyBooks
        }
        fragment ManyBooks on Query {
          a: book {
            title
          }
          b: book {
            title
          }
          c: book {
            title
          }
          d: book {
            title
          }
        }
      `,
      { maxDepth: 10, maxAliases: 2, maxRootFields: 10 },
    );
    expect(errors[0]?.message).toMatch(/too many aliases/);
  });

  it('rejects too many root fields', () => {
    const errors = errorsFor(
      /* GraphQL */ `
        query {
          a: book {
            title
          }
          b: book {
            title
          }
          c: book {
            title
          }
        }
      `,
      { maxDepth: 10, maxAliases: 10, maxRootFields: 2 },
    );
    expect(errors[0]?.message).toMatch(/too many root fields/);
  });
});

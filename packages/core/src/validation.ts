/**
 * Input validation helper built on Zod.
 *
 * GraphQL guarantees types, not business constraints (lengths, ranges, UUIDs,
 * formats). Resolvers validate their inputs with Zod and receive a typed value
 * or a `BAD_USER_INPUT` error containing per-field details.
 */
import { z } from 'zod';
import { Errors } from './errors.js';

/** ISO 3166-1 alpha-2 country code, normalised to upper case. */
export const countryCode = z.string().trim().length(2).toUpperCase();

export function parseInput<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  value: unknown,
): z.infer<TSchema> {
  const result = schema.safeParse(value);
  if (!result.success) {
    throw Errors.badInput('Invalid input', {
      issues: result.error.issues.map((issue) => ({
        path: issue.path.join('.'),
        message: issue.message,
      })),
    });
  }
  return result.data;
}

/**
 * Reads an exhaustive map's keys as the tuple `z.enum` expects.
 *
 * Enum maps are declared with `satisfies Record<GqlEnum, DomainValue>`, so
 * deriving the accepted names keeps input validation in lockstep with the
 * GraphQL schema instead of repeating its values as string literals.
 */
export function enumKeys<T extends Record<string, unknown>>(
  values: T,
): [keyof T & string, ...(keyof T & string)[]] {
  return Object.keys(values) as [keyof T & string, ...(keyof T & string)[]];
}

/**
 * Inverts a domain-to-GraphQL enum map.
 *
 * The forward map is declared with `satisfies Record<Domain, GqlEnum>`, so its
 * literal values are known. The inverse therefore cannot drift from it; add
 * `satisfies Record<GqlEnum, Domain>` at the call site to keep the GraphQL
 * direction exhaustive too.
 */
export function invertEnum<T extends Record<string, string>>(
  map: T,
): { [K in keyof T as T[K]]: K } {
  return Object.fromEntries(Object.entries(map).map(([domain, graphql]) => [graphql, domain])) as {
    [K in keyof T as T[K]]: K;
  };
}

/**
 * Input validation helper built on Zod.
 *
 * GraphQL guarantees types, not business constraints (lengths, ranges, UUIDs,
 * formats). Resolvers validate their inputs with Zod and receive a typed value
 * or a `BAD_USER_INPUT` error containing per-field details.
 */
import type { z } from 'zod';
import { Errors } from './errors.js';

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

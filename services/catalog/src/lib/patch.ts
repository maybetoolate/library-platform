/**
 * Update-patch helpers.
 *
 * Zod's `.partial()` distinguishes "field omitted" (`undefined`) from "field
 * explicitly cleared" (`null`). Database updates must preserve that distinction,
 * so absent fields are stripped before the patch reaches Drizzle.
 */

/** Returns only the entries whose value is not `undefined`. */
export function defined<T extends object>(values: T): Partial<T> {
  return Object.fromEntries(
    Object.entries(values).filter(([, value]) => value !== undefined),
  ) as Partial<T>;
}

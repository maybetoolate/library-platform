/**
 * Millisecond durations.
 *
 * Background intervals, cache TTLs and domain date arithmetic all work in
 * milliseconds. Naming the units keeps a `* 1_000` from being lost (or doubled)
 * in the middle of a long expression.
 */
export const SECOND_MS = 1_000;
export const MINUTE_MS = 60 * SECOND_MS;
export const HOUR_MS = 60 * MINUTE_MS;
export const DAY_MS = 24 * HOUR_MS;

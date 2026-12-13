/**
 * Small collection helpers shared by the subgraphs.
 */

/** Resolves the first row of a query, or `null` when nothing matched. */
export async function firstOrNull<TRow>(rows: PromiseLike<TRow[]>): Promise<TRow | null> {
  const [row] = await rows;
  return row ?? null;
}

/** Groups rows by a key, preserving row order within each group. */
export function groupBy<TRow, TKey, TValue>(
  rows: TRow[],
  key: (row: TRow) => TKey,
  value: (row: TRow) => TValue,
): Map<TKey, TValue[]> {
  const groups = new Map<TKey, TValue[]>();
  for (const row of rows) {
    const groupKey = key(row);
    const group = groups.get(groupKey);
    if (group) group.push(value(row));
    else groups.set(groupKey, [value(row)]);
  }
  return groups;
}

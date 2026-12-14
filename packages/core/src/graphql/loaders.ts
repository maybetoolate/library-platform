/**
 * DataLoader factories shared by the subgraphs.
 *
 * Loaders batch and cache per request. DataLoader already batches unique keys,
 * so the factories deliberately do not de-duplicate their input.
 */
import DataLoader from 'dataloader';

/** Batches a by-id lookup into a loader keyed by row id. */
export function createByIdLoader<TRow extends { id: string }>(
  load: (ids: string[]) => Promise<TRow[]>,
): DataLoader<string, TRow | null> {
  return new DataLoader(async (ids) => {
    const rows = await load([...ids]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => byId.get(id) ?? null);
  });
}

/** Batches a grouped lookup into a loader that always returns an array. */
export function createGroupedLoader<TRow>(
  load: (ids: string[]) => Promise<Map<string, TRow[]>>,
): DataLoader<string, TRow[]> {
  return new DataLoader(async (ids) => {
    const groups = await load([...ids]);
    return ids.map((id) => groups.get(id) ?? []);
  });
}

/**
 * Batches a lookup that returns a map, creating a fallback for missing keys.
 *
 * Used for aggregate projections (copy counts, member entitlements) where the
 * database legitimately has no row yet and callers expect zeroed values.
 */
export function createMapLoader<TValue>(
  load: (ids: string[]) => Promise<Map<string, TValue>>,
  fallback: () => TValue,
): DataLoader<string, TValue> {
  return new DataLoader(async (ids) => {
    const values = await load([...ids]);
    return ids.map((id) => values.get(id) ?? fallback());
  });
}

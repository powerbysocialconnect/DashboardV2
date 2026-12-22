/**
 * In-memory stale-while-revalidate cache for stall dashboard endpoints.
 * Keyed strictly by `${stallId}::${endpoint}` so one stall never shows another stall's data.
 * Cleared on sign-out, site switch, admin edit mode changes, and after saves via reload().
 */

const cache = new Map<string, unknown>();
const keyVersions = new Map<string, number>();
let globalVersion = 0;

export function stallDataCacheKey(stallId: string, endpoint: string): string {
  return `${stallId}::${endpoint}`;
}

export function getCachedStallData<T>(stallId: string, endpoint: string): T | undefined {
  if (!stallId || !endpoint) return undefined;
  return cache.get(stallDataCacheKey(stallId, endpoint)) as T | undefined;
}

/**
 * Resolve initial state for useStallData.
 * Forms and editors stay on fresh loads (cache = false) so stale cached data
 * never seeds useDraft or overwrites newer edits; only read-only views opt in.
 */
export function resolveInitialStallData<T>(
  stallId: string,
  endpoint: string,
  cacheEnabled: boolean
): T | null {
  if (!cacheEnabled) return null;
  return getCachedStallData<T>(stallId, endpoint) ?? null;
}

/** Monotonic version for a key; changes whenever that key or the whole cache is invalidated. */
export function getStallDataCacheVersion(stallId: string, endpoint: string): number {
  const key = stallDataCacheKey(stallId, endpoint);
  return globalVersion + (keyVersions.get(key) ?? 0);
}

/** Store a reply only if the key was not invalidated after the request began. */
export function setCachedStallData<T>(
  stallId: string,
  endpoint: string,
  data: T,
  startedAtVersion?: number
): boolean {
  if (!stallId || !endpoint) return false;
  if (
    startedAtVersion !== undefined &&
    startedAtVersion !== getStallDataCacheVersion(stallId, endpoint)
  ) {
    return false;
  }
  cache.set(stallDataCacheKey(stallId, endpoint), data);
  return true;
}

/** Invalidate one key, all keys for one stall, or the entire cache (sign-out / site switch). */
export function invalidateStallDataCache(stallId?: string, endpoint?: string): void {
  if (!stallId) {
    cache.clear();
    keyVersions.clear();
    globalVersion += 1;
    return;
  }
  if (endpoint) {
    const key = stallDataCacheKey(stallId, endpoint);
    cache.delete(key);
    keyVersions.set(key, (keyVersions.get(key) ?? 0) + 1);
    return;
  }
  const prefix = `${stallId}::`;
  for (const key of [...cache.keys()]) {
    if (key.startsWith(prefix)) {
      cache.delete(key);
      keyVersions.set(key, (keyVersions.get(key) ?? 0) + 1);
    }
  }
}

/** Test-only helper to inspect cache size. */
export function stallDataCacheSize(): number {
  return cache.size;
}

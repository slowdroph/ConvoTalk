export interface CacheEntry<T> {
    data: T;
    updatedAt: number;
}

const entries = new Map<string, CacheEntry<unknown>>();
const inFlight = new Map<string, Promise<unknown>>();
let cacheEpoch = 0;

function fullKey(scope: string, key: string): string {
    return `${scope}\u0000${key}`;
}

export function getCacheEntry<T>(
    scope: string,
    key: string,
): CacheEntry<T> | undefined {
    return entries.get(fullKey(scope, key)) as CacheEntry<T> | undefined;
}

export function setCacheEntry<T>(
    scope: string,
    key: string,
    data: T,
    updatedAt = Date.now(),
): CacheEntry<T> {
    const entry = { data, updatedAt };
    entries.set(fullKey(scope, key), entry);
    return entry;
}

export function updateCacheEntry<T>(
    scope: string,
    key: string,
    updater: (current: T) => T,
): CacheEntry<T> | undefined {
    const entry = getCacheEntry<T>(scope, key);
    if (!entry) return undefined;
    return setCacheEntry(scope, key, updater(entry.data));
}

export function removeCacheEntry(scope: string, key: string): void {
    const full = fullKey(scope, key);
    entries.delete(full);
    inFlight.delete(full);
}

export function isCacheStale(
    entry: CacheEntry<unknown>,
    maxAgeMs: number,
    now = Date.now(),
): boolean {
    return now - entry.updatedAt > maxAgeMs;
}

export function getCacheEpoch(): number {
    return cacheEpoch;
}

export function clearAllCache(): void {
    cacheEpoch += 1;
    entries.clear();
    inFlight.clear();
}

export function runCachedRequest<T>(
    scope: string,
    key: string,
    request: () => Promise<T>,
): Promise<T> {
    const full = fullKey(scope, key);
    const existing = inFlight.get(full);
    if (existing) return existing as Promise<T>;
    const epoch = cacheEpoch;
    const promise = request()
        .then((data) => {
            if (epoch === cacheEpoch) {
                setCacheEntry(scope, key, data);
            }
            return data;
        })
        .finally(() => {
            if (inFlight.get(full) === promise) inFlight.delete(full);
        });
    inFlight.set(full, promise);
    return promise;
}

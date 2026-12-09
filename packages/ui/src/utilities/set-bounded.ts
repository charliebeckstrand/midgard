/**
 * Stores `value` under `key` in `cache`, and removes the oldest entry when the
 * cache holds `limit` entries. It is the one step of each memo in the package
 * that removes its oldest entry when it is full.
 *
 * @remarks
 * The order is the order of insertion, not of use. A read does not move its
 * entry, so an entry that many reads hit still goes when it is the oldest. A
 * write to a key that the cache holds replaces the value in its place and
 * removes no entry.
 *
 * @param cache - The backing map. A `Map` keeps the order of insertion.
 * @param key - The key of the value.
 * @param value - The value to store.
 * @param limit - The most entries that the cache holds.
 * @internal
 */
export function setBounded<K, V>(cache: Map<K, V>, key: K, value: V, limit: number): void {
	if (!cache.has(key) && cache.size >= limit) {
		cache.delete(cache.keys().next().value as K)
	}

	cache.set(key, value)
}

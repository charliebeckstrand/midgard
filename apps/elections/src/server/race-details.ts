/**
 * Read the detail of each race, in input order even when two calls have the
 * same time. Workers share the iterator, so each takes the next race as soon
 * as it finishes one. A cancelled request starts no more reads.
 */
export async function raceDetails<Entry, T>(
	entries: readonly Entry[],
	read: (entry: Entry) => Promise<T>,
	{ signal, concurrency = 8 }: { signal?: AbortSignal; concurrency?: number },
): Promise<T[]> {
	const remaining = entries.entries()
	const results: T[] = []
	let failed = false

	async function worker() {
		for (const [index, entry] of remaining) {
			if (failed) return

			signal?.throwIfAborted()

			try {
				results[index] = await read(entry)
			} catch (error) {
				failed = true

				throw error
			}
		}
	}

	await Promise.all(Array.from({ length: Math.min(entries.length, concurrency) }, worker))

	// The last reads can finish after cancellation with no next entry to check.
	signal?.throwIfAborted()

	return results
}

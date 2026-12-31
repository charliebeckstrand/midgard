/**
 * Read the detail of each race, in input order even when two calls have the
 * same time. Workers share the iterator, so each takes the next race as soon
 * as it finishes one. A cancelled request starts no more reads.
 * When shouldStop returns true, workers keep that result and finish
 * the active reads. They start no more reads.
 */
export async function raceDetails<Entry, T>(
	entries: readonly Entry[],
	read: (entry: Entry) => Promise<T>,
	{
		signal,
		concurrency = 8,
		shouldStop,
	}: {
		signal?: AbortSignal
		concurrency?: number
		shouldStop?: (result: T) => boolean
	},
): Promise<T[]> {
	const remaining = entries.entries()
	const results: T[] = []
	let stopped = false

	async function worker() {
		for (const [index, entry] of remaining) {
			if (stopped) return

			signal?.throwIfAborted()

			try {
				const result = await read(entry)

				results[index] = result

				if (shouldStop?.(result)) stopped = true
			} catch (error) {
				stopped = true

				throw error
			}
		}
	}

	await Promise.all(Array.from({ length: Math.min(entries.length, concurrency) }, worker))

	// The last reads can finish after cancellation with no next entry to check.
	signal?.throwIfAborted()

	return results
}

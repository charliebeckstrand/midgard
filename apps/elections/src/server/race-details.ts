import type { RaceEntry } from '../utilities/results'

/** The most races one call list or county map reads at a time. */
const CONCURRENCY = 8

/**
 * Read the detail of each race, in input order even when two calls have the
 * same time. Workers share the iterator, so each takes the next race as soon
 * as it finishes one. A cancelled request starts no more reads.
 */
export async function raceDetails<T>(
	entries: readonly RaceEntry[],
	read: (entry: RaceEntry) => Promise<T>,
	signal?: AbortSignal,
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

	await Promise.all(Array.from({ length: Math.min(entries.length, CONCURRENCY) }, worker))

	return results
}

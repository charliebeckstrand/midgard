/** A read that keeps its answers. */
export type Remembered<T> = {
	(key: string, mode?: 'refresh'): Promise<T>
	forget: () => void
}

/**
 * Gives a read that keeps each answer for `span` milliseconds, by its key. The
 * readers of one key at the same time wait for one read. A refresh replaces a
 * completed answer but joins a read in progress. A failed read does not stay.
 * `forget` drops each answer, also that of a read that did not end.
 */
export function remember<T>(span: number, read: (key: string) => Promise<T>): Remembered<T> {
	const held = new Map<string, { since: number; answer: Promise<T>; pending: boolean }>()

	const get = (key: string, mode?: 'refresh') => {
		for (const [old, { since }] of held) {
			if (Date.now() - since >= span) held.delete(old)
		}

		const found = held.get(key)

		if (found && (mode !== 'refresh' || found.pending)) return found.answer

		const answer = read(key)

		const entry = { since: Date.now(), answer, pending: true }

		held.set(key, entry)

		answer.then(
			() => {
				entry.pending = false
			},
			() => {
				// A newer read can have the key after `forget`.
				if (held.get(key) === entry) held.delete(key)
			},
		)

		return answer
	}

	return Object.assign(get, { forget: () => held.clear() })
}

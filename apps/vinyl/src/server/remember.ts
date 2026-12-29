/** A read that keeps its answers. */
export type Remembered<T> = {
	(key: string): Promise<T>
	forget: () => void
}

/**
 * Gives a read that keeps each answer for `span` milliseconds, by its key. The
 * readers of one key at the same time wait for one read. A read that fails does
 * not stay. `forget` drops each answer, also that of a read that did not end.
 */
export function remember<T>(span: number, read: (key: string) => Promise<T>): Remembered<T> {
	const held = new Map<string, { since: number; answer: Promise<T> }>()

	const get = (key: string) => {
		for (const [old, { since }] of held) {
			if (Date.now() - since >= span) held.delete(old)
		}

		const found = held.get(key)

		if (found) return found.answer

		const answer = read(key)

		const entry = { since: Date.now(), answer }

		held.set(key, entry)

		answer.catch(() => {
			// A newer read can have the key after `forget`.
			if (held.get(key) === entry) held.delete(key)
		})

		return answer
	}

	return Object.assign(get, { forget: () => held.clear() })
}

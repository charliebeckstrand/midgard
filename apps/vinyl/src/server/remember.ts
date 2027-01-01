/** A read that keeps its answers. */
export type Remembered<T> = {
	(key: string, mode?: 'refresh'): Promise<T>
	forget: () => void
}

/**
 * Readers of one key share a read until it ends, even after `span` milliseconds.
 * The answer expires `span` milliseconds after the start of the read.
 * A refresh replaces a completed answer. A failed read does not stay.
 * `forget` drops each answer, also that of a read that did not end.
 */
export function remember<T>(span: number, read: (key: string) => Promise<T>): Remembered<T> {
	const held = new Map<string, { since: number; answer: Promise<T>; pending: boolean }>()

	const get = (key: string, mode?: 'refresh') => {
		for (const [old, { since, pending }] of held) {
			if (!pending && Date.now() - since >= span) held.delete(old)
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

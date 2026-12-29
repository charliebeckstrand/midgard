/**
 * Gives a read that keeps each answer for `span` milliseconds, by its key. The
 * readers of one key at the same time wait for one read. A read that fails does
 * not stay.
 */
export function remember<T>(
	span: number,
	read: (key: string) => Promise<T>,
): (key: string) => Promise<T> {
	const held = new Map<string, { since: number; answer: Promise<T> }>()

	return (key) => {
		for (const [old, { since }] of held) {
			if (Date.now() - since >= span) held.delete(old)
		}

		const found = held.get(key)

		if (found) return found.answer

		const answer = read(key)

		held.set(key, { since: Date.now(), answer })

		answer.catch(() => held.delete(key))

		return answer
	}
}

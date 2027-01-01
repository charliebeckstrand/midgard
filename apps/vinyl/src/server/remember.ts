/** A read that keeps its answers. */
export type Remembered<T> = {
	(key: string, mode?: 'refresh', signal?: AbortSignal): Promise<T>
	forget: () => void
}

type Entry<T> = {
	since: number
	answer: Promise<T>
	pending?: { controller: AbortController; readers: number }
}

/**
 * Readers of one key share a read until it ends, even after `span` milliseconds.
 * Only the last reader to leave can stop the read.
 * The answer expires `span` milliseconds after the start of the read.
 * A refresh replaces a completed answer. A failed read does not stay.
 * `forget` drops each answer, also that of a read that did not end.
 */
export function remember<T>(
	span: number,
	read: (key: string, signal: AbortSignal) => Promise<T>,
): Remembered<T> {
	const held = new Map<string, Entry<T>>()

	function drop(key: string, entry: Entry<T>) {
		// A newer read can have the key after cancellation or `forget`.
		if (held.get(key) === entry) held.delete(key)

		entry.pending?.controller.abort()
	}

	function start(key: string): Entry<T> {
		const controller = new AbortController()

		const answer = read(key, controller.signal)

		const entry: Entry<T> = { since: Date.now(), answer, pending: { controller, readers: 0 } }

		held.set(key, entry)

		answer.then(
			() => {
				entry.pending = undefined
			},
			() => {
				// One request of a search can fail while the other still waits.
				drop(key, entry)
			},
		)

		return entry
	}

	function find(key: string, mode?: 'refresh'): Entry<T> {
		const now = Date.now()

		for (const [old, { since, pending }] of held) {
			if (!pending && now - since >= span) held.delete(old)
		}

		const found = held.get(key)

		return found && (mode !== 'refresh' || found.pending) ? found : start(key)
	}

	const get = (key: string, mode?: 'refresh', signal?: AbortSignal) => {
		if (signal?.aborted) return Promise.reject(signal.reason)

		const entry = find(key, mode)

		const { pending, answer } = entry

		if (!pending) return answer

		pending.readers += 1

		if (!signal) return answer

		return new Promise<T>((resolve, reject) => {
			const cancel = () => {
				reject(signal.reason)

				pending.readers -= 1

				if (pending.readers === 0 && entry.pending) drop(key, entry)
			}

			signal.addEventListener('abort', cancel, { once: true })

			answer.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel))
		})
	}

	return Object.assign(get, { forget: () => held.clear() })
}

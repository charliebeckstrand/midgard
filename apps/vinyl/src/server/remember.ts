/** A read that keeps its answers. */
export type Remembered<T, K = string> = {
	(key: K, mode?: 'refresh', signal?: AbortSignal): Promise<T>
	forget: (key: K) => void
}

/** One read of a key, with its readers and the way to stop it. */
type Read<T> = {
	since: number
	answer: Promise<T>
	controller: AbortController
	readers: number
}

/**
 * Readers of one key share a read until it ends, even after `span` milliseconds.
 * Only the last reader to leave can stop the read.
 * The answer expires `span` milliseconds after the start of the read.
 *
 * A refresh starts a new read, or joins the one that runs. Until it ends, a
 * reader without `refresh` gets the last answer. That answer also stays when the
 * refresh fails or its last reader leaves. `forget` drops the answer of a key, also that of a read that did not end.
 *
 * `name` gives the text that tells two keys apart. A key can thus also hold
 * what its read needs, such as the account that asks.
 */
export function remember<T, K = string>(
	span: number,
	read: (key: K, signal: AbortSignal) => Promise<T>,
	name: (key: K) => string = String,
): Remembered<T, K> {
	/** The last answer of each key. */
	const held = new Map<string, Read<T>>()

	/** The read of each key that did not end. */
	const running = new Map<string, Read<T>>()

	/** Ends a read, and tells if it was still that of its key. A newer one can have the key after `forget` or a stop. */
	function end(key: string, one: Read<T>): boolean {
		return running.get(key) === one && running.delete(key)
	}

	function stop(key: string, one: Read<T>) {
		end(key, one)

		one.controller.abort()
	}

	function start(asked: K): Read<T> {
		const key = name(asked)

		const controller = new AbortController()

		const one = {
			since: Date.now(),
			answer: read(asked, controller.signal),
			controller,
			readers: 0,
		}

		running.set(key, one)

		one.answer.then(
			() => {
				if (end(key, one)) held.set(key, one)
			},
			// One request of a search can fail while the other still waits.
			() => stop(key, one),
		)

		return one
	}

	const get = (asked: K, mode?: 'refresh', signal?: AbortSignal) => {
		if (signal?.aborted) return Promise.reject(signal.reason)

		const key = name(asked)

		const now = Date.now()

		for (const [old, { since }] of held) {
			if (now - since >= span) held.delete(old)
		}

		const last = mode === 'refresh' ? undefined : held.get(key)

		if (last) return last.answer

		const one = running.get(key) ?? start(asked)

		one.readers += 1

		if (!signal) return one.answer

		return new Promise<T>((resolve, reject) => {
			const cancel = () => {
				reject(signal.reason)

				one.readers -= 1

				if (one.readers === 0) stop(key, one)
			}

			signal.addEventListener('abort', cancel, { once: true })

			one.answer.then(resolve, reject).finally(() => signal.removeEventListener('abort', cancel))
		})
	}

	const forget = (asked: K) => {
		held.delete(name(asked))

		running.delete(name(asked))
	}

	return Object.assign(get, { forget })
}

/** A read that keeps its answers. */
export type Remembered<T> = {
	(key: string, mode?: 'refresh', signal?: AbortSignal): Promise<T>
	forget: () => void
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
 * refresh fails or its last reader leaves. `forget` drops each answer, also that of a read that did not end.
 */
export function remember<T>(
	span: number,
	read: (key: string, signal: AbortSignal) => Promise<T>,
): Remembered<T> {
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

	function start(key: string): Read<T> {
		const controller = new AbortController()

		const one = {
			since: Date.now(),
			answer: read(key, controller.signal),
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

	const get = (key: string, mode?: 'refresh', signal?: AbortSignal) => {
		if (signal?.aborted) return Promise.reject(signal.reason)

		const now = Date.now()

		for (const [old, { since }] of held) {
			if (now - since >= span) held.delete(old)
		}

		const last = mode === 'refresh' ? undefined : held.get(key)

		if (last) return last.answer

		const one = running.get(key) ?? start(key)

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

	const forget = () => {
		held.clear()

		running.clear()
	}

	return Object.assign(get, { forget })
}

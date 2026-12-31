import type { act } from 'react'

// Each worker has one React queue. Observe only the scopes that the caller
// awaits. An extra call to React's thenable would flush the queue twice.
const pending = new Set<Promise<unknown>>()

/** Subscribe at once. A second microtask makes React report a missing await. */
export async function track<T>(scope: PromiseLike<T>): Promise<T> {
	const result = new Promise<T>((resolve, reject) => scope.then(resolve, reject))

	pending.add(result)

	try {
		return await result
	} finally {
		pending.delete(result)
	}
}

/** Keeps an awaited scope until React has committed its updates. */
export function watchAct(run: typeof act) {
	return function watched<T>(callback: () => T | Promise<T>): PromiseLike<T> {
		const scope = run<T>(callback)

		return {
			// biome-ignore lint/suspicious/noThenProperty: React returns a thenable. Only the caller can start its flush.
			then(resolve, reject) {
				return track(scope).then(resolve, reject)
			},
		}
	}
}

/** Waits for the active scopes. Their callers receive the errors. */
export async function settleAct(): Promise<void> {
	while (pending.size) await Promise.allSettled(pending)
}

import { act } from '@testing-library/react'

// React has one act queue per worker. An async scope that outlives its test
// must close before cleanup opens another scope on that queue.
const pending = new Set<Promise<unknown>>()

/** Runs a scan or an import wait in act and keeps its promise for cleanup. */
export async function trackedAct<T>(run: () => Promise<T>): Promise<T> {
	const result = Promise.resolve(act(run))

	pending.add(result)

	try {
		return await result
	} finally {
		pending.delete(result)
	}
}

/** Waits for the active scopes. Their callers receive the errors. */
export async function settleAct(): Promise<void> {
	await Promise.allSettled(pending)
}

import { useSyncExternalStore } from 'react'

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
	listeners.add(listener)

	return () => void listeners.delete(listener)
}

const replaceState = window.history.replaceState.bind(window.history)

// Next patches `replaceState` in the same way, so that `useSearchParams` follows it.
window.history.replaceState = (...args) => {
	replaceState(...args)

	for (const listener of listeners) listener()
}

/** The `useSearchParams` of Next for a test in jsdom. It follows `replaceState`. */
export function useSearchParams(): URLSearchParams {
	return new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search))
}

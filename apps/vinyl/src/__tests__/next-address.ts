import { useSyncExternalStore } from 'react'

/**
 * The parts of `next/navigation` that the page uses. Next reads the address
 * again on each step of the History API, so this one renders again on one:
 * `vi.mock('next/navigation', () => import('../next-address'))`.
 */
const listeners = new Set<() => void>()

const push = window.history.pushState.bind(window.history)

function renderAgain() {
	for (const listener of listeners) listener()
}

window.history.pushState = (...step) => {
	push(...step)

	renderAgain()
}

window.addEventListener('popstate', renderAgain)

function subscribe(listener: () => void) {
	listeners.add(listener)

	return () => listeners.delete(listener)
}

export function useSearchParams() {
	return new URLSearchParams(useSyncExternalStore(subscribe, () => window.location.search))
}

export function usePathname() {
	return useSyncExternalStore(subscribe, () => window.location.pathname)
}

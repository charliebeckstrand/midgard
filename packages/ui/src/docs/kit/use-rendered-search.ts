import { useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'
import { noopSubscribe } from '../../utilities/noop.ts'
import { PICKS_CLASS } from './picks-marks.ts'

/** Tells if the markup of the page has the picks of its address. A server renders the address that it gets. */
function hasPicks(): boolean {
	return typeof document === 'undefined' || document.documentElement.classList.contains(PICKS_CLASS)
}

/**
 * The search of the address that the markup can show. The hydration render
 * agrees with the server: it gives the search only when the docs server
 * rendered the page with it, and else an empty string. Each later render gives
 * the search of the window. A pick replaces that search with no navigation, so
 * the router keeps an old one (`example/example-playground-search.ts`).
 */
export function useRenderedSearch(): string {
	const { search } = useLocation()

	return useSyncExternalStore(
		noopSubscribe,
		() => window.location.search,
		() => (hasPicks() ? search : ''),
	)
}

import { useEffect } from 'react'

/** Sets the browser to load the page again at the top. */
function startAtTop() {
	history.scrollRestoration = 'manual'
}

/** Sets the browser to keep the scroll of the entry that a navigation in the app leaves. */
function keepScroll({ navigationType }: NavigateEvent) {
	// The router does a `replace` when it hydrates, and it leaves no entry.
	if (navigationType !== 'replace') history.scrollRestoration = 'auto'
}

/**
 * Starts the page at the top each time that it loads again. WebKit and Firefox
 * can restore the scroll after the first paint, and the reader then sees the
 * page jump. Back in the app keeps the scroll.
 *
 * @remarks A `scrollTo` at `pagehide` is not sufficient, because WebKit can
 * restore the scroll from before it. With no Navigation API, the hook does
 * nothing, because Back in the app would then lose the scroll.
 */
export function useScrollToTop() {
	useEffect(() => {
		// @fallback navigation until floor
		if (!('navigation' in window)) return

		const { navigation } = window

		window.addEventListener('pagehide', startAtTop)

		navigation.addEventListener('navigate', keepScroll)

		return () => {
			window.removeEventListener('pagehide', startAtTop)

			navigation.removeEventListener('navigate', keepScroll)
		}
	}, [])
}

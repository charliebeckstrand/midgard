import { useEffect } from 'react'

/**
 * Starts each reload of the page at the top, in a browser with the Navigation
 * API. On a reload, WebKit restores the scroll only when the load is complete,
 * and Firefox can do so after the first paint. The reader then sees the top of
 * the page first, and a jump. The server does not know the scroll, so the first
 * paint cannot have it.
 *
 * The hook turns off the restoration of the browser when the reader leaves
 * the document. A navigation in the app turns it on again before the entry
 * changes, because Back needs it, and an entry that the router adds takes the
 * setting of the entry before it. A `replace` stays on the entry, and the router
 * does one when it hydrates, so it changes nothing.
 *
 * @remarks A browser with no Navigation API keeps its own restoration, because
 * nothing there tells the hook of a navigation in time. Back from another
 * document keeps the scroll when the browser shows the page from its
 * back-forward cache. When it loads the page again, the page can start at the top.
 */
export function useReloadAtTop() {
	useEffect(() => {
		// @fallback navigation until floor
		if (!('navigation' in window)) return

		const controller = new AbortController()

		const { signal } = controller

		window.addEventListener(
			'pagehide',
			() => {
				history.scrollRestoration = 'manual'
			},
			{ signal },
		)

		window.navigation.addEventListener(
			'navigate',
			({ navigationType }) => {
				if (navigationType !== 'replace') history.scrollRestoration = 'auto'
			},
			{ signal },
		)

		return () => controller.abort()
	}, [])
}

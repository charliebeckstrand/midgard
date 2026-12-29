import { useEffect } from 'react'

/** The events of a press, which come before each navigation in the app. */
const PRESSES = ['pointerdown', 'keydown'] as const

/** Gives the scroll of the page back to the browser. */
function restoreByBrowser() {
	history.scrollRestoration = 'auto'
}

/**
 * Starts each reload of the page at the top. On a reload, WebKit restores the
 * scroll only some time after the `load` event, and Firefox can do so after the
 * first paint. The reader then sees the top of the page first, and a jump.
 * The server does not know the scroll, so the first paint cannot have it.
 *
 * The hook turns off the restoration of the browser when the reader leaves
 * the page. The first press after the `load` event turns it on again, because
 * Back in the app needs it, and an entry that the router adds takes the setting
 * of the entry before it. Each navigation in the app starts with a press.
 *
 * @remarks Back from another document keeps the scroll when the browser shows
 * the page from its back-forward cache. When it loads the page again, the page
 * can start at the top.
 */
export function useReloadAtTop() {
	useEffect(() => {
		const controller = new AbortController()

		const { signal } = controller

		const awaitPress = () => {
			for (const press of PRESSES) {
				window.addEventListener(press, restoreByBrowser, { capture: true, once: true, signal })
			}
		}

		if (document.readyState === 'complete') awaitPress()
		else window.addEventListener('load', awaitPress, { once: true, signal })

		window.addEventListener(
			'pagehide',
			() => {
				history.scrollRestoration = 'manual'
			},
			{ signal },
		)

		// The back-forward cache shows the page again with the setting of `pagehide`.
		window.addEventListener(
			'pageshow',
			(event) => {
				if (event.persisted) restoreByBrowser()
			},
			{ signal },
		)

		return () => controller.abort()
	}, [])
}

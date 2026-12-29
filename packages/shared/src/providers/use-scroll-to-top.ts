import { useEffect } from 'react'

/**
 * Scrolls the page to the top when the reader leaves it, so the browser keeps
 * the top as its scroll. WebKit and Firefox can restore the scroll of a page
 * after the first paint, and the reader then sees the page jump. With this
 * hook, the page starts at the top and stays there.
 *
 * A page that goes into the back-forward cache keeps its scroll, because the
 * browser shows it again as it was. A navigation in the app does not leave the
 * page, so Back there also keeps the scroll.
 */
export function useScrollToTop() {
	useEffect(() => {
		const scrollToTop = ({ persisted }: PageTransitionEvent) => {
			if (!persisted) window.scrollTo(0, 0)
		}

		window.addEventListener('pagehide', scrollToTop)

		return () => window.removeEventListener('pagehide', scrollToTop)
	}, [])
}

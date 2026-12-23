import { useEffect, useState } from 'react'

/**
 * Keeps a form disabled from a successful step until the page goes away.
 * Returns `leaving` and `leave`, which sets `leaving` and then runs the
 * navigation that it gets.
 *
 * @internal
 * @remarks
 * A request can resolve before the navigation that follows it paints. Without
 * this latch, the form comes back for that gap, and the user sees it blink.
 *
 * The latch clears when the page goes away. With Cache Components, Next keeps
 * the page that a navigation leaves, and hides it, which runs the cleanup of
 * its effects. Thus a return to the page shows a form that works. A page that
 * the browser restores from the back-forward cache runs no cleanup, so its
 * `pageshow` event clears the latch.
 */
export function useLeaving(): [leaving: boolean, leave: (go: () => void) => void] {
	const [leaving, setLeaving] = useState(false)

	useEffect(() => {
		function onPageShow(event: PageTransitionEvent) {
			if (event.persisted) setLeaving(false)
		}

		window.addEventListener('pageshow', onPageShow)

		return () => {
			window.removeEventListener('pageshow', onPageShow)

			setLeaving(false)
		}
	}, [])

	function leave(go: () => void) {
		setLeaving(true)

		go()
	}

	return [leaving, leave]
}

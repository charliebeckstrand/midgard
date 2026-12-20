import type { MouseEvent } from 'react'
import { use, useState } from 'react'
import { UNSAFE_NavigationContext } from 'react-router'
import { composeEventHandlers } from 'ui/core'
import { useTimeout } from 'ui/hooks'
import type { LinkProps } from 'ui/primitives/link'
import { hasBrowserModifier } from '../../utilities/modifier-keys.ts'
import { isPrimaryPress } from '../../utilities/primary-press.ts'
import { keepDebug } from '../debug/debug.ts'
import { useShellNavigate, useShellOpen } from './context.ts'
import { PagePreload } from './page-preload.tsx'

/**
 * The time in ms that the reader points at a link or focuses it before the
 * link loads the code of its page. It is the delay of the `prefetch="intent"`
 * of the `Link` of React Router. A press has no delay.
 */
const PREFETCH_DELAY = 100

/** A click that the browser handles itself: a click with a modifier key, another button, or another target. */
function isNativeClick(event: MouseEvent<HTMLAnchorElement>, target: string | undefined) {
	return (
		!isPrimaryPress(event) ||
		(target !== undefined && target !== '_self') ||
		hasBrowserModifier(event) ||
		event.shiftKey
	)
}

/**
 * The link of ui in the docs. A click on a path of the site goes through the
 * router, so a page switch keeps the shell. The link loads the code of its
 * page when the reader points at it or focuses it for {@link PREFETCH_DELAY},
 * as the `prefetch="intent"` of `Link` does.
 *
 * A press also loads the code, at once. A touch screen gives no hover, and the
 * focus and the click come only when the finger lifts. Thus the code of the
 * page loads during the tap, and the click does not wait for the network. A
 * press that becomes a scroll removes the preload, as a hover that ends does.
 * A preload that fails does nothing (`use-page-code.ts`).
 *
 * A click on a page loads the route modules of the page before the router goes
 * to it. When a module fails to load, the click loads the document of the page
 * (`usePageOpen`).
 *
 * A hash alone, such as `#disabled`, also goes through the router, to an
 * element of the current page.
 *
 * The `Link` of React Router reads the location and the route, so each item
 * of the sidebar renders again on each change of the router state, and a
 * navigation then spends a long time on those renders at 4x CPU.
 * This link reads only the `navigate` and the open of the shell and the
 * basename of the router, which do not change on a navigation. It reads the location at the
 * click.
 *
 * The `href` of a page does not hold the basename of the docs build
 * (`plugin/target.ts`), as with the `to` of `Link`. The `navigate` of the router
 * adds the basename. The anchor and the prefetch do not use `navigate`, so the
 * link adds the basename for them. Thus a new tab and a copied link stay in the
 * docs, and the prefetch finds the route of the page.
 *
 * While the address holds `?debug`, a click keeps the flag on the next page.
 */
export function RouterLink({
	href,
	target,
	onClick,
	onMouseEnter,
	onMouseLeave,
	onFocus,
	onBlur,
	onPointerDown,
	onPointerCancel,
	...props
}: LinkProps) {
	const navigate = useShellNavigate()

	const open = useShellOpen()

	const { basename } = use(UNSAFE_NavigationContext)

	const [prefetch, setPrefetch] = useState(false)

	const timeout = useTimeout()

	// A path that starts with one slash is a page of the site. A URL, or a path
	// that starts with two slashes, goes to another host.
	const isPage = href.startsWith('/') && !href.startsWith('//')

	// A hash alone names an element of this page. It goes through the router, so
	// each click gives a new location, also a click on the hash that the page
	// has already, for which the browser fires no event. The shell then scrolls
	// to the element, and the API table opens a closed entry again.
	const internal = isPage || href.startsWith('#')

	// The URL of the link in the browser, with the basename for a page.
	const url = isPage ? `${basename.replace(/\/+$/, '')}${href}` : href

	// Only a page has code to load. A second hover or focus does not start the
	// delay again.
	const start = () => {
		if (isPage && !timeout.pending()) timeout.set(() => setPrefetch(true), PREFETCH_DELAY)
	}

	// A press comes just before a click, so it does not wait for the delay.
	const press = () => {
		if (!isPage) return

		timeout.clear()

		setPrefetch(true)
	}

	const cancel = () => {
		timeout.clear()

		setPrefetch(false)
	}

	return (
		<>
			<a
				href={url}
				target={target}
				{...props}
				onClick={composeEventHandlers(onClick, (event) => {
					if (!internal || isNativeClick(event, target)) return

					event.preventDefault()

					// A click on the link of the current page replaces the entry, so the
					// back button does not stay on the same page. The hash of the address
					// counts only when the link has a hash. Thus a page link replaces the
					// entry also while the address names an element of the page.
					const { pathname, search, hash } = window.location

					const addressHash = href.includes('#') ? hash : ''

					const current = href.startsWith('#') ? hash : pathname + search + addressHash

					// A hash alone keeps the search of the address, as a link of the
					// browser does, so the playground of the page keeps its picks. A
					// page keeps `?debug` while the address holds it (`debug/debug.ts`).
					const to = href.startsWith('#') ? search + href : keepDebug(href, search)

					const go = () =>
						navigate(to, {
							replace: current === (href.startsWith('#') ? url : keepDebug(url, search)),
						})

					if (isPage) open(keepDebug(url, search), go)
					else go()
				})}
				onMouseEnter={composeEventHandlers(onMouseEnter, start)}
				onMouseLeave={composeEventHandlers(onMouseLeave, cancel)}
				onFocus={composeEventHandlers(onFocus, start)}
				onBlur={composeEventHandlers(onBlur, cancel)}
				onPointerDown={composeEventHandlers(onPointerDown, press)}
				onPointerCancel={composeEventHandlers(onPointerCancel, cancel)}
			/>
			{isPage && prefetch && <PagePreload page={url} />}
		</>
	)
}

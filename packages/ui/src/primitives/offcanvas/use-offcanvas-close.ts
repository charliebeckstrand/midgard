'use client'

import type { MouseEvent } from 'react'
import { use } from 'react'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { OffcanvasContext } from './context'

/**
 * Click handler that closes the surrounding offcanvas, for a link or an item in
 * it. Outside an offcanvas, the handler does nothing.
 *
 * The close is side behavior, so a `preventDefault()` before the handler
 * cancels it (CONVENTIONS §3.9). A Ctrl, Meta, or Alt click on a link is for the
 * browser, such as a new tab, so the drawer stays open.
 *
 * @example
 * ```tsx
 * const closeOffcanvas = useOffcanvasClose()
 *
 * return <Link href="/" onClick={closeOffcanvas}>Home</Link>
 * ```
 */
export function useOffcanvasClose(): (event: MouseEvent<HTMLElement>) => void {
	const offcanvas = use(OffcanvasContext)

	return (event) => {
		if (event.defaultPrevented) return

		if (event.currentTarget instanceof HTMLAnchorElement && hasBrowserModifier(event)) return

		offcanvas?.close()
	}
}

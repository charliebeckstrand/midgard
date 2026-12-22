'use client'

import type { RefObject } from 'react'
import { useEffect, useLayoutEffect } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'
import { returnFocus, returnPath } from './focus-return'

/**
 * Moves the focus out of `region` when the region hides with the focus in it.
 * An example is a layout that moves the region to a drawer at a breakpoint. Without the
 * move, the focus falls to `<body>`, and the next Tab starts at the top of the
 * page (WCAG 2.4.3).
 *
 * @remarks The focus goes to the nearest element around the region that can
 * get it ({@link returnFocus}), such as the button of the drawer beside the
 * region. A `move` puts it in a different place.
 *
 * When React hides the region, the layout effect runs before the browser drops
 * the focus. At a breakpoint, CSS hides the region in the layout of the resize,
 * so a browser can blur the control before React reads the new layout. That blur
 * comes from a region that does not show, and it names no next element.
 *
 * @param region - The element that hides. It stays in the document.
 * @param shown - Whether the region shows now.
 * @param move - Moves the focus. The default gives it to the nearest element
 *   that can get it.
 * @internal
 */
export function useFocusHide(
	region: RefObject<HTMLElement | null>,
	shown: boolean,
	move?: () => void,
): void {
	const leave = useStableEvent(() => {
		if (move) move()
		else returnFocus(null, returnPath(region.current), { preventScroll: true })
	})

	useLayoutEffect(() => {
		if (!shown && region.current?.contains(document.activeElement)) leave()
	}, [region, shown, leave])

	useEffect(() => {
		const node = region.current

		if (!node) return

		const onFocusOut = (event: FocusEvent) => {
			if (event.relatedTarget === null && !node.checkVisibility()) leave()
		}

		node.addEventListener('focusout', onFocusOut)

		return () => node.removeEventListener('focusout', onFocusOut)
	}, [region, leave])
}

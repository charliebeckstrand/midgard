import type { MouseEvent } from 'react'

/**
 * The click of a link that acts in place, such as a crumb that moves an open
 * drawer. The link holds the address of the same step, so a new tab or a copied
 * link opens it too. A plain click calls `onPick` in place of the navigation. A
 * click with a modifier, such as a new tab, is for the browser, so it goes to
 * the address.
 *
 * @param onPick - Does what the address of the link does, without a page load.
 * @returns The `onClick` of the link.
 */
export function inPlaceClick(onPick: () => void) {
	return (event: MouseEvent) => {
		if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
			return
		}

		event.preventDefault()

		onPick()
	}
}

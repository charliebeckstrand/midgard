import type { MouseEvent } from 'react'

/**
 * The click of a link that moves the Drawer in place, such as a race card or a
 * crumb of the trail. The link holds the address of the step, so a new tab or
 * a copied link opens the same step. A plain click calls `onPick` in place of
 * the navigation. A click with a modifier, such as a new tab, is for the
 * browser, so it goes to the address.
 *
 * @param onPick - Moves the Drawer to the step of the link.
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

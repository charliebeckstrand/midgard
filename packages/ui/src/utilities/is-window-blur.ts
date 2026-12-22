import type { FocusEvent } from 'react'

/**
 * Whether a blur comes from the window and not from a move of the focus.
 *
 * A change of the browser tab or of the application blurs the focused element,
 * and the element is still `document.activeElement` then. A field that commits
 * its text on blur keeps a half-typed entry on such a blur.
 */
export function isWindowBlur(event: FocusEvent): boolean {
	return event.target === document.activeElement
}

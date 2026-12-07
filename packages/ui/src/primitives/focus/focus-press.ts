import type { MouseEvent } from 'react'
import { isScrollbarPress } from '../../utilities/scrollbar-press'

/**
 * Cancels the focus move of a press on a button, on a button in a row, or on
 * the empty part of the row. The focus stays where it is.
 *
 * @remarks `ControlActions` puts it on its row. A row that is not a
 * ControlActions, such as the toolbar of a Wysiwyg, puts it on its own
 * element. A single button, such as a settle control of the Grid, puts it on
 * the button. Each close control of an overlay or a popover takes it through
 * `cloneCloseControl`, and the backdrop of an overlay puts it on itself.
 *
 * @internal
 */
export function keepFocusOnPress(event: MouseEvent<HTMLElement>) {
	if (!(event.target instanceof Element)) return

	if (event.target === event.currentTarget) {
		event.preventDefault()

		return
	}

	const button = event.target.closest('button, [role="button"]')

	if (button && event.currentTarget.contains(button)) event.preventDefault()
}

/**
 * Cancels a press on the chrome of a list that an input drives, so that DOM
 * focus stays on the input. Combobox and CommandPalette hold the highlight in
 * `aria-activedescendant`, so the input must keep the keys.
 *
 * @remarks Without this, a press between the rows, on a heading, or on the "No
 * results" message moves focus to a focusable ancestor, and the input then gets
 * no keys. A row cancels its own press. A press on a scrollbar keeps its
 * default, so the scroll starts.
 * @internal
 */
export function keepInputFocus(event: MouseEvent) {
	if (event.defaultPrevented) return

	const target = event.target

	if (target instanceof HTMLElement && isScrollbarPress(event.nativeEvent, target)) return

	event.preventDefault()
}

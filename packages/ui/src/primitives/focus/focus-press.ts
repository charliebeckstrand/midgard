import type { MouseEvent } from 'react'
import { isScrollbarPress } from '../../utilities/scrollbar-press'

/** An element that takes the focus of a press. */
const CONTROL =
	'button, [role="button"], a[href], input, select, textarea, [contenteditable], [tabindex]'

/**
 * Cancels the focus move of a press on a button, or of a press in a row. The
 * focus stays where it is. A press on another control in the row, such as a
 * text field, a `<select>`, or a link, keeps its default, and so does a press on
 * a scrollbar.
 *
 * @remarks `ControlActions` puts it on its row. A row that is not a
 * ControlActions, such as the row above the field of a Wysiwyg, puts it on its
 * own element. A press in a portal of the row, such as a dialog, is not a
 * press in the row. A single button, such as a settle control of the Grid, puts
 * it on the button.
 *
 * @internal
 */
export function keepFocusOnPress(event: MouseEvent<HTMLElement>) {
	const { target, currentTarget } = event

	if (!(target instanceof Element) || !currentTarget.contains(target)) return

	if (target instanceof HTMLElement && isScrollbarPress(event.nativeEvent, target)) return

	const control = target.closest(CONTROL)

	const own = control !== null && control !== currentTarget && currentTarget.contains(control)

	if (!own || control.matches('button, [role="button"]')) event.preventDefault()
}

/**
 * Cancels the focus move of a press anywhere on a control that closes its
 * surface, such as a close button, a close link, or the backdrop of an
 * overlay. A focused field thus keeps its ring until the click closes the
 * surface, and the close then gives the focus back. A press that moves off the
 * control before its release also leaves the focus where it was.
 *
 * @remarks A close part takes it through `cloneCloseControl`. A close button
 * that a component renders by itself, such as the Cancel of `Confirm`, and the
 * backdrop of an overlay put it on themselves. The
 * click still closes, and a key or a screen reader activates the control as
 * before.
 *
 * @internal
 */
export function keepFocusOnClosePress(event: MouseEvent) {
	event.preventDefault()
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

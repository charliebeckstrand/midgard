import { lastInput } from '../../utilities/last-input'
import { opensKeyboard } from './focus-keyboard'

/**
 * Moves the focus to `element`, with the focus ring that the last input asks
 * for. After a press of a pointer, the element gets the focus without a ring, as
 * it does after a click. WebKit shows the ring for a focus from a script, also
 * after a tap. After a key press, or before the first input, the browser shows
 * the ring. A field that opens the on-screen keyboard (`opensKeyboard`) is the
 * exception: it always gets the ring, as it does after a click or a tap. Each
 * focus that the library moves goes through this call, so the ring follows one
 * rule.
 *
 * @remarks A field asks for its ring, and does not leave the ring to the
 * browser. WebKit shows the ring of a focused field at the first key, so a
 * field without a ring got the ring as the reader typed. WebKit also shows no
 * ring for a focus from a script when a click moved the last focus.
 *
 * @param element - The element that gets the focus. A `null` or an
 *   `undefined` element does nothing, as an optional call does.
 * @param options - The focus options, without `focusVisible`.
 * @internal
 */
export function focusFromInput(
	element: HTMLOrSVGElement | null | undefined,
	options?: Omit<FocusOptions, 'focusVisible'>,
): void {
	if (!element) return

	if (opensKeyboard(element)) {
		element.focus({ ...options, focusVisible: true })

		return
	}

	const input = lastInput()

	const pointer = input !== null && input !== 'keyboard'

	element.focus(pointer ? { ...options, focusVisible: false } : options)
}

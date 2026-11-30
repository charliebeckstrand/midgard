import { lastInput } from '../../utilities/last-input'

/**
 * Moves the focus to `element`, with the focus ring that the last input asks
 * for. After a press of a pointer, the element gets the focus without a ring, as
 * it does after a click. WebKit shows the ring for a focus from a script, also
 * after a tap. After a key press, or before the first input, the browser shows
 * the ring. Each focus that the library moves goes through this call, so the
 * ring follows one rule.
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

	const input = lastInput()

	const pointer = input !== null && input !== 'keyboard'

	element.focus(pointer ? { ...options, focusVisible: false } : options)
}

/** The types of `<input>` that open no on-screen keyboard. */
const NO_KEYBOARD = new Set([
	'button',
	'checkbox',
	'color',
	'file',
	'hidden',
	'image',
	'radio',
	'range',
	'reset',
	'submit',
])

/**
 * Whether `element` is a field that takes typed text: a text field or a text
 * area that is not read-only, or editable content. A browser shows the focus
 * ring of such a field after a click or a tap.
 *
 * @param element - The element to read.
 * @internal
 */
export function takesText(
	element: Element | HTMLOrSVGElement | null | undefined,
): element is HTMLElement {
	if (element instanceof HTMLInputElement)
		return !element.readOnly && !NO_KEYBOARD.has(element.type)

	if (element instanceof HTMLTextAreaElement) return !element.readOnly

	return element instanceof HTMLElement && element.isContentEditable
}

/**
 * Whether `element` is a field that opens the on-screen keyboard, or the
 * picker that takes its place: a text field, a select, or editable content.
 *
 * @remarks iOS opens the keyboard only for a focus in a press of the reader.
 * A focus on such a field thus cannot wait for the end of an animation.
 *
 * @param element - The element to read.
 * @internal
 */
export function opensKeyboard(element: Element | null | undefined): element is HTMLElement {
	if (element instanceof HTMLInputElement) return !NO_KEYBOARD.has(element.type)

	return (
		element instanceof HTMLTextAreaElement ||
		element instanceof HTMLSelectElement ||
		(element instanceof HTMLElement && element.isContentEditable)
	)
}

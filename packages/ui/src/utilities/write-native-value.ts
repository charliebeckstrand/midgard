/**
 * Sets the value of a native text field or range input as the browser does for
 * a person: through the native setter, and with a bubbling `input` event when
 * the value changes. A range input snaps the value to its step grid and clamps
 * it. React and each listener of the form see the change.
 */
export function writeNativeValue(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
	const prev = field.value

	Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set?.call(field, value)

	if (field.value !== prev) field.dispatchEvent(new Event('input', { bubbles: true }))
}

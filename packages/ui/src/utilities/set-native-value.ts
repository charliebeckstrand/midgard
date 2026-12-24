/**
 * Sets the value of a native text field or range input through the native
 * setter, so React sees the change at the next `input` event of the field. The
 * caller sends that event. A range input snaps the value to its step grid and
 * clamps it.
 */
export function setNativeValue(field: HTMLInputElement | HTMLTextAreaElement, value: string) {
	Object.getOwnPropertyDescriptor(Object.getPrototypeOf(field), 'value')?.set?.call(field, value)
}

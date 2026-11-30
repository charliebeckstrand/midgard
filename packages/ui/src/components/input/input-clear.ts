import { focusFromInput } from '../../primitives/focus/focus-from-input'

/**
 * Clears `input` through the native value setter and a bubbling `input` event,
 * so controlled and uncontrolled consumers both observe the change. It then
 * returns focus to the input (WCAG 2.4.3) as its clear button unmounts.
 */
export function clearNativeInput(input: HTMLInputElement | null) {
	if (!input) return

	Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, '')

	input.dispatchEvent(new Event('input', { bubbles: true }))

	focusFromInput(input)
}

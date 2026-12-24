import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { setNativeValue } from '../../utilities/set-native-value'

/**
 * Clears `input` through the native value setter and a bubbling `input` event,
 * so controlled and uncontrolled consumers both observe the change. It then
 * returns focus to the input (WCAG 2.4.3) as its clear button hides.
 */
export function clearNativeInput(input: HTMLInputElement | null) {
	if (!input) return

	setNativeValue(input, '')

	input.dispatchEvent(new Event('input', { bubbles: true }))

	focusFromInput(input)
}

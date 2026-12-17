import { focusFromInput } from './focus-from-input'

/**
 * Moves the focus to the target of a skip link. A target that a script cannot
 * focus takes `tabindex="-1"` until it loses the focus. A permanent
 * `tabindex` would let a click on the text of the main landmark focus it, and
 * the next Tab would then go to the first control of the landmark, and not to
 * the control after the click.
 *
 * @param target - The element that gets the focus, such as the main landmark.
 * @internal
 */
export function focusSkipTarget(target: HTMLElement): void {
	if (!target.hasAttribute('tabindex')) {
		target.setAttribute('tabindex', '-1')

		target.addEventListener('blur', () => target.removeAttribute('tabindex'), { once: true })
	}

	focusFromInput(target)
}

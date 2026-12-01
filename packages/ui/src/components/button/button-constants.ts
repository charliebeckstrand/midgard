import type { MouseEvent } from 'react'

// A loading or disabled button or anchor swallows its activation: `defaultPrevented` blocks
// the submission of a form and stops next/link, and the consumer's `onClick`
// does not fire.
/** @internal */
function cancelActivation(event: MouseEvent<HTMLElement>) {
	event.preventDefault()

	event.stopPropagation()
}

/**
 * Props that gate a loading button or anchor. The element stays enabled, so it
 * keeps the focus that it has, and it leaves the tab order. The props cancel
 * each activation:
 *
 * - A click, and the Enter or Space key that clicks the element.
 * - The click that the Enter key in a field sends to the submit button of its form.
 * - The middle click that opens an anchor in a new tab.
 *
 * Shared by the standard and headless renderers.
 *
 * @internal
 */
export const loadingProps = {
	'aria-disabled': true,
	'data-disabled': true,
	'aria-busy': true,
	tabIndex: -1,
	onClick: cancelActivation,
	onAuxClick: cancelActivation,
} as const

/**
 * Props that make a button inert in a locked scope, such as a `Form` while a
 * submit runs. The button stays enabled and in the tab order, so it keeps the
 * focus that it has, and the reader can still find it. The props cancel each
 * activation, as {@link loadingProps} do.
 *
 * @internal
 */
export const lockedProps = {
	'aria-disabled': true,
	'data-disabled': true,
	onClick: cancelActivation,
} as const

/**
 * Props that disable a button that holds the focus. A press can disable its own
 * button, such as Next on the last page, and the native `disabled` then drops
 * the focus to the page (WCAG 2.4.3). Thus the button stays enabled until it
 * loses the focus, and only then takes the native `disabled`. It is
 * `aria-disabled`, leaves the tab order, and cancels each activation, as
 * {@link loadingProps} do.
 *
 * @internal
 */
export const heldDisabledProps = {
	'aria-disabled': true,
	'data-disabled': true,
	tabIndex: -1,
	onClick: cancelActivation,
} as const

/**
 * Reveal button kata: the unit of `ButtonReveal`, a button that shows only with
 * the focus, such as the "Skip to content" link of a layout.
 */
import { defineKata } from '../../core/recipe'
import { kasane, omote } from '../kiso'

// The button is visually hidden until it has the focus. Then it floats at the top center of the viewport, over the
// navbar and the sticky header, on the surface of a popover, and it drops in when the
// reader allows motion. The `not-focus` variant outranks `fixed`, so the button
// is fixed only while it has the focus.
export const k = defineKata({
	base: [
		'fixed inset-x-0 top-5 z-40 mx-auto w-fit',
		'not-focus:sr-only',
		kasane.rounded.full,
		omote.popover,
		'shadow-lg',
		'focus:motion-safe:animate-drop-in',
	],
})

/**
 * Ugoki panel: slide-from-edge panel configs keyed by direction: the slide of
 * a panel into view from the edge that it is anchored to.
 *
 * The slide sets `transform` directly, so the browser runs it off the main
 * thread. The panel thus keeps its slide while the main thread mounts the
 * content. Under reduced motion, show the `still` copy of a preset.
 *
 * The panel starts outside the view, so a focus on an element in it waits
 * for the arrival (`delayFocus`). Else iOS scrolls the page to show the
 * element, also with `preventScroll`. A field that opens the on-screen keyboard
 * does not wait, because iOS opens the keyboard only for a focus in the press
 * that opened the panel (`PanelSurface`).
 *
 * The panel rests at `transform: none`. Any other transform makes the panel a
 * containing block for fixed descendants and a stacking context. Motion writes
 * `none` as a zero translate, so `transitionEnd` sets it on arrival.
 *
 * Layer: kiso · Concern: panel motion
 */

import { duration, ease } from './base'

function slide(axis: 'x' | 'y', value: string) {
	const translate = axis === 'x' ? 'translateX' : 'translateY'

	return {
		initial: { transform: `${translate}(${value})`, opacity: 1 },
		animate: { transform: `${translate}(0%)`, opacity: 1, transitionEnd: { transform: 'none' } },
		exit: { transform: `${translate}(${value})`, opacity: 1 },
		transition: { duration: duration[150], ease: ease.out },
		delayFocus: true,
	}
}

/**
 * The class that gives a panel the sign of its inline axis, for the `start`
 * and `end` slides. `:dir()` reads the direction of the nearest `dir`
 * attribute, so a scope inside a box of the other direction is correct.
 * Chrome 111 to 119 has no `:dir()` and drops that rule. There the `@supports`
 * class applies the Tailwind `rtl` variant, which also reads a `dir="rtl"`
 * attribute on the panel or on an ancestor.
 */
export const inlineSign =
	'[--ui-inline-sign:1] [&:dir(rtl)]:[--ui-inline-sign:-1] [@supports_not_selector(:dir(rtl))]:rtl:[--ui-inline-sign:-1]'

/**
 * A slide on the inline axis. Each keyframe has the same form, so Motion
 * interpolates the length and keeps the sign.
 */
function slideInline(value: string) {
	const at = (length: string) => `translateX(calc(${length} * var(--ui-inline-sign)))`

	return {
		initial: { transform: at(value), opacity: 1 },
		animate: { transform: at('0%'), opacity: 1, transitionEnd: { transform: 'none' } },
		exit: { transform: at(value), opacity: 1 },
		transition: { duration: duration[150], ease: ease.out },
		delayFocus: true,
	}
}

export const panel = {
	right: slide('x', '100%'),
	left: slide('x', '-100%'),
	start: slideInline('-100%'),
	end: slideInline('100%'),
	top: slide('y', '-100%'),
	bottom: slide('y', '100%'),
} as const

/**
 * Ugoki slide: the slide of a toast into view from the top or the bottom edge.
 *
 * The slide sets `transform` directly, so the browser runs it off the main
 * thread. Under reduced motion, show the `still` copy of a preset.
 *
 * The toast rests at `transform: none`. Any other transform makes it a
 * containing block for fixed descendants and a stacking context. Motion writes
 * `none` as a zero translate, so `transitionEnd` sets it on arrival.
 *
 * Layer: kiso · Concern: edge slides
 */

import { duration, ease } from './base'

function from(value: string) {
	return {
		initial: { transform: `translateY(${value})`, opacity: 1 },
		animate: { transform: 'translateY(0%)', opacity: 1, transitionEnd: { transform: 'none' } },
		exit: { transform: `translateY(${value})`, opacity: 1 },
		transition: { duration: duration[150], ease: ease.out },
	}
}

export const slide = { top: from('-100%'), bottom: from('100%') } as const

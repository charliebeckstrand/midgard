import { defineKata, mode } from '../../core/recipe'
import { kasane, sen, ugoki } from '../kiso'

const { rounded } = kasane
const { forced } = sen

/**
 * The focus ring that a mark carries while it travels (`rideRing`). The travel
 * gives its box, its widths, and its corners in each frame. It has the colors
 * of each focus ring, and it turns its hue with the `halo` Focus setting.
 */
const ring = [
	'pointer-events-none absolute border-solid',
	...mode('border-focus-600', 'dark:border-focus-500'),
	'focus-hue',
]
const { spring, duration } = ugoki

export const k = defineKata(
	{
		// The default shape is a rounded box. A host gives its own shape with a class.
		// Forced colors remove the fill, so an outline then marks the current item.
		base: [rounded.lg, ...mode('bg-zinc-200', 'dark:bg-zinc-700'), forced.outline],
		slots: { ring },
	},
	{
		/**
		 * The spring of the travel. The position, the size, the stretch, and the
		 * corners of the mark move on it together, so the mark arrives in one
		 * motion.
		 */
		travel: spring.slide,
		/**
		 * The dissolve of the `'reduced'` mark motion and of reduced motion, in
		 * the units of the Web Animations API (ms). The mark that leaves fades
		 * its color out at its item, and the new mark fades its color in at its
		 * item, so no mark moves. The curve is symmetric, so a fade out at a time
		 * shows as much color as a fade in at the rest of the duration.
		 */
		dissolve: { duration: duration[150] * 1000, easing: 'ease-in-out' },
		/**
		 * The pace of a far travel. When the centers of the two boxes are more
		 * than `near` px apart, the spring slows by the square root of the
		 * distance over `near`, to at most `slowest` times its time, so a far
		 * travel glides and does not jump. Along the travel, the mark stretches
		 * to at most `stretch` times the longer of its two boxes at rest, at the
		 * middle of the travel, so a far travel does not draw a bar across each
		 * item between the two.
		 */
		pace: { near: 160, slowest: 2, stretch: 1.1 },
	},
)

import { defineKata, mode } from '../../core/recipe'
import { kasane, sen, ugoki } from '../kiso'

const { rounded } = kasane
const { focus, forced } = sen
const { spring, duration } = ugoki

/**
 * The focus ring that a mark carries while it travels (`rideRing`). The travel
 * gives its box, its width, and its corners in each frame.
 */
const ring = ['pointer-events-none absolute', ...focus.carried]

/**
 * The colors of the focus ring on the copy of a focused label, while the ink of
 * the label splits (`splitInk`). The split gives the shape of the ring.
 */
const ink = focus.copied

/**
 * The outline of a mark, on a box that follows the mark while it travels
 * (`holdOutline`). The mark moves with a scale, which would scale its outline,
 * so the box paints the outline with no scale. The travel gives the style and
 * the width of the outline at its start, and the color, the box, and the
 * corners in each frame. Under forced colors, the color is the system color of
 * the outline, so the box keeps it as it is. A visible block in a text ends the
 * selection of a triple click there. Thus the box is invisible, and its
 * `::before` paints the border at the same place.
 */
const outline = [
	'pointer-events-none invisible absolute forced-color-adjust-none',
	'before:visible before:absolute before:-inset-(--mark-outline-width)',
	'before:rounded-[inherit] before:[border:inherit]',
]

export const k = defineKata(
	{
		// The default shape is a rounded box. A host gives its own shape with a class.
		// Forced colors remove the fill, so an outline then marks the current item.
		base: [rounded.lg, ...mode('bg-zinc-200', 'dark:bg-zinc-700'), forced.outline],
		slots: { ring, ink, outline },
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
		 * shows as much color as a fade in at the rest of the duration. In a scope
		 * with `flow`, the new mark shows at once, and only the mark that leaves
		 * fades.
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
		/**
		 * The travel in a scope with `flow`, in place of `travel` and of the
		 * `stretch` of `pace`. The mark follows text that does not wait for it, so
		 * the spring is faster, has no give, and does not stretch the mark.
		 */
		flow: { travel: spring.follow, stretch: 1 },
	},
)

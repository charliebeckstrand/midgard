/**
 * Kokkaku skeleton: map. Fills its container with one rounded placeholder
 * rectangle; canvas and chrome collapse into it. Where the
 * projection has an outline, the outline fills the container instead, as one
 * shape. The `aspect` forms take the full width, and an inline `aspect-ratio`
 * gives the height. The `legend` block is one row of a legend. Its height is that
 * of a `sm` button, as the legend entries have, and its width is that of a side
 * panel.
 *
 * Layer: kiso · Concern: skeleton form · Unit: map
 */

import { dan } from '../dan'
import { kasane } from '../kasane'

const { rounded } = kasane

export const map = {
	base: ['size-full', rounded.lg],
	aspect: ['w-full', 'h-auto', rounded.lg],
	/** The outline shape, in place of the rectangle, in each of the two forms. */
	outline: {
		base: ['block', 'size-full'],
		aspect: ['block', 'w-full', 'h-auto'],
	},
	legend: [
		'self-center',
		'w-48',
		'max-w-full',
		'shrink-0',
		dan.radius.button,
		dan.size.button.base,
	],
} as const

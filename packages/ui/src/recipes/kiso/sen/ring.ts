/**
 * Sen ring: the box-shadow rings of the library. A kata takes a ring from here
 * and does not write a ring width itself (CONVENTIONS §5.10).
 *
 * A ring is a box-shadow, which forced colors remove, so each ring carries an
 * outline of the same width and position. The outline keeps the edge under
 * forced colors.
 *
 *   - `default`, `inset`: the 1 px ring in the default tone. The inset ring is
 *     inside the box, for a fill that an outset ring would cover, such as a
 *     color swatch.
 *   - `line`: the ring of each width with no color, for a kata that sets its own
 *     color. `line[1].inset` is the 1 px inset ring. An outset ring is for a
 *     mark on content, such as a selected PDF region, where an inset ring would
 *     cover the content.
 *   - `gap`: the ring of a `Mark` on an image, a 2 px outline past a 2 px gap.
 *     It has no color, so the kata sets its own color.
 *
 * Layer: kiso · Concern: rings
 */

import { mode } from '../../../core/recipe'

import { forced } from './forced'
import { contrastMore } from './tone'

/** The ring color: low contrast. */
const color = mode(
	['ring-zinc-950/10', contrastMore.ring.light],
	['dark:ring-white/10', contrastMore.ring.dark],
)

/** The ring of each width and position, each with its forced-colors outline. */
const line = {
	1: {
		outset: ['ring-1', forced.outline],
		inset: ['ring-1 ring-inset', forced.outline, 'forced-colors:-outline-offset-1'],
	},
	2: {
		outset: ['ring-2', forced.outline, 'forced-colors:outline-2'],
		inset: [
			'ring-2 ring-inset',
			forced.outline,
			'forced-colors:outline-2 forced-colors:-outline-offset-2',
		],
	},
} as const

export const ring = {
	/** Default ring: 1 px line, low-contrast palette, and an outline under forced colors. */
	default: [...line[1].outset, ...color],
	/** Inset ring: the default ring inside the element. */
	inset: [...line[1].inset, ...color],
	line,
	/**
	 * The ring of a `Mark` on an image, such as the current thumbnail of a
	 * PdfViewer or a Lightbox. A ring on the edge of a light image does not
	 * show, so a 2 px gap of the ground behind the image keeps the two apart.
	 * The gap is the offset of an outline, because a box-shadow cannot leave a
	 * clear gap. The ring extends 4 px past the box, so the parent leaves that
	 * room on each side. Forced colors keep an outline. The width repeats
	 * behind the gate, because the 1 px forced-colors outline of the `Mark`
	 * base is behind the same gate and would make the ring thinner.
	 */
	gap: ['outline-2 outline-offset-2 outline-solid forced-colors:outline-2'],
} as const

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
 *   - `thumb`: the rings of the native range thumb, in the WebKit and the Gecko
 *     form. Under forced colors the range shows its native thumb in system
 *     colors, and the outline of the input marks the focus.
 *   - `track`: the inset ring of the native range track, in the two forms.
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

/**
 * The rings of the native range thumb. The ring is the edge of the white thumb,
 * so it keeps a 3:1 contrast against the page in each mode (WCAG 1.4.11). At
 * the minimum value the track has no fill, and the ring then marks the thumb.
 * Tailwind reads only literal class names,
 * so each pseudo-element writes its own rings. Under forced colors the range is
 * native (`forced.control`), so the thumb takes system colors, and the outline
 * of the input marks the focus and the invalid state.
 */
const thumb = [
	forced.control,
	...forced.ring.outset,
	...forced.invalid.outset,

	'[&::-webkit-slider-thumb]:ring-1',
	...mode(
		'[&::-webkit-slider-thumb]:ring-zinc-950/50',
		'dark:[&::-webkit-slider-thumb]:ring-white/50',
	),
	// An invalid range rings its thumb in red, as an invalid checkbox rings its box.
	'data-invalid:[&::-webkit-slider-thumb]:ring-2',
	...mode(
		'data-invalid:[&::-webkit-slider-thumb]:ring-red-600',
		'dark:data-invalid:[&::-webkit-slider-thumb]:ring-red-500',
	),
	'focus-visible:[&::-webkit-slider-thumb]:ring-4',
	'focus-visible:[&::-webkit-slider-thumb]:ring-(--thumb-focus)',

	'[&::-moz-range-thumb]:ring-1',
	...mode('[&::-moz-range-thumb]:ring-zinc-950/50', 'dark:[&::-moz-range-thumb]:ring-white/50'),
	'data-invalid:[&::-moz-range-thumb]:ring-2',
	...mode(
		'data-invalid:[&::-moz-range-thumb]:ring-red-600',
		'dark:data-invalid:[&::-moz-range-thumb]:ring-red-500',
	),
	'focus-visible:[&::-moz-range-thumb]:ring-4',
	'focus-visible:[&::-moz-range-thumb]:ring-(--thumb-focus)',
	// The focus ring of the thumb: `focus-600` on light and `focus-500` on dark.
	// With the `halo` Focus setting, the hue turns on the input (`focus-hue`).
	// The halo colors do not inherit, and the thumb is a part of the browser in
	// the input, so the input gives the thumb the color in `--thumb-focus`,
	// which inherits. The input has no child elements, so the turn restyles
	// only the parts of the input.
	...mode(
		'focus-visible:[--thumb-focus:var(--focus-halo-600,var(--focus-600))]',
		'dark:focus-visible:[--thumb-focus:var(--focus-halo-500,var(--focus-500))]',
	),
	'focus-visible:focus-hue',
]

/**
 * The inset ring of the native range track, in the WebKit and the Gecko form.
 * The slider group sets its color in `--slider-track-ring`. Under forced colors
 * the range is native (`forced.control` in {@link thumb}), so the track takes
 * system colors.
 */
const track = [
	'[&::-webkit-slider-runnable-track]:ring-1',
	'[&::-webkit-slider-runnable-track]:ring-inset',
	'[&::-webkit-slider-runnable-track]:ring-(--slider-track-ring)',
	'[&::-moz-range-track]:ring-1',
	'[&::-moz-range-track]:ring-inset',
	'[&::-moz-range-track]:ring-(--slider-track-ring)',
]

export const ring = {
	/** Default ring: 1 px line, low-contrast palette, and an outline under forced colors. */
	default: [...line[1].outset, ...color],
	/** Inset ring: the default ring inside the element. */
	inset: [...line[1].inset, ...color],
	line,
	/** The rings of the native range thumb, with the native range under forced colors. */
	thumb,
	/** The inset ring of the native range track. */
	track,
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

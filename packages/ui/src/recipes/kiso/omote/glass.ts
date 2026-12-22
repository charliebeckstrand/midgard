/**
 * Omote glass: fully transparent glass surface. Blur only; the host
 * inherits its color from whatever sits behind.
 *
 * The glass has no fill, so it sets `--surface-fill` to `transparent`. The
 * property inherits, so a sticky descendant (a grid header or a frozen column)
 * paints no fill of its own. Without this, the descendant reads the fill of a
 * surface outside the glass, such as the page, and shows as a box.
 *
 * A part that floats over the content of the glass, such as a dragged Grid row,
 * must still hide that content. The glass thus gives it the color of
 * `bg.surface` in `--surface-opaque`.
 *
 * The glass also sets `--popover-alpha` to `100%`, so a popover inside it
 * paints its fill opaque (`bg.popover`). The glass has a `backdrop-filter`, and
 * Chromium and WebKit then give the blur of a descendant nothing to blur. A
 * translucent popover fill would show the content behind it as it is, such as
 * the fields of a dialog.
 *
 * A reader who cannot use glass, under forced colors or with less
 * transparency, gets an opaque fill (`glassOpaque`).
 *
 * Layer: kiso · Concern: glass surface
 */

import { mode } from '../../../core/recipe'

/**
 * The opaque fill that replaces the clear fill when the reader cannot use
 * glass. Forced colors keep the alpha of an authored fill, so a transparent
 * fill stays transparent, and the content behind shows through the glass. Thus
 * the glass paints `Canvas` under forced colors. When the reader asks for less
 * transparency (`prefers-reduced-transparency`), the glass paints the opaque
 * surface fill of `bg.surface`. The opaque fill covers the blur.
 */
const glassOpaque = [
	'forced-colors:bg-[Canvas]',
	'forced-colors:[--surface-fill:Canvas]',
	...mode(
		[
			'[@media(prefers-reduced-transparency:reduce)]:bg-white',
			'[@media(prefers-reduced-transparency:reduce)]:[--surface-fill:var(--color-white)]',
		],
		[
			'dark:[@media(prefers-reduced-transparency:reduce)]:bg-zinc-900',
			'dark:[@media(prefers-reduced-transparency:reduce)]:[--surface-fill:var(--color-zinc-900)]',
		],
	),
]

/** The clear fill of glass, with no blur, and its opaque fill for a reader who cannot use glass. */
const clear = [
	'bg-transparent',
	'[--surface-fill:transparent]',
	...mode('[--surface-opaque:var(--color-white)]', 'dark:[--surface-opaque:var(--color-zinc-900)]'),
	'[--popover-alpha:100%]',
	...glassOpaque,
]

export const glass = [...clear, 'backdrop-blur-sm']

/**
 * The glass of a modal panel (Dialog, Drawer, Sheet): the same clear fill,
 * with the deeper blur. A modal panel covers more of the page than a popover,
 * so its text needs that blur to stay legible over busy content.
 */
export const panelGlass = [...clear, 'backdrop-blur-lg']

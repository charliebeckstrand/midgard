/**
 * Omote bg: the fills that each surface concern composes with its chrome,
 * each light and dark pair through `mode()`. One source of truth for surface / popover /
 * tint / skeleton fills. Backdrop fills live with the backdrop chrome
 * in `backdrop.ts`.
 *
 * Layer: kiso · Concern: surface fills
 */

import { mode } from '../../../core/recipe'
import { sen } from '../sen'

export const bg = {
	/**
	 * The opaque surface fill. It also sets `--surface-fill` to the same color in
	 * each mode. The property inherits, so a sticky descendant (a grid header or a
	 * frozen column) reads the fill of the surface that holds it. The fill covers
	 * the surface around it, so it also drops the focus color of that surface
	 * (`--focus-ink`), such as the white of a solid Alert.
	 */
	surface: mode(
		['bg-white', '[--surface-fill:var(--color-white)]', '[--focus-ink:initial]'],
		['dark:bg-zinc-900', 'dark:[--surface-fill:var(--color-zinc-900)]'],
	),
	/**
	 * The translucent popover fill. Its alpha is `--popover-alpha` when an
	 * ancestor sets it, else 90% in light mode and 75% in dark mode. A glass
	 * surface sets it to `100%` for the popovers inside it (`glass.ts`). When the
	 * reader asks for less transparency (`prefers-reduced-transparency`), the
	 * popover sets it to `100%` too, and paints the same color opaque. It does the
	 * same under forced colors, which keep the alpha of an authored fill.
	 */
	popover: [
		...mode('bg-white/(--popover-alpha,90%)', 'dark:bg-zinc-800/(--popover-alpha,75%)'),
		'[@media(prefers-reduced-transparency:reduce)]:[--popover-alpha:100%]',
		'forced-colors:[--popover-alpha:100%]',
	],
	tint: mode('bg-zinc-950/5', 'dark:bg-white/10'),
	skeleton: {
		/**
		 * The tone of a loading skeleton. Forced colors replace the fill with the
		 * page color, so the skeleton keeps its box as an outline, as a surface does.
		 */
		base: [...mode('bg-zinc-200', 'dark:bg-zinc-700'), sen.forced.outline],
		/** The same tone as an SVG fill, for a skeleton drawn as a shape. */
		fill: mode('fill-zinc-200', 'dark:fill-zinc-700'),
	},
} as const

/**
 * Omote backdrop: modal / sheet overlay fills. `base` is the default modal
 * scrim. `axis` is the `surface` axis of the backdrop of a modal panel: its
 * `flat` half is `base`, and its `glass` half is denser for use behind a glass
 * panel. The raw color pairs live here, not in `bg.ts`.
 *
 * The `flat` half also holds the `glass` scrim behind the `surfaces-glass`
 * variant, for the paint before hydration while the reader chose glass
 * surfaces (see `panel.ts`).
 *
 * Each fill mixes the page with white or with black, as the filter of an overlay does
 * (`core/overlay/base.ts`). The server paints an open overlay with the scrim, and an overlay
 * that opens later has the filter, so the same overlay has one look.
 *
 * A scrim stays translucent when the reader asks for less transparency
 * (`prefers-reduced-transparency`). It holds no text, and the panel over it is
 * opaque, so its alpha costs no legibility. A non-modal Sheet or Drawer keeps
 * the page interactive under its scrim, so an opaque scrim would hide the
 * content that the reader can still press.
 *
 * Layer: kiso · Concern: backdrop fill
 */

import { mode } from '../../../core/recipe'

const fill = {
	md: mode('bg-white/50', 'dark:bg-black/50'),
	lg: mode('bg-white/75', 'dark:bg-black/75'),
} as const

const base = [fill.md, 'backdrop-blur-sm']

export const backdrop = {
	base,
	axis: {
		glass: fill.lg,
		flat: [
			...base,
			...mode('surfaces-glass:bg-white/75', 'dark:surfaces-glass:bg-black/75'),
			'surfaces-glass:backdrop-blur-none',
		],
	},
} as const

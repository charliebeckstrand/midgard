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
 * Layer: kiso · Concern: backdrop fill
 */

import { mode } from '../../../core/recipe'

/**
 * The opaque scrim for a reader who asks for less transparency
 * (`prefers-reduced-transparency`): the color of the scrim, with no alpha. It
 * covers the page and the blur.
 */
const opaque = mode(
	'[@media(prefers-reduced-transparency:reduce)]:bg-white',
	'dark:[@media(prefers-reduced-transparency:reduce)]:bg-zinc-950',
)

const fill = {
	md: [...mode('bg-white/50', 'dark:bg-zinc-950/50'), ...opaque],
	lg: [...mode('bg-white/75', 'dark:bg-zinc-950/75'), ...opaque],
} as const

const base = [fill.md, 'backdrop-blur-sm']

export const backdrop = {
	base,
	axis: {
		glass: fill.lg,
		flat: [
			...base,
			...mode('surfaces-glass:bg-white/75', 'dark:surfaces-glass:bg-zinc-950/75'),
			'surfaces-glass:backdrop-blur-none',
		],
	},
} as const

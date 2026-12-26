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
 * A scrim stays translucent when the reader asks for less transparency
 * (`prefers-reduced-transparency`). It holds no text, and the panel over it is
 * opaque, so its alpha costs no legibility. A non-modal Sheet or Drawer keeps
 * the page interactive under its scrim, so an opaque scrim would hide the
 * content that the reader can still press.
 *
 * A swipe that closes the panel lightens its scrim. Each fill and the blur scale
 * with `--page-dim-share` (`core/overlay/base.ts`), which is 1 at rest.
 *
 * Layer: kiso · Concern: backdrop fill
 */

import { mode } from '../../../core/recipe'

const fill = {
	md: mode(
		'bg-white/[calc(50%*var(--page-dim-share))]',
		'dark:bg-zinc-950/[calc(50%*var(--page-dim-share))]',
	),
	lg: mode(
		'bg-white/[calc(75%*var(--page-dim-share))]',
		'dark:bg-zinc-950/[calc(75%*var(--page-dim-share))]',
	),
} as const

const base = [fill.md, 'backdrop-blur-[calc(var(--blur-sm)*var(--page-dim-share))]']

export const backdrop = {
	base,
	axis: {
		glass: fill.lg,
		flat: [
			...base,
			...mode(
				'surfaces-glass:bg-white/[calc(75%*var(--page-dim-share))]',
				'dark:surfaces-glass:bg-zinc-950/[calc(75%*var(--page-dim-share))]',
			),
			'surfaces-glass:backdrop-blur-none',
		],
	},
} as const

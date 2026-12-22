import type { ScaleStep } from '../../core/density'
import { defineScale } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata } from '../../core/recipe'
import { dan, narabi, sen, ugoki, zu } from '../kiso'

const { marker } = zu
const { flex } = narabi
const { forced } = sen
const { css } = ugoki

/**
 * Indicator color. Resolves to a `text-*` class; dots and grid cells
 * (`bg-current`) and the strokes of the spinner and the ripple
 * (`currentColor`) inherit it. Each palette color uses the `zu.marker` shade,
 * which clears non-text 3:1 on the page. `current` inherits the surrounding text
 * color. `aurora` turns its hue through the spectrum, as the ring of the `aurora`
 * Focus setting does, and each hue clears 3:1 (`loading-contrast.test.ts`).
 */
const color = {
	current: 'text-current',
	...marker,
	aurora: [
		'text-[oklch(0.55_0.2_var(--focus-hue))] dark:text-[oklch(0.7_0.16_var(--focus-hue))]',
		'motion-safe:animate-[var(--animate-focus-hue)]',
	],
}

/**
 * The box of each variant. Each box except `dots` takes the icon ramp, so the
 * indicator and an icon at one step have one size. Each size step is a
 * `density-*` class, so the indicator takes the step of its nearest density
 * scope.
 *
 * - `spinner`: a rotating SVG arc, for general work.
 * - `dots`: three dots that pulse in turn, for a wait or a reply that types.
 * - `grid`: a 3 by 3 grid of cells that pulse in a diagonal wave, for work
 *   that builds or processes. A cell is a quarter of the side, and the two gaps
 *   take the rest. Each rounds down to a whole pixel, because the browser snaps
 *   a fractional edge to the pixel grid and paints two equal gaps unequal. The
 *   cells then sit in the center of the box.
 * - `ripple`: two rings that spread out and fade, for a search.
 */
const variant = {
	spinner: ['inline-block motion-safe:animate-spin', dan.size.icon.base],
	dots: [flex.inline, dan.gap.dots],
	grid: [
		'inline-grid place-content-center',
		'grid-cols-[repeat(3,round(down,25%,1px))] grid-rows-[repeat(3,round(down,25%,1px))]',
		'gap-[round(down,(100%-3*round(down,25%,1px))/2,1px)]',
		dan.size.icon.base,
	],
	ripple: ['inline-block', dan.size.icon.base],
}

/**
 * Each mark that pulses, a dot or a grid cell, is only its background, which
 * forced colors remove, so it takes the `shape` of `sen.forced`.
 */
const mark = ['bg-current', css.pulse, forced.shape]

/** A loading dot. The diameter is a stepped `density-*` class. */
const dot = { base: ['shrink-0 rounded-full', dan.size.dot, mark] }

/** A cell of the loading grid. The radius is a quarter of the side, so it grows with the cell. */
const cell = { base: ['rounded-[25%]', mark] }

/** A ring of the ripple: an SVG circle that grows from its center. */
const ring = { base: ['origin-center [transform-box:fill-box] motion-safe:animate-ripple'] }

/**
 * Each animation is `motion-safe:`-gated (WCAG 2.3.3). Under
 * `prefers-reduced-motion`, the spinner rests as a static arc, each dot and
 * each cell rests steady, and the rings rest as one full ring. The hue of
 * `aurora` holds still.
 */
export const k = defineKata({
	base: 'shrink-0',
	variant,
	color,
	// The spin and the turn of the hue run on one element. One `animate-*` class
	// sets the whole `animation`, so one class runs the two. It replaces the
	// class of each axis, because `twMerge` knows `animate-spin` and an
	// `animate-[...]` value. It does not know a name of ui, such as
	// `animate-focus-hue`, so `color` also uses an `animate-[...]` value.
	compound: [
		{
			variant: 'spinner',
			color: 'aurora',
			class: 'motion-safe:animate-[var(--animate-spin),var(--animate-focus-hue)]',
		},
	],
	slots: { cell, dot, ring },
	defaults: { variant: 'spinner', color: 'current' },
})

/**
 * The size scale of {@link Loading}: the steps of the icon ramp, and of the dot
 * and the gap of `dots`.
 */
export const scale = defineScale(dan.size.icon.base, dan.size.dot, dan.gap.dots)

/** Recipe variant props for {@link Loading}: its `variant` and `color` axes and the `size` step, for consumers composing custom slots. */
export type LoadingVariants = {
	/** The shape of the indicator. @defaultValue 'spinner' */
	variant?: VariantProps<typeof k>['variant']
	/** The color of the indicator. `current` takes the color of the text around it, and `aurora` turns its hue through the spectrum. @defaultValue 'current' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale>
}

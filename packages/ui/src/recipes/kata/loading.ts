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
 * Indicator color, shared by each loading surface. Resolves to a `text-*`
 * class; dots and grid cells (`bg-current`) and the spinner SVG
 * (`currentColor`) inherit it. Each color uses the `zu.marker` shade, which
 * clears non-text 3:1 on the page. `current` inherits the surrounding text color.
 */
const color = { current: 'text-current', ...marker }

/**
 * A single ellipsis dot. The pulse animation is `motion-safe:`-gated, resting
 * as a steady dot under `prefers-reduced-motion` (WCAG 2.3.3). The diameter is
 * a stepped `density-*` class, so the dot takes the step of its nearest
 * density scope, as the spinner does. The dot is only its background, which
 * forced colors remove, so it takes the `shape` of `sen.forced`.
 */
const dot = {
	base: ['shrink-0 rounded-full bg-current', css.pulse, dan.size.dot, forced.shape],
}

/**
 * A cell of the loading grid. It is a square with the pulse of a loading dot,
 * gated as the dot is. The cell is only its background, which forced colors
 * remove, so it takes the `shape` of `sen.forced`.
 */
const cell = {
	base: ['rounded-[1px] bg-current', css.pulse, forced.shape],
}

/**
 * A 3 by 3 grid of cells: an indeterminate indicator for work that builds or
 * processes. The grid takes the icon ramp, as the spinner does, so a grid and an
 * icon at one step have one size. The gap is an eighth of the side, so each
 * cell is a quarter of the side at each step.
 */
const grid = {
	base: ['inline-grid shrink-0 grid-cols-3 grid-rows-3 gap-[12.5%]', dan.size.icon.base],
	color,
}

/**
 * Rotating SVG indicator: indeterminate spinner. The spin is
 * `motion-safe:`-gated, resting as a static glyph under
 * `prefers-reduced-motion` (WCAG 2.3.3). Each size step is a `density-*`
 * class, so the spinner takes the step of its nearest density scope. The
 * spinner takes the icon ramp, so a spinner and an icon at one step have one
 * size.
 */
const spinner = {
	base: ['inline-block shrink-0 motion-safe:animate-spin', dan.size.icon.base],
	color,
}

export const k = defineKata({
	// The gap between the dots takes the step of the nearest density scope.
	base: [flex.inline, 'shrink-0', dan.gap.dots],
	color,
	slots: { cell, dot, grid, spinner },
	defaults: { color: 'current' },
})

/**
 * The size scales. `dots` is the scale of {@link LoadingDots}: the steps of the
 * dot and the gap. `grid` is the scale of {@link LoadingGrid}, and `spinner` is
 * the scale of {@link LoadingSpinner}: the steps of the icon ramp.
 */
export const scale = {
	dots: defineScale(dan.size.dot, dan.gap.dots),
	grid: defineScale(dan.size.icon.base),
	spinner: defineScale(dan.size.icon.base),
} as const

/** Recipe variant props for {@link LoadingDots}: its `color` axis and the `size` step, for consumers composing custom slots. */
export type LoadingDotsVariants = Omit<VariantProps<typeof k>, 'color'> & {
	/** The color of the dots. `current` takes the color of the text around them. @defaultValue 'current' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale.dots>
}
/** Recipe variant props for {@link LoadingGrid}: its `color` axis and the `size` step, for consumers composing custom slots. */
export type LoadingGridVariants = {
	/** The color of the cells. `current` takes the color of the text around them. @defaultValue 'current' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale.grid>
}
/** Recipe variant props for {@link LoadingSpinner}: its `color` axis and the `size` step, for consumers composing custom slots. */
export type LoadingSpinnerVariants = {
	/** The color of the spinner. `current` takes the color of the text around it. @defaultValue 'current' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale.spinner>
}

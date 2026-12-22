import type { ScaleStep } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, sen } from '../kiso'
import { scale, slider } from '../kumi/slider'

const { cursor, disabled, drag } = hannou
const { forced } = sen

export { scale }

export const k = defineKata({
	extends: slider,
	/** The box that holds the track, the fill, and the thumbs. */
	base: [
		'relative',
		'w-full',
		...cursor,
		'select-none',
		// The thumbs drag along the track, so a finger keeps the pan along the
		// block axis: a vertical swipe on the slider scrolls the page.
		...drag.horizontal,
		disabled.base,
		dan.space.slider.y,
	],
	slots: {
		track: 'absolute inset-x-0 top-1/2 -translate-y-1/2',
		// The thumb centers on its value, at `inset-inline-start`, so its center
		// offset mirrors in a right-to-left layout. Each thumb is a button that
		// takes the focus, so its own state gives its rings.
		thumb: [
			'-translate-x-1/2 rtl:translate-x-1/2',
			'hover:not-disabled:scale-110',
			'active:not-disabled:scale-110',
			// The rest width has a gate, so the focus ring keeps its 4 px, as in `kata/slider.ts`.
			'data-invalid:not-focus-visible:ring-2',
			...mode('data-invalid:ring-red-600', 'dark:data-invalid:ring-red-500'),
			...forced.invalid.outset,
			'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus-600 dark:focus-visible:ring-focus-500',
			'focus-visible:focus-hue',
			...forced.ring.outset,
		],
	},
})

/** Recipe variant props for {@link RangeSlider}: the `color` axis of its kata, and the `size` step that the component writes as a density scope. */
export type RangeSliderVariants = Omit<VariantProps<typeof k>, 'color'> & {
	/** The color of the filled part of the track. @defaultValue 'blue' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale>
}

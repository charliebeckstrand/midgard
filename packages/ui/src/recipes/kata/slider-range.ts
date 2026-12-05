import type { ScaleStep } from '../../core/density'
import { defineKata, mode, type VariantProps } from '../../core/recipe'
import { dan, hannou, kasane, sen, ugoki } from '../kiso'
import { scale, slider } from '../kumi/slider'

const { cursor, disabled, drag } = hannou
const { rounded } = kasane
const { css } = ugoki
const { forced, ring } = sen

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
		track: [
			'absolute inset-x-0 top-1/2 -translate-y-1/2',
			rounded.full,
			'bg-(--slider-track)',
			// The inset ring is the edge of the track. The fill is a child of the track, so it covers the ring.
			...ring.line[1].inset,
			'ring-(--slider-track-ring)',
			dan.size.slider.track,
		],
		fill: ['absolute h-full', rounded.full, 'bg-(--slider-fill)', forced.mark],
		thumb: {
			base: [
				'absolute top-1/2',
				rounded.full,
				'-translate-x-1/2 -translate-y-1/2',
				// The thumb sits at `inset-inline-start`, so its center offset mirrors in a right-to-left layout.
				'rtl:translate-x-1/2',
				'bg-white',
				...ring.line[1].outset,
				...mode('ring-zinc-950/50', 'dark:ring-white/50'),
				'shadow-sm',
				forced.mark,
				css.transform,
				'hover:not-disabled:scale-110',
				'active:not-disabled:scale-110',
				// The thumb rings match the native thumb of `Slider` (`sen.ring.thumb` in `kiso/sen/ring.ts`).
				// Tailwind needs literal pseudo-element classes there, so the two lists stay apart.
				'data-invalid:ring-2',
				...mode('data-invalid:ring-red-600', 'dark:data-invalid:ring-red-500'),
				...forced.invalid.outset,
				'focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-focus-600 dark:focus-visible:ring-focus-500',
				'focus-visible:focus-hue',
				...forced.ring.outset,
				dan.size.slider.thumb,
			],
		},
	},
})

/** Recipe variant props for {@link RangeSlider}: the `color` axis of its kata, and the `size` step that the component writes as a density scope. */
export type RangeSliderVariants = Omit<VariantProps<typeof k>, 'color'> & {
	/** The color of the filled part of the track. @defaultValue 'blue' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale>
}

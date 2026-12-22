import type { ScaleStep } from '../../core/density'
import type { VariantProps } from '../../core/recipe'
import { defineKata, mode } from '../../core/recipe'
import { dan, hannou, kokkaku } from '../kiso'
import { scale, slider } from '../kumi/slider'

const { cursor, disabled, drag } = hannou

export { scale }

export const k = defineKata(
	{
		extends: slider,
		/**
		 * The host that takes the pointer. It holds the native input, the track,
		 * and the thumb. Its content box is the track, and the block padding
		 * extends the hit area beyond the visible thumb. `--slider-value` (0-100%)
		 * is set inline.
		 */
		base: [
			// The host isolates the layer of the input, so the input is above only
			// the parts of the slider.
			'group/slider relative isolate block w-full',
			...cursor,
			'select-none',
			// The thumb drags along the track, so a finger keeps the pan along the
			// block axis: a vertical swipe on the slider scrolls the page.
			...drag.horizontal,
			// The host dims with the input, also in a disabled `<fieldset>`.
			disabled.base,
			disabled.host,
			dan.space.slider.y,
		],
		slots: {
			/**
			 * The native range input. It takes the keys, the focus, the form value,
			 * and the semantics. It covers the host above the track and the thumb,
			 * so a screen reader and a hit test find it where the slider is. The host takes each pointer, because the native
			 * range of Chromium moves its value on the touch-down of a swipe that
			 * scrolls the page.
			 */
			input:
				'peer absolute inset-0 z-1 size-full appearance-none opacity-0 outline-none pointer-events-none',
			// The track is in the flow, so the content box of the host is the track.
			track: 'relative block w-full',
			// A native range runs from the inline start, so the fill does too.
			fill: 'start-0 w-(--slider-value)',
			/**
			 * The thumb stays inside the track, as a native thumb does: its start edge
			 * is at the value, less the same share of its own width. The input before
			 * it gives its rings: the focus, the invalid state, and their outlines
			 * under forced colors.
			 */
			thumb: [
				'pointer-events-none',
				'start-(--slider-value) -translate-x-(--slider-value) rtl:translate-x-(--slider-value)',
				'peer-enabled:group-hover/slider:scale-110',
				'peer-enabled:group-active/slider:scale-110',
				// The rest width has a gate, so the focus ring keeps its 4 px on an invalid
				// thumb. The red stays, as on a framed control (`kasane.layers`).
				'peer-data-invalid:peer-not-focus-visible:ring-2',
				...mode('peer-data-invalid:ring-red-600', 'dark:peer-data-invalid:ring-red-500'),
				'forced-colors:peer-data-invalid:outline-solid forced-colors:peer-data-invalid:outline-2',
				'forced-colors:peer-data-invalid:outline-offset-2',
				'peer-focus-visible:ring-4 peer-focus-visible:ring-focus-600 dark:peer-focus-visible:ring-focus-500',
				'peer-focus-visible:focus-hue',
				'forced-colors:peer-focus-visible:outline-solid forced-colors:peer-focus-visible:outline-2',
				'forced-colors:peer-focus-visible:outline-[Highlight] forced-colors:peer-focus-visible:outline-offset-2',
			],
		},
	},
	{ skeleton: kokkaku.slider },
)

/** Recipe variant props for {@link Slider}: the `color` axis of its kata, and the `size` step that the component writes as a density scope. */
export type SliderVariants = Omit<VariantProps<typeof k>, 'color'> & {
	/** The color of the filled part of the track. @defaultValue 'blue' */
	color?: VariantProps<typeof k>['color']
	/** The density step. Omit it to take the step of the nearest density scope. */
	size?: ScaleStep<typeof scale>
}

/**
 * The slider group: the shared structure of `<Slider />` and `<RangeSlider />`.
 * The `base` slot carries the `--slider-track` and `--slider-track-ring`
 * variables, and the `color` axis sets the `--slider-fill` variable. The
 * `track`, `fill`, and `thumb` slots draw the parts of each slider with them.
 * Each unit places the parts, and gives the thumb the rings of its state.
 */

import { defineScale } from '../../../core/density'
import { defineGroup, mode } from '../../../core/recipe'
import { dan, kasane, sen, ugoki } from '../../kiso'

const { rounded } = kasane
const { css } = ugoki
const { forced, ring } = sen

/** The size scale of the sliders: the steps of their padding, track, and thumb. */
export const scale = defineScale(
	dan.space.slider.y,
	dan.size.slider.track,
	dan.space.slider.track.y,
	dan.size.slider.thumb,
)

export const slider = defineGroup({
	/**
	 * The color of the part of the track that is not filled, and the color of the
	 * inset ring of the track. They are the same for each fill color. The ring is
	 * the off ring of a switch: it is the edge of the track, so it keeps a 3:1
	 * contrast against the page in each mode (WCAG 1.4.11).
	 */
	base: mode(
		['[--slider-track:var(--color-zinc-200)]', '[--slider-track-ring:var(--color-zinc-950)]/40'],
		[
			'dark:[--slider-track:var(--color-zinc-700)]',
			'dark:[--slider-track-ring:var(--color-white)]/30',
		],
	),
	/** The color of the filled part of the track: the `zu.marker` shade of each hue. */
	color: {
		zinc: mode(
			'[--slider-fill:var(--color-zinc-600)]',
			'dark:[--slider-fill:var(--color-zinc-400)]',
		),
		red: mode('[--slider-fill:var(--color-red-600)]', 'dark:[--slider-fill:var(--color-red-500)]'),
		amber: mode(
			'[--slider-fill:var(--color-amber-600)]',
			'dark:[--slider-fill:var(--color-amber-600)]',
		),
		green: mode(
			'[--slider-fill:var(--color-green-600)]',
			'dark:[--slider-fill:var(--color-green-600)]',
		),
		blue: mode(
			'[--slider-fill:var(--color-blue-600)]',
			'dark:[--slider-fill:var(--color-blue-500)]',
		),
	},
	slots: {
		/** The track. Its inset ring is the edge of the whole track. */
		track: [
			rounded.full,
			'bg-(--slider-track)',
			...ring.line[1].inset,
			'ring-(--slider-track-ring)',
			dan.size.slider.track,
		],
		/** The filled part of the track. It is a child of the track, so it covers the ring. */
		fill: ['absolute h-full', rounded.full, 'bg-(--slider-fill)', forced.mark],
		/**
		 * The thumb at rest. The ring is the edge of the white thumb, so it keeps a
		 * 3:1 contrast against the page in each mode (WCAG 1.4.11). At the minimum
		 * value the track has no fill, and the ring then marks the thumb.
		 */
		thumb: [
			'absolute top-1/2 -translate-y-1/2',
			rounded.full,
			'bg-white',
			...ring.line[1].outset,
			...mode('ring-zinc-950/50', 'dark:ring-white/50'),
			'shadow-sm',
			forced.mark,
			css.scale,
			dan.size.slider.thumb,
		],
	},
	defaults: { color: 'blue' },
})

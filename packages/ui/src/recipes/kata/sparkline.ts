/**
 * Sparkline kata: the unit of the in-cell trend chart. The root slot is a bare
 * inline box, with no axis. The `svg` slot sizes the SVG at the step of the
 * nearest density scope, at 3:1 on each step (48×16 to 144×48).
 * `color` is the `zu.meter` table, which Progress also reads. The line and the
 * end point read `stroke`, and the bars and the area read `fill`. The area
 * fill sets its own opacity at the render site, so one solid `fill` row serves
 * both.
 */

import { defineScale } from '../../core/density'
import { defineKata } from '../../core/recipe'
import { dan, kokkaku, ugoki, zu } from '../kiso'

export const k = defineKata(
	{
		base: ['inline-block', 'align-middle'],
		slots: { svg: ['block', dan.size.sparkline.width, dan.size.sparkline.base] },
	},
	{
		color: zu.meter,
		/**
		 * The CSS entry of each mark, from the shared data-viz mark family: the same
		 * entries and timings that a chart draws with, so a sparkline and a chart
		 * that enter side by side read as one.
		 */
		entry: ugoki.mark.entry,
		/** The data-viz mark family, whose stagger paces the grow of the bars. */
		motion: ugoki.mark,
		/**
		 * The origin of the grow of a bar: the zero line, at the bottom of a bar
		 * above it (`up`) or at the top of a bar below it (`down`).
		 */
		grow: {
			up: '[transform-box:fill-box] origin-bottom',
			down: '[transform-box:fill-box] origin-top',
		},
		skeleton: kokkaku.sparkline,
	},
)

/** The size scale of {@link Sparkline}: the steps of its box. */
export const scale = defineScale(dan.size.sparkline.base, dan.size.sparkline.width)

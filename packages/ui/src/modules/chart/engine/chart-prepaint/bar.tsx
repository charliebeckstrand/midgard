'use client'

import type { CSSProperties } from 'react'
import { type ChartPaint, paintSlot, rawColor } from '../chart-color/paint'
import { BAR_END_RADIUS } from '../chart-constants'
import type { BarMark } from '../chart-geometry/bar'
import { barClass } from '../chart-marks/bar'
import { textureStyle } from '../chart-pattern-defs'
import { useChartMarkEmphasis } from '../context'
import type { ChartTexture } from '../use-chart-texture'
import { between, cssLength, type FittedPart } from './engine'

/**
 * One bar of the prepaint, from its baseline end to its data end. The round
 * end keeps its radius in px, so the fit places the ends of the bar.
 *
 * @internal
 */
export type BarPart = {
	kind: 'bar'
	/** The own index of the series, for the emphasis. */
	series: number
	datum: number
	paint: ChartPaint
	/** Whether the data end is the top. */
	up: boolean
	at: { x: number; x1: number; top: number; bottom: number }
}

/**
 * The bars of a vertical chart, series by series, as the plain bars draw them.
 *
 * @param marks - The bars, series-major, as `barMarks` gives them.
 * @param series - The paint and the own index of each series, aligned with
 * `marks`, as the bar marks take them.
 * @internal
 */
export function barParts(
	marks: (BarMark | null)[][],
	{ paints, indices }: { paints: readonly ChartPaint[]; indices: readonly number[] },
): BarPart[] {
	return marks.flatMap((row, slot) => {
		const paint = paints[slot]

		if (!paint) return []

		return row.flatMap((bar, datum): BarPart[] =>
			bar
				? [
						{
							kind: 'bar',
							series: indices[slot] ?? slot,
							datum,
							paint,
							up: bar.positive,
							at: { x: bar.x, x1: bar.x1, top: bar.top, bottom: bar.bottom },
						},
					]
				: [],
		)
	})
}

/**
 * The view of a bar, in two `rect`s that take their geometry from CSS. The
 * first rounds each corner with `rx`, and the second squares the baseline end
 * again: the data end stays round, as on the measured bar. A clip would cut the
 * overhang of one `rect`, but a clip changes the antialiasing of the edges.
 *
 * @internal
 */
export function BarView({ part, texture }: { part: FittedPart<BarPart>; texture: ChartTexture }) {
	const { lit } = useChartMarkEmphasis()

	const { x: start, x1: end, top, bottom } = part.at

	const thickness = between(start, end)

	const length = between(top, bottom)

	// The radius of the data end, as `endRadius` gives it to the measured bar.
	const r = `min(${BAR_END_RADIUS}px, ${cssLength(length)}, ${cssLength(thickness)} / 2)`

	const tile = texture.fillFor(paintSlot(part.paint))

	const x = cssLength(start)

	const width = cssLength(thickness)

	const round = { x, y: cssLength(top), width, height: cssLength(length), rx: r }

	const square = {
		x,
		y: part.up ? `calc(${cssLength(bottom)} - ${r})` : cssLength(top),
		width,
		height: r,
	}

	return (
		<g
			data-slot="chart-bar"
			fill={rawColor(part.paint)}
			style={textureStyle(tile)}
			className={barClass(part.paint, !lit(part.series, part.datum), texture.active, tile)}
		>
			<rect style={round as CSSProperties} />
			<rect style={square as CSSProperties} />
		</g>
	)
}

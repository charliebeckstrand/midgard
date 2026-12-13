'use client'

import type { CSSProperties } from 'react'
import type { PlotPaint } from '../../../../plot/color/paint'
import { paintSlot, rawColor } from '../../../../plot/color/paint'
import { BAR_END_RADIUS, SEGMENT_GAP_LIMIT } from '../chart-constants'
import type { BarEnds, BarMark, BarValueLabels } from '../chart-geometry/bar'
import { barClass, barLabelInk } from '../chart-marks/bar'
import type { ChartOrientation } from '../chart-orientation'
import { textureStyle } from '../chart-texture-defs'
import { useChartMarkEmphasis } from '../context'
import type { ChartTexture } from '../use-chart-texture'
import type { FittedPart } from './engine'
import { between, cssLength } from './engine'
import type { LabelPart } from './label'
import { labelPart } from './label'

/**
 * One bar of the prepaint: its full span, as the hit span of the measured bar,
 * and how its path ends. The view insets the ends and rounds the data end in
 * CSS, so the fit places only the edges of the span.
 *
 * @internal
 */
export type BarPart = {
	kind: 'bar'
	/** The own index of the series, for the emphasis. */
	series: number
	datum: number
	paint: PlotPaint
	/** Which way the bar grows. */
	orientation: ChartOrientation
	/** Whether the data end is past the baseline on the positive side: up, or to the right. */
	positive: boolean
	ends: BarEnds
	at: { x: number; x1: number; top: number; bottom: number }
}

/**
 * The bars of a chart, series by series, as the plain bars draw them. A bar
 * with no ends, such as a cell bar, has no part.
 *
 * @param marks - The bars, series-major, as `barMarks` or `stackedBarMarks`
 * gives them.
 * @param series - The paint and the own index of each series, aligned with
 * `marks`, as the bar marks take them.
 * @param orientation - Which way the bars grow.
 * @internal
 */
export function barParts(
	marks: (BarMark | null)[][],
	{ paints, indices }: { paints: readonly PlotPaint[]; indices: readonly number[] },
	orientation: ChartOrientation,
): BarPart[] {
	return marks.flatMap((row, slot) => {
		const paint = paints[slot]

		if (!paint) return []

		return row.flatMap((bar, datum): BarPart[] =>
			bar?.ends
				? [
						{
							kind: 'bar',
							series: indices[slot] ?? slot,
							datum,
							paint,
							orientation,
							positive: bar.positive,
							ends: bar.ends,
							at: { x: bar.x, x1: bar.x1, top: bar.top, bottom: bar.bottom },
						},
					]
				: [],
		)
	})
}

/**
 * The inset of one end of a bar in CSS: its gap, times the share of its gaps
 * that the bar keeps at its `length`, as `gapShare` gives it.
 *
 * @internal
 */
function endInset(gap: number, gaps: number, length: string): string {
	if (gap === 0) return '0px'

	return `min(${gap}px, ${length} * ${(SEGMENT_GAP_LIMIT * gap) / gaps})`
}

/**
 * The view of a bar, in `rect`s that take their geometry from CSS. The value
 * axis insets the ends of the span by their gaps. A bar with a round end draws
 * two `rect`s: the first rounds each corner with `rx`, and the second squares
 * the base end again, so the data end stays round, as on the measured bar. A
 * clip would cut the overhang of one `rect`, but a clip changes the
 * antialiasing of the edges. An inner segment of a stack draws one square
 * `rect`.
 *
 * @internal
 */
export function BarView({ part, texture }: { part: FittedPart<BarPart>; texture: ChartTexture }) {
	const { lit } = useChartMarkEmphasis()

	const { x, x1, top, bottom } = part.at

	const { rounded, gap } = part.ends

	const vertical = part.orientation === 'vertical'

	// The span along the value axis and the slot across the band axis.
	const [low, high] = vertical ? [top, bottom] : [x, x1]

	const [across, acrossEnd] = vertical ? [x, x1] : [top, bottom]

	const span = cssLength(between(low, high))

	// The data end is the low edge for a bar up, and for a bar to the left.
	const dataLow = vertical === part.positive

	const gaps = gap.base + gap.data

	const lowInset = endInset(dataLow ? gap.data : gap.base, gaps, span)

	const highInset = endInset(dataLow ? gap.base : gap.data, gaps, span)

	const start = `calc(${cssLength(low)} + ${lowInset})`

	const length = `calc(${span} - ${lowInset} - ${highInset})`

	const thickness = cssLength(between(across, acrossEnd))

	// A box from a start and a length on the value axis, over the slot.
	const box = (from: string, size: string) =>
		(vertical
			? { x: cssLength(across), y: from, width: thickness, height: size }
			: { x: from, y: cssLength(across), width: size, height: thickness }) as CSSProperties

	const tile = texture.fillFor(paintSlot(part.paint))

	// The radius of the data end, as `endRadius` gives it to the measured bar.
	const r = `min(${BAR_END_RADIUS}px, ${length}, ${thickness} / 2)`

	// The base end: high under a data end that is low, else low.
	const capStart = dataLow ? `calc(${start} + ${length} - ${r})` : start

	return (
		<g
			data-slot="chart-bar"
			fill={rawColor(part.paint)}
			style={textureStyle(tile)}
			className={barClass(part.paint, !lit(part.series, part.datum), texture.active, tile)}
		>
			<rect style={rounded ? { ...box(start, length), rx: r } : box(start, length)} />

			{rounded && <rect style={box(capStart, r)} />}
		</g>
	)
}

/**
 * The value labels of the bars as prepaint labels, in the ink that the
 * measured labels take ({@link barLabelInk}). A bar chart and a combo chart
 * share it.
 *
 * @param paints - The paint of each bar series, aligned with the series of `values`.
 * @param indices - The own index of each bar series, aligned the same way.
 * @internal
 */
export function barValueParts(
	values: BarValueLabels,
	{ paints, indices }: { paints: PlotPaint[]; indices: number[] },
): LabelPart[] {
	const outside = values.placement === 'outside'

	return values.labels.map((label) => {
		const ink = barLabelInk(paints[label.series], outside)

		return labelPart(label, {
			slot: 'chart-bar-label',
			className: ink.className,
			color: ink.fill,
			anchor: 'middle',
			text: label.text,
			mark: { series: indices[label.series] ?? label.series, datum: label.datum },
		})
	})
}

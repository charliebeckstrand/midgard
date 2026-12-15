'use client'

import type { CSSProperties } from 'react'
import { cn } from '../../../../core/cn'
import type { PlotPaint } from '../../../../plot/color/paint'
import { paintSlot, rawColor } from '../../../../plot/color/paint'
import { rangeKeys } from '../../../../utilities/range-keys'
import { BAR_END_RADIUS, MARK_GAP, SEGMENT_GAP_LIMIT } from '../chart-constants'
import type { BarEnds, BarMark, BarValueLabels } from '../chart-geometry/bar'
import { CELL_RADIUS } from '../chart-geometry/heatmap'
import { barClass, barLabelInk } from '../chart-marks/bar'
import type { ChartOrientation } from '../chart-orientation'
import { textureStyle } from '../chart-texture-defs'
import { useChartMarkEmphasis } from '../context'
import type { ChartTexture } from '../use-chart-texture'
import type { DrawingLength, FittedPart } from './engine'
import { between, cssLength } from './engine'
import type { LabelPart } from './label'
import { labelPart } from './label'

/** How a bar of the prepaint draws: the ends of a plain bar, or the count of the cells of a cell bar. @internal */
type BarShape = { ends: BarEnds; cells?: undefined } | { cells: number; ends?: undefined }

/**
 * One bar of the prepaint: its full span, as the hit span of the measured bar,
 * and how its path ends, or the count of the cells of a cell bar. The view
 * insets the ends and rounds the data end in CSS, or splits the span into its
 * cells in CSS, so the fit places only the edges of the span.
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
	at: { x: number; x1: number; top: number; bottom: number }
} & BarShape

/** The {@link BarShape} of a bar, or `null` for a bar with neither, which draws nothing. @internal */
function barShape(bar: BarMark): BarShape | null {
	if (bar.ends) return { ends: bar.ends }

	return bar.cells ? { cells: bar.cells } : null
}

/**
 * The bars of a chart, series by series, as the plain bars and the cell bars
 * draw them.
 *
 * @param marks - The bars, series-major, as `barMarks`, `stackedBarMarks`,
 * `cellBarMarks`, or `stackedCellBarMarks` gives them.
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

		return row.flatMap((bar, datum): BarPart[] => {
			const shape = bar && barShape(bar)

			if (!bar || !shape) return []

			return [
				{
					kind: 'bar',
					series: indices[slot] ?? slot,
					datum,
					paint,
					orientation,
					positive: bar.positive,
					...shape,
					at: { x: bar.x, x1: bar.x1, top: bar.top, bottom: bar.bottom },
				},
			]
		})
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

	const tile = texture.fillFor(paintSlot(part.paint))

	return (
		<g
			data-slot="chart-bar"
			fill={rawColor(part.paint)}
			style={textureStyle(tile)}
			className={barClass(part.paint, !lit(part.series, part.datum), texture.active, tile)}
		>
			{part.ends ? (
				<BarRects
					at={part.at}
					ends={part.ends}
					orientation={part.orientation}
					positive={part.positive}
				/>
			) : (
				<CellRun at={part.at} count={part.cells} orientation={part.orientation} />
			)}
		</g>
	)
}

/** The span of a bar or of a track in the prepaint, as the fit places it. @internal */
export type SpanAt = {
	x: DrawingLength
	x1: DrawingLength
	top: DrawingLength
	bottom: DrawingLength
}

/**
 * The span of `at` along the value axis and the slot across the band axis.
 *
 * @internal
 */
function spanAxes({ x, x1, top, bottom }: SpanAt, orientation: ChartOrientation) {
	return orientation === 'vertical'
		? { along: [top, bottom] as const, across: [x, x1] as const }
		: { along: [x, x1] as const, across: [top, bottom] as const }
}

/**
 * The rects of a plain bar ({@link BarView}).
 *
 * @internal
 */
function BarRects({
	at,
	ends,
	orientation,
	positive,
}: {
	at: SpanAt
	ends: BarEnds
	orientation: ChartOrientation
	positive: boolean
}) {
	const { rounded, gap } = ends

	const vertical = orientation === 'vertical'

	const {
		along: [low, high],
		across: [across, acrossEnd],
	} = spanAxes(at, orientation)

	const span = cssLength(between(low, high))

	// The data end is the low edge for a bar up, and for a bar to the left.
	const dataLow = vertical === positive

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

	// The radius of the data end, as `endRadius` gives it to the measured bar.
	const r = `min(${BAR_END_RADIUS}px, ${length}, ${thickness} / 2)`

	// The base end: high under a data end that is low, else low.
	const capStart = dataLow ? `calc(${start} + ${length} - ${r})` : start

	return (
		<>
			<rect style={rounded ? { ...box(start, length), rx: r } : box(start, length)} />

			{rounded && <rect style={box(capStart, r)} />}
		</>
	)
}

/**
 * The size and the corner of each square of a {@link CellRun}, from the
 * lengths of the run.
 *
 * @internal
 */
const CELL_SQUARE =
	'*:[width:var(--cell-side)] *:[height:var(--cell-side)] *:[rx:var(--cell-radius)]'

/**
 * The place of each square of a {@link CellRun}, from the lengths of the run
 * and the index of the square (`--cell`), for each orientation.
 *
 * @internal
 */
const CELL_PLACE: Record<ChartOrientation, string> = {
	vertical:
		'*:[x:var(--cell-across)] *:[y:calc(var(--cell-along)_+_var(--cell)_*_var(--cell-pitch))]',
	horizontal:
		'*:[x:calc(var(--cell-along)_+_var(--cell)_*_var(--cell-pitch))] *:[y:var(--cell-across)]',
}

/**
 * The squares of a run of cells, as `cellRun` draws them. The span splits into
 * `count` equal slots along the value axis. Each slot holds one square,
 * centered in the slot and across the span. The side is the pitch less the
 * gap, but not more than the thickness of the span, as `cellGrid` gives it.
 * The corner radius is a quarter of the side, but not more than the radius of
 * a cell. Each is a `min()` in CSS, so a step does not split where the side
 * changes from the pitch to the thickness. A cell bar and the track of cell
 * bars draw it.
 *
 * @internal
 */
export function CellRun({
	at,
	count,
	orientation,
}: {
	at: SpanAt
	count: number
	orientation: ChartOrientation
}) {
	const {
		along: [low, high],
		across: [across, acrossEnd],
	} = spanAxes(at, orientation)

	const thickness = cssLength(between(across, acrossEnd))

	const pitch = `calc(${cssLength(between(low, high))} / ${count})`

	const side = `max(1px, min(${thickness}, var(--cell-pitch) - ${MARK_GAP}px))`

	// The run sets each length once, and each square reads them with its index,
	// so a long run keeps its markup short.
	const run = {
		'--cell-pitch': pitch,
		'--cell-side': side,
		'--cell-radius': `min(${CELL_RADIUS}px, var(--cell-side) / 4)`,
		'--cell-across': `calc(${cssLength(across)} + (${thickness} - var(--cell-side)) / 2)`,
		'--cell-along': `calc(${cssLength(low)} + (var(--cell-pitch) - var(--cell-side)) / 2)`,
	} as CSSProperties

	return (
		<g style={run} className={cn(CELL_SQUARE, CELL_PLACE[orientation])}>
			{rangeKeys(count, 'cell').map((key, index) => (
				<rect key={key} style={{ '--cell': index } as CSSProperties} />
			))}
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

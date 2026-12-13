'use client'

import { useMemo } from 'react'
import { useStableValue } from '../../../hooks/use-stable-value'
import type { AccessibleName } from '../../../types/accessible-name'
import { sameElements } from '../../../utilities/same-elements'
import type { BarChartProps } from '../bar-chart'
import type { CartesianDrawing } from '../engine/chart-cartesian/drawing'
import { barProjection } from '../engine/chart-cartesian/series'
import { MARK_GAP } from '../engine/chart-constants'
import { ChartCartesianFrame } from '../engine/chart-frame/cartesian'
import type { BarMark } from '../engine/chart-geometry/bar'
import { barBoxes, barMarks, barValueHeadroom, valueLabelBoxes } from '../engine/chart-geometry/bar'
import { valueLabelHeadroom } from '../engine/chart-geometry/label'
import type { ChartLineSeries, LineInterpolation } from '../engine/chart-geometry/line'
import { buildLineSeries } from '../engine/chart-geometry/line'
import { barMarkAt, washMarkAt } from '../engine/chart-hit-test'
import { ChartBarMarks, ChartBarValueLabels } from '../engine/chart-marks/bar'
import { ChartLineMarks } from '../engine/chart-marks/line'
import type { BarValueOptions } from '../engine/chart-plot-text'
import { barValues } from '../engine/chart-plot-text'
import { barParts, barValueParts } from '../engine/chart-prepaint/bar'
import type { PrepaintMarks } from '../engine/chart-prepaint/cartesian'
import { lineParts } from '../engine/chart-prepaint/lines'
import type { ValueHeadroom } from '../engine/chart-scale'
import type { ChartValueLabelOptions } from '../engine/chart-value-labels'
import type { ChartMarkRef } from '../engine/context'
import type {
	CartesianFrameProps,
	ChartBaseProps,
	ChartSeries,
	ComboChartSeries,
} from '../engine/types'
import { useChartCartesian } from '../engine/use-chart-cartesian'

/**
 * Props for {@link ComboChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`, so assistive tech needs a
 * name for it.
 */
export type ComboChartProps<T = never> = AccessibleName &
	Omit<ChartBaseProps<T>, 'aria-label' | 'aria-labelledby' | 'aspectRatio' | 'legend'> &
	CartesianFrameProps & {
		/** The series to plot, each drawn as bars, a line, or a filled area; slot colors follow this order. */
		series: ComboChartSeries<T>[]
		/**
		 * Marks every line and area point with a filled dot. While bars draw, each
		 * dot also takes a ring in the surface color, so it stays clear where it
		 * crosses a bar.
		 * @defaultValue false
		 */
		points?: boolean
		/**
		 * Connect the line and area series with straight segments or a rounded
		 * monotone curve.
		 * @defaultValue 'linear'
		 */
		interpolation?: LineInterpolation
		/**
		 * Draw selective value labels (the `endpoints` and / or `extremes` of the
		 * line or area series, bars excluded), with overlaps dropped by priority.
		 * These labels show only while the chart shows exactly one line or area
		 * series. With `references`, each reference rule's label and value draw on
		 * it in place of its hover tooltip. Off by default; the tooltip and data table
		 * carry the full readout.
		 *
		 * `values` draws the value of each bar, as the `labels.values` of
		 * {@link BarChart} does. The values sit inside the bars where all fit
		 * there, else past the ends where all fit there, else not at all. They
		 * draw over the washes and the lines, and a point label that meets one
		 * drops.
		 */
		labels?: ChartValueLabelOptions & Pick<NonNullable<BarChartProps<T>['labels']>, 'values'>
	}

/** The drawn geometry {@link comboMarkAt} resolves the pointer against. @internal */
type ComboMarks = {
	areas: ChartLineSeries[]
	/** The zero line that each area wash closes on, by its position in `areas`. */
	areaBase: (order: number) => number
	/** Series-major bar marks, with each bar series' own index alongside. */
	bars: (BarMark | null)[][]
	barIndices: number[]
}

/**
 * The combo's pointer-to-mark resolution off the thin marks. The frame catches
 * the lines and the top edges of the areas first (`lineHits`), with the
 * reference rules, so this reads the fills alone. They resolve by containment,
 * with the wash winning the bar it covers, as the wash draws over the bars.
 *
 * @internal
 */
function comboMarkAt(marks: ComboMarks, x: number, y: number): ChartMarkRef | null {
	const { areas, areaBase, bars, barIndices } = marks

	const area = washMarkAt(areas, areaBase, x, y)

	if (area) return area

	const bar = barMarkAt(bars, x, y, MARK_GAP)

	return bar && { series: barIndices[bar.series] ?? bar.series, datum: bar.datum }
}

/**
 * The room past the data that both the point labels and the bar values need:
 * the wider room at each end.
 *
 * @internal
 */
function widerHeadroom(
	a: ValueHeadroom | undefined,
	b: ValueHeadroom | undefined,
): ValueHeadroom | undefined {
	if (!a || !b) return a ?? b

	return { ceiling: Math.max(a.ceiling, b.ceiling), floor: Math.max(a.floor, b.floor) }
}

/**
 * A bar series takes a rect swatch, and a line or an area series a line swatch.
 * One function, so the series memo of the chart holds.
 *
 * @internal
 */
function comboSwatch<T>(entry: ChartSeries<T>): 'rect' | 'line' {
	return 'type' in entry && entry.type === 'bar' ? 'rect' : 'line'
}

/** The options of a combo chart that its geometry reads. @internal */
type GeometryOptions<T> = {
	/** The mark type of each series, by its index. */
	types: readonly ComboChartSeries<T>['type'][]
	interpolation: LineInterpolation
	points: boolean
}

/**
 * The marks of a combo chart in a drawing, each kind built off the one drawn
 * list so that their indices stay aligned: the bars, the area washes, and the
 * lines. The measured marks and the prepaint read the same geometry.
 *
 * @internal
 */
function markGeometry<T>(
	drawing: CartesianDrawing,
	{ types, interpolation, points }: GeometryOptions<T>,
) {
	const { drawn, bandPositions: xs } = drawing

	const pick = (type: ComboChartSeries<T>['type']) =>
		drawn.filter((entry) => types[entry.meta.index] === type)

	const barEntries = pick('bar')

	const lineEntries = pick('line')

	const areaEntries = pick('area')

	const projection = barProjection(barEntries, drawing.baseline)

	return {
		areaEntries,
		bars: barMarks(
			barEntries.map((entry) => entry.meta.values),
			drawing.band,
			projection.map,
			projection.baseline,
		),
		lines: buildLineSeries(lineEntries, xs, drawing.floor, interpolation, points),
		// Each wash closes on the zero line of its own axis, as an AreaChart wash
		// does. A negative bar or a domain pinned below zero lifts that line off
		// the floor.
		areas: areaEntries.flatMap((entry) =>
			buildLineSeries([entry], xs, entry.baseline, interpolation, points),
		),
		barEntries,
		barPaints: barEntries.map((entry) => entry.meta.paint),
		// The bar series' own indices, aligned to `bars`, so the isolation keys on
		// the series identity rather than the bar's slot among the picked bar series.
		barIndices: barEntries.map((entry) => entry.meta.index),
	}
}

/**
 * The marks of a combo chart as prepaint marks: the bars, then the washes,
 * then the lines, as the chart draws them. The bars take their boxes in the
 * plot, and the lines and the washes carry the point labels.
 *
 * @internal
 */
function prepaintMarks(
	{ bars, barEntries, areas, lines, barPaints, barIndices }: ReturnType<typeof markGeometry>,
	drawing: CartesianDrawing,
	options: BarValueOptions,
): PrepaintMarks | null {
	const stroke = bars.length > 0

	const washes = lineParts(areas, drawing, { fill: true, stroke })

	const strokes = lineParts(lines, drawing, { fill: false, stroke })

	if (!washes || !strokes) return null

	const values = barValues(bars, barEntries, drawing, options)

	return {
		parts: [
			...barParts(bars, { paints: barPaints, indices: barIndices }, drawing.orientation),
			...washes,
			...strokes,
		],
		text: barValueParts(values, { paints: barPaints, indices: barIndices }),
		occupants: [...barBoxes(bars, barIndices, options.hidden), ...valueLabelBoxes(values)],
		lines: [...areas, ...lines],
	}
}

/**
 * A combined bar, line, and area chart: one shared value axis by default, with
 * a second on request. A series carrying `axis: 'y2'` reads the secondary scale
 * the chart's `axes.y2` config shapes. A count therefore plots beside a currency
 * at its natural size. Bars sit at the back, the translucent area washes ride
 * over them, and lines draw on top. Every series reads a zero-baseline domain,
 * and each area wash closes on the zero line of its axis, as an
 * {@link AreaChart} wash does.
 * The frame is the cartesian standard: axes, grid, legend, hover tooltip, and
 * the visually-hidden data table. The tooltip snaps when the `crosshair` snaps.
 *
 * @remarks Under `animate`, the bars rise, the area washes fade, and the lines
 * draw together: one synchronized reveal across the x and y motions. Focus the
 * plot to drive the crosshair and tooltip by keyboard. The band-axis arrows step
 * categories, and the value-axis arrows cycle each category's series values,
 * both axes' points interleaved in screen order. A reference line joins that
 * value-axis roving, receding the marks when the cursor reaches it.
 * @example
 * ```tsx
 * <ComboChart
 *   aria-label="Shipments and exception rate by week"
 *   data={weeks}
 *   series={[
 *     { type: 'area', xKey: 'week', yKey: 'shipments', yName: 'Shipments' },
 *     { type: 'line', xKey: 'week', yKey: 'exceptions', yName: 'Exceptions', axis: 'y2' },
 *   ]}
 *   axes={{ y2: { title: 'Exceptions' } }}
 * />
 * ```
 */
export function ComboChart<T>(props: ComboChartProps<T>) {
	const { series, animate = false, points = false, interpolation = 'linear', labels } = props

	const chart = useChartCartesian(props, {
		zeroBaseline: true,
		categoryRule: 'zero',
		swatch: comboSwatch,
		points,
		// Reserve the room the point labels need past the data extremes. Only the
		// visible line and area series carry labels, so only they count toward the
		// single-series gate. The room widens the value axis the bars share.
		valueHeadroom: (visible, format) =>
			widerHeadroom(
				valueLabelHeadroom(
					labels,
					visible.filter((meta) => series[meta.index]?.type !== 'bar').length,
				),
				labels?.values
					? barValueHeadroom(
							visible.flatMap((meta) =>
								series[meta.index]?.type === 'bar'
									? meta.values.flatMap((value) =>
											value === null ? [] : [format(value, meta.axis)],
										)
									: [],
							),
							'vertical',
						)
					: undefined,
			),
	})

	// Spark needs no gate here: the frame renders the drawing pointer-inert, and
	// the crosshair, hit layer, value labels, and reference hovers stand
	// themselves down through ChartTierContext.

	// The mark type of each series, held while each keeps its type, so that the
	// geometry below keeps its identity on a render with a new `series` literal.
	const types = useStableValue(
		series.map((entry) => entry.type),
		sameElements,
	)

	// The geometry keeps its identity while the drawing keeps its own, so the
	// memos of the marks hold on a parent render.
	const geometry = useMemo(
		() => markGeometry(chart.drawing, { types, interpolation, points }),
		[chart.drawing, types, interpolation, points],
	)

	const { areaEntries, barEntries, bars, lines, areas, barPaints, barIndices } = geometry

	const { formatAxisValue, hidden } = chart

	const valueOptions = useMemo(
		() => ({ values: labels?.values, stacked: false, formatAxisValue, hidden }),
		[labels?.values, formatAxisValue, hidden],
	)

	const barLabels = useMemo(
		() => barValues(bars, barEntries, chart.drawing, valueOptions),
		[bars, barEntries, chart.drawing, valueOptions],
	)

	// The hit test reads each wash down to the same zero line.
	const areaBase = (order: number) => areaEntries[order]?.baseline ?? chart.floor

	// Stroke the line and area dots wherever bars sit behind them; with the bars
	// hidden the curves stand alone and the dots need no stroke.
	const stroke = bars.length > 0

	// Bars sit at the back, then the translucent area washes over them (a wash
	// behind opaque bars would vanish wherever the area falls short of them), and
	// then the lines ride on top.
	const marks = (
		<>
			<ChartBarMarks
				marks={bars}
				animate={animate}
				paints={barPaints}
				indices={barIndices}
				texture={chart.tex}
				hidden={chart.hidden}
				onExitComplete={chart.landSeries}
			/>

			<ChartLineMarks
				list={areas}
				animate={animate}
				fill={true}
				stroke={stroke}
				texture={chart.tex}
				plot={chart.plot}
				hidden={chart.hidden}
				onExitComplete={chart.landSeries}
			/>

			<ChartLineMarks
				list={lines}
				animate={animate}
				fill={false}
				stroke={stroke}
				plot={chart.plot}
				hidden={chart.hidden}
				onExitComplete={chart.landSeries}
			/>

			{/* The bar values draw over the washes and the lines, which would hide them. */}
			<ChartBarValueLabels
				labels={barLabels.labels}
				outside={barLabels.placement === 'outside'}
				paints={barPaints}
				indices={barIndices}
				animate={animate}
			/>
		</>
	)

	return (
		<ChartCartesianFrame
			{...props}
			chart={chart}
			fullscreen={<ComboChart {...props} />}
			marks={marks}
			// A texture tile would stretch with the box that scales the washes.
			prepaint={
				chart.tex.active && areas.length > 0
					? undefined
					: (drawing) =>
							prepaintMarks(
								markGeometry(drawing, { types, interpolation, points }),
								drawing,
								valueOptions,
							)
			}
			markAt={(x, y) => comboMarkAt({ areas, areaBase, bars, barIndices }, x, y)}
			bars={(index) => types[index] === 'bar'}
			occupants={[...barBoxes(bars, barIndices, chart.hidden), ...valueLabelBoxes(barLabels)]}
			// The point labels ride the line and area series only. The bars take their own values (`labels.values`).
			valueLabels={[...areas, ...lines]}
			lineHits
		/>
	)
}

'use client'

import { useMemo } from 'react'
import type { CartesianDrawing } from '../engine/chart-cartesian/drawing'
import { ChartCartesianFrame } from '../engine/chart-frame/cartesian'
import { valueLabelHeadroom } from '../engine/chart-geometry/label'
import type { ChartLineSeries, LineInterpolation } from '../engine/chart-geometry/line'
import { buildLineSeries } from '../engine/chart-geometry/line'
import { washMarkAt } from '../engine/chart-hit-test'
import { ChartLineMarks } from '../engine/chart-marks/line'
import type { PrepaintMarks } from '../engine/chart-prepaint/cartesian'
import { lineParts } from '../engine/chart-prepaint/lines'
import type { ChartValueLabelOptions } from '../engine/chart-value-labels'
import type { CartesianChartProps } from '../engine/types'
import { useChartCartesian } from '../engine/use-chart-cartesian'

/**
 * Props for {@link LineChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`, so assistive tech needs a
 * name for it.
 */
export type LineChartProps<T = never> = CartesianChartProps<T> & {
	/**
	 * Marks every plotted point with a filled dot. Points isolated between gaps
	 * always get one: they'd be invisible otherwise.
	 * @defaultValue false
	 */
	points?: boolean
	/**
	 * Fills the region under each line with a translucent wash.
	 * @defaultValue false
	 */
	fill?: boolean
	/**
	 * Connect points with straight segments or a rounded monotone curve that
	 * never overshoots the data.
	 * @defaultValue 'linear'
	 */
	interpolation?: LineInterpolation
	/**
	 * Draw selective value labels: the `endpoints` and / or `extremes` of the
	 * series, placed clear of the marks with overlaps dropped by priority. These
	 * labels show only while the chart shows exactly one series. With
	 * `references`, each reference rule's label and value draw on it in place of
	 * its hover tooltip. Off by default; the tooltip and data table carry the full readout.
	 */
	labels?: ChartValueLabelOptions
}

/** Every line series takes a line swatch. One function, so the series memo of the chart holds. @internal */
const LINE_SWATCH = () => 'line' as const

/** The options of a line chart that its geometry reads. @internal */
type GeometryOptions = { interpolation: LineInterpolation; points: boolean }

/**
 * The lines of a line chart in a drawing. One list of band centers serves each
 * series, because they all span the same categories. The measured marks and
 * the prepaint read the same geometry.
 *
 * @internal
 */
function markGeometry(
	drawing: CartesianDrawing,
	{ interpolation, points }: GeometryOptions,
): ChartLineSeries[] {
	return buildLineSeries(drawing.drawn, drawing.bandPositions, drawing.floor, interpolation, points)
}

/**
 * The lines of a line chart as prepaint marks. Each wash closes on the floor
 * of the plot, and the lines carry the point labels.
 *
 * @internal
 */
function prepaintMarks(
	list: ChartLineSeries[],
	drawing: CartesianDrawing,
	fill: boolean,
): PrepaintMarks | null {
	const parts = lineParts(list, drawing, { fill, floored: true })

	return parts && { parts, lines: list }
}

/**
 * A multi-series line chart on the shared cartesian frame. It draws 2px
 * round-joined lines that break at missing values, plus an optional area wash
 * and point markers. It also carries a hover tooltip that reads every series at
 * the pointed category, and a visually-hidden data table for assistive tech.
 * The tooltip snaps when the `crosshair` snaps.
 *
 * @remarks The value domain follows the data; pin `min` / `max` to compare
 * charts on one scale. The legend and the tooltip list the series top to
 * bottom by where each line ends on its own axis, not in the `series` order.
 * Focus the plot to drive the crosshair and tooltip by
 * keyboard: the band-axis arrows step categories, the value-axis arrows cycle
 * each category's series values. A reference line joins that value-axis roving,
 * receding the marks when the cursor reaches it. `labels.references` drawing its
 * label on it stands in for the hover and drops the rove.
 * @example
 * ```tsx
 * <LineChart
 *   aria-label="Signups per week"
 *   data={weeks}
 *   series={[{ xKey: 'week', yKey: 'signups', yName: 'Signups' }]}
 *   fill
 * />
 * ```
 */
export function LineChart<T>(props: LineChartProps<T>) {
	const { animate = false, points = false, fill = false, interpolation = 'linear', labels } = props

	const chart = useChartCartesian(props, {
		zeroBaseline: false,
		swatch: LINE_SWATCH,
		legendByValue: true,
		points,
		// Reserve the room the point labels need past the data extremes, so a
		// label at an edge sits clear of the line rather than flip onto it.
		valueHeadroom: (visible) => valueLabelHeadroom(labels, visible.length),
	})

	// Spark needs no gate here: the frame renders the drawing pointer-inert, and
	// the crosshair, hit layer, value labels, and reference hovers stand
	// themselves down through ChartTierContext.
	const list = useMemo(
		() => markGeometry(chart.drawing, { interpolation, points }),
		[chart.drawing, interpolation, points],
	)

	const marks = (
		<ChartLineMarks
			list={list}
			animate={animate}
			fill={fill}
			texture={chart.tex}
			plot={chart.plot}
			hidden={chart.hidden}
			onExitComplete={chart.landSeries}
		/>
	)

	return (
		<ChartCartesianFrame
			{...props}
			chart={chart}
			fullscreen={<LineChart {...props} />}
			marks={marks}
			// A texture tile would stretch with the box that scales the washes.
			prepaint={
				fill && chart.tex.active
					? undefined
					: (drawing) =>
							prepaintMarks(markGeometry(drawing, { interpolation, points }), drawing, fill)
			}
			// The frame catches the lines themselves (`lineHits`). Off every line, a
			// filled chart reads the wash under the pointer.
			markAt={(x, y) => (fill ? washMarkAt(list, chart.floor, x, y) : null)}
			valueLabels={list}
			lineHits
		/>
	)
}

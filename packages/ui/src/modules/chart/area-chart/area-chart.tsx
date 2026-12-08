'use client'

import { useMemo } from 'react'
import type { CartesianDrawing } from '../engine/chart-cartesian/drawing'
import type { DrawnSeries } from '../engine/chart-cartesian/series'
import type { ChartCrosshairOptions } from '../engine/chart-crosshair'
import { ChartCartesianFrame } from '../engine/chart-frame/cartesian'
import type { StackedAreaGeometry } from '../engine/chart-geometry/area'
import { stackedAreas } from '../engine/chart-geometry/area'
import { valueLabelHeadroom } from '../engine/chart-geometry/label'
import type {
	ChartLineSeries,
	LineInterpolation,
	LineSeriesGeometry,
} from '../engine/chart-geometry/line'
import { lineGeometry } from '../engine/chart-geometry/line'
import { washMarkAt } from '../engine/chart-hit-test'
import { ChartLineMarks } from '../engine/chart-marks/line'
import type { PrepaintMarks } from '../engine/chart-prepaint/cartesian'
import { lineParts } from '../engine/chart-prepaint/lines'
import { categoryStops } from '../engine/chart-snap'
import type { ChartValueLabelOptions } from '../engine/chart-value-labels'
import type { CartesianChartProps } from '../engine/types'
import { useChartCartesian } from '../engine/use-chart-cartesian'

/**
 * Props for {@link AreaChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`, so assistive tech needs a
 * name for it.
 */
export type AreaChartProps<T = never> = CartesianChartProps<T> & {
	/**
	 * Draws a hover crosshair. Alone among the cartesian charts this defaults on:
	 * a snapping vertical category rule (`{ x: false, y: true, snap: true }`) that
	 * meets the nearest band-edge point and carries the tooltip there. Unstacked
	 * smooth interpolation drops the snap so the rule and tooltip track the
	 * pointer along the curve between points. Stacked ribbons draw straight, so
	 * they keep the snap. Pass `true`, a {@link ChartCrosshairOptions} object, or `false` to
	 * override the default.
	 * @defaultValue a snapping y-rule, unsnapped when unstacked with `interpolation: 'smooth'`.
	 */
	crosshair?: boolean | ChartCrosshairOptions
	/**
	 * Stacks the series so each rides the running total below it. The fills then
	 * read as parts of a whole. Otherwise each is its own area from the zero
	 * baseline, washes overlapping.
	 * @defaultValue false
	 */
	stacked?: boolean
	/**
	 * Marks every band-edge point with a filled dot.
	 * @defaultValue false
	 */
	points?: boolean
	/**
	 * Connect points with straight segments or a rounded monotone curve.
	 * Applies to the unstacked variant.
	 * @defaultValue 'linear'
	 */
	interpolation?: LineInterpolation
	/**
	 * Draw selective value labels (the `endpoints` and / or `extremes` of the
	 * series) on its band-edge line, overlaps dropped by priority. These labels
	 * show only while the chart shows exactly one series. With `references`,
	 * each reference rule's label and value draw on it in place of its hover tooltip.
	 * Off by default; the tooltip and data table carry the full readout.
	 */
	labels?: ChartValueLabelOptions
}

/**
 * The tooltip's value snap targets. Stacked, a column reads as one whole with
 * no single series value to meet, so it hands over none. The tooltip then
 * tracks the pointer's height (held inside the plot by the hit area) and floats
 * free of the fill. Unstacked, each series is its own line, so its per-series
 * points snap the tooltip to the nearest one.
 *
 * @internal
 */
function tooltipSnapPoints(stacked: boolean, snapPoints: number[][], count: number): number[][] {
	return stacked ? Array.from({ length: count }, () => []) : snapPoints
}

/**
 * The keyboard stops: per category, the value points and the series index behind
 * each. Unstacked, they are the per-series points the pointer snaps to. Stacked,
 * the pointer floats free but the keyboard still needs a stop per band. Each
 * category therefore hands over its ribbons' cumulative top edges (the
 * boundaries the eye already reads), top to bottom of the stack, and the drawn
 * series behind each ribbon names its stop. A series with no value at the
 * category takes no stop there, because a null is a gap.
 *
 * @internal
 */
function focusStops(
	stacked: boolean,
	snap: { points: number[][]; series: number[][] },
	drawn: DrawnSeries[],
	bands: StackedAreaGeometry[],
	count: number,
): { points: number[][]; series: number[][] } {
	if (!stacked) return snap

	return categoryStops(
		count,
		drawn.map(({ meta }) => meta.index),
		(order, index) => {
			const y = bands[order]?.points[index]?.y

			return y !== undefined && Number.isFinite(drawn[order]?.meta.values[index]) ? y : null
		},
	)
}

/**
 * Adapts one stacked band to the line-marks geometry shape (one segment, one
 * ribbon). The ribbon and the hit test run through every category, but the
 * points keep only the categories with a value: a null is a gap, so it takes no
 * marker and no value label. A band of one category draws no ribbon, so its
 * lone point is isolated, as a line marks a point that no segment reaches.
 *
 * @internal
 */
function stackedToLine(band: StackedAreaGeometry, values: (number | null)[]): LineSeriesGeometry {
	const points = band.points.filter((_, index) => Number.isFinite(values[index]))

	const runs = band.points.length > 0 ? [band.points] : []

	return {
		segments: band.line ? [band.line] : [],
		areas: band.area ? [band.area] : [],
		points,
		runs,
		// A stacked ribbon draws straight, so its trace is its run.
		trace: () => runs,
		isolated: band.points.length === 1 ? points : [],
		smooth: false,
	}
}

/** One drawn series' geometry: its stacked ribbon, or its own line through its axis's scale. @internal */
function areaGeometry(
	entry: DrawnSeries,
	order: number,
	args: {
		stacked: boolean
		stackedGeometry: StackedAreaGeometry[]
		centers: number[]
		interpolation: LineInterpolation
	},
): LineSeriesGeometry {
	if (args.stacked) {
		return stackedToLine(
			args.stackedGeometry[order] ?? { line: '', area: '', points: [] },
			entry.meta.values,
		)
	}

	// The wash closes to the series' own zero baseline, not the plot floor: on a
	// zero-baseline scale the two coincide for all-positive data, but a negative
	// value (or a domain pinned below zero) lifts zero off the floor, and the fill
	// reads to that zero the way the stacked ribbon bottoms at it.
	return lineGeometry(
		entry.meta.values,
		args.centers,
		entry.scale.map,
		entry.baseline,
		args.interpolation,
	)
}

/** The line series of the drawn series of an area chart, each with its wash. @internal */
function areaSeries(
	drawn: DrawnSeries[],
	args: Parameters<typeof areaGeometry>[2],
	points: boolean,
): ChartLineSeries[] {
	return drawn.map((entry, order) => ({
		index: entry.meta.index,
		label: entry.meta.label,
		paint: entry.meta.paint,
		geometry: areaGeometry(entry, order, args),
		markers: points,
		dashed: entry.meta.dashed,
	}))
}

/** The stacked ribbons through the stack's one scale; empty unstacked or before it resolves. @internal */
function stackedRibbons(
	drawn: DrawnSeries[],
	xs: number[],
	stacked: boolean,
): StackedAreaGeometry[] {
	const scale = drawn[0]?.scale

	return stacked && scale
		? stackedAreas(
				drawn.map(({ meta }) => meta.values),
				xs,
				scale.map,
			)
		: []
}

/** The options of an area chart that its geometry reads. @internal */
type GeometryOptions = { stacked: boolean; interpolation: LineInterpolation; points: boolean }

/**
 * The areas of an area chart in a drawing: the stacked ribbons, which are
 * empty unstacked, and the line series that draw each wash. The measured marks
 * and the prepaint read the same geometry.
 *
 * @internal
 */
function markGeometry(
	{ drawn, bandPositions: centers }: CartesianDrawing,
	{ stacked, interpolation, points }: GeometryOptions,
) {
	// A stack binds to one axis (the side its series agree on, else the left),
	// so its ribbons read that one scale; unstacked series each read their own.
	const ribbons = stackedRibbons(drawn, centers, stacked)

	return {
		ribbons,
		list: areaSeries(drawn, { stacked, stackedGeometry: ribbons, centers, interpolation }, points),
	}
}

/**
 * The areas of an area chart as prepaint marks. The lines carry the point
 * labels, and the callouts sit past the stops of the keyboard
 * ({@link focusStops}).
 *
 * @internal
 */
function prepaintMarks(
	{ list, ribbons }: ReturnType<typeof markGeometry>,
	drawing: CartesianDrawing,
	stacked: boolean,
): PrepaintMarks | null {
	const parts = lineParts(list, drawing, { fill: true })

	const snap = { points: drawing.snapPoints, series: drawing.snapSeries }

	const count = drawing.bandPositions.length

	return (
		parts && {
			parts,
			lines: list,
			focusPoints: focusStops(stacked, snap, drawing.drawn, ribbons, count).points,
		}
	)
}

/** Every area series takes a line swatch. One function, so the series memo of the chart holds. @internal */
const AREA_SWATCH = () => 'line' as const

/**
 * A filled area chart on the shared cartesian frame: each series is a wash
 * under its band-edge line. The series stack into a part-to-whole ribbon set,
 * or stay independent overlapping areas. Carries the cartesian standard: value
 * axis, gridlines, legend, crosshair tooltip, and the visually-hidden table.
 * The category axis rules on the zero line that the washes stand on.
 *
 * @remarks Stacked bands treat a missing value as zero to stay continuous, but
 * the gap takes no marker, value label, or keyboard stop. The unstacked variant
 * breaks its lines at gaps like {@link LineChart}. The crosshair defaults on
 * here (a snapping y-rule meeting the nearest point), and drops the snap under
 * unstacked smooth interpolation; override it with the `crosshair` prop. Focus
 * the plot to drive the crosshair and tooltip by keyboard. The
 * band-axis arrows step categories, and the value-axis arrows step each
 * category's points in screen order. Those points are a stack's cumulative band
 * edges when stacked, and each series' own point otherwise. A reference line
 * joins that value-axis roving, receding the marks when the cursor reaches it.
 * `labels.references` is the exception: it draws the label on the rule,
 * which stands in for the hover and drops the rove.
 * @example
 * ```tsx
 * <AreaChart
 *   aria-label="Traffic by channel"
 *   data={days}
 *   series={[
 *     { xKey: 'day', yKey: 'organic', yName: 'Organic' },
 *     { xKey: 'day', yKey: 'paid', yName: 'Paid' },
 *   ]}
 *   stacked
 * />
 * ```
 */
export function AreaChart<T>(props: AreaChartProps<T>) {
	const {
		animate = false,
		stacked = false,
		points = false,
		interpolation = 'linear',
		labels,
	} = props

	const chart = useChartCartesian(props, {
		zeroBaseline: true,
		// Each wash and the first ribbon of a stack stand on the zero line, so the
		// category rule draws there too.
		categoryRule: 'zero',
		swatch: AREA_SWATCH,
		stack: stacked,
		points,
		// Reserve the room the point labels need past the data extremes, so a
		// label at an edge sits clear of the band edge rather than flip onto it.
		valueHeadroom: (visible) => valueLabelHeadroom(labels, visible.length),
	})

	// Spark needs no gate here: the frame renders the drawing pointer-inert, and
	// the crosshair, hit layer, value labels, and reference hovers stand
	// themselves down through ChartTierContext.
	const { drawn, tex } = chart

	const xs = chart.bandPositions

	// The geometry keeps its identity while the drawing keeps its own, so the
	// memos of the marks hold on a parent render.
	const { ribbons, list } = useMemo(
		() => markGeometry(chart.drawing, { stacked, interpolation, points }),
		[chart.drawing, stacked, interpolation, points],
	)

	const marks = (
		<ChartLineMarks
			list={list}
			animate={animate}
			fill={true}
			texture={tex}
			plot={chart.plot}
			hidden={chart.hidden}
			onExitComplete={chart.landSeries}
		/>
	)

	return (
		<ChartCartesianFrame
			{...props}
			chart={chart}
			fullscreen={<AreaChart {...props} />}
			marks={marks}
			// A texture tile would stretch with the box that scales the washes.
			prepaint={
				tex.active
					? undefined
					: (drawing) =>
							prepaintMarks(
								markGeometry(drawing, { stacked, interpolation, points }),
								drawing,
								stacked,
							)
			}
			// The ribbon or wash the pointer sits in isolates its whole series: a dot
			// on a ribbon's boundary already reads as the ribbon whose edge it marks.
			markAt={(x, y) =>
				washMarkAt(list, (order) => drawn[order]?.baseline ?? chart.floor, x, y, stacked)
			}
			// The area chart carries a snapping y-rule by default so the fills read
			// against a category line; a smooth curve drops the snap to glide the rule
			// and tooltip along the interpolation rather than jumping between points.
			// Stacked ribbons draw straight whatever the interpolation, so they keep it.
			defaultCrosshair={{ x: false, y: true, snap: stacked || interpolation !== 'smooth' }}
			// Above the fills the emphasis goes to the band edge the tooltip anchors in
			// the snapped column. A stacked column offers no stops, so its readout
			// floats free and nothing isolates outside the stack.
			snapStops={{
				points: tooltipSnapPoints(stacked, chart.snapPoints, xs.length),
				series: chart.snapSeries,
			}}
			focusStops={focusStops(
				stacked,
				{ points: chart.snapPoints, series: chart.snapSeries },
				drawn,
				ribbons,
				xs.length,
			)}
			valueLabels={list}
		/>
	)
}

'use client'

import { useMemo } from 'react'
import { resolveOption } from '../../../utilities/resolve-option'
import type { CartesianDrawing } from '../engine/chart-cartesian/drawing'
import type { DrawnSeries } from '../engine/chart-cartesian/series'
import { barProjection } from '../engine/chart-cartesian/series'
import { MARK_GAP } from '../engine/chart-constants'
import { ChartCartesianFrame } from '../engine/chart-frame/cartesian'
import type { BarMark, BarValueLabels } from '../engine/chart-geometry/bar'
import {
	barBoxes,
	barMarks,
	barTracks,
	barValueHeadroom,
	barValueLabels,
	groupSlots,
	stackedBarMarks,
	stackedBarSnaps,
	valueLabelBoxes,
} from '../engine/chart-geometry/bar'
import type { CellGrid } from '../engine/chart-geometry/cell'
import {
	cellBarMarks,
	cellGrid,
	cellTracks,
	markEndSnaps,
	stackedCellBarMarks,
} from '../engine/chart-geometry/cell'
import { barMarkAt } from '../engine/chart-hit-test'
import type { CartesianLayout } from '../engine/chart-layout'
import {
	ChartBarCellTrack,
	ChartBarMarks,
	ChartBarTrack,
	ChartBarValueLabels,
	barLabelInk,
} from '../engine/chart-marks/bar'
import type { ChartOrientation } from '../engine/chart-orientation'
import { annotationFrame } from '../engine/chart-plot-text'
import { barParts } from '../engine/chart-prepaint/bar'
import type { PrepaintMarks } from '../engine/chart-prepaint/cartesian'
import { labelPart } from '../engine/chart-prepaint/label'
import type { BandScale, ValueScale } from '../engine/chart-scale'
import type { ChartValueLabelOptions } from '../engine/chart-value-labels'
import type { CartesianChartProps } from '../engine/types'
import type { CartesianChart } from '../engine/use-chart-cartesian'
import { useChartCartesian } from '../engine/use-chart-cartesian'

/** The cell grid of a {@link BarChart} with `cells`. */
export type BarChartCellsOptions = {
	/**
	 * The value of one cell on the value axis. A step whose cells would sit
	 * closer than 8 px takes the smallest whole multiple of itself that fits, so
	 * each cell stands for a whole number of steps.
	 * @defaultValue a division of the tick step (1, 2, 4, 5, or 10 cells to a step) that gives square cells
	 */
	step?: number
}

/** The options of `cells` that sets none: an automatic step. */
const NO_CELLS_OPTIONS: BarChartCellsOptions = {}

/**
 * Props for {@link BarChart}. Requires an accessible name (`aria-label` or
 * `aria-labelledby`): the plot is `role="img"`, so assistive tech needs a
 * name for it.
 */
export type BarChartProps<T = never> = CartesianChartProps<T> & {
	/**
	 * Which way the bars grow: `'vertical'` from a bottom baseline up the value
	 * axis, or `'horizontal'` from a left baseline out along it. Categories then
	 * run down the side, so long labels read straight and many categories fit.
	 * @defaultValue 'vertical'
	 */
	orientation?: ChartOrientation
	/**
	 * Stacks each category's series into one column, instead of grouping them side
	 * by side. Segments pile to their running total, and the value axis scales to
	 * that sum. A surface gap separates the segments and only the outermost
	 * keeps a rounded end.
	 * @remarks Positive values only: a non-positive value takes no segment, since
	 * a stacked column reads as parts of a whole. The stacked {@link AreaChart}
	 * differs, and stacks signed values.
	 * @defaultValue false
	 */
	stacked?: boolean
	/**
	 * Lets the bars fill their band instead of capping at the spec thickness.
	 * Grouped bars split the band by series and the surface gaps, and a stacked
	 * column takes the whole band. Suits a sparse category axis, where the
	 * default ceiling would otherwise strand narrow bars in wide bands.
	 * @defaultValue false
	 */
	thick?: boolean
	/**
	 * Draws a hatched track behind each bar, across the full extent of the value
	 * axis, so that a bar reads as a share of the whole range. Pin the end of the
	 * value axis (`axes.y.max`), for example at 100, when that range is the whole.
	 * Grouped bars take one track each, and a stacked column takes one. A
	 * category with no bar keeps its track. The track takes no pointer, does not
	 * recede with the marks, and does not animate. It does not show at the spark
	 * tier or under forced colors.
	 * @defaultValue false
	 */
	track?: boolean
	/**
	 * Draws each bar as a column of square cells, each cell one step of the value
	 * axis, from zero. With `true`, the step is a division of the tick step, so
	 * each gridline falls on a cell edge and the cells are square. An object pins
	 * the step. A bar lights its value in steps, rounded, and a value other than
	 * zero lights at least one cell. A stacked column rounds its running totals,
	 * so its height holds its total, and a small segment can light no cell. The
	 * tooltip and the data table read the exact value.
	 * With `track`, each cell of the domain draws under the bars in a neutral fill,
	 * so the cells that a bar does not light show empty. Unlike the hatched track,
	 * they show under forced colors, with an edge of their own. Under `animate`, each bar
	 * lights its cells one by one. On a log axis the bars draw plain.
	 * @defaultValue false
	 */
	cells?: boolean | BarChartCellsOptions
	/**
	 * Standing labels on the plot, so a reader gets the numbers without the
	 * tooltip. All off by default; the tooltip and data table carry the full
	 * readout.
	 *
	 * - `values` draws the value of each bar, all at one placement. Where every
	 *   value fits inside its bar, each sits inside, centered across it, in the
	 *   label ink of its series. `position` places it along the bar: at the
	 *   baseline end, the middle, or the far end. Else, where every value fits
	 *   past the end of its bar, each sits there, in the ink of its series, and
	 *   a callout of the category sits past it. Else no value draws: the values
	 *   show all or none. Stacked values sit inside or not at all. The value
	 *   axis keeps room past the data for an outside value in either case, so
	 *   it holds still when a resize moves the values.
	 * - `references` draws the label and the value of each reference rule on it,
	 *   in place of its hover tooltip.
	 */
	labels?: Pick<ChartValueLabelOptions, 'references'> & {
		/** @defaultValue false */
		values?:
			| boolean
			| {
					/**
					 * Where the label sits along its bar when the labels sit inside: at
					 * the baseline end (`'start'`), the middle (`'center'`), or the far
					 * end (`'end'`).
					 * @defaultValue 'center'
					 */
					position?: 'start' | 'center' | 'end'
			  }
	}
}

/** No value labels: the labels of a chart with `labels.values` off. @internal */
const NO_VALUES: BarValueLabels = { placement: null, labels: [] }

/** Every bar series takes a rect swatch. One function, so the series memo of the chart holds. @internal */
const RECT_SWATCH = () => 'rect' as const

/**
 * The stacked columns through the one scale of the stack. It is empty before that
 * scale resolves.
 *
 * @internal
 */
function stackedColumns(
	drawn: DrawnSeries[],
	seriesValues: (number | null)[][],
	band: BandScale,
	orientation: ChartOrientation,
	thick: boolean,
): (BarMark | null)[][] {
	const scale = drawn[0]?.scale

	return scale ? stackedBarMarks(seriesValues, band, scale.map, orientation, thick) : []
}

/**
 * The grouped bars: each series beside the others in its band, each through
 * the scale of its own axis.
 *
 * @internal
 */
function groupedBars(
	drawn: DrawnSeries[],
	layout: Pick<CartesianLayout, 'band' | 'baseline'>,
	orientation: ChartOrientation,
	thick: boolean,
): (BarMark | null)[][] {
	const projection = barProjection(drawn, layout.baseline)

	return barMarks(
		drawn.map((entry) => entry.meta.values),
		layout.band,
		projection.map,
		projection.baseline,
		orientation,
		thick,
	)
}

/**
 * The cell step that `cells` asks for: `undefined` for an automatic step, or
 * `null` when the bars draw plain. They draw plain with `cells` off, and on a
 * log axis, which has no fixed step.
 *
 * @internal
 */
function cellsStep(cells: boolean | BarChartCellsOptions, log: boolean): number | undefined | null {
	const options = resolveOption(cells, NO_CELLS_OPTIONS)

	return options && !log ? options.step : null
}

/** The cell grid of one scale, sized to the bar slots of the band. @internal */
function buildCellGrid(
	scale: ValueScale | undefined,
	band: BandScale,
	seriesCount: number,
	thick: boolean,
	step: number | undefined,
): CellGrid | null {
	return scale ? cellGrid(scale, groupSlots(band, seriesCount, thick).thickness, step) : null
}

/** The options of a bar chart that its geometry reads. @internal */
type GeometryOptions = {
	stacked: boolean
	thick: boolean
	/** The cell step ({@link cellsStep}), or `null` for plain bars. */
	cellStep: number | undefined | null
}

/**
 * The cell grid of each bar slot of a category, through the scale that its
 * bars read: one for each series, or the one of a stacked column. It is
 * `null` for plain bars.
 *
 * @internal
 */
function cellGrids(
	{ drawn, band }: CartesianDrawing,
	{ stacked, thick, cellStep }: GeometryOptions,
): (CellGrid | null)[] | null {
	if (cellStep === null) return null

	if (stacked) return [buildCellGrid(drawn[0]?.scale, band, 1, thick, cellStep)]

	return drawn.map((entry) => buildCellGrid(entry.scale, band, drawn.length, thick, cellStep))
}

/**
 * The bars of a bar chart in a drawing, and the cell grids that they fill.
 * The measured marks and the prepaint read the same geometry.
 *
 * @internal
 */
function markGeometry(drawing: CartesianDrawing, options: GeometryOptions) {
	const { drawn, band, orientation } = drawing

	const { stacked, thick } = options

	const grids = cellGrids(drawing, options)

	const values = drawn.map((entry) => entry.meta.values)

	if (grids) {
		return {
			grids,
			marks: stacked
				? stackedCellBarMarks(values, grids[0] ?? null, band, orientation, thick)
				: cellBarMarks(values, grids, band, orientation, thick),
		}
	}

	return {
		grids,
		marks: stacked
			? stackedColumns(drawn, values, band, orientation, thick)
			: groupedBars(drawn, drawing, orientation, thick),
	}
}

/** What the value labels of a bar chart read, apart from the drawing. @internal */
type ValueOptions = {
	/** The `labels.values` prop. */
	values: NonNullable<BarChartProps<unknown>['labels']>['values']
	stacked: boolean
	formatAxisValue: CartesianChart['formatAxisValue']
	hidden: ReadonlySet<number>
}

/**
 * The value labels of the bars of a drawing, in the format of the axis of each
 * series. The spark tier draws none. The measured marks and the prepaint read
 * the same labels.
 *
 * @internal
 */
function barValues(
	marks: (BarMark | null)[][],
	drawing: CartesianDrawing,
	{ values, stacked, formatAxisValue, hidden }: ValueOptions,
): BarValueLabels {
	if (!values || drawing.tier === 'spark') return NO_VALUES

	const { drawn, orientation } = drawing

	return barValueLabels(
		marks,
		// A hidden series stays drawn while its bars shrink, and its labels go at once,
		// as the point labels of the frame do.
		drawn.map(({ meta }) =>
			hidden.has(meta.index)
				? []
				: meta.values.map((value) => (value === null ? null : formatAxisValue(value, meta.axis))),
		),
		{
			orientation,
			position: typeof values === 'object' ? values.position : undefined,
			stacked,
			// The box that an outside value stays in.
			frame: annotationFrame(drawing.plot, drawing, orientation),
		},
	)
}

/**
 * The bars of a bar chart and their value labels as prepaint marks, with the
 * boxes that the frame places its text against.
 *
 * @internal
 */
function prepaintMarks(
	{ marks }: ReturnType<typeof markGeometry>,
	drawing: CartesianDrawing,
	options: ValueOptions,
): PrepaintMarks {
	const paints = drawing.drawn.map((entry) => entry.meta.paint)

	const indices = drawing.drawn.map((entry) => entry.meta.index)

	const values = barValues(marks, drawing, options)

	const outside = values.placement === 'outside'

	return {
		parts: barParts(marks, { paints, indices }, drawing.orientation),
		text: values.labels.map((label) => {
			const ink = barLabelInk(paints[label.series], outside)

			return labelPart(label, {
				slot: 'chart-bar-label',
				className: ink.className,
				color: ink.fill,
				anchor: 'middle',
				text: label.text,
				mark: { series: indices[label.series] ?? label.series, datum: label.datum },
			})
		}),
		occupants: [...barBoxes(marks, indices, options.hidden), ...valueLabelBoxes(values)],
		// The callouts keep off the top of each stack, as the measured frame reads
		// the stops of `barSnaps`.
		focusPoints: options.stacked
			? stackedBarSnaps(marks, indices, drawing.bandPositions.length, drawing.orientation).points
			: undefined,
	}
}

/**
 * The track under the bars: the cells of the domain for cell bars, or the
 * hatch of plain bars.
 *
 * @internal
 */
function underlay(d: string, cells: boolean) {
	if (!d) return undefined

	return cells ? <ChartBarCellTrack d={d} /> : <ChartBarTrack d={d} />
}

/**
 * The stops of the crosshair snap and the keyboard cursor, where they differ
 * from the snap points of the chart. Stacked segments sit at cumulative tops,
 * not at the from-zero values of `chart.snapPoints`, so the stops read the drawn
 * edges. Cell bars stop on the last lit cell, not at the exact value inside it.
 * Plain grouped bars each grow from one baseline and match as they are.
 *
 * @internal
 */
function barSnaps(
	chart: CartesianChart,
	marks: (BarMark | null)[][],
	indices: number[],
	stacked: boolean,
	cells: boolean,
) {
	const count = chart.bandPositions.length

	if (stacked) return stackedBarSnaps(marks, indices, count, chart.orientation)

	if (!cells) return undefined

	const stops = { points: chart.snapPoints, series: chart.snapSeries }

	return markEndSnaps(stops, marks, indices, chart.orientation)
}

/**
 * A grouped bar chart: one band per row of `data`, one zero-baseline bar per
 * series inside it, on the shared cartesian frame. The frame carries a value
 * axis with clean ticks, hairline gridlines, and a legend for two or more
 * series. It also carries a hover tooltip reading every series at the pointed
 * category, and a visually-hidden data table for assistive tech.
 *
 * @remarks Bars cap at the spec thickness, with a rounded data end and a square
 * baseline end. Negative values grow the other way from the zero line.
 * `orientation="horizontal"` transposes the whole frame (value axis on the
 * bottom, categories down the left), which suits long category labels and
 * ranked lists. The `stacked` piles each category's series into one
 * part-to-whole column on the summed value axis, instead of grouping them side
 * by side. The `thick` lifts the thickness cap so the bars fill their band, for
 * a sparse axis. Focus the plot to drive the crosshair and tooltip by keyboard.
 * The band-axis arrows step categories, and the value-axis arrows cycle each
 * category's series values, transposed with the orientation. A reference line joins that
 * value-axis roving, receding the marks when the cursor reaches it.
 * `labels.references` drawing its label on it stands in for the hover and
 * drops the rove. A rule that shows its value alone, on a value axis that
 * draws no tick labels, keeps both.
 * @example
 * ```tsx
 * <BarChart
 *   aria-label="Revenue by quarter"
 *   data={quarters}
 *   series={[
 *     { xKey: 'quarter', yKey: 'revenue', yName: 'Revenue' },
 *     { xKey: 'quarter', yKey: 'costs', yName: 'Costs' },
 *   ]}
 * />
 * ```
 */
export function BarChart<T>(props: BarChartProps<T>) {
	const {
		animate = false,
		orientation = 'vertical',
		stacked = false,
		thick = false,
		track = false,
		cells = false,
	} = props

	const chart = useChartCartesian(props, {
		zeroBaseline: true,
		categoryRule: 'zero',
		swatch: RECT_SWATCH,
		orientation,
		stack: stacked,
		stackPositive: true,
		// The bar values keep their room past the data extremes. Stacked values
		// sit inside or not at all, so they keep none.
		valueHeadroom:
			props.labels?.values && !stacked
				? (visible, format) =>
						barValueHeadroom(
							visible.flatMap((meta) =>
								meta.values.flatMap((value) => (value === null ? [] : [format(value, meta.axis)])),
							),
							orientation,
						)
				: undefined,
	})

	// Each visible series draws through its own axis's scale and grows from its
	// own baseline; a series whose scale never resolved takes no marks.
	const { drawn, tex } = chart

	// A log axis has no fixed step, so its bars draw plain.
	const cellStep = cellsStep(cells, chart.scales.y === 'log' || chart.scales.y2 === 'log')

	// The geometry keeps its identity while the drawing keeps its own, so the
	// memos of the marks hold on a parent render.
	const { grids, marks } = useMemo(
		() => markGeometry(chart.drawing, { stacked, thick, cellStep }),
		[chart.drawing, stacked, thick, cellStep],
	)

	// Each drawn series' own index, aligned to `marks`, so the isolation and hit
	// test speak the series identity the emphasis keys on rather than a draw slot.
	const indices = useMemo(() => drawn.map((entry) => entry.meta.index), [drawn])

	const paints = useMemo(() => drawn.map((entry) => entry.meta.paint), [drawn])

	const { formatAxisValue, hidden } = chart

	const valueOptions = useMemo(
		() => ({ values: props.labels?.values, stacked, formatAxisValue, hidden }),
		[props.labels?.values, stacked, formatAxisValue, hidden],
	)

	const valueLabels = useMemo(
		() => barValues(marks, chart.drawing, valueOptions),
		[marks, chart.drawing, valueOptions],
	)

	const marksNode = (
		<ChartBarMarks
			marks={marks}
			animate={animate}
			paints={paints}
			indices={indices}
			texture={tex}
			orientation={chart.orientation}
			hidden={chart.hidden}
			onExitComplete={chart.landSeries}
		/>
	)

	// One track for each bar slot, so the series that the layout holds set the
	// slots, as they do for the marks. The spark tier draws no chrome.
	// The track spans the value domain of the drawn bars, through the scale that
	// they read. Cell bars take the cells of that domain as their track.
	const scale = drawn[0]?.scale

	const tracks = useMemo(() => {
		if (!track || chart.tier === 'spark') return ''

		const count = chart.bandPositions.length

		if (grids) return cellTracks(grids, count, chart.band, chart.orientation, thick)

		return scale
			? barTracks(
					stacked ? 1 : drawn.length,
					count,
					chart.band,
					[scale.map(scale.domain[0]), scale.map(scale.domain[1])],
					chart.orientation,
					thick,
				)
			: ''
	}, [
		track,
		chart.tier,
		grids,
		scale,
		stacked,
		drawn.length,
		chart.bandPositions.length,
		chart.band,
		chart.orientation,
		thick,
	])

	const marksWithLabels = (
		<>
			{marksNode}

			<ChartBarValueLabels
				labels={valueLabels.labels}
				outside={valueLabels.placement === 'outside'}
				paints={paints}
				indices={indices}
				animate={animate}
			/>
		</>
	)

	// Spark needs no gate here: the frame renders the drawing pointer-inert and the
	// crosshair and hit layer stand themselves down through ChartTierContext.
	return (
		<ChartCartesianFrame
			{...props}
			chart={chart}
			fullscreen={<BarChart {...props} />}
			marks={marksWithLabels}
			// The plain bars, grouped or stacked, with no track.
			prepaint={
				track || grids
					? undefined
					: (drawing) =>
							prepaintMarks(
								markGeometry(drawing, { stacked, thick, cellStep }),
								drawing,
								valueOptions,
							)
			}
			underlay={underlay(tracks, grids !== null)}
			crosshairOver
			markAt={(x, y) => {
				// Isolation mirrors the readout: on a bar, that bar.
				const hit = barMarkAt(marks, x, y, MARK_GAP, chart.orientation)

				return hit && { series: indices[hit.series] ?? hit.series, datum: hit.datum }
			}}
			snapStops={barSnaps(chart, marks, indices, stacked, grids !== null)}
			occupants={[...barBoxes(marks, indices, chart.hidden), ...valueLabelBoxes(valueLabels)]}
			// Past the bars the emphasis goes to the stop the snapped readout anchors
			// (the bar top nearest the pointer along the value axis in the snapped
			// band), isolating that one bar.
			bars
		/>
	)
}

/**
 * The pure layout of the {@link ScatterChart}. It resolves each series to its
 * points and paint. It also places the plot, the scales, the ticks, and the
 * axis titles that the frame parts read. It holds no React, so the layout is
 * unit-testable in isolation.
 */

import { compactTickFormat, readoutFormat, tickFormat } from '../../../utilities/format-number'
import type { ChartAxisTick } from '../engine/chart-axes/axis'
import type { ChartValueAxis, ScatterAxes } from '../engine/chart-axes/schema'
import { toLegendItem } from '../engine/chart-cartesian/series'
import type { ChartPaint } from '../engine/chart-color/paint'
import { seriesPaint } from '../engine/chart-color/palette'
import {
	AXIS_TITLE_BAND,
	AXIS_TITLE_GAP,
	MARKER_RADIUS,
	MARKER_RING_WIDTH,
	PLOT_TOP_PAD,
	X_AXIS_HEIGHT,
} from '../engine/chart-constants'
import {
	anchorEndTicks,
	diameterRange,
	type ScatterDatum,
	scatterData,
	scatterDrawn,
	sizePeak,
	sizeRadius,
} from '../engine/chart-geometry/scatter'
import {
	axisTitleAt,
	buildValueTicks,
	type ChartAxisTitlePlacement,
	plotRect,
	valueAxisRange,
} from '../engine/chart-layout'
import type { ChartLegendItem } from '../engine/chart-legend/legend'
import { legendVisible, type ResolvedLegend } from '../engine/chart-legend/schema'
import type { PlotRect } from '../engine/chart-orientation'
import { tickGap, type ValueScale, valueScale } from '../engine/chart-scale'
import { valueTickTarget } from '../engine/chart-tier'
import type { ScatterChartSeries } from '../engine/types'

/** One series resolved to everything the frame parts read. @internal */
export type ScatterMeta = {
	index: number
	label: string
	paint: ChartPaint
	/** The shape of the legend swatch. */
	swatch: 'rect'
	/** Every point that parses: the scales, the x columns, and the readout read them. */
	points: ScatterDatum[]
	/** The points that draw a disc: the marks, the hit test, and the keyboard stops read them. */
	drawn: ScatterDatum[]
	sized: boolean
	sizeName: string | null
	/**
	 * The radius of each point in a frame, from the `ceiling` of that frame
	 * ({@link bubbleCeiling}). A plain series ignores the ceiling.
	 */
	radius: (ceiling: number) => (size: number | null) => number
}

/** The `scale` of each axis of a point chart: `undefined` is linear. @internal */
export type ScatterSpacing = { x: ChartValueAxis['scale']; y: ChartValueAxis['scale'] }

/**
 * Whether a log axis of `spacing` can place a point: a log axis has no place
 * for zero or a negative value. `null` with no log axis, where every point has
 * a place.
 *
 * @internal
 */
function placeableOn(spacing: ScatterSpacing): ((point: ScatterDatum) => boolean) | null {
	const logX = spacing.x === 'log'

	const logY = spacing.y === 'log'

	if (!logX && !logY) return null

	return (point) => (!logX || point.x > 0) && (!logY || point.y > 0)
}

/**
 * The metas with their drawn points cut to the points that the log axes can
 * place. A log axis has no place for zero or a negative value, so such a point
 * draws no disc, takes no hit, and offers no keyboard stop. It stays in
 * `points`, so the readout still reads it. A meta with nothing to cut keeps its
 * identity, and so does the list with no log axis.
 *
 * @internal
 */
export function plottedScatter(metas: ScatterMeta[], spacing: ScatterSpacing): ScatterMeta[] {
	const placeable = placeableOn(spacing)

	if (!placeable) return metas

	return metas.map((meta) =>
		meta.drawn.every(placeable) ? meta : { ...meta, drawn: meta.drawn.filter(placeable) },
	)
}

/** The radius of each point of a plain series. @internal */
const markerRadius = () => MARKER_RADIUS

/**
 * Every series parsed and resolved: paint, points, and the bubble radius
 * scaling. A series takes its explicit `color` (a palette slot or a raw CSS
 * color), else its slot in the fixed order. {@link seriesPaint} resolves it, as
 * for a cartesian series.
 *
 * @internal
 */
export function scatterMetas<T>(data: T[], series: ScatterChartSeries<T>[]): ScatterMeta[] {
	const parsed = series.map((entry) => scatterData(data, entry))

	// One peak for every sized series, hidden ones included, so a size draws one
	// area in each series and a legend toggle moves no disc.
	const peak = sizePeak(parsed.filter((_, index) => series[index]?.sizeKey !== undefined))

	return series.map((entry, index) => {
		const points = parsed[index] ?? []

		const sized = entry.sizeKey !== undefined

		return {
			index,
			label: entry.yName ?? entry.yKey,
			paint: seriesPaint(entry, index),
			swatch: 'rect',
			points,
			// A plain series reads no size, so each of its points draws.
			drawn: entry.sizeKey === undefined ? points : scatterDrawn(points),
			sized,
			sizeName: entry.sizeKey === undefined ? null : (entry.sizeName ?? entry.sizeKey),
			radius: sized
				? (ceiling) => {
						const diameters = diameterRange(entry.size, entry.maxSize, ceiling)

						return (size) => sizeRadius(size, peak, diameters)
					}
				: () => markerRadius,
		}
	})
}

/**
 * The legend entries: on request, or by default once a second series needs
 * telling apart. Each entry reads as the entry of a cartesian series does
 * ({@link toLegendItem}).
 *
 * @internal
 */
export function scatterLegendItems(
	metas: ScatterMeta[],
	legend: ResolvedLegend['value'],
): ChartLegendItem[] | null {
	// A disc takes no tile, so its key keeps the hue under forced colors.
	return legendVisible(legend, metas.length)
		? metas.map((meta) => ({ ...toLegendItem(meta), inked: true }))
		: null
}

/** The number formats of the scatter: the readout's, and the tick labels' of each axis. @internal */
type ScatterFormats = {
	/** The y values in the readout, the tooltip and the data table, never compact. */
	format: (value: number) => string
	/** The x values in the readout. */
	formatX: (value: number) => string
	/** The size measure of a bubble, which has no formatter of its own. */
	formatSize: (value: number) => string
	/** The y tick labels. */
	tickFormat: (value: number) => string
	/** The x tick labels. */
	tickFormatX: (value: number) => string
}

/**
 * The number formats of the scatter. The defaults write numbers in the ambient
 * `locale`. The tick labels take the compact default in a narrow frame
 * (`compact`), as a cartesian value axis does, and keep the digits of the tick
 * step. The readout is never compact. An explicit format wins for both: the axis `format`, then
 * `formatValue` for the y axis.
 *
 * @internal
 */
export function scatterFormats(
	axes: Partial<ScatterAxes>,
	formatValue: ((value: number) => string) | undefined,
	locale: string | undefined,
	compact: boolean,
): ScatterFormats {
	const formatSize = readoutFormat(locale)

	const tickDefault = compact ? compactTickFormat(locale) : tickFormat(locale)

	const y = axes.y?.format ?? formatValue

	const x = axes.x?.format

	return {
		format: y ?? formatSize,
		formatX: x ?? formatSize,
		formatSize,
		tickFormat: y ?? tickDefault,
		tickFormatX: x ?? tickDefault,
	}
}

/** Both scales' pins, lifted off the props. @internal */
type ScatterPins = { min?: number; max?: number; xMin?: number; xMax?: number }

/** The resolved scatter plot: rect, scales, ticks, and placed axis titles. @internal */
type ScatterScales = {
	plot: PlotRect
	xScale: ValueScale | null
	yScale: ValueScale | null
	xTicks: ChartAxisTick[]
	yTicks: ChartAxisTick[]
	/** The x / y axis titles placed in the bands the plot reserved for them; empty without titles. */
	titles: ChartAxisTitlePlacement[]
}

/**
 * The scatter's placed axis titles. A rotated one sits in the left gutter for
 * the y axis, and a horizontal one under the x labels for the x axis. Each sits
 * in the band {@link scatterScales} reserved.
 *
 * @internal
 */
function scatterTitles(
	plot: PlotRect,
	frameWidth: number,
	xTitle: string | undefined,
	yTitle: string | undefined,
): ChartAxisTitlePlacement[] {
	const titles: ChartAxisTitlePlacement[] = []

	if (yTitle) titles.push(axisTitleAt('left', yTitle, plot, frameWidth))

	if (xTitle) titles.push(axisTitleAt('bottom', xTitle, plot, frameWidth))

	return titles
}

/**
 * How far the largest disc paints past its center: the widest disc radius
 * across the visible points at the `ceiling` of the frame, plus the half of the
 * surface ring that strokes outside that radius. A frame edge that keeps this
 * inset therefore clears the painted edge, not just the fill. Falls back to the
 * plain {@link MARKER_RADIUS} when there is nothing to measure.
 * @internal
 */
function discReach(visible: ScatterMeta[], ceiling: number): number {
	const widest = visible.reduce((outer, meta) => {
		const radius = meta.radius(ceiling)

		return meta.drawn.reduce((inner, point) => Math.max(inner, radius(point.size)), outer)
	}, MARKER_RADIUS)

	return widest + MARKER_RING_WIDTH / 2
}

/**
 * An x range narrowed so each end keeps `reach` from the frame edge, where it
 * does not already. A range that is too narrow for both ends collapses to its
 * middle.
 * @internal
 */
function clearEdges(range: [number, number], reach: number, frameWidth: number): [number, number] {
	const start = Math.max(range[0], reach)

	const end = Math.min(range[1], frameWidth - reach)

	return start <= end ? [start, end] : [(start + end) / 2, (start + end) / 2]
}

/**
 * Both scales resolved, y from the frame height first, so its tick labels can
 * size the left gutter. Then x fills the plot width the labels leave, inset so
 * its extreme discs and end labels clear the frame. The end ticks are then
 * anchored inward, so those labels don't crowd the corner they sit in.
 *
 * @internal
 */
export function scatterScales(args: {
	visible: ScatterMeta[]
	frameWidth: number
	frameHeight: number
	/** The largest bubble diameter of the frame ({@link bubbleCeiling}). */
	ceiling: number
	axes: boolean
	/** Spark draws bare marks, so the gutter is reclaimed and the domain fits tight. */
	spark: boolean
	/** The tick target of the tier. The x axis aims for it, and the y axis aims for the gap on its length ({@link valueTickTarget}). */
	tickTarget: number
	pins: ScatterPins
	/** The y tick labels' format: compact in a narrow frame, unless the caller sets one. */
	format: (value: number) => string
	/** The x tick labels' format, resolved the same way. */
	formatX: (value: number) => string
	/** The x / y axis titles; each reserves a band past its labels where the tier affords one. */
	xTitle?: string
	yTitle?: string
	/** The `scale` of each axis. */
	spacing: ScatterSpacing
}): ScatterScales {
	const {
		visible,
		frameWidth,
		frameHeight,
		ceiling,
		axes,
		spark,
		tickTarget,
		pins,
		format,
		formatX,
		spacing,
	} = args

	const drawAxes = axes && !spark

	// A titled axis reserves a band past its labels (the x title under the x-axis
	// band, the y title rotated at the far left), folded into the plot the way
	// the cartesian layout folds its own.
	const xTitle = drawAxes ? args.xTitle : undefined

	const yTitle = drawAxes ? args.yTitle : undefined

	const xTitleBand = xTitle ? AXIS_TITLE_BAND : 0

	const yTitleBand = yTitle ? AXIS_TITLE_BAND + AXIS_TITLE_GAP : 0

	// A spark scatter fits its domain tight (like a spark line, filling the box
	// rather than sinking into the empty air a nice-stepped scale leaves) and
	// insets every edge by the reach of the widest disc so the marks read centered
	// and clear the frame instead of clipping at it. A framed plot keeps the axis
	// reservations: the ceiling tick's top pad and the x-axis band down the value
	// axis, the gutter and end-label inset across. Each frame edge with no axis
	// band past it still keeps the reach, so a large bubble never clips there.
	const scaleTicks = spark ? 0 : tickTarget

	const reach = discReach(visible, ceiling)

	const inset = spark ? reach : 0

	const yFloor = frameHeight - (drawAxes ? X_AXIS_HEIGHT + xTitleBand : reach)

	const yCeiling = spark ? inset : Math.max(PLOT_TOP_PAD, reach)

	// A point that a log axis cannot place draws no disc, so it sets neither
	// domain: on the other axis, it would stretch the scale past every drawn disc.
	const placeable = placeableOn(spacing)

	const placed = visible.flatMap((meta) =>
		placeable ? meta.points.filter(placeable) : meta.points,
	)

	const yOptions = {
		values: placed.map((point) => point.y),
		range: [yFloor, yCeiling] as [number, number],
		min: pins.min,
		max: pins.max,
	}

	const yScale = valueScale(spacing.y, {
		...yOptions,
		tickTarget: valueTickTarget(yFloor - yCeiling, scaleTicks, (target) =>
			tickGap(valueScale(spacing.y, { ...yOptions, tickTarget: target })),
		),
	})

	const yTicks = buildValueTicks(yScale, format)

	const base = plotRect(
		frameWidth,
		frameHeight,
		drawAxes,
		yTicks.map((tick) => tick.label),
	)

	// The title bands narrow the plot from the base gutter / axis-band reservation
	// the way the yScale range already dropped the x title's height. A framed plot
	// spans the y range, so its gridlines meet the ceiling tick where the disc
	// reach lowered it.
	const plot: PlotRect = {
		x: base.x + yTitleBand,
		y: spark ? base.y : yCeiling,
		width: Math.max(0, base.width - yTitleBand),
		height: spark ? Math.max(0, base.height - xTitleBand) : Math.max(0, yFloor - yCeiling),
	}

	const xValues = placed.map((point) => point.x)

	const xOptions = { tickTarget: scaleTicks, min: pins.xMin, max: pins.xMax }

	const span: [number, number] = spark ? [inset, frameWidth - inset] : [plot.x, plot.x + plot.width]

	// The framed x range insets so the extreme discs and end labels clear the frame;
	// the end ticks then read inward off that range so their labels don't crowd the
	// y floor label at the origin or butt the frame at the far end. Spark draws no
	// axis, so its ticks stay bare and centered over the tight-fit span.
	const xProbe = drawAxes
		? valueScale(spacing.x, { values: xValues, range: span, ...xOptions })
		: null

	const xRange = clearEdges(
		xProbe ? valueAxisRange([{ ticks: xProbe.ticks, format: formatX }], span) : span,
		reach,
		frameWidth,
	)

	const xScale = valueScale(spacing.x, { values: xValues, range: xRange, ...xOptions })

	const xTicks = buildValueTicks(xScale, formatX)

	return {
		plot,
		xScale,
		yScale,
		xTicks: drawAxes ? anchorEndTicks(xTicks, xRange[0], xRange[1]) : xTicks,
		yTicks,
		titles: scatterTitles(plot, frameWidth, xTitle, yTitle),
	}
}

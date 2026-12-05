/**
 * The pure layout of the {@link ScatterChart}. It resolves each series to its
 * points and paint. It also places the plot, the scales, the ticks, and the
 * axis titles that the frame parts read. It holds no React, so the layout is
 * unit-testable in isolation.
 */

import { compactTickFormat, readoutFormat, tickFormat } from '../../../utilities/format-number'
import { getOrCompute } from '../../../utilities/get-or-compute'
import type { ChartAxisTick } from '../engine/chart-axes/axis'
import type { ChartValueAxis, ScatterChartAxesOptions } from '../engine/chart-axes/schema'
import { toLegendItem } from '../engine/chart-cartesian/series'
import type { ChartPaint } from '../engine/chart-color/paint'
import { seriesPaint } from '../engine/chart-color/palette'
import {
	AXIS_TITLE_BAND,
	AXIS_TITLE_GAP,
	FLOOR_LABEL_PAD,
	MARKER_RADIUS,
	MARKER_RING_WIDTH,
	PLOT_TOP_PAD,
	TICK_CHAR_WIDTH,
	X_AXIS_HEIGHT,
} from '../engine/chart-constants'
import {
	anchorEndTicks,
	bubbleCeiling,
	diameterRange,
	type ScatterDatum,
	type ScatterDrawing,
	scatterData,
	scatterDrawn,
	scatterMarks,
	sizePeak,
	sizeRadius,
} from '../engine/chart-geometry/scatter'
import {
	type ChartLabelAxes,
	labelAxes,
	labelOrder,
	rowFit,
	VALUE_FIT,
} from '../engine/chart-label-fit'
import { axisTitles, buildValueTicks, plotRect, valueAxisRange } from '../engine/chart-layout'
import type { ChartLegendItem } from '../engine/chart-legend/legend'
import { legendVisible, type ResolvedLegend } from '../engine/chart-legend/schema'
import type { PlotRect } from '../engine/chart-orientation'
import { tickGap, valueScale } from '../engine/chart-scale'
import { TICK_TEXT_STYLE, tableTextWidth } from '../engine/chart-text-width'
import { type ChartPolicy, tickHeight, valueTickTarget } from '../engine/chart-tier'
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
	axes: Partial<ScatterChartAxesOptions>,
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
type ScatterScales = Pick<
	ScatterDrawing,
	'plot' | 'xScale' | 'yScale' | 'xTicks' | 'yTicks' | 'titles' | 'labels'
>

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
 * The text of the axes of a point chart: whether each axis draws its tick
 * labels, and its title. An axis that draws no labels draws no title. A titled
 * axis reserves a band past its labels (the x title under the x-axis band, the
 * y title rotated at the far left), folded into the plot the way the cartesian
 * layout folds its own.
 *
 * @internal
 */
function scatterAxisText(
	drawAxes: boolean,
	labelAxis: 'x' | 'y' | undefined,
	titles: { xTitle?: string; yTitle?: string },
) {
	const labels = { x: drawAxes && labelAxis !== 'y', y: drawAxes && labelAxis !== 'x' }

	const xTitle = labels.x ? titles.xTitle : undefined

	const yTitle = labels.y ? titles.yTitle : undefined

	return {
		labels,
		xTitle,
		yTitle,
		xTitleBand: xTitle ? AXIS_TITLE_BAND : 0,
		yTitleBand: yTitle ? AXIS_TITLE_BAND + AXIS_TITLE_GAP : 0,
	}
}

/**
 * Both scales resolved, y from the frame height first, so its tick labels can
 * size the left gutter. Then x fills the plot width the labels leave, inset so
 * its extreme discs and end labels clear the frame. The end ticks are then
 * anchored inward, so those labels don't crowd the corner they sit in, and
 * the x axis takes fewer ticks until its labels clear each other. As on the y
 * axis, fewer ticks take a larger step, so the domain can grow to the next
 * step. Where no count of ticks clears, the x axis draws no labels.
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
	/**
	 * The axis that keeps its tick labels where the box has room for one axis
	 * only, or `undefined` where both axes label. The other axis gives its
	 * gutter or its band row to the plot.
	 */
	labelAxis?: 'x' | 'y'
	/**
	 * The policy of the frame. The x axis aims for its `tickTarget`, and takes
	 * fewer ticks where their labels do not clear ({@link rowFit}). The y axis
	 * aims for the gap on its length ({@link valueTickTarget}), in a frame no
	 * taller than the `height` of the policy ({@link tickHeight}).
	 */
	policy: Pick<ChartPolicy, 'tickTarget' | 'height'>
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
		policy,
		pins,
		format,
		formatX,
		spacing,
	} = args

	const drawAxes = axes && !spark

	const { labels, xTitle, yTitle, xTitleBand, yTitleBand } = scatterAxisText(
		drawAxes,
		args.labelAxis,
		args,
	)

	// A spark scatter fits its domain tight (like a spark line, filling the box
	// rather than sinking into the empty air a nice-stepped scale leaves) and
	// insets every edge by the reach of the widest disc so the marks read centered
	// and clear the frame instead of clipping at it. A framed plot keeps the axis
	// reservations: the ceiling tick's top pad and the x-axis band down the value
	// axis, the gutter and end-label inset across. Each frame edge with no axis
	// band past it still keeps the reach, so a large bubble never clips there.
	const scaleTicks = spark ? 0 : policy.tickTarget

	const reach = discReach(visible, ceiling)

	const inset = spark ? reach : 0

	// With no x row, a y label at the floor still needs room under its tick.
	const floorRoom = labels.y ? Math.max(reach, FLOOR_LABEL_PAD) : reach

	const yFloor = frameHeight - (labels.x ? X_AXIS_HEIGHT + xTitleBand : floorRoom)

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

	// A frame taller than the height of its policy gives its excess to the plot
	// and not to the ticks.
	const tickRange: [number, number] = [
		yFloor - (frameHeight - tickHeight(frameHeight, policy)),
		yCeiling,
	]

	const yScale = valueScale(spacing.y, {
		...yOptions,
		tickTarget: valueTickTarget(tickRange[0] - tickRange[1], scaleTicks, (target) =>
			tickGap(valueScale(spacing.y, { ...yOptions, range: tickRange, tickTarget: target })),
		),
	})

	const yTicks = buildValueTicks(yScale, format)

	// The y labels size the gutter; with none, the plot starts at the frame edge.
	const base = plotRect(
		frameWidth,
		frameHeight,
		labels.y,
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
	const xProbe = labels.x
		? valueScale(spacing.x, { values: xValues, range: span, ...xOptions })
		: null

	const xRange = clearEdges(
		xProbe ? valueAxisRange([{ ticks: xProbe.ticks, format: formatX }], span) : span,
		reach,
		frameWidth,
	)

	const xAt = (tickTarget: number) => {
		const scale = valueScale(spacing.x, { values: xValues, range: xRange, ...xOptions, tickTarget })

		const ticks = buildValueTicks(scale, formatX)

		return { scale, ticks: labels.x ? anchorEndTicks(ticks, xRange[0], xRange[1]) : ticks }
	}

	// The x labels thin to fewer ticks until they clear each other in their row,
	// as the y axis drops ticks until they keep their gap. Where no count clears,
	// the x axis keeps the ticks of its target and draws no labels, and its row
	// stays empty.
	const cleared = labels.x ? clearTicks(xAt, scaleTicks) : undefined

	const x = cleared ?? xAt(scaleTicks)

	const xLabels = cleared !== undefined

	return {
		plot,
		xScale: x.scale,
		yScale,
		xTicks: x.ticks,
		yTicks,
		labels: { x: xLabels, y: labels.y },
		// The y title rotated in the left gutter, and the x title under the x labels,
		// each in the band that `scatterScales` reserved.
		titles: axisTitles(
			[
				['left', yTitle],
				['bottom', xLabels ? xTitle : undefined],
			],
			plot,
			frameWidth,
		),
	}
}

/** The widths of the tick labels as they draw, from the table of text widths. @internal */
const tickWidth = tableTextWidth(TICK_TEXT_STYLE, TICK_CHAR_WIDTH).width

/**
 * The ticks of the largest target, from `target` down to 1, whose labels clear
 * each other in their row ({@link rowFit}), or `undefined` where no target
 * clears.
 *
 * @internal
 */
function clearTicks<T extends { ticks: readonly ChartAxisTick[] }>(
	ticksAt: (target: number) => T,
	target: number,
): T | undefined {
	for (let next = target; next >= 1; next--) {
		const placed = ticksAt(next)

		if (rowFit(placed.ticks, tickWidth)) return placed
	}

	return undefined
}

/**
 * The scales of a point chart whose labels show where they fit
 * ({@link labelAxes}). Both axes are value axes, and the y axis drops ticks
 * until its labels clear, so the y labels always fit. The x labels fit where
 * they clear each other in their row ({@link rowFit}). Where both axes do not
 * fit, the `priority` axis takes the labels, else the axis whose labels take
 * room from the longer side of the plot.
 *
 * @internal
 */
function labeledScales(
	scalesAt: (labeled: ChartLabelAxes) => ScatterScales,
	{ width, height }: { width: number; height: number },
	priority: 'x' | 'y' | false | undefined,
): ScatterScales {
	const layouts = new Map<ChartLabelAxes, ScatterScales>()

	const at = (labeled: ChartLabelAxes) => getOrCompute(layouts, labeled, scalesAt)

	// The x labels take a row of the height, and the y labels a gutter of the width.
	const order = labelOrder({ x: 'ordered', y: 'ordered' }, { x: height, y: width }, priority)

	const fits = (labeled: ChartLabelAxes) => ({
		x: rowFit(at(labeled).xTicks, tickWidth),
		y: VALUE_FIT,
	})

	return at(labelAxes(order, fits).axes)
}

/**
 * What the drawing of a point chart reads from its props. The box gives the
 * rest ({@link ScatterBox}).
 *
 * @internal
 */
export type ScatterSource = {
	/** The series that draw: each series that the legend does not hide. */
	visible: ScatterMeta[]
	/** Whether the axes draw: the `axes` switch. */
	draw: boolean
	/** The options of each axis. */
	axes: Partial<ScatterChartAxesOptions>
	formatValue: ((value: number) => string) | undefined
	locale: string | undefined
}

/** The box of a drawing: its size, and the policy that the sizing gives it. @internal */
export type ScatterBox = { width: number; height: number; policy: ChartPolicy }

/**
 * The drawing of a point chart at a box ({@link ScatterDrawing}). The measured
 * chart reads it at its box, and the prepaint at each box of its step search,
 * so the two drawings have one rule.
 *
 * @internal
 */
export function scatterDrawing(
	{ visible, draw, axes, formatValue, locale }: ScatterSource,
	{ width, height, policy }: ScatterBox,
): ScatterDrawing {
	const spark = policy.tier === 'spark'

	const { tickFormat, tickFormatX } = scatterFormats(
		axes,
		formatValue,
		locale,
		policy.compactFormat,
	)

	// The largest bubble diameter follows the frame, so a sized series gets more
	// range in a large frame. A resize therefore changes the radii.
	const ceiling = bubbleCeiling(width, height)

	const scalesAt = (labeled: ChartLabelAxes) =>
		scatterScales({
			visible,
			frameWidth: width,
			frameHeight: height,
			ceiling,
			axes: draw,
			spark,
			labelAxis: labeled === 'both' ? undefined : labeled,
			policy,
			pins: { min: axes.y?.min, max: axes.y?.max, xMin: axes.x?.min, xMax: axes.x?.max },
			format: tickFormat,
			formatX: tickFormatX,
			// Titles resolve only when the tier affords a title band, the same gate the
			// cartesian value titles pass through.
			xTitle: policy.axisTitles ? axes.x?.title : undefined,
			yTitle: policy.axisTitles ? axes.y?.title : undefined,
			spacing: { x: axes.x?.scale, y: axes.y?.scale },
		})

	const scales =
		draw && !spark ? labeledScales(scalesAt, { width, height }, axes.priority) : scalesAt('both')

	const { xScale, yScale } = scales

	const series =
		xScale !== null && yScale !== null
			? visible.map((meta) => ({
					index: meta.index,
					label: meta.label,
					paint: meta.paint,
					marks: scatterMarks(meta.drawn, xScale.map, yScale.map, meta.radius(ceiling)),
					sized: meta.sized,
				}))
			: []

	return {
		...scales,
		spark,
		axes: draw,
		grid: { x: axes.x?.grid ?? true, y: axes.y?.grid ?? true },
		series,
	}
}

/**
 * The scene of a vertical cartesian chart for the prepaint ({@link
 * prepaintSteps}): the parts of the measured drawing, as plain data with the
 * coordinates of one box size. The prepaint fits each coordinate across the
 * sizes of a step, and `ChartPrepaint` draws the fitted scene.
 *
 * Each part mirrors one element of the measured drawing, in the same order:
 * the gridlines, the axes, the axis titles, and then the marks. The prepaint
 * draws no pointer layer, no value label, no callout, and no reference rule.
 * Those come with the measure.
 */

import type { ChartAxisTick } from '../chart-axes/axis'
import { BAND_LABEL_HEIGHT, GUTTER_GAP } from '../chart-constants'
import type { BarMark } from '../chart-geometry/bar'
import type { ChartLineSeries } from '../chart-geometry/line'
import type { CartesianLayout } from '../chart-layout'
import { type Vec, valueRule } from '../chart-orientation'
import type { ChartTier } from '../chart-tier'
import type { DrawnSeries } from './series'

/**
 * A cartesian chart laid out at one box size, as the prepaint reads it: the
 * layout and what the chart derives from it at that size.
 *
 * @internal
 */
export type CartesianDrawing = CartesianLayout & {
	/** The width of the drawing box in px. */
	width: number
	/** The height of the drawing box in px. */
	height: number
	/** The bottom edge of the plot, where a wash that names no value closes. */
	floor: number
	tier: ChartTier
	/** Whether the axis chrome draws at this size. */
	axes: boolean
	drawn: DrawnSeries[]
	gridPositions: number[]
	categoryGridPositions: number[]
	categoryBaseline: number | undefined
	/**
	 * Whether the band labels are dates. A date label waits for hydration
	 * (CONVENTIONS §3.13), so the prepaint draws none of them.
	 */
	dates: boolean
}

/** The alignment of a label on its point: the `text-anchor` and the `dominant-baseline`. @internal */
type TextAlign = {
	anchor: 'start' | 'middle' | 'end'
	baseline: 'central' | 'hanging' | 'auto' | 'middle'
}

/**
 * One part of the prepaint scene ({@link PrepaintPart}). Its coordinates are
 * under `at`, and the prepaint fits each of them. Each series and each datum
 * is its own index.
 *
 * @internal
 */
export type PrepaintShape =
	| {
			/** A hairline: a gridline, a category divider, or the axis line. */
			kind: 'rule'
			role: 'grid' | 'divider' | 'axis'
			at: { x1: number; y1: number; x2: number; y2: number }
	  }
	| {
			/** An axis label or an axis title. */
			kind: 'text'
			role: 'tick' | 'title'
			text: string
			/** The lines of a wrapped label, or `null` for one line. */
			lines: readonly string[] | null
			align: TextAlign
			/** The tilt in degrees, or 0 for none. */
			rotate: number
			/** The gap in px between two lines of a wrapped label. */
			leading: number
			at: { x: number; y: number }
	  }
	| {
			/** One bar, from its baseline end to its data end. */
			kind: 'bar'
			series: number
			datum: number
			/** Whether the data end is the top. */
			up: boolean
			at: { x: number; x1: number; top: number; bottom: number }
	  }
	| {
			/** The washes and the strokes of one line series, in the box that scales them. */
			kind: 'lines'
			series: number
			/** The box of the paths: the band range across and the value range down. */
			at: { x: number; y: number; width: number; height: number }
			/** The paths and their `viewBox`, at the base size of the fit. */
			base: { viewBox: string; areas: readonly string[]; segments: readonly string[] }
	  }
	| {
			/** A point marker of a line series. */
			kind: 'point'
			series: number
			/** Whether the marker takes the ring of the surface color, where it crosses bars. */
			stroke: boolean
			at: { cx: number; cy: number }
	  }

/**
 * The key of the decisions of a drawing: the parts that it lays out, not
 * where. Two sizes with the same key draw the same parts, so the prepaint fits
 * one scene across them.
 *
 * @internal
 */
export function drawingKey(drawing: CartesianDrawing): string {
	const ticks = (list: ChartAxisTick[]) =>
		list.map((tick) => [tick.key, drawing.dates ? '' : tick.label, tick.rotate, tick.lines])

	return JSON.stringify([
		drawing.tier === 'spark',
		drawing.axes,
		ticks(drawing.valueTicks),
		ticks(drawing.value2Ticks),
		ticks(drawing.bandTicks),
		drawing.titles.map((title) => [title.text, title.rotate]),
		drawing.gridPositions.length,
		drawing.categoryGridPositions.length,
		drawing.categoryBaseline === undefined,
		// The value domains: a nice domain changes with the tick target, also where
		// no tick draws.
		drawing.drawn.map((entry) => [entry.meta.index, entry.scale?.domain]),
	])
}

/**
 * The largest gap, in px, between the floor of a wash and the bottom of the
 * value range that counts as none: the rounding of the floats.
 *
 * @internal
 */
const FLOOR_TOLERANCE = 1e-6

/** A rule between two points. @internal */
function rule(
	role: Extract<PrepaintShape, { kind: 'rule' }>['role'],
	{ from, to }: { from: Vec; to: Vec },
): PrepaintShape {
	return { kind: 'rule', role, at: { x1: from.x, y1: from.y, x2: to.x, y2: to.y } }
}

/** The label of an axis tick at a point. A date label draws no text. @internal */
function tickLabel(tick: ChartAxisTick, at: Vec, align: TextAlign, dates: boolean): PrepaintShape {
	return {
		kind: 'text',
		role: 'tick',
		text: dates ? '' : tick.label,
		lines: dates ? null : (tick.lines ?? null),
		align,
		rotate: tick.rotate ?? 0,
		leading: BAND_LABEL_HEIGHT,
		at,
	}
}

/** The alignment of a value label: beside its gridline, toward the plot. @internal */
const VALUE_START: TextAlign = { anchor: 'end', baseline: 'central' }

/** The alignment of a label of the secondary value axis, past the end of the plot. @internal */
const VALUE_END: TextAlign = { anchor: 'start', baseline: 'central' }

/** The alignment of an axis title, centered on its point. @internal */
const TITLE: TextAlign = { anchor: 'middle', baseline: 'central' }

/**
 * The chrome of a vertical drawing, in the order that `ChartCartesianAxes`
 * draws it: the gridlines, the dividers, the value axes, the category axis,
 * and the axis titles.
 *
 * @internal
 */
export function axisShapes(drawing: CartesianDrawing): PrepaintShape[] {
	const { plot } = drawing

	const rules = [
		...drawing.gridPositions.map((at) => rule('grid', valueRule('vertical', plot, at))),
		...drawing.categoryGridPositions.map((at) =>
			rule('divider', valueRule('horizontal', plot, at)),
		),
	]

	if (!drawing.axes) return rules

	return [
		...rules,
		...valueAxisShapes(drawing),
		...bandAxisShapes(drawing),
		...titleShapes(drawing),
	]
}

/** The labels of the value axes: the primary at the start, the secondary at the end. @internal */
function valueAxisShapes({ plot, ...drawing }: CartesianDrawing): PrepaintShape[] {
	const start = drawing.valueScale ? drawing.valueTicks : []

	const end = drawing.value2Scale ? drawing.value2Ticks : []

	return [
		...start.map((tick) =>
			tickLabel(tick, { x: plot.x - GUTTER_GAP, y: tick.at }, VALUE_START, false),
		),
		...end.map((tick) =>
			tickLabel(tick, { x: plot.x + plot.width + GUTTER_GAP, y: tick.at }, VALUE_END, false),
		),
	]
}

/** The alignment of a category label: hung below the axis, or tilted to end at its point. @internal */
function bandAlign(tick: ChartAxisTick): TextAlign {
	return tick.rotate
		? { anchor: 'end', baseline: 'middle' }
		: { anchor: tick.anchor ?? 'middle', baseline: 'hanging' }
}

/** The axis line of the category axis and its labels. @internal */
function bandAxisShapes(drawing: CartesianDrawing): PrepaintShape[] {
	const { plot, floor } = drawing

	if (drawing.bandPositions.length === 0) return []

	const line = drawing.categoryBaseline ?? floor

	return [
		rule('axis', { from: { x: plot.x, y: line }, to: { x: plot.x + plot.width, y: line } }),
		...drawing.bandTicks.map((tick) =>
			tickLabel(tick, { x: tick.at, y: floor + GUTTER_GAP }, bandAlign(tick), drawing.dates),
		),
	]
}

/** The axis titles. @internal */
function titleShapes(drawing: CartesianDrawing): PrepaintShape[] {
	return drawing.titles.map((title) => ({
		kind: 'text',
		role: 'title',
		text: title.text,
		lines: null,
		align: TITLE,
		rotate: title.rotate,
		leading: 0,
		at: { x: title.x, y: title.y },
	}))
}

/**
 * The bars of a vertical chart, series by series, as the plain bars draw them.
 *
 * @param marks - The bars, series-major, as `barMarks` gives them.
 * @param indices - The own index of each series, aligned with `marks`.
 * @internal
 */
export function barShapes(marks: (BarMark | null)[][], indices: number[]): PrepaintShape[] {
	return marks.flatMap((row, slot) =>
		row.flatMap((bar, datum): PrepaintShape[] =>
			bar
				? [
						{
							kind: 'bar',
							series: indices[slot] ?? slot,
							datum,
							up: bar.positive,
							at: { x: bar.x, x1: bar.x1, top: bar.top, bottom: bar.bottom },
						},
					]
				: [],
		),
	)
}

/**
 * The line series of a chart, each as its washes and strokes in one scaled box,
 * then its point markers. The box is the band range across and the value range
 * of the scale of the series down. Each coordinate of a path is a fixed share
 * of that box at each size of a step, so the box scales the path exactly.
 *
 * A wash that closes on the floor of the plot, and not on a value of the
 * scale, scales with the box only where the floor is the bottom of the value
 * range. Without the axis chrome, the range keeps a pad of fixed px from the
 * floor, which the box would scale. There the series has no prepaint.
 *
 * @param list - The line series, as the chart draws them.
 * @param drawing - The drawing that the series were built at.
 * @param options - The `fill` and the `stroke` that the chart gives its line
 * marks, and whether each wash closes on the floor of the plot.
 * @returns The shapes, or `null` where a series has no scale, or its wash does
 * not scale with its box.
 * @internal
 */
export function lineShapes(
	list: ChartLineSeries[],
	drawing: CartesianDrawing,
	{ fill, stroke = false, floored = false }: { fill: boolean; stroke?: boolean; floored?: boolean },
): PrepaintShape[] | null {
	const count = drawing.bandPositions.length

	if (count === 0) return []

	const x = drawing.band.center(0) - drawing.band.step / 2

	const shapes: PrepaintShape[] = []

	for (const series of list) {
		const scale = drawing.drawn.find((entry) => entry.meta.index === series.index)?.scale

		if (!scale) return null

		const top = scale.map(scale.domain[1])

		const bottom = scale.map(scale.domain[0])

		if (fill && floored && Math.abs(drawing.floor - bottom) > FLOOR_TOLERANCE) return null

		const box = { x, y: top, width: drawing.band.step * count, height: bottom - top }

		const { geometry } = series

		shapes.push({
			kind: 'lines',
			series: series.index,
			at: box,
			base: {
				viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`,
				areas: fill ? geometry.areas : [],
				segments: geometry.segments,
			},
		})

		for (const point of series.markers ? geometry.points : geometry.isolated) {
			shapes.push({
				kind: 'point',
				series: series.index,
				stroke,
				at: { cx: point.x, cy: point.y },
			})
		}
	}

	return shapes
}

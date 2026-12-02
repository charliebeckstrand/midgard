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

import type { Orientation } from '../../../../types/orientation'
import type { ChartAxisTick } from '../chart-axes/axis'
import { BAND_LABEL_HEIGHT, GUTTER_GAP } from '../chart-constants'
import type { BarMark } from '../chart-geometry/bar'
import type { ChartLineSeries } from '../chart-geometry/line'
import type { CartesianLayout } from '../chart-layout'
import { type PlotRect, valueRule } from '../chart-orientation'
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

/** A box in the coordinates of the drawing. @internal */
type SceneBox = { x: number; y: number; width: number; height: number }

/**
 * One part of the prepaint scene. Each number is a coordinate of the drawing.
 * The identity of a part is a string, so the fit keeps it as it is.
 *
 * @internal
 */
export type PrepaintShape =
	| {
			/** A hairline: a gridline, a category divider, or the axis line. */
			kind: 'rule'
			role: 'grid' | 'divider' | 'axis'
			x1: number
			y1: number
			x2: number
			y2: number
	  }
	| {
			/** An axis label or an axis title. */
			kind: 'text'
			role: 'tick' | 'title'
			x: number
			y: number
			text: string
			/** The lines of a wrapped label, or `null` for one line. */
			lines: string[] | null
			anchor: 'start' | 'middle' | 'end'
			baseline: 'central' | 'hanging' | 'auto' | 'middle'
			/** The tilt in degrees, as text, or empty for none. */
			rotate: string
			/** The gap between two lines of a wrapped label. */
			leading: number
	  }
	| {
			/** One bar, from its baseline end to its data end. */
			kind: 'bar'
			/** The draw slot of the series, as text: the paint that it takes. */
			slot: string
			/** The own index of the series and the index of the datum, as text. */
			mark: string
			x: number
			x1: number
			top: number
			bottom: number
			/** Whether the data end is the top. */
			up: boolean
	  }
	| {
			/** The washes and the strokes of one line series, in the box that scales them. */
			kind: 'lines'
			/** The own index of the series, as text. */
			series: string
			/** The box of the paths at the base size: the band range and the value range. */
			box: SceneBox
			/** The `viewBox` of the paths: the box at the base size. */
			viewBox: string
			areas: { d: string }[]
			segments: { d: string }[]
	  }
	| {
			/** A point marker of a line series. */
			kind: 'point'
			series: string
			/** Whether the marker takes the ring of the surface color, where it crosses bars. */
			stroke: boolean
			cx: number
			cy: number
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

/** The rule of one gridline or divider. @internal */
function ruleShape(
	role: 'grid' | 'divider',
	plot: PlotRect,
	at: number,
	orientation: Orientation,
): PrepaintShape {
	const { from, to } = valueRule(orientation, plot, at)

	return { kind: 'rule', role, x1: from.x, y1: from.y, x2: to.x, y2: to.y }
}

/** One axis label. @internal */
function tickShape(
	tick: ChartAxisTick,
	x: number,
	y: number,
	anchor: 'start' | 'middle' | 'end',
	baseline: 'central' | 'hanging' | 'auto' | 'middle',
	dates: boolean,
): PrepaintShape {
	return {
		kind: 'text',
		role: 'tick',
		x,
		y,
		text: dates ? '' : tick.label,
		lines: dates ? null : (tick.lines ?? null),
		anchor,
		baseline,
		rotate: tick.rotate ? String(tick.rotate) : '',
		leading: BAND_LABEL_HEIGHT,
	}
}

/**
 * The chrome of a vertical drawing, in the order that `ChartCartesianAxes`
 * draws it: the gridlines, the dividers, the value axes, the category axis,
 * and the axis titles.
 *
 * @internal
 */
export function axisShapes(drawing: CartesianDrawing): PrepaintShape[] {
	const { plot } = drawing

	const rules: PrepaintShape[] = [
		...drawing.gridPositions.map((at) => ruleShape('grid', plot, at, 'vertical')),
		...drawing.categoryGridPositions.map((at) => ruleShape('divider', plot, at, 'horizontal')),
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
function valueAxisShapes(drawing: CartesianDrawing): PrepaintShape[] {
	const { plot } = drawing

	const start = drawing.valueScale
		? drawing.valueTicks.map((tick) =>
				tickShape(tick, plot.x - GUTTER_GAP, tick.at, 'end', 'central', false),
			)
		: []

	const end = drawing.value2Scale
		? drawing.value2Ticks.map((tick) =>
				tickShape(tick, plot.x + plot.width + GUTTER_GAP, tick.at, 'start', 'central', false),
			)
		: []

	return [...start, ...end]
}

/** The axis line of the category axis and its labels. @internal */
function bandAxisShapes(drawing: CartesianDrawing): PrepaintShape[] {
	const { plot } = drawing

	if (drawing.bandPositions.length === 0) return []

	const floor = plot.y + plot.height

	const line = drawing.categoryBaseline ?? floor

	return [
		{ kind: 'rule', role: 'axis', x1: plot.x, y1: line, x2: plot.x + plot.width, y2: line },
		...drawing.bandTicks.map((tick) =>
			tickShape(
				tick,
				tick.at,
				floor + GUTTER_GAP,
				tick.rotate ? 'end' : (tick.anchor ?? 'middle'),
				tick.rotate ? 'middle' : 'hanging',
				drawing.dates,
			),
		),
	]
}

/** The axis titles. @internal */
function titleShapes(drawing: CartesianDrawing): PrepaintShape[] {
	return drawing.titles.map((title) => ({
		kind: 'text',
		role: 'title',
		x: title.x,
		y: title.y,
		text: title.text,
		lines: null,
		anchor: 'middle',
		baseline: 'central',
		rotate: title.rotate ? String(title.rotate) : '',
		leading: 0,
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
		row.flatMap((bar, datum) => {
			if (!bar) return []

			return [
				{
					kind: 'bar' as const,
					slot: String(slot),
					mark: `${indices[slot] ?? slot}:${datum}`,
					x: bar.x,
					x1: bar.x1,
					top: bar.top,
					bottom: bar.bottom,
					up: bar.positive,
				},
			]
		}),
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
 * marks, and the `floor` that each wash closes on, where it is not a value of
 * the scale.
 * @returns The shapes, or `null` where a series has no scale, or its wash does
 * not scale with its box.
 * @internal
 */
export function lineShapes(
	list: ChartLineSeries[],
	drawing: CartesianDrawing,
	{ fill, stroke = false, floor }: { fill: boolean; stroke?: boolean; floor?: number },
): PrepaintShape[] | null {
	const count = drawing.bandPositions.length

	if (count === 0) return []

	const from = drawing.band.center(0) - drawing.band.step / 2

	const shapes: PrepaintShape[] = []

	for (const series of list) {
		const scale = drawing.drawn.find((entry) => entry.meta.index === series.index)?.scale

		if (!scale) return null

		const top = scale.map(scale.domain[1])

		const bottom = scale.map(scale.domain[0])

		if (fill && floor !== undefined && Math.abs(floor - bottom) > FLOOR_TOLERANCE) return null

		const box = { x: from, y: top, width: drawing.band.step * count, height: bottom - top }

		const id = String(series.index)

		const { geometry } = series

		shapes.push({
			kind: 'lines',
			series: id,
			box,
			viewBox: `${box.x} ${box.y} ${box.width} ${box.height}`,
			areas: fill ? geometry.areas.map((d) => ({ d })) : [],
			segments: geometry.segments.map((d) => ({ d })),
		})

		for (const point of series.markers ? geometry.points : geometry.isolated) {
			shapes.push({ kind: 'point', series: id, stroke, cx: point.x, cy: point.y })
		}
	}

	return shapes
}

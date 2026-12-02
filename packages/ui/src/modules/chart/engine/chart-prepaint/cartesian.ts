/**
 * The scene of a cartesian chart for the prepaint ({@link
 * prepaintSteps}): the parts of the measured drawing, as plain data with the
 * coordinates of one box size. The prepaint fits each coordinate across the
 * sizes of a step, and `ChartPrepaint` draws the fitted scene.
 *
 * The scene holds the chrome of the drawing and then the marks of the chart, in
 * the order of the measured drawing: the gridlines, the axes, the axis titles,
 * and the marks. The prepaint draws no pointer layer, no value label, no
 * callout, and no reference rule. Those come with the measure.
 */

import type { ChartAxisTick } from '../chart-axes/axis'
import type { CartesianDrawing } from '../chart-cartesian/drawing'
import { BAND_LABEL_HEIGHT, GUTTER_GAP } from '../chart-constants'
import type { ChartAxisTitlePlacement } from '../chart-layout'
import {
	type ChartOrientation,
	crossOrientation,
	type PlotRect,
	type Vec,
	valueRule,
} from '../chart-orientation'
import type { CartesianPrepaint } from '../use-chart-cartesian'
import type { PrepaintSource } from './engine'
import type { ScenePart } from './prepaint'
import { rulePart } from './rule'
import { type TextAlign, textPart } from './text'

/**
 * The key of the decisions of a drawing: the parts that it lays out, not
 * where. Two sizes with the same key draw the same parts, so the prepaint fits
 * one scene across them.
 *
 * @internal
 */
function drawingKey(drawing: CartesianDrawing): string {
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

/** The alignment of a label of a y axis: beside the plot, toward it. @internal */
const Y_START: TextAlign = { anchor: 'end', baseline: 'central' }

/** The alignment of a label of a y axis past the end of the plot. @internal */
const Y_END: TextAlign = { anchor: 'start', baseline: 'central' }

/** The alignment of an axis title, centered on its point. @internal */
const TITLE: TextAlign = { anchor: 'middle', baseline: 'central' }

/**
 * The label of an axis tick at a point. A date label draws no text, and a
 * label of a y axis draws on one line.
 *
 * @internal
 */
function tickLabel(
	tick: ChartAxisTick,
	at: Vec,
	align: TextAlign,
	{ dates, wraps }: { dates: boolean; wraps: boolean },
): ScenePart {
	return textPart(at, {
		role: 'tick',
		text: dates ? '' : tick.label,
		lines: dates || !wraps ? null : (tick.lines ?? null),
		align,
		rotate: tick.rotate ?? 0,
		leading: BAND_LABEL_HEIGHT,
	})
}

/** Where an axis draws, as `ChartAxis` takes it. @internal */
export type AxisPlace = {
	/** Whether the labels line the far side of the plot: the right, or the top. */
	far: boolean
	/** The position of the axis line across the axis, or `undefined` for its default. */
	baseline: number | undefined
	/** Whether the labels are dates, which wait for hydration. */
	dates: boolean
}

/**
 * The parts of a y axis, as `ChartAxis` draws it: a vertical line only at a
 * `baseline`, and the labels beside the plot.
 *
 * @internal
 */
export function yAxisParts(plot: PlotRect, ticks: ChartAxisTick[], place: AxisPlace): ScenePart[] {
	const x = place.far ? plot.x + plot.width + GUTTER_GAP : plot.x - GUTTER_GAP

	const line =
		place.baseline === undefined
			? []
			: [
					rulePart('axis', 'y', {
						from: { x: place.baseline, y: plot.y },
						to: { x: place.baseline, y: plot.y + plot.height },
					}),
				]

	return [
		...line,
		...ticks.map((tick) =>
			tickLabel(tick, { x, y: tick.at }, place.far ? Y_END : Y_START, {
				dates: place.dates,
				wraps: false,
			}),
		),
	]
}

/** The alignment of a label of an x axis: hung below the plot or set above it, or tilted to end at its point. @internal */
function xAlign(tick: ChartAxisTick, far: boolean): TextAlign {
	if (tick.rotate) return { anchor: 'end', baseline: 'middle' }

	return { anchor: tick.anchor ?? 'middle', baseline: far ? 'auto' : 'hanging' }
}

/**
 * The parts of an x axis, as `ChartAxis` draws it: the axis line under the
 * plot where `line` holds, and the labels below the plot or above it.
 *
 * @internal
 */
export function xAxisParts(
	plot: PlotRect,
	ticks: ChartAxisTick[],
	place: AxisPlace & { line: boolean },
): ScenePart[] {
	const floor = plot.y + plot.height

	const lineY = place.baseline ?? floor

	const y = place.far ? plot.y - GUTTER_GAP : floor + GUTTER_GAP

	const line =
		place.line && !place.far
			? [
					rulePart('axis', 'x', {
						from: { x: plot.x, y: lineY },
						to: { x: plot.x + plot.width, y: lineY },
					}),
				]
			: []

	return [
		...line,
		...ticks.map((tick) =>
			tickLabel(tick, { x: tick.at, y }, xAlign(tick, place.far), {
				dates: place.dates,
				wraps: true,
			}),
		),
	]
}

/**
 * The chrome of a drawing, in the order that `ChartCartesianAxes` draws it: the
 * gridlines, the dividers, the value axes, the category axis, and the axis
 * titles. A horizontal drawing transposes the axes, as that part does.
 *
 * @internal
 */
function axisParts(drawing: CartesianDrawing): ScenePart[] {
	const { plot, orientation } = drawing

	const across = crossOrientation(orientation)

	const rules = [
		...drawing.gridPositions.map((at) =>
			rulePart('grid', alongAxis(orientation), valueRule(orientation, plot, at)),
		),
		...drawing.categoryGridPositions.map((at) =>
			rulePart('divider', alongAxis(across), valueRule(across, plot, at)),
		),
	]

	if (!drawing.axes) return rules

	return [
		...rules,
		...valueAxisParts(drawing),
		...bandAxisParts(drawing),
		...titleParts(drawing.titles),
	]
}

/** The axis that a value rule of an orientation runs along. @internal */
function alongAxis(orientation: ChartOrientation): 'x' | 'y' {
	return orientation === 'vertical' ? 'x' : 'y'
}

/**
 * The value axes: the primary at the start, and the secondary on the far side.
 * A vertical chart draws them as y axes, and a horizontal chart as x axes with
 * no line.
 *
 * @internal
 */
function valueAxisParts({ plot, orientation, ...drawing }: CartesianDrawing): ScenePart[] {
	const axis = (ticks: ChartAxisTick[], far: boolean) => {
		const place = { far, baseline: undefined, dates: false }

		return orientation === 'vertical'
			? yAxisParts(plot, ticks, place)
			: xAxisParts(plot, ticks, { ...place, line: false })
	}

	return [
		...(drawing.valueScale ? axis(drawing.valueTicks, false) : []),
		...(drawing.value2Scale ? axis(drawing.value2Ticks, true) : []),
	]
}

/**
 * The category axis: an x axis under a vertical chart, with its line at the
 * zero rule or the floor, and a y axis beside a horizontal chart, with its
 * line only at the zero rule.
 *
 * @internal
 */
function bandAxisParts(drawing: CartesianDrawing): ScenePart[] {
	if (drawing.bandPositions.length === 0) return []

	const place = { far: false, baseline: drawing.categoryBaseline, dates: drawing.dates }

	return drawing.orientation === 'vertical'
		? xAxisParts(drawing.plot, drawing.bandTicks, { ...place, line: true })
		: yAxisParts(drawing.plot, drawing.bandTicks, place)
}

/** The axis titles. @internal */
export function titleParts(titles: readonly ChartAxisTitlePlacement[]): ScenePart[] {
	return titles.map((title) =>
		textPart(title, {
			role: 'title',
			text: title.text,
			lines: null,
			align: TITLE,
			rotate: title.rotate,
			leading: 0,
		}),
	)
}

/**
 * The scene of a cartesian chart at each size, for the step search:
 * the chrome of the drawing and then the marks that the chart gives it.
 *
 * @param source - The drawing at each size, as the hook lays it out.
 * @param marks - The marks of the chart in a drawing, or `null` where its
 * marks have no prepaint.
 * @internal
 */
export function cartesianScene(
	source: CartesianPrepaint,
	marks: (drawing: CartesianDrawing) => ScenePart[] | null,
): PrepaintSource<ScenePart> {
	return {
		heightAt: source.heightAt,
		keyAt: (width) => drawingKey(source.drawingAt(width, source.heightAt(width))),
		sceneAt: (width, height) => {
			const drawing = source.drawingAt(width, height)

			const parts = marks(drawing)

			return parts && { key: drawingKey(drawing), scene: [...axisParts(drawing), ...parts] }
		},
	}
}

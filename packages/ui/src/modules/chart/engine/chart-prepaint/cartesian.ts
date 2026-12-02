/**
 * The scene of a vertical cartesian chart for the prepaint ({@link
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
import { type Vec, valueRule } from '../chart-orientation'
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

/** The label of an axis tick at a point. A date label draws no text. @internal */
function tickLabel(tick: ChartAxisTick, at: Vec, align: TextAlign, dates: boolean): ScenePart {
	return textPart(at, {
		role: 'tick',
		text: dates ? '' : tick.label,
		lines: dates ? null : (tick.lines ?? null),
		align,
		rotate: tick.rotate ?? 0,
		leading: BAND_LABEL_HEIGHT,
	})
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
function axisParts(drawing: CartesianDrawing): ScenePart[] {
	const { plot } = drawing

	const rules = [
		...drawing.gridPositions.map((at) => rulePart('grid', 'x', valueRule('vertical', plot, at))),
		...drawing.categoryGridPositions.map((at) =>
			rulePart('divider', 'y', valueRule('horizontal', plot, at)),
		),
	]

	if (!drawing.axes) return rules

	return [...rules, ...valueAxisParts(drawing), ...bandAxisParts(drawing), ...titleParts(drawing)]
}

/** The labels of the value axes: the primary at the start, the secondary at the end. @internal */
function valueAxisParts({ plot, ...drawing }: CartesianDrawing): ScenePart[] {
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
function bandAxisParts(drawing: CartesianDrawing): ScenePart[] {
	const { plot, floor } = drawing

	if (drawing.bandPositions.length === 0) return []

	const line = drawing.categoryBaseline ?? floor

	return [
		rulePart('axis', 'x', {
			from: { x: plot.x, y: line },
			to: { x: plot.x + plot.width, y: line },
		}),
		...drawing.bandTicks.map((tick) =>
			tickLabel(tick, { x: tick.at, y: floor + GUTTER_GAP }, bandAlign(tick), drawing.dates),
		),
	]
}

/** The axis titles. @internal */
function titleParts(drawing: CartesianDrawing): ScenePart[] {
	return drawing.titles.map((title) =>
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
 * The scene of a vertical cartesian chart at each size, for the step search:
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

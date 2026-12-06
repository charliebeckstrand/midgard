/**
 * The scene of a point chart (scatter, bubble) for the prepaint ({@link
 * prepaintSteps}): the parts of the measured drawing, as plain data with the
 * coordinates of one box size. The prepaint fits each coordinate across the
 * sizes of a step, and `ChartPrepaint` draws the fitted scene.
 *
 * The scene holds the chrome and then the discs, in the order of the measured
 * drawing: the gridlines, the axes, the axis titles, and the discs. The
 * prepaint draws no pointer layer and no crosshair. Those come with the
 * measure.
 */

import type { ChartAxisTick } from '../chart-axes/axis'
import type { ScatterDrawing } from '../chart-geometry/scatter'
import { valueRule } from '../chart-orientation'
import { titleParts, xAxisParts, yAxisParts } from './cartesian'
import { discPart } from './disc'
import type { PrepaintSource } from './engine'
import type { ScenePart } from './prepaint'
import { rulePart } from './rule'

/**
 * The most discs that a point chart draws in its prepaint. The prepaint draws
 * one circle for each disc in each step, where the measured drawing joins the
 * discs of a series in a few paths. A larger cloud thus draws no prepaint, and
 * its box stays empty until it has a width.
 *
 * @internal
 */
export const MAX_PREPAINT_DISCS = 500

/**
 * What the prepaint of a point chart reads: the height of the drawing at a
 * width, and the drawing laid out at a size. The drawing takes the policy of
 * the box that the sizing gives its width, and lays out at the height passed,
 * so a height off that box moves only the coordinates.
 *
 * @internal
 */
export type ScatterPrepaint = {
	heightAt: (width: number) => number
	drawingAt: (width: number, height: number) => ScatterDrawing
}

/**
 * The key of the decisions of a drawing: the parts that it lays out, not
 * where. Two sizes with the same key draw the same parts, so the prepaint fits
 * one scene across them. Each domain is in the key, because a nice domain
 * changes with the tick target.
 *
 * @internal
 */
function drawingKey(drawing: ScatterDrawing): string {
	const ticks = (list: ChartAxisTick[]) => list.map((tick) => [tick.key, tick.label, tick.anchor])

	return JSON.stringify([
		drawing.spark,
		ticks(drawing.xTicks),
		ticks(drawing.yTicks),
		drawing.labels,
		drawing.titles.map((title) => [title.text, title.rotate]),
		drawing.xScale?.domain,
		drawing.yScale?.domain,
	])
}

/**
 * The chrome of a drawing, in the order that `ScatterChartChrome` draws it: the
 * gridlines of the y ticks and of the x ticks, the y axis, the x axis, and the
 * axis titles. The spark tier draws none.
 *
 * @internal
 */
function chromeParts(drawing: ScatterDrawing): ScenePart[] {
	const { plot, xScale, yScale, axes, labels, grid } = drawing

	if (drawing.spark) return []

	const place = { far: false, baseline: undefined, dates: false }

	return [
		...(grid.y && yScale
			? drawing.yTicks.map((tick) => rulePart('grid', 'x', valueRule('vertical', plot, tick.at)))
			: []),
		...(grid.x && xScale
			? drawing.xTicks.map((tick) => rulePart('grid', 'y', valueRule('horizontal', plot, tick.at)))
			: []),
		...(labels.y && yScale ? yAxisParts(plot, drawing.yTicks, place) : []),
		...(axes && xScale
			? xAxisParts(plot, labels.x ? drawing.xTicks : [], { ...place, line: true })
			: []),
		...(axes ? titleParts(drawing.titles) : []),
	]
}

/** The discs of each series, in the order of the measured drawing. @internal */
function discParts(drawing: ScatterDrawing): ScenePart[] {
	return drawing.series.flatMap(({ index, paint, sized, marks }) =>
		marks.map((mark) => discPart(mark, { series: index, paint, sized })),
	)
}

/**
 * The scene of a point chart at each size, for the step search: the chrome of
 * the drawing and then its discs.
 *
 * @param source - The drawing at each size, as the chart lays it out.
 * @internal
 */
export function scatterScene(source: ScatterPrepaint): PrepaintSource<ScenePart> {
	return {
		heightAt: source.heightAt,
		keyAt: (width) => drawingKey(source.drawingAt(width, source.heightAt(width))),
		sceneAt: (width, height) => {
			const drawing = source.drawingAt(width, height)

			return {
				key: drawingKey(drawing),
				scene: [...chromeParts(drawing), ...discParts(drawing)],
			}
		},
	}
}

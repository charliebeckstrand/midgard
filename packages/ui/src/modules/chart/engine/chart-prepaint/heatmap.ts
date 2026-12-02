/**
 * The scene of a heatmap for the prepaint ({@link prepaintSteps}): the axis
 * labels and the cells of the measured drawing, as plain data with the
 * coordinates of one box size. The prepaint fits each coordinate across the
 * sizes of a step, and `ChartPrepaint` draws the fitted scene.
 *
 * The prepaint draws no ring and no pointer layer. Those come with the measure.
 */

import type { ChartAxisTick } from '../chart-axes/axis'
import type { HeatmapDrawing } from '../chart-geometry/heatmap'
import { xAxisParts, yAxisParts } from './cartesian'
import { cellPart } from './cell'
import type { PrepaintSource } from './engine'
import type { ScenePart } from './prepaint'

/**
 * What the prepaint of a heatmap reads: the height of the drawing at a width,
 * and the drawing laid out at a size. A height off that curve moves only the
 * coordinates.
 *
 * @internal
 */
export type HeatmapPrepaint = {
	heightAt: (width: number) => number
	drawingAt: (width: number, height: number) => HeatmapDrawing
}

/** The labels of an axis, as the key of a scene: two sizes with the same labels draw the same parts. @internal */
function ticksKey(ticks: ChartAxisTick[]): string {
	return JSON.stringify(ticks.map((tick) => [tick.key, tick.label]))
}

/** Where the axes of a heatmap draw: the near side, with no axis line. @internal */
const PLACE = { far: false, baseline: undefined, dates: false }

/**
 * The scene of one layer of a heatmap at each size: the parts of the layer in
 * a drawing, and the key of its decisions.
 *
 * @internal
 */
function layerScene(
	source: HeatmapPrepaint,
	layer: (drawing: HeatmapDrawing) => { key: string; scene: ScenePart[] },
): PrepaintSource<ScenePart> {
	return {
		heightAt: source.heightAt,
		keyAt: (width) => layer(source.drawingAt(width, source.heightAt(width))).key,
		sceneAt: (width, height) => layer(source.drawingAt(width, height)),
	}
}

/**
 * The scenes of a heatmap at each size, for the step search, one for each
 * layer of the measured drawing: the row labels, the column labels, and the
 * cells. The labels of each axis thin at their own widths, and the cells do not
 * thin. Thus a scene for each layer keeps the steps of each one few, and the
 * cells draw once for each fit, not once for each step of the labels.
 *
 * @param source - The drawing at each size, as the hook lays it out.
 * @param fills - The color of each cell, row-major, or `null` for the no-data
 * fill.
 * @param axes - Whether the drawing has axes. A spark drawing has none.
 * @internal
 */
export function heatmapScenes(
	source: HeatmapPrepaint,
	fills: readonly (string | null)[],
	axes: boolean,
): PrepaintSource<ScenePart>[] {
	const cells = layerScene(source, (drawing) => ({
		key: '',
		scene: drawing.cells.map((cell, index) => cellPart(cell, fills[index] ?? null)),
	}))

	if (!axes) return [cells]

	const rows = layerScene(source, ({ plot, ticks }) => ({
		key: ticksKey(ticks.y),
		scene: yAxisParts(plot, ticks.y, PLACE),
	}))

	const columns = layerScene(source, ({ plot, ticks }) => ({
		key: ticksKey(ticks.x),
		scene: xAxisParts(plot, ticks.x, { ...PLACE, line: false }),
	}))

	return [rows, columns, cells]
}

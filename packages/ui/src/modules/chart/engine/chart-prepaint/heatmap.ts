/**
 * The scenes of a heatmap for the prepaint ({@link prepaintSteps}): the axis
 * labels and the cells of the measured drawing, as plain data with the
 * coordinates of one box size. The prepaint fits each coordinate across the
 * sizes of a step, and `ChartPrepaint` draws the fitted scene.
 *
 * The prepaint draws no ring and no pointer layer. Those come with the measure.
 */

import type { ChartAxisTick } from '../chart-axes/axis'
import {
	type HeatmapGrid,
	type HeatmapPlane,
	heatmapCells,
	heatmapTicks,
} from '../chart-geometry/heatmap'
import { xAxisParts, yAxisParts } from './cartesian'
import { cellPart } from './cell'
import type { PrepaintSource } from './engine'
import type { ScenePart } from './prepaint'

/**
 * What the prepaint of a heatmap reads: the height of the box at a width, and
 * the plane laid out at a size. A height off that curve moves only the
 * coordinates.
 *
 * @internal
 */
export type HeatmapPrepaint = {
	heightAt: (width: number) => number
	planeAt: (width: number, height: number) => HeatmapPlane
}

/** What a heatmap draws on its plane: the grid, its row labels as they draw, and the fill of each cell. @internal */
export type HeatmapContent = {
	grid: HeatmapGrid
	/** The row label cut with an ellipsis to the room of the gutter, or whole. */
	fitRow: (label: string) => string
	/** The color of each cell, row-major, or `null` for the no-data fill. */
	fills: readonly (string | null)[]
}

/** The labels of an axis, as the key of a scene: two sizes with the same labels draw the same parts. @internal */
function ticksKey(ticks: ChartAxisTick[]): string {
	return JSON.stringify(ticks.map((tick) => [tick.key, tick.label]))
}

/** Where the axes of a heatmap draw: the near side, with no axis line. @internal */
const PLACE = { far: false, baseline: undefined, dates: false }

/**
 * The scene of the labels of one axis at each size. The key reads the labels
 * alone, so a probe of the step search builds no cell.
 *
 * @internal
 */
function labelScene(
	source: HeatmapPrepaint,
	labelsAt: (plane: HeatmapPlane) => { ticks: ChartAxisTick[]; scene: ScenePart[] },
): PrepaintSource<ScenePart> {
	return {
		heightAt: source.heightAt,
		keyAt: (width) => ticksKey(labelsAt(source.planeAt(width, source.heightAt(width))).ticks),
		sceneAt: (width, height) => {
			const { ticks, scene } = labelsAt(source.planeAt(width, height))

			return { key: ticksKey(ticks), scene }
		},
	}
}

/**
 * The scenes of a heatmap at each size, for the step search, one for each
 * layer of the measured drawing: the row labels, the column labels, and the
 * cells. The labels of each axis thin at their own widths, and the cells do not
 * thin. Thus a scene for each layer keeps the steps of each one few, and the
 * cells draw once for each fit, not once for each step of the labels.
 *
 * @param source - The plane at each size, as the hook lays it out.
 * @param content - What the heatmap draws on the plane.
 * @param axes - Whether the drawing has axes. A spark drawing has none.
 * @internal
 */
export function heatmapScenes(
	source: HeatmapPrepaint,
	{ grid, fitRow, fills }: HeatmapContent,
	axes: boolean,
): PrepaintSource<ScenePart>[] {
	// The cells take no decision from the size, so each size has one key.
	const cells: PrepaintSource<ScenePart> = {
		heightAt: source.heightAt,
		keyAt: () => '',
		sceneAt: (width, height) => {
			const { xBand, yBand } = source.planeAt(width, height)

			const scene = heatmapCells(grid.values, xBand, yBand).map((cell, index) =>
				cellPart(cell, fills[index] ?? null),
			)

			return { key: '', scene }
		},
	}

	if (!axes) return [cells]

	const rows = labelScene(source, (plane) => {
		const { y } = heatmapTicks(grid, plane, fitRow)

		return { ticks: y, scene: yAxisParts(plane.plot, y, PLACE) }
	})

	const columns = labelScene(source, (plane) => {
		const { x } = heatmapTicks(grid, plane, fitRow)

		return { ticks: x, scene: xAxisParts(plane.plot, x, { ...PLACE, line: false }) }
	})

	return [rows, columns, cells]
}

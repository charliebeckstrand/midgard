/**
 * The scenes of a heatmap for the prepaint ({@link prepaintSteps}): the axis
 * labels and the cells of the measured drawing, as plain data with the
 * coordinates of one box size. The prepaint fits each coordinate across the
 * sizes of a step, and `ChartPrepaint` draws the fitted scene.
 *
 * The prepaint draws no ring and no pointer layer. Those come with the measure.
 */

import type { ChartAxisTick } from '../chart-axes/axis'
import type { HeatmapGrid, HeatmapPlane } from '../chart-geometry/heatmap'
import { heatmapCells } from '../chart-geometry/heatmap'
import { titleParts, xAxisParts, yAxisParts } from './cartesian'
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

/** What a heatmap draws on its plane: the grid, and the fill of each cell. @internal */
export type HeatmapContent = {
	grid: HeatmapGrid
	/** The color of each cell, row-major, or `null` for the no-data fill. */
	fills: readonly (string | null)[]
}

/** The labels of an axis and their anchors, as the key of a scene: two sizes with the same labels draw the same parts. @internal */
function ticksKey(ticks: ChartAxisTick[]): string {
	return JSON.stringify(ticks.map((tick) => [tick.key, tick.label, tick.anchor]))
}

/**
 * The decisions of the labels that move the cells, as the key of a scene: the
 * axes that show labels. The gutter follows the room of its labels, so a fit
 * that stops holding splits the step where the room stops binding.
 *
 * @internal
 */
function cellsKey({ ticks, titles }: HeatmapPlane): string {
	return `${ticks.x.length > 0}:${ticks.y.length > 0}:${titlesKey(titles)}`
}

/** The texts of the axis titles, as the key of a scene: a title takes a band of the plot. @internal */
function titlesKey(titles: HeatmapPlane['titles']): string {
	return JSON.stringify(titles.map((title) => [title.text, title.rotate]))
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
 * layer of the measured drawing: the row labels, the column labels, the axis
 * titles, and the cells. The labels of each axis fit at their own widths. The
 * cells take a decision only where an axis shows or drops its labels or its
 * title. Thus a scene for
 * each layer keeps the steps of each one few.
 *
 * @param source - The plane at each size, as the hook lays it out.
 * @param content - What the heatmap draws on the plane.
 * @param axes - Whether the drawing has axes. A spark drawing has none.
 * @internal
 */
export function heatmapScenes(
	source: HeatmapPrepaint,
	{ grid, fills }: HeatmapContent,
	axes: boolean,
): PrepaintSource<ScenePart>[] {
	// The row labels take a gutter of the width, and the column labels take a
	// row of the height, so the cells take their decisions from the labels.
	const cells: PrepaintSource<ScenePart> = {
		heightAt: source.heightAt,
		keyAt: (width) => cellsKey(source.planeAt(width, source.heightAt(width))),
		sceneAt: (width, height) => {
			const plane = source.planeAt(width, height)

			const scene = heatmapCells(grid.values, plane.xBand, plane.yBand).map((cell, index) =>
				cellPart(cell, fills[index] ?? null),
			)

			return { key: cellsKey(plane), scene }
		},
	}

	if (!axes) return [cells]

	const rows = labelScene(source, ({ plot, ticks }) => ({
		ticks: ticks.y,
		scene: yAxisParts(plot, ticks.y, PLACE),
	}))

	const columns = labelScene(source, ({ plot, ticks }) => ({
		ticks: ticks.x,
		scene: xAxisParts(plot, ticks.x, { ...PLACE, line: false }),
	}))

	const titles: PrepaintSource<ScenePart> = {
		heightAt: source.heightAt,
		keyAt: (width) => titlesKey(source.planeAt(width, source.heightAt(width)).titles),
		sceneAt: (width, height) => {
			const plane = source.planeAt(width, height)

			return { key: titlesKey(plane.titles), scene: titleParts(plane.titles) }
		},
	}

	return [rows, columns, titles, cells]
}

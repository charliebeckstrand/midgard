// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { resolveFrameSizing } from '../../hooks/use-plot-frame'
import {
	type HeatmapGrid,
	heatmapCells,
	heatmapPlane,
} from '../../modules/chart/engine/chart-geometry/heatmap'
import {
	lengthAt,
	type PrepaintStep,
	prepaintSteps,
} from '../../modules/chart/engine/chart-prepaint/engine'
import { heatmapScenes } from '../../modules/chart/engine/chart-prepaint/heatmap'
import type { ScenePart } from '../../modules/chart/engine/chart-prepaint/prepaint'

/**
 * The error of a fitted coordinate. The fit reads three sizes one px apart, so
 * the rounding of the floats grows with the width.
 */
const FIT_ERROR = 1e-6

/** The most steps that a prepaint draws (`MAX_PREPAINT_STEPS`). */
const MAX_STEPS = 12

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** A week of hours: 24 columns and 7 rows, as the activity heatmap of the docs. */
const GRID: HeatmapGrid = {
	columns: Array.from({ length: 24 }, (_, hour) => String(hour)),
	rows: DAYS,
	values: DAYS.map((_, day) => Array.from({ length: 24 }, (_, hour) => (day + hour) % 5 || null)),
}

/** The drawn width of a row label: a fixed advance for each character, as a table of the font gives it. */
const rowWidth = (text: string) => text.length * 7

/** The sizing of the grid: its shape, held at the widest default ratio. */
const SIZING = { mode: 'aspect' as const, ratio: 24 / 7, cap: true }

const heightAt = (width: number) => resolveFrameSizing(SIZING, width, 0).height

const FILLS = GRID.values.flat().map((value) => (value === null ? null : `#00${value}000`))

/** The steps of each layer of the prepaint on one side of the spark width. */
function sideSteps(spark: boolean): PrepaintStep<ScenePart>[][] {
	const scenes = heatmapScenes(
		{
			heightAt,
			planeAt: (width, height) => heatmapPlane(GRID, rowWidth, { width, height, spark }),
		},
		{ grid: GRID, fitRow: (text) => text, fills: FILLS },
		!spark,
	)

	return scenes.map((scene) => prepaintSteps(scene))
}

/** The fitted cell at `index` of the step that shows at a width, at that width, in px. */
function cellAt(steps: PrepaintStep<ScenePart>[], index: number, width: number) {
	const scene = steps.findLast((step) => step.from <= width)?.scene ?? []

	const cell = scene.filter((part) => part.kind === 'cell')[index]

	if (cell?.kind !== 'cell') throw new Error(`no cell ${index} at ${width}`)

	const height = heightAt(width)

	const at = (name: keyof typeof cell.at) => lengthAt(cell.at[name], width, height)

	return { x: at('x'), y: at('y'), x1: at('x1'), y1: at('y1') }
}

describe('heatmap prepaint', () => {
	it.for([false, true])('keeps a week of hours under the step cap (spark: %s)', (spark) => {
		for (const steps of sideSteps(spark)) {
			expect(steps.length).toBeGreaterThan(0)

			expect(steps.length).toBeLessThanOrEqual(MAX_STEPS)
		}
	})

	it.for([false, true])('places each cell where the measured drawing does (spark: %s)', (spark) => {
		const steps = sideSteps(spark).at(-1) ?? []

		for (const width of [120, 208, 320, 480, 640, 960, 1600]) {
			const { xBand, yBand } = heatmapPlane(GRID, rowWidth, {
				width,
				height: heightAt(width),
				spark,
			})

			const cells = heatmapCells(GRID.values, xBand, yBand)

			for (const index of [0, 23, 100, cells.length - 1]) {
				const cell = cells[index]

				if (!cell) throw new Error(`no cell ${index}`)

				const fitted = cellAt(steps, index, width)

				expect(fitted.x).toBeNear(cell.x, FIT_ERROR)

				expect(fitted.y).toBeNear(cell.y, FIT_ERROR)

				expect(fitted.x1).toBeNear(cell.x + cell.width, FIT_ERROR)

				expect(fitted.y1).toBeNear(cell.y + cell.height, FIT_ERROR)
			}
		}
	})
})

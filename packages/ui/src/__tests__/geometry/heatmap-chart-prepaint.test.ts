// @vitest-environment node
import { describe, expect, it } from 'vitest'
import type { HeatmapGrid, HeatmapText } from '../../modules/chart/engine/chart-geometry/heatmap'
import { heatmapCells, heatmapPlane } from '../../modules/chart/engine/chart-geometry/heatmap'
import type { PrepaintStep } from '../../modules/chart/engine/chart-prepaint/engine'
import { lengthAt, prepaintSteps } from '../../modules/chart/engine/chart-prepaint/engine'
import { heatmapScenes } from '../../modules/chart/engine/chart-prepaint/heatmap'
import type { ScenePart } from '../../modules/chart/engine/chart-prepaint/prepaint'
import { estimateTextFit } from '../../modules/chart/engine/chart-text-width'
import { chartPolicy, findStepWidth } from '../../modules/chart/engine/chart-tier'
import { resolveFrameSizing } from '../../plot/use-plot-frame'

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
	kinds: { x: 'ordered', y: 'names' },
	values: DAYS.map((_, day) => Array.from({ length: 24 }, (_, hour) => (day + hour) % 5 || null)),
}

/** The cut of a label: a fixed advance for each character, as a table of the font gives it. */
const TEXT: HeatmapText = {
	rows: (text, room) => estimateTextFit(text, 7, room),
	columns: (text, room) => estimateTextFit(text, 7, room),
}

/** The sizing of the grid: its shape, held at the widest default ratio. */
const SIZING = { mode: 'aspect' as const, ratio: 24 / 7, cap: true }

const heightAt = (width: number) => resolveFrameSizing(SIZING, width, 0).height

/** The width from which the framed side shows, as the hook finds it. */
const SPARK_AT = findStepWidth((width) => chartPolicy(width, heightAt(width)).tier === 'spark') ?? 0

/** The title of each axis, for the scenes of a titled heatmap. */
const TITLES = { x: 'Hour', y: 'Day' }

/** The plane of one side at a size: the framed side draws labels from the spark width. */
const planeAt = (spark: boolean, titles?: typeof TITLES) => (width: number, height: number) =>
	heatmapPlane(GRID, TEXT, { width, height, axes: !spark && width >= SPARK_AT, titles })

const FILLS = GRID.values.flat().map((value) => (value === null ? null : `#00${value}000`))

/** The steps of each layer of the prepaint on one side of the spark width. */
function sideSteps(spark: boolean, titles?: typeof TITLES): PrepaintStep<ScenePart>[][] {
	const scenes = heatmapScenes(
		{
			heightAt,
			planeAt: planeAt(spark, titles),
		},
		{ grid: GRID, fills: FILLS },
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
			const { xBand, yBand } = planeAt(spark)(width, heightAt(width))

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

	it('places the cells and the axis titles of a titled heatmap where the measured drawing does', () => {
		const layers = sideSteps(false, TITLES)

		const steps = layers.at(-1) ?? []

		const titleSteps = layers.at(-2) ?? []

		for (const width of [320, 480, 640, 960, 1600]) {
			const plane = planeAt(false, TITLES)(width, heightAt(width))

			const [cell] = heatmapCells(GRID.values, plane.xBand, plane.yBand)

			if (!cell) throw new Error('no cell')

			expect(cellAt(steps, 0, width).x).toBeNear(cell.x, FIT_ERROR)

			expect(cellAt(steps, 0, width).y1).toBeNear(cell.y + cell.height, FIT_ERROR)

			const scene = titleSteps.findLast((step) => step.from <= width)?.scene ?? []

			const texts = scene.flatMap((part) => (part.kind === 'text' ? [part.text] : []))

			expect(texts).toEqual(plane.titles.map((title) => title.text))
		}

		// A wide box draws both titles; a narrow box draws none.
		expect(planeAt(false, TITLES)(960, heightAt(960)).titles).toHaveLength(2)

		expect(planeAt(false, TITLES)(320, heightAt(320)).titles).toHaveLength(0)
	})
})

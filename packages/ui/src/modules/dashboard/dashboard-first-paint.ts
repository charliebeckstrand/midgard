import type { DashboardCell, DashboardTileDemands } from './engine/dashboard-layout'
import { shelfPaint } from './engine/dashboard-layout'
import { projectionSteps } from './engine/dashboard-responsive'

/** The inputs of the first paint of one board. */
type FirstPaintOptions = {
	/** The cells of the server render: the saved layout, resolved against the declared tiles. */
	cells: readonly DashboardCell[]
	/** The demands that the children of the board declare, by tile id. */
	demands: ReadonlyMap<string, DashboardTileDemands>
	/** The column count. */
	columns: number
	/** The gutter in px. */
	gap: number
}

/**
 * `value` as a quoted CSS string. Each character that is not a letter, a digit,
 * `_`, or `-` takes a hex escape, so no id closes the string or the `<style>`.
 */
function cssString(value: string): string {
	const escaped = value.replace(/[^\w-]/gu, (char) => `\\${char.codePointAt(0)?.toString(16)} `)

	return `"${escaped}"`
}

/** A length in px, with no more than three decimals. */
function px(value: number): string {
	return `${Number(value.toFixed(3))}px`
}

/**
 * The style sheet of the first paint of a board: a container query for each
 * step of the responsive projection, which paints the shelves of that step.
 *
 * The server cannot measure the container, so its markup holds each tile at its
 * cell of the saved layout. On a narrow container the store then paints a
 * re-pack. These rules paint that re-pack from the first frame: the canvas
 * takes rows of auto height, each tile takes the paint of {@link shelfPaint},
 * and the column guides and the splitters of edit mode hide. Each rule applies
 * only while the canvas has no `data-measured`, and it takes `!important` to
 * pass the inline style. After the first measurement, the inline style of the
 * store takes over, with the same paint.
 *
 * @remarks
 * Only the tiles that the children declare get a rule, also a tile with no
 * entry. A tile that takes the height of its content keeps it through these
 * rules, because the class of the tile passes them (`shelfPaint`). A rule
 * selects a tile by `data-tile-id`,
 * under the board whose `data-dashboard` is `scope`. The canvas spans the
 * container, so each step reads the container at its width.
 *
 * @internal
 */
export function firstPaintRules(
	scope: string,
	{ cells, demands, columns, gap }: FirstPaintOptions,
): string {
	const steps = projectionSteps(cells, { gap, columns, demands })

	const canvas = `[data-dashboard=${cssString(scope)}]>[data-slot=dashboard-canvas]:not([data-measured])`

	// The column guides and the splitters belong to the saved layout, and not to the re-pack.
	const savedChrome = `${canvas}::before,${canvas}>*>[data-slot=dashboard-resize-handle]{display:none!important}`

	// The declarations that the rules before this step give each tile. The first step writes each tile.
	const painted = new Map<string, string>()

	let sheet = ''

	steps.forEach((step, index) => {
		// Each step is a re-pack, and each later step is narrower, so one canvas rule holds for all.
		let rules = index === 0 ? `${canvas}{grid-auto-rows:auto!important}${savedChrome}` : ''

		for (const cell of step.cells) {
			const paint = shelfPaint(cell)

			const declarations = `grid-area:${paint.gridArea}!important;min-height:${paint.minHeight}!important;contain:${paint.contain}!important`

			if (painted.get(cell.id) === declarations) continue

			painted.set(cell.id, declarations)

			rules += `${canvas}>[data-tile-id=${cssString(cell.id)}]{${declarations}}`
		}

		if (rules !== '') sheet += `@container (width < ${px(step.below)}){${rules}}`
	})

	return sheet
}

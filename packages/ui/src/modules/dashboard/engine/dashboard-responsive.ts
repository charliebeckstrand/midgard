/**
 * The responsive projection of the dashboard. When the container renders a tile
 * under its `minWidth`, the board paints a content-first re-pack of the same
 * layout. The starved tiles widen, and the tiles fill shelves in reading order.
 * Each shelf stretches to the full span, and a narrow board becomes a stack.
 * Each tile keeps its shape: a free-form tile scales its row span with its
 * column span, and a tile with a fixed ratio derives its height. A tile that
 * takes the height of its content gets that height from CSS, with no measurement.
 * A tile of fixed shape stretches to a taller tile of its shelf.
 *
 * The projection is a view. It never writes to the saved layout, and the saved
 * layout returns when the container is wide enough again. There is no
 * breakpoint: the demands of the tiles decide. The projection holds no state,
 * and the store adds a hold of 24 px to the return ({@link PROJECTION_HOLD}).
 */

import type { DashboardCell, DashboardTileDemands } from './dashboard-layout'
import { heightAt, minColumns, sameGeometry } from './dashboard-layout'

/**
 * The hold of the responsive projection, in px. A projection on screen reads the
 * container width less the hold, so the saved layout returns only past the
 * threshold plus the hold.
 *
 * @remarks
 * In a scroll box with a classic scrollbar, the width of the board can follow its
 * height. When the saved layout overflows the box and the projection fits it, the
 * scrollbar comes and goes with the projection. With no hold, the board then
 * switches between the two on each frame. A classic scrollbar is about 15 px
 * wide, and the hold covers a scrollbar up to 24 px wide. One of the two states
 * therefore holds.
 *
 * A wider scrollbar, such as a styled `::-webkit-scrollbar` of 30 px, still
 * switches the board on each frame. A scroll box with `scrollbar-gutter: stable`
 * always reserves the width of its scrollbar, so no scrollbar starts the loop.
 */
export const PROJECTION_HOLD = 24

/**
 * The row span of a free-form tile at `w` columns. It keeps the shape of the
 * saved cell, because the rows follow the column pitch. A tile that widens
 * without it goes flat, and its content clips.
 */
function scaledHeight(cell: DashboardCell, w: number): number {
	return Math.max(1, Math.round((cell.h * w) / cell.w))
}

/** The inputs of one projection. */
export type DashboardProjectionOptions = {
	/** The container width in px. The value `0` means not measured, and it projects nothing. */
	width: number
	/** The gutter in px. */
	gap: number
	/** The column count. */
	columns: number
	/** The registered demands of the tiles. */
	demands: ReadonlyMap<string, DashboardTileDemands>
}

/** The result of one projection. */
export type DashboardProjection = {
	/** The cells to paint. */
	cells: readonly DashboardCell[]
	/** Whether the cells are the input cells, unchanged. */
	identity: boolean
}

/** One shelf of tiles in the re-pack. */
type Shelf = { cells: DashboardCell[]; spans: number[]; used: number }

/**
 * Places one shelf as shelf `y`. The spare columns spread across the tiles in
 * proportion to their spans, so the shelf fills the width.
 */
function placeShelf(
	shelf: Shelf,
	y: number,
	columns: number,
	demands: ReadonlyMap<string, DashboardTileDemands>,
	into: Map<string, DashboardCell>,
): void {
	const spare = columns - shelf.used

	const extras = shelf.spans.map((span) => Math.floor((spare * span) / shelf.used))

	let remainder = spare - extras.reduce((sum, extra) => sum + extra, 0)

	let x = 0

	shelf.cells.forEach((cell, index) => {
		const w = (shelf.spans[index] ?? cell.w) + (extras[index] ?? 0) + (remainder > 0 ? 1 : 0)

		if (remainder > 0) remainder -= 1

		const h = heightAt(w, scaledHeight(cell, w), demands.get(cell.id)?.ratio)

		into.set(cell.id, { ...cell, x, y, w, h })

		x += w
	})
}

/**
 * Projects `cells` for a container `width` px wide. It returns the input when
 * each tile has the width that it demands.
 *
 * @remarks
 * In the re-pack, `y` is the index of the shelf, and not a row. The board paints
 * each shelf as one grid row of auto height. CSS then gives the shelf the height
 * of its tallest tile, also of a tile that takes the height of its content, and
 * the next shelf starts under it. `h` is the row span of a tile with a fixed
 * shape. A tile that takes the height of its content ignores `h`, and it
 * stretches to the height of its shelf.
 */
export function projectLayout(
	cells: readonly DashboardCell[],
	{ width, gap, columns, demands }: DashboardProjectionOptions,
): DashboardProjection {
	if (width <= 0) return { cells, identity: true }

	const pitch = width / columns

	const spans = new Map<string, number>()

	let starved = false

	for (const cell of cells) {
		const minWidth = demands.get(cell.id)?.minWidth

		const span =
			minWidth === undefined ? cell.w : Math.max(cell.w, minColumns(minWidth, gap, pitch, columns))

		spans.set(cell.id, span)

		if (span > cell.w) starved = true
	}

	if (!starved) return { cells, identity: true }

	const order = cells.toSorted((a, b) => a.y - b.y || a.x - b.x)

	const placed = new Map<string, DashboardCell>()

	let shelf: Shelf = { cells: [], spans: [], used: 0 }

	let y = 0

	for (const cell of order) {
		const span = spans.get(cell.id) ?? cell.w

		if (shelf.used > 0 && shelf.used + span > columns) {
			placeShelf(shelf, y, columns, demands, placed)

			y += 1

			shelf = { cells: [], spans: [], used: 0 }
		}

		shelf.cells.push(cell)

		shelf.spans.push(span)

		shelf.used += span
	}

	if (shelf.used > 0) placeShelf(shelf, y, columns, demands, placed)

	return { cells: cells.map((cell) => placed.get(cell.id) ?? cell), identity: false }
}

/**
 * The narrowest column span that holds `minWidth` px on the narrowest canvas that
 * shows `cells` as saved. A tile that is as wide as the board does not limit that
 * canvas.
 *
 * @remarks
 * The span comes from the spans of the cells and not from a column pitch. A pitch
 * is a rounded quotient, so a tile could need one column more than its saved span.
 */
export function legibleColumns(
	minWidth: number,
	cells: readonly DashboardCell[],
	{ gap, columns, demands }: Omit<DashboardProjectionOptions, 'width'>,
): number {
	const spans = cells.flatMap(({ id, w }) => {
		const least = demands.get(id)?.minWidth

		return least === undefined || w >= columns
			? []
			: Math.ceil(((minWidth + gap) * w) / (least + gap))
	})

	return Math.min(columns, ...spans)
}

/** One step of the projection at rest: the cells for each width under `below`. */
export type DashboardProjectionStep = {
	/** The width in px under which the step applies, until the next step. */
	below: number
	/** The cells to paint. */
	cells: readonly DashboardCell[]
}

/**
 * Each projection that the store paints at rest from its first measurement, from
 * the widest step to the narrowest. A width at or past the first `below` paints
 * `cells`. The server cannot measure, so the board writes these steps as
 * container queries. The first paint is then the paint that the measurement keeps.
 *
 * @remarks
 * The first projected frame reads the width less {@link PROJECTION_HOLD}, as the
 * store does. A span changes only where `minWidth` plus the gutter fills a whole
 * column count, so each step holds between two such widths. A step that paints
 * the same cells as the step before it joins that step.
 */
export function projectionSteps(
	cells: readonly DashboardCell[],
	{ gap, columns, demands }: Omit<DashboardProjectionOptions, 'width'>,
): DashboardProjectionStep[] {
	// The widest width at which a tile starves, and the widths past the hold where a span changes.
	let start = 0

	const edges: number[] = []

	for (const cell of cells) {
		const minWidth = demands.get(cell.id)?.minWidth

		if (minWidth === undefined || cell.w >= columns) continue

		const need = (minWidth + gap) * columns

		start = Math.max(start, need / cell.w)

		for (let span = cell.w; span < columns; span++) edges.push(need / span + PROJECTION_HOLD)
	}

	if (start === 0) return []

	const bounds = [start, ...new Set(edges.filter((edge) => edge < start))].sort((a, b) => b - a)

	const steps: DashboardProjectionStep[] = []

	bounds.forEach((below, index) => {
		const floor = bounds[index + 1] ?? 0

		// Each width in the step paints the same spans, so its middle stands for the step.
		const width = Math.max(1, (below + floor) / 2 - PROJECTION_HOLD)

		const projected = projectLayout(cells, { width, gap, columns, demands }).cells

		const last = steps.at(-1)

		if (last !== undefined && sameGeometry(last.cells, projected)) return

		steps.push({ below, cells: projected })
	})

	return steps
}

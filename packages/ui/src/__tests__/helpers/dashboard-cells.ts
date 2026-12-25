import type { DashboardCell } from '../../modules/dashboard/engine/dashboard-layout'
import type { DashboardLimits } from '../../modules/dashboard/engine/dashboard-tiling'

/**
 * Cell fixtures for the node suites of the dashboard engine.
 *
 * Not re-exported from `helpers/index.ts`. The barrel loads user-event, which
 * needs a window, and the engine suites run with none. Each suite imports this
 * module by its path.
 */

/**
 * A cell of the board, as the engine reads it.
 *
 * @param fixed - Whether the tile is static, so that no gesture moves it.
 * @returns The cell.
 */
export function cell(
	id: string,
	x: number,
	y: number,
	w: number,
	h: number,
	fixed = false,
): DashboardCell {
	return { id, x, y, w, h, static: fixed }
}

/**
 * The origin of each cell, by its id.
 *
 * @param cells - The cells to read. An absent list gives no origin.
 * @returns The column and the row of each cell.
 */
export function origins(
	cells: readonly DashboardCell[] | undefined,
): Record<string, [number, number]> {
	return Object.fromEntries((cells ?? []).map((item) => [item.id, [item.x, item.y]]))
}

/**
 * `cells` over four tiles that interlock, so that no straight line divides the
 * board into rows. A gesture on such a board changes only the tiles that it names.
 *
 * @param cells - The cells of the board, over row 100.
 * @returns The cells, and then the four tiles `lock-1` to `lock-4`.
 */
export function interlock(cells: readonly DashboardCell[]): DashboardCell[] {
	return [
		...cells,
		cell('lock-1', 0, 100, 16, 8),
		cell('lock-2', 16, 100, 8, 16),
		cell('lock-3', 8, 116, 16, 8),
		cell('lock-4', 0, 108, 8, 16),
	]
}

/** No limit on any tile. */
export const NO_LIMITS: DashboardLimits = new Map()

/**
 * The resize policy of the dashboard. On a board that reads as rows, the edge that
 * moves is shared, so the tiles on its other side give or take the difference
 * (`dashboard-tiling`). On a board with tiles that interlock, a resize changes the
 * resized tile only, and the tile grows until it meets a neighbor or the edge of
 * the canvas. A tile stays between its minimum and its maximum span in each case.
 */

import { clamp } from '../../../utilities/clamp'
import type { DashboardCell, DashboardTileDemands } from './dashboard-layout'
import { clampSpan, fits, heightAt, minColumns, sameGeometry } from './dashboard-layout'
import type { DashboardLimits } from './dashboard-tiling'
import { tilingResize } from './dashboard-tiling'

/** The edge that a resize handle drives. The corner drives both axes. */
export type DashboardResizeEdge = 'e' | 's' | 'se'

/** The limits of one resize. */
export type DashboardResizeLimits = {
	/** The column count of the canvas. */
	columns: number
	/** The narrowest column span: the larger of the `minWidth` floor and `minSize.w`. */
	minW: number
	/** The widest column span, from `maxSize.w`. */
	maxW?: number
	/** The lowest row span, from `minSize.h`. A tile with a fixed ratio ignores it. */
	minH?: number
	/** The highest row span, from `maxSize.h`. A tile with a fixed ratio ignores it. */
	maxH?: number
	/** The fixed ratio of the tile, which makes its height follow its width. */
	ratio?: number
}

/** The measure of the canvas that the width floor of a resize reads. */
export type DashboardResizeMeasure = {
	/** The column count of the canvas. */
	columns: number
	/** The gutter between tiles, in px. */
	gap: number
	/** The column pitch, in px. */
	pitch: number
}

/** The spans that one resize can reach, in grid units. */
export type DashboardResizeRange = {
	/** The narrowest column span. */
	minW: number
	/** The widest column span. */
	maxW: number
	/** The lowest row span. */
	minH: number
	/** The highest row span, or `undefined` when the height has no maximum. */
	maxH?: number
}

/**
 * The narrowest column span that a resize gives a tile with `demand`. It is the
 * larger of `minSize.w` and the span that `minWidth` needs at the pitch.
 */
export function resizeFloor(
	demand: DashboardTileDemands | undefined,
	{ columns, gap, pitch }: DashboardResizeMeasure,
): number {
	const legible =
		demand?.minWidth === undefined ? 1 : minColumns(demand.minWidth, gap, pitch, columns)

	// The legible width in px and the grid-unit minimum both floor the span, so the larger wins.
	return Math.max(legible, demand?.minSize?.w ?? 1)
}

/**
 * The limits of one resize of a tile with `demand`.
 *
 * @param minW - The width floor, from {@link resizeFloor}.
 */
export function resizeLimits(
	demand: DashboardTileDemands | undefined,
	columns: number,
	minW: number,
): DashboardResizeLimits {
	return {
		columns,
		minW,
		maxW: demand?.maxSize?.w,
		minH: demand?.minSize?.h,
		maxH: demand?.maxSize?.h,
		ratio: demand?.ratio,
	}
}

/**
 * The spans that a resize of the tile at column `x` can reach. The width stays
 * inside the right edge, and a minimum wins over a smaller maximum.
 * {@link resizePreview} clamps into this range, and the splitters report it.
 */
export function resizeRange(limits: DashboardResizeLimits, x: number): DashboardResizeRange {
	const room = limits.columns - x

	const minW = clamp(limits.minW, 1, room)

	// The height of a tile with a fixed ratio follows its width, so only a
	// free-form tile reads the height limits.
	const free = limits.ratio === undefined

	const minH = free ? Math.max(1, limits.minH ?? 1) : 1

	const maxH = free && limits.maxH !== undefined ? Math.max(minH, limits.maxH) : undefined

	return { minW, maxW: clamp(limits.maxW ?? room, minW, room), minH, maxH }
}

/** Whether an edge drives the width. */
export function drivesWidth(edge: DashboardResizeEdge): boolean {
	return edge !== 's'
}

/** Whether an edge drives the height. A tile with a fixed ratio has no free height. */
export function drivesHeight(edge: DashboardResizeEdge, ratio: number | undefined): boolean {
	return edge !== 'e' && ratio === undefined
}

/**
 * The cells after the tile `id` resizes toward `w` × `h`, or `null` when no tile
 * changes.
 *
 * @param tiles - The limits of each tile, which the tiles around the edge keep.
 */
export function resizePreview(
	snapshot: readonly DashboardCell[],
	id: string,
	w: number,
	h: number,
	limits: DashboardResizeLimits,
	tiles: DashboardLimits,
): DashboardCell[] | null {
	const origin = snapshot.find((cell) => cell.id === id)

	if (origin === undefined || origin.static) return null

	const tiled = tilingPreview(snapshot, origin, w, h, limits, tiles)

	return tiled === undefined ? freeResize(snapshot, id, w, h, limits) : tiled
}

/**
 * The cells after the tile `id` resizes toward `w` × `h` on a board that has no
 * rows to read, or `null` when the tile cannot change. The width resolves first, then the height. Each axis
 * clamps into its limits, and then it backs off one unit at a time until the cell
 * fits. The width never passes the right edge, even for a larger minimum.
 */
export function freeResize(
	snapshot: readonly DashboardCell[],
	id: string,
	w: number,
	h: number,
	limits: DashboardResizeLimits,
): DashboardCell[] | null {
	const origin = snapshot.find((cell) => cell.id === id)

	if (origin === undefined || origin.static) return null

	const { columns, ratio } = limits

	const { minW, maxW, minH, maxH } = resizeRange(limits, origin.x)

	let width = clampSpan(Math.round(w), minW, maxW)

	while (
		width > minW &&
		!fits(snapshot, { ...origin, w: width, h: heightAt(width, origin.h, ratio) }, columns)
	) {
		width -= 1
	}

	let height = heightAt(width, clampSpan(Math.round(h), minH, maxH), ratio)

	if (ratio === undefined) {
		while (height > minH && !fits(snapshot, { ...origin, w: width, h: height }, columns)) {
			height -= 1
		}
	}

	const next = { ...origin, w: width, h: height }

	if (!fits(snapshot, next, columns)) return null

	if (next.w === origin.w && next.h === origin.h) return null

	return snapshot.map((cell) => (cell.id === id ? next : cell))
}

/**
 * The resize on a board that stays full, or `undefined` when the board has no rows
 * to read. The edge goes as near to the target as the tiles around it allow.
 */
function tilingPreview(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	w: number,
	h: number,
	limits: DashboardResizeLimits,
	tiles: DashboardLimits,
): DashboardCell[] | null | undefined {
	const { columns, ratio } = limits

	const { minW, maxW, minH, maxH } = resizeRange(limits, origin.x)

	const resize = (width: number, height: number) =>
		tilingResize(snapshot, origin.id, width, height, columns, tiles)

	if (resize(origin.w, origin.h) === null) return undefined

	let width = clampSpan(Math.round(w), minW, maxW)

	while (width !== origin.w && resize(width, origin.h) === null) width += width < origin.w ? 1 : -1

	let height = ratio === undefined ? clampSpan(Math.round(h), minH, maxH) : origin.h

	while (height !== origin.h && resize(width, height) === null) {
		height += height < origin.h ? 1 : -1
	}

	return width === origin.w && height === origin.h ? null : resize(width, height)
}

/** Whether two previews paint the same board. Two `null` previews are the same. */
export function samePreview(
	a: readonly DashboardCell[] | null,
	b: readonly DashboardCell[] | null,
): boolean {
	if (a === null || b === null) return a === b

	return sameGeometry(a, b)
}

/**
 * The cells after one step of the span of the tile `id`: `dw` columns and `dh`
 * rows, each `-1`, `0`, or `1`. It returns `null` when the step does not change
 * the span in its direction, so a saved span outside the limits does not jump
 * the other way. A tile with a fixed ratio has no free height, so it takes no
 * height step.
 */
export function stepSpan(
	snapshot: readonly DashboardCell[],
	id: string,
	dw: number,
	dh: number,
	limits: DashboardResizeLimits,
	tiles: DashboardLimits,
): DashboardCell[] | null {
	const origin = snapshot.find((cell) => cell.id === id)

	if (origin === undefined || (dh !== 0 && limits.ratio !== undefined)) return null

	const preview = resizePreview(snapshot, id, origin.w + dw, origin.h + dh, limits, tiles)

	const next = preview?.find((cell) => cell.id === id)

	if (preview === null || next === undefined) return null

	const grows = (delta: number, from: number, to: number) => delta === 0 || delta * (to - from) > 0

	return grows(dw, origin.w, next.w) && grows(dh, origin.h, next.h) ? preview : null
}

/**
 * The drag policy of the dashboard. It decides what one target cell previews, and
 * it reads only the snapshot from the start of the drag. The preview therefore
 * can never feed back into the answer.
 *
 * The policy tries four answers in order:
 *
 * 1. The target cells are free: the tile moves there.
 * 2. An equal-span tile covers at least half of the target: the two reorder. A
 *    partner in the same row shifts the run between them; another partner swaps.
 * 3. Else the tile snaps to the nearest free origin on the board. The drag
 *    therefore needs no precise aim, and the placeholder never goes away.
 * 4. When that nearest origin is the start cell, a drop changes nothing.
 *
 * Only the tiles that the answer names move. Nothing moves on its own.
 *
 * In the re-pack, the board is a stack of shelves, and a drag reorders it as a
 * list ({@link stackPreview}).
 */

import { clamp } from '../../../utilities/clamp'
import { moveItem } from '../../../utilities/move-item'
import type { DashboardCell } from './dashboard-layout'
import {
	ROW_SUBDIVISION,
	bottom,
	fits,
	moveCell,
	overlapArea,
	patchCells,
	readingOrder,
	shiftCells,
	swapCells,
} from './dashboard-layout'
import { besidePeer, inLine, makeRoom, onLine, reorderLine, travelDistance } from './dashboard-room'

/** How a drag preview changes the board. */
export type DashboardDragKind = 'move' | 'shift' | 'swap'

/** The board that one target cell previews. */
export type DashboardDragPreview = {
	/** The snapshot with the change applied. */
	cells: DashboardCell[]
	/** The kind of change. */
	kind: DashboardDragKind
	/** The tile that a shift or a swap reorders against. */
	partner?: string
}

/** An offset on the screen, in px. */
export type DashboardOffset = { x: number; y: number }

/**
 * The range of origins that a dragged tile can reach. A tile can go one row band
 * under the lowest other tile, so a drag can open a new row.
 */
export type DashboardDragTravel = {
	/** The largest `x` origin. */
	maxX: number
	/** The largest `y` origin. */
	maxY: number
}

/** The travel range of the tile `id` over `snapshot`. */
export function dragTravel(
	snapshot: readonly DashboardCell[],
	id: string,
	columns: number,
): DashboardDragTravel {
	const origin = snapshot.find((cell) => cell.id === id)

	if (origin === undefined) return { maxX: 0, maxY: 0 }

	return {
		maxX: Math.max(0, columns - origin.w),
		maxY: Math.max(origin.y, bottom(snapshot, id)),
	}
}

/**
 * The pointer offset in px, clamped so that the tile at `origin` stays inside
 * its travel range. The range is in columns, so a right-to-left board flips the
 * horizontal offset into columns and back. The carried tile paints this offset,
 * and the drag target is the origin plus this offset in grid units.
 *
 * @param offset - The pointer offset from the start of the drag, in px.
 * @param pitch - The column pitch in px, above 0.
 * @param inline - The inline direction of the canvas: `1` for ltr, `-1` for rtl.
 */
export function travelOffset(
	origin: DashboardCell,
	offset: DashboardOffset,
	travel: DashboardDragTravel,
	pitch: number,
	inline: 1 | -1,
): DashboardOffset {
	const row = pitch / ROW_SUBDIVISION

	return {
		x: inline * clamp(inline * offset.x, -origin.x * pitch, (travel.maxX - origin.x) * pitch),
		y: clamp(offset.y, -origin.y * row, (travel.maxY - origin.y) * row),
	}
}

/**
 * The free origin nearest to `(x, y)` for the tile `id`, inside the travel
 * range. The distance counts one column as four rows, so the search is round on
 * screen, and a tie goes to the start cell. The row under the lowest tile is
 * always free, so an origin always exists. It returns `null` when the nearest
 * origin is the start cell, where a drop changes nothing.
 *
 * @remarks
 * The search walks out from row `y`, one row up and one row down at each step.
 * No origin `d` rows away is nearer than `d²`, so the walk stops when `d²` passes
 * the best distance. On a board with no overlap the start cell fits, so the cost
 * follows the length of the drag, not the depth of the board. Between equal
 * distances, the upper row wins, and then the left column.
 *
 * @param x - The target column, a whole number.
 * @param y - The target row, a whole number.
 */
export function nearestFit(
	snapshot: readonly DashboardCell[],
	id: string,
	x: number,
	y: number,
	columns: number,
): { x: number; y: number } | null {
	const origin = snapshot.find((cell) => cell.id === id)

	if (origin === undefined) return null

	const { maxX, maxY } = dragTravel(snapshot, id, columns)

	const search: FitSearch = { snapshot, origin, x, y, maxX, columns }

	let best: FitCandidate | null = null

	for (let step = 0; y - step >= 0 || y + step <= maxY; step++) {
		if (best !== null && step ** 2 > best.distance) break

		for (const cy of rowsAt(y, step, maxY)) best = scanRow(search, cy, best)
	}

	if (best === null || (best.x === origin.x && best.y === origin.y)) return null

	return { x: best.x, y: best.y }
}

/** What {@link scanRow} reads: the board, the dragged tile, the target, and the travel range. */
type FitSearch = {
	snapshot: readonly DashboardCell[]
	origin: DashboardCell
	x: number
	y: number
	maxX: number
	columns: number
}

/** One origin that {@link nearestFit} weighs, with its distance from the target. */
type FitCandidate = { x: number; y: number; distance: number }

/**
 * The rows `step` rows from `y`, inside `[0, maxY]`. The upper row comes first,
 * and {@link nearer} settles a tie with a row that a later step visits.
 */
function rowsAt(y: number, step: number, maxY: number): number[] {
	const rows = step === 0 ? [y] : [y - step, y + step]

	return rows.filter((cy) => cy >= 0 && cy <= maxY)
}

/** The nearer of `best` and each origin in row `cy` where the tile fits. */
function scanRow(search: FitSearch, cy: number, best: FitCandidate | null): FitCandidate | null {
	const { snapshot, origin, x, y, maxX, columns } = search

	let result = best

	for (let cx = 0; cx <= maxX; cx++) {
		// The start cell wins a tie at its distance, so a drop there changes nothing.
		const home = cx === origin.x && cy === origin.y ? -0.5 : 0

		const candidate = {
			x: cx,
			y: cy,
			distance: ((cx - x) * ROW_SUBDIVISION) ** 2 + (cy - y) ** 2 + home,
		}

		if (result !== null && !nearer(candidate, result)) continue

		if (fits(snapshot, { ...origin, x: cx, y: cy }, columns)) result = candidate
	}

	return result
}

/** Whether `a` comes before `b`: by distance, then by row, then by column. */
function nearer(a: FitCandidate, b: FitCandidate): boolean {
	if (a.distance !== b.distance) return a.distance < b.distance

	return a.y === b.y ? a.x < b.x : a.y < b.y
}

/** Whether `peer` can reorder with `origin`: it is not static, and it has the span of `origin`. */
function reorderable(peer: DashboardCell, origin: DashboardCell): boolean {
	return !peer.static && peer.w === origin.w && peer.h === origin.h
}

/**
 * The peer that covers the most of `target`, or `undefined` when no peer touches it.
 * At equal coverage, a peer that can reorder with `origin` wins over a peer that
 * cannot. Such a peer ties the maximum only at exactly half coverage, so the
 * reorder at half coverage does not depend on the array order.
 */
function dominantPeer(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	target: DashboardCell,
): DashboardCell | undefined {
	let dominant: DashboardCell | undefined

	let most = 0

	for (const peer of snapshot) {
		if (peer.id === target.id) continue

		const area = overlapArea(peer, target)

		const wins =
			area > most ||
			(area === most &&
				dominant !== undefined &&
				reorderable(peer, origin) &&
				!reorderable(dominant, origin))

		if (wins) {
			dominant = peer

			most = area
		}
	}

	return dominant
}

/**
 * The preview for the tile `id` at the origin `(x, y)`, or `null` when a drop
 * there changes nothing. The caller rounds and clamps the origin first.
 *
 * @remarks
 * A reorder engages at half coverage, not over half. Between two equal slots
 * the crossover is one column where each slot holds exactly half. A stricter
 * test would block that one column, and the shifted run would move home and
 * back for one step.
 */
export function dragPreview(
	snapshot: readonly DashboardCell[],
	id: string,
	x: number,
	y: number,
	columns: number,
	room = false,
): DashboardDragPreview | null {
	const origin = snapshot.find((cell) => cell.id === id)

	if (origin === undefined || origin.static) return null

	if (x === origin.x && y === origin.y) return null

	const target = { ...origin, x, y }

	if (fits(snapshot, target, columns)) {
		return { cells: moveCell(snapshot, id, x, y), kind: 'move' }
	}

	if (room) {
		const line = linePreview(snapshot, origin, target)

		if (line !== null) return line

		// The tile covers a neighbor of its own row or column, and it did not pass it yet.
		if (holdsLine(snapshot, origin, target)) return null
	}

	const reorder = reorderPreview(snapshot, origin, target)

	if (reorder !== null) return reorder

	const snap = nearestFit(snapshot, id, x, y, columns)

	const insert = room ? insertPreview(snapshot, origin, target, snap ?? origin) : null

	if (insert !== null) return insert

	return snap === null ? null : { cells: moveCell(snapshot, id, snap.x, snap.y), kind: 'move' }
}

const LINE_AXES = ['x', 'y'] as const

/** Whether the peer that covers the most of `target` is in the line that the tile did not leave. */
function holdsLine(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	target: DashboardCell,
): boolean {
	const peer = dominantPeer(snapshot, origin, target)

	return (
		peer !== undefined &&
		LINE_AXES.some((axis) => onLine(origin, target, axis) && inLine(origin, peer, axis))
	)
}

/** The reorder of the row or the column of the tile, or `null` when the tile passes no neighbor. */
function linePreview(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	target: DashboardCell,
): DashboardDragPreview | null {
	for (const axis of LINE_AXES) {
		const reorder = onLine(origin, target, axis) && reorderLine(snapshot, origin, target, axis)

		if (reorder) return { ...reorder, kind: 'shift' }
	}

	return null
}

/**
 * The tile over or under a peer that `target` meets, where the tiles in the way
 * make room. The nearest such place wins. It is `null` when the free place `free`
 * is nearer, so a short travel keeps the start cell. An equal-span peer that
 * covers the most of `target` swaps, so it does not make room.
 */
function insertPreview(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	target: DashboardCell,
	free: { x: number; y: number },
): DashboardDragPreview | null {
	const dominant = dominantPeer(snapshot, origin, target)

	if (dominant === undefined || reorderable(dominant, origin)) return null

	let nearest = travelDistance(free, target)

	let cells: DashboardCell[] | null = null

	for (const peer of snapshot) {
		if (peer.id === origin.id || overlapArea(peer, target) === 0) continue

		const beside = besidePeer(origin, target, peer)

		const change = tradePlaces(snapshot, origin, peer, beside)

		const place = change?.place ?? beside

		const distance = travelDistance(place, target)

		if (distance >= nearest) continue

		if (snapshot.some((cell) => cell.static && overlapArea(cell, place) > 0)) continue

		nearest = distance

		cells = change?.cells ?? makeRoom(snapshot, [place], origin)
	}

	return cells && { cells, kind: 'move' }
}

/**
 * The board where the tile passes under `peer`, and the peer moves up into the
 * place that the tile left. It is `null` when the peer does not fit there.
 */
function tradePlaces(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	peer: DashboardCell,
	beside: DashboardCell,
): { place: DashboardCell; cells: DashboardCell[] } | null {
	if (peer.static || beside.y !== peer.y + peer.h) return null

	const place = { ...beside, y: beside.y - origin.h }

	const cells = makeRoom(snapshot, [place], origin)

	const next = cells.find((cell) => cell.id === peer.id)

	return next !== undefined && next.y < peer.y ? { place, cells } : null
}

/** The reorder against an equal-span partner that covers at least half of `target`, or `null`. */
function reorderPreview(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	target: DashboardCell,
): DashboardDragPreview | null {
	const partner = dominantPeer(snapshot, origin, target)

	if (partner === undefined || !reorderable(partner, origin)) return null

	if (overlapArea(partner, target) * 2 < origin.w * origin.h) return null

	if (partner.y === origin.y) {
		return {
			cells: shiftCells(snapshot, origin.id, partner.id),
			kind: 'shift',
			partner: partner.id,
		}
	}

	return { cells: swapCells(snapshot, origin.id, partner.id), kind: 'swap', partner: partner.id }
}

/**
 * The preview for the tile `id` at place `index` in reading order, for a drag in
 * the re-pack, or `null` when a drop there changes nothing. The re-pack paints
 * the tiles in reading order, so the saved layout takes the new order.
 *
 * @remarks
 * Each tile before the first place that the move changes keeps its cell, and so
 * does each static tile. From that place on, the tiles fill shelves in the new
 * order, as the re-pack does. Each tile keeps its span. A shelf continues after
 * the tile before it, and a tile that does not fit in the columns starts a new
 * shelf under the shelf. A tile that meets a kept cell moves down until it fits.
 * A packed layout therefore keeps its shape, and only the moved run changes.
 *
 * @param index - The place in reading order, from `0`, among all tiles.
 */
export function stackPreview(
	snapshot: readonly DashboardCell[],
	id: string,
	index: number,
	columns: number,
): DashboardCell[] | null {
	const order = readingOrder(snapshot)

	const from = order.indexOf(id)

	const origin = snapshot.find((cell) => cell.id === id)

	const to = clamp(index, 0, order.length - 1)

	if (origin === undefined || origin.static || from === to) return null

	const patch = fillShelves(snapshot, moveItem(order, from, to), Math.min(from, to), columns)

	return patch.size === 0 ? null : patchCells(snapshot, patch)
}

/**
 * The moves that fill shelves with the tiles of `order` from place `first` on.
 * Each tile before `first` keeps its cell, and so does each static tile. See
 * {@link stackPreview}.
 */
function fillShelves(
	snapshot: readonly DashboardCell[],
	order: readonly string[],
	first: number,
	columns: number,
): Map<string, Partial<DashboardCell>> {
	const byId = new Map(snapshot.map((cell) => [cell.id, cell]))

	const kept = order.slice(0, first).flatMap((key) => byId.get(key) ?? [])

	const placed = [...kept, ...snapshot.filter((cell) => cell.static && !kept.includes(cell))]

	// The shelf continues after the last kept tile.
	const last = kept.at(-1)

	let x = last === undefined ? 0 : last.x + last.w

	let y = last?.y ?? 0

	let floor = last === undefined ? 0 : last.y + last.h

	const patch = new Map<string, Partial<DashboardCell>>()

	for (const cell of order.slice(first).flatMap((key) => byId.get(key) ?? [])) {
		if (cell.static) continue

		if (x + cell.w > columns) {
			x = 0

			y = floor
		}

		let top = y

		while (!fits(placed, { ...cell, x, y: top }, columns)) top += 1

		placed.push({ ...cell, x, y: top })

		if (cell.x !== x || cell.y !== top) patch.set(cell.id, { x, y: top })

		x += cell.w

		floor = Math.max(floor, top + cell.h)
	}

	return patch
}

/** The axis and the sign of one step of a tile: `x` counts columns, and `y` counts rows. */
export type DashboardStep = { axis: 'x' | 'y'; sign: 1 | -1 }

/**
 * The preview of one step of the tile `id` along `axis`, for the move menu of a
 * tile, or `null` when no step in that direction changes the board.
 *
 * The target walks one unit at a time from the cell of the tile, in the
 * direction of the step, to the edge of the travel range. The first target that
 * {@link dragPreview} answers with a change in that direction, and that keeps
 * the other axis of the tile, wins. So the step never takes the tile to another
 * row or column. A free cell next to the tile takes one step, as an arrow key
 * does. An equal-span tile on the same row or column changes places with it.
 * A swap with an equal-span tile that is offset on the other axis does not
 * count, and the walk goes on past it.
 */
export function stepPreview(
	snapshot: readonly DashboardCell[],
	id: string,
	{ axis, sign }: DashboardStep,
	columns: number,
	room = false,
): DashboardDragPreview | null {
	const origin = snapshot.find((cell) => cell.id === id)

	if (origin === undefined || origin.static) return null

	const { maxX, maxY } = dragTravel(snapshot, id, columns)

	const max = axis === 'x' ? maxX : maxY

	const cross = axis === 'x' ? 'y' : 'x'

	for (let at = origin[axis] + sign; at >= 0 && at <= max; at += sign) {
		const preview =
			axis === 'x'
				? dragPreview(snapshot, id, at, origin.y, columns, room)
				: dragPreview(snapshot, id, origin.x, at, columns, room)

		const cell = preview?.cells.find((item) => item.id === id)

		if (preview === null || cell === undefined) continue

		const ahead = sign * (cell[axis] - origin[axis]) > 0

		if (ahead && cell[cross] === origin[cross]) return preview
	}

	return null
}

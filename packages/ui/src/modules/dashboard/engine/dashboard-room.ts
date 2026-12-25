/**
 * The push policy of the dashboard: the board makes room for a tile that moves
 * or grows. It reads only the snapshot from the start of the gesture. A tile that
 * moved out of the way thus goes back when the gesture leaves its place, and a
 * cancel returns the full board.
 *
 * Only the tiles in the way move, by the least distance that clears them. A
 * static tile never moves, and it stops the tile that meets it.
 */

import { clamp } from '../../../utilities/clamp'
import { moveItem } from '../../../utilities/move-item'
import type { DashboardCell } from './dashboard-layout'
import { ROW_SUBDIVISION, collides, fits, heightAt, patchCells } from './dashboard-layout'

/** The keys of a cell along one axis and across it. */
const AXES = {
	x: { at: 'x', span: 'w', cross: 'y', crossSpan: 'h' },
	y: { at: 'y', span: 'h', cross: 'x', crossSpan: 'w' },
} as const

/** Whether `cell` meets a static tile of the board. */
function meetsStatic(snapshot: readonly DashboardCell[], cell: DashboardCell): boolean {
	return snapshot.some((other) => other.static && collides(other, cell))
}

/** `cell` moved straight down until it clears each cell of `placed`. */
function sinkBelow(cell: DashboardCell, placed: readonly DashboardCell[]): DashboardCell {
	let next = cell

	let hit = placed.find((other) => collides(other, next))

	while (hit !== undefined) {
		next = { ...next, y: hit.y + hit.h }

		hit = placed.find((other) => collides(other, next))
	}

	return next
}

/**
 * The board after the cells of `anchors` take their places. Each tile in the way
 * moves straight down until it is clear, and it moves the tiles under it in turn.
 *
 * @param vacated - The cell that a dragged tile left. A tile in the way moves up
 * into it when it fits there, and then it does not move down.
 */
export function makeRoom(
	snapshot: readonly DashboardCell[],
	anchors: readonly DashboardCell[],
	vacated?: DashboardCell,
): DashboardCell[] {
	const taken = new Set(anchors.map((cell) => cell.id))

	const rest = snapshot.filter((cell) => !taken.has(cell.id))

	// The cells that moved. Only these push, so a saved overlap stays as saved.
	const moved = [...anchors]

	const placed = [...anchors, ...rest.filter((cell) => cell.static)]

	for (const cell of rest.filter((item) => !item.static).sort((a, b) => a.y - b.y || a.x - b.x)) {
		if (!moved.some((other) => collides(other, cell))) {
			placed.push(cell)

			continue
		}

		const up = vacated && riseInto(cell, vacated, anchors, [...rest, ...placed])

		const next = up ?? sinkBelow(cell, placed)

		moved.push(next)

		placed.push(next)
	}

	return patchCells(snapshot, new Map(moved.map((cell) => [cell.id, cell])))
}

/** `cell` moved up over the anchor that it meets, into the `vacated` cell, or `undefined`. */
function riseInto(
	cell: DashboardCell,
	vacated: DashboardCell,
	anchors: readonly DashboardCell[],
	others: readonly DashboardCell[],
): DashboardCell | undefined {
	const anchor = anchors.find((other) => collides(other, cell))

	if (anchor === undefined) return undefined

	const next = { ...cell, y: anchor.y - cell.h }

	const free = fits(others, next, Number.POSITIVE_INFINITY)

	return free && collides({ ...vacated, id: '' }, next) ? next : undefined
}

/**
 * Whether `cell` is in the row (`x`) or the column (`y`) of `origin`. A row takes
 * tiles of each height. A column takes only tiles of one width.
 */
export function inLine(origin: DashboardCell, cell: DashboardCell, axis: 'x' | 'y'): boolean {
	return axis === 'x' ? cell.y === origin.y : cell.x === origin.x && cell.w === origin.w
}

/** The tiles in line with `origin` along `axis`, in order, up to the first static tile on each side. */
function findLine(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	axis: 'x' | 'y',
): DashboardCell[] {
	const { at } = AXES[axis]

	const line = snapshot.filter((cell) => inLine(origin, cell, axis)).sort((a, b) => a[at] - b[at])

	const index = line.indexOf(origin)

	const before = line.findLastIndex((cell, i) => i < index && cell.static)

	const after = line.findIndex((cell, i) => i > index && cell.static)

	return line.slice(before + 1, after === -1 ? undefined : after)
}

/** The tile that a reorder passes last, and the board after the reorder. */
export type DashboardLineReorder = { cells: DashboardCell[]; partner: string }

/**
 * Reorders the line of `origin` along `axis`, or returns `null` when the tile
 * passes no neighbor. The tile passes a neighbor when its front edge meets the
 * middle of that neighbor. The tiles of the line keep their spans and the gaps
 * between them, so the line keeps its length.
 */
export function reorderLine(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	target: DashboardCell,
	axis: 'x' | 'y',
): DashboardLineReorder | null {
	const { at, span } = AXES[axis]

	const line = findLine(snapshot, origin, axis)

	const from = line.indexOf(origin)

	const ahead = target[at] > origin[at]

	const middle = (cell: DashboardCell) => cell[at] + cell[span] / 2

	const passed = line.filter((cell, index) =>
		ahead
			? index > from && target[at] + target[span] >= middle(cell)
			: index < from && target[at] <= middle(cell),
	)

	const partner = ahead ? passed.at(-1) : passed[0]

	if (partner === undefined) return null

	const to = line.indexOf(partner)

	const first = Math.min(from, to)

	const slots = line.slice(first, Math.max(from, to) + 1)

	let edge = slots[0]?.[at] ?? 0

	const anchors = moveItem(slots, from - first, to - first).map((cell, index) => {
		const slot = slots[index]

		const next = slots[index + 1]

		const placed = { ...cell, [at]: edge }

		const gap = slot && next ? next[at] - slot[at] - slot[span] : 0

		edge += cell[span] + gap

		return placed
	})

	if (anchors.some((cell) => meetsStatic(snapshot, cell))) return null

	return { cells: makeRoom(snapshot, anchors), partner: partner.id }
}

/** Whether the travel leaves the tile on the line of its start cell along `axis`. */
export function onLine(origin: DashboardCell, target: DashboardCell, axis: 'x' | 'y'): boolean {
	const { cross, crossSpan } = AXES[axis]

	return Math.abs(target[cross] - origin[cross]) * 2 < origin[crossSpan]
}

/**
 * The place next to `peer` for the tile `origin` at `target`: over it or under it,
 * on the side of the center of the tile. A tile that starts over the peer in its
 * columns goes under it, and a tile that starts under it goes over it. Else the
 * drop pushes the peer ahead of the tile, and the order stays. The tile lines up with the columns of the
 * peer, so it does not reach into the next column by one unit.
 */
export function besidePeer(
	origin: DashboardCell,
	target: DashboardCell,
	peer: DashboardCell,
): DashboardCell {
	const start = peer.x

	const end = peer.x + peer.w - target.w

	const stacked = origin.x < peer.x + peer.w && peer.x < origin.x + origin.w

	const above = stacked ? origin.y > peer.y : target.y + target.h / 2 < peer.y + peer.h / 2

	return {
		...target,
		x: Math.max(0, clamp(target.x, Math.min(start, end), Math.max(start, end))),
		y: above ? peer.y : peer.y + peer.h,
	}
}

/** The squared distance between two origins. One column counts as four rows, so it is round on screen. */
export function travelDistance(
	a: Pick<DashboardCell, 'x' | 'y'>,
	b: Pick<DashboardCell, 'x' | 'y'>,
): number {
	return ((a.x - b.x) * ROW_SUBDIVISION) ** 2 + (a.y - b.y) ** 2
}

/** What a resize reads of a tile beside it: its narrowest column span, and its fixed ratio. */
export type DashboardNeighbor = { minW: number; ratio?: number }

/**
 * The board after `origin` grows to `next`, or `null` when a static tile is in
 * the way. The tiles beside it slide into the free space of the row, and then they
 * get narrower, the nearest one first. When each one is at its narrowest span, the
 * tiles in the way move down at their full width.
 */
export function growCell(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	next: DashboardCell,
	columns: number,
	neighbors: ReadonlyMap<string, DashboardNeighbor>,
): DashboardCell[] | null {
	if (next.x + next.w > columns || meetsStatic(snapshot, next)) return null

	return makeRoom(snapshot, squeezeRight(snapshot, origin, next, columns, neighbors) ?? [next])
}

/** The rightmost edge that a tile can reach: with the tiles after it at full width, and at their narrowest. */
type Reach = { full: number; least: number }

/** The reach of each tile of `beside`, which is in order of column. A static tile stops the reach. */
function findReach(
	beside: readonly DashboardCell[],
	columns: number,
	leastWidth: (cell: DashboardCell) => number,
): Map<string, Reach> {
	const reach = new Map<string, Reach>()

	for (const cell of beside.toReversed()) {
		let full = columns

		let least = columns

		for (const other of beside) {
			const limit = reach.get(other.id)

			const after = other.x >= cell.x + cell.w && sharesRow(cell, other)

			if (limit === undefined || !after) continue

			full = Math.min(full, other.static ? other.x : limit.full - other.w)

			least = Math.min(least, other.static ? other.x : limit.least - leastWidth(other))
		}

		reach.set(cell.id, { full, least })
	}

	return reach
}

/** `next` and the tiles beside it that slide or narrow to clear it, or `null` when the row has no room. */
function squeezeRight(
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	next: DashboardCell,
	columns: number,
	neighbors: ReadonlyMap<string, DashboardNeighbor>,
): DashboardCell[] | null {
	const beside = snapshot
		.filter((cell) => cell.id !== origin.id && cell.x >= origin.x + origin.w)
		.sort((a, b) => a.x - b.x)

	// A saved span can be under the narrowest span, and then it stays as saved.
	const leastWidth = (cell: DashboardCell) => Math.min(cell.w, neighbors.get(cell.id)?.minW ?? 1)

	const reach = findReach(beside, columns, leastWidth)

	const placed = [next]

	for (const cell of beside) {
		// The tiles before this one that it must clear.
		const x = placed.reduce(
			(edge, other) => (sharesRow(other, cell) ? Math.max(edge, other.x + other.w) : edge),
			cell.x,
		)

		if (x === cell.x) continue

		const { full, least } = reach.get(cell.id) ?? { full: columns, least: columns }

		const right = Math.max(Math.min(x + cell.w, full), x + leastWidth(cell))

		if (cell.static || right > least) return null

		const w = right - x

		placed.push({ ...cell, x, w, h: heightAt(w, cell.h, neighbors.get(cell.id)?.ratio) })
	}

	return placed.some((cell) => meetsStatic(snapshot, cell)) ? null : placed
}

/** Whether two cells share a row. */
function sharesRow(a: DashboardCell, b: DashboardCell): boolean {
	return a.y < b.y + b.h && b.y < a.y + a.h
}

/**
 * The tiling policy of the dashboard: a full board stays full after each move.
 *
 * The policy reads the board as rows, and each row as tiles side by side or in
 * stacks. A tile that leaves a row gives its width to the tiles of that row. A
 * tile that joins a row takes a share of the width, and the row keeps its height.
 * A tile that lands between two rows takes a row of its own. An edge that moves
 * is shared, so the tiles on its other side give or take the difference.
 *
 * Each answer comes from the snapshot at the start of the gesture. An empty space
 * that the saved layout has stays until a move uses it. A static tile never
 * moves, so an answer that needs it to move does not count.
 */

import { sameElements } from '../../../utilities/same-elements'
import type { DashboardCell } from './dashboard-layout'
import { ROW_SUBDIVISION, bottom, deriveHeight, fits, readingOrder } from './dashboard-layout'

/** The limits of one tile that the tiling reads. */
export type DashboardTileLimits = {
	/** The narrowest column span. */
	minW: number
	/** The lowest row span. */
	minH: number
	/** The fixed ratio, which makes the height follow the width. */
	ratio?: number
}

/** The limits of each tile, by id. */
export type DashboardLimits = ReadonlyMap<string, DashboardTileLimits>

type Tile = { kind: 'tile'; cell: DashboardCell; limits: DashboardTileLimits; w: number; h: number }

type Gap = { kind: 'gap'; w: number; h: number }

/** A `row` places its items side by side, and a `stack` places them one under the other. */
type Group = { kind: 'row' | 'stack'; items: Item[]; w: number; h: number }

type Item = Tile | Gap | Group

type Box = { x: number; y: number; w: number; h: number }

const NO_LIMITS: DashboardTileLimits = { minW: 1, minH: 1 }

/** The total of `values`. */
function sum(values: readonly number[]): number {
	return values.reduce((total, value) => total + value, 0)
}

// Read

/** The edges on one axis that no cell crosses, from the start of the box to its end. */
function findCuts(cells: readonly DashboardCell[], box: Box, axis: 'x' | 'y'): number[] {
	const span = axis === 'x' ? 'w' : 'h'

	const edges = new Set([box[axis], box[axis] + box[span]])

	for (const cell of cells) edges.add(cell[axis]).add(cell[axis] + cell[span])

	return [...edges]
		.filter((edge) => cells.every((c) => edge <= c[axis] || edge >= c[axis] + c[span]))
		.sort((a, b) => a - b)
}

/** The item that fills `box` with `cells`, or `null` when no straight cut divides them. */
function readBox(
	cells: readonly DashboardCell[],
	box: Box,
	limits: DashboardLimits,
	axes: readonly ('x' | 'y')[] = ['y', 'x'],
): Item | null {
	const [only] = cells

	if (only === undefined) return { kind: 'gap', w: box.w, h: box.h }

	if (cells.length === 1 && only.w === box.w && only.h === box.h) {
		const { w, h } = only

		return { kind: 'tile', cell: only, limits: limits.get(only.id) ?? NO_LIMITS, w, h }
	}

	for (const axis of axes) {
		const cuts = findCuts(cells, box, axis)

		if (cuts.length > 2) return readParts(cells, box, limits, axis, cuts)
	}

	return null
}

/** The group of the parts between `cuts`, or `null` when a part does not divide. */
function readParts(
	cells: readonly DashboardCell[],
	box: Box,
	limits: DashboardLimits,
	axis: 'x' | 'y',
	cuts: readonly number[],
): Group | null {
	const span = axis === 'x' ? 'w' : 'h'

	const items: Item[] = []

	for (const [index, start] of cuts.slice(0, -1).entries()) {
		const end = cuts[index + 1] ?? start

		const inside = cells.filter((c) => c[axis] >= start && c[axis] + c[span] <= end)

		const part = { ...box, [axis]: start, [span]: end - start }

		const item = readBox(inside, part, limits, axis === 'x' ? ['y'] : ['x'])

		if (item === null) return null

		items.push(item)
	}

	return { kind: axis === 'x' ? 'row' : 'stack', items, w: box.w, h: box.h }
}

/** The board as a stack of rows, or `null` when its tiles interlock or overlap. */
function readBoard(
	cells: readonly DashboardCell[],
	columns: number,
	limits: DashboardLimits,
): Group | null {
	for (const cell of cells) if (!fits(cells, cell, columns)) return null

	const item = readBox(cells, { x: 0, y: 0, w: columns, h: bottom(cells) }, limits)

	if (item === null) return null

	return item.kind === 'stack' ? item : { kind: 'stack', items: [item], w: item.w, h: item.h }
}

// Measure

/** Whether an item holds no tile. */
function isGap(item: Item): boolean {
	return item.kind === 'gap'
}

/** Whether an item is a static tile, which keeps its size. */
function isPinned(item: Item): boolean {
	return item.kind === 'tile' && item.cell.static
}

/** The narrowest width of an item. A saved width under the limit stays as saved. */
function leastWidth(item: Item): number {
	if (item.kind === 'gap') return 0

	if (item.kind === 'tile')
		return item.cell.static ? item.w : Math.min(item.cell.w, item.limits.minW)

	const widths = item.items.map(leastWidth)

	return item.kind === 'row' ? sum(widths) : Math.max(0, ...widths)
}

/** The lowest height of an item at its width. */
function leastHeight(item: Item): number {
	if (item.kind === 'gap') return 0

	if (item.kind === 'tile') {
		if (item.cell.static) return item.cell.h

		if (item.limits.ratio !== undefined) return deriveHeight(item.w, item.limits.ratio)

		return Math.min(item.cell.h, item.limits.minH)
	}

	const heights = item.items.map(leastHeight)

	return item.kind === 'stack' ? sum(heights) : Math.max(0, ...heights)
}

/** Whether a tile of the item can take a height that its width does not set. */
function hasFreeHeight(item: Item): boolean {
	if (item.kind === 'gap') return false

	if (item.kind === 'tile') return !item.cell.static && item.limits.ratio === undefined

	return item.items.some(hasFreeHeight)
}

/**
 * `total` shared by items of the sizes `sizes`, in whole units, or `null` when the
 * floors need more. Each share keeps the proportion of the sizes, and no share is
 * under its floor.
 */
export function shareSpan(
	total: number,
	sizes: readonly number[],
	floors: readonly number[],
): number[] | null {
	if (sum(floors) > total) return null

	const held = new Set<number>()

	let shares = sizes.map(() => 0)

	// Each pass holds the items that their share puts under the floor, so it ends.
	for (;;) {
		const free = total - sum(floors.filter((_, index) => held.has(index)))

		const weight = sum(sizes.filter((_, index) => !held.has(index)))

		const unit = weight === 0 ? 0 : free / weight

		shares = sizes.map((size, index) => (held.has(index) ? (floors[index] ?? 0) : size * unit))

		const under = shares.flatMap((share, index) =>
			!held.has(index) && share < (floors[index] ?? 0) ? [index] : [],
		)

		if (under.length === 0) break

		for (const index of under) held.add(index)
	}

	return roundShares(shares, total)
}

/** The shares in whole units with the same total. The largest remainders round up. */
function roundShares(shares: readonly number[], total: number): number[] {
	if (sum(shares) === 0) return [...shares]

	const whole = shares.map((share) => Math.floor(share + 1e-9))

	const order = shares
		.map((share, index) => ({ index, rest: share - (whole[index] ?? 0) }))
		.sort((a, b) => b.rest - a.rest || a.index - b.index)

	for (const { index } of order.slice(0, Math.max(0, total - sum(whole)))) {
		whole[index] = (whole[index] ?? 0) + 1
	}

	return whole
}

/**
 * The sizes that make `items` fill `total`, or `null`. The empty space gives way
 * first, and only the tiles grow.
 */
function fillSpan(
	items: readonly Item[],
	sizes: readonly number[],
	floors: readonly number[],
	total: number,
): number[] | null {
	const spare = total - sum(sizes)

	if (spare === 0) return [...sizes]

	const pickSizes = (matches: (item: Item) => boolean) =>
		sizes.map((size, index) => (matches(items[index] as Item) ? size : 0))

	const pinned = pickSizes(isPinned)

	const gaps = sum(pickSizes(isGap))

	const kept = Math.max(0, Math.min(gaps, gaps + spare))

	const empty = spare > 0 ? gaps : kept

	const emptySizes = shareSpan(
		empty,
		pickSizes(isGap),
		sizes.map(() => 0),
	)

	const full = shareSpan(
		total - empty - sum(pinned),
		pickSizes((item) => !isGap(item) && !isPinned(item)),
		floors.map((floor, index) => (isPinned(items[index] as Item) ? 0 : floor)),
	)

	if (full === null || sum(full) + empty + sum(pinned) !== total) return null

	return full.map((size, index) => size + (emptySizes?.[index] ?? 0) + (pinned[index] ?? 0))
}

// Fit

/** Gives an item the width `w`, and returns whether it fits. */
function fitWidth(item: Item, w: number): boolean {
	if (w < leastWidth(item)) return false

	item.w = w

	if (item.kind === 'stack') return item.items.every((child) => fitWidth(child, w))

	if (item.kind !== 'row') return true

	const widths = fillSpan(
		item.items,
		item.items.map((child) => child.w),
		item.items.map(leastWidth),
		w,
	)

	return widths?.every((width, index) => fitWidth(item.items[index] as Item, width)) ?? false
}

/** Gives an item the height `h`. A tile that cannot take it leaves the rest open. */
function fitHeight(item: Item, h: number): void {
	item.h = h

	if (item.kind === 'row') for (const child of item.items) fitHeight(child, h)

	if (item.kind !== 'stack') return

	const floors = item.items.map(leastHeight)

	const bases = item.items.map((child, index) =>
		hasFreeHeight(child) || isGap(child) ? child.h : (floors[index] ?? 0),
	)

	// Only a tile with a free height grows. With none, the space under the stack stays open.
	const elastic = item.items.some(hasFreeHeight)

	const heights = (h < sum(bases) || elastic) && fillSpan(item.items, bases, floors, h)

	item.items.forEach((child, index) => {
		fitHeight(child, (heights || bases)[index] ?? child.h)
	})
}

/** The height of the open space at the end of an item, which it shares over its full width. */
function openEnd(item: Item): number {
	if (item.kind === 'gap') return item.h

	if (item.kind === 'tile') return 0

	if (item.kind === 'row') return Math.min(...item.items.map(openEnd))

	const last = item.items.at(-1)

	return last?.kind === 'gap' ? last.h : 0
}

/** The height that a row of the board takes: its own, or the height that its tiles need. */
function rowHeight(item: Item): number {
	const least = leastHeight(item)

	if (item.kind === 'gap') return item.h

	return hasFreeHeight(item) ? Math.max(least, item.h - openEnd(item)) : least
}

/** Removes each empty item, and gives the items of a group to a parent of its kind. */
function flatten(group: Group): void {
	group.items = group.items.flatMap((item) => {
		if (item.kind === 'tile') return [item]

		if (item.kind === 'gap') return item.w > 0 && item.h > 0 ? [item] : []

		flatten(item)

		return unwrap(item, group.kind)
	})
}

/** The items that stand for `group` in a parent of the kind `kind`. */
function unwrap(group: Group, kind: Group['kind']): Item[] {
	const [first] = group.items

	if (group.kind === kind) return group.items

	if (first === undefined || group.items.length > 1) return first ? [group] : []

	first.w = group.w

	first.h = group.h

	return first.kind === kind ? first.items : [first]
}

/** Writes the cell of each tile of an item at `(x, y)`. */
function writeCells(item: Item, x: number, y: number, cells: Map<string, DashboardCell>): void {
	if (item.kind === 'gap') return

	if (item.kind === 'tile') {
		const { cell, limits, w } = item

		const free = !cell.static && limits.ratio === undefined

		const h = free ? item.h : leastHeight(item)

		cells.set(cell.id, { ...cell, x, y, w, h })

		return
	}

	let at = item.kind === 'row' ? x : y

	for (const child of item.items) {
		if (item.kind === 'row') writeCells(child, at, y, cells)
		else writeCells(child, x, at, cells)

		at += item.kind === 'row' ? child.w : child.h
	}
}

/**
 * The cells of a changed board, or `null` when a tile does not fit or a static
 * tile moves. With `level`, it is also `null` when a row must get taller.
 */
function settle(
	board: Group,
	snapshot: readonly DashboardCell[],
	columns: number,
	level = false,
): DashboardCell[] | null {
	flatten(board)

	for (const row of board.items) {
		if (!fitWidth(row, columns)) return null

		if (level && leastHeight(row) > row.h) return null

		fitHeight(row, rowHeight(row))
	}

	const placed = new Map<string, DashboardCell>()

	writeCells(board, 0, 0, placed)

	const cells = snapshot.map((cell) => {
		const next = placed.get(cell.id) ?? cell

		return next.x === cell.x && next.y === cell.y && next.w === cell.w && next.h === cell.h
			? cell
			: next
	})

	const held = cells.every((cell, index) => !cell.static || cell === snapshot[index])

	return held && cells.every((cell) => fits(cells, cell, columns)) ? cells : null
}

// Edit

/** The groups around an item, from the board down, and the item itself last. */
function findPath(group: Group, matches: (item: Item) => boolean): Item[] | null {
	for (const item of group.items) {
		if (matches(item)) return [group, item]

		const path = 'items' in item ? findPath(item, matches) : null

		if (path !== null) return [group, ...path]
	}

	return null
}

/** The path to the tile `id`. */
function findTile(board: Group, id: string): Item[] | null {
	return findPath(board, (item) => item.kind === 'tile' && item.cell.id === id)
}

/** Puts `next` in the place of `item` in `parent`. */
function replaceItem(parent: Group, item: Item, ...next: Item[]): void {
	parent.items.splice(parent.items.indexOf(item), 1, ...next)
}

/** One place that a dragged tile can take. */
type Landing =
	| { kind: 'between'; index: number }
	| { kind: 'beside' | 'stacked'; id: string; after: boolean }
	| { kind: 'gap'; index: number }

/** The gaps of a board, in reading order. */
function findGaps(group: Group): { gap: Gap; parent: Group }[] {
	return group.items.flatMap((item) => {
		if (item.kind === 'gap') return [{ gap: item, parent: group }]

		return 'items' in item ? findGaps(item) : []
	})
}

/** The places that the tile `id` can take on the board. */
function listLandings(board: Group, snapshot: readonly DashboardCell[], id: string): Landing[] {
	const sides = [false, true]

	return [
		...board.items.map((_, index): Landing => ({ kind: 'between', index })),
		{ kind: 'between', index: board.items.length },
		...snapshot
			.filter((cell) => cell.id !== id)
			.flatMap((cell) =>
				sides.flatMap((after): Landing[] => [
					{ kind: 'beside', id: cell.id, after },
					{ kind: 'stacked', id: cell.id, after },
				]),
			),
		...findGaps(board).map((_, index): Landing => ({ kind: 'gap', index })),
	]
}

/** Puts `tile` in its landing on the board, and returns whether the landing exists. */
function land(board: Group, from: Tile, tile: Tile, landing: Landing): boolean {
	if (landing.kind === 'between') {
		tile.w = board.w

		board.items.splice(landing.index, 0, tile)

		return true
	}

	if (landing.kind === 'gap') {
		const { gap, parent } = findGaps(board)[landing.index] ?? {}

		if (gap === undefined || parent === undefined) return false

		tile.w = gap.w

		tile.h = gap.h

		replaceItem(parent, gap, tile)

		return gap.w >= tile.limits.minW && gap.h >= leastHeight(tile)
	}

	const path = findTile(board, landing.id)

	if (path === null) return false

	return landing.kind === 'beside'
		? landBeside(path, from, tile, landing.after)
		: landStacked(path, from, tile, landing.after)
}

/** Puts `tile` beside the tile at the end of `path`, or beside the stack that holds that tile. */
function landBeside(path: readonly Item[], from: Tile, tile: Tile, after: boolean): boolean {
	const row = path.findIndex((item) => item.kind === 'row')

	const item = path[row === -1 ? 1 : row + 1] as Item

	tile.h = item.h

	const others = row === -1 ? [item] : (path[row] as Group).items

	// A tile that joins a row takes at most the mean width of its tiles, so a wide tile does not crush them.
	if (!others.includes(from))
		tile.w = Math.min(tile.w, Math.round((path[0] as Group).w / others.length))

	if (row === -1) {
		const items = after ? [item, tile] : [tile, item]

		replaceItem(path[0] as Group, item, { kind: 'row', items, w: item.w, h: item.h })
	} else {
		replaceItem(path[row] as Group, item, ...(after ? [item, tile] : [tile, item]))
	}

	return true
}

/** Puts `tile` over or under the tile at the end of `path`, inside the height of its row. */
function landStacked(path: readonly Item[], from: Tile, tile: Tile, after: boolean): boolean {
	const row = path.find((item): item is Group => item.kind === 'row')

	const item = path.at(-1) as Item

	const parent = path.at(-2) as Group

	// Over or under the only item of a row is a landing between two rows.
	if (row === undefined || row.items.filter((other) => other !== from).length < 2) return false

	tile.w = item.w

	const items = after ? [item, tile] : [tile, item]

	if (parent.kind === 'stack') {
		replaceItem(parent, item, ...items)
	} else {
		// The two share the height of the row in equal parts.
		tile.h = item.h

		replaceItem(parent, item, { kind: 'stack', items, w: item.w, h: item.h })
	}

	return true
}

/**
 * The board after the tile `id` takes `landing`, or `null`. The space that the
 * tile leaves goes to the tiles around it, or it stays open with `open`.
 */
function moveTo(
	snapshot: readonly DashboardCell[],
	id: string,
	landing: Landing,
	columns: number,
	limits: DashboardLimits,
	open: boolean,
): DashboardCell[] | null {
	const board = readBoard(snapshot, columns, limits)

	const path = board && findTile(board, id)

	const from = path?.at(-1) as Tile | undefined

	const parent = path?.at(-2) as Group | undefined

	if (board === null || from === undefined || parent === undefined) return null

	const tile = { ...from }

	if (!land(board, from, tile, landing)) return null

	// The landing can put the parent in a new group, so the tile leaves the group that holds it now.
	const holder = findPath(board, (item) => item === from)?.at(-2) as Group

	replaceItem(holder, from, ...(open ? [{ kind: 'gap' as const, w: from.w, h: from.h }] : []))

	// A stack stays inside the height of its row, so the rows under it do not move.
	return settle(board, snapshot, columns, landing.kind === 'stacked')
}

// Drag

/** One board that a drag of a tile can give. */
export type DashboardTilingPlace = {
	/** The board. */
	cells: DashboardCell[]
	/** The cell where the tile lands. */
	landing: DashboardCell
	/** The edge between two rows that takes the tile, for a tile that gets a row of its own. */
	line?: number
}

/** Each place that the tile `id` can take, or `null` when the board has no rows to read. */
export function tilingPlaces(
	snapshot: readonly DashboardCell[],
	id: string,
	columns: number,
	limits: DashboardLimits,
): DashboardTilingPlace[] | null {
	const board = readBoard(snapshot, columns, limits)

	if (board === null) return null

	// A tile that has a row of its own already moves as a row, center to center.
	const alone = findTile(board, id)?.length === 2

	return listLandings(board, snapshot, id).flatMap((landing) => {
		const cells =
			moveTo(snapshot, id, landing, columns, limits, false) ??
			moveTo(snapshot, id, landing, columns, limits, true)

		const cell = cells?.find((item) => item.id === id)

		if (!cells || cell === undefined) return []

		const line = landing.kind === 'between' && !alone ? cell.y : undefined

		return [{ cells, landing: cell, line }]
	})
}

/** How far a tile can be from the edge between two rows, against the distance to a place in a row. */
const LINE_WEIGHT = 2

/**
 * The place that is the nearest to the center of the tile at `(x, y)`, or `null`
 * when that is its start cell. A place in a row counts from its center, and one
 * column counts as four rows, so the distance is round on screen. A row of its own
 * counts from the edge that it opens, over the full width of the board.
 */
export function nearestPlace(
	places: readonly DashboardTilingPlace[],
	origin: DashboardCell,
	x: number,
	y: number,
): DashboardTilingPlace | null {
	const centerX = x + origin.w / 2

	const centerY = y + origin.h / 2

	const reach = ({ landing, line }: Pick<DashboardTilingPlace, 'landing' | 'line'>) =>
		line === undefined
			? Math.hypot(
					(landing.x + landing.w / 2 - centerX) * ROW_SUBDIVISION,
					landing.y + landing.h / 2 - centerY,
				)
			: Math.abs(line - centerY) * LINE_WEIGHT

	let nearest: DashboardTilingPlace | null = null

	let least = reach({ landing: origin })

	for (const place of places) {
		const next = reach(place)

		if (next >= least) continue

		least = next

		nearest = place
	}

	return nearest
}

/**
 * One step up (`-1`) or down (`1`) of the tile `id`, or `null` when no place is
 * there. A tile in a row takes a row of its own next to it. A tile with a row of
 * its own joins the next row. Repeated steps thus reach each row.
 */
export function stepRow(
	places: readonly DashboardTilingPlace[],
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	sign: 1 | -1,
	columns: number,
): DashboardTilingPlace | null {
	const alone = origin.w === columns

	const rank = ({ cells, landing, line }: DashboardTilingPlace): number | null => {
		if (!alone) {
			const ahead = sign * (landing.y - origin.y)

			return line !== undefined && (sign === 1 ? ahead > 0 : ahead >= 0) ? ahead : null
		}

		const mates = cells.filter((cell) => cell.id !== origin.id && cell.y === landing.y)

		const starts = snapshot.filter((cell) => mates.some((mate) => mate.id === cell.id))

		const ahead = Math.min(...starts.map((cell) => sign * (cell.y - origin.y)))

		// Of the places in one row, the first one wins.
		return starts.length > 0 && ahead > 0 ? ahead * columns + landing.x : null
	}

	let best: DashboardTilingPlace | null = null

	let least = Number.POSITIVE_INFINITY

	for (const place of places) {
		const next = rank(place)

		if (next === null || next >= least) continue

		best = place

		least = next
	}

	return best
}

/**
 * The place that gives the tiles the reading order `order`, or `null`. Of two such
 * places, the one that changes the spans the least wins.
 */
export function placeInOrder(
	places: readonly DashboardTilingPlace[],
	snapshot: readonly DashboardCell[],
	order: readonly string[],
): DashboardTilingPlace | null {
	const measureChange = ({ cells }: DashboardTilingPlace) =>
		sum(
			cells.map((cell, index) => {
				const { w = 0, h = 0 } = snapshot[index] ?? {}

				return Math.abs(cell.w - w) * ROW_SUBDIVISION + Math.abs(cell.h - h)
			}),
		)

	const [first] = places
		.filter(({ cells }) => sameElements(readingOrder(cells), order))
		.sort((a, b) => measureChange(a) - measureChange(b))

	return first ?? null
}

// Resize

/** Takes `amount` from `items` in order, the empty space first, down to their floors. Returns the rest. */
function takeFrom(
	items: readonly Item[],
	amount: number,
	span: 'w' | 'h',
	least: (item: Item) => number,
): number {
	let rest = amount

	for (const item of [...items.filter(isGap), ...items.filter((item) => !isGap(item))]) {
		const part = Math.min(rest, item[span] - least(item))

		item[span] -= part

		rest -= part
	}

	return rest
}

/** The last group of `kind` on the path where an item comes after the path, with that place. */
function findEdge(path: readonly Item[], kind: 'row' | 'stack', from: number) {
	for (let depth = path.length - 2; depth >= from; depth--) {
		const group = path[depth] as Group

		const index = group.items.indexOf(path[depth + 1] as Item)

		if (group.kind === kind && index < group.items.length - 1) return { group, index }
	}

	return null
}

/** Moves the end edge of the tile by `dw` columns, and returns whether the tiles beside it allow it. */
function moveEndEdge(path: readonly Item[], dw: number): boolean {
	const edge = findEdge(path, 'row', 1)

	// The end edge of the board does not move, so the row stays full.
	if (edge === null) return false

	const { group, index } = edge

	const item = group.items[index] as Item

	const after = group.items.slice(index + 1)

	const rest = dw > 0 ? takeFrom(after, dw, 'w', leastWidth) : 0

	if (dw < 0) (after[0] as Item).w -= dw

	// Each group between the edge and the tile takes the change, so the tile takes all of it.
	for (const part of path.slice(path.indexOf(item))) part.w += dw

	return rest === 0 && item.w >= leastWidth(item)
}

/**
 * Moves the bottom edge of the tile by `dh` rows, and returns whether the tiles
 * around it allow it. In a stack, the tile under it gives or takes the rows. The
 * bottom edge of a row moves for each tile of the row.
 */
function moveBottomEdge(path: readonly Item[], dh: number): boolean {
	const row = path[1] as Item

	const edge = findEdge(path, 'stack', 2)

	if (edge === null) {
		for (const part of path.slice(1)) part.h += dh

		return row.h >= leastHeight(row)
	}

	const { group, index } = edge

	const item = group.items[index] as Item

	const after = group.items.slice(index + 1)

	const rest = dh > 0 ? takeFrom(after, dh, 'h', leastHeight) : 0

	if (dh < 0) (after[0] as Item).h -= dh

	for (const part of path.slice(path.indexOf(item))) part.h += dh

	// A stack with no more room makes its row taller.
	row.h += rest

	return item.h >= leastHeight(item)
}

/**
 * The board after the tile `id` takes the span `w` × `h`, or `null` when the tiles
 * around it do not allow it, or when the board has no rows to read.
 */
export function tilingResize(
	snapshot: readonly DashboardCell[],
	id: string,
	w: number,
	h: number,
	columns: number,
	limits: DashboardLimits,
): DashboardCell[] | null {
	const board = readBoard(snapshot, columns, limits)

	const path = board && findTile(board, id)

	const tile = path?.at(-1)

	if (!board || !path || tile === undefined) return null

	if (h !== tile.h && !moveBottomEdge(path, h - tile.h)) return null

	if (w !== tile.w && !moveEndEdge(path, w - tile.w)) return null

	const cells = settle(board, snapshot, columns)

	return cells?.some((cell) => cell.id === id && cell.w === w) ? cells : null
}

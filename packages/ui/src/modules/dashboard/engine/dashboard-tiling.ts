/**
 * The tiling policy of the dashboard: a full board stays full after each move.
 *
 * The policy reads the board as rows, and each row as tiles side by side or in
 * stacks. A tile that leaves a row gives its width to the tiles of that row. A
 * tile that joins a row takes a share of the width, and the row keeps its height.
 * A row that is too narrow for one more tile changes places with a tile of it: the
 * two tiles take the space of each other. A tile that lands between two rows takes
 * a row of its own. An edge that moves
 * is shared, so the tiles on its other side give or take the difference.
 *
 * A tile with a fixed ratio has the height of its width as its lowest height, and
 * it stretches to the height of its row. A tile at its largest span leaves open
 * the space that no tile can take.
 *
 * Each answer comes from the snapshot at the start of the gesture. An empty space
 * that the saved layout has stays until a move uses it, or until the last tile
 * leaves its row. A reorder that divides a row ({@link divideRow}) closes each
 * empty space in that row, and so does one that puts the tiles of a row that it
 * leaves side by side. A static tile never
 * moves, so an answer that needs it to move does not count.
 */

import { clamp } from '../../../utilities/clamp'
import { sameElements } from '../../../utilities/same-elements'
import type { DashboardCell } from './dashboard-layout'
import { ROW_SUBDIVISION, bottom, deriveHeight, fits, readingOrder } from './dashboard-layout'

/** The limits of one tile that the tiling reads. */
export type DashboardTileLimits = {
	/** The narrowest column span. */
	minW: number
	/** The lowest row span. */
	minH: number
	/** The widest column span. */
	maxW?: number
	/** The highest row span. A tile with a fixed ratio ignores it. */
	maxH?: number
	/** The fixed ratio, which sets the lowest height at each width. */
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

/** The last answer of {@link readsAsRows} for each board. */
const readable = new WeakMap<readonly DashboardCell[], { columns: number; value: boolean }>()

/** Whether straight lines divide the board into rows, so that it stays full after a move. */
export function readsAsRows(cells: readonly DashboardCell[], columns: number): boolean {
	const known = readable.get(cells)

	if (known?.columns === columns) return known.value

	const value = readBoard(cells, columns, new Map()) !== null

	readable.set(cells, { columns, value })

	return value
}

// Measure

/** Whether an item holds no tile. */
function isGap(item: Item): boolean {
	return item.kind === 'gap'
}

/** Whether an item holds a tile. */
function hasTile(item: Item): boolean {
	return item.kind === 'tile' || (item.kind !== 'gap' && item.items.some(hasTile))
}

/** The tiles of an item, in reading order. */
function listTiles(item: Item): Tile[] {
	if (item.kind === 'gap') return []

	return item.kind === 'tile' ? [item] : item.items.flatMap(listTiles)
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

/**
 * The widest width of an item. A saved width over the limit stays as saved. A
 * stack is as wide as its narrowest limit, so each of its tiles fills it.
 */
function mostWidth(item: Item): number {
	if (item.kind === 'gap') return Number.POSITIVE_INFINITY

	if (item.kind === 'tile') {
		if (item.cell.static) return item.w

		return Math.max(item.cell.w, item.limits.maxW ?? Number.POSITIVE_INFINITY)
	}

	const widths = item.items.map(mostWidth)

	return item.kind === 'row' ? sum(widths) : Math.max(leastWidth(item), Math.min(...widths))
}

/** The highest height of an item, as {@link mostWidth} reads the width. */
function mostHeight(item: Item): number {
	if (item.kind === 'gap') return Number.POSITIVE_INFINITY

	if (item.kind === 'tile') {
		if (item.cell.static) return item.cell.h

		if (item.limits.ratio !== undefined) return Number.POSITIVE_INFINITY

		return Math.max(item.cell.h, item.limits.maxH ?? Number.POSITIVE_INFINITY)
	}

	const heights = item.items.map(mostHeight)

	return item.kind === 'stack' ? sum(heights) : Math.max(leastHeight(item), Math.min(...heights))
}

/** Whether a tile of the item has a height of its own, which no ratio sets. */
function hasFreeHeight(item: Item): boolean {
	if (item.kind === 'gap') return false

	if (item.kind === 'tile') return !item.cell.static && item.limits.ratio === undefined

	return item.items.some(hasFreeHeight)
}

/**
 * `total` shared by items of the sizes `sizes`, in whole units, or `null` when the
 * floors need more. Each share keeps the proportion of the sizes, inside its floor
 * and its ceiling. The shares are less than `total` when each one is at its ceiling.
 */
export function shareSpan(
	total: number,
	sizes: readonly number[],
	floors: readonly number[],
	ceilings: readonly number[] = sizes.map(() => Number.POSITIVE_INFINITY),
): number[] | null {
	if (sum(floors) > total) return null

	if (sum(ceilings) <= total) return [...ceilings]

	const held = new Map<number, number>()

	// Each pass holds the shares on one side of their limits, so it ends. The side with
	// the larger excess goes first, as in the flexible lengths of CSS.
	for (;;) {
		const weight = sum(sizes.filter((_, index) => !held.has(index)))

		const unit = weight === 0 ? 0 : (total - sum([...held.values()])) / weight

		const shares = sizes.map((size, index) => held.get(index) ?? size * unit)

		const under = shares.map((share, index) => Math.max(0, (floors[index] ?? 0) - share))

		const over = shares.map((share, index) => Math.max(0, share - (ceilings[index] ?? share)))

		if (sum(under) + sum(over) === 0) return roundShares(shares, total)

		const [excess, limits] = sum(under) >= sum(over) ? [under, floors] : [over, ceilings]

		excess.forEach((amount, index) => {
			if (amount > 0) held.set(index, limits[index] ?? 0)
		})
	}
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

/** The limits of one axis of a group, by item. */
type SpanLimits = { floors: readonly number[]; ceilings: readonly number[] }

/**
 * The sizes that make `items` fill `total`, or `null`. The empty space gives way
 * first, and only the tiles that are not static grow. Tiles at their ceilings
 * leave the rest of the span open.
 */
function fillSpan(
	items: readonly Item[],
	sizes: readonly number[],
	{ floors, ceilings }: SpanLimits,
	total: number,
): number[] | null {
	const spare = total - sum(sizes)

	if (spare === 0) return [...sizes]

	const isElastic = (index: number) => {
		const item = items[index] as Item

		return !isGap(item) && !isPinned(item)
	}

	// With no tile to stretch, the items cannot fill a larger span.
	if (spare > 0 && !sizes.some((_, index) => isElastic(index))) return null

	const pickElastic = (values: readonly number[]) =>
		values.map((value, index) => (isElastic(index) ? value : 0))

	const gaps = sizes.map((size, index) => (isGap(items[index] as Item) ? size : 0))

	const pinned = sizes.map((size, index) => (isPinned(items[index] as Item) ? size : 0))

	const empty = Math.max(0, sum(gaps) + Math.min(0, spare))

	const none = sizes.map(() => 0)

	const emptySizes = shareSpan(empty, gaps, none, gaps) ?? none

	const full = shareSpan(
		total - empty - sum(pinned),
		pickElastic(sizes),
		pickElastic(floors),
		pickElastic(ceilings),
	)

	return full?.map((size, i) => size + (emptySizes[i] ?? 0) + (pinned[i] ?? 0)) ?? null
}

// Fit

/** Gives an item the width `w`, or its widest width, and returns whether it fits. */
function fitWidth(item: Item, w: number): boolean {
	if (w < leastWidth(item)) return false

	item.w = Math.min(w, mostWidth(item))

	if (item.kind === 'stack') return item.items.every((child) => fitWidth(child, item.w))

	if (item.kind !== 'row') return true

	const limits = { floors: item.items.map(leastWidth), ceilings: item.items.map(mostWidth) }

	const widths = fillSpan(
		item.items,
		item.items.map((child) => child.w),
		limits,
		item.w,
	)

	return widths?.every((width, index) => fitWidth(item.items[index] as Item, width)) ?? false
}

/** Gives an item the height `h`. A tile that cannot take it leaves the rest open. */
function fitHeight(item: Item, h: number): void {
	item.h = Math.min(h, mostHeight(item))

	if (item.kind === 'row') for (const child of item.items) fitHeight(child, h)

	if (item.kind !== 'stack') return

	const limits = { floors: item.items.map(leastHeight), ceilings: item.items.map(mostHeight) }

	const bases = item.items.map((child) => Math.max(child.h, leastHeight(child)))

	const heights = fillSpan(item.items, bases, limits, h) ?? bases

	item.items.forEach((child, index) => {
		fitHeight(child, heights[index] ?? child.h)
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

/** Whether each tile of the item has its saved width. */
function keepsWidths(item: Item): boolean {
	if (item.kind === 'gap') return true

	return item.kind === 'tile' ? item.w === item.cell.w : item.items.every(keepsWidths)
}

/**
 * The height that a row of the board takes: its own, or the height that its tiles
 * need. A row where a ratio sets each height follows its widths when they change.
 */
function rowHeight(item: Item): number {
	const least = leastHeight(item)

	if (item.kind === 'gap') return item.h

	if (hasFreeHeight(item)) return Math.max(least, item.h - openEnd(item))

	return keepsWidths(item) ? Math.max(least, item.h) : least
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
		const { cell, w, h } = item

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
 * tile moves. With `level`, it is also `null` when the row that holds the tile of
 * that id must get taller.
 */
function settle(
	board: Group,
	snapshot: readonly DashboardCell[],
	columns: number,
	level?: string,
): DashboardCell[] | null {
	flatten(board)

	for (const row of board.items) {
		if (!fitWidth(row, columns)) return null

		if (leastHeight(row) > row.h && listTiles(row).some(({ cell }) => cell.id === level))
			return null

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
	| { kind: 'swap'; id: string }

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

	if (landing.kind === 'swap') return landSwapped(path, tile)

	return landing.kind === 'beside'
		? landBeside(path, from, tile, landing.after)
		: landStacked(path, from, tile, landing.after)
}

/** Puts `tile` in the space of the tile at the end of `path`, unless that tile is static. */
function landSwapped(path: readonly Item[], tile: Tile): boolean {
	const item = path.at(-1) as Tile

	tile.w = item.w

	tile.h = item.h

	replaceItem(path.at(-2) as Group, item, tile)

	return !item.cell.static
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

/** A copy of `group` with copies of its items, so that an edit does not change the group. */
function cloneGroup(group: Group): Group {
	const items = group.items.map((item) => ('items' in item ? cloneGroup(item) : { ...item }))

	return { ...group, items }
}

/**
 * The board after the tile `id` takes `landing`, or `null`. The space that the
 * tile leaves goes to the tiles around it, or it stays open with `open`.
 *
 * @param source - The board of `snapshot`, which does not change.
 */
function moveTo(
	source: Group,
	snapshot: readonly DashboardCell[],
	id: string,
	landing: Landing,
	columns: number,
	open: boolean,
): DashboardCell[] | null {
	const board = cloneGroup(source)

	const path = findTile(board, id)

	const from = path?.at(-1) as Tile | undefined

	const parent = path?.at(-2) as Group | undefined

	if (from === undefined || parent === undefined) return null

	const tile = { ...from }

	const partner = landing.kind === 'swap' ? (findTile(board, landing.id)?.at(-1) as Tile) : null

	if (!land(board, from, tile, landing)) return null

	// The landing can put the parent in a new group, so the tile leaves the group that holds it now.
	const holder = findPath(board, (item) => item === from)?.at(-2) as Group

	const space = { w: from.w, h: from.h }

	const left: Item[] = open ? [{ kind: 'gap', ...space }] : []

	replaceItem(holder, from, ...(partner ? [{ ...partner, ...space }] : left))

	// A row that loses its last tile closes, with the gaps in it.
	if (!open) board.items = board.items.filter((item) => isGap(item) || hasTile(item))

	// A stack stays inside the height of its row, so the rows under it do not move.
	return settle(board, snapshot, columns, landing.kind === 'stacked' ? id : undefined)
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

/** Whether no other tile is beside `origin`, so that it has a row of its own. */
function hasOwnRow(snapshot: readonly DashboardCell[], origin: DashboardCell): boolean {
	const end = origin.y + origin.h

	return snapshot.every(({ id, y, h }) => id === origin.id || y >= end || y + h <= origin.y)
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

	const origin = snapshot.find((cell) => cell.id === id)

	// A tile that has a row of its own already moves as a row, center to center.
	const alone = origin !== undefined && hasOwnRow(snapshot, origin)

	// On a board with a static tile, the space stays open when the tiles around it cannot take
	// it. On each other board, such a place does not count.
	const held = snapshot.some((cell) => cell.static)

	const move = (landing: Landing) =>
		moveTo(board, snapshot, id, landing, columns, false) ??
		(held ? moveTo(board, snapshot, id, landing, columns, true) : null)

	const boards = listLandings(board, snapshot, id).map((landing) => ({
		landing,
		cells: move(landing),
	}))

	// A tile with no room beside it changes places with the dragged tile.
	const joined = new Set(
		boards.flatMap(({ landing, cells }) =>
			landing.kind === 'beside' && cells !== null ? landing.id : [],
		),
	)

	const swaps = snapshot
		.filter((cell) => cell.id !== id && !joined.has(cell.id))
		.map((cell) => {
			const landing: Landing = { kind: 'swap', id: cell.id }

			return { landing, cells: moveTo(board, snapshot, id, landing, columns, false) }
		})

	return [...boards, ...swaps].flatMap(({ landing, cells }) => {
		const cell = cells?.find((item) => item.id === id)

		if (!cells || cell === undefined) return []

		const line = landing.kind === 'between' && !alone ? cell.y : undefined

		return [{ cells, landing: cell, line }]
	})
}

/** How far a tile can be from the edge between two rows, against the distance to a place in a row. */
const LINE_WEIGHT = 2

/**
 * Whether the row `y` is near the edge `line` between two rows: nearer to it than
 * to the middle of the row that holds `y`. A tile that moves along a row thus stays
 * in it, also in a low row.
 */
function isAtLine(y: number, line: number, lines: readonly number[]): boolean {
	const far = lines.filter((other) => (other - y) * (line - y) < 0)

	const height = Math.min(...far.map((other) => Math.abs(other - line)))

	return Math.abs(line - y) < height / 4
}

/**
 * The place that is the nearest to the center of the tile at `(x, y)`, or `null`
 * when that is its start cell. A place in a row counts from its center, and one
 * column counts as four rows, so the distance is round on screen. A row of its own
 * counts from the edge that it opens, over the full width of the board, and only
 * when the center is near that edge ({@link isAtLine}).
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

	const lines = places.flatMap(({ line }) => line ?? [])

	for (const place of places) {
		const next = reach(place)

		if (next >= least) continue

		if (place.line !== undefined && !isAtLine(centerY, place.line, lines)) continue

		least = next

		nearest = place
	}

	return nearest
}

/**
 * How far a step of a tile with a row of its own goes to a place, or `null` for a
 * place that is not ahead. Of the places in one row, the first one is the nearest,
 * and a place past a row comes after the places in that row.
 */
function rankRow(
	{ cells, landing }: DashboardTilingPlace,
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	sign: 1 | -1,
	columns: number,
): number | null {
	const moves = snapshot.flatMap((from) => {
		const to = cells.find(({ id }) => id === from.id)

		return to && from.id !== origin.id ? [{ ahead: sign * (from.y - origin.y), to }] : []
	})

	const mates = moves.filter(({ to }) => to.y === landing.y)

	if (mates.length > 0) {
		const ahead = Math.min(...mates.map((move) => move.ahead))

		return ahead > 0 ? ahead * columns + landing.x : null
	}

	const crossed = moves.filter(({ ahead, to }) => ahead > 0 && sign * (to.y - landing.y) < 0)

	return crossed.length > 0 ? (Math.max(...crossed.map((move) => move.ahead)) + 1) * columns : null
}

/**
 * One step up (`-1`) or down (`1`) of the tile `id`, or `null` when no place is
 * there. A tile in a row takes a row of its own next to it. A tile with a row of
 * its own joins the next row, or it goes past a row that has no room for it.
 * Repeated steps thus reach each row.
 */
export function stepRow(
	places: readonly DashboardTilingPlace[],
	snapshot: readonly DashboardCell[],
	origin: DashboardCell,
	sign: 1 | -1,
	columns: number,
): DashboardTilingPlace | null {
	const alone = hasOwnRow(snapshot, origin)

	const rank = (place: DashboardTilingPlace): number | null => {
		if (alone) return rankRow(place, snapshot, origin, sign, columns)

		const ahead = sign * (place.landing.y - origin.y)

		return place.line !== undefined && (sign === 1 ? ahead > 0 : ahead >= 0) ? ahead : null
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

/** How much a board changes the spans of the tiles of `snapshot`. One column counts as four rows. */
function measureChange(
	cells: readonly DashboardCell[],
	snapshot: readonly DashboardCell[],
): number {
	return sum(
		cells.map((cell, index) => {
			const { w = 0, h = 0 } = snapshot[index] ?? {}

			return Math.abs(cell.w - w) * ROW_SUBDIVISION + Math.abs(cell.h - h)
		}),
	)
}

/** The board of `boards` that changes the spans the least, or `null` when there is none. */
function leastChange(
	boards: readonly DashboardCell[][],
	snapshot: readonly DashboardCell[],
): DashboardCell[] | null {
	const [first] = boards.toSorted((a, b) => measureChange(a, snapshot) - measureChange(b, snapshot))

	return first ?? null
}

/**
 * The board of the place that gives the tiles the reading order `order`, or
 * `null`. Of two such places, the one that changes the spans the least wins.
 */
export function placeInOrder(
	places: readonly DashboardTilingPlace[],
	snapshot: readonly DashboardCell[],
	order: readonly string[],
): DashboardCell[] | null {
	const boards = places.map(({ cells }) => cells)

	return leastChange(
		boards.filter((cells) => sameElements(readingOrder(cells), order)),
		snapshot,
	)
}

/** The rows that `tiles` fill in their order. A row takes tiles while their widths fit. */
function fillRows(tiles: readonly Tile[], columns: number): Group[] {
	const rows: Group[] = []

	for (const tile of tiles) {
		const row = rows.at(-1)

		if (row === undefined || row.w + tile.w > columns) {
			rows.push({ kind: 'row', items: [tile], w: tile.w, h: tile.h })
		} else {
			row.items.push(tile)

			row.w += tile.w

			row.h = Math.max(row.h, tile.h)
		}
	}

	return rows
}

/** One row with the tiles of `rows` side by side. */
function joinRows(rows: readonly Group[]): Group {
	return {
		kind: 'row',
		items: rows.flatMap((row) => row.items),
		w: sum(rows.map((row) => row.w)),
		h: Math.max(...rows.map((row) => row.h)),
	}
}

/**
 * The board after the tile `id` goes to its place in the reading order `order`, or
 * `null` when a static tile stops it, or when the board has no rows to read. When
 * the place is in a row, the tiles before and after it get rows of their own. The
 * tile gets a row there, or it joins one of these rows, and the answer that changes
 * the spans the least wins. Each row that the tile only passes keeps its tiles.
 *
 * @remarks
 * A stack that loses its first tile moves up, which can change the reading order of
 * the row that the tile leaves. The tiles of that row then go side by side.
 */
export function divideRow(
	snapshot: readonly DashboardCell[],
	id: string,
	order: readonly string[],
	columns: number,
	limits: DashboardLimits,
): DashboardCell[] | null {
	const board = readBoard(snapshot, columns, limits)

	const path = board && findTile(board, id)

	if (!board || !path) return null

	const tile = path.at(-1) as Tile

	const left = path[1] as Item

	replaceItem(path.at(-2) as Group, tile)

	const rank = ({ cell }: Tile) => order.indexOf(cell.id)

	const sorted = (item: Item) => listTiles(item).sort((a, b) => rank(a) - rank(b))

	const isBefore = (other: Tile) => rank(other) < rank(tile)

	const kept = board.items.filter((item) => isGap(item) || hasTile(item))

	const refilled = kept.flatMap((item) =>
		item === left ? fillRows(sorted(item), columns) : [item],
	)

	const boards = [kept, refilled].flatMap((rows) =>
		landInOrder(rows, tile, sorted, isBefore, columns).flatMap((items) => {
			// The rows of two answers share their tiles, and each answer sizes its own.
			const cells = settle(cloneGroup({ ...board, items }), snapshot, columns)

			return cells && sameElements(readingOrder(cells), order) ? [cells] : []
		}),
	)

	return leastChange(boards, snapshot)
}

/** The rows of a board after `tile` lands at its place, for each row that it can have there. */
function landInOrder(
	rows: readonly Item[],
	tile: Tile,
	sorted: (item: Item) => Tile[],
	isBefore: (other: Tile) => boolean,
	columns: number,
): Item[][] {
	const own = fillRows([tile], columns)

	const index = rows.findIndex((item) => !listTiles(item).every(isBefore))

	const row = rows[index]

	if (row === undefined) return [[...rows, ...own]]

	const tiles = sorted(row)

	const before = fillRows(tiles.filter(isBefore), columns)

	if (before.length === 0) return [rows.toSpliced(index, 0, ...own)]

	const after = fillRows(
		tiles.filter((other) => !isBefore(other)),
		columns,
	)

	return [
		[...before, ...own, ...after],
		[...before.slice(0, -1), joinRows([...before.slice(-1), ...own]), ...after],
		[...before, joinRows([...own, ...after.slice(0, 1)]), ...after.slice(1)],
	].map((divided) => rows.toSpliced(index, 1, ...divided))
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

/** Gives `amount` to `items` in order, up to their ceilings. Returns the rest. */
function giveTo(
	items: readonly Item[],
	amount: number,
	span: 'w' | 'h',
	most: (item: Item) => number,
): number {
	let rest = amount

	for (const item of items) {
		const part = clamp(most(item) - item[span], 0, rest)

		item[span] += part

		rest -= part
	}

	return rest
}

/** Moves the end edge of the tile by `dw` columns, and returns whether the tiles beside it allow it. */
function moveEndEdge(path: readonly Item[], dw: number): boolean {
	const edge = findEdge(path, 'row', 1)

	// The end edge of the board does not move, so the row stays full.
	if (edge === null) return false

	const { group, index } = edge

	const item = group.items[index] as Item

	const after = group.items.slice(index + 1)

	const rest = dw > 0 ? takeFrom(after, dw, 'w', leastWidth) : giveTo(after, -dw, 'w', mostWidth)

	// Each group between the edge and the tile takes the change, so the tile takes all of it.
	const parts = path.slice(path.indexOf(item))

	for (const part of parts) part.w += dw

	return (
		rest === 0 &&
		parts.every((part) => (dw > 0 ? part.w <= mostWidth(part) : part.w >= leastWidth(part)))
	)
}

/**
 * Whether each of `parts` allows its height after a change by `dh`. The tile takes
 * all of the change, so each group around it has to allow it too.
 */
function allowsHeight(parts: readonly Item[], dh: number): boolean {
	return parts.every((part) => (dh > 0 ? part.h <= mostHeight(part) : part.h >= leastHeight(part)))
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
		const parts = path.slice(1)

		for (const part of parts) part.h += dh

		return allowsHeight(parts, dh)
	}

	const { group, index } = edge

	const item = group.items[index] as Item

	const after = group.items.slice(index + 1)

	const rest = dh > 0 ? takeFrom(after, dh, 'h', leastHeight) : giveTo(after, -dh, 'h', mostHeight)

	const parts = path.slice(path.indexOf(item))

	for (const part of parts) part.h += dh

	// A stack with no more room makes its row taller.
	if (dh > 0) row.h += rest

	if (rest > 0 && (dh < 0 || row.h > mostHeight(row))) return false

	return allowsHeight(parts, dh)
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

/**
 * The state container of the dashboard. It has no framework dependency: the
 * React shell reads it through `useSyncExternalStore`.
 *
 * The store holds the inputs, and it derives the view that the tiles paint. The
 * view keeps each cell object whose geometry does not change. A tile that
 * selects its own cell with `Object.is` renders again only when that cell moves.
 * A drag preview therefore wakes only the tiles that it moves.
 */

import { createEmitter } from '../../../utilities/emitter'
import { sameElements } from '../../../utilities/same-elements'
import type { QueryGroup } from '../../query/engine/types'
import type { DashboardDragKind, DashboardDragTravel } from './dashboard-drag'
import { dragTravel } from './dashboard-drag'
import type { DashboardCell, DashboardLayoutItem, DashboardTileDemands } from './dashboard-layout'
import {
	placeEntries,
	readingOrder,
	resolveLayout,
	sameCell,
	sameGeometry,
	usableDemands,
} from './dashboard-layout'
import type { DashboardProjection } from './dashboard-responsive'
import { PROJECTION_HOLD, projectLayout } from './dashboard-responsive'
import type { DashboardSelection } from './dashboard-scope'
import { liveSelections } from './dashboard-scope'

/**
 * One live gesture, and the snapshot that it simulates from. The `settle` phase
 * follows a commit, and it paints the committed cells until the saved layout
 * arrives. A dropped tile therefore never shows its start cell for a frame.
 */
type DashboardGesture = {
	/** The phase of the gesture. */
	kind: 'drag' | 'resize' | 'settle'
	/** The id of the tile that the gesture moves. */
	id: string
	/** The painted cells at the start of the gesture. A cancel returns to them. */
	snapshot: readonly DashboardCell[]
	/** The board that a commit now writes, or `null` when a commit changes nothing. */
	preview: readonly DashboardCell[] | null
	/** The kind of drag change that the preview shows. */
	change: DashboardDragKind | null
	/** The tile that a shift or a swap reorders against. */
	partner: string | null
	/** The container width at the start. The projection holds it until the gesture ends. */
	width: number
	/** The column pitch in px at the start. It converts the pointer travel to grid units. */
	pitch: number
	/** The inline direction of the canvas at the start: `1` for ltr, `-1` for rtl. See `inlineSign`. */
	inline: 1 | -1
}

/** The inputs of the store. */
export type DashboardState = {
	/** The column count. */
	columns: number
	/** The gutter in px. */
	gap: number
	/** Whether the app asks for edit mode. */
	editing: boolean
	/** Whether the tiles in the way make room for a drag or a resize. */
	room?: boolean
	/** The saved layout. */
	layout: readonly DashboardLayoutItem[]
	/** The demands of the mounted tiles, in mount order. */
	demands: ReadonlyMap<string, DashboardTileDemands>
	/**
	 * The demands that the children of the board declare when the board mounts.
	 * Until the first tile registers, as on the server, they stand for the
	 * demands of the mounted tiles. Each tile with no entry thus has its cell in
	 * the server markup.
	 *
	 * @remarks
	 * The board reads each `DashboardTile` child, also inside a Fragment, and each
	 * spec tile of a `DashboardTiles` child. Each declared tile registers the same
	 * demands in the first commit, so the board reads them once.
	 */
	declared: ReadonlyMap<string, DashboardTileDemands>
	/** The container width in px, or `0` before the first measurement. */
	width: number
	/** The live gesture, or `null` at rest. */
	gesture: DashboardGesture | null
	/** The filter that the app owns. */
	filter: QueryGroup | undefined
	/** The cross-filter selections that the tiles made. */
	selections: readonly DashboardSelection[]
}

/** What the tiles paint, derived from the state. */
export type DashboardView = {
	/** The saved layout, resolved against the mounted tiles. Gestures commit against it. */
	canonical: readonly DashboardCell[]
	/** The painted cell of each mounted tile. A dragged tile keeps its start cell. */
	cells: ReadonlyMap<string, DashboardCell>
	/**
	 * The first saved entry of each id, for a tile that has not registered yet. It
	 * holds the place that `placeEntries` gives the entry.
	 */
	entries: ReadonlyMap<string, DashboardLayoutItem>
	/** The cell where a dragged tile lands, which is its start cell when a drop changes nothing. */
	placeholder: DashboardCell | null
	/** The travel range of the dragged tile, or `null` at rest. */
	travel: DashboardDragTravel | null
	/**
	 * Whether the responsive projection replaces the saved layout on screen. It
	 * stays until the width passes the threshold by `PROJECTION_HOLD`. A change of
	 * the canonical geometry, the demands, or the grid ends the hold.
	 */
	projected: boolean
	/**
	 * Whether the gestures are live, which is edit mode. In the projection, a drag
	 * reorders the tiles, and a resize does not start.
	 */
	editable: boolean
	/**
	 * The selections that apply: those of the board, and those of a tile on the
	 * board. Until the first tile registers, as on the server, a tile with a saved
	 * entry or a declared tile counts as on the board.
	 */
	selections: readonly DashboardSelection[]
	/**
	 * The ids of the tiles with an entry in reading order, which the tiles take in
	 * the markup. A tile ranks by its canonical cell, and an entry with no tile by
	 * the place that `placeEntries` gives it. A tile with no entry keeps its place
	 * in the markup, under each tile with an entry. The order holds still in edit
	 * mode, so a gesture never moves a tile in the DOM. When edit mode ends, it
	 * takes the new order.
	 */
	order: readonly string[]
}

/** The store interface that the shell uses. */
export type DashboardStore = {
	/** The current inputs. */
	getState: () => DashboardState
	/** The current view. The same state always returns the same object. */
	getView: () => DashboardView
	/** The state that the store started with. No effect runs on the server, so the server renders it. */
	getInitialState: () => DashboardState
	/**
	 * The view of the initial state. A hydration render reads it, so a boundary
	 * that hydrates after the tiles register still matches the server markup.
	 */
	getInitialView: () => DashboardView
	/** Merges `patch` into the state, and notifies the listeners while the store is open. */
	setState: (patch: Partial<DashboardState>) => void
	/**
	 * Registers the demands of a tile, or updates them in place. A `ratio` or a
	 * `minWidth` that is not a usable number registers as absent.
	 */
	register: (id: string, demands: DashboardTileDemands) => void
	/** Removes the demands of a tile. */
	unregister: (id: string) => void
	/**
	 * Opens a closed store. It derives the view of the current state, and it
	 * notifies the listeners. A new store is open.
	 */
	open: () => void
	/**
	 * Closes the store. A change then updates the state and notifies no listener,
	 * so an unmount of the board wakes no reader for each tile that goes. A read
	 * of the view still derives it.
	 */
	close: () => void
	/** Adds a listener, and returns the function that removes it. */
	subscribe: (listener: () => void) => () => void
}

/** One memo slot: the result for the last inputs. */
type Memo<A extends readonly unknown[], R> = (...args: A) => R

/** Returns a function that recomputes only when an argument changes by identity. */
function memo<A extends readonly unknown[], R>(compute: (...args: A) => R): Memo<A, R> {
	let last: { args: A; result: R } | null = null

	return (...args) => {
		if (last !== null && args.every((arg, index) => Object.is(arg, last?.args[index]))) {
			return last.result
		}

		const result = compute(...args)

		last = { args, result }

		return result
	}
}

/** Returns `next`, or `prev` when the two cells have the same geometry. */
function intern(prev: DashboardCell | null | undefined, next: DashboardCell): DashboardCell {
	return prev != null && sameCell(prev, next) ? prev : next
}

/** The id of the dragged tile, or `null` when no drag is live. */
function draggedId(gesture: DashboardGesture | null): string | null {
	return gesture?.kind === 'drag' ? gesture.id : null
}

/**
 * The cells on screen: the preview of a live gesture, else its snapshot, else the
 * projection. On the saved layout, a dragged tile keeps its start cell, because
 * the pointer carries it. In the re-pack (`stacked`), the gesture paints the
 * re-pack of its board, and a dragged tile takes its landing shelf. Each shelf
 * takes the height of its tiles, so the tile holds its place in the flow, and
 * the tile takes its move out of the pointer travel.
 */
function paintedCells(
	gesture: DashboardGesture | null,
	projected: readonly DashboardCell[],
	stacked: readonly DashboardCell[] | null,
	prev: ReadonlyMap<string, DashboardCell> | undefined,
): Map<string, DashboardCell> {
	const painted = gesture === null ? projected : (gesture.preview ?? gesture.snapshot)

	const board = stacked ?? painted

	const dragged = stacked === null ? draggedId(gesture) : null

	const start = gesture?.snapshot.find((cell) => cell.id === dragged)

	const cells = new Map<string, DashboardCell>()

	for (const cell of board) {
		const source = cell.id === dragged && start !== undefined ? start : cell

		cells.set(cell.id, intern(prev?.get(cell.id), source))
	}

	return cells
}

/**
 * The landing cell of the dragged tile: its cell in the preview, else its start
 * cell, where a drop changes nothing. In the re-pack, it is the cell of the tile
 * in the painted board. A drag therefore always shows where the tile lands. It
 * returns `null` when no drag is live.
 */
function landingCell(
	gesture: DashboardGesture | null,
	stacked: readonly DashboardCell[] | null,
	prev: DashboardCell | null | undefined,
): DashboardCell | null {
	const dragged = draggedId(gesture)

	if (dragged === null) return null

	const board = stacked ?? gesture?.preview ?? gesture?.snapshot

	const landing = board?.find((cell) => cell.id === dragged)

	return landing === undefined ? null : intern(prev, landing)
}

/** The travel range of the dragged tile, or `null`. It keeps the previous object when equal. */
function resolveTravel(
	gesture: DashboardGesture | null,
	columns: number,
	prev: DashboardDragTravel | null | undefined,
): DashboardDragTravel | null {
	const dragged = draggedId(gesture)

	if (gesture === null || dragged === null) return null

	const travel = dragTravel(gesture.snapshot, dragged, columns)

	const same = prev != null && prev.maxX === travel.maxX && prev.maxY === travel.maxY

	return same ? prev : travel
}

/** The width that the projection reads: the held width, less {@link PROJECTION_HOLD}, else `measured`. */
function projectionWidth(measured: number, held: boolean): number {
	return held ? Math.max(1, measured - PROJECTION_HOLD) : measured
}

/**
 * The demands of the tiles on the board. No tile registers on the server, so
 * until a tile registers, the declared demands stand for the tiles.
 */
function tileDemands(
	{ demands, declared }: DashboardState,
	registered: boolean,
): ReadonlyMap<string, DashboardTileDemands> {
	return registered || demands.size > 0 ? demands : declared
}

/** Returns `next`, or `prev` when the two lists hold the same items in the same order. */
export function internList<T>(prev: readonly T[] | undefined, next: readonly T[]): readonly T[] {
	return prev && sameElements(prev, next) ? prev : next
}

/** Creates a store with the given initial state. */
export function createDashboardStore(initial: DashboardState): DashboardStore {
	let state = initial

	let view: DashboardView | null = null

	// The state that `view` comes from. It falls behind only while the store is closed.
	let viewed: DashboardState | null = null

	let closed = false

	// Whether a tile has registered. An empty set of demands then means that no tile is left.
	let registered = false

	const change = createEmitter()

	// The first entry of each id, placed with provisional heights. A tile that has not registered
	// paints it, so the server markup shows no clamp overlap of two tiles with saved heights.
	const getPlaced = memo(placeEntries)

	const getEntries = memo(
		(layout: readonly DashboardLayoutItem[]) => new Map(layout.map((item) => [item.id, item])),
	)

	const getCanonical = memo(resolveLayout)

	// A tile with an entry ranks by its canonical cell, and an entry with no tile by its placed
	// entry. A tile with no entry takes no rank, so it keeps its place in the markup, which is
	// the order of its row. A tile that mounts in edit mode thus lands in its row.
	const getOrder = memo(
		(
			canonical: readonly DashboardCell[],
			entries: ReadonlyMap<string, DashboardLayoutItem>,
			demands: ReadonlyMap<string, DashboardTileDemands>,
		) =>
			readingOrder([
				...canonical.filter((cell) => entries.has(cell.id)),
				...[...entries.values()].filter((item) => !demands.has(item.id)),
			]),
	)

	const project = (
		cells: readonly DashboardCell[],
		width: number,
		gap: number,
		columns: number,
		demands: ReadonlyMap<string, DashboardTileDemands>,
	) => projectLayout(cells, { width, gap, columns, demands })

	// One slot for the full width and one for the held width, so that the two keep their results.
	const getProjection = memo(project)

	const getHeld = memo(project)

	// The re-pack of the board of a gesture, which each preview changes.
	const getStacked = memo(project)

	// In the re-pack, a gesture paints the re-pack of its board, at the width of the projection.
	// It returns `null` when no gesture runs in the re-pack.
	const stackedCells = (
		gesture: DashboardGesture | null,
		projection: DashboardProjection,
		fit: number,
		{ gap, columns, demands }: Pick<DashboardState, 'gap' | 'columns' | 'demands'>,
	): readonly DashboardCell[] | null => {
		if (gesture === null || projection.identity) return null

		return getStacked(gesture.preview ?? gesture.snapshot, fit, gap, columns, demands).cells
	}

	const derive = (prev: DashboardView | null, from: DashboardState | null): DashboardView => {
		const { columns, gap, editing, layout, declared, width, gesture, selections } = state

		const demands = tileDemands(state, registered)

		const canonical = getCanonical(layout, demands, columns)

		const measured = gesture?.width ?? width

		const full = getProjection(canonical, measured, gap, columns, demands)

		// The hold keeps a projection on screen only while the resolved cells, the demands, and
		// the grid stay the same. After a change of one of them, the view is that of a new store.
		// The cells compare by geometry, because a controlled app can render an equal layout in a
		// new array on each render.
		const sameBoard =
			from !== null &&
			prev !== null &&
			(prev.canonical === canonical || sameGeometry(prev.canonical, canonical)) &&
			from.demands === state.demands &&
			from.columns === columns &&
			from.gap === gap

		// A projection on screen reads the held width. The first projected frame reads it
		// too, so a later change of a selection or of edit mode moves no tile.
		const projecting = (sameBoard && prev?.projected === true) || !full.identity

		const held = measured > 0 && projecting

		const fit = projectionWidth(measured, held)

		const projection = held ? getHeld(canonical, fit, gap, columns, demands) : full

		const stacked = stackedCells(gesture, projection, fit, { gap, columns, demands })

		const placed = getPlaced(layout, columns)

		const entries = getEntries(placed)

		// Until a tile registers, each saved entry also stands for a tile.
		const mounted =
			demands === declared ? { has: (id: string) => entries.has(id) || declared.has(id) } : demands

		return {
			canonical,
			cells: paintedCells(gesture, projection.cells, stacked, prev?.cells),
			entries,
			placeholder: landingCell(gesture, stacked, prev?.placeholder),
			travel: resolveTravel(gesture, columns, prev?.travel),
			projected: !projection.identity,
			editable: editing,
			// Interned, so a mount that leaves the live selections as they were wakes no reader.
			selections: internList(prev?.selections, liveSelections(selections, mounted)),
			order:
				editing && prev !== null
					? prev.order
					: internList(prev?.order, getOrder(canonical, entries, demands)),
		}
	}

	/** The view of the current state. */
	const current = (): DashboardView => {
		if (view === null || viewed !== state) {
			view = derive(view, viewed)

			viewed = state
		}

		return view
	}

	const notify = () => {
		current()

		change.emit()
	}

	const replace = (next: DashboardState) => {
		state = next

		if (!closed) notify()
	}

	// The server renders the view of the initial state, so the store keeps that view.
	const first = current()

	return {
		getState: () => state,
		getView: current,
		getInitialState: () => initial,
		getInitialView: () => first,
		setState: (patch) => replace({ ...state, ...patch }),
		register: (id, demands) => {
			registered = true

			replace({ ...state, demands: new Map(state.demands).set(id, usableDemands(demands)) })
		},
		unregister: (id) => {
			const rest = new Map(state.demands)

			rest.delete(id)

			replace({ ...state, demands: rest })
		},
		open: () => {
			if (!closed) return

			closed = false

			notify()
		},
		close: () => {
			closed = true
		},
		subscribe: change.subscribe,
	}
}

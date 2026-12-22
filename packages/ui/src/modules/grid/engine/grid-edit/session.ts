import { createEmitter } from '../../../../utilities/emitter'
import { sameMembers } from '../../../../utilities/same-elements'
import type { GridActiveEditStore } from '../../context'
import { EMPTY_SET } from '../grid-constants'
import type { FocusOrigin } from './focus'
import type { CellRequest, SessionRow } from './transition'
import type { GridActiveEdit } from './utilities'
import { isCellEditing, pointsAt, sameCell } from './utilities'

/** The open state that a commit sweep saw: the editable rows and the held cell. @internal */
export type SweptState = { rows: ReadonlySet<string | number>; cell: GridActiveEdit | null }

/** A focus intent with the value that a type-to-edit entry opens its editor with. @internal */
type SeedIntent = GridActiveEdit & { value?: string | number }

/**
 * The edit session of one grid. It is the one mirror of the `cell` and `rows`
 * controllables, and the one owner of the state that the events of a session
 * share: the row that the session holds, the move that a controlled binding
 * has yet to apply, the rows that the grid closed, the focus and seed intents
 * of an entry, and the place where focus returns as a row closes. Each field
 * has one writer, which is this module. The hooks call its transitions, and
 * keep the React state, the effects, and the DOM work.
 *
 * The data cells read it as a {@link GridActiveEditStore}.
 * @internal
 */
export type GridEditSession = GridActiveEditStore & {
	/**
	 * Seats the resolved cell and rows for the cells that render in this pass,
	 * with no notice. The cells that render in that pass read the new values
	 * through `get` and `rows`. The event-time reads do not change: React can
	 * yield before it commits the render, or drop it.
	 */
	seat: (cell: GridActiveEdit | null, rows: ReadonlySet<string | number>) => void
	/**
	 * Commits the cell, the rows, and whether the new-row slot shows, after a
	 * render. It notifies the cells when the cell names another cell than they
	 * last heard, or the rows have other keys.
	 *
	 * The rows of this commit are the answer to the writes before it. A row that
	 * is still open was not closed, so its grid-close mark goes. A row that an
	 * expand named and that is not open was declined, so it does not expand. When
	 * the held row left the rows, the session holds another row that it opened,
	 * or none.
	 */
	commit: (state: {
		cell: GridActiveEdit | null
		rows: ReadonlySet<string | number>
		newRowOpen: boolean
	}) => void
	/** Moves the cell at event time, for an uncontrolled binding, and notifies when it names another cell. */
	move: (cell: GridActiveEdit | null) => void
	/** Notifies every cell, for a draft that changed status. */
	notify: () => void
	/** Names the row whose overlay has finished opening, and notifies when it names another row. */
	setShown: (rowKey: string | number | null) => void
	/** Names the row that edits in the form, and notifies when it names another row. */
	setExpanded: (rowKey: string | number | null) => void

	/**
	 * The cell of the session at event time: the cell that an open request
	 * asks for, else the cell of the last commit or uncontrolled move.
	 */
	cell: () => GridActiveEdit | null
	/** The editable rows at event time: the rows of the last commit. */
	openRows: () => ReadonlySet<string | number>
	/** Whether the session holds the cell open at event time (see `isCellEditing`). */
	isOpen: (rowKey: string | number, columnId: string | number) => boolean
	/** Whether the new-row slot showed at the last commit. */
	newRowOpen: () => boolean

	/**
	 * Asks a controlled binding for a move. It records what the move needs once
	 * the consumer applies it. `exit` names the row of an exit on the way, and
	 * whether the exit closes that row. A second ask before the binding settles
	 * adds to the first.
	 */
	ask: (
		cell: GridActiveEdit | null,
		exit?: { rowKey: string | number; closes: boolean; discard: boolean; reseat: boolean },
	) => void
	/** Marks the open request as a widen of the held cell to its row, for the form. */
	widen: () => void
	/** Marks the open request as a key move that blurs the editor as the move lands. */
	blurOnSettle: () => void
	/**
	 * Runs `work` once the last cell move of the grid lands. With no open request
	 * the move landed at event time, so it runs now. Work that waits already runs
	 * first. A declined request drops all of it.
	 */
	onLand: (work: () => void) => void
	/** Whether a request waits for the binding. */
	asking: () => boolean
	/** Gives the open request and clears it, for the binding's settle. */
	takeRequest: () => CellRequest | null

	/** The row that a grid-owned session holds, with how it came by it. */
	sessionRow: () => SessionRow | null
	/** Sets the row that the session holds. */
	holdRow: (row: SessionRow | null) => void
	/** Lets go of the held row when it is `rowKey`. */
	releaseRow: (rowKey: string | number) => void
	/** Records a row that the grid opens and that the session does not hold, such as a refused row. */
	markOpened: (rowKey: string | number) => void
	/** The open rows that the session opened. Row scope can open more than one. */
	acquiredRows: () => ReadonlySet<string | number>

	/** Marks that a transition opens a row this commit, so the intent drop waits one render. */
	awaitRow: (waits: boolean) => void
	/** Gives whether the intent drop waits, and clears the mark. */
	takeAwait: () => boolean

	/** Records a row that the grid itself closed, so the sweep does not read it as closed by the consumer. */
	markClosed: (rowKey: string | number) => void
	/** The rows that the grid closed and that have not left the swept set yet. */
	closed: () => ReadonlySet<string | number>
	/**
	 * Records a cell that ended while its row stays open, so a sweep commits it.
	 * The open state cannot show that, because the cell is open again with its
	 * row. It returns the count of the cells recorded so far.
	 */
	leaveCell: (cell: GridActiveEdit) => number
	/** Takes the cells of {@link GridEditSession.leaveCell} up to the count `through`. */
	takeLeft: (through: number) => readonly GridActiveEdit[]
	/** The open state that the last commit sweep saw. */
	swept: () => SweptState
	/**
	 * Records the open state of a sweep. A grid close is spent once its row
	 * leaves the set. A close that has not landed yet, as under a controlled
	 * `cell`, stays for a later sweep. A close that the consumer declines goes at
	 * the commit that declines it.
	 */
	sweep: (state: SweptState) => void

	/** Sets the focus intent and the seed of an entry on `cell`. */
	intend: (cell: GridActiveEdit, seed?: string | number) => void
	/** Sets the focus intent alone, with no seed. */
	intendFocus: (cell: GridActiveEdit) => void
	/** The cell whose editor takes focus once it mounts, or `null`. */
	focusIntent: () => GridActiveEdit | null
	/** The typed value of an entry on the cell, or `undefined`. */
	entrySeed: (rowKey: string | number, columnId: string | number) => string | number | undefined
	/** Whether an entry named the cell. */
	hasEntry: (rowKey: string | number, columnId: string | number) => boolean
	/** Drops the focus and seed intents. */
	dropIntents: () => void

	/** Where focus returns as the session on `rowKey` ends. */
	origin: (rowKey: string | number) => FocusOrigin | undefined
	/** Sets where focus returns as the session on `rowKey` ends. */
	setOrigin: (rowKey: string | number, origin: FocusOrigin) => void
	/**
	 * Keeps the origins in step with the rows: a row that left the set forgets
	 * its origin, and a row that joined it with none takes `place`.
	 */
	syncOrigins: (rows: ReadonlySet<string | number>, place: Element | null) => void
}

/**
 * Builds a {@link GridEditSession}. `sessionRow` is the row of the initial
 * cell (see `initialSessionRow`). @internal
 */
export function createEditSession(sessionRow: SessionRow | null): GridEditSession {
	// The values that the cells read, which a render seats.
	let coord: GridActiveEdit | null = null

	let told: GridActiveEdit | null = null

	let rows: ReadonlySet<string | number> = EMPTY_SET

	let toldRows: ReadonlySet<string | number> = EMPTY_SET

	// The values that the events read, which only a commit, a move, or an ask
	// writes.
	let held: GridActiveEdit | null = null

	let heldRows: ReadonlySet<string | number> = EMPTY_SET

	let shown: string | number | null = null

	let expanded: string | number | null = null

	// Set from the expand of a row until the next commit answers it.
	let expandWaits = false

	let newRowOpen = false

	let request: CellRequest | null = null

	let heldRow = sessionRow

	const acquired = new Set<string | number>()

	const hold = (row: SessionRow | null) => {
		heldRow = row

		if (row?.acquired) acquired.add(row.rowKey)
	}

	hold(sessionRow)

	// The row that the session holds when it holds none that is open. The row of
	// its cell, which the consumer opened again, comes first. The last row that
	// the session opened itself, and that is still open, comes next.
	const openRow = (cell: GridActiveEdit | null): SessionRow | null => {
		const rowKey = cell ? cell.rowKey : [...acquired].at(-1)

		return rowKey === undefined ? null : { rowKey, acquired: acquired.has(rowKey) }
	}

	let awaiting = false

	const gridClosed = new Set<string | number>()

	let left: GridActiveEdit[] = []

	let taken = 0

	let swept: SweptState = { rows: EMPTY_SET, cell: null }

	let focus: GridActiveEdit | null = null

	let seed: SeedIntent | null = null

	const origins = new Map<string | number, FocusOrigin>()

	const { subscribe, emit } = createEmitter()

	// Notifies when the coord names another cell than the listeners last heard,
	// so a write that repeats the held cell renders nothing.
	const tell = (next: GridActiveEdit | null) => {
		coord = next

		held = next

		if (sameCell(told, next)) return

		told = next

		emit()
	}

	// Reads the committed rows as the answer to the opens and the closes before
	// them.
	const answerHolds = (open: ReadonlySet<string | number>, cell: GridActiveEdit | null) => {
		for (const rowKey of acquired) if (!open.has(rowKey)) acquired.delete(rowKey)

		for (const rowKey of gridClosed) if (open.has(rowKey)) gridClosed.delete(rowKey)

		if (!heldRow || !open.has(heldRow.rowKey)) heldRow = openRow(cell)
	}

	// Reads the committed rows as the answer to an expand, and returns whether
	// the consumer declined it. A row that closes later keeps its mark, because a
	// refused save opens the form again.
	const answerExpand = (open: ReadonlySet<string | number>): boolean => {
		const declined = expandWaits && expanded !== null && !open.has(expanded)

		expandWaits = false

		if (declined) expanded = null

		return declined
	}

	const cell = () => (request ? request.to : held)

	return {
		subscribe,
		get: () => coord,
		rows: () => rows,
		shown: () => shown,
		expanded: () => expanded,
		seat: (next, nextRows) => {
			coord = next

			rows = nextRows
		},
		commit: (state) => {
			newRowOpen = state.newRowOpen

			rows = state.rows

			heldRows = state.rows

			answerHolds(state.rows, state.cell)

			const declined = answerExpand(state.rows)

			// A controlled `rows` built again with the same keys renders nothing.
			const same = sameMembers(toldRows, state.rows)

			toldRows = state.rows

			if (!same || declined) emit()

			tell(state.cell)
		},
		move: tell,
		notify: emit,
		setShown: (next) => {
			if (next === shown) return

			shown = next

			emit()
		},
		setExpanded: (next) => {
			expandWaits = next !== null

			if (next === expanded) return

			expanded = next

			emit()
		},

		cell,
		openRows: () => heldRows,
		isOpen: (rowKey, columnId) =>
			isCellEditing({ rowKey, columnId, editableRows: heldRows, activeEdit: cell() }),
		newRowOpen: () => newRowOpen,

		ask: (next, exit) => {
			const open = request ?? {
				to: cell(),
				endRows: new Set(),
				discard: null,
				blur: false,
				widen: false,
				land: null,
			}

			// An exit returns focus, as `endSession` does at event time uncontrolled.
			// A commit on leave does not, because focus already went elsewhere.
			if (exit?.closes) open.endRows.add(exit.rowKey)
			else if (exit) open.widen = true

			if (exit?.reseat) open.blur = true

			if (exit?.discard) open.discard = cell()

			open.to = next

			request = open
		},
		widen: () => {
			if (request) request.widen = true
		},
		blurOnSettle: () => {
			if (request) request.blur = true
		},
		onLand: (work) => {
			if (!request) {
				work()

				return
			}

			const before = request.land

			request.land = () => {
				before?.()

				work()
			}
		},
		asking: () => request !== null,
		takeRequest: () => {
			const taken = request

			request = null

			return taken
		},

		sessionRow: () => heldRow,
		holdRow: hold,
		releaseRow: (rowKey) => {
			if (heldRow?.rowKey === rowKey) heldRow = null
		},
		markOpened: (rowKey) => {
			acquired.add(rowKey)
		},
		acquiredRows: () => acquired,

		awaitRow: (waits) => {
			awaiting = waits
		},
		takeAwait: () => {
			const waits = awaiting

			awaiting = false

			return waits
		},

		markClosed: (rowKey) => {
			gridClosed.add(rowKey)
		},
		closed: () => gridClosed,
		leaveCell: (ended) => {
			left.push(ended)

			return taken + left.length
		},
		takeLeft: (through) => {
			const cells = left.slice(0, through - taken)

			left = left.slice(cells.length)

			taken += cells.length

			return cells
		},
		swept: () => swept,
		sweep: (state) => {
			for (const rowKey of swept.rows) if (!state.rows.has(rowKey)) gridClosed.delete(rowKey)

			swept = state
		},

		intend: (target, value) => {
			focus = target

			seed = { ...target, value }
		},
		intendFocus: (target) => {
			focus = target
		},
		focusIntent: () => focus,
		entrySeed: (rowKey, columnId) =>
			seed && pointsAt(seed, { rowKey, columnId }) ? seed.value : undefined,
		hasEntry: (rowKey, columnId) => seed !== null && pointsAt(seed, { rowKey, columnId }),
		dropIntents: () => {
			focus = null

			seed = null
		},

		origin: (rowKey) => origins.get(rowKey),
		setOrigin: (rowKey, origin) => {
			origins.set(rowKey, origin)
		},
		syncOrigins: (next, place) => {
			for (const key of origins.keys()) if (!next.has(key)) origins.delete(key)

			if (!place) return

			for (const key of next) if (!origins.has(key)) origins.set(key, { element: place })
		},
	}
}

'use client'

import {
	type FocusEvent,
	type KeyboardEvent,
	type MouseEvent,
	type RefObject,
	type SetStateAction,
	useCallback,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { useIdScope } from '../../hooks/use-id-scope'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { clamp } from '../../utilities/clamp'
import { createEmitter } from '../../utilities/emitter'
import { closestFloatingPortal } from '../../utilities/floating-portal-registry'
import { isActivationKey } from '../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { noopSubscribe } from '../../utilities/noop'
import { createPressOwner, isPrimaryPress, type PressOwner } from '../../utilities/primary-press'
import { sameElements } from '../../utilities/same-elements'
import type { GridNavStore } from './context'
import {
	focusFirstControl,
	focusOwnCell,
	ownerCell,
	SORT_CONTROL,
} from './engine/grid-cell-controls'
import { NAV_PAGE_STEP } from './engine/grid-constants'
import { readKeyPress, shortcutLetter } from './engine/grid-edit/utilities'
import {
	type GridRangeCells,
	type GridRowDistance,
	type GridRowStep,
	inRangeRect,
	rangeCells,
	rangeRect,
} from './engine/grid-range/range'
import type { GridCellActivate, GridRowActivate } from './engine/grid-row/bridges'
import { fromInteractiveContent } from './engine/grid-row/cell'
import type { GridCursorRow } from './grid-cursor-order'
import { useGridRangeDrag } from './use-grid-range-drag'

/**
 * Scrolls a row into the rendered window. A flat body reads `rowIndex`, the
 * data index. A grouped or master-detail body reads `key`, the item key. @internal
 */
export type GridScrollRowIntoView = (rowIndex: number, key?: string) => void

/**
 * Gives the cursor the row keys and the data column ids in display order, and
 * the place of the new-row slot. The cursor follows its cell into this layout
 * (see {@link useGridNavigation}). @internal
 */
export type GridReconcile = (
	rowKeys: readonly unknown[],
	columnIds: readonly unknown[],
	slot: GridNewRowPosition,
) => void

/**
 * Zero-based cursor position over the grid's data cells, in display order.
 * The new-row slot is the row {@link NEW_ROW_INDEX}. @internal
 */
export type Coord = { row: number; col: number }

/**
 * The cursor row of the new-row slot ({@link GridEditableConfig.newRow}). It
 * stays the same while the data rows change, so a cursor on the slot stays
 * there when a row is added. It is not `-1`, which a cell of an unknown row
 * reads as. @internal
 */
export const NEW_ROW_INDEX = -2

/**
 * The cursor row of the header row. It comes before every other row of the
 * cursor's order. Like {@link NEW_ROW_INDEX}, it is not a data row, and it is
 * not `-1`. @internal
 */
export const HEADER_ROW_INDEX = -3

/** Where the new-row slot sits in the cursor's order, or `null` for no slot. @internal */
export type GridNewRowPosition = 'top' | 'bottom' | null

/**
 * The count of the body rows of the cursor's order: the data rows, and the
 * new-row slot when there is one. The header row is not a body row. @internal
 */
function bodySpan(count: number, slot: GridNewRowPosition): number {
	return count + (slot === null ? 0 : 1)
}

/**
 * The place of a cursor row in the cursor's order. The order is the header
 * row, then the data rows, with the new-row slot first or last among them. A
 * data row below zero reads as the first data row. @internal
 */
function toPosition(row: number, count: number, slot: GridNewRowPosition): number {
	if (row === HEADER_ROW_INDEX) return 0

	if (row === NEW_ROW_INDEX) return slot === 'top' ? 1 : count + 1

	const data = Math.max(row, 0)

	return slot === 'top' ? data + 2 : data + 1
}

/** The cursor row at a place in the cursor's order (see {@link toPosition}). @internal */
function fromPosition(position: number, count: number, slot: GridNewRowPosition): number {
	if (position <= 0) return HEADER_ROW_INDEX

	const body = position - 1

	if (slot === 'top') return body === 0 ? NEW_ROW_INDEX : body - 1

	if (slot === 'bottom' && body === count) return NEW_ROW_INDEX

	return body
}

/** Whether a cursor row is a row of the grid's chrome, the header row or the new-row slot, and holds no data. @internal */
function chromeRow(row: number): boolean {
	return row === HEADER_ROW_INDEX || row === NEW_ROW_INDEX
}

/**
 * The cursor row nearest to `row` that exists. The header row stays where it
 * is. A body row clamps into the body: the row itself, or the row at the edge
 * of the body. It is `null` for a body row when the body is empty. @internal
 */
function clampRow(row: number, count: number, slot: GridNewRowPosition): number | null {
	if (row === HEADER_ROW_INDEX) return row

	const span = bodySpan(count, slot)

	if (span === 0) return null

	return fromPosition(clamp(toPosition(row, count, slot), 1, span), count, slot)
}

/** Inert store for a non-navigable grid, so the hook can return a stable shape unconditionally. @internal */
const INERT_STORE: GridNavStore = {
	enabled: false,
	subscribe: noopSubscribe,
	isActive: () => false,
	isInRange: () => false,
	fillHandle: null,
	isStopActive: () => false,
	activeKey: () => null,
	stopId: (key) => key,
	seatStop: () => {},
	cellId: () => '',
	seatHeader: () => {},
	claimReveal: () => false,
	publish: () => {},
}

/**
 * The cursor props merged onto a `navigable` grid's `<table>`: the single tab
 * stop, the active-cell pointer, and the key/focus handlers. `aria-activedescendant`
 * is omitted (rather than empty) when the cursor is unseated.
 *
 * @internal
 */
export type GridNavTableProps = {
	tabIndex: 0
	'aria-activedescendant': string | undefined
	onKeyDown: (event: KeyboardEvent<HTMLTableElement>) => void
	onFocus: (event: FocusEvent<HTMLTableElement>) => void
	onBlur: (event: FocusEvent<HTMLTableElement>) => void
	onPointerDown: () => void
}

/**
 * Resolves a movement key to the cursor's next coord (unclamped), or `null` when
 * the key doesn't move the cursor:
 *
 * - Arrows step one cell.
 * - Home/End jump to the row's edges, or the grid's first/last cell with
 *   Ctrl/Cmd (`toGrid`).
 * - PageUp/Down jump `pageStep` rows (a viewport-relative count, see
 *   {@link resolvePageStep}).
 *
 * @internal
 */
function navTarget(
	key: string,
	base: Coord,
	rowCount: number,
	colCount: number,
	toGrid: boolean,
	pageStep: number,
): Coord | null {
	// `base.row` and the result are places in the cursor's order here, not
	// cursor rows (see `toPosition`).
	switch (key) {
		case 'ArrowUp':
			return { row: base.row - 1, col: base.col }
		case 'ArrowDown':
			return { row: base.row + 1, col: base.col }
		case 'ArrowLeft':
			return { row: base.row, col: base.col - 1 }
		case 'ArrowRight':
			return { row: base.row, col: base.col + 1 }
		case 'Home':
			return toGrid ? { row: 0, col: 0 } : { row: base.row, col: 0 }
		case 'End':
			return toGrid
				? { row: rowCount - 1, col: colCount - 1 }
				: { row: base.row, col: colCount - 1 }
		case 'PageUp':
			return { row: base.row - pageStep, col: base.col }
		case 'PageDown':
			return { row: base.row + pageStep, col: base.col }
		default:
			return null
	}
}

/** The keys that move the cursor. @internal */
const MOVEMENT_KEYS = new Set([
	'ArrowUp',
	'ArrowDown',
	'ArrowLeft',
	'ArrowRight',
	'Home',
	'End',
	'PageUp',
	'PageDown',
])

/**
 * Whether the browser keeps a movement key: Alt with any of them (history),
 * and Ctrl or Cmd with an arrow or a page key (history, a tab switch). Ctrl or
 * Cmd with Home and End stays the grid's, which jumps to its first or last cell.
 *
 * @internal
 */
function browserOwnsKey(event: KeyboardEvent): boolean {
	if (!MOVEMENT_KEYS.has(event.key)) return false

	if (event.altKey) return true

	return (event.metaKey || event.ctrlKey) && event.key !== 'Home' && event.key !== 'End'
}

/**
 * Whether a key is the select-all key: Ctrl or Cmd with A, and no other
 * modifier. The WAI-ARIA APG grid pattern names it for a grid that selects
 * cells. The letter is read as the undo and the fill read theirs
 * ({@link shortcutLetter}), so a layout with no Latin letters gives the A of
 * the physical key. A press that composes text is not the key. @internal
 */
function isSelectAllKey(event: KeyboardEvent<HTMLTableElement>): boolean {
	const press = readKeyPress(event)

	if (press.composing || press.altKey || event.shiftKey) return false

	return press.metaKey !== press.ctrlKey && shortcutLetter(press) === 'a'
}

/**
 * The cursor coord a movement key moves to from `base`, or `null` when the key
 * does not move the cursor. The move runs over places in the cursor's order
 * (see {@link toPosition}), so the header row and the new-row slot are rows of
 * it. The result is clamped to the rows that exist. Only ArrowUp from the
 * first body row reaches the header row. Every other key keeps to the body,
 * or to the header row when the move starts there or the body is empty.
 * @internal
 */
function keyTarget(
	key: string,
	base: Coord,
	order: { count: number; slot: GridNewRowPosition; colCount: number },
	toGrid: boolean,
	pageStep: number,
): Coord | null {
	const { count, slot, colCount } = order

	const body = bodySpan(count, slot)

	const from = toPosition(base.row, count, slot)

	const target = navTarget(key, { row: from, col: base.col }, body + 1, colCount, toGrid, pageStep)

	if (!target) return null

	const floor = key === 'ArrowUp' || from === 0 || body === 0 ? 0 : 1

	return { row: fromPosition(clamp(target.row, floor, body), count, slot), col: target.col }
}

/**
 * The cell a first focus into the grid seats the cursor on: the first cell of
 * the body, from either side, as the one tab stop of an APG grid. With an
 * empty body, it is the first cell of the header row. It is `null` when the
 * grid has no column. @internal
 */
function seedCoord(order: {
	count: number
	slot: GridNewRowPosition
	colCount: number
}): Coord | null {
	const { count, slot, colCount } = order

	if (colCount === 0) return null

	if (bodySpan(count, slot) === 0) return { row: HEADER_ROW_INDEX, col: 0 }

	return { row: fromPosition(1, count, slot), col: 0 }
}

/**
 * The number of rows a PageUp/PageDown jumps: a viewport-page of rows. The count
 * is measured from the grid's scroll container height and a rendered row's
 * height, with one row of overlap kept for context. A tall grid therefore pages
 * by what's visible rather than a fixed count. Returns {@link NAV_PAGE_STEP}
 * for any non-page key (no layout read). The same constant is the fallback when
 * there is no scroll container (a fully-visible grid) or the rows can't be
 * measured (jsdom). The row is a row of this table, and not a row of a grid in
 * a detail panel, which can have a different height.
 *
 * @internal
 */
function resolvePageStep(key: string, container: HTMLElement | null, table: HTMLElement): number {
	if (key !== 'PageUp' && key !== 'PageDown') return NAV_PAGE_STEP

	const viewport = container?.clientHeight ?? 0

	const rowHeight =
		table.querySelector<HTMLElement>(':scope > tbody > tr[data-grid-row]')?.offsetHeight ?? 0

	if (viewport > 0 && rowHeight > 0) return Math.max(1, Math.floor(viewport / rowHeight) - 1)

	return NAV_PAGE_STEP
}

/**
 * The data rows of a published order. `cursorByRow` maps each data row index to
 * its place in the order. `rows` gives the data row indexes that the order
 * shows, in its order, and `placeByRow` gives the place of each among them. A
 * data row that the order does not show is in none of them. @internal
 */
type OrderIndex = {
	cursorByRow: Map<number, number>
	rows: number[]
	placeByRow: Map<number, number>
}

/** The {@link OrderIndex} of a published order, in one walk of it. @internal */
function indexOrder(
	order: readonly GridCursorRow[] | null,
	rowIndexMap: Map<unknown, number>,
): OrderIndex {
	const index: OrderIndex = { cursorByRow: new Map(), rows: [], placeByRow: new Map() }

	order?.forEach((entry, row) => {
		const data = entry.kind === 'data' ? rowIndexMap.get(entry.row) : undefined

		if (data === undefined) return

		index.cursorByRow.set(data, row)

		index.placeByRow.set(data, index.rows.length)

		index.rows.push(data)
	})

	return index
}

/**
 * The order and the row map that one render of the cursor reads: the published
 * order, or `null` for data rows only, and the row to data index map it was
 * resolved against. @internal
 */
type CursorView = {
	order: readonly GridCursorRow[] | null
	rowIndexMap: Map<unknown, number>
}

/** The data row index of a cursor row in `view`, or -1 for a row that holds no data. @internal */
function dataRowIn(view: CursorView, row: number): number {
	if (!view.order || chromeRow(row)) return row

	const entry = view.order[row]

	return entry?.kind === 'data' ? (view.rowIndexMap.get(entry.row) ?? -1) : -1
}

/** The one-stop entry at a cursor row in `order`, or `undefined` for a data row, the header row, or the new-row slot. @internal */
function stopIn(order: readonly GridCursorRow[] | null, row: number): GridCursorRow | undefined {
	const entry = chromeRow(row) ? undefined : order?.[row]

	return entry && entry.kind !== 'data' ? entry : undefined
}

/**
 * Finds the cursor's place again in a new order. The same row is found by key.
 * A row that left the order, such as a leaf of a group that closed, gives way
 * to its parent row. Else the place clamps into the order. A body that stops
 * publishing clears the cursor, because its places mean nothing now. @internal
 */
function reseat(
	prev: Coord | null,
	order: readonly GridCursorRow[] | null,
	seated: { key: string; parent: string | undefined } | null,
): Coord | null {
	if (prev === null || chromeRow(prev.row)) return prev

	if (order === null) return null

	const find = (key: string | undefined) =>
		key === undefined ? -1 : order.findIndex((entry) => entry.key === key)

	let row = find(seated?.key)

	if (row === -1) row = find(seated?.parent)

	if (row === -1 && order.length > 0) row = clamp(prev.row, 0, order.length - 1)

	if (row === -1) return null

	return row === prev.row ? prev : { row, col: prev.col }
}

/** What a key does on a one-stop row (see `onStopKey`). @internal */
type StopAction = 'toggle' | 'descend' | 'enter' | 'swallow'

/**
 * What a key does on a group header, for the keyboard cursor and for a grid
 * that roves. Enter or Space toggles the group. ArrowRight opens a closed
 * group, and steps into an open one. ArrowLeft closes an open group. The
 * header has one cell, so ArrowLeft on a closed group does nothing
 * (`swallow`). The key is logical (see `logicalArrowKey` in `hooks/a11y`), so
 * a right-to-left grid mirrors it.
 *
 * @returns The action, or `null` for a key that the header does not take.
 * @internal
 */
export function groupKeyAction(
	key: string,
	open: boolean,
): 'toggle' | 'descend' | 'swallow' | null {
	if (isActivationKey(key)) return 'toggle'

	if (key === 'ArrowRight') return open ? 'descend' : 'toggle'

	if (key === 'ArrowLeft') return open ? 'toggle' : 'swallow'

	return null
}

/**
 * Resolves the action of a key on a one-stop row, or `null` when the cursor
 * takes the key.
 *
 * - A group header takes its keys from {@link groupKeyAction}.
 * - A detail panel takes focus into its controls on Enter or F2.
 * - A one-stop row has no cells, so the other keys that act on a cell do
 *   nothing there.
 *
 * @internal
 */
function stopAction(key: string, entry: GridCursorRow): StopAction | null {
	if (entry.kind === 'group') return groupKeyAction(key, entry.expanded)

	if (entry.kind === 'detail' && (key === 'Enter' || key === 'F2')) return 'enter'

	const cellKey = key === 'ArrowLeft' || key === 'ArrowRight' || isActivationKey(key)

	return cellKey ? 'swallow' : null
}

/** Whether a key moves focus into a cell: Enter or F2, with no modifier. */
function isEntryKey(event: KeyboardEvent<HTMLTableElement>): boolean {
	if (event.key !== 'Enter' && event.key !== 'F2') return false

	return !event.shiftKey && !hasBrowserModifier(event)
}

/**
 * Gives focus back to the grid on an Escape from a control in one of its
 * cells, a detail panel included. The cursor stays on that cell. An Escape
 * that the control took stays with it. @internal
 */
function escapeFromCell(event: KeyboardEvent<HTMLTableElement>): void {
	if (event.key !== 'Escape' || event.defaultPrevented) return

	if (!(event.target instanceof Element) || !ownerCell(event.target, event.currentTarget)) return

	event.preventDefault()

	focusFromInput(event.currentTarget, { preventScroll: true })
}

/**
 * The index in `after` of the item at `index` in `before`, found by its key.
 * It is `null` when `after` does not hold the item. An index outside `before`
 * stays as it is. The check at the same index comes first, so an item that
 * keeps its place costs no search. @internal
 */
function followIndex(
	index: number,
	before: readonly unknown[],
	after: readonly unknown[],
): number | null {
	if (index < 0 || index >= before.length) return index

	const key = before[index]

	if (Object.is(after[index], key)) return index

	const next = after.indexOf(key)

	return next === -1 ? null : next
}

/** The row keys and the data column ids of one layout of the grid. @internal */
type CursorLayout = { rows: readonly unknown[]; cols: readonly unknown[] }

/** Whether a layout has other cells than the layout before it. */
function layoutMoved(seen: CursorLayout, next: CursorLayout): boolean {
	return !(sameElements(seen.rows, next.rows) && sameElements(seen.cols, next.cols))
}

/**
 * Finds the cursor's cell again in a new layout: its column by the column id,
 * and its row by the row key when `byRow` is set. A body that publishes an
 * order finds its row in `publish` (see {@link reseat}), so it does not set
 * `byRow`. It returns `from` when the cell keeps its place. It returns a new
 * coord when the cell moved, or when its row or its column is gone. A cell that
 * is gone keeps the index of the part that is gone, and the clamp then gives the
 * nearest cell. @internal
 */
function followCell(from: Coord, seen: CursorLayout, next: CursorLayout, byRow: boolean): Coord {
	const row = byRow && !chromeRow(from.row) ? followIndex(from.row, seen.rows, next.rows) : from.row

	const col = followIndex(from.col, seen.cols, next.cols)

	if (row === from.row && col === from.col) return from

	return { row: row ?? from.row, col: col ?? from.col }
}

/**
 * `coord` clamped into the cursor's order and the data columns, or `null` when
 * the grid has no cell. It returns `prev` itself when `coord` is `prev`
 * and the clamp keeps its place, so a layout that moves nothing commits no
 * render. @internal
 */
function clampCoord(
	coord: Coord,
	prev: Coord,
	bounds: { rows: number; cols: number; slot: GridNewRowPosition },
): Coord | null {
	const row = clampRow(coord.row, bounds.rows, bounds.slot)

	if (row === null || bounds.cols === 0) return null

	const col = clamp(coord.col, 0, bounds.cols - 1)

	return coord === prev && row === prev.row && col === prev.col ? prev : { row, col }
}

/** The row and the column at the end of a data cell's element id (see `cellId`). @internal */
const CELL_ID_TAIL = /cell-(\d+)-(\d+)$/

/**
 * The row and the column at the end of the element id of any cell of the
 * cursor, the header row and the new-row slot included (see `cellId`). @internal
 */
const ANY_CELL_ID_TAIL = /cell-(-?\d+)-(\d+)$/

/** Whether two places of the cursor are the same cell. */
function sameCoord(a: Coord | null, b: Coord): boolean {
	return a?.row === b.row && a.col === b.col
}

/**
 * A state that holds a value or `null`, and a check that tells whether its
 * updates can end on a value. React drops an update that keeps the state only
 * when no copy of the fiber has pending work. Otherwise, React renders again
 * before it finds the same state. A caller that only clears the state can skip
 * the update while `held()` is `false`.
 *
 * `held()` is `false` after a write of `null`, and `true` after any other
 * write. React applies the updates in the order of the writes, so when the last
 * write is `null`, the state ends on `null`. An updater can keep `null`, so
 * `true` only means that a value is possible.
 */
function useNullableState<T>(): [
	state: T | null,
	set: (update: SetStateAction<T | null>) => void,
	held: () => boolean,
] {
	const [state, setState] = useState<T | null>(null)

	const heldRef = useRef(false)

	const set = useCallback((update: SetStateAction<T | null>) => {
		heldRef.current = update !== null

		setState(update)
	}, [])

	const held = useCallback(() => heldRef.current, [])

	return [state, set, held]
}

/**
 * The active cell of the cursor as an external store. The cells subscribe to
 * it, each to its own flag, and the event handlers read it. The hook writes it
 * in a layout effect, so every reader after a commit sees the value of that
 * commit. @internal
 */
function createActiveCursor() {
	let active: Coord | null = null

	// The anchor of the cell range, a place in the cursor's order, or `null`
	// for no range.
	let anchor: Coord | null = null

	// The count of the changes of the active cell, and the change that a cell
	// last scrolled into view.
	let changed = 0

	let revealed = 0

	const changes = createEmitter()

	return {
		get: (): Coord | null => active,
		getAnchor: (): Coord | null => anchor,
		set: (next: Coord | null, nextAnchor: Coord | null) => {
			if (next?.row !== active?.row || next?.col !== active?.col) changed++

			active = next

			anchor = nextAnchor

			changes.emit()
		},
		claimReveal: (): boolean => {
			if (revealed === changed) return false

			revealed = changed

			return true
		},
		subscribe: changes.subscribe,
	}
}

/**
 * Owns the read-only grid's keyboard cursor: a single active cell mirrored into
 * an external store. Only the cells whose active flag flips re-render, and the
 * cursor is exposed to assistive tech through `aria-activedescendant`. Arrow
 * keys, Home/End (row), Ctrl/Cmd+Home/End (grid), and PageUp/PageDown move the
 * cursor. Enter/Space activates the cell through `onCellActivate` then the row
 * through `onRowActivate`. Escape unseats it, and with no cursor drawn only a
 * movement key acts. A key that the browser keeps (Alt or Cmd with an arrow,
 * Ctrl with a page key) passes through. In a right-to-left grid, ArrowLeft
 * moves to the next column and ArrowRight to the previous one.
 *
 * A body that renders more than data rows publishes its order through the
 * store (see {@link GridCursorRow}). The cursor then walks that order: a group
 * header, a group total, and a detail panel are one stop each. A new order
 * reseats the cursor on the same row by its key, then on its parent row, then
 * at the same place clamped to the order, and clears it when the order is
 * empty.
 *
 * The bounds come from the published order, else from `rowsRef`/`colCountRef`,
 * at event time. The hook thus holds no stale counts, and its callbacks stay
 * referentially stable across renders. When `enabled` is false the hook is inert (`navTableProps`
 * is `undefined` and the store never reports an active cell), so a non-navigable
 * grid pays nothing.
 *
 * @returns The cursor handle:
 *
 * - The reactive `active` coord (drives `aria-activedescendant`).
 * - The subscription `store`.
 * - The `cellId` id-deriver matched by the active pointer.
 * - The clamped `moveTo` (for click-to-focus).
 * - The `reconcile` follow and re-clamp, which the grid runs as the layout changes.
 * - `navTableProps` to spread onto the `<table>` (or `undefined` when disabled).
 *
 * @internal
 */
export function useGridNavigation({
	enabled,
	rowsRef,
	colCountRef,
	onRowActivate,
	onCellActivate,
	selectableRef,
	toggleActiveRow,
	scrollRowIntoViewRef,
	scrollContainerRef,
	newRowRef,
	rowIndexMapRef,
	editsAt,
	range,
	rangeCols,
}: {
	enabled: boolean
	/** Live rendered rows; backs cursor bounds and the Enter/Space row lookup. */
	rowsRef: RefObject<readonly unknown[]>
	/** Live count of cursor-visitable data columns; backs horizontal bounds. */
	colCountRef: RefObject<number>
	/** Activates the row under the cursor on Enter or Space, when the grid has a row click or a row double-click. */
	onRowActivate: GridRowActivate | undefined
	/** Activates the cell under the cursor on Enter or Space, ahead of the row, when the grid has a cell click or a cell double-click. */
	onCellActivate: GridCellActivate | undefined
	/** Whether the grid has a selection column; gates Space-to-select. */
	selectableRef: RefObject<boolean>
	/**
	 * Toggles the active row's selection by display index, when selectable. With
	 * `span` (Shift+Space), it sets each row from the last toggled row to this row.
	 */
	toggleActiveRow: ((rowIndex: number, span: boolean) => void) | undefined
	/**
	 * Scrolls a row into the virtualized window before the cursor lands on it; null
	 * when unwindowed. A body with a published order also receives the row's item key.
	 */
	scrollRowIntoViewRef: RefObject<GridScrollRowIntoView | null>
	/** The grid's scroll container, measured for the viewport-relative PageUp/Down step; null when the grid doesn't scroll. */
	scrollContainerRef: RefObject<HTMLElement | null>
	/** Where the new-row slot sits in the cursor's order, read at event time. */
	newRowRef: RefObject<GridNewRowPosition>
	/** Live row → data index map; turns a data row of a published order into a data index. */
	rowIndexMapRef: RefObject<Map<unknown, number>>
	/**
	 * Whether Enter and F2 on the cell at a data row and a column open its
	 * editor. Such a cell keeps the keys for the editing layer, and the keys do
	 * not move focus to its controls. Read at key time, so it must be stable.
	 */
	editsAt: (row: number, col: number) => boolean
	/** Whether the cursor holds a cell range (see {@link GridDataProps.range}). */
	range: boolean
	/**
	 * The count of the first columns that a range can hold, read at event time.
	 * A column after them, such as the Add column of the new-row slot, holds no
	 * data, so a range does not reach it.
	 */
	rangeCols: () => number
}): {
	active: Coord | null
	store: GridNavStore
	cellId: (row: number, col: number) => string
	moveTo: (coord: Coord) => void
	/** Unseats the cursor and ends the cell range, as the second Escape does. */
	clear: () => void
	/** The data row a number of rows away, over the data rows that the cursor shows. */
	rowStep: GridRowStep
	/** The count of rows between two data rows, over the data rows that the cursor shows. */
	rowDistance: GridRowDistance
	/**
	 * Follows the active cell into a new layout of the row keys and the data
	 * column ids, and clamps it to the new bounds and the new-row slot. It also
	 * ends the cell range when the layout changes. The grid drives it as the
	 * data and the columns change.
	 */
	reconcile: GridReconcile
	/**
	 * Seats the cursor on a pressed data cell. With the range on, Shift extends
	 * the range to the cell, and a press without it can start a drag. A press
	 * on focusable content in the cell, such as an editor, only seats the
	 * cursor, and keeps its default.
	 */
	seat: (coord: Coord, event: MouseEvent<HTMLElement>) => void
	/**
	 * The pointer that drives a drag of the range or of the fill handle. While a
	 * pen or a mouse drags, the press of a palm is also a primary press. A press
	 * while it holds a drag does not seat the cursor or start a drag.
	 */
	press: PressOwner
	/** The data cell that an element id names, or `null` for another id. */
	parseCellCoord: (id: string) => Coord | null
	/** The anchor of the range, reactive, so a reader can follow a change of the range. */
	rangeAnchor: Coord | null
	/**
	 * The cursor as a place in its order, reactive. Unlike `active`, it is set on
	 * a group header, a group total, and a detail panel too, so a reader can
	 * follow each move of the far corner of the range.
	 */
	rangeFocus: Coord | null
	/** The cells of the range at call time, or `null` for no range. */
	readRange: () => GridRangeCells | null
	/**
	 * The order of a body that renders more than data rows, or `null` for data
	 * rows only, reactive. It changes with each order that a body publishes, as
	 * when a group opens or closes.
	 */
	order: readonly GridCursorRow[] | null
	/** The place of a data row in the cursor's order, or -1 for a data row the order does not show. */
	toCursorRow: (row: number) => number
	/** The count of the columns that a range can hold, at call time. */
	rangeCols: () => number
	/** Shows the range between two data cells, the first as the anchor and the second as the cursor. */
	showRange: (from: Coord, to: Coord) => void
	/**
	 * Makes the range between two data cells, the first as the anchor, and moves
	 * the cursor to the second, as Ctrl/Cmd+A does. The window scrolls to the
	 * cursor. Returns `false`, and changes nothing, with the range off or for a
	 * data row that the cursor's order does not show.
	 */
	selectRange: (from: Coord, to: Coord) => boolean
	/** Ends the range, and keeps the cursor where it is. */
	endRange: () => void
	navTableProps: GridNavTableProps | undefined
} {
	const [active, setActive, activeHeld] = useNullableState<Coord>()

	// The anchor of the cell range, a place in the cursor's order, or `null` for
	// no range. The cursor is the other corner.
	const [anchor, setAnchor, anchorHeld] = useNullableState<Coord>()

	// Read the row- and cell-click as stable events, so the key handler's deps
	// stay stable when the consumer passes inline callbacks. Whether each one is
	// present stays in the deps, because Enter is claimed only when one is.
	const hasRowActivate = onRowActivate !== undefined

	const hasCellActivate = onCellActivate !== undefined

	const rowActivate = useStableEvent((row: unknown, event: KeyboardEvent<HTMLTableElement>) =>
		onRowActivate?.(row, event),
	)

	const cellActivate = useStableEvent(
		(rowIndex: number, colIndex: number, event: KeyboardEvent<HTMLTableElement>) =>
			onCellActivate?.(rowIndex, colIndex, event),
	)

	// Read selection toggling as a stable event, so the key handler's deps stay stable.
	const toggleActive = useStableEvent((rowIndex: number, span: boolean) =>
		toggleActiveRow?.(rowIndex, span),
	)

	const { sub } = useIdScope()

	const cellId = useCallback((row: number, col: number) => sub(`cell-${row}-${col}`), [sub])

	// Mirror the active cell into an external store so each cell subscribes to its
	// own active flag: moving the cursor re-renders only the two cells whose flag
	// flipped, not every rendered cell.
	const [activeCursor] = useState(createActiveCursor)

	const { get: readActive } = activeCursor

	// The order of a body that renders more than data rows, or `null` for data rows
	// only. Inside this hook `active.row` is a place in that order. The public API
	// speaks data row indexes either way, so no caller learns of the order.
	const orderRef = useRef<readonly GridCursorRow[] | null>(null)

	const orderIndexRef = useRef<OrderIndex>(indexOrder(null, new Map()))

	// The order and the row map as this hook's render reads them. The refs above
	// serve the event handlers and the cells, which read at their own time. The
	// view changes with each published order, and with each new row map while a
	// body publishes one.
	const [view, setView] = useState<CursorView>(() => ({ order: null, rowIndexMap: new Map() }))

	// The item key and parent of the active row, read against the order it was
	// seated in, so a new order can find the same row again.
	const activeKeyRef = useRef<{ key: string; parent: string | undefined } | null>(null)

	const count = useCallback(() => orderRef.current?.length ?? rowsRef.current.length, [rowsRef])

	/** The data row index of a cursor row, or -1 for a row that holds no data. */
	const toDataRow = useCallback(
		(row: number): number =>
			dataRowIn({ order: orderRef.current, rowIndexMap: rowIndexMapRef.current }, row),
		[rowIndexMapRef],
	)

	/** The cursor row of a data row index, or -1 for a data row the order does not show. */
	const toCursorRow = useCallback((row: number): number => {
		if (!orderRef.current || chromeRow(row)) return row

		return orderIndexRef.current.cursorByRow.get(row) ?? -1
	}, [])

	/**
	 * The place of a data row among the data rows that the cursor shows, or -1
	 * for a data row that it does not show. With data rows only, a data row is
	 * its own place.
	 */
	const rowPlace = useCallback(
		(row: number): number => {
			if (orderRef.current) return orderIndexRef.current.placeByRow.get(row) ?? -1

			return row >= 0 && row < rowsRef.current.length ? row : -1
		},
		[rowsRef],
	)

	/** The data row at a place among the data rows that the cursor shows, or `undefined` past either end. */
	const rowAtPlace = useCallback(
		(place: number): number | undefined => {
			if (orderRef.current) return orderIndexRef.current.rows[place]

			return place >= 0 && place < rowsRef.current.length ? place : undefined
		},
		[rowsRef],
	)

	const rowStep = useCallback<GridRowStep>(
		(row, steps) => {
			const place = rowPlace(row)

			return place === -1 ? undefined : rowAtPlace(place + steps)
		},
		[rowPlace, rowAtPlace],
	)

	const rowDistance = useCallback<GridRowDistance>(
		(from, to) => {
			const start = rowPlace(from)

			const end = rowPlace(to)

			return start === -1 || end === -1 ? 0 : end - start
		},
		[rowPlace],
	)

	/** The one-stop entry at a cursor row, or `undefined` for a data row or the new-row slot. */
	const stopAt = useCallback((row: number) => stopIn(orderRef.current, row), [])

	// This escapes the key, so a key with a space is still one id token for
	// `aria-activedescendant`, as `detailPanelId` does.
	const stopId = useCallback((key: string) => sub(`stop-${encodeURIComponent(key)}`), [sub])

	useLayoutEffect(() => activeCursor.set(active, anchor), [active, anchor, activeCursor])

	// The anchor that a move with the range on keeps: the one held, else the
	// cell the cursor leaves. A range starts only at a data cell, so a one-stop
	// row, the header row, the new-row slot, or a column that a range cannot
	// hold sets none.
	const holdAnchor = useCallback(() => {
		const from = readActive()

		const seed =
			from && !chromeRow(from.row) && toDataRow(from.row) !== -1 && from.col < rangeCols()
				? from
				: null

		setAnchor((held) => held ?? seed)
	}, [readActive, toDataRow, setAnchor, rangeCols])

	// The two corners of the range at call time, or `null` for no range.
	const readCorners = useCallback(() => {
		const from = activeCursor.getAnchor()

		const to = readActive()

		if (!from || !to || chromeRow(to.row)) return null

		return { from, to }
	}, [activeCursor, readActive])

	// Moves the cursor to a place in its order. A one-stop row keeps the column
	// the cursor came from, so a later step onto a data row lands in it again.
	// A move that extends the range keeps its anchor, and any other move ends
	// the range. With the range off, no move extends. A move that extends the
	// range does not enter the header row, which holds no cell of a range. A
	// move to a cell that the reader points at (`shown`) needs no scroll of the
	// window. A scroll there would fight the scroll of a drag at an edge.
	const moveToCursor = useCallback(
		(coord: Coord, extend = false, shown = false) => {
			const colCount = colCountRef.current

			const row = clampRow(coord.row, count(), newRowRef.current)

			if (row === null || colCount === 0) return

			const extending = extend && range

			if (extending && row === HEADER_ROW_INDEX) return

			if (extending) holdAnchor()
			else setAnchor(null)

			// A move that extends the range stays in the columns that it can hold.
			const col = clamp(coord.col, 0, (extending ? Math.min(colCount, rangeCols()) : colCount) - 1)

			// Bring the target row into the virtualized window so its cell mounts
			// before `aria-activedescendant` points at it; a no-op when unwindowed.
			// The header row and the new-row slot sit outside the window, and are
			// always mounted.
			if (!chromeRow(row) && !shown) {
				scrollRowIntoViewRef.current?.(row, orderRef.current?.[row]?.key)
			}

			// A move that stays put, such as a held arrow at an edge, keeps the coord,
			// so it commits no render.
			setActive((prev) => (prev && prev.row === row && prev.col === col ? prev : { row, col }))
		},
		[
			colCountRef,
			count,
			scrollRowIntoViewRef,
			newRowRef,
			holdAnchor,
			range,
			setActive,
			setAnchor,
			rangeCols,
		],
	)

	// The public move takes a data row index, as every caller outside this hook
	// speaks it. A data row that a published order does not show is not moved to.
	const moveTo = useCallback(
		(coord: Coord) => {
			const row = toCursorRow(coord.row)

			if (row === -1) return

			moveToCursor({ row, col: coord.col })
		},
		[toCursorRow, moveToCursor],
	)

	const clear = useCallback(() => {
		setActive(null)

		setAnchor(null)
	}, [setActive, setAnchor])

	// Makes the range over the data cells of the columns from `left` to `right`,
	// from the first data row to the last. The cursor goes to the last cell, and
	// the window scrolls to it. Returns whether the grid has such a data cell.
	const selectColumns = useCallback(
		(left: number, right: number): boolean => {
			const places = orderRef.current ? orderIndexRef.current.rows.length : rowsRef.current.length

			const first = rowAtPlace(0)

			const last = rowAtPlace(places - 1)

			const colCount = Math.min(colCountRef.current, rangeCols())

			if (!range || first === undefined || last === undefined) return false

			if (left < 0 || right >= colCount || left > right) return false

			setAnchor({ row: toCursorRow(first), col: left })

			// The move that extends holds the anchor that is set above.
			moveToCursor({ row: toCursorRow(last), col: right }, true)

			return true
		},
		[range, rowsRef, rowAtPlace, colCountRef, setAnchor, toCursorRow, moveToCursor, rangeCols],
	)

	// Makes the range from the first data cell to the last, as Shift with
	// Ctrl/Cmd+End does from the first cell.
	const selectAll = useCallback(
		(): boolean => selectColumns(0, rangeCols() - 1),
		[selectColumns, rangeCols],
	)

	// With the range on, Ctrl/Cmd+A selects each data cell, and the grid takes the
	// key. With the range off, or with no data cell, the key stays the
	// browser's. Returns whether the key is the select-all key.
	const onSelectAllKey = useCallback(
		(event: KeyboardEvent<HTMLTableElement>): boolean => {
			if (!isSelectAllKey(event)) return false

			if (selectAll()) event.preventDefault()

			return true
		},
		[selectAll],
	)

	// Extends the range to a data cell, as Shift with a click or a drag does. The
	// pointer is on the cell, so the cell is in the window.
	const extendTo = useCallback(
		(coord: Coord) => {
			const row = toCursorRow(coord.row)

			if (row === -1 || !range) return

			moveToCursor({ row, col: coord.col }, true, true)
		},
		[toCursorRow, moveToCursor, range],
	)

	// The coordinates at the end of an element id that `tail` matches, when this
	// grid gave the id. A nested grid gives ids of the same shape.
	const readCellCoord = useCallback(
		(id: string, tail: RegExp): Coord | null => {
			const match = tail.exec(id)

			if (!match) return null

			const coord = { row: Number(match[1]), col: Number(match[2]) }

			return cellId(coord.row, coord.col) === id ? coord : null
		},
		[cellId],
	)

	const parseCellCoord = useCallback(
		(id: string): Coord | null => readCellCoord(id, CELL_ID_TAIL),
		[readCellCoord],
	)

	const [press] = useState(createPressOwner)

	const startDrag = useGridRangeDrag({
		onCell: extendTo,
		parseCellCoord,
		scrollContainerRef,
		press,
	})

	// Shows the range between two data cells, the first as its anchor and the
	// second as the cursor, as the drag of the fill handle grows it. The pointer
	// is on the second cell, so the cell is in the window.
	const showRange = useCallback(
		(from: Coord, to: Coord) => {
			const anchorRow = toCursorRow(from.row)

			const row = toCursorRow(to.row)

			if (anchorRow === -1 || row === -1 || !range) return

			setAnchor((held) =>
				held?.row === anchorRow && held.col === from.col ? held : { row: anchorRow, col: from.col },
			)

			setActive((prev) => (prev?.row === row && prev.col === to.col ? prev : { row, col: to.col }))
		},
		[toCursorRow, range, setActive, setAnchor],
	)

	// Makes the range between two data cells, as `selectAll` does. The move that
	// extends holds the anchor that is set first.
	const selectRange = useCallback(
		(from: Coord, to: Coord): boolean => {
			const anchorRow = toCursorRow(from.row)

			const row = toCursorRow(to.row)

			if (!range || anchorRow === -1 || row === -1) return false

			setAnchor({ row: anchorRow, col: from.col })

			moveToCursor({ row, col: to.col }, true)

			return true
		},
		[toCursorRow, range, setAnchor, moveToCursor],
	)

	const endRange = useCallback(() => setAnchor(null), [setAnchor])

	// Whether the cell at a data row and a column is inside the range.
	const inRangeAt = useCallback(
		(row: number, col: number) => {
			const corners = readCorners()

			if (corners === null) return false

			const rect = rangeRect(corners.from, corners.to)

			const place = orderRef.current ? (orderIndexRef.current.cursorByRow.get(row) ?? -1) : row

			return place !== -1 && inRangeRect(rect, place, col)
		},
		[readCorners],
	)

	// A press on a data cell. Without the range, it only seats the cursor. With
	// it, the grid owns the press, so the browser starts no text selection.
	const seat = useCallback(
		(coord: Coord, event: MouseEvent<HTMLElement>) => {
			if (press.held()) return

			if (!range) {
				moveTo(coord)

				return
			}

			// A press of another button, such as the one that opens the context
			// menu, keeps a range that holds the cell, so the menu can act on it.
			if (!isPrimaryPress(event) && inRangeAt(coord.row, coord.col)) return

			// Focusable content, such as an editor, owns its press: the press
			// focuses it, and places the caret. Thus the press only seats the
			// cursor, and starts no range.
			if (fromInteractiveContent(event.target)) {
				moveTo(coord)

				return
			}

			event.preventDefault()

			if (event.shiftKey) {
				extendTo(coord)

				return
			}

			moveTo(coord)

			startDrag(event)
		},
		[range, press, moveTo, extendTo, startDrag, inRangeAt],
	)

	const readRange = useCallback((): GridRangeCells | null => {
		const corners = readCorners()

		return corners ? rangeCells(corners.from, corners.to, toDataRow) : null
	}, [readCorners, toDataRow])

	// Records the key of each row the cursor seats on, against the order it was
	// seated in. A later order looks the row up by that key. A new order counts
	// too: a reseat that clamps to the same place keeps the coord, but the row
	// at that place is another one.
	useLayoutEffect(() => {
		const entry = active && !chromeRow(active.row) ? view.order?.[active.row] : undefined

		activeKeyRef.current = entry
			? { key: entry.key, parent: entry.kind === 'group' ? undefined : entry.parent }
			: null
	}, [active, view.order])

	// The store's actions. A stop row seats the cursor from an event, and a body
	// publishes its order from a layout effect, never during render.
	const seatStop = useStableEvent((key: string) => {
		const row = orderRef.current?.findIndex((entry) => entry.key === key) ?? -1

		if (row !== -1) moveToCursor({ row, col: readActive()?.col ?? 0 })
	})

	// A press on a header cell seats the cursor there. The header is always in
	// view, so the move scrolls nothing. While a drag holds the press owner, a
	// press does not seat the cursor.
	const seatHeader = useStableEvent((col: number) => {
		if (press.held()) return

		moveToCursor({ row: HEADER_ROW_INDEX, col }, false, true)
	})

	const publish = useStableEvent((order: readonly GridCursorRow[] | null) => {
		if (order === orderRef.current) return

		orderRef.current = order

		orderIndexRef.current = indexOrder(order, rowIndexMapRef.current)

		setView({ order, rowIndexMap: rowIndexMapRef.current })

		// A new order moves the places under the range.
		setAnchor(null)

		const seated = activeKeyRef.current

		setActive((prev) => reseat(prev, order, seated))
	})

	// Built once. The cells call `active` and `isStopActive` in their render,
	// through `useSyncExternalStore`, so those two stay plain methods. They read
	// the order when a cell calls them.
	const [store] = useState<GridNavStore>(() => ({
		enabled: true,
		subscribe: activeCursor.subscribe,
		isActive: (row, col) => {
			const current = readActive()

			if (current === null || current.col !== col) return false

			const data = toDataRow(current.row)

			return data !== -1 && data === row
		},
		isInRange: inRangeAt,
		fillHandle: null,
		isStopActive: (key) => {
			const current = readActive()

			return current !== null && stopAt(current.row)?.key === key
		},
		activeKey: () => {
			const current = readActive()

			if (current === null || chromeRow(current.row)) return null

			const order = orderRef.current

			return order ? (order[current.row]?.key ?? null) : current.row
		},
		stopId,
		seatStop,
		cellId,
		seatHeader,
		claimReveal: activeCursor.claimReveal,
		publish,
	}))

	// The row keys and the data column ids that the cursor last saw.
	const layoutRef = useRef<CursorLayout | null>(null)

	// The cell that the cursor left when it last unseated, and the layout of
	// that moment. The next entry seats the cursor there again (APG grid).
	const leftRef = useRef<{
		coord: Coord
		layout: CursorLayout | null
		seated: { key: string; parent: string | undefined } | null
	} | null>(null)

	// Unseats the cursor, and keeps the cell that it leaves, with the key of its
	// row in a published order.
	const unseat = useCallback(() => {
		const from = readActive()

		if (from) {
			leftRef.current = { coord: from, layout: layoutRef.current, seated: activeKeyRef.current }
		}

		setActive(null)
	}, [readActive, setActive])

	// The cell that the cursor left, followed into the layout of now and clamped
	// to its bounds, as `reconcile` follows a seated cursor. In a published
	// order, its row is found again by key, as `publish` reseats a seated
	// cursor (see `reseat`). It is `null` while the cursor is seated, when it
	// has not unseated, and when the grid has no cell now.
	const resumeCoord = useCallback((): Coord | null => {
		const left = leftRef.current

		if (!left || readActive()) return null

		const now = layoutRef.current

		const order = orderRef.current

		const followed =
			left.layout && now && layoutMoved(left.layout, now)
				? followCell(left.coord, left.layout, now, order === null)
				: left.coord

		const coord = order === null ? followed : (reseat(followed, order, left.seated) ?? followed)

		return clampCoord(coord, coord, {
			rows: count(),
			cols: colCountRef.current,
			slot: newRowRef.current,
		})
	}, [readActive, count, colCountRef, newRowRef])

	// Follows the active cell into a new layout of the grid, and clamps it to the
	// new bounds. A sort, a filter, a page, or a column change can move the cell.
	// The cursor finds its column again by the column id. A flat body finds its
	// row again by the row key. A body that publishes an order finds its row in
	// `publish`. When the row or the column is gone, the cursor keeps its index,
	// and the clamp gives the nearest cell. The cursor never dangles past the
	// rendered grid, and it clears when the grid empties. A layout with the same
	// cells costs one pass over the keys, and it commits no render. With no
	// cursor and no range, the call compares no keys and writes no state, so
	// React does not render again to find the same `null`.
	const reconcile = useCallback(
		(rowKeys: readonly unknown[], columnIds: readonly unknown[], slot: GridNewRowPosition) => {
			const seen = layoutRef.current

			const next = { rows: rowKeys, cols: columnIds }

			layoutRef.current = next

			const from = readActive()

			// With no cursor and no range, no cell follows the layout, so the call
			// compares no keys. A refresh of many rows skips that pass.
			if (from === null && !activeHeld() && !anchorHeld()) return

			const moved = seen !== null && layoutMoved(seen, next)

			// The cells under the range moved, so its rectangle names other cells now.
			if (moved && anchorHeld()) setAnchor(null)

			const followed =
				moved && from ? followCell(from, seen, next, orderRef.current === null) : from

			// Bring a row that moved into the virtualized window, as a move does.
			if (followed && from && followed.row !== from.row && followed.row !== NEW_ROW_INDEX) {
				scrollRowIntoViewRef.current?.(followed.row)
			}

			if (!activeHeld()) return

			setActive((prev) => {
				if (prev === null) return null

				// A `publish` in this commit can queue a reseat first. The reseat
				// found its row, so the cursor only clamps here.
				const base = prev === from && followed ? followed : prev

				// A published order holds its own bounds; `rowKeys` counts data rows.
				const rows = orderRef.current ? orderRef.current.length : rowKeys.length

				return clampCoord(base, prev, { rows, cols: columnIds.length, slot })
			})
		},
		[readActive, scrollRowIntoViewRef, activeHeld, anchorHeld, setActive, setAnchor],
	)

	// Activates the cell then the row under the cursor through the grid's
	// click bridges: the same cell-first order a pointer click fires in.
	const activateRow = useCallback(
		(event: KeyboardEvent<HTMLTableElement>, coord: Coord) => {
			const row = rowsRef.current[coord.row]

			if ((!hasRowActivate && !hasCellActivate) || row === undefined) return

			event.preventDefault()

			cellActivate(coord.row, coord.col, event)

			rowActivate(row, event)
		},
		[rowsRef, hasRowActivate, hasCellActivate, cellActivate, rowActivate],
	)

	// Space toggles the active row's selection in a selectable grid (APG grid) and
	// never scrolls the grid's own tab stop; Enter (and Space when the grid has no
	// selection) activates a clickable cell/row instead.
	const activateOrSelectRow = useCallback(
		(event: KeyboardEvent<HTMLTableElement>, coord: Coord) => {
			if (event.key === ' ') {
				event.preventDefault()

				if (selectableRef.current) {
					toggleActive(coord.row, event.shiftKey)

					return
				}
			}

			activateRow(event, coord)
		},
		[activateRow, selectableRef, toggleActive],
	)

	// The keys of a one-stop row at `base` (see `stopAction`). The cursor's arrows
	// and page keys still move off each kind. Returns whether it took the key.
	// With no cursor drawn (`unseated`), the key first seats the cursor on `base`,
	// so the reader sees the row that the key changes.
	const onStopKey = useCallback(
		(
			event: KeyboardEvent<HTMLTableElement>,
			key: string,
			base: Coord,
			unseated: boolean,
		): boolean => {
			const entry = stopAt(base.row)

			const action = entry ? stopAction(key, entry) : null

			if (!entry || action === null) return false

			event.preventDefault()

			if (unseated) moveToCursor(base)

			if (action === 'toggle' && entry.kind === 'group') entry.toggle()
			else if (action === 'descend') moveToCursor({ row: base.row + 1, col: base.col })
			else if (action === 'enter') focusFirstControl(document.getElementById(stopId(entry.key)))

			return true
		},
		[moveToCursor, stopAt, stopId],
	)

	// Enter and F2 move focus into the active cell, to its first control. Escape
	// from a control gives focus back to the grid (see `escapeFromCell`). On a
	// header cell, Enter presses its sort control instead, when the column
	// sorts. Shift+Enter there adds the column to the sort, as a Shift-click
	// does. A cell that opens an editor keeps both keys for the editing layer,
	// and a cell with no control keeps Enter for its activation. Returns whether
	// it took the key.
	const onEntryKey = useCallback(
		(event: KeyboardEvent<HTMLTableElement>, active: Coord): boolean => {
			const header = active.row === HEADER_ROW_INDEX

			const sortKey = header && event.key === 'Enter' && !hasBrowserModifier(event)

			if (!sortKey && !isEntryKey(event)) return false

			const row = toDataRow(active.row)

			if (!header && editsAt(row, active.col)) return false

			const cell = document.getElementById(cellId(row, active.col))

			const sort = sortKey ? cell?.querySelector<HTMLElement>(SORT_CONTROL) : null

			// The click carries Shift, so that the sort control adds the column.
			sort?.dispatchEvent(
				new MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: event.shiftKey }),
			)

			// Shift+Enter on a header with no sort control does not enter the cell.
			const took = sort ? true : !event.shiftKey && focusFirstControl(cell)

			if (took) event.preventDefault()

			return took
		},
		[toDataRow, cellId, editsAt],
	)

	// A header that drags by its whole cell tells the reader to press Space to
	// pick it up. Its drag keys listen on the cell, so Space moves focus there,
	// and the next Space lifts the column. Returns whether it took the key.
	const onHeaderSpace = useCallback(
		(event: KeyboardEvent<HTMLTableElement>, active: Coord): boolean => {
			if (event.key !== ' ' || active.row !== HEADER_ROW_INDEX) return false

			const took = focusOwnCell(document.getElementById(cellId(HEADER_ROW_INDEX, active.col)))

			if (took) event.preventDefault()

			return took
		},
		[cellId],
	)

	// The keys of the active cell. Enter and F2 first move focus into the cell
	// (see `onEntryKey`), and so does Space on a header that drags by its cell
	// (see `onHeaderSpace`). Else Enter and Space act on the cell, and Escape
	// unseats the cursor. A header cell has no row to act on.
	const onCellKey = useCallback(
		(event: KeyboardEvent<HTMLTableElement>, base: Coord) => {
			if (onEntryKey(event, base) || onHeaderSpace(event, base)) return

			const cellKey = isActivationKey(event.key)

			if (cellKey && base.row !== HEADER_ROW_INDEX) {
				activateOrSelectRow(event, { row: toDataRow(base.row), col: base.col })
			} else if (event.key === 'Escape' && readActive()) {
				event.preventDefault()

				// The first Escape ends the range, and the next one clears the cursor.
				if (activeCursor.getAnchor()) setAnchor(null)
				else unseat()
			}
		},
		[
			onEntryKey,
			onHeaderSpace,
			activateOrSelectRow,
			toDataRow,
			readActive,
			activeCursor,
			unseat,
			setAnchor,
		],
	)

	// Moves the cursor from `base` by a movement key. A key that names no cell,
	// such as Enter or Escape, goes to the active cell (see `onCellKey`).
	const onMoveKey = useCallback(
		(
			event: KeyboardEvent<HTMLTableElement>,
			key: string,
			base: Coord,
			order: { count: number; slot: GridNewRowPosition; colCount: number },
		) => {
			// `event.currentTarget` is the `<table>`; the page step is viewport-relative
			// (a no-op layout read for non-page keys, see `resolvePageStep`).
			const target = keyTarget(
				key,
				base,
				order,
				event.metaKey || event.ctrlKey,
				resolvePageStep(event.key, scrollContainerRef.current, event.currentTarget),
			)

			if (!target) {
				onCellKey(event, base)

				return
			}

			event.preventDefault()

			// Shift with a movement key extends the range, when the range is on.
			moveToCursor(target, event.shiftKey)
		},
		[moveToCursor, onCellKey, scrollContainerRef],
	)

	const onKeyDown = useCallback(
		(event: KeyboardEvent<HTMLTableElement>) => {
			// Only keys landing on the `<table>` tab stop drive the cursor; a keystroke
			// bubbling up from a focusable descendant (an inline editor, a link) belongs
			// to that control: hijacking it freezes the caret and jumps the cursor.
			// One exception: Escape from a control in one of this grid's cells.
			if (event.target !== event.currentTarget) {
				escapeFromCell(event)

				return
			}

			const order = {
				count: count(),
				slot: newRowRef.current,
				colCount: colCountRef.current,
			}

			// A browser shortcut keeps its key: history on Alt or Cmd with an arrow, a
			// tab switch on Ctrl with a page key.
			if (browserOwnsKey(event)) return

			// A grid with no cell takes no key. The cursor seeds at the first cell when
			// a key arrives before focus has.
			const first = seedCoord(order)

			if (!first) return

			const active = readActive()

			// With no cursor drawn, as after Escape, only a movement key acts: it seats
			// the cursor. Enter or Space on a cell the reader cannot see does nothing.
			if (!active && !MOVEMENT_KEYS.has(event.key)) return

			// A cursor that left a cell seats there again. The key does not move it,
			// so the reader sees the same cell. With no such cell, the key seeds the
			// first cell and moves from it.
			const resume = resumeCoord()

			const base = active ?? resume ?? first

			// In a right-to-left grid, the columns run from right to left. ArrowLeft
			// then moves to the next column (WAI-ARIA APG grid pattern), and the group
			// keys mirror in the same way.
			const key = logicalArrowKey(event.key, event.currentTarget)

			if (onStopKey(event, key, base, !active)) return

			if (!resume) {
				onMoveKey(event, key, base, order)

				return
			}

			event.preventDefault()

			moveToCursor(resume)
		},
		[moveToCursor, onMoveKey, count, colCountRef, newRowRef, onStopKey, readActive, resumeCoord],
	)

	// Set by a pointer press in the table, and read by the focus that the press
	// gives. A press seats the cursor where it lands (see `seat`), so the focus of
	// a press on the header chrome seeds no cursor and scrolls nothing.
	const pressedRef = useRef(false)

	const onPointerDown = useCallback(() => {
		pressedRef.current = true
	}, [])

	// The cursor follows focus into a control of one of the grid's cells, so it
	// is always on the cell that holds focus. Escape from the control then gives
	// focus back to that cell. The control is in view, so the move scrolls nothing.
	const followFocus = useCallback(
		(target: EventTarget, table: HTMLTableElement) => {
			const cell = target instanceof Element ? ownerCell(target, table) : null

			if (!cell) return

			const stop = orderRef.current?.find((entry) => stopId(entry.key) === cell.id)

			if (stop) {
				if (!store.isStopActive(stop.key)) seatStop(stop.key)

				return
			}

			const current = readActive()

			const coord = readCellCoord(cell.id, ANY_CELL_ID_TAIL)

			const next = coord ? { row: toCursorRow(coord.row), col: coord.col } : null

			if (next && next.row !== -1 && !sameCoord(current, next)) moveToCursor(next, false, true)
		},
		[stopId, store, seatStop, readCellCoord, toCursorRow, readActive, moveToCursor],
	)

	const onFocus = useCallback(
		(event: FocusEvent<HTMLTableElement>) => {
			const pressed = pressedRef.current

			pressedRef.current = false

			if (event.target !== event.currentTarget) {
				followFocus(event.target, event.currentTarget)

				return
			}

			// Seed only when the table itself takes focus from the keyboard, and the
			// cursor is unseated. The first arrow key seeds the cursor after a press.
			if (pressed || readActive()) return

			const from = event.relatedTarget

			if (from instanceof Node && event.currentTarget.contains(from)) return

			// Focus returning from a transient floating overlay (e.g. a context menu
			// portaled after the table) is not a Tab-into the grid; leave the cursor
			// unseated rather than seeding the last cell behind the dismissed menu.
			if (closestFloatingPortal(from)) return

			// An entry from either side lands on the cell that the cursor left, else on
			// the first cell. A Shift+Tab entry thus does not scroll a windowed grid to
			// its end, where an infinite scroll can start a load.
			const seed =
				resumeCoord() ??
				seedCoord({ count: count(), slot: newRowRef.current, colCount: colCountRef.current })

			// Through `moveToCursor`, so a windowed body brings the row in first and
			// `aria-activedescendant` names a cell that is mounted.
			if (seed) moveToCursor(seed)
		},
		[count, colCountRef, newRowRef, readActive, moveToCursor, followFocus, resumeCoord],
	)

	const onBlur = useCallback(
		(event: FocusEvent<HTMLTableElement>) => {
			pressedRef.current = false

			const next = event.relatedTarget

			// Keep the cursor while focus moves to focusable cell content inside the grid;
			// drop it only when focus leaves the table entirely.
			if (next instanceof Node && event.currentTarget.contains(next)) return

			// Keep it seated, too, while focus is in a floating overlay opened from the
			// grid (e.g. its context menu), so the active cell is restored on close.
			// This mirrors the `onFocus` portal guard that declines to re-seed on
			// return.
			if (closestFloatingPortal(next)) return

			// Keep it seated, too, while the whole window loses focus (a switch of the
			// window or the tab), so the reader comes back to the same cell.
			if (next === null && !document.hasFocus()) return

			unseat()

			setAnchor(null)
		},
		[unseat, setAnchor],
	)

	// The grid writes the row map during its render, after this hook. Under a
	// published order, a new map reaches the view here, and the render that
	// follows reads it before paint. The map of data rows to cursor rows follows
	// it, because a row that joins a closed group moves every later data index
	// while the order stays equal. The update reads the view it replaces: a
	// `publish` in this commit already queued the newer order.
	useLayoutEffect(() => {
		const order = orderRef.current

		const rowIndexMap = rowIndexMapRef.current

		if (order === null || view.rowIndexMap === rowIndexMap) return

		orderIndexRef.current = indexOrder(order, rowIndexMap)

		setView((prev) =>
			prev.rowIndexMap === rowIndexMap ? prev : { order: prev.order, rowIndexMap },
		)
	})

	const activeStop = active ? stopIn(view.order, active.row) : undefined

	const activeCellId =
		active && !activeStop ? cellId(dataRowIn(view, active.row), active.col) : undefined

	const activeDescendant = activeStop ? stopId(activeStop.key) : activeCellId

	// The public cursor speaks data row indexes. On a one-stop row or the header row it
	// names no cell.
	const publicActive = useMemo<Coord | null>(() => {
		if (!active || activeStop || active.row === HEADER_ROW_INDEX) return null

		const row = dataRowIn(view, active.row)

		return row === active.row ? active : { row, col: active.col }
	}, [active, activeStop, view])

	// With the range on, Ctrl+Space selects the column of the cursor (APG grid).
	// With the range off, the key toggles the row, as Space does. Returns
	// whether it took the key.
	const onSelectColumnKey = useCallback(
		(event: KeyboardEvent<HTMLTableElement>): boolean => {
			// Ctrl alone takes the key. A chord with Meta, Alt, or Shift is not this key.
			const ctrlAlone = event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey

			if (event.key !== ' ' || !ctrlAlone) return false

			const active = readActive()

			if (!active || !selectColumns(active.col, active.col)) return false

			event.preventDefault()

			return true
		},
		[readActive, selectColumns],
	)

	// The select-all and select-column keys go ahead of the cursor keys, on the
	// tab stop alone.
	const onTableKeyDown = useCallback(
		(event: KeyboardEvent<HTMLTableElement>) => {
			if (event.target === event.currentTarget) {
				if (onSelectAllKey(event) || onSelectColumnKey(event)) return
			}

			onKeyDown(event)
		},
		[onSelectAllKey, onSelectColumnKey, onKeyDown],
	)

	const navTableProps: GridNavTableProps | undefined = enabled
		? {
				tabIndex: 0,
				'aria-activedescendant': activeDescendant,
				onKeyDown: onTableKeyDown,
				onFocus,
				onBlur,
				onPointerDown,
			}
		: undefined

	return {
		active: enabled ? publicActive : null,
		store: enabled ? store : INERT_STORE,
		cellId,
		moveTo,
		clear,
		rowStep,
		rowDistance,
		reconcile,
		seat,
		press,
		parseCellCoord,
		rangeAnchor: enabled ? anchor : null,
		rangeFocus: enabled ? active : null,
		readRange,
		order: view.order,
		toCursorRow,
		rangeCols,
		showRange,
		selectRange,
		endRange,
		navTableProps,
	}
}

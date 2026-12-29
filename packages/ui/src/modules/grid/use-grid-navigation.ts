'use client'

import type { FocusEvent, KeyboardEvent, MouseEvent, RefObject, SetStateAction } from 'react'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { useIdScope } from '../../hooks/use-id-scope'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { clamp } from '../../utilities/clamp'
import { createEmitter } from '../../utilities/emitter'
import { isComposing } from '../../utilities/is-composing'
import { isActivationKey, isPageKey, pageRows } from '../../utilities/keyboard-navigation'
import { lastInputIsPointer } from '../../utilities/last-input'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { noopSubscribe } from '../../utilities/noop'
import type { PressOwner } from '../../utilities/primary-press'
import { createPressOwner, isPrimaryPress } from '../../utilities/primary-press'
import type { GridNavStore } from './context'
import {
	SORT_CONTROL,
	focusFirstControl,
	focusOwnCell,
	inSurfaceOver,
	ownerCell,
} from './engine/grid-cell-controls'
import { NAV_PAGE_STEP } from './engine/grid-constants'
import type { CursorLayout } from './engine/grid-cursor/follow'
import { followCell, followInto, layoutMoved, reseat } from './engine/grid-cursor/follow'
import {
	MOVEMENT_KEYS,
	browserOwnsKey,
	isEntryKey,
	isSelectAllKey,
	keyTarget,
	stopAction,
} from './engine/grid-cursor/keys'
import type { CursorView, GridCursorRow, OrderIndex, SeatedRow } from './engine/grid-cursor/order'
import {
	dataRowIn,
	indexOrder,
	rowAtPlace,
	rowPlace,
	seatedRow,
	shownRowCount,
	stopIn,
} from './engine/grid-cursor/order'
import type { Coord, CursorBounds, GridNewRowPosition } from './engine/grid-cursor/position'
import {
	ANY_CELL_ID_TAIL,
	CELL_ID_TAIL,
	HEADER_ROW_INDEX,
	NEW_ROW_INDEX,
	chromeRow,
	clampCoord,
	clampRow,
	extendRow,
	sameCoord,
	seedCoord,
} from './engine/grid-cursor/position'
import type { GridRangeCells, GridRowDistance, GridRowStep } from './engine/grid-range/range'
import { inRangeRect, rangeCells, rangeRect } from './engine/grid-range/range'
import type { GridCellActivate, GridRowActivate } from './engine/grid-row/bridges'
import { fromInteractiveContent } from './engine/grid-row/cell'
import { useGridRangeDrag } from './use-grid-range-drag'

/**
 * Scrolls a row into the rendered window. `row` is the item key, or the data
 * index in a flat body. With `start`, the row goes to the top edge, under the
 * sticky header. The default `auto` moves as little as it can. @internal
 */
export type GridScrollRowIntoView = (row: string | number, align?: 'auto' | 'start') => void

/** What names a cursor row to the {@link GridScrollRowIntoView}: its item key, or its data index in a flat body. */
function findTarget(order: readonly GridCursorRow[] | null, row: number): string | number {
	return order?.[row]?.key ?? row
}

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
	isShown: () => false,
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
	onPointerDownCapture: () => void
}

/**
 * The number of rows a PageUp/PageDown jumps: a viewport-page of rows. The count
 * is measured from the grid's scroll container height and a rendered row's
 * height, with one row of overlap kept for context ({@link pageRows}). A tall grid therefore pages
 * by what's visible rather than a fixed count. Returns {@link NAV_PAGE_STEP}
 * for any non-page key (no layout read). The same constant is the fallback when
 * there is no scroll container (a fully-visible grid) or the rows can't be
 * measured (jsdom). The row is a row of this table, and not a row of a grid in
 * a detail panel, which can have a different height.
 *
 * @internal
 */
function resolvePageStep(key: string, container: HTMLElement | null, table: HTMLElement): number {
	if (!isPageKey(key)) return NAV_PAGE_STEP

	const viewport = container?.clientHeight ?? 0

	const rowHeight =
		table.querySelector<HTMLElement>(':scope > tbody > tr[data-grid-row]')?.offsetHeight ?? 0

	return pageRows(viewport, rowHeight, NAV_PAGE_STEP)
}

/**
 * Gives focus back to the grid on an Escape from a control in one of its
 * cells, a detail panel included. The cursor stays on that cell. An Escape
 * that the control took stays with it. So does an Escape that an input method
 * composes, or one with Ctrl, Meta, or Alt. @internal
 */
function escapeFromCell(event: KeyboardEvent<HTMLTableElement>): void {
	if (event.key !== 'Escape' || event.defaultPrevented) return

	if (isComposing(event) || hasBrowserModifier(event)) return

	if (!(event.target instanceof Element) || !ownerCell(event.target, event.currentTarget)) return

	event.preventDefault()

	focusFromInput(event.currentTarget, { preventScroll: true })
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

/** The keys that only modify another key or a press, such as the Shift of a Shift+click. */
const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Meta', 'Alt', 'AltGraph', 'CapsLock'])

/**
 * The active cell of the cursor as an external store. The cells subscribe to
 * it, each to its own flag, and the event handlers read it. The hook writes it
 * in a layout effect, so every reader after a commit sees the value of that
 * commit.
 *
 * The store also holds whether the cursor shows its ring, as the browser
 * holds `:focus-visible`. A change of the active cell shows the ring after a
 * key, and hides it after a press of a pointer. A key on the tab stop of the
 * grid shows the ring, and a press in the grid hides it. Thus a press, such as
 * a tap on a cell or a click on the sort control of a header, seats the cursor
 * with no ring. @internal
 */
function createActiveCursor() {
	let active: Coord | null = null

	let shown = false

	// The anchor of the cell range, a place in the cursor's order, or `null`
	// for no range.
	let anchor: Coord | null = null

	// The count of the changes of the active cell, and the change that a cell
	// last scrolled into view.
	let changed = 0

	let revealed = 0

	// The cell of the last move that needs no scroll, until the store takes it.
	let settled: Coord | null = null

	const changes = createEmitter()

	return {
		get: (): Coord | null => active,
		getAnchor: (): Coord | null => anchor,
		set: (next: Coord | null, nextAnchor: Coord | null) => {
			if (next?.row !== active?.row || next?.col !== active?.col) {
				changed++

				shown = !lastInputIsPointer()

				if (next && sameCoord(settled, next)) revealed = changed

				settled = null
			}

			active = next

			anchor = nextAnchor

			changes.emit()
		},
		isShown: (): boolean => shown,
		/** Shows the ring of the cursor, or hides it. */
		show: (next: boolean) => {
			if (next === shown) return

			shown = next

			changes.emit()
		},
		/** Names the cell of the next change that needs no scroll, or `null` for none. */
		settle: (next: Coord | null) => {
			settled = next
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
 * The cell on screen that a move to `coord` goes to, or `null` when its row is
 * hidden. A hidden column gives the next shown column in the direction of the
 * move, else the nearest one on the other side. A grid with no column has no
 * cell. `hidden` tells which columns the
 * phone layout hides. It is `null` while the grid shows its table, which hides none.
 *
 * @internal
 */
function shownCoord(
	hidden: ((col: number) => boolean) | null,
	coord: Coord,
	from: Coord | null,
	colCount: number,
): Coord | null {
	if (colCount === 0) return null

	if (!hidden) return coord

	if (coord.row === HEADER_ROW_INDEX) return null

	const start = clamp(coord.col, 0, colCount - 1)

	const step = from && coord.col < from.col ? -1 : 1

	for (const direction of [step, -step]) {
		for (let col = start; col >= 0 && col < colCount; col += direction) {
			if (!hidden(col)) return { row: coord.row, col }
		}
	}

	return null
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
 * reseats the cursor on the same row by its key, then on its nearest ancestor
 * row in the order, then at the same place clamped to the order, and clears
 * it when the order is empty.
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
	hiddenCols,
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
	 * when unwindowed. A body with a published order receives the item key of the row,
	 * and a flat body its data index.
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
	/**
	 * Which columns the phone layout hides, or `null` while the grid shows its
	 * table. Read at event time, so it must be stable.
	 */
	hiddenCols: () => ((col: number) => boolean) | null
}): {
	active: Coord | null
	store: GridNavStore
	cellId: (row: number, col: number) => string
	/**
	 * Moves the cursor to a data row and a column. The cell scrolls into view,
	 * unless it is `shown`: the reader points at it, as at a pressed control.
	 */
	moveTo: (coord: Coord, shown?: boolean) => void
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
	 * cursor, and keeps its default. The seat then does not scroll. The focus of
	 * the press can scroll a control that the edge of the region cuts.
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
	const activeKeyRef = useRef<SeatedRow | null>(null)

	// The row keys and the data column ids that the cursor last saw.
	const layoutRef = useRef<CursorLayout | null>(null)

	// The cell that the cursor last sat on, with the layout of that moment. An
	// entry with no cursor seats it there again (APG grid). `ordered` tells
	// whether `coord` is a place in a published order, and `rowKey` is the key
	// of its data row.
	const leftRef = useRef<{
		coord: Coord
		layout: CursorLayout
		seated: SeatedRow | null
		ordered: boolean
		rowKey: unknown
	} | null>(null)

	const count = useCallback(() => orderRef.current?.length ?? rowsRef.current.length, [rowsRef])

	/** The bounds of the cursor at call time. */
	const bounds = useCallback(
		(): CursorBounds => ({
			count: count(),
			slot: newRowRef.current,
			colCount: colCountRef.current,
		}),
		[count, newRowRef, colCountRef],
	)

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

	/** The index of the published order, or `null` for data rows only. */
	const shownIndex = useCallback(
		(): OrderIndex | null => (orderRef.current ? orderIndexRef.current : null),
		[],
	)

	const rowStep = useCallback<GridRowStep>(
		(row, steps) => {
			const index = shownIndex()

			const rowCount = rowsRef.current.length

			const place = rowPlace(index, rowCount, row)

			return place === -1 ? undefined : rowAtPlace(index, rowCount, place + steps)
		},
		[shownIndex, rowsRef],
	)

	const rowDistance = useCallback<GridRowDistance>(
		(from, to) => {
			const index = shownIndex()

			const rowCount = rowsRef.current.length

			const start = rowPlace(index, rowCount, from)

			const end = rowPlace(index, rowCount, to)

			return start === -1 || end === -1 ? 0 : end - start
		},
		[shownIndex, rowsRef],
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
	// range does not enter the header row or the new-row slot, which hold no
	// cell of a range. A move to a cell that the reader points at (`shown`)
	// scrolls nothing. A scroll there would fight the scroll of a drag at an
	// edge, or move a pressed control from under the pointer.
	const moveToCursor = useCallback(
		(coord: Coord, extend = false, shown = false) => {
			const { count: rows, slot, colCount } = bounds()

			const extending = extend && range

			const row = extending
				? extendRow(coord.row, readActive()?.row, rows, slot)
				: clampRow(coord.row, rows, slot)

			if (row === null) return

			// A move that extends the range stays in the columns that it can hold.
			const cols = extending ? Math.min(colCount, rangeCols()) : colCount

			// The phone layout hides the header row and some columns, so the cursor
			// goes to the next cell on screen in the direction of the move.
			const to = shownCoord(hiddenCols(), { row, col: coord.col }, readActive(), cols)

			if (!to) return

			if (extending) holdAnchor()
			else setAnchor(null)

			const col = clamp(to.col, 0, cols - 1)

			// Bring the target row into the virtualized window so its cell mounts
			// before `aria-activedescendant` points at it; a no-op when unwindowed.
			// The header row and the new-row slot sit outside the window, and are
			// always mounted.
			if (!chromeRow(row) && !shown) {
				scrollRowIntoViewRef.current?.(findTarget(orderRef.current, row))
			}

			activeCursor.settle(shown ? { row, col } : null)

			// A move that stays put, such as a held arrow at an edge, keeps the coord,
			// so it commits no render.
			setActive((prev) => (sameCoord(prev, { row, col }) ? prev : { row, col }))
		},
		[
			bounds,
			readActive,
			scrollRowIntoViewRef,
			holdAnchor,
			range,
			activeCursor,
			setActive,
			setAnchor,
			rangeCols,
			hiddenCols,
		],
	)

	// The public move takes a data row index, as every caller outside this hook
	// speaks it. A data row that a published order does not show is not moved to.
	const moveTo = useCallback(
		(coord: Coord, shown = false) => {
			const row = toCursorRow(coord.row)

			if (row === -1) return

			moveToCursor({ row, col: coord.col }, false, shown)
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
			const index = shownIndex()

			const rowCount = rowsRef.current.length

			const first = rowAtPlace(index, rowCount, 0)

			const last = rowAtPlace(index, rowCount, shownRowCount(index, rowCount) - 1)

			const colCount = Math.min(colCountRef.current, rangeCols())

			if (!range || first === undefined || last === undefined) return false

			if (left < 0 || right >= colCount || left > right) return false

			setAnchor({ row: toCursorRow(first), col: left })

			// The move that extends holds the anchor that is set above.
			moveToCursor({ row: toCursorRow(last), col: right }, true)

			return true
		},
		[range, rowsRef, shownIndex, colCountRef, setAnchor, toCursorRow, moveToCursor, rangeCols],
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
	// is on the second cell, so the cell is in the window. The cursor scrolls
	// nothing, as in the drag of a range (see `moveToCursor`).
	const showRange = useCallback(
		(from: Coord, to: Coord) => {
			const anchorRow = toCursorRow(from.row)

			const row = toCursorRow(to.row)

			if (anchorRow === -1 || row === -1 || !range) return

			const corner = { row: anchorRow, col: from.col }

			const cursor = { row, col: to.col }

			setAnchor((held) => (sameCoord(held, corner) ? held : corner))

			activeCursor.settle(cursor)

			setActive((prev) => (sameCoord(prev, cursor) ? prev : cursor))
		},
		[toCursorRow, range, activeCursor, setActive, setAnchor],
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

			const place = toCursorRow(row)

			return place !== -1 && inRangeRect(rect, place, col)
		},
		[readCorners, toCursorRow],
	)

	// A press on a data cell. Without the range, it only seats the cursor. With
	// it, the grid owns the press, so the browser starts no text selection.
	const seat = useCallback(
		(coord: Coord, event: MouseEvent<HTMLElement>) => {
			if (press.held()) return

			// Focusable content, such as an editor or a button, owns its press. The
			// press focuses it, places the caret, and clicks it. Thus the press only
			// seats the cursor, starts no range, and moves no control by a scroll.
			const control = fromInteractiveContent(event.target)

			if (!range) {
				moveTo(coord, control)

				return
			}

			// A press of another button, such as the one that opens the context
			// menu, keeps a range that holds the cell, so the menu can act on it.
			if (!isPrimaryPress(event) && inRangeAt(coord.row, coord.col)) return

			if (control) {
				moveTo(coord, true)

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
	// at that place is another one. The next entry reads the cell from `leftRef`.
	useLayoutEffect(() => {
		const seated = seatedRow(view.order, active)

		activeKeyRef.current = seated

		const layout = layoutRef.current

		if (!active || !layout) return

		leftRef.current = {
			coord: active,
			layout,
			seated,
			ordered: view.order !== null,
			rowKey: layout.rows[dataRowIn(view, active.row)],
		}
	}, [active, view])

	// The store's actions. A stop row seats the cursor from an event, and a body
	// publishes its order from a layout effect, never during render. The event is
	// a press on the row or a focus in it, so the move scrolls nothing.
	const seatStop = useStableEvent((key: string) => {
		const row = orderRef.current?.findIndex((entry) => entry.key === key) ?? -1

		if (row !== -1) moveToCursor({ row, col: readActive()?.col ?? 0 }, false, true)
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

		// The place of the cursor counts data rows while no order holds, and the
		// layout then names its row. An order names its row as the cursor seats.
		// Read now, because the layout changes before the move below runs.
		const held = readActive()

		const rowKey =
			orderRef.current === null
				? held && layoutRef.current?.rows[held.row]
				: leftRef.current?.rowKey

		orderRef.current = order

		orderIndexRef.current = indexOrder(order, rowIndexMapRef.current)

		setView({ order, rowIndexMap: rowIndexMapRef.current })

		// A new order moves the places under the range.
		setAnchor(null)

		const seated = activeKeyRef.current

		setActive((prev) => reseat(prev, order, seated, rowKey))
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
		isShown: activeCursor.isShown,
		claimReveal: activeCursor.claimReveal,
		publish,
	}))

	// The cell that the cursor left, followed into the layout of now and clamped
	// to its bounds, as `reconcile` follows a seated cursor. In a published
	// order, its row is found again by key, as `publish` reseats a seated
	// cursor (see `reseat`). When the body started or stopped an order since,
	// the place of the row counts other rows now, so the data row is found by
	// its key alone. It is `null` while the cursor is seated, and when it has
	// not been seated. It is also `null` when that data row is gone or not
	// shown, and when the grid has no cell now.
	const resumeCoord = useCallback((): Coord | null => {
		const left = leftRef.current

		const now = layoutRef.current

		if (!left || !now || readActive()) return null

		const order = orderRef.current

		const followed = followCell(left.coord, left.layout, now, order === null)

		if (left.ordered !== (order !== null) && !chromeRow(followed.row)) {
			const row = toCursorRow(now.rows.indexOf(left.rowKey))

			return row === -1 ? null : clampCoord({ row, col: followed.col }, followed, bounds())
		}

		const coord = order === null ? followed : (reseat(followed, order, left.seated) ?? followed)

		return clampCoord(coord, coord, bounds())
	}, [readActive, toCursorRow, bounds])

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
				// found its row, so the cursor takes only its new column here.
				const base = followInto(prev, from, followed)

				// A published order holds its own bounds; `rowKeys` counts data rows.
				const rows = orderRef.current ? orderRef.current.length : rowKeys.length

				return clampCoord(base, prev, { count: rows, slot, colCount: columnIds.length })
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
	// and the next Space lifts the column. On each other header, Space does
	// nothing, and it does not scroll the page. Returns whether it took the key.
	const onHeaderSpace = useCallback(
		(event: KeyboardEvent<HTMLTableElement>, active: Coord): boolean => {
			if (event.key !== ' ' || active.row !== HEADER_ROW_INDEX) return false

			event.preventDefault()

			focusOwnCell(document.getElementById(cellId(HEADER_ROW_INDEX, active.col)))

			return true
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

			if (isActivationKey(event.key) && base.row !== HEADER_ROW_INDEX) {
				activateOrSelectRow(event, { row: toDataRow(base.row), col: base.col })
			} else if (event.key === 'Escape' && !event.defaultPrevented && readActive()) {
				event.preventDefault()

				// The first Escape ends the range, and the next one clears the cursor.
				if (activeCursor.getAnchor()) setAnchor(null)
				else setActive(null)
			}
		},
		[
			onEntryKey,
			onHeaderSpace,
			activateOrSelectRow,
			toDataRow,
			readActive,
			activeCursor,
			setActive,
			setAnchor,
		],
	)

	// Moves the cursor from `base` by a movement key. A key that names no cell,
	// such as Enter or Escape, goes to the active cell (see `onCellKey`).
	const onMoveKey = useCallback(
		(event: KeyboardEvent<HTMLTableElement>, key: string, base: Coord, order: CursorBounds) => {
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

			const order = bounds()

			// A browser shortcut keeps its key: history on Alt or Cmd with an arrow, a
			// tab switch on Ctrl with a page key, a chord with Enter or Escape.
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
		[moveToCursor, onMoveKey, bounds, onStopKey, readActive, resumeCoord],
	)

	// Set by a pointer press in the table, and read by the focus that the press
	// gives. A press seats the cursor where it lands (see `seat`), so the focus of
	// a press on the header chrome seeds no cursor and scrolls nothing. A press
	// that gives no focus, such as a scroll with a finger, leaves the flag set.
	// Thus a focus after a later key does not read it.
	const pressedRef = useRef(false)

	const onPointerDown = useCallback(() => {
		pressedRef.current = true
	}, [])

	// A press hides the ring of the cursor (see `createActiveCursor`). It
	// listens in the capture phase, so a part that stops the press, such as the
	// resize handle of a column, still hides it.
	const onPointerDownCapture = useCallback(() => activeCursor.show(false), [activeCursor])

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
			const pressed = pressedRef.current && lastInputIsPointer()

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
			if (inSurfaceOver(from, event.currentTarget)) return

			// An entry from either side lands on the cell that the cursor left, else on
			// the first cell. A Shift+Tab entry thus does not scroll a windowed grid to
			// its end, where an infinite scroll can start a load.
			const seed = resumeCoord() ?? seedCoord(bounds())

			// Through `moveToCursor`, so a windowed body brings the row in first and
			// `aria-activedescendant` names a cell that is mounted.
			if (seed) moveToCursor(seed)
		},
		[bounds, readActive, moveToCursor, followFocus, resumeCoord],
	)

	const onBlur = useCallback(
		(event: FocusEvent<HTMLTableElement>) => {
			pressedRef.current = false

			const next = event.relatedTarget

			// Keep the cursor while focus moves to focusable cell content inside the grid;
			// drop it only when focus leaves the table entirely.
			if (next instanceof Node && event.currentTarget.contains(next)) return

			// Keep it seated, too, while focus is in a floating surface over the grid
			// (e.g. its context menu), so the active cell is restored on close.
			// This mirrors the `onFocus` portal guard that declines to re-seed on
			// return. `useGridTabStops` drops it when focus goes on to the page.
			if (inSurfaceOver(next, event.currentTarget)) return

			// Keep it seated, too, while the whole window loses focus (a switch of the
			// window or the tab), so the reader comes back to the same cell.
			if (next === null && !document.hasFocus()) return

			clear()
		},
		[clear],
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
			// A key in the table shows the ring of the cursor. A modifier alone,
			// such as the Shift of a Shift+click, and a chord of the browser, such
			// as Cmd+Tab, show no ring, as `:focus-visible` does not. A chord that
			// moves the cursor shows the ring through the move.
			if (!MODIFIER_KEYS.has(event.key) && !hasBrowserModifier(event)) {
				activeCursor.show(true)
			}

			if (event.target === event.currentTarget) {
				if (onSelectAllKey(event) || onSelectColumnKey(event)) return
			}

			onKeyDown(event)
		},
		[onSelectAllKey, onSelectColumnKey, onKeyDown, activeCursor],
	)

	const navTableProps: GridNavTableProps | undefined = enabled
		? {
				tabIndex: 0,
				'aria-activedescendant': activeDescendant,
				onKeyDown: onTableKeyDown,
				onFocus,
				onBlur,
				onPointerDown,
				onPointerDownCapture,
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

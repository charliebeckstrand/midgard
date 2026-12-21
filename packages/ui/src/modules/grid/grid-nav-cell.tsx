'use client'

import type { ComponentProps, MouseEvent, PointerEvent, ReactNode, RefObject } from 'react'
import { useCallback, useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useGridNavContext } from './context'
import { GRID_CELL, GRID_CELL_PROPS } from './engine/grid-cell-controls'
import { GRID_ROLE } from './engine/grid-constants'
import type { Coord } from './engine/grid-cursor/position'
import { fromInteractiveContent } from './engine/grid-row/cell'
import { clearStickyChrome, obscuringInsets, setScrollMargin } from './engine/grid-sticky-insets'
import type { GridColumn } from './types'
import type { GridTouchEntry } from './use-grid-touch-entry'

/**
 * Active-cell flag for one navigable cell. Subscribes to the cursor store, and
 * toggles `data-active` on its owning cell of the cursor (a `<td>`, or a
 * header `<th>`) when this cell becomes (or stops being) the active one. The
 * cell's `cellProps` are non-reactive, so the memoized row holds across cursor
 * moves. The styling
 * therefore rides this imperative attribute instead. A cell in the range of
 * the cursor carries `data-in-range` in the same way, and the active cell
 * carries `data-shown` while the cursor shows its ring (see
 * {@link GridNavStore.isShown}). The active cell also
 * scrolls into view, clear of the grid's sticky header and pinned columns.
 * Renders a hidden locator span, not a wrapper,
 * so cell layout is untouched. While the grid can fill, the active cell also
 * holds the fill handle, which one overlay shows (see {@link GridNavStore.fillHandle}).
 *
 * @internal
 */
export function GridNavCell({
	row = -1,
	col = -1,
	stop,
	fills = true,
	children,
}: {
	row?: number
	col?: number
	/** The item key of a one-stop row, whose one cell this marks in place of `row`/`col`. */
	stop?: string
	/**
	 * Whether the cell holds the fill handle while it is active. A cell with no
	 * value, such as a header cell or an actions cell, holds none.
	 * @defaultValue true
	 */
	fills?: boolean
	children?: ReactNode
}) {
	const store = useGridNavContext()

	const ref = useRef<HTMLSpanElement>(null)

	const active = useSyncExternalStore(
		store.subscribe,
		useCallback(
			() => (stop === undefined ? store.isActive(row, col) : store.isStopActive(stop)),
			[store, row, col, stop],
		),
		() => false,
	)

	// The active cell paints the ring of the cursor only while the cursor shows it.
	const shown = useSyncExternalStore(
		store.subscribe,
		useCallback(() => active && store.isShown(), [store, active]),
		() => false,
	)

	// A one-stop row holds no cell of a range.
	const inRange = useSyncExternalStore(
		store.subscribe,
		useCallback(() => stop === undefined && store.isInRange(row, col), [store, row, col, stop]),
		() => false,
	)

	const fillHandle = stop === undefined && fills && active ? store.fillHandle : null

	// The active cell holds the fill handle, which one overlay shows on it.
	useLayoutEffect(() => {
		const cell = ref.current?.closest<HTMLElement>(GRID_CELL)

		if (!cell || !fillHandle) return

		return fillHandle.hold(cell)
	}, [fillHandle])

	// A render of the cell can move it, so the handle takes its place again.
	useLayoutEffect(() => {
		fillHandle?.place()
	})

	// Its own effect, so a change of the range does not scroll the active cell.
	useLayoutEffect(() => {
		const cell = ref.current?.closest<HTMLElement>(GRID_CELL)

		if (!cell) return

		cell.toggleAttribute('data-in-range', inRange)

		return () => {
			cell.removeAttribute('data-in-range')
		}
	}, [inRange])

	useLayoutEffect(() => {
		const cell = ref.current?.closest<HTMLElement>(GRID_CELL)

		if (!cell) return

		cell.toggleAttribute('data-shown', shown)

		return () => {
			cell.removeAttribute('data-shown')
		}
	}, [shown])

	useLayoutEffect(() => {
		const cell = ref.current?.closest<HTMLElement>(GRID_CELL)

		if (!cell) return

		cell.toggleAttribute('data-active', active)

		// A cell scrolls into view once for each change of the cursor. A cell that
		// mounts active again, as a scroll brings its row back into a window,
		// leaves the scroll where the reader put it.
		if (active && store.claimReveal()) {
			// Hold the cell clear of the grid's sticky header and pinned columns as it
			// scrolls into view, so the focus indicator is never obscured (WCAG 2.4.11).
			const insets = obscuringInsets(cell)

			setScrollMargin(cell, 'scrollMarginTop', insets.top)

			setScrollMargin(cell, 'scrollMarginBottom', insets.bottom)

			setScrollMargin(cell, 'scrollMarginLeft', insets.left)

			setScrollMargin(cell, 'scrollMarginRight', insets.right)

			cell.scrollIntoView({ block: 'nearest', inline: 'nearest' })

			clearStickyChrome(cell, insets)
		}

		return () => {
			cell.removeAttribute('data-active')
		}
	}, [active, store])

	return (
		<>
			{children}
			<span ref={ref} hidden />
		</>
	)
}

/**
 * The cursor-seating `cellProps` shared by the navigable and editable column
 * projections: a stable per-cell id, `role="gridcell"`, and a click-to-seat
 * `onMouseDown`. That handler moves the cursor to this cell, and pulls focus onto
 * the grid container (see {@link focusGridOnPress}). A press on focusable cell content (a link, a button, an
 * editor) moves the cursor too, but the content keeps the focus and the default
 * of the press. A press on the toggle of an {@link GridColumn.expander} cell is
 * the exception: it prevents its default and pulls focus onto the grid, so the
 * toggle does not take the focus, and the cursor stays where it is. The click
 * of the press opens or closes the panel. A press in a portal that the cell renders does nothing. Merged
 * over the consumer's own `cellProps` and any `extra`
 * attributes the caller layers on (the editable projection adds `aria-readonly`).
 * A column's own `onMouseDown` runs first, and its `preventDefault()` does not
 * stop the seat, because the cursor is a roving model (CONVENTIONS.md §3.9).
 * With `touch`, the cell also gives its press, lift, and touch end to the
 * touch entry of the editing layer (see {@link touchEntryProps}). Such a cell
 * opens on a double click, so its second press selects no text.
 *
 * @internal
 */
export function seatingCellProps<T>(args: {
	col: GridColumn<T>
	row: T
	/** The row's 0-based place in the view. */
	rowIndex: number
	colIndexMapRef: RefObject<Map<string | number, number>>
	cellId: (row: number, col: number) => string
	/** Seats the cursor on a pressed cell (see `useGridNavigation`). */
	seat: (coord: Coord, event: MouseEvent<HTMLElement>) => void
	extra?: ComponentProps<'td'>
	/** The touch entry of an editable cell under a grid-owned session, else `undefined`. */
	touch?: GridTouchEntry | undefined
}): ComponentProps<'td'> {
	const { col, row, rowIndex, colIndexMapRef, cellId, seat, extra, touch } = args

	const colIndex = colIndexMapRef.current.get(col.id) ?? -1

	const columnProps = col.cellProps?.(row)

	return {
		...columnProps,
		...extra,
		id: cellId(rowIndex, colIndex),
		role: 'gridcell',
		...GRID_CELL_PROPS,
		onMouseDown: composeEventHandlers(
			columnProps?.onMouseDown,
			(event: MouseEvent<HTMLTableCellElement>) => {
				// A press on focusable content, such as the trigger of a Listbox
				// editor, seats the cursor as a press on the cell does. The content
				// takes the focus, so the grid does not pull it.
				if (!focusGridOnPress(event)) return

				// The toggle of an expander is a control of the row, not a value of
				// the cell. A press on it keeps the cursor where it is, and its click
				// opens or closes the panel. The grid takes the focus, not the toggle.
				// Thus a focus in a panel that the click closes does not stay there.
				if (col.expander && fromInteractiveContent(event.target)) {
					event.preventDefault()

					focusFromInput(event.currentTarget.closest<HTMLElement>(GRID_ROLE), {
						preventScroll: true,
					})

					return
				}

				// The second press of a double click opens an editable cell. The
				// browser selects a word on that press, and the selection shows
				// until the editor replaces the text. Thus the handler prevents the
				// default of that press, unless the press is on focusable content.
				if (touch && event.detail > 1 && !fromInteractiveContent(event.target))
					event.preventDefault()

				seat({ row: rowIndex, col: colIndex }, event)
			},
			{ checkForDefaultPrevented: false },
		),
		...(touch ? touchEntryProps(touch, { row: rowIndex, col: colIndex }, columnProps) : undefined),
	}
}

/**
 * Takes a press on a cell of the cursor. A press in a portal that the cell
 * renders, such as the open panel of a listbox, reaches the cell through the
 * React tree, but it is not a press on the cell: the result is then `false`.
 * Otherwise a press that is not on focusable content in the cell pulls focus
 * onto the grid, and the result is `true`. The pressed cell is in view, so the
 * focus does not scroll. A focus that scrolls would reveal the whole table, and
 * WebKit then scrolls the page under the finger between the two taps of a
 * double tap.
 *
 * @internal
 */
export function focusGridOnPress(event: MouseEvent<HTMLTableCellElement>): boolean {
	const target = event.target

	if (!(target instanceof Node && event.currentTarget.contains(target))) return false

	if (!fromInteractiveContent(target)) {
		focusFromInput(event.currentTarget.closest<HTMLElement>(GRID_ROLE), { preventScroll: true })
	}

	return true
}

/**
 * The touch handlers of one editable cell, merged over the handlers of the
 * column's `cellProps`. The column's handler runs first. Its `preventDefault()`
 * on the press or the lift stops the open, because a tap that opens a cell is
 * side behavior. A move, a cancel, and a touch end keep the state of the
 * gesture true, so they run whatever the column does (CONVENTIONS.md §3.9).
 *
 * A press on focusable content in the cell, such as an open editor, or in a
 * portal that the cell renders, gives no cell. Such a press opens nothing.
 *
 * @internal
 */
function touchEntryProps(
	touch: GridTouchEntry,
	coord: Coord,
	columnProps: ComponentProps<'td'> | undefined,
): ComponentProps<'td'> {
	return {
		onPointerDown: composeEventHandlers(
			columnProps?.onPointerDown,
			(event: PointerEvent<HTMLTableCellElement>) => {
				const inCell = event.target instanceof Node && event.currentTarget.contains(event.target)

				touch.onPointerDown(inCell && !fromInteractiveContent(event.target) ? coord : null, event)
			},
		),
		onPointerMove: composeEventHandlers(columnProps?.onPointerMove, touch.onPointerMove, {
			checkForDefaultPrevented: false,
		}),
		onPointerUp: composeEventHandlers(columnProps?.onPointerUp, touch.onPointerUp),
		onPointerCancel: composeEventHandlers(columnProps?.onPointerCancel, touch.onPointerCancel, {
			checkForDefaultPrevented: false,
		}),
		onTouchEnd: composeEventHandlers(columnProps?.onTouchEnd, touch.onTouchEnd, {
			checkForDefaultPrevented: false,
		}),
	}
}

'use client'

import { type FocusEvent, type KeyboardEvent, type RefObject, useEffect, useRef } from 'react'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { nextRowIndex } from './column-picker-utilities'

/** Options for {@link useColumnPickerTabStop}. @internal */
type ColumnPickerTabStopOptions = {
	/** The column's scrolling list, holding the rows. */
	listRef: RefObject<HTMLDivElement | null>
	/** The rows are windowed, so the active row can be out of the DOM. */
	virtualize: boolean
	/** The row holding the column's Tab stop, or -1 when there are no rows. */
	activeIndex: number
	/** Whether the virtualizer has the active row mounted in its window. */
	activeMounted: boolean
	/** How many rows the column lists. */
	rowCount: number
	/** Focuses a row, scrolling it into the window first when it isn't there. */
	moveTo: (index: number) => void
}

/** What {@link useColumnPickerTabStop} hands the column's list. @internal */
type ColumnPickerTabStop = {
	tabIndex: 0 | -1 | undefined
	/** Handles focus landing on the list itself; false for focus on a row. */
	onListFocus: (event: FocusEvent<HTMLDivElement>) => boolean
	onBlur: (event: FocusEvent<HTMLDivElement>) => void
	onPointerDown: (event: { target: EventTarget; currentTarget: EventTarget }) => void
	/** Handles a key pressed on the list itself; false for a key on a row. */
	onListKeyDown: (event: KeyboardEvent<HTMLDivElement>) => boolean
}

/**
 * Keeps a virtualized {@link ColumnPicker} column reachable by keyboard. A
 * windowed list mounts only the rows in view, so the active row (the column's
 * Tab stop) can scroll out of the DOM: the list then takes the Tab stop itself
 * and hands focus on to the active row, and a focused row that scrolls out
 * leaves focus on the list rather than the page.
 *
 * @internal
 */
export function useColumnPickerTabStop({
	listRef,
	virtualize,
	activeIndex,
	activeMounted,
	rowCount,
	moveTo,
}: ColumnPickerTabStopOptions): ColumnPickerTabStop {
	const listTabbable = virtualize && activeIndex >= 0 && !activeMounted

	const focusWithin = useRef(false)

	// Set while the list takes focus back from a row that scrolled out, or is
	// focused by a press on it, so that focus stays where the reader scrolled
	// rather than jumping back to the active row.
	const keepingFocus = useRef(false)

	useEffect(() => {
		const list = listRef.current

		if (!list || !focusWithin.current || !listTabbable) return

		// Focus is somewhere real (in the list or elsewhere): nothing was lost.
		if (document.activeElement !== null && document.activeElement !== document.body) return

		keepingFocus.current = true

		focusFromInput(list, { preventScroll: true })
	})

	let tabIndex: 0 | -1 | undefined

	if (listTabbable) tabIndex = 0
	else if (virtualize) tabIndex = -1

	return {
		tabIndex,
		onListFocus: (event) => {
			focusWithin.current = true

			if (event.target !== event.currentTarget) return false

			// Tabbed onto the list standing in for a windowed-out active row:
			// pass focus on to that row. Not when the list took focus back.
			if (keepingFocus.current) keepingFocus.current = false
			else if (activeIndex >= 0) moveTo(activeIndex)

			return true
		},
		onBlur: (event) => {
			const next = event.relatedTarget

			// A null `relatedTarget` is a row unmounting under focus (or the
			// window losing focus), which the effect answers; anything else
			// outside the list means focus left the column.
			if (next instanceof Node && !event.currentTarget.contains(next)) focusWithin.current = false
		},
		onPointerDown: (event) => {
			if (event.target !== event.currentTarget) return

			// Only for the focus this press brings, which lands before a task.
			keepingFocus.current = true

			setTimeout(() => {
				keepingFocus.current = false
			})
		},
		onListKeyDown: (event) => {
			if (event.target !== event.currentTarget) return false

			// A navigation key brings the active row back and focuses it.
			if (activeIndex >= 0 && nextRowIndex(event.key, activeIndex, rowCount - 1, 1) !== null) {
				event.preventDefault()

				moveTo(activeIndex)
			}

			return true
		},
	}
}

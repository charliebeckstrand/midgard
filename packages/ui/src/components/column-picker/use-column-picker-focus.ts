'use client'

import type { RefObject } from 'react'
import { useEffect, useRef } from 'react'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { ROW_SELECTOR } from './column-picker-constants'

/** Options for {@link useColumnPickerFocus}. @internal */
type ColumnPickerFocusOptions = {
	/** The list of the column that scrolls and holds the rows. */
	listRef: RefObject<HTMLDivElement | null>
	/** The column's search box: focus lands here when the column has no rows. */
	searchRef: RefObject<HTMLInputElement | null>
	/** The row that has the Tab stop of the column, or -1 when there are no rows. */
	activeIndex: number
	/** The rows are still loading. */
	loading: boolean
	/** The rows are windowed, so a row can need a scroll before it mounts. */
	virtualize: boolean
	scrollToIndex: (index: number, options?: { align?: 'auto' | 'center' | 'end' | 'start' }) => void
	/** The picker asks this column to take focus. */
	wantsFocus: boolean
	onFocusHandled: () => void
}

/** Sentinel for "focus the active row once the rows exist". */
const ACTIVE_ROW = -1

/**
 * Focus management for one {@link ColumnPicker} column. Returns `focusIndex`,
 * which focuses the checkbox of a row. For a row outside the window, it
 * scrolls the row in first and focuses it when it mounts. The hook also
 * answers the `wantsFocus` request of the picker: it focuses the active row
 * when the rows have loaded, or the search box when there are no rows. Each
 * focus goes through `focusFromInput`, so a pointer press shows no ring on
 * a checkbox. The search box shows its ring, as a text field does.
 *
 * @internal
 */
export function useColumnPickerFocus({
	listRef,
	searchRef,
	activeIndex,
	loading,
	virtualize,
	scrollToIndex,
	wantsFocus,
	onFocusHandled,
}: ColumnPickerFocusOptions): (index: number) => void {
	const pending = useRef<number | null>(null)

	// The pending focus came from the request of the picker, not from a key press.
	const requested = useRef(false)

	const focusRow = (index: number): boolean => {
		const input = listRef.current?.querySelector<HTMLInputElement>(
			`${ROW_SELECTOR}[data-index="${index}"] input`,
		)

		focusFromInput(input)

		return input != null
	}

	const settle = () => {
		pending.current = null

		requested.current = false

		if (wantsFocus) onFocusHandled()
	}

	/** Changes a pending "active row" into its index; false while there is nothing to focus yet. */
	const resolveActive = (): boolean => {
		if (loading) return false

		if (activeIndex < 0) {
			focusFromInput(searchRef.current)

			settle()

			return false
		}

		pending.current = activeIndex

		if (virtualize) scrollToIndex(activeIndex, { align: 'auto' })

		return true
	}

	// Runs after every commit: a request waits for rows to load, and a
	// windowed-out row only mounts after the virtualizer has scrolled to it.
	useEffect(() => {
		// The picker drops its request when the focus leaves it, so rows that load
		// later do not take the focus back.
		if (!wantsFocus && requested.current) settle()

		if (wantsFocus && pending.current === null) {
			pending.current = ACTIVE_ROW

			requested.current = true
		}

		if (pending.current === ACTIVE_ROW && !resolveActive()) return

		if (pending.current !== null && focusRow(pending.current)) settle()
	})

	return (index: number) => {
		requested.current = false

		if (focusRow(index)) {
			pending.current = null

			return
		}

		pending.current = index

		scrollToIndex(index, { align: 'auto' })
	}
}

'use client'

import { useMemo, useRef } from 'react'
import type { SetBoundValue } from '../../hooks/use-controllable'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import { sameElements } from '../../utilities/same-elements'
import { toggleItem } from '../../utilities/toggle-item'
import { EMPTY_SET } from './engine/grid-constants'

/** The controllable selection Set and its (updater-capable, stable) setter. @internal */
export type GridSelectionState = {
	selection: Set<string | number>
	setSelection: (next: SetBoundValue<Set<string | number>>) => void
}

/** The row-derived selection flags and the toggle actions. @internal */
type GridSelectionActions = {
	/**
	 * Toggles a row. With `span`, it sets each row between the last toggled row
	 * and this one to the new state of this row. The span runs over `order`, the
	 * keys of the rows that the grid shows, in their order. A rejected row does
	 * nothing.
	 */
	toggleRow: (key: string | number, span?: boolean, order?: readonly (string | number)[]) => void
	toggleAll: () => void
	allSelected: boolean
	someSelected: boolean
	/** Whether `isRowSelectable` accepts one or more of the shown rows. */
	anySelectable: boolean
	/** The keys of the shown rows that `isRowSelectable` rejects. */
	unselectable: ReadonlySet<string | number>
}

/** Whether two sets of keys hold the same keys in the same order. @internal */
function sameKeys(a: ReadonlySet<string | number>, b: ReadonlySet<string | number>): boolean {
	return a.size === b.size && sameElements([...a], [...b])
}

/**
 * Sets each key from `from` to `to` in `keys`, both ends included, to `on`. A
 * key that `skip` holds keeps its state. @internal
 */
function setSpan(
	selected: Set<string | number>,
	keys: readonly (string | number)[],
	from: number,
	to: number,
	on: boolean,
	skip: ReadonlySet<string | number>,
): Set<string | number> {
	const next = new Set(selected)

	for (let index = Math.min(from, to); index <= Math.max(from, to); index++) {
		const key = keys[index]

		if (key === undefined || skip.has(key)) continue

		if (on) next.add(key)
		else next.delete(key)
	}

	return next
}

/**
 * Derives the `allSelected` / `someSelected` flags and the row/all toggle
 * actions from the current `rowKeys` (the rendered rows) and their `rows`.
 * The selection binding sits above the engine, so an export can read it. These
 * need the output of the engine, so they come after it. The toggles read the
 * newest rows when they run, so they keep their identity across selection edits (the
 * memoized rows don't churn).
 *
 * `isRowSelectable` rejects a row: its toggle does nothing, a span and
 * select-all skip it, and `allSelected` and `someSelected` count only the rows
 * that it accepts.
 * A span runs from the last row that a toggle named to the row that it names,
 * over the order that the toggle gives, else over `rowKeys`.
 *
 * @internal
 */
export function useGridSelectionActions<T>({
	selection,
	setSelection,
	rowKeys,
	rows,
	isRowSelectable,
}: GridSelectionState & {
	rowKeys: (string | number)[]
	/** The rows of `rowKeys`, in the same order. */
	rows: readonly T[]
	isRowSelectable: ((row: T) => boolean) | undefined
}): GridSelectionActions {
	const rejected = useMemo(() => {
		if (!isRowSelectable) return EMPTY_SET

		const keys = new Set<string | number>()

		rows.forEach((row, index) => {
			const key = rowKeys[index]

			if (key !== undefined && !isRowSelectable(row)) keys.add(key)
		})

		return keys.size === 0 ? EMPTY_SET : keys
	}, [rows, rowKeys, isRowSelectable])

	// The same keys keep one identity, so an inline `isRowSelectable` does not
	// render each row checkbox again on each render of the grid.
	const unselectable = useStableValue(rejected, sameKeys)

	const selectableKeys = useMemo(
		() => (unselectable.size === 0 ? rowKeys : rowKeys.filter((key) => !unselectable.has(key))),
		[rowKeys, unselectable],
	)

	// Both flags re-scan the keys (the full set on an unpaginated grid), so they
	// are memoized to recompute only when the rows or the selection actually
	// change, not on every unrelated GridData render (keystrokes, resize frames).
	// The `selection.size` guard skips the scan in the common empty-selection state.
	const allSelected = useMemo(
		() => selectableKeys.length > 0 && selectableKeys.every((key) => selection.has(key)),
		[selectableKeys, selection],
	)

	const someSelected = useMemo(
		() => selection.size > 0 && selectableKeys.some((key) => selection.has(key)),
		[selectableKeys, selection],
	)

	const anySelectable = selectableKeys.length > 0

	// The last row that a toggle named: one end of the next span.
	const anchorRef = useRef<string | number | null>(null)

	const toggleRow = useStableEvent(
		(key: string | number, span = false, order: readonly (string | number)[] = rowKeys) => {
			if (unselectable.has(key)) return

			const from = span && anchorRef.current !== null ? order.indexOf(anchorRef.current) : -1

			const to = order.indexOf(key)

			anchorRef.current = key

			setSelection((selected) => {
				if (from === -1 || to === -1) return toggleItem(selected, key)

				return setSpan(selected, order, from, to, !selected.has(key), unselectable)
			})
		},
	)

	// A selection outlives the page and the filter, so select-all adds the shown
	// rows and deselect-all takes out only the shown rows. A selected row that
	// the view does not show stays selected. A rejected row keeps its state. It
	// reads the newest rows, and its identity holds for the mount.
	const toggleAll = useStableEvent(() => {
		setSelection((selected) => {
			const every = selectableKeys.length > 0 && selectableKeys.every((key) => selected.has(key))

			const next = new Set(selected)

			for (const key of selectableKeys) {
				if (every) next.delete(key)
				else next.add(key)
			}

			return next
		})
	})

	return { toggleRow, toggleAll, allSelected, someSelected, anySelectable, unselectable }
}

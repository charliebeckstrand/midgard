'use client'

import { useCallback } from 'react'
import { useControllableBinding } from '../../hooks/use-controllable'
import { resolveOption } from '../../utilities/resolve-option'
import type { GridSortState } from './context'
import { EMPTY_SORT, nextSort } from './engine/grid-sort/state'
import type { GridSortOptions } from './grid-data-types'

/** The look of the sort button of the phone layout, for a `toolbar` that does not set it. */
const SORT_BUTTON = { iconOnly: true }

/**
 * Owns the grid's controllable sort. The resolved list is ordered and never
 * `undefined`: an empty list is unsorted. The raw setter is what the engine and
 * header menu write through. `toggleSort` cycles a column's sort via
 * {@link nextSort} (Shift-click folds it into the existing sort).
 *
 * @internal
 */
export function useGridSort(config: GridSortOptions | undefined): {
	sort: GridSortState[]
	setSort: (sort: GridSortState[]) => void
	toggleSort: (column: string | number, additive: boolean) => void
	/** Whether a plain header click can clear the sort, which it cannot under the `'toggle'` cycle. */
	clearable: boolean
	/** Whether the phone layout has a sort button in the toolbar. */
	sortButton: boolean
	/** Whether the sort button of the phone layout shows its icon alone. */
	sortIconOnly: boolean
} {
	// The empty list is the unsorted state.
	const [sort, setSort] = useControllableBinding(config, EMPTY_SORT)

	const cycle = config?.cycle

	const button = resolveOption(config?.toolbar ?? true, SORT_BUTTON)

	const toggleSort = useCallback(
		(column: string | number, additive: boolean) =>
			setSort((prev) => nextSort(prev, column, additive, cycle)),
		[setSort, cycle],
	)

	return {
		sort,
		setSort,
		toggleSort,
		clearable: cycle !== 'toggle',
		sortButton: button !== null,
		sortIconOnly: button?.iconOnly ?? true,
	}
}

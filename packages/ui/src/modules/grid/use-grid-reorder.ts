'use client'

import { useCallback, useMemo } from 'react'
import { useIntl } from '../../primitives/intl/context'
import type { SortableListOptions } from '../../primitives/sortable/use-sortable-list'
import type { ReorderDetail } from '../../types/reorder-detail'
import { isDataColumn } from './engine/grid-column/data'
import { columnLabel } from './engine/grid-column/label'
import { gridMessages } from './engine/grid-messages'
import { isFrozen } from './engine/grid-pin/overrides'
import type { GridColumn } from './types'
import { useGridItemMoves } from './use-grid-item-moves'

/** Stable drag id for a column. @internal */
const columnDragId = (col: { id: string | number }) => String(col.id)

/** The ids of a list of columns, in its order. @internal */
const columnIds = (columns: readonly { id: string | number }[]) => columns.map((col) => col.id)

/** Stable empty list so a non-reorderable table keeps a constant sortable `items` reference. @internal */
const EMPTY_COLUMNS: never[] = []

/** Options for {@link useGridReorder}. @internal */
type GridReorderOptions<T> = {
	/** Whether header column reordering is enabled (the resolved {@link resolveReorder} `enabled`). */
	reorder: boolean
	/** The ordered, visible columns the header renders. */
	visibleColumns: GridColumn<T>[]
	/** Commits a header drag: the new order of the reorderable column ids, and the id that moved. */
	reorderColumns: (reorderedIds: (string | number)[], moved: string | number) => void
	/** The full column order that {@link reorderColumns} gives for the same arguments. */
	settledColumnOrder: (
		reorderedIds: (string | number)[],
		moved: string | number,
	) => (string | number)[]
	/** Fires with the dragged column's id when a reorder drag begins. */
	onReorderStart?: (columnId: string | number) => void
	/** Fires with the dragged column's id when a reorder drag ends (drop or cancel), after any commit. */
	onReorderEnd?: (columnId: string | number) => void
}

/**
 * Resolves column reordering for {@link Grid}. Only visible, non-frozen data
 * columns are draggable (pinned and locked columns hold their edge). A lone
 * draggable column has nowhere to go, so `canReorder` gates the chrome on there
 * being at least two. The drag and drop module gives the returned `sortable`
 * options to `useSortableList`, and renders `<DndContext>` / `<SortableContext>`
 * around the whole table region, never the `<table>` itself. The dnd context
 * injects hidden accessibility nodes that must not be `<table>` children.
 *
 * The column menu moves the same columns with no drag (WCAG 2.5.7). Its
 * `moves` commit through the same `reorderColumns` that a drop calls, and
 * announce the new place with the same name that a drag step reads. Column
 * groups can settle a move at another place, so the menu offers the settled
 * order, and the menu and the drag both announce it. A move from the menu is not a drag, so it fires no
 * `onReorderStart` or `onReorderEnd`.
 *
 * @returns `canReorder` (render gate), the `sortable` options of
 * `@dnd-kit`'s horizontal sortable, and the menu `moves` of the columns.
 * @internal
 */
export function useGridReorder<T>({
	reorder,
	visibleColumns,
	reorderColumns,
	settledColumnOrder,
	onReorderStart,
	onReorderEnd,
}: GridReorderOptions<T>) {
	const intl = useIntl()

	const draggableColumns = useMemo(
		() =>
			reorder ? visibleColumns.filter((col) => isDataColumn(col) && !isFrozen(col)) : EMPTY_COLUMNS,
		[reorder, visibleColumns],
	)

	const canReorder = reorder && draggableColumns.length > 1

	const handleReorder = useCallback(
		(next: GridColumn<T>[], { to }: ReorderDetail) => {
			const moved = next[to]

			if (moved) reorderColumns(columnIds(next), moved.id)
		},
		[reorderColumns],
	)

	const settle = useCallback(
		(next: GridColumn<T>[], moved: GridColumn<T>) => {
			const byId = new Map(next.map((col) => [col.id, col]))

			return settledColumnOrder(columnIds(next), moved.id).flatMap((id) => byId.get(id) ?? [])
		},
		[settledColumnOrder],
	)

	const handleDragStart = useCallback(
		(col: GridColumn<T>) => onReorderStart?.(col.id),
		[onReorderStart],
	)

	const handleDragEnd = useCallback((col: GridColumn<T>) => onReorderEnd?.(col.id), [onReorderEnd])

	const describe = useCallback(
		(col: GridColumn<T>) =>
			intl.formatMessage(gridMessages.columnName, { column: columnLabel(col) }),
		[intl],
	)

	const moves = useGridItemMoves({
		items: canReorder ? draggableColumns : EMPTY_COLUMNS,
		getKey: columnDragId,
		commit: handleReorder,
		settle,
		describe,
	})

	const sortable: SortableListOptions<GridColumn<T>> = {
		items: draggableColumns,
		getKey: columnDragId,
		onReorder: canReorder ? handleReorder : undefined,
		settle,
		orientation: 'horizontal',
		onDragStart: onReorderStart ? handleDragStart : undefined,
		onDragEnd: onReorderEnd ? handleDragEnd : undefined,
		describe,
	}

	return { canReorder, sortable, moves }
}

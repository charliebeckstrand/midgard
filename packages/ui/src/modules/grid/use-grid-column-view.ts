'use client'

import type { RefObject } from 'react'
import { useCallback, useMemo } from 'react'
import { announce } from '../../core/announcer'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useControllableBinding } from '../../hooks/use-controllable'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import { hasContent } from '../../utilities/children'
import { sameElements } from '../../utilities/same-elements'
import { describeColumnVisibility, describePin } from './engine/grid-announcements'
import { isDataColumn } from './engine/grid-column/data'
import { findColumnLabel } from './engine/grid-column/label'
import { EMPTY_SET } from './engine/grid-constants'
import {
	collapsedHiddenIds,
	groupedColumnOrder,
	settleColumnReorder,
} from './engine/grid-group/compute'
import type { PinSide } from './engine/grid-pin/overrides'
import {
	applyPinOverrides,
	isFrozen,
	normalizeFreeze,
	toPinOverrides,
} from './engine/grid-pin/overrides'
import type {
	GridColumnManagerOptions,
	GridColumnOrderOptions,
	GridPinningOptions,
	GridPinningState,
} from './grid-data-types'
import type { GridColumnGroup } from './grid-group-types'
import type { GridColumn, GridColumnManagerItem } from './types'
import { isColumnShown, useGridColumnVisibility } from './use-grid-column-visibility'

/** No runtime pin: the pinning state of a grid with no `pinning` binding. @internal */
const NO_PINS: GridPinningState = {}

/** No column group: the groups of a grid with no `columnGroups`. @internal */
const NO_GROUPS: GridColumnGroup[] = []

/** Options for {@link useGridColumnView}. @internal */
type GridColumnViewOptions<T> = {
	/** The columns as the consumer defines them, before the runtime pins. */
	columns: GridColumn<T>[]
	columnOrderConfig?: GridColumnOrderOptions
	columnManagerConfig: GridColumnManagerOptions | undefined
	pinningConfig?: GridPinningOptions
	/** Column groups, if any; keep their members contiguous in the effective order. */
	groups?: GridColumnGroup[]
	/** Commits the groups that a header drag writes (see {@link settleColumnReorder}). */
	setGroups?: (next: GridColumnGroup[]) => void
	/** The ids of the collapsed groups, whose members beyond the anchor hide from the column layout. */
	collapsed?: ReadonlySet<string | number>
	/** The grid's root, read for its direction when a pin change is narrated. */
	wrapperRef: RefObject<HTMLDivElement | null>
}

/** Column view returned by {@link useGridColumnView}. @internal */
type GridColumnViewResult<T> = {
	/** The columns with the runtime pins over their `pinned` flags. */
	pinnedColumns: GridColumn<T>[]
	/** The runtime pins, for the snapshot of a saved preset. */
	pinningState: GridPinningState
	/** Pins a column to a side, or unpins it with `false`, and narrates the change. A locked column ignores it. */
	pinColumn: (id: string | number, side: PinSide | false) => void
	columnOrder: (string | number)[]
	setColumnOrder: (next: (string | number)[]) => void
	hiddenColumns: Set<string | number>
	/** Writes the hidden set, and narrates each column that it shows or hides. */
	setHiddenColumns: (next: Set<string | number>) => void
	/** The ids that collapsed groups hide, kept apart from the user-hidden set. */
	collapsedHidden: ReadonlySet<string | number>
	/**
	 * The ids of the columns that the column layout hides. Pinned and non-data
	 * columns are never in it, so they always show. The hidden set cannot put a
	 * `hideable: false` column in it, but the collapse of its group can.
	 */
	layoutHidden: ReadonlySet<string>
	/**
	 * The full order that a move of the column `moved` gives, from the reordered
	 * visible data-column ids. Under column groups, it is not always the order of
	 * `reorderedIds` (see {@link settleColumnReorder}).
	 */
	settledColumnOrder: (
		reorderedIds: (string | number)[],
		moved: string | number,
	) => (string | number)[]
	/**
	 * Commits a header drag of the column `moved`: splices the reordered visible
	 * data-column ids back into the full order. Under column groups, it writes
	 * the drag into the groups too. A move that changes no order writes no order.
	 */
	reorderColumns: (reorderedIds: (string | number)[], moved: string | number) => void
	managerItems: GridColumnManagerItem[]
}

/**
 * Owns the column view of the data table: the three controllable bindings
 * (the runtime pins, the `columnOrder`, and the hidden set) and each write of
 * them. A pin, a header drag, and a change of the hidden set go through the
 * view, which narrates a pin or a visibility change (WCAG 4.1.3). The view also
 * holds the `layoutHidden` set that feeds the column layout and the
 * `managerItems` shape consumed by the column-manager dialog. The column
 * layout (see `columnLayout`) owns the actual resolution (order + visibility +
 * pinning) and produces the rendered visible-column list; this hook only
 * supplies its state. The column-manager's enablement and toolbar-button gates
 * live with the menu actions, not here.
 *
 * @internal
 */
export function useGridColumnView<T>({
	columns: definedColumns,
	columnOrderConfig,
	columnManagerConfig,
	pinningConfig,
	groups = NO_GROUPS,
	setGroups,
	collapsed,
	wrapperRef,
}: GridColumnViewOptions<T>): GridColumnViewResult<T> {
	const intl = useIntl()

	// Menu-applied pin changes, layered over the static `pinned` flags. Folding
	// them into the columns here lets every later reader see one `pinned` flag,
	// whether it came from the definition or the menu.
	const [pinningState, setPinningState] = useControllableBinding(pinningConfig, NO_PINS)

	const pinOverrides = useMemo(() => toPinOverrides(pinningState), [pinningState])

	const columns = useMemo(
		() => applyPinOverrides(definedColumns, pinOverrides),
		[definedColumns, pinOverrides],
	)

	const {
		order: rawOrder,
		setOrder: setColumnOrder,
		hidden: hiddenColumns,
		setHidden,
		byId: columnById,
	} = useGridColumnVisibility({
		columns,
		order: columnOrderConfig?.value,
		defaultOrder: columnOrderConfig?.defaultValue,
		onOrderChange: columnOrderConfig?.onValueChange,
		hidden: columnManagerConfig?.hidden,
		defaultHidden: columnManagerConfig?.defaultHidden,
		onHiddenChange: columnManagerConfig?.onHiddenChange,
	})

	// A manager-controlled column: a non-frozen data column, the set the column
	// manager (and thus the group editor) reorders. The non-data columns (selection,
	// actions, drag handle, expander) and frozen columns hold their slots.
	const isOrderable = useCallback(
		(id: string | number) => {
			const col = columnById.get(id)

			return !!col && isDataColumn(col) && !isFrozen(col)
		},
		[columnById],
	)

	// Groups drive the display order so the grid matches the column manager: the
	// effective order leads with the groups' columns (in group order) then the
	// ungrouped ones (idempotent, so it re-derives safely every render). Reorder
	// and the manager both read this grouped order, so their writes stay grouped.
	const columnOrder = useMemo(
		() => groupedColumnOrder(rawOrder, groups, isOrderable),
		[rawOrder, groups, isOrderable],
	)

	const settle = useCallback(
		(reorderedIds: (string | number)[], moved: string | number) =>
			settleColumnReorder(columnOrder, groups, reorderedIds, moved, isOrderable),
		[columnOrder, groups, isOrderable],
	)

	const settledColumnOrder = useCallback(
		(reorderedIds: (string | number)[], moved: string | number) =>
			settle(reorderedIds, moved).order,
		[settle],
	)

	const reorderColumns = useCallback(
		(reorderedIds: (string | number)[], moved: string | number) => {
			const next = settle(reorderedIds, moved)

			if (next.groups !== groups) setGroups?.(next.groups)

			if (!sameElements(next.order, columnOrder)) setColumnOrder(next.order)
		},
		[settle, setColumnOrder, columnOrder, groups, setGroups],
	)

	// Resolves a column's display label at call time, so the narration does not
	// close over (and re-create on) the columns.
	const labelOfColumn = useStableEvent((id: string | number) => findColumnLabel(columns, id))

	// Whether a column is locked to its edge, read at call time as the label is.
	const isLockedColumn = useStableEvent((id: string | number) =>
		columns.some((candidate) => candidate.id === id && Boolean(candidate.locked)),
	)

	const pinColumn = useCallback(
		(id: string | number, side: PinSide | false) => {
			// A locked column ignores the pin state, so a pin of it would persist and
			// announce a change that moves nothing.
			if (isLockedColumn(id)) return

			const key = String(id)

			setPinningState((prev) => ({ ...prev, [key]: side === false ? 'none' : side }))

			// Narrate the pin change; the header gives no visible text cue (WCAG 4.1.3).
			// The words name the physical edge, so they read the grid's direction.
			announce(describePin(intl, labelOfColumn(id), side, isRtl(wrapperRef.current)))
		},
		[setPinningState, labelOfColumn, wrapperRef, isLockedColumn, intl],
	)

	// The incoming hidden set is concrete (the visibility hook resolves the
	// manager's updater first), so diff it against the current one to name the
	// column that the toggle moved.
	const setHiddenColumns = useStableEvent((next: Set<string | number>) => {
		for (const id of next) {
			if (!hiddenColumns.has(id)) announce(describeColumnVisibility(intl, labelOfColumn(id), true))
		}

		for (const id of hiddenColumns) {
			if (!next.has(id)) announce(describeColumnVisibility(intl, labelOfColumn(id), false))
		}

		setHidden(next)
	})

	// The hidden set of the column layout holds only orderable ids. Thus non-data
	// and frozen columns always show. Collapsed-group members hide here too, kept
	// apart from the manager's user-hidden set so collapsing a group doesn't uncheck them.
	// A collapsed group keeps its first member that shows as the anchor of its
	// band: a member that the reader hid, or that is pinned away from the band,
	// cannot be the anchor. A `hideable: false` member shows when the hidden set
	// names it, so it can be the anchor.
	const collapsedHidden = useMemo<ReadonlySet<string | number>>(() => {
		if (!collapsed) return EMPTY_SET

		return collapsedHiddenIds(groups, collapsed, (id) => {
			const column = columnById.get(id)

			return column !== undefined && isOrderable(id) && isColumnShown(column, hiddenColumns)
		})
	}, [groups, collapsed, hiddenColumns, isOrderable, columnById])

	// A `hideable: false` column always shows, so the hidden set cannot hide it.
	// The check stays out of `isOrderable`, so the collapse of a group does not change.
	const layoutHidden = useMemo(() => {
		const hidden = new Set<string>()

		for (const id of hiddenColumns) {
			const column = columnById.get(id)

			if (column && isOrderable(id) && !isColumnShown(column, hiddenColumns)) hidden.add(String(id))
		}

		for (const id of collapsedHidden) hidden.add(String(id))

		return hidden
	}, [hiddenColumns, collapsedHidden, isOrderable, columnById])

	const managerItems = useMemo<GridColumnManagerItem[]>(
		() =>
			columns.filter(isDataColumn).map((column) => ({
				id: column.id,
				title: hasContent(column.title) ? column.title : String(column.id),
				// The current pin edge (after any runtime override) and the immutable
				// lock edge, each normalized to a side or omitted when absent. The
				// manager places by `locked ?? pinned` and disables the control when locked.
				pinned: normalizeFreeze(column.pinned),
				locked: normalizeFreeze(column.locked),
				hideable: column.hideable,
			})),
		[columns],
	)

	return {
		pinnedColumns: columns,
		pinningState,
		pinColumn,
		columnOrder,
		setColumnOrder,
		hiddenColumns,
		setHiddenColumns,
		collapsedHidden,
		layoutHidden,
		settledColumnOrder,
		reorderColumns,
		managerItems,
	}
}

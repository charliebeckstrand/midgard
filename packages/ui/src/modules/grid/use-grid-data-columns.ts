'use client'

import type { RefObject } from 'react'
import { useCallback, useId, useMemo } from 'react'
import { useStableValue } from '../../hooks/use-stable-value'
import { sameElements } from '../../utilities/same-elements'
import { assertProps } from './engine/grid-data/guards'
import { seedColumnManager, seedDefault } from './engine/grid-data/seeds'
import {
	isGroupableColumnId,
	resolveGroupingGates,
	resolveGroupingMode,
} from './engine/grid-group/resolve'
import { resolveInfiniteScroll, resolveSortable } from './grid-data-resolvers'
import type { GridDataProps } from './grid-data-types'
import { useGridColumnView } from './use-grid-column-view'
import { useGridExpansion } from './use-grid-expansion'
import { useGridGroup } from './use-grid-group'
import { useGridRowGrouping } from './use-grid-row-grouping'

/**
 * The column phase of {@link GridData}. It folds the preferences into the column
 * bindings, and holds the column groups and the column view (see
 * {@link useGridColumnView}). It resolves row grouping and master-detail, and
 * the gates that grouping sets on the window and pagination.
 *
 * @internal
 */
export function useGridDataColumns<T>({
	columns,
	rowCount,
	preferences,
	columnOrder: columnOrderConfigProp,
	pinning: pinningConfigProp,
	columnManager: columnManagerConfigProp,
	columnSizing: columnSizingConfigProp,
	columnGroups: groupsConfig,
	onCollapsedChange,
	groupBy: groupByConfig,
	expandable: expandableConfig,
	windowed = false,
	infiniteScroll: infiniteScrollConfig,
	pagination: paginationConfig,
	wrapperRef,
}: Pick<
	GridDataProps<T>,
	| 'columns'
	| 'preferences'
	| 'columnOrder'
	| 'pinning'
	| 'columnManager'
	| 'columnSizing'
	| 'columnGroups'
	| 'onCollapsedChange'
	| 'groupBy'
	| 'expandable'
	| 'windowed'
	| 'infiniteScroll'
	| 'pagination'
> & {
	/** The number of source rows. */
	rowCount: number
	/** The grid's root, read for its direction when a pin change is narrated. */
	wrapperRef: RefObject<HTMLDivElement | null>
}) {
	// Fold the `preferences` snapshot into each column binding as its default,
	// unless the consumer bound that dimension explicitly (an explicit
	// value/defaultValue wins). This is the single seed the four bindings share;
	// changes still flow out through each binding's own callbacks. An empty order
	// is treated as absent so it can't defeat the declaration-order fallback.
	const columnOrderConfig = seedDefault(
		columnOrderConfigProp,
		preferences?.order?.length ? preferences.order : undefined,
	)

	const pinningConfig = seedDefault(pinningConfigProp, preferences?.pinning)

	const columnSizingConfig = seedDefault(columnSizingConfigProp, preferences?.columnSizing)

	// `columnManager={false}` is the feature's off switch: the seed flattens it to
	// `undefined`, and the menu actions read the switch off the raw prop. A
	// `preferences.hidden` still seeds the hidden set (see `seedColumnManager`).
	const columnManagerConfig = seedColumnManager(columnManagerConfigProp, preferences)

	assertProps({
		infiniteScroll: infiniteScrollConfig,
		pagination: paginationConfig,
		expandable: expandableConfig != null,
	})

	// A fresh array of the same columns holds the previous reference, as a
	// consumer that builds the array in render passes it. Each column phase then
	// keeps its output, and the rows and cells hold their memo.
	const heldColumns = useStableValue(columns, sameElements)

	// Columns sort by default; bake that into each data column that doesn't set
	// its own `sortable`, so head and engine read one resolved flag.
	const resolvedColumns = useMemo(() => resolveSortable(heldColumns), [heldColumns])

	// Column groups: the controllable binding, the collapse state, and the
	// band-row resolver. The column view resolves the ids that the collapse hides.
	const group = useGridGroup(groupsConfig, resolvedColumns, onCollapsedChange)

	const columnView = useGridColumnView<T>({
		columns: resolvedColumns,
		columnOrderConfig,
		columnManagerConfig,
		pinningConfig,
		groups: group.groups,
		setGroups: group.setGroups,
		collapsed: group.collapsed,
		wrapperRef,
	})

	const { pinnedColumns } = columnView

	// Row grouping: resolve the `groupBy` binding to a groupable data column (a
	// stray id leaves the grid ungrouped), plus the expansion state (the engine's
	// under client grouping, the binding's key set under manual). The gates below
	// (`resolveGroupingGates`) tell which pagination grouping keeps.
	const isGroupableColumn = useCallback(
		(id: string | number) => isGroupableColumnId(pinnedColumns, id),
		[pinnedColumns],
	)

	const rowGrouping = useGridRowGrouping<T>(groupByConfig, isGroupableColumn)

	const { grouping, manual: groupingManual, groupRow } = rowGrouping

	// Client grouping computes groups on the engine; manual grouping renders the
	// consumer-supplied header/children sequence and needs the row contract.
	const groupingMode = resolveGroupingMode({ manual: groupingManual, grouping, groupRow })

	// Grouping, client or manual, and master-detail keep the window. Client
	// grouping stands pagination down, manual grouping keeps a manual one, and
	// master-detail keeps any (see `resolveGroupingGates`).
	const gated = resolveGroupingGates({
		groupingActive: groupingMode.groupingActive,
		manualGroupingActive: groupingMode.manualGroupingActive,
		expandableActive: expandableConfig != null,
		windowed,
		pagination: paginationConfig,
	})

	// Master-detail: the expanded-key set, per-row toggle, and detail renderer,
	// resolved to whether it's active and the body wiring that the data rows and
	// the group leaves read. An open panel takes a row index unless the grid
	// pages, and grouping can stand the pagination down, so the gated pagination
	// decides. The grid's own id scope keeps the detail panel ids of two grids
	// apart.
	const detailIdScope = useId()

	const detail = useGridExpansion<T>(expandableConfig, detailIdScope, gated.pagination != null)

	// Infinite scroll layers on the flat window, so it stands down
	// under a self-rendering body (`gated.infiniteScroll`). Its `threshold`
	// defaults to the overscan of the window, so the fetch leads the viewport by that
	// margin; the source row count derives `hasMore` against an `infiniteScroll.rowCount`.
	const infiniteScroll = gated.infiniteScroll
		? resolveInfiniteScroll(infiniteScrollConfig, rowCount)
		: null

	return {
		columnOrderConfig,
		columnSizingConfig,
		columnManagerConfig,
		rowGrouping,
		groupingMode,
		detail,
		gated,
		infiniteScroll,
		group,
		columnView,
	}
}

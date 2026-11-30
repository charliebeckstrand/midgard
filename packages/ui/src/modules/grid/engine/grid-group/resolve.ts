import type { ReactNode } from 'react'
import type { ControllableBinding } from '../../../../hooks/use-controllable'
import type { GridGroupHeaderRow, GridVirtualize } from '../../grid-data-types'
import type { GridColumnGroup, GridGroupSpan } from '../../grid-group-types'
import type { GridColumn, GridPagination } from '../../types'
import { isDataColumn } from '../grid-column/data'
import { isManualPagination } from '../grid-pagination-utilities'
import type { PinSide } from '../grid-pin/overrides'
import type { GridSortState } from '../grid-sort/state'
import type { GridColumnPinning } from '../grid-table/pinning-view'

/** Resolved master-detail state for the flat body. @internal */
export type GridExpansionResult<T> = {
	/** Whether an expandable binding is active: the gate for the expander chevron and detail rows. */
	active: boolean
	/** The expanded row keys. */
	expanded: Set<string | number>
	/** Toggles a row key open or closed. */
	toggle: (key: string | number) => void
	/** The detail-panel renderer, or `null` when inactive. */
	render: ((row: T) => ReactNode) | null
	/** Whether a given row can expand at all. */
	rowExpandable: (row: T) => boolean
}

/**
 * The master-detail wiring of the flat rows: the expanded-key set, the per-row
 * expandability predicate, the stable toggle, and the detail renderer. @internal
 */
export type GridDetailExpansion<T> = {
	expanded: ReadonlySet<string | number>
	rowExpandable: (row: T) => boolean
	toggle: (key: string | number) => void
	render: (row: T) => ReactNode
	/** The DOM id of a row's detail panel, which the expander's `aria-controls` names. */
	panelId: (rowKey: string | number) => string
	/**
	 * Whether an open panel takes a place among the rows that assistive tech
	 * sees, after its row. Under pagination it takes none, because the row index
	 * of a page counts the rows of the pages before it, and those hold no panel.
	 */
	indexed: boolean
	/**
	 * Whether the DOM holds the panel of a closed row in a plain body. A closed
	 * panel rests in a hidden `<Activity>`, which the server does not render. So
	 * this is `false` on the server and in the hydration render, and `true` after
	 * hydration (`useMountsEveryPanel`).
	 */
	closedPanelsMounted: boolean
}

/** The group-header model {@link GridHead} renders from: the resolved spans and the collapse controls. @internal */
export type GridGroupHeader = {
	spans: GridGroupSpan[]
	collapsed: ReadonlySet<string | number>
	/** The ids that collapsed groups hide, so a band counts its own. */
	collapsedHidden: ReadonlySet<string | number>
	onToggleCollapse: (id: string | number) => void
}

/** The grid's group slice returned by {@link useGridGroup}. @internal */
export type GridGroupResult = {
	/** Whether at least one group is configured; gates the header band row. */
	hasGroups: boolean
	/** Resolved groups (controllable), the source of truth the manager mutates. */
	groups: GridColumnGroup[]
	setGroups: (next: GridColumnGroup[]) => void
	/** Groups for the manager's editor, or `undefined` when grouping is off: pre-gated so callers pass it straight through. */
	editorGroups: GridColumnGroup[] | undefined
	/** Commit sink for the manager's editor, paired with {@link GridGroupResult.editorGroups}. */
	editorSetGroups: ((next: GridColumnGroup[]) => void) | undefined
	collapsed: ReadonlySet<string | number>
	/** Resolves the band row for the current visible columns and their pin sides. */
	resolveHeader: (
		visibleColumnIds: (string | number)[],
		pinnedSide: (id: string | number) => PinSide | undefined,
		collapsedHidden: ReadonlySet<string | number>,
	) => GridGroupHeader
}

/**
 * The group-by wiring {@link GridGroupByButton} reads: the active grouped
 * column id, the binding write-back, and the enabled gate. `null` (the default)
 * means the feature is off, so the button renders nothing.
 *
 * @internal
 */
export type GridGroupByContextValue = {
	/** The active grouped column id, or `null` when ungrouped. */
	grouping: (string | number) | null
	/** Writes the grouped column id (or `null` to ungroup) through the `groupBy` binding. */
	setGrouping: (next: (string | number) | null) => void
	/** Whether the header affordances are live: false on an empty/loading grid, like the other header chrome. */
	enabled: boolean
}

/**
 * Normalizes a group prop that takes an array shorthand or a binding, such as
 * `columnGroups` or `rowGroups`: the array shorthand seeds an uncontrolled
 * binding. @internal
 */
export function arrayBinding<V>(
	config: V[] | ControllableBinding<V[]> | undefined,
): ControllableBinding<V[]> | undefined {
	return Array.isArray(config) ? { defaultValue: config } : config
}

/** Whether `id` names a groupable column: a present data column, not one of the non-data columns (selection, actions, drag handle, expander). @internal */
export function isGroupableColumnId<T>(columns: GridColumn<T>[], id: string | number): boolean {
	return columns.some((col) => col.id === id && isDataColumn(col))
}

/**
 * Resolves which row-grouping mode is active from the binding slice:
 *
 * - client grouping, where the engine computes the groups;
 * - manual grouping, where the consumer's rows carry them, which needs the
 *   `groupRow` contract;
 * - either of the two (`active`);
 * - the grouping id the engine receives.
 *
 * The grouping id is client mode only, since manual grouping keeps the engine
 * ungrouped. Kept out of {@link GridData} for its complexity budget.
 *
 * @internal
 */
export function resolveGroupingMode<T>(args: {
	manual: boolean
	grouping: (string | number) | null
	groupRow: ((row: T) => GridGroupHeaderRow | null) | undefined
}): {
	groupingActive: boolean
	manualGroupingActive: boolean
	active: boolean
	engineGrouping: (string | number) | null
} {
	const groupingActive = !args.manual && args.grouping != null

	const manualGroupingActive = args.manual && args.grouping != null && args.groupRow != null

	return {
		groupingActive,
		manualGroupingActive,
		active: groupingActive || manualGroupingActive,
		engineGrouping: groupingActive ? args.grouping : null,
	}
}

/**
 * The engine's manual group-header predicate (rows the binding's `groupRow`
 * contract marks), or `null` outside manual grouping. Split out so the branch
 * lives here, off {@link GridData}'s complexity budget.
 *
 * @internal
 */
export function manualGroupPredicate<T>(
	active: boolean,
	groupRow: ((row: T) => GridGroupHeaderRow | null) | undefined,
): ((row: T) => boolean) | null {
	if (!active || !groupRow) return null

	return (row) => groupRow(row) != null
}

/**
 * Manual-grouping body wiring for {@link GridBody} (the group-header resolver,
 * the expanded key set, and the toggle), or `null` outside manual grouping.
 * Kept off {@link GridData}'s complexity budget.
 *
 * @internal
 */
export function resolveManualGroupBody<T>(args: {
	active: boolean
	groupRow: ((row: T) => GridGroupHeaderRow | null) | undefined
	expanded: ReadonlySet<string | number>
	toggle: (key: string | number) => void
}): {
	groupRow: (row: T) => GridGroupHeaderRow | null
	expanded: ReadonlySet<string | number>
	toggle: (key: string | number) => void
} | null {
	if (!args.active || !args.groupRow) return null

	return { groupRow: args.groupRow, expanded: args.expanded, toggle: args.toggle }
}

/**
 * The grouped column's active sort direction under manual grouping, or `null`
 * when the grid isn't manually grouped or its grouped column isn't sorted. It is
 * what {@link GridBody} reorders the manual group blocks by. Kept off
 * {@link GridData}'s complexity budget.
 *
 * @internal
 */
export function manualGroupSortDirection(args: {
	active: boolean
	sort: GridSortState[]
	grouping: (string | number) | null
}): GridSortState['direction'] | null {
	if (!args.active) return null

	return args.sort.find((entry) => entry.column === args.grouping)?.direction ?? null
}

/**
 * The group-by context value the header buttons read, or `null` while the
 * `groupBy.groupButton` flag is off: the buttons then render nothing. Kept off
 * {@link GridData}'s complexity budget.
 *
 * @internal
 */
export function resolveGroupByContext(args: {
	groupButton: boolean
	grouping: (string | number) | null
	setGrouping: (next: (string | number) | null) => void
	hasData: boolean
}): GridGroupByContextValue | null {
	if (!args.groupButton) return null

	return {
		grouping: args.grouping,
		setGrouping: args.setGrouping,
		enabled: args.hasData,
	}
}

/**
 * Zeroes the grid features that a self-rendering body stands over. Grouping,
 * client or manual, renders its own body, and so does master-detail. Client
 * grouping and master-detail keep the navigable cursor. Their bodies give the
 * cursor an order of rows (see `useGridCursorOrder`). Manual grouping stands
 * the cursor down, because its segment keys are positional. It also stands
 * editing down, because the editors mount through the cursor.
 *
 * Client grouping and master-detail keep `virtualize` when the consumer sets
 * it. Their bodies then window a list of items through the measured path of
 * `useVirtualWindow`. A group header, a leaf, a total, and a detail panel do
 * not share one height. Manual grouping stands virtualization down.
 * Its segment keys are positional, so they do not give each row a stable key.
 * Infinite scroll implies `virtualize`, but an implied window does not lift
 * the gate. A grouped or master-detail grid thus renders as before unless the
 * consumer sets `virtualize` itself.
 *
 * Infinite scroll runs only over the flat window. It reads the last data row
 * of the window, and a self-rendering body has no such index.
 *
 * Client grouping is a whole-set body, so it also stands pagination down.
 * Manual grouping keeps *manual* pagination, where the backend pages the
 * grouped sequence. It drops only a client one, whose arbitrary slice
 * boundaries would tear children from their group headers. Master-detail keeps
 * pagination, because the two compose. Each flag passes through when no
 * self-rendering body is active. Split out so {@link GridData} stays within
 * its complexity budget.
 *
 * @internal
 */
export function resolveGroupingGates<E>(args: {
	groupingActive: boolean
	manualGroupingActive: boolean
	expandableActive: boolean
	navigable: boolean
	editable: E | undefined
	/** The resolved window flag, which infinite scroll can imply. */
	virtualize: boolean
	/** The consumer's own `virtualize` prop, before infinite scroll implies it. */
	virtualizeProp: GridVirtualize | undefined
	pagination: GridPagination | undefined
}): {
	navigable: boolean
	editable: E | undefined
	virtualize: boolean
	infiniteScroll: boolean
	pagination: GridPagination | undefined
} {
	// Any self-rendering body stands infinite scroll down.
	const ownBody = args.groupingActive || args.manualGroupingActive || args.expandableActive

	// Client grouping and master-detail window only on an explicit request.
	const requested = args.virtualizeProp != null && args.virtualizeProp !== false

	const windowed = ownBody ? args.virtualize && requested : args.virtualize

	const virtualize = !args.manualGroupingActive && windowed

	const keepsPagination = args.manualGroupingActive
		? isManualPagination(args.pagination)
		: !args.groupingActive

	const pagination = keepsPagination ? args.pagination : undefined

	return {
		navigable: args.manualGroupingActive ? false : args.navigable,
		editable: args.manualGroupingActive ? undefined : args.editable,
		virtualize,
		infiniteScroll: virtualize && !ownBody,
		pagination,
	}
}

/**
 * Resolves the master-detail hook into what {@link GridData} threads onward.
 * That is whether it's active, plus the body wiring the flat rows read. The
 * wiring is the expanded set, the per-row predicate, the toggle, and the detail
 * renderer. Grouping renders its own body, so expansion stands down under it.
 * `idScope` is the grid's own id, the prefix of each panel id.
 * `closedPanelsMounted` says whether the DOM holds a closed panel (see
 * `GridDetailExpansion.closedPanelsMounted`). Under
 * pagination an open panel takes no row index (see `GridDetailExpansion.indexed`). The result is
 * `null` when inactive. Kept off {@link GridData}'s complexity
 * budget.
 *
 * @internal
 */
export function resolveDetailExpansion<T>(
	expansion: GridExpansionResult<T>,
	groupingActive: boolean,
	idScope: string,
	paginated: boolean,
	closedPanelsMounted: boolean,
): { active: boolean; body: GridDetailExpansion<T> | null } {
	const active = expansion.active && !groupingActive

	if (!active || !expansion.render) return { active: false, body: null }

	return {
		active: true,
		body: {
			expanded: expansion.expanded,
			rowExpandable: expansion.rowExpandable,
			toggle: expansion.toggle,
			render: expansion.render,
			panelId: (rowKey) => detailPanelId(idScope, rowKey),
			indexed: !paginated,
			closedPanelsMounted,
		},
	}
}

/**
 * The DOM id of a row's detail panel. The grid's own id scope keeps two grids
 * with the same keys apart. The key is escaped, so a key with a space is still
 * one id token for `aria-controls`. @internal
 */
export function detailPanelId(idScope: string, rowKey: string | number): string {
	return `${idScope}-detail-${encodeURIComponent(String(rowKey))}`
}

/**
 * Resolves the column-group band row for the rendered columns. It returns the
 * {@link GridGroupHeader} spans, from the visible column ids and their pin
 * sides, and whether any band actually spans columns. `collapsedHidden` is the
 * column slice's set of the ids that collapsed groups hide. Kept out of
 * {@link GridData} so its branch doesn't weigh on the component's complexity.
 *
 * @internal
 */
export function resolveGroupHeaderRow<T>(
	group: GridGroupResult,
	visibleColumns: GridColumn<T>[],
	pinning: GridColumnPinning | null,
	collapsedHidden: ReadonlySet<string | number>,
): { header: GridGroupHeader | null; hasGroupRow: boolean } {
	if (!group.hasGroups) return { header: null, hasGroupRow: false }

	const header = group.resolveHeader(
		visibleColumns.map((column) => column.id),
		(id) => pinning?.column(id)?.side,
		collapsedHidden,
	)

	return { header, hasGroupRow: header.spans.some((span) => span.kind === 'group') }
}

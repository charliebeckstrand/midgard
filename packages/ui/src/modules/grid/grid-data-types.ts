import type { ReactNode, Ref } from 'react'
import type { TableElementProps, TableVariants } from '../../components/table'
import type { ScaleStep } from '../../core/density/scale'
import type { IntlShape } from '../../primitives/intl/types'
import type { scale } from '../../recipes/kata/table'
import type { ReorderDetail } from '../../types/reorder-detail'
import type { GridSortState } from './context'
import type { GridExportable } from './engine/grid-export/types'
import type { GridPhoneLeadSize } from './engine/grid-phone'
import type { PinSide } from './engine/grid-pin/overrides'
import type { GridCellClick, GridCellClickContext, GridRowClick } from './engine/grid-row/cell'
import type { GridCellRef, GridEditableOptions } from './grid-editing-types'
import type { GridColumnGroups } from './grid-group-types'
import type { GridRowGroups } from './grid-row-group-types'
import type {
	GridAggregation,
	GridColumn,
	GridColumnFiltersOptions,
	GridColumnSizingOptions,
	GridColumnSizingState,
	GridContextMenuOptions,
	GridPaginationOptions,
	GridSearchOptions,
	GridToolSurfaces,
} from './types'

/**
 * Infinite-scroll binding for {@link GridDataProps.infiniteScroll}. As
 * the window nears the end of the loaded rows, the grid calls `onLoadMore`. The
 * consumer then grows `rows` with the next batch. It replaces the paged
 * {@link GridProps.pagination} footer, so the grid throws when both are set. A
 * master-detail grid ({@link GridProps.expandable}) renders its own body, so the
 * grid throws for that pair too.
 *
 * @remarks One binding, two data sources. A *local* set appends synchronously:
 * leave `loadingMore` unset and gate on `hasMore`. A *server* set fetches the
 * next page and appends it. Hold `loadingMore` true while the request is in
 * flight, so the grid holds off re-requesting. With `loadingIndicator`, that
 * also shows a trailing skeleton row. In both, `hasMore` is the master gate:
 * once `false`, `onLoadMore` never fires again and the indicator drops. Supply
 * {@link GridInfiniteScrollOptions.rowCount} when the backend reports its total, and
 * `hasMore` derives itself. The grid then reports a determinate `aria-rowcount`
 * and a real footer `rowTotal` instead of the loaded extent. Its busy status
 * announces each grown total as a batch settles.
 *
 * The trailing row below the loaded rows resolves the terminal states in
 * precedence order:
 *
 * - An `error` (a failed load) shows a `Text tone="error"` message. A Retry
 *   button can start the row (see {@link GridInfiniteScrollOptions.error}).
 * - An in-flight batch shows the opt-in loading indicator.
 * - The reached end (`hasMore` false) shows the muted `endMessage`.
 *
 * Firing upholds one invariant: *`onLoadMore` never fires more than once per
 * user scroll interaction, except to fill the viewport, or on a press of Retry.* A
 * post-fill fetch needs two things: the scroll container must overflow, and a
 * scroll event must arrive since the last fire. An append that lands still
 * within `threshold` of the new end therefore waits for the next scroll rather
 * than chain-fetching. A *failed* fetch (the count never grew) re-arms on the
 * next scroll instead of dead-locking. While the rows that show do not fill the
 * viewport, the grid loads one batch after another, with no scroll. With no
 * client search or filter, the fill stops after a few batches, because each
 * batch adds rows. The scroll region is never taller than the screen (see
 * {@link GridDataProps.maxHeight}). A failed fill does
 * not fire again on its own. It fires again on a press of Retry, and when you
 * clear {@link GridInfiniteScrollOptions.error}. Another row set resets the firing
 * state, and a shorter one also scrolls back to the top. Such a set comes from a
 * server sort, filter, or search, or from a client filter or search that hides
 * rows. The grid knows another server set by the row keys. Rows are gone, and
 * less than half of the old rows stay in their old order. Thus a removed row
 * keeps the scroll position, and so does a server filter that keeps half of the
 * rows or more.
 *
 * A client search or filter reads only the loaded rows. When its matches do not
 * fill the viewport, the grid loads batch after batch until they fill it or
 * `hasMore` is `false`. A search with few or no matches thus loads the whole
 * set, with no scroll. For a large server set, search and filter on the server
 * (`manual: true`), or set `hasMore` to `false` while a client search is active.
 *
 * Seed the first page as `rows`. An empty `rows` shows the `empty` slot, or the
 * `error` of a failed first load, rather than auto-fetching. Use
 * {@link GridProps.loading} for the initial load. The
 * grid grows the set from there as the scroll advances.
 */
export type GridInfiniteScrollOptions = {
	/**
	 * Fires when the scroll reaches within {@link GridInfiniteScrollOptions.threshold}
	 * rows of the loaded end and more rows remain. It fires at most once per
	 * scroll interaction, plus the fetches that fill the viewport and each press
	 * of Retry; see the
	 * binding remarks. Append the next rows to your `rows`: a local slice, or a server
	 * fetch.
	 */
	onLoadMore: () => void
	/**
	 * Tells the grid that more rows remain beyond the loaded set. Once `false`, the
	 * grid stops calling `onLoadMore` and drops the trailing indicator.
	 * @defaultValue `rows.length < rowCount` when {@link GridInfiniteScrollOptions.rowCount} is set, else true.
	 */
	hasMore?: boolean
	/**
	 * Total rows in the full (server) set, when the backend reports it. Derives
	 * `hasMore`, unless it is explicitly set. Makes `aria-rowcount` determinate
	 * instead of the indeterminate `-1`, and reports the real set through the
	 * {@link GridFooterOptions.rowTotal | footer} rather than the loaded extent. While a
	 * client search or filter narrows the loaded rows, the footer counts the rows
	 * that it shows, not this total.
	 */
	rowCount?: number
	/**
	 * Marks a load as in flight. Suppresses re-requesting while the current
	 * batch resolves; leave unset for a synchronous local source, which appends
	 * without a pending state. Drives the trailing loading indicator only when
	 * `loadingIndicator` opts in.
	 * @defaultValue false
	 */
	loadingMore?: boolean
	/**
	 * How many rows from the end of the loaded set the scroll can come within
	 * before `onLoadMore` fires. The next batch therefore arrives ahead of the
	 * viewport reaching the last row.
	 * @defaultValue The grid's virtualization `overscan`.
	 */
	threshold?: number
	/**
	 * The trailing indicator shown while `loadingMore`, presence-implied and off
	 * by default. `true` shows the default per-column skeleton cells. A node
	 * renders that content instead, in a single cell spanning every column, such
	 * as a run of skeleton rows. Omit it (or pass `false`) to load silently.
	 */
	loadingIndicator?: boolean | ReactNode
	/**
	 * Message shown in a muted `Text` on the trailing row once the end is reached
	 * (`hasMore` false): a scroll-triggered load that came back empty. Unset shows
	 * nothing at the end. Superseded by `error`, and by the loading indicator while
	 * a batch is in flight.
	 */
	endMessage?: ReactNode
	/**
	 * Message shown in a `Text tone="error"` on the trailing row when a
	 * load-more fetch fails, leaving the already-loaded rows in place. `true`
	 * shows the default "load failed" message. Takes precedence over the loading
	 * indicator and `endMessage`; unset shows no error row.
	 *
	 * While `hasMore` is true, a Retry icon button before `true` or a text calls
	 * `onLoadMore`. It shows a spinner while `loadingMore` is true and the error
	 * stays. An element renders alone, so it can hold a retry control of its own.
	 * A clear of the `error` also retries. Loaded rows that do not fill the
	 * viewport then load more at once, and other rows load more at the next
	 * scroll.
	 */
	error?: ReactNode
	/**
	 * Holds the auto-fit column widths at their first measurement of rendered
	 * rows, so an appended batch measures nothing and never reflows the columns.
	 * An append keeps each loaded row in its place and adds rows after them.
	 * Later content wider than a column truncates instead of widening it. A
	 * replacement of the rows (a new search, a server sort) measures again and
	 * can widen a column. A structural change (columns, density, or a container
	 * resize) still re-fits.
	 * Rows that arrive after mount are the first measurement, not an append. A
	 * grid that mounts on a loading skeleton fits to its data when the data
	 * renders, then holds there. Set `false` to read each appended batch, so a
	 * wider row widens its column. Builds on the default column auto-fit, so it
	 * has no effect when `resizable` is off or `columnSizing` is controlled.
	 * @defaultValue true
	 */
	stableColumnWidths?: boolean
}

/**
 * Controlled/uncontrolled sort binding for {@link GridProps.sort}: an ordered
 * list of sorted columns, highest priority first. A single sort is a one-item
 * list; the empty list is unsorted. A header Shift-click sorts by several
 * columns at once (see {@link GridHeadContextValue.toggleSort}).
 */
export type GridSortOptions = {
	value?: GridSortState[]
	defaultValue?: GridSortState[]
	/** Fires when the sort changes, with the next list of sorted columns. */
	onValueChange?: (sort: GridSortState[]) => void
	/**
	 * Server-side (manual) sorting: the consumer sorts `rows` and the grid leaves
	 * their order untouched. In client mode, the grid sorts by each
	 * sortable column's value. That value is its {@link GridColumn.value}
	 * accessor, or the row field named by the column id when none is given.
	 * @defaultValue `true` with server pages or infinite scroll, because the grid does not hold each
	 * row, else `false`.
	 */
	manual?: boolean
	/**
	 * Animates rows sliding to their new places when a sort reorders them. It is a
	 * Framer Motion layout (FLIP) glide over the rows' position change, rather
	 * than an instant repaint. Applies to the plain body only. It stands down
	 * in a window of rows (see {@link GridDataProps.maxHeight}), where rows
	 * mount and unmount on scroll, so no stable element remains to glide. It stands down under grouping too, whose
	 * group and leaf rows run their own reveals, and under
	 * {@link GridDataProps.rowSection}, whose subtitles do not glide. It honors
	 * `prefers-reduced-motion`, which means no motion at all.
	 * @defaultValue false
	 */
	animate?: boolean
	/**
	 * How a plain header click cycles the sole sorted column. `'tri-state'`
	 * cycles ascending → descending → unsorted. `'toggle'` flips asc ↔ desc on
	 * the sorted column instead of clearing to unsorted. It suits grids whose
	 * empty sort state re-applies a server default, where the tri-state third
	 * click reads as a dead click. Additive (Shift-click) multi-column semantics are
	 * unchanged under either cycle.
	 * The sort menu of {@link GridDataProps.phoneColumns} offers "Clear sort" only
	 * under `'tri-state'`.
	 * @defaultValue 'tri-state'
	 */
	cycle?: 'tri-state' | 'toggle'
	/**
	 * The sort button that {@link GridDataProps.phoneColumns} puts in the toolbar
	 * on a phone, where no header shows. The object form sets its look. The icon
	 * shows the direction. The accessible name of the button has the title of the
	 * sorted column in each look. `false` leaves the button out, for a page with a
	 * sort control of its own. The headers still sort on a wide screen.
	 * @defaultValue true
	 */
	toolbar?:
		| boolean
		| {
				/**
				 * Shows the icon alone. `false` shows the title of the sorted column
				 * beside the icon, or "Sort" while nothing sorts.
				 * @defaultValue true
				 */
				iconOnly?: boolean
		  }
}

/**
 * Context for a {@link GridGroupByOptions.header} override: the grouped column's
 * id, the group's shared value, and the number of rows it holds.
 */
export type GridGroupHeaderContext = {
	/** The column id the rows are grouped by. */
	columnId: string | number
	/** The value shared by every row in this group (the grouped column's cell value). */
	value: unknown
	/** How many rows the group holds. */
	count: number
}

/**
 * What a manual-mode {@link GridGroupByOptions.groupRow} resolver returns to mark a row
 * as a group header. It carries the group's stable `key`, which is the identity
 * the expanded set and {@link GridGroupByOptions.onGroupExpand} speak. It also carries
 * the grouped column's shared `value`, the default header label. The backend
 * supplies the group's child `count`, because the grid holds no child row of a
 * collapsed group.
 */
export type GridGroupHeaderRow = {
	/** Stable group identity; keys the expanded set and the lazy-load callback. */
	key: string | number
	/** The grouped column's value shared by the group's children; the default label. */
	value: unknown
	/** Child-row count from the backend, shown in the default `value (count)` label. */
	count: number
}

/**
 * Controlled/uncontrolled row-grouping binding for {@link GridProps.groupBy}:
 * the id of the single column that groups the rows, or `null` for no grouping.
 * A group collects the rows that share that column's value under an expandable
 * group-header row, which shows the value and a row count. The grid groups the
 * rows itself.
 *
 * @remarks {@link GridGroupByOptions.manual} selects one of two modes: the same split
 * as the pagination, sort, and filter bindings. In client mode (the default)
 * the grid computes the groups from the in-memory `rows`. In manual (server)
 * mode the grid computes nothing: the consumer's backend groups the data and
 * supplies `rows` as the rendered sequence. That sequence interleaves the
 * group-header rows (marked by {@link GridGroupByOptions.groupRow}) with their child
 * rows.
 *
 * Either mode renders its own body, so grouping stands
 * {@link GridProps.infiniteScroll} down while a column groups the rows. Client
 * grouping keeps the {@link GridProps.navigable} cursor. It also windows its
 * rows in a long grid (see {@link GridProps.maxHeight}), and so does manual
 * grouping. Manual grouping keeps the cursor and editing ({@link GridProps.editable}). Sorting,
 * filtering, search, selection, resizing, and pinning still apply.
 *
 * Client grouping also stands {@link GridProps.pagination} down. Manual
 * grouping composes with *manual* pagination, where the backend pages the
 * grouped sequence. It also forces the sort, search, and column-filter bindings
 * to their manual mode, because a client transform tears child rows from their
 * group headers.
 *
 * @typeParam T - Shape of a single row; defaulted for the client mode, which
 * never reads the rows through this binding.
 */
export type GridGroupByOptions<T = unknown> = {
	/** Controlled grouped column id, or `null` for no grouping. Pair it with {@link GridGroupByOptions.onValueChange}. */
	value?: string | number | null
	/** Initial grouped column id when uncontrolled. @defaultValue null */
	defaultValue?: string | number | null
	/** Fires when a {@link GridGroupByOptions.groupButton} press or the "Group by" item of the header menu changes the grouping, with the next grouped column id (or `null` when grouping is cleared). */
	onValueChange?: (columnId: string | number | null) => void
	/**
	 * Initial expanded state of the groups when uncontrolled: expanded (rows
	 * visible) or collapsed (just the group headers). Each group's header toggles it
	 * thereafter. Under {@link GridGroupByOptions.manual} a boolean can't enumerate the
	 * (server-known) groups. Pass a `Set` of group keys to seed the uncontrolled
	 * expanded state instead; a manual grid otherwise starts fully collapsed.
	 * @defaultValue true
	 */
	defaultExpanded?: boolean | Set<string | number>
	/**
	 * Renders a group header's label, superseding the default `value (count)`.
	 * Receives the {@link GridGroupHeaderContext}; the expand toggle and count
	 * chrome around it stay. Serves both modes: under {@link GridGroupByOptions.manual}
	 * the context reads from the row's {@link GridGroupByOptions.groupRow} descriptor.
	 */
	header?: (context: GridGroupHeaderContext) => ReactNode
	/**
	 * Server-side (manual) grouping: the backend groups, and the consumer
	 * supplies `rows` as the rendered sequence. That sequence interleaves
	 * group-header rows with the child rows of expanded groups.
	 * {@link GridGroupByOptions.groupRow} marks a header, which carries the backend's
	 * counts and aggregates. The grid
	 * associates children positionally: a leaf row belongs to the nearest group
	 * header above it, indents under its rail, and collapses with it. Expansion
	 * is a controllable set of group keys ({@link GridGroupByOptions.expanded} /
	 * {@link GridGroupByOptions.onExpandedChange}). An expand fires
	 * {@link GridGroupByOptions.onGroupExpand}, so the consumer can lazily fetch that
	 * group's children and feed them back in `rows`. Every row (header and
	 * leaf alike) still needs a stable, unique {@link GridDataProps.getKey}.
	 * Single-level, like client grouping; the aggregate total rows
	 * ({@link GridDataProps.groupTotalRow} / {@link GridDataProps.grandTotalRow})
	 * stand down, since the backend owns the figures. The keyboard cursor
	 * (see {@link GridDataProps.navigable}) stops once on each group header,
	 * and skips a row that `getKey` gives no key. Sorting the grouped column reorders
	 * the group blocks client-side, by group value, and each header's
	 * children move with it. Sorting any other column stays manual, emitted
	 * through the `sort` binding for the backend to honor. With server pages, no
	 * column sorts unless `sort` has an `onValueChange` or a `manual`. Under manual
	 * pagination the backend pages the grouped sequence, so each row takes its
	 * `aria-rowindex` from the page offset. The page size and `rowCount` then
	 * count the rows of that sequence, headers included.
	 * @defaultValue false
	 */
	manual?: boolean
	/**
	 * Manual-mode row contract: marks a row as a group header by returning its
	 * {@link GridGroupHeaderRow} descriptor, or `null` for a leaf row. Required
	 * for {@link GridGroupByOptions.manual} grouping to render. Without it, every row
	 * renders flat.
	 */
	groupRow?: (row: T) => GridGroupHeaderRow | null
	/**
	 * Controlled set of expanded group keys under {@link GridGroupByOptions.manual};
	 * pair with {@link GridGroupByOptions.onExpandedChange}. Client grouping keeps its
	 * own expansion state and ignores this.
	 */
	expanded?: Set<string | number>
	/**
	 * Fires when a manual group header toggles, with the next expanded key set.
	 * Coalesced to a concrete set, never `undefined`, as in the other grid
	 * bindings.
	 */
	onExpandedChange?: (expanded: Set<string | number>) => void
	/**
	 * Fires when a collapsed group header expands, with the key of the group. It is
	 * the manual mode's lazy-load hook: fetch that group's children and append them
	 * to `rows` after its header. Not fired on collapse, nor by client grouping.
	 *
	 * @remarks The group opens the instant its header is toggled (expansion is
	 * controlled state, not gated on the fetch). Until the children land the grid
	 * fills the opened group with a single placeholder skeleton row. That covers
	 * a group whose backend `count` is positive but whose children aren't present
	 * yet. The expand therefore reads as immediate rather than as a wait on the
	 * request. A group the
	 * backend reports empty (`count` of 0) shows nothing.
	 */
	onGroupExpand?: (key: string | number) => void
	/**
	 * Adds a group-by button to each {@link GridColumn.groupable} column header:
	 * press it to group the rows by that column, and press it again to ungroup.
	 * Each press emits through {@link GridGroupByOptions.onValueChange}. The active
	 * column's button holds a blue accent, like an applied column filter. Works
	 * in both modes; single-level, so grouping one column replaces any current
	 * grouping.
	 * @defaultValue false
	 */
	groupButton?: boolean
	/**
	 * Per-group presentation overlay the row manager edits. It holds a palette color
	 * and the group's slot in the manual group order, keyed by each group's value
	 * (see {@link GridRowGroup}). The
	 * plain-array shorthand seeds it uncontrolled; the `{ value, onValueChange }`
	 * form persists it. Client grouping only: under {@link GridGroupByOptions.manual} the
	 * backend owns the sequence and the overlay stands down.
	 */
	rowGroups?: GridRowGroups
	/**
	 * Turns on the row manager, a "Manage rows" dialog reached from the group-header
	 * right-click menu. Each group takes a color and a place in the group order
	 * there. Rows keep the engine order. The dialog commits through
	 * {@link GridGroupByOptions.rowGroups}. On by default whenever client grouping and the
	 * header context menu are both live; `false` is the off switch: no "Manage
	 * rows" item, no dialog.
	 * @defaultValue true
	 */
	rowManager?: boolean
}

/**
 * Row expansion / master-detail binding for {@link GridProps.expandable}: a
 * controllable set of expanded row keys plus the detail renderer. An expanded
 * row reveals a full-width panel beneath it holding `render(row)` (an
 * arbitrary React sub-component) over an auto-height CSS transition. Add an
 * {@link GridColumn.expander} column for the disclosure chevron.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridExpandableOptions<T> = {
	/** Controlled set of expanded row keys; pair with {@link GridExpandableOptions.onValueChange}. */
	value?: Set<string | number>
	/** Initial expanded keys when uncontrolled. @defaultValue an empty set. */
	defaultValue?: Set<string | number>
	/**
	 * Fires when the expanded set changes, with the next set. Coalesced to a
	 * concrete set, never `undefined`, as in the other grid bindings.
	 */
	onValueChange?: (expanded: Set<string | number>) => void
	/** Renders the detail panel for an expanded row; the panel spans the full row width. */
	render: (row: T) => ReactNode
	/**
	 * Whether a row can expand at all. A row this rejects shows no chevron and
	 * never opens: for rows with nothing to detail.
	 * @defaultValue every row expandable.
	 */
	isRowExpandable?: (row: T) => boolean
}

/**
 * The move of one row in a reorder of a {@link Grid}. It gives the key of the
 * row, and the index of the row before and after the move.
 */
export type GridRowReorderDetail = ReorderDetail<string | number>

/**
 * Row drag-reorder binding for {@link GridProps.rowReorder}. The consumer owns
 * the `rows` source, so the grid reports the reordered rows through `onReorder`
 * rather than mutating them. Apply the new order to your state, or persist it,
 * to make it stick.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridRowReorderOptions<T> = {
	/**
	 * Fires when a drag settles the rows into a new order, with the full row set
	 * in that order (the same shape {@link List}'s `onReorder` takes). The
	 * second argument is the move of the row. Reassign the rows to your `rows`
	 * to commit the move, or send the move to a server.
	 */
	onReorder: (rows: T[], detail: GridRowReorderDetail) => void
	/**
	 * Turns the drag handles off without dropping the handle column, e.g. while a
	 * mutation is in flight. The grid also stands reordering down on its own
	 * whenever a manual order wouldn't be meaningful. That covers an active column
	 * sort, pagination, virtualization, an empty or loading grid, a filtered
	 * view, an active row grouping, sections, and active master-detail.
	 * @defaultValue false
	 */
	disabled?: boolean
	/**
	 * Fires when a reorder drag begins, with the key of the dragged row. Pair with
	 * {@link GridRowReorderOptions.onReorderEnd} to bracket the drag.
	 */
	onReorderStart?: (rowKey: string | number) => void
	/**
	 * Fires when a reorder drag ends (a drop, whether or not the order changed, a
	 * cancel, or an unmount of the grid), with the key of the dragged row. The reordered rows, when they
	 * changed, arrive separately through {@link GridRowReorderOptions.onReorder}.
	 */
	onReorderEnd?: (rowKey: string | number) => void
}

/**
 * Controlled/uncontrolled column-order binding for
 * {@link GridProps.columnOrder}: the column ids in display order. Drives
 * both the column-manager dialog and the `columnReorder` header drag handles, so the
 * two stay in lockstep over one source of truth.
 */
export type GridColumnOrderOptions = {
	value?: (string | number)[]
	defaultValue?: (string | number)[]
	/** Fires when the column order changes, with the next order. */
	onValueChange?: (order: (string | number)[]) => void
	/**
	 * Fires when a header reorder drag begins (the `columnReorder` handles), with the id
	 * of the dragged column. Pair with {@link GridColumnOrderOptions.onReorderEnd} to
	 * bracket the drag.
	 */
	onReorderStart?: (columnId: string | number) => void
	/**
	 * Fires when a header reorder drag ends (a drop, whether or not the order
	 * changed, a cancel, or an unmount of the grid), with the id of the dragged
	 * column. The new order, when
	 * it changed, arrives separately through {@link GridColumnOrderOptions.onValueChange}.
	 */
	onReorderEnd?: (columnId: string | number) => void
}

/**
 * Column-reorder config for {@link GridProps.columnReorder}. The boolean is the
 * shorthand: `true` turns reordering on with a leading grip on each
 * reorderable header, `false` (or omit) off. The object form is itself the
 * opt-in (reordering on) and adds `handle` to choose what the user grabs.
 */
export type GridColumnReorderOptions = {
	/**
	 * Prefixes each reorderable header with a grip button that carries the drag
	 * activator. `false` makes the *entire* header the drag handle. The header cell
	 * takes the grab cursor, grabbing while lifted, plus the pointer and keyboard
	 * activator, and no grip renders. A sortable column's sort control keeps its
	 * pointer cursor: set on the control itself, it out-resolves the header's
	 * inherited grab cursor on that child. In a navigable grid, Space on the
	 * header under the cursor moves focus to the header cell, and the next
	 * Space lifts the column.
	 * @defaultValue true
	 */
	handle?: boolean
}

/**
 * A cell range of {@link GridProps.range}: the anchor cell, where the range
 * started, and the focus cell, where the keyboard cursor is. The range is the
 * rectangle between the two. Each corner names its cell by the row key and the
 * column id, so a value keeps its meaning when the rows or the columns move.
 * Plain-object shape so the value serializes.
 */
export type GridRangeState = {
	/** The cell where the range started. */
	anchor: GridCellRef
	/** The cell of the keyboard cursor, the corner that a Shift move or a drag moves. */
	focus: GridCellRef
}

/**
 * Controlled or uncontrolled binding of {@link GridProps.range}. The object
 * form turns the range on, as `true` does, and lets an app read, seed, and
 * clear the range. `null` is no range. Omit `value` and the grid keeps the
 * range itself.
 *
 * @remarks A controlled grid shows `value`. The grid reports each change
 * through `onValueChange`, and it shows `value` again when the owner does not
 * take the change. A value that names a row or a column that the grid does
 * not show is no range until the grid shows the cell, as when the rows load
 * or a filter ends. The cursor goes to the focus cell of a new value, and the
 * window scrolls to it.
 */
export type GridRangeOptions = {
	value?: GridRangeState | null
	/** The range at mount. It applies to the rows and the columns of the first render. */
	defaultValue?: GridRangeState | null
	/** Fires when the range changes, with the next range or `null`. Mounting reports nothing. */
	onValueChange?: (range: GridRangeState | null) => void
}

/**
 * Runtime pin state for {@link GridPinningOptions}, keyed by stringified column id: a
 * side freezes the column to that edge, `'none'` unpins a statically-pinned
 * one. `'left'` is the inline start, and `'right'` the inline end. Columns
 * absent keep their {@link GridColumn.pinned} flag; a {@link GridColumn.locked}
 * column ignores entries entirely. Plain-object shape so the state serializes
 * for persistence.
 */
export type GridPinningState = Record<string, PinSide | 'none'>

/**
 * Controlled/uncontrolled runtime-pinning binding for
 * {@link GridProps.pinning}. It holds the pin changes that the header context
 * menu's Pin left / Pin right / Unpin items and the column manager's
 * per-column pin control apply. Those layer over each column's static
 * {@link GridColumn.pinned} flag. Omit it and the grid keeps the state internally, exactly as before:
 * bind it to persist the user's pins.
 */
export type GridPinningOptions = {
	value?: GridPinningState
	defaultValue?: GridPinningState
	/** Fires when the pin state changes, with the next state. */
	onValueChange?: (pinning: GridPinningState) => void
}

/**
 * A saved column layout (order, hidden ids, widths, and runtime pins) as one
 * storage-agnostic snapshot for {@link GridProps.preferences}. Every field is
 * optional; a dimension the snapshot omits falls back to the grid's own default
 * (declaration order, all-visible, content auto-fit, static pins).
 *
 * @see {@link GridProps.preferences}
 */
export type GridPreferences = {
	/** Column display order, by id (the {@link GridColumnOrderOptions} seed). */
	order?: (string | number)[]
	/** Hidden column ids (the {@link GridColumnManagerOptions.defaultHidden} seed). */
	hidden?: (string | number)[]
	/** Per-column widths in px, keyed by id (the {@link GridColumnSizingOptions} seed): held as manual widths, so the auto-fit fills the rest around them. */
	columnSizing?: GridColumnSizingState
	/** Runtime pin overrides, keyed by id (the {@link GridPinningOptions} seed). */
	pinning?: GridPinningState
}

/**
 * Controlled/uncontrolled row-selection binding for {@link GridProps.selection},
 * plus an optional batch-action bar shown while any row is selected.
 *
 * Shift with a click on a row checkbox, or Shift+Space on the row of the
 * cursor, selects each row between the last row that the reader toggled and
 * this one, or clears each of them when this row was selected. The span runs
 * over the rows that the grid shows, in their order.
 *
 * @typeParam T - Shape of a single row.
 */
export type GridSelectionOptions<T = unknown> = {
	value?: Set<string | number>
	defaultValue?: Set<string | number>
	/**
	 * Whether a row can take the selection. A row that it rejects shows a
	 * disabled checkbox. A click, the Space key, a span, and select-all skip
	 * it, and the select-all checkbox counts only the rows that it accepts. With
	 * no shown row that it accepts, the select-all checkbox is disabled. A
	 * rejected row that `value` already holds stays selected, until the
	 * consumer takes it out.
	 * @defaultValue each row can take the selection
	 */
	isRowSelectable?: (row: T) => boolean
	/**
	 * Fires when the selection changes, with the next selection. The grid
	 * coalesces an internal clear to an empty set, so the payload is never
	 * `undefined`, as with the non-nullable callbacks of the other grid bindings.
	 */
	onValueChange?: (selection: Set<string | number>) => void
	/**
	 * Renders a {@link Toolbar} of actions over the table while at least one row
	 * is selected. Receives the current selection and a setter to mutate it.
	 */
	batchActions?: (params: {
		selection: Set<string | number>
		setSelection: (next: Set<string | number>) => void
	}) => ReactNode
}

/**
 * Column-manager binding for {@link GridProps.columnManager}: places the manager
 * on the {@link GridToolSurfaces | surfaces} that open it, and holds
 * controlled/uncontrolled column-visibility state. Column order lives on the
 * top-level {@link GridProps.columnOrder} binding, which the manager dialog
 * reads and writes. `columnManager={false}` is the off switch: no menu item, no
 * button, and the dialog stays out of the tree.
 */
export type GridColumnManagerOptions = GridToolSurfaces & {
	/**
	 * Label on the toolbar button and the dialog title.
	 * @defaultValue `'Manage columns'`, in the language of the reader.
	 */
	label?: ReactNode

	/**
	 * Heads the manager of the dialog with a filter field that narrows the
	 * list to the columns whose label matches the typed text. `false` drops it:
	 * worth doing on a grid with few enough columns that the field is only noise.
	 * @defaultValue true
	 */
	filterable?: boolean

	/**
	 * Controlled set of hidden column ids; pair with {@link GridColumnManagerOptions.onHiddenChange}.
	 * The grid shows a frozen, non-data, or `hideable: false` column, also when
	 * the set names it.
	 */
	hidden?: Set<string | number>

	/** Initial hidden column ids when uncontrolled. */
	defaultHidden?: Set<string | number>

	/**
	 * Fires when the hidden set changes, with the next set. Named `onHiddenChange`
	 * rather than the usual `onValueChange` because this config also carries the
	 * `open`/`onOpenChange` controllable, so each binding names its own field.
	 */
	onHiddenChange?: (hidden: Set<string | number>) => void

	/** Controlled open state of the manager dialog. Pair it with {@link GridColumnManagerOptions.onOpenChange}. */
	open?: boolean
	/** Initial open state of the manager dialog when uncontrolled. */
	defaultOpen?: boolean
	/** Fires when the open state of the manager dialog changes. */
	onOpenChange?: (open: boolean) => void

	/**
	 * Fires when the user runs the "save preset" action, with the whole column
	 * layout as a {@link GridPreferences} snapshot that seeds `preferences` back:
	 * the order, the hidden ids, the widths, and the runtime pins. The widths are
	 * the ones the grid reports through {@link GridColumnSizingOptions.onValueChange},
	 * or the controlled `columnSizing.value`. An automatic fit is not in them.
	 */
	onSavePreset?: (preset: GridPreferences) => void
}

/**
 * Header configuration for {@link GridDataProps.header}. It carries the header
 * row's positioning today. Further header options attach here as the surface
 * grows, so the grid takes one `header` binding, not a prop per setting.
 */
export type GridHeaderOptions = {
	/**
	 * Header row positioning. `'sticky'` pins the header to the top while the body
	 * scrolls, forcing a scroll wrapper around the table; `'static'` leaves it in
	 * normal flow. With {@link GridDataProps.columnGroups}, the group band sticks
	 * at the top and the column row sticks below it.
	 * @defaultValue 'static'
	 */
	position?: 'static' | 'sticky'
}

/**
 * Live row counts handed to the {@link GridFooterOptions} settings: the filtered
 * extent, the source total, and the current selection size. Computed at render
 * so they track client-side search and filtering.
 */
export type GridFooterStats = {
	/**
	 * Rows after search/filter: the full filtered extent across every page, not
	 * just the rendered window. The server total under server-side pagination.
	 * When server-side pagination gives a `pageCount` but no `rowCount`, the grid
	 * does not know the total, so this counts the rows of the current page.
	 */
	rows: number
	/**
	 * Source row count before any client-side search/filter. Equal to
	 * {@link GridFooterStats.rows} when nothing narrows the set (and under
	 * server-side filtering, where the pre-filter total isn't known to the grid).
	 */
	total: number
	/**
	 * The size of the selection: the keys that the selection binding holds,
	 * with or without a selection column. Counts the selected rows that the view
	 * does not show too (see {@link GridFooterStats.hidden}).
	 */
	selected: number
	/**
	 * The selected rows that the view does not show: the rows that a search or a
	 * filter hides, or that the rows no longer hold. A selection outlives the
	 * filter, so {@link GridFooterStats.selected} can count them.
	 */
	hidden: number
}

/**
 * Footer configuration for {@link GridDataProps.footer}: an opt-in status bar
 * below the table, each setting rendered only when enabled. Distinct from the
 * {@link GridPaginationOptions} footer: a paginated grid can carry both, the pagination
 * navigation beneath this summary bar.
 */
export type GridFooterOptions = {
	/**
	 * Shows the total row count: `'47 rows'`, or `'12 of 47 rows visible'` while a
	 * client-side search or filter narrows the set. Counts the full filtered extent
	 * across all pages, not just the rendered window. When server-side pagination
	 * gives a `pageCount` but no `rowCount`, the total is not known, so the count
	 * names the current page: `'25 rows on this page'`. In the same way, while
	 * {@link GridInfiniteScrollOptions} has more rows to load and no `rowCount`, the
	 * count names the loaded rows: `'50 rows loaded'`. An active
	 * {@link GridFooterOptions.selectedTotal} replaces this count in place rather than
	 * sitting beside it.
	 *
	 * Withheld on an empty set, where the body's own empty state already says there
	 * are no rows and a count would only restate it.
	 * @defaultValue false
	 */
	rowTotal?: boolean
	/**
	 * Shows the selected-row count nested against the visible extent
	 * (`'3 of 12 rows selected'`) while a selection is active; silent when nothing
	 * is selected. Takes the leading slot from {@link GridFooterOptions.rowTotal} while
	 * active: its `of` denominator keeps the visible context the total would show.
	 * When the denominator is one page of a server set whose total the grid does
	 * not know, the count says so: `'3 of 25 rows selected on this page'`. Needs a
	 * selection column to be meaningful.
	 * @defaultValue false
	 */
	selectedTotal?: boolean
	/**
	 * Shows the figures of the cell {@link GridDataProps.range | range} at the
	 * footer's trailing edge, as a spreadsheet does: `'Count 6  Sum 1,240
	 * Average 206.67'`. `true` shows the count, the sum, and the average. A list
	 * of aggregation names picks the figures and their order, such as
	 * `['sum', 'max']`. A name given twice shows once.
	 *
	 * The count is the cells that hold a value, text too. The other figures
	 * read each cell through its column's value, as the aggregates do, and take
	 * the cells that hold a number. A range of text alone shows the count. A
	 * range of one cell shows no figures. The grid also speaks the figures with
	 * the range, once the range stops changing. Needs {@link GridDataProps.range}.
	 * @defaultValue false
	 */
	rangeFigures?: boolean | readonly GridAggregation[]
	/**
	 * Custom content rendered at the footer's trailing edge, receiving the live
	 * {@link GridFooterStats}. Use for a summary line, a column aggregate, or a
	 * footer action; return `null` to render nothing. When a focused control of
	 * the slot leaves, the `<table>` takes the focus.
	 *
	 * @remarks The slot can shrink past its content, so content that opts into
	 * `truncate` clips to an ellipsis against the bar. Give a truncating label a
	 * full-text tooltip, and any wrapper around it `min-w-0`.
	 */
	content?: (stats: GridFooterStats) => ReactNode
}

/**
 * The commands that an app sends to a {@link Grid} through its `ref`, for
 * example from a toolbar above an editable grid.
 */
export type GridHandle = {
	/**
	 * Undoes the last save under {@link GridEditableOptions.history}, as Ctrl+Z
	 * or Cmd+Z on the grid's tab stop does. It returns `true` when it wrote a
	 * cell. It returns `false` when no step applies, and the live region says
	 * why, as it does for the key. With the history off, it does nothing and
	 * says nothing.
	 *
	 * @remarks The cursor does not move, because focus stays on the control that
	 * sent the command. The announcement names the cell that changed.
	 */
	undo: () => boolean
	/** Redoes the last undone save, in the way that {@link GridHandle.undo} undoes one. */
	redo: () => boolean
	/**
	 * Scrolls the row with this key to the top of the rows in view, under a
	 * sticky header. It reaches a row that a long grid does not render yet. It
	 * does nothing for a key that is not in the rows on view, such as a row of a
	 * closed group.
	 *
	 * @remarks The cursor and the focus do not move. A call in the layout effect
	 * that mounts the grid also works.
	 */
	scrollToRow: (key: string | number) => void
}

/**
 * The grid's own rows and columns, before the render window narrows them. The
 * editing layer's commit path reads these because a draft can outlive the view
 * that its editor mounted in. A row can page out, a filter can drop it, or a
 * column can hide, and the rendered set no longer holds it. A row or column that
 * the consumer removed is absent here too, so its draft still drops. The
 * `rowLabel` names a row in the save announcement.
 *
 * @internal
 */
export type GridEditSource<T> = Pick<
	GridDataProps<T>,
	'rows' | 'columns' | 'getKey' | 'rowLabel'
> & {
	/** The intl of the reader, which names a row with no `rowLabel` in a save announcement. */
	intl: IntlShape
}

/**
 * Props for a data {@link Grid}. `T` is the row datum type;
 * `columns` and the various renderers are keyed to it.
 *
 * @typeParam T - Shape of a single row.
 *
 * @internal
 */
export type GridDataProps<T> = Omit<TableVariants, 'size' | 'striped' | 'hover'> & {
	/**
	 * Zebra-stripes the body rows. `true` shades even rows, and `'odd'` shades
	 * odd rows instead. With {@link TableVariants.outline}, `true` shades odd
	 * rows, to pair with the rules of the cells. `'odd'` and `'even'` keep their
	 * parity.
	 *
	 * A row takes its parity from its place in the list that the body shows.
	 * A group header and a group total count as rows. A detail panel and a
	 * loading row do not count, and get no stripe. Thus a window, which renders
	 * only some rows, gives each row the stripe that it has with no window. A
	 * row that is not in the list gets no stripe: the grand total, the new-row
	 * slot, the loading skeleton, and the infinite-scroll trailer.
	 * @defaultValue false
	 */
	striped?: TableVariants['striped']
	/**
	 * Washes the body row under the pointer with the hover tint, its pinned
	 * cells included. A grid with a row or cell click handler
	 * ({@link GridDataProps.onRowClick}, {@link GridDataProps.onCellClick}, or
	 * a double-click one) shows the wash with no `hover`, so its rows read as
	 * actionable. No row shows the wash while a column drag-resize is in
	 * progress.
	 * @defaultValue false
	 * @media hover
	 */
	hover?: boolean

	/**
	 * The density step of the cell padding and the metrics of the grid: resize
	 * handles, column autosize, and the row-height estimate of the virtualizer.
	 * Omit it to take the step of the nearest density scope, so the grid paints
	 * at the stored density from the first frame. A step makes the table a
	 * density scope. The autosizer and the virtualizer read the step in JS after
	 * mount.
	 */
	size?: ScaleStep<typeof scale>

	/**
	 * Applies a tight preset that steps every dimension of the grid below what
	 * {@link GridDataProps.size | size} alone reaches. On its own `size`
	 * controls padding only. `condensed` forces the `sm` padding step, which
	 * overrides `size` for every density-derived metric: cell padding,
	 * resize-handle width, the virtualized row-height estimate, and autosize
	 * measurement. It additionally:
	 *
	 * - steps header and body cell text below the table's base to `text-sm`; and
	 * - makes the *table* an `sm` density scope, so cell content with no `size`
	 *   takes the `sm` step. That covers the grid's own chrome (sort arrow, pin,
	 *   grip, filter), the selection checkbox, and a consumer's `Input`, `Icon`,
	 *   or `Badge`. Cell content with an explicit `size` keeps that size.
	 *
	 * Scoped to the table. A portaled overlay the grid spawns takes the step
	 * around the grid rather than the condensed step. A context menu and the
	 * column-manager dialog both do. Each therefore reads the same whether a
	 * condensed grid opened it or not. Wrap the grid in a density scope to size
	 * those overlays.
	 *
	 * @remarks
	 * Orthogonal to {@link GridDataProps.size}, not a step on it. `size` moves
	 * the density step; `condensed` moves the step and projects the cell text
	 * class above, table-scoped, so it cannot fold into `size`.
	 * `condensed` with an explicit `size` is legal: `condensed` wins, so the table
	 * scope is `sm`, and `condensed` layers its projection over the table.
	 * @defaultValue false
	 */
	condensed?: boolean

	/** Column definitions, in declaration order; `columnOrder`, `columnReorder`, and the column manager can reorder and hide a subset. */
	columns: GridColumn<T>[]
	/**
	 * The rows to show. The grid reads the array and never changes it. A sort,
	 * a filter, or a page is a view that the grid builds over it. The grid takes
	 * a readonly array as it is, with no copy.
	 */
	rows: readonly T[]
	/** Derives a stable, unique key per row; backs selection, sort, and virtualization identity. */
	getKey: (row: T, index: number) => string | number

	/** The sort of the rows, controlled or uncontrolled ({@link GridSortOptions}). */
	sort?: GridSortOptions

	/**
	 * Groups rows by a single column's value, drawing an expandable group-header
	 * row (the shared value plus a row count) above each run. Pass a
	 * {@link GridGroupByOptions} binding whose `value` is the grouped column id, or `null`
	 * to leave the grid ungrouped. Client-side by default, where the grid groups
	 * the rows itself. Server-side with
	 * {@link GridGroupByOptions.manual}, where the backend groups, and `rows` carries the
	 * group-header rows interleaved with lazily fetched children.
	 * {@link GridGroupByOptions.groupRow} marks each header.
	 *
	 * Grouping renders its own body. Under client grouping, the
	 * {@link GridDataProps.navigable} cursor stops once on each group header and
	 * each group total. Under manual grouping, it stops once on each group
	 * header, and {@link GridDataProps.editable} edits the leaves. Either mode
	 * windows its rows in a long grid (see {@link GridDataProps.maxHeight}).
	 * Sorting, filtering, search, selection,
	 * resizing, and pinning still apply. Client grouping also stands
	 * {@link GridDataProps.pagination} down; manual grouping composes with
	 * manual pagination and forces sort/search/filter manual.
	 *
	 * @see {@link GridGroupByOptions}
	 */
	groupBy?: GridGroupByOptions<T>

	/**
	 * Divides the rows into sections. It gives the text of the section of a row.
	 * A muted subtitle with that text shows above each run of rows with the same
	 * text. The grid does not move a row, so sort the rows
	 * by the value that gives the section, such as the year of a decade. A
	 * subtitle has no control. To open and close groups, or to total them, use
	 * {@link GridDataProps.groupBy}.
	 *
	 * The {@link GridDataProps.navigable} cursor skips a subtitle. Sections stand
	 * {@link GridDataProps.infiniteScroll}, {@link GridDataProps.rowReorder}, and
	 * {@link GridSortOptions.animate} down. They have no effect while the rows are
	 * in groups, or on a grid with {@link GridDataProps.expandable}.
	 *
	 * Keep the identity of the function between renders, as for `columns`: a new
	 * function builds the list of the rows again.
	 * @defaultValue No sections.
	 */
	rowSection?: (row: T) => string

	/**
	 * Appends a total row under each group's leaves while {@link GridDataProps.groupBy}
	 * is active, carrying every aggregating column's figure over that group's
	 * rows (see {@link GridColumn.aggregate}). The row collapses with its group
	 * and renders only once a visible column aggregates. Each figure shows in
	 * one place: on the group header while the group is collapsed, and on the
	 * total row while it is expanded. Stands down under {@link GridGroupByOptions.manual} grouping,
	 * where the backend owns the figures.
	 * @defaultValue false
	 */
	groupTotalRow?: boolean

	/**
	 * Appends a grand-total row after the body, aggregating every column with an
	 * {@link GridColumn.aggregate} over the full filtered set. That set is all pages
	 * under client pagination, and the flat leaf set under grouping. Under server
	 * pagination it is the supplied page, because the grid holds nothing more. Works grouped or
	 * flat, and renders only once a visible column aggregates. Stands down under {@link GridGroupByOptions.manual} grouping,
	 * where the backend owns the figures.
	 * @defaultValue false
	 */
	grandTotalRow?: boolean

	/**
	 * The ids of the columns that a row shows on a phone, below the `sm`
	 * breakpoint. The first id is the title of the row, or the next one while the
	 * reader hides that column. The other columns follow on
	 * the line below it, in the order of the grid. A list of ids at the end puts
	 * its columns on a line of their own, below the others, such as
	 * `['name', 'city', ['status']]`. Give those columns the last places in the
	 * grid too, so that a screen reader reads them in the order on screen. The controls of the row stay
	 * beside the title. {@link GridDataProps.phoneLead} gives each column a line of its own, and centers
	 * the controls on the row. The header row is hidden, so a sort menu takes its place
	 * in the toolbar, and a filter menu when a column filters. {@link GridSortOptions.toolbar}
	 * can leave the sort menu out. Name each column that a
	 * person needs to choose a row, and leave the rest to the page that the row
	 * opens.
	 *
	 * A row shows no column titles there, so name columns whose values are clear
	 * without one. The select-all checkbox is in the header row, so it is hidden
	 * too.
	 *
	 * It has no effect while the rows are in groups, or on a grid with
	 * {@link GridDataProps.expandable}, {@link GridDataProps.editable}, or
	 * {@link GridDataProps.grandTotalRow}.
	 * @defaultValue The table scrolls sideways at each width.
	 */
	phoneColumns?:
		| readonly (string | number)[]
		| readonly [...(string | number)[], readonly (string | number)[]]

	/**
	 * A picture before the lines of each row of the
	 * {@link GridDataProps.phoneColumns} layout, such as an icon on a tint, an
	 * `Avatar`, or a cover. The grip and the checkbox of the row come before it.
	 * Its box is on the center of the lines of the row, and
	 * {@link GridDataProps.phoneLeadSize} sets its size. It shows only below the
	 * `sm` breakpoint. Each shown column then has a line of its own, and the
	 * controls of the row are on the center of the lines too. When the picture
	 * tells something that the shown columns do not, give it an accessible name,
	 * such as the `label` of an `Icon`.
	 *
	 * Keep the identity of the function between renders, as for `columns`: a new
	 * function renders each row again.
	 * @defaultValue No picture: the lines start at the edge of the row.
	 */
	phoneLead?: (row: T) => ReactNode

	/**
	 * The size of the box of {@link GridDataProps.phoneLead}: 40px at `sm`, 60px
	 * at `md`, and 80px at `lg`. A row is at least 16px higher than its picture.
	 * @defaultValue 'sm'
	 */
	phoneLeadSize?: GridPhoneLeadSize

	/** The row selection, controlled or uncontrolled, and the action bar while rows are selected ({@link GridSelectionOptions}). */
	selection?: GridSelectionOptions<T>

	/**
	 * A saved column layout applied as the initial state of every dimension it
	 * carries: order, hidden ids, widths, and pins. It arrives as one
	 * storage-agnostic {@link GridPreferences} snapshot, so a consumer wires
	 * persistence once rather than threading four `defaultValue`s. Applied at first
	 * render, so it lands **server-side**. SSR paints the saved order and widths,
	 * and a seeded width holds as a manual one rather than reflowing after mount.
	 * The content auto-fit fills the rest around it. Each dimension is exactly the matching
	 * binding's `defaultValue`: an explicit `columnOrder`/`columnSizing`/
	 * `pinning` `value`/`defaultValue` (or `columnManager.defaultHidden`) wins
	 * for that dimension. Changes still flow out through those bindings'
	 * callbacks (`onValueChange`, `onResizeEnd`, `onReorderEnd`); this is the
	 * read/seed side, not a controlled channel. The hidden ids still apply
	 * under `columnManager={false}`, where no manager can show those columns
	 * again.
	 *
	 * @see {@link GridPreferences}
	 */
	preferences?: GridPreferences

	/** The order of the columns, controlled or uncontrolled ({@link GridColumnOrderOptions}). */
	columnOrder?: GridColumnOrderOptions

	/**
	 * The pins of the columns, controlled or uncontrolled ({@link GridPinningOptions}).
	 * The header menu and the column manager change them. Omit it to keep the
	 * state internal.
	 *
	 * @see {@link GridPinningOptions}
	 */
	pinning?: GridPinningOptions

	/**
	 * Column management: the "Manage columns" dialog over column visibility,
	 * order, pinning, and groups. On by default through the header context menu.
	 * `true` gives the defaults, `{ toolbar: true }` adds the toolbar button,
	 * and `false` drops the feature outright.
	 *
	 * @see {@link GridColumnManagerOptions}
	 * @defaultValue true
	 */
	columnManager?: boolean | GridColumnManagerOptions

	/**
	 * Column groups: a colored, labeled band drawn above a contiguous run of
	 * columns. Pass a plain array of {@link GridColumnGroup} for the declarative
	 * case. Pass a {@link GridColumnGroups} binding to control the group layout the
	 * column manager produces. Each group names its member `columns`, a `title`,
	 * and a `color` from the standard and extended {@link Badge} palette. Member
	 * columns stay adjacent and move as a block, also under a header drag
	 * (see {@link GridDataProps.columnReorder}). A `collapsible` group folds to its
	 * first column with an expand toggle. When the column manager is enabled, its dialog
	 * gains a group editor: create a group, drag columns into it, and set its name
	 * and color.
	 *
	 * @see {@link GridColumnGroups}
	 */
	columnGroups?: GridColumnGroups

	/**
	 * Pagination binding. The grid holds the page state itself. In server
	 * mode (the default once `rowCount`/`pageCount` is supplied) the consumer
	 * feeds each page as `rows`; in client mode the grid slices `rows` itself.
	 * Renders a footer with a row-range status, page navigation, and an optional
	 * page-size picker. Omit to render every row with no footer.
	 *
	 * The page navigation is a `<nav>` landmark. Its name comes from the name that
	 * {@link GridDataProps.tableProps} gives the grid: an `aria-label` of
	 * `Orders` gives `Orders pagination`, and an `aria-labelledby` gives the same
	 * label followed by "pagination". A grid with no name gives the name
	 * `Pagination`. Give each grid on a page its own name, so that each nav
	 * also has its own name.
	 *
	 * @see {@link GridPaginationOptions}
	 */
	pagination?: GridPaginationOptions

	/**
	 * Enables drag- and keyboard-resizing of data columns, over the automatic
	 * content sizing. Each data column's header gains a resize handle on its
	 * trailing edge, carrying an always-visible grip. The grip is a short
	 * centered bar that tints on hover, and turns accent on keyboard focus or
	 * active drag. Columns auto-size to their content by default (a `px`
	 * {@link GridColumn.width} seeds one's initial width instead), and the table
	 * fills its container.
	 *
	 * The first user width change takes width control. That is a drag, a keyboard nudge,
	 * or an action in the header menu's Auto-size or Width submenu. Every column then holds where it
	 * sits, so a change to one never reflows the others. The table then grows or shrinks
	 * freely, into trailing space or a horizontal scroll, rather than re-fitting. A press on
	 * the handle that moves nothing takes no control.
	 *
	 * The trailing edge is the inline end. In a right-to-left grid, the handle is on the
	 * left of the header, and a drag or ArrowLeft to the left widens the column.
	 *
	 * "Auto-size this column" (also a double-click, a double tap, or Enter on the handle)
	 * sets one column to its content width. "Auto-size all columns" gives each column the
	 * width that "Auto-size this column" gives it. "Reset column widths" gives the widths
	 * back to the automatic fit, as on a fresh mount. The Width submenu of the
	 * header menu gives "Increase width" and "Decrease width", which step the
	 * width as PageUp and PageDown on the handle do. They are the path to a width
	 * of your choice with no drag (WCAG 2.5.7). Widths persist through {@link GridDataProps.columnSizing}.
	 * Set `false` to drop the handles (columns still auto-size).
	 * @defaultValue true
	 */
	resizable?: boolean

	/**
	 * Custom content for the toolbar's top row, rendered at its trailing edge:
	 * across from the quick search, ahead of the table-tools cluster.
	 *
	 * For a narrowing the grid does not own. That is a filter over a value the rows
	 * are joined to rather than one they carry. It is also one the consumer applies
	 * before the grid ever sees the rows. It sits beside the search because it does the same
	 * job; under the panel's title it would read as being about the panel.
	 *
	 * The row renders for this alone, so a grid with no search and no tools still
	 * gets one. The footer's own slot is {@link GridFooterOptions.content}. When
	 * a focused control of the row leaves, the `<table>` takes the focus.
	 */
	toolbar?: ReactNode

	/**
	 * What the columns are sized against.
	 *
	 * `fill` spends the width the grid is given. Every column clears its content,
	 * and the surplus lifts the narrow ones toward a shared level. The table is
	 * then exactly as wide as its container. That is what a grid inside a box must do.
	 *
	 * `fit` sizes the columns to their own content and lets the table be however
	 * wide that comes to. It suits a container built around the grid rather than
	 * the other way round. A box that shrink-wraps a `fill` grid asks it how wide
	 * it wants to be while the grid is asking the box. The pair then settles
	 * wherever the layout lands, differently on different renders. `fit` is the
	 * answer that does not depend on the question. Pair it with a container that
	 * shrink-wraps, such as `<SheetPanel width="fit">`, and give that container a cap. A
	 * grid whose columns cannot fit the screen still scrolls sideways, which is the
	 * honest outcome rather than a defect.
	 * @defaultValue 'fill'
	 */
	width?: 'fill' | 'fit'

	/**
	 * Controlled/uncontrolled column-width state; pairs with
	 * {@link GridDataProps.resizable} to persist widths. Providing a controlled
	 * `value` stands the automatic content sizing down: the consumer owns every
	 * width. The Auto-size actions still run, and they report their widths through
	 * `onValueChange`.
	 */
	columnSizing?: GridColumnSizingOptions

	/**
	 * Quick-search binding; renders a search field above the table that searches
	 * columns declaring a {@link GridColumn.value} accessor. The client view of
	 * the grid filters the rows, or the consumer does it on the server (see
	 * {@link GridSearchOptions.manual}).
	 *
	 * @see {@link GridSearchOptions}
	 */
	search?: GridSearchOptions

	/**
	 * Per-column filter binding. Columns opt in through {@link GridColumn.filterable},
	 * with a {@link GridColumn.value} accessor. Each filterable column shows a filter
	 * button in its header, which opens a filter sheet. Shares the table-wide
	 * filter mode with {@link GridDataProps.search}.
	 *
	 * @see {@link GridColumnFiltersOptions}
	 */
	columnFilters?: GridColumnFiltersOptions

	/**
	 * Right-click context menus. A `column` menu on headers carries Manage columns,
	 * then Filter (under the `'menu'` affordance), Sort, Pin, Move (under
	 * {@link GridDataProps.columnReorder | columnReorder}), Group by, Auto-size, Width (under
	 * {@link GridDataProps.resizable | resizable}), and Export. A `cell` menu on
	 * body cells carries Copy, the Fill items of a cell range, "Move up" and "Move
	 * down" (under {@link GridDataProps.rowReorder | rowReorder}), then the
	 * Export menu. Related actions
	 * are consolidated into hover-opened submenus, so the menu opens one row per
	 * concern. On by default; pass `false` to disable. `true` gives both menus.
	 * In the object form, each side takes the defaults (`true`), a builder that
	 * reshapes them, or `false`. A side that the object leaves out keeps its
	 * default, so `{ cell: false }` keeps only the column menu. "Manage columns" opens
	 * the column manager, rendering its dialog even without the toolbar button.
	 * `columnManager={false}` drops it, and its own
	 * {@link GridToolSurfaces.contextMenu} switch keeps it to the toolbar. The
	 * export items answer to the same switch on
	 * {@link GridDataProps.exportable | exportable}.
	 *
	 * @see {@link GridContextMenuOptions}
	 * @defaultValue true
	 */
	contextMenu?: boolean | GridContextMenuOptions<T>

	/**
	 * Enables export of the grid's rows, in one of four forms.
	 *
	 * - The shorthand `true` enables the default set: CSV, Excel, and print.
	 * - An explicit {@link GridExportEntry} array chooses a subset, reorders it, or
	 *   overrides a type's behavior. A bare type (`'csv'`) runs its built-in
	 *   exporter. An object entry (`{ csv: { onExport } }`) replaces it, and is
	 *   required for any type beyond the three built-ins, which have no default to
	 *   fall back to. An object entry also names the file of a built-in download:
	 *   `{ excel: { filename: 'top-lanes.xlsx' } }`.
	 * - A {@link GridExportOptions} names those same types under `types` *and* the
	 *   surfaces they appear on.
	 * - `false` disables export outright.
	 *
	 * The header and cell context menus carry the export items by default. The
	 * toolbar's "Export" dropdown is opt-in through `exportable={{ toolbar: true }}`,
	 * matching the column manager's own button. Set either
	 * {@link GridToolSurfaces | surface} to keep export to the other:
	 * `{ types: ['csv'], toolbar: true, contextMenu: false }` is a toolbar-only
	 * CSV export. A `contextMenu` builder sees exactly what its menu offers, so an
	 * export held back from the menus reaches no builder either.
	 *
	 * Every type exports the same rows: the filtered and sorted set (all pages),
	 * or just the selected rows when a {@link GridDataProps.selection} is active.
	 * Under server-side {@link GridDataProps.pagination | pagination} the grid
	 * only holds the current page, so "all pages" narrows to what's loaded:
	 * supply {@link GridExportOptions.rows} to export the full list instead.
	 * Each row reads a column's {@link GridColumn.value}, falling back to the row
	 * field named by the column id; columns without either export an empty field.
	 *
	 * An Excel file has a bold, frozen header, and columns that fit their content
	 * up to a limit. A `Date`, an ISO date (`2026-11-30`), or an ISO date with a
	 * time becomes a date cell in the time zone of the reader. Excel then sorts
	 * and filters it as a date. A date before March 1900 stays text, because
	 * Excel does not count those days correctly. A cell holds at most 32,767
	 * characters, so a longer text is cut and ends in an ellipsis. CSV and print
	 * keep the full text.
	 *
	 * Print stays opt-in: add it through the `true` shorthand or an explicit entry.
	 * It opens the browser print dialog and downloads no file.
	 *
	 * @see {@link GridExportOptions}
	 * @defaultValue `['csv', 'excel']`
	 */
	exportable?: GridExportable<T>

	/**
	 * Lets the user reorder columns by pointer or keyboard across every visible,
	 * non-pinned data column. The non-data, pinned, locked, and hidden columns hold
	 * their position. Commits through `columnOrder`; nothing renders until at
	 * least two columns are reorderable.
	 *
	 * With {@link GridDataProps.columnGroups}, a column dropped next to a member of
	 * its own group reorders the members of the group. A column dropped outside
	 * its group moves the whole group. The ungrouped columns stay after the
	 * groups. The drag then commits through `columnGroups` too.
	 *
	 * `true` prefixes each reorderable header with a grip handle. Pass a
	 * {@link GridColumnReorderOptions} object with `handle: false` to drop that grip, which
	 * makes the whole header the drag handle instead.
	 *
	 * The column menu gives the same moves with no drag (WCAG 2.5.7): "Move
	 * left", "Move right", "Move to start", and "Move to end". "Move left" and
	 * "Move right" name the side on the screen, so a right-to-left grid swaps
	 * them. The column manager gives "Move up", "Move down", "Move to top", and
	 * "Move to bottom" on each row. Its group editor gives the same moves on each
	 * row in a group or in the ungrouped pool, and on each group. A move from a
	 * menu commits through `columnOrder` (and `columnGroups` in the group editor),
	 * and the live region announces the new place, as a drop does.
	 * It is not a drag, so it fires no `onReorderStart` or `onReorderEnd`.
	 * @defaultValue false
	 * @see {@link GridColumnReorderOptions}
	 */
	columnReorder?: boolean | GridColumnReorderOptions

	/**
	 * Enables per-row master-detail: an expandable panel beneath each row
	 * rendering an arbitrary React sub-component. Pass a {@link GridExpandableOptions}
	 * binding with the detail `render`, and add an {@link GridColumn.expander}
	 * column for the disclosure chevron. The panel spans the full row width and
	 * opens over an auto-height transition.
	 *
	 * Renders its own body, so it stands row
	 * {@link GridProps.rowReorder | reorder} down while active, as grouping
	 * does. The {@link GridProps.navigable | cursor} stops once on each open
	 * panel. In a long grid (see {@link GridProps.maxHeight}), the body
	 * windows each row and each open panel,
	 * and each measures its own height. Sorting, filtering, search, selection,
	 * pagination, resizing, and pinning still apply. An open panel is a row of
	 * its own for assistive tech, after its data row. Under pagination it carries
	 * no `aria-rowindex`, so the row indexes of each page stay in step with the
	 * row count.
	 *
	 * Under {@link GridProps.groupBy | row grouping}, each leaf opens its panel
	 * under it. A panel closes with its group, and opens again with the group.
	 * A leaf of a server grouping that `getKey` gives no key has no panel.
	 *
	 * @see {@link GridExpandableOptions}
	 */
	expandable?: GridExpandableOptions<T>

	/**
	 * Enables drag-reordering of rows. Add a {@link GridColumn.handle} column,
	 * usually leading, for the grip. Pass this binding's `onReorder` to commit the
	 * new order back onto your `rows`. The consumer owns the data, so the grid
	 * reports the reordered set rather than mutating it. Each row's grip
	 * drags by pointer or keyboard (`@dnd-kit`), moving the row within the set.
	 * The cell menu gives "Move up" and "Move down" for the same move with no
	 * drag (WCAG 2.5.7). A move from the menu commits through `onReorder` and the
	 * live region announces the new place. It fires no `onReorderStart` or
	 * `onReorderEnd`.
	 *
	 * Reordering is a manual ordering of the natural row order, so the grid stands
	 * it down whenever that order isn't what's shown. The handles then turn inert.
	 * That covers an active column {@link GridProps.sort | sort}, a filtered or
	 * searched view, {@link GridProps.pagination | pagination},
	 * {@link GridProps.infiniteScroll | infinite scroll}, an active row grouping,
	 * {@link GridProps.rowSection | sections}, active
	 * {@link GridProps.expandable | master-detail}, and an empty or loading grid.
	 * Not combinable with column
	 * {@link GridProps.columnReorder} on the same grid (row reorder takes precedence).
	 *
	 * @see {@link GridRowReorderOptions}
	 */
	rowReorder?: GridRowReorderOptions<T>

	/**
	 * Adds a keyboard cell cursor. The grid becomes one tab stop
	 * (`role="grid"`), and its active cell moves with the arrow keys. The cursor
	 * reaches each cell: the header row, the data cells, and the cells of the
	 * selection, actions, drag-handle, and expander columns. ArrowUp from the
	 * first row moves to the header row. Home/End reach the row edges,
	 * Ctrl/Cmd+Home/End the corners of the body, and PageUp/PageDown the page
	 * steps. The cursor is tracked for assistive tech through
	 * `aria-activedescendant`, and ringed on screen.
	 *
	 * The controls in the cells, such as links, buttons, and the selection
	 * checkbox, leave the tab order, so Tab and Shift+Tab leave the grid in one
	 * press. Enter or F2 on a cell that holds controls moves focus to its first
	 * control. Tab then moves through the controls of that cell, and from the
	 * last one out of the grid. A row of fields opens to Tab as a whole: the
	 * new-row slot, and a row with an open editor. Tab moves through its
	 * editors and then its actions, as through a form. Escape gives focus back
	 * to the grid, and the cursor stays on the cell. Focus that goes to a
	 * control by other means, such as a press, moves the cursor to its cell. On
	 * a header cell, Enter sorts the column, Shift+Enter adds the column to the
	 * sort, and F2 moves focus to the controls of the header, such as the sort
	 * button and the resize handle.
	 *
	 * Space on a data cell, and Enter on a data cell with no controls, activate
	 * the active cell's {@link GridDataProps.onCellClick} and the active row's
	 * {@link GridDataProps.onRowClick}, in that order; clicking a cell seats the
	 * cursor there. With a selection column, Space toggles the selection of the
	 * active row and activates nothing, and only Enter activates.
	 *
	 * Only one ring shows at a time. While a control in the active cell has
	 * focus, its own focus ring shows, and the ring of the cell does not.
	 *
	 * A client-grouped grid is a `treegrid`. Each group header row carries
	 * `aria-level` 1, `aria-expanded`, and its place among all the groups
	 * (`aria-posinset`, `aria-setsize`). Each leaf carries `aria-level` 2 and its
	 * place among the leaves of its group. A window renders only some rows, so
	 * the places come from the full set. A group total is not a member of the
	 * set, so it carries no level. A group header, a group total, and an open detail panel
	 * are one stop each. The cursor keeps its column across a stop. On a group header, Enter
	 * or Space toggles the group, ArrowRight opens it or steps into it, and
	 * ArrowLeft closes it. On a detail panel, Enter or F2 moves focus to the
	 * first control in the panel, and Escape gives focus back to the grid.
	 *
	 * The grid reads its computed `direction`. In a right-to-left grid, ArrowLeft
	 * moves to the next column and ArrowRight to the previous one. The group keys
	 * mirror in the same way. Home and End still reach the start and the end of
	 * the row.
	 *
	 * A grid with a click handler ({@link GridDataProps.onRowClick},
	 * {@link GridDataProps.onCellClick}, or their double-click counterparts)
	 * carries the cursor too, so Enter or Space fires the handler. Over a
	 * grouped body, client or manual ({@link GridGroupByOptions.manual}), the grid is
	 * a `treegrid`, and the cursor stops once on each group header. Each group
	 * header row carries `aria-level` 1 and `aria-expanded`, and each leaf
	 * carries `aria-level` 2. A leaf of a leading run of a manual grouping with
	 * no group header carries `aria-level` 1.
	 *
	 * A `grid` or a `treegrid` that cannot edit carries `aria-readonly`.
	 *
	 * The cursor shows its ring as the browser shows `:focus-visible`: a key in
	 * the grid shows it, and a press of a pointer hides it. A click or a tap on a
	 * cell, or on the sort control of a header, seats the cursor with no ring.
	 * The next key moves the cursor from that cell and shows the ring.
	 *
	 * Off by default, so a static table keeps the browser/screen-reader's native
	 * table navigation; opt in for a spreadsheet-style read-only grid.
	 * @defaultValue false
	 */
	navigable?: boolean

	/**
	 * Lets the keyboard cursor hold a rectangular cell range. The range runs from
	 * an anchor cell to the cursor, and its cells carry `data-in-range`.
	 *
	 * - Shift with an arrow key, Home, End, PageUp, or PageDown extends the range.
	 *   Shift with Ctrl/Cmd+Home or Ctrl/Cmd+End extends it to a corner of the grid.
	 * - Shift with a click extends the range to the clicked cell. A drag from a
	 *   data cell makes a range, and near an edge of the scroll region the region
	 *   scrolls. A drag from a touch pointer or from a control in a cell does not.
	 * - A move without Shift ends the range. The first Escape ends the range, and
	 *   the next one clears the cursor.
	 * - Ctrl/Cmd+A on the grid makes the range from the first data cell to the
	 *   last, and the cursor goes to the last cell. A group header, a group total,
	 *   and a detail panel are not cells of the range.
	 * - Ctrl+Space makes the range over the column of the cursor, from the first
	 *   data row to the last (WAI-ARIA APG grid). Without the range, Ctrl+Space
	 *   toggles the row, as Space does.
	 * - Ctrl/Cmd+C on the grid writes the range as TSV, or the active cell with no
	 *   range. A cell reads as export reads it, with the export's formula guard.
	 *   The copy also writes the cells as an HTML table, so a paste into a
	 *   document or a mail keeps the table. A paste into the grid reads the TSV.
	 * - Ctrl/Cmd+V on the grid writes the clipboard's TSV into the range, under
	 *   `editable.session: 'managed'`. One field goes into each cell of the
	 *   range. A block goes side by side into a range that is a whole multiple
	 *   of it. Else the block starts at the top-left cell, or at the active cell
	 *   with no range, and the grid cuts it off at the last column. A grid that
	 *   shows the row of {@link GridEditableOptions.newRow} adds each line after
	 *   the last row through it, one line at a time, as if the user typed the
	 *   line into the row and pressed Enter. Each line waits for the add of the
	 *   line before it. The first refused line stops the paste, and stays in the
	 *   row with its errors. A row that holds an entry of the user takes no
	 *   line. Another grid cuts the block off at the last row. So does a grid
	 *   whose last shown row comes before a next page, rows still to load, or a
	 *   closed group.
	 * - Delete and Backspace on the grid clear the range, or the active cell with
	 *   no range, under `editable.session: 'managed'`. Ctrl/Cmd+X copies as
	 *   Ctrl/Cmd+C does, and then clears. A clear is a paste of empty text: a
	 *   text cell takes `''`, and a number cell, a yes/no cell, or a `Date` cell
	 *   takes `undefined`, unless {@link GridColumn.parse} reads the text.
	 * - Ctrl/Cmd+D fills the range down from its top rows, and Ctrl/Cmd+R fills
	 *   it right from its first columns, under `editable.session: 'managed'`.
	 *   The cell menu of {@link GridDataProps.contextMenu} gives these fills as
	 *   Fill down and Fill right, and also Fill up and Fill left. The source of
	 *   a key or a menu fill is the lines of the range before its first blank
	 *   line, or the first line when no line is blank. Thus a key or a menu item
	 *   continues a series, as a drag of the fill handle does. A key stays the
	 *   browser's when the range is one cell deep in its direction. A press of
	 *   another mouse button in the range, such as the one that opens the menu,
	 *   keeps the range.
	 * - The active cell shows a fill handle on its bottom end corner, under
	 *   `editable.session: 'managed'`. A drag from it grows the range from the
	 *   range, or from the active cell, along the axis of the larger travel. The
	 *   release fills the new cells.
	 *
	 * A paste, a clear, a cut, or a fill is one save and one entry in the
	 * history, through {@link GridEditableOptions.onCommit}. A fill copies the
	 * values of its source cells. A source line of two or more values with a
	 * constant step continues the step: numbers (`1, 2` gives `3`), dates as
	 * `Date` values or `YYYY-MM-DD` strings by days or by months (`Jan 31,
	 * Feb 28` gives `Mar 31`), and text that ends in a whole number (`Item 1,
	 * Item 2` gives `Item 3`). A text series that would go below zero repeats,
	 * and so does a `YYYY-MM-DD` series that would leave the years 0000 to 9999.
	 * A number that is one part of a date or a time, such as the `30` of
	 * `10:30` or of `2026-11-30`, repeats.
	 * {@link GridColumn.parse} reads each
	 * pasted text, and {@link GridColumn.validate} checks each value. A refused
	 * cell goes to {@link GridEditableOptions.onReject}. A paste, a clear, or a
	 * fill skips a cell that cannot edit, a cell of a column with no `field`,
	 * a cell whose editor is open, and a cell that holds a draft. The live
	 * region counts the written and the skipped cells.
	 *
	 * The range covers the body cells of the cursor. A cell of a column with no
	 * value, such as the selection or actions column, copies as an empty field.
	 * The header row, a group header, a group total, a detail panel, and the
	 * new-row slot are not cells of the range. A sort,
	 * a filter, a page change, a change of the groups, or a change of the column
	 * order or visibility ends the range. The live region gives the size and the
	 * corners of the range once it stops changing. The cells take no
	 * `aria-selected`, which the rows keep for {@link GridDataProps.selection}.
	 *
	 * Needs the keyboard cursor: {@link GridDataProps.navigable},
	 * {@link GridDataProps.editable}, or a click handler. With the range on, a
	 * press on a cell starts no text selection.
	 *
	 * Pass a {@link GridRangeOptions} binding to read, seed, or clear the range. The
	 * value names its corners by the row key and the column id. While the
	 * cursor is on a group header, a group total, or a detail panel, the focus
	 * of the value is the data row at that edge of the range. A grid that ends
	 * the range, as a sort does, reports `null`. A controlled owner that keeps
	 * its value keeps the range on the same cells.
	 * @defaultValue false
	 * @see {@link GridRangeOptions}
	 */
	range?: boolean | GridRangeOptions

	/**
	 * Fires when the keyboard cursor moves or clears, with the cell that it sits
	 * on, or with `null`.
	 *
	 * The cursor moves on every arrow key, Home/End, PageUp/PageDown, and on a
	 * click that seats it. {@link GridDataProps.onCellClick} covers the pointer
	 * alone, so a consumer that mirrors the cursor elsewhere could read it only
	 * through `aria-activedescendant`. The payload is the same
	 * {@link GridCellClickContext} the click delivers, so both channels name a
	 * cell the same way. Needs the keyboard cursor:
	 * {@link GridDataProps.navigable}, {@link GridDataProps.editable}, or a click
	 * handler. A grid with none of them has no cursor and stays silent. Mounting
	 * reports nothing.
	 */
	onActiveCellChange?: (cell: GridCellClickContext<T> | null) => void

	/**
	 * Fires when a column-group band collapses or expands, with the ids of the
	 * bands that are collapsed.
	 *
	 * Collapse is grid-owned view state, seeded once from each group's
	 * {@link GridColumnGroup.defaultCollapsed}. It was never reported, so a band
	 * the reader shut stayed shut, with nothing to persist and no way to know. The
	 * {@link GridDataProps.columnGroups} binding cannot carry it: that binding's
	 * `onValueChange` is the group LAYOUT sink, and its own doccomment holds collapse
	 * out of it. Top-level here, so the array shorthand reaches it too. Use it to
	 * persist what the reader collapsed. Mounting reports nothing, whatever
	 * `defaultCollapsed` seeded.
	 */
	onCollapsedChange?: (collapsed: ReadonlySet<string | number>) => void

	/**
	 * Truncates overflowing cell content to a single line with an ellipsis. A
	 * truncated cell shows a tooltip with the full content on hover. Keyboard focus
	 * opens it only in a cell that a pointer went over before. A column supersedes or
	 * disables that tooltip via {@link GridColumn.cellTooltip}. Set `false` to let
	 * cells wrap instead.
	 * @defaultValue true
	 */
	truncate?: boolean

	/** Returns an extra class for a row's `<tr>`, or `undefined` for none; receives the row datum. */
	rowClassName?: (row: T) => string | undefined

	/**
	 * Fires when the user clicks a row, with the row datum and the originating
	 * event. A click that lands on interactive cell content (a button, link,
	 * input, or the selection checkbox) is ignored, so per-row controls keep
	 * working. Place primary actions in an interactive cell rather than relying
	 * on the row click alone for the clearest screen-reader semantics.
	 *
	 * @remarks A row handler turns the keyboard cursor on (see
	 * {@link GridDataProps.navigable}). The grid is one Tab stop, and Space on a
	 * cell of the row fires the handler. Enter fires it too, unless the grid has
	 * a double-click handler, which Enter then fires (see
	 * {@link GridDataProps.onRowDoubleClick}). In a grid with a selection
	 * column, Space toggles the selection of the row, and does not fire this
	 * handler. Thus, with a double-click handler too, no key fires it there. Put
	 * that action in an interactive cell.
	 */
	onRowClick?: GridRowClick<T>

	/**
	 * Fires when the user clicks a data cell, with the {@link GridCellClickContext}
	 * and the originating event. That context carries the row datum, its key, the
	 * column id, and the cell's value. The value is the column's
	 * {@link GridColumn.value} accessor, else the row field named by the column
	 * id. Fires ahead of
	 * {@link GridDataProps.onRowClick} on the same click. The
	 * interactive-content guard of `onRowClick` applies, and a click on a
	 * non-data cell (selection, actions, drag handle, expander) is ignored.
	 *
	 * @remarks A cell handler turns the keyboard cursor on (see
	 * {@link GridDataProps.navigable}). The grid is one Tab stop, and Space on
	 * the active data cell fires the handler, which is the keyboard peer of the
	 * pointer click. Enter fires it too, unless the grid has a double-click
	 * handler, which Enter then fires. In a grid with a selection column, Space
	 * toggles the selection of the row, as for
	 * {@link GridDataProps.onRowClick}.
	 */
	onCellClick?: GridCellClick<T>

	/**
	 * Fires when the user double-clicks a row, with the row datum and the
	 * originating event. It is a secondary "open" affordance layered over a primary
	 * {@link GridDataProps.onRowClick}. Per the DOM's event order a double-click
	 * also fires the single-click handlers twice first; keep the two actions
	 * compatible. The interactive-content guard of `onRowClick` applies.
	 *
	 * @remarks A double-click handler turns the keyboard cursor on too (see
	 * {@link GridDataProps.navigable}). Enter on the active cell fires this, so
	 * the action has a keyboard route.
	 * Space fires the single-click handlers, as in a file manager, where a click
	 * selects and a double-click opens. With no single-click handler, Space fires
	 * this too.
	 */
	onRowDoubleClick?: GridRowClick<T>

	/**
	 * Fires when the user double-clicks a data cell, with the
	 * {@link GridCellClickContext} and the originating event. It is the cell-level
	 * counterpart of {@link GridDataProps.onRowDoubleClick}, fired ahead of it on
	 * the same double-click.
	 *
	 * @remarks A double-click handler turns the keyboard cursor on too (see
	 * {@link GridDataProps.navigable}). Enter on the active data cell fires
	 * this, then
	 * {@link GridDataProps.onRowDoubleClick}, so the action has a keyboard route.
	 * Space fires the single-click handlers. With no single-click handler, Space
	 * fires this too.
	 */
	onCellDoubleClick?: GridCellClick<T>

	/**
	 * Human-readable name for a row; labels its selection checkbox
	 * ("Select {label}"). An editable grid also names the row with it when a
	 * save is announced ("Name updated for {label}"). Without it, the grid names
	 * the row by its key.
	 */
	rowLabel?: (row: T) => string

	/**
	 * Header configuration. A `position` of `'sticky'` pins the header row while
	 * the body scrolls, forcing a scroll wrapper around the table.
	 *
	 * @see {@link GridHeaderOptions}
	 */
	header?: GridHeaderOptions

	/**
	 * Footer configuration: an opt-in summary bar below the table. It holds a
	 * row-count total, a selected-row count, and a custom content slot. Each one
	 * renders only when enabled. Independent of {@link GridDataProps.pagination}, whose own
	 * footer sits beneath this bar when both are set. Omit for no footer.
	 *
	 * @see {@link GridFooterOptions}
	 */
	footer?: GridFooterOptions

	/**
	 * Puts the table in a scroll region, and caps the height of that region. A
	 * fixed CSS length (`'320px'`, `'50vh'`), or `'fill'` to take the box of the
	 * consumer. Under `'fill'` the grid stretches to the height of its parent, and
	 * the scroll region flexes to the remainder under the toolbar. The grid
	 * therefore sizes correctly inside any CSS-sized parent.
	 * A *percentage* can't bind, because the wrapper of the grid has an automatic
	 * height. So `'100%'` caps nothing, and the grid warns in dev. Use `'fill'`
	 * instead.
	 *
	 * Under `maxHeight`, a grid of more than 100 rows renders only the rows in
	 * view, plus overscan, and so does a grid with
	 * {@link GridDataProps.infiniteScroll}. The region of such a grid is never
	 * taller than the screen, so a parent with no height still bounds it. A
	 * paged grid renders its page whole (see `pagination`, which `'fill'`
	 * turns on). A long grid with {@link GridDataProps.rowReorder} renders each
	 * row, because a drag passes each row, and so does a grid that prints. Infinite
	 * scroll always windows, so row reorder stands down under it.
	 *
	 * Until a row measures, the window counts each row that it does not render at
	 * the height that CSS gives a row of one line, or a row with a detail
	 * expander. The server paint thus has the scroll height of those rows. A row
	 * with taller content, such as a badge, changes the scroll height when it
	 * measures.
	 *
	 * @remarks A grouped grid ({@link GridDataProps.groupBy}), client or
	 * manual, and a master-detail grid ({@link GridDataProps.expandable}) also
	 * take a window. Each row then measures its own height, so a group header, a
	 * total, and a detail panel can differ from the first row. The window changes
	 * these behaviors of those grids:
	 *
	 * - A row outside the window unmounts, unless it holds the cursor or the focus.
	 * - A closed detail panel unmounts, so it loses its state.
	 * - The table gets `role="table"`, with `aria-rowcount` over every row and an
	 *   `aria-rowindex` on each rendered row.
	 * - A group expands with an animation only over the rows that fit in one
	 *   viewport. The other rows show at once.
	 * - A group or a detail panel above the viewport opens and closes at once.
	 *
	 * The keyboard cursor ({@link GridDataProps.navigable}) stays on under each
	 * window. Without `maxHeight`, a grid with
	 * {@link GridDataProps.infiniteScroll} fills the box of its parent, and any
	 * other grid renders each row. A sticky header alone gives a scroll region
	 * with no cap, so it does not window.
	 */
	maxHeight?: string

	/**
	 * Replaces the body with a loading skeleton and marks the table `aria-busy`.
	 * @defaultValue false
	 */
	loading?: boolean

	/** Marks individual rows as loading, applying a per-row loading treatment; distinct from the whole-grid {@link GridDataProps.loading}. */
	isRowLoading?: (row: T) => boolean

	/**
	 * Content shown in place of the body when no row shows and `loading` is
	 * false.
	 * @defaultValue A "No items" message, in the language of the reader. A "No
	 * results" message when a client search or filter hides each row of
	 * `rows`. The same message when a `manual` search or filter is active.
	 */
	empty?: ReactNode

	/**
	 * Error state shown in place of the body. It covers a failed data fetch, where
	 * there are no rows to render but the cause isn't "no items". Takes
	 * precedence over `empty` and is hidden while `loading`. Pass a node (e.g. an
	 * `Alert` with a retry control) to render it, or `true` for a default error
	 * `Alert`. Omit (or `false`) to fall back to the `empty` slot. When a focused
	 * control of the slot leaves, as a retry control does when the retry loads,
	 * the `<table>` takes the focus.
	 */
	error?: ReactNode

	/**
	 * Loads more rows as the scroll nears the end of the loaded rows. A grid
	 * with infinite scroll always renders only the rows in view (see
	 * {@link GridDataProps.maxHeight}), so its scroll region fills the box of the
	 * parent unless `maxHeight` gives a cap. Infinite scroll stands down while a
	 * column groups the rows, and with {@link GridDataProps.rowSection}.
	 *
	 * @see {@link GridInfiniteScrollOptions} for the binding, including the firing
	 * invariant and `rowCount`.
	 */
	infiniteScroll?: GridInfiniteScrollOptions

	/**
	 * Renders only the rows in view, plus overscan. `Grid` sets it from its
	 * row count (see {@link GridDataProps.maxHeight}). A pagination that stays
	 * after the grouping gates stands it down.
	 */
	windowed?: boolean

	/**
	 * Props spread onto the underlying `<table>` element. Use to attach a ref,
	 * keyboard handlers, or ARIA attributes (e.g. `role="grid"`) directly to
	 * the semantic element.
	 */
	tableProps?: TableElementProps

	/**
	 * Bakes per-row inline editing into the grid. Supply an
	 * {@link GridEditableOptions}: which rows are editable and a commit sink. A row
	 * in the editable set puts all of its editable cells into edit mode at once.
	 * Edits stage live, and removing the row from the set saves its changed cells
	 * as one batch. A column binds to a row property via {@link GridColumn.field}.
	 * The editor is inferred from the value's primitive type, unless the column
	 * supplies an {@link GridColumn.editCell} slot.
	 *
	 * Set {@link GridEditableOptions.session} to `'managed'` for grid-owned edit
	 * sessions. Double-clicking an editable cell starts its row's edit, as do
	 * Enter on the keyboard cursor's active cell and a double tap on a cell. An editor's Enter saves the row,
	 * and Escape abandons it. Such a session can narrow to the entered cell
	 * rather than its whole row through {@link GridEditableOptions.scope}. Omit for
	 * a read-only grid.
	 *
	 * Under manual grouping ({@link GridGroupByOptions.manual}), the leaves edit as
	 * flat rows do, and a commit names each leaf by its key.
	 */
	editable?: GridEditableOptions

	/** Receives the commands of the grid, such as {@link GridHandle.undo}. */
	ref?: Ref<GridHandle>

	/** Extra class merged onto the underlying `<table>` element. */
	className?: string

	/** The grid renders from `columns`/`rows`, not JSX children. */
	children?: never
}

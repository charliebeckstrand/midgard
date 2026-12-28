'use client'

import type { ReactNode } from 'react'
import { memo, use, useCallback, useMemo } from 'react'
import { Alert } from '../../components/alert'
import { TableBody, TableEmpty } from '../../components/table'
import { useIntl } from '../../primitives/intl/context'
import { intlMessages } from '../../primitives/intl/intl-messages'
import { MotionRoot } from '../../primitives/motion'
import { GridReorderKitContext } from './context'
import { hasErrorSlot } from './engine/grid-data/guards'
import type { GridManualGroupSegment } from './engine/grid-group/segments'
import type { GridGroup } from './engine/grid-group/tree'
import type { GridItemSource, GridSections } from './engine/grid-items/items'
import { NO_MOTIONS, gridItems, groupTotaled } from './engine/grid-items/items'
import { gridMessages } from './engine/grid-messages'
import { ariaRowIndex } from './engine/grid-row/shell'
import type { GridGroupByOptions, GridGroupHeaderRow } from './grid-data-types'
import { GridInfiniteScrollEmpty } from './grid-infinite-scroll-trailer'
import type { GridItemRowContext } from './grid-item-utilities'
import { renderItemRow } from './grid-item-utilities'
import type { GridRowsProps } from './grid-row'
import type { GridRowGroupPresentation } from './grid-row-group-types'
import { GridSkeletonRows } from './grid-skeleton-cells'
import { GridWindowBody } from './grid-window-body'
import { useGridCursorOrder } from './use-grid-cursor-order'
import type { GridWindowOptions } from './use-grid-window'

/** Props for {@link GridBodyRows}. @internal */
type GridBodyRowsProps<T> = Omit<GridItemRowContext<T>, 'motions'> & {
	/** What the body shows. */
	source: GridItemSource<T>
}

/**
 * The rows of a Grid body without a window. It renders every item of its source (see
 * `gridItems`), and gives their order to the cursor. The rows of a closed
 * group or panel stay mounted as `closed` items, and each animates open and
 * closed with its group or panel. The collapse therefore plays reliably, rather
 * than relying on `AnimatePresence` to track a table row's exit.
 *
 * A flat body wraps its rows in the root of the layout motion of a sort, and
 * in the sortable context of a row reorder. Both wrap a list of data rows
 * only, so a grouped, a sectioned, or a master-detail body takes neither.
 *
 * @internal
 */
function GridBodyRows<T>({ source, ...shared }: GridBodyRowsProps<T>) {
	const context: GridItemRowContext<T> = { ...shared, motions: NO_MOTIONS }

	const props = context.rowsProps

	// The drag and drop module, or `null` until it is loaded. The rows then render at rest.
	const reorderKit = use(GridReorderKitContext)

	const items = useMemo(
		() => gridItems(source, { keepCollapsed: true, motions: NO_MOTIONS }),
		[source],
	)

	const flat = source.kind === 'flat'

	// A flat body gives no order, so the cursor walks the data rows.
	useGridCursorOrder(flat ? null : items, context.toggleCursor)

	const rows = items.map((item) => renderItemRow(item, context, {}))

	if (!flat) return <TableBody>{rows}</TableBody>

	// Sort-animated rows load layout projection through one root for the body. The
	// root renders no element, so it nests inside `<tbody>`.
	const body = props.animateSortRows ? <MotionRoot layout>{rows}</MotionRoot> : rows

	// When rows are drag-reorderable, the sortable context of the drag and drop
	// module wraps them (its `<DndContext>` sits outside the `<table>`, provided
	// by the grid). A DOM-less fragment, so it nests inside `<tbody>` without
	// adding an element.
	return (
		<TableBody>
			{props.rowReorderActive && reorderKit ? (
				<reorderKit.RowSortableScope>{body}</reorderKit.RowSortableScope>
			) : (
				body
			)}
		</TableBody>
	)
}

/** Props for {@link GridBody}. @internal */
type GridBodyProps<T> = GridRowsProps<T> & {
	loading: boolean
	empty: ReactNode
	/**
	 * The count of the rows that the grid got, before a client search or
	 * filter. When a search or a filter hides each of them, the default content
	 * of the empty body says "No results", as the live region of the grid does,
	 * and not "No items".
	 */
	sourceCount: number
	/**
	 * Whether a server-side search or column filter narrows the rows. An empty
	 * body then also says "No results".
	 */
	narrowed: boolean
	/** Error-state node shown in place of the body; `true` for a default alert. Takes precedence over `empty`. */
	error: ReactNode
	/**
	 * The groups in display order, each with all of its leaves, when grouping is
	 * active; `null` otherwise. The order of the row manager is already applied.
	 * Rendered in place of the flat row map, group headers as full-width
	 * disclosure rows.
	 */
	groups: GridGroup<T>[] | null
	/** Opens or closes a group, by its id. */
	toggleGroup: (id: string) => void
	/**
	 * The segments of a manual grouping, in the order that the body shows them
	 * (see `shownManualSegments`), or `null` outside manual grouping. One list
	 * for each change of the rows or of the sort of the grouped column, so a
	 * body render that keeps both builds no new cursor order.
	 */
	manualSegments: GridManualGroupSegment<T>[] | null
	/**
	 * Manual-grouping body wiring, or `null` outside manual grouping: the
	 * group-header resolver, the expanded key set, and the toggle that writes it
	 * back through the binding.
	 */
	manualGroup: {
		groupRow: (row: T) => GridGroupHeaderRow | null
		expanded: ReadonlySet<string | number>
		toggle: (key: string | number) => void
	} | null
	/** The grouped column id, read for each group header's value; `null` when ungrouped. */
	groupColumnId: string | number | null
	/** Group-header label override from the {@link GridGroupByOptions} binding, if any. */
	groupLabel: GridGroupByOptions['header']
	/** Append a per-group total row under each group's leaves; effective only while columns aggregate. */
	groupTotalRow: boolean | undefined
	/**
	 * The row manager's overlay presentation, or `null` when the grid isn't
	 * client-grouped. The body reads the per-group color, which tints the rail.
	 */
	rowGroupPresentation: GridRowGroupPresentation | null
	/** The sections of the rows (see `GridDataProps.rowSection`), or `null` when no section shows. */
	sections: GridSections<T> | null
	/** The window wiring, or `null` when the grid isn't windowed. */
	virtualize: GridWindowOptions | null
	/** Whether the backend pages the rows of a server grouping (see `GridItemSource`). */
	paged: boolean
}

/**
 * What the body shows (see `GridItemSource`): the segments of a server
 * grouping, the client groups, the rows with their panels, the rows in
 * sections, or the rows. One source for each change of its parts, so a body
 * render that keeps them builds no new item list. @internal
 */
function useBodySource<T>(props: GridBodyProps<T>): GridItemSource<T> {
	const { rows, rowKeys, groups, manualSegments, manualGroup, expansion, sections, paged } = props

	const totaled = groupTotaled(props.groupTotalRow, props.visibleColumns)

	const manualExpanded = manualGroup?.expanded

	const expanded = expansion?.expanded

	const isRowExpandable = expansion?.isRowExpandable

	const indexed = expansion?.indexed ?? false

	return useMemo((): GridItemSource<T> => {
		const details = expanded && isRowExpandable ? { expanded, isRowExpandable, indexed } : null

		if (manualSegments && manualExpanded) {
			return { kind: 'manual', segments: manualSegments, expanded: manualExpanded, paged, details }
		}

		if (groups) return { kind: 'grouped', groups, totaled, details }

		if (details) return { kind: 'detail', rows, rowKeys, expansion: details }

		if (sections) return { kind: 'sectioned', rows, rowKeys, sections }

		return { kind: 'flat', rows, rowKeys }
	}, [
		manualSegments,
		manualExpanded,
		paged,
		groups,
		totaled,
		expanded,
		isRowExpandable,
		indexed,
		sections,
		rows,
		rowKeys,
	])
}

/**
 * The body of a grid that shows no row: the `empty` slot. When a search or a
 * filter hides each row, the default content says "No results".
 *
 * An infinite-scroll grid also keeps its trailer and its viewport fill here
 * (see `GridInfiniteScrollEmpty`). A failed first load pre-empts the slot, as
 * the `error` of the grid does: the cause is not "no items". With no loaded row
 * and no error, the slot stands alone.
 *
 * @internal
 */
function GridEmptyBody<T>({
	visibleColumns,
	empty,
	sourceCount,
	narrowed,
	virtualize,
	pinning,
	rowIndexOffset,
}: GridBodyProps<T>) {
	const intl = useIntl()

	const infiniteScroll = virtualize?.infiniteScroll

	const loaded = sourceCount > 0

	const failed = hasErrorSlot(infiniteScroll?.error)

	return (
		<>
			{(loaded || !failed) && (
				<TableEmpty columns={visibleColumns.length}>
					{empty === undefined && (loaded || narrowed) ? (
						<Alert
							variant="soft"
							title={intl.formatMessage(intlMessages.noResults)}
							className="w-full"
						/>
					) : (
						empty
					)}
				</TableEmpty>
			)}

			{infiniteScroll && (loaded || failed) && (
				<GridInfiniteScrollEmpty<T>
					infiniteScroll={infiniteScroll}
					loadedCount={sourceCount}
					scrollRef={virtualize.scrollRef}
					columns={visibleColumns}
					pinning={pinning}
					ariaRowIndex={ariaRowIndex(rowIndexOffset, 0)}
				/>
			)}
		</>
	)
}

/**
 * Body for {@link Grid}. It branches between the loading skeleton, the error
 * slot, the `empty` slot, and the item list of its source (see
 * `gridItems`), which it renders whole or through a window.
 *
 * @internal
 */
function GridBodyImpl<T>(props: GridBodyProps<T>) {
	const {
		loading,
		rows,
		visibleColumns,
		sourceCount,
		error,
		manualSegments,
		manualGroup,
		groupColumnId,
		virtualize,
		pinning,
		toggleGroup,
	} = props

	const intl = useIntl()

	const source = useBodySource(props)

	const manualToggle = manualGroup?.toggle ?? null

	// The cursor opens a client group by its id, and a server group by its key.
	const toggleCursor = useCallback(
		(key: string | number) => (manualToggle ? manualToggle(key) : toggleGroup(String(key))),
		[manualToggle, toggleGroup],
	)

	if (loading) {
		return (
			<TableBody>
				<GridSkeletonRows columns={visibleColumns} pinning={pinning} />
			</TableBody>
		)
	}

	// An error state pre-empts the empty slot: a failed fetch has no rows, but the
	// cause isn't "no items". `true` renders a default error alert.
	if (hasErrorSlot(error)) {
		return (
			<TableEmpty columns={visibleColumns.length}>
				{error === true ? (
					<Alert
						severity="error"
						variant="soft"
						icon={false}
						title={intl.formatMessage(gridMessages.loadFailed)}
						className="w-full"
					/>
				) : (
					error
				)}
			</TableEmpty>
		)
	}

	// A server grouping shows its segments before the empty gate: `rows` carries
	// only the leaves, and a fully collapsed server-grouped grid holds headers
	// alone.
	const manualShown = manualSegments !== null && manualSegments.length > 0

	if (!manualShown && rows.length === 0) return <GridEmptyBody<T> {...props} />

	const context: Omit<GridItemRowContext<T>, 'motions'> = {
		rowsProps: props,
		groupColumnId,
		header: props.groupLabel,
		totaled: source.kind === 'grouped' && source.totaled,
		presentation: props.rowGroupPresentation,
		toggleCursor,
	}

	// The windowed body paints a first window before its scroller measures in a
	// server render and in the hydration render (see `GridWindowRows`).
	if (virtualize) {
		return (
			<GridWindowBody<T>
				key={source.kind}
				{...context}
				source={source}
				virtualize={virtualize}
				loadedCount={sourceCount}
			/>
		)
	}

	return <GridBodyRows<T> {...context} source={source} />
}

/**
 * Memoized {@link GridBodyImpl}. A render of the grid that changes no prop of the
 * body, such as a move of the cursor or a render of the parent, does not walk
 * the rows again. @internal
 */
export const GridBody = memo(GridBodyImpl) as typeof GridBodyImpl

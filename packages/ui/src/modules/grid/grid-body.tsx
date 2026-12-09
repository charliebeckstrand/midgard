'use client'

import type { ReactNode } from 'react'
import { memo, useCallback, useMemo } from 'react'
import { Alert } from '../../components/alert'
import { TableBody, TableEmpty } from '../../components/table'
import { useIntl } from '../../primitives/intl/context'
import { hasErrorSlot } from './engine/grid-data/guards'
import type { GridManualGroupSegment } from './engine/grid-group/segments'
import type { GridGroup } from './engine/grid-group/tree'
import type { GridBodySource } from './engine/grid-items/items'
import { groupTotaled } from './engine/grid-items/items'
import { gridMessages } from './engine/grid-messages'
import type { GridGroupBy, GridGroupHeaderRow } from './grid-data-types'
import type { GridItemsRender } from './grid-items-body'
import { GridItemsBody } from './grid-items-body'
import { GridItemsWindow } from './grid-items-window'
import type { GridRowsProps } from './grid-row'
import type { GridRowGroupPresentation } from './grid-row-group-types'
import { GridSkeletonRows } from './grid-skeleton-cells'
import type { GridRowWindow } from './use-grid-item-window'

/** Props for {@link GridBody}. @internal */
type GridBodyProps<T> = GridRowsProps<T> & {
	loading: boolean
	empty: ReactNode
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
	/** Group-header label override from the {@link GridGroupBy} binding, if any. */
	groupRenderHeader: GridGroupBy['renderHeader']
	/** Append a per-group total row under each group's leaves; effective only while columns aggregate. */
	groupTotalRow: boolean | undefined
	/**
	 * The row manager's overlay presentation, or `null` when the grid isn't
	 * client-grouped. The body reads the per-group color, which tints the rail.
	 */
	rowGroupPresentation: GridRowGroupPresentation | null
	/** The window wiring, or `null` when the grid isn't windowed. */
	virtualize: GridRowWindow | null
	/** Whether the backend pages the rows of a server grouping (see `GridBodySource`). */
	paged: boolean
}

/**
 * What the body shows (see `GridBodySource`): the segments of a server
 * grouping, the client groups, the rows with their panels, or the rows. One
 * source for each change of its parts, so a body render that keeps them builds
 * no new item list. @internal
 */
function useBodySource<T>(props: GridBodyProps<T>): GridBodySource<T> {
	const { rows, rowKeys, groups, manualSegments, manualGroup, expansion, paged } = props

	const totaled = groupTotaled(props.groupTotalRow, props.visibleColumns)

	const manualExpanded = manualGroup?.expanded

	const expanded = expansion?.expanded

	const rowExpandable = expansion?.rowExpandable

	const indexed = expansion?.indexed ?? false

	return useMemo((): GridBodySource<T> => {
		if (manualSegments && manualExpanded) {
			return { kind: 'manual', segments: manualSegments, expanded: manualExpanded, paged }
		}

		if (groups) return { kind: 'grouped', groups, totaled }

		if (expanded && rowExpandable) {
			return { kind: 'detail', rows, rowKeys, expansion: { expanded, rowExpandable, indexed } }
		}

		return { kind: 'flat', rows, rowKeys }
	}, [
		manualSegments,
		manualExpanded,
		paged,
		groups,
		totaled,
		expanded,
		rowExpandable,
		indexed,
		rows,
		rowKeys,
	])
}

/**
 * Body for {@link Grid}. It branches between the loading skeleton, the error
 * slot, the `empty` slot, and the item list of its source (see
 * `gridBodyItems`), which it renders whole or through a window.
 *
 * @internal
 */
function GridBodyImpl<T>(props: GridBodyProps<T>) {
	const {
		loading,
		rows,
		visibleColumns,
		empty,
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

	if (!manualShown && rows.length === 0) {
		return <TableEmpty columns={visibleColumns.length}>{empty}</TableEmpty>
	}

	const context: Omit<GridItemsRender<T>, 'motions'> = {
		rowsProps: props,
		groupColumnId,
		renderHeader: props.groupRenderHeader,
		totaled: source.kind === 'grouped' && source.totaled,
		presentation: props.rowGroupPresentation,
		toggleGroup,
		toggleManual: manualToggle,
		toggleCursor,
	}

	// The windowed body paints a first window before its scroller measures in a
	// server render and in the hydration render (see `GridWindowBody`).
	if (virtualize) {
		return (
			<GridItemsWindow<T> key={source.kind} {...context} source={source} rowWindow={virtualize} />
		)
	}

	return <GridItemsBody<T> {...context} source={source} />
}

/**
 * Memoized {@link GridBodyImpl}. A render of the grid that changes no prop of the
 * body, such as a move of the cursor or a render of the parent, does not walk
 * the rows again. @internal
 */
export const GridBody = memo(GridBodyImpl) as typeof GridBodyImpl

'use client'
import type { ReactElement } from 'react'
import { memo } from 'react'
import { TableCell, TableRow } from '../../components/table'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { k } from '../../recipes/kata/grid'
import { rangeKeys } from '../../utilities/range-keys'
import { useGridNavContext } from './context'
import { aggregateLabelSpan, hasAggregation } from './engine/grid-aggregate'
import { MANUAL_GROUP_PLACEHOLDER_ROWS } from './engine/grid-constants'
import { pinnedSpanProps } from './engine/grid-pin/styles'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { GridAggregateCells } from './grid-aggregate-cells'
import type { GridGroupBy, GridGroupHeaderRow } from './grid-data-types'
import { GridGroupDisclosure } from './grid-group-disclosure'
import { GridNavCell } from './grid-nav-cell'
import { GridSkeletonCells } from './grid-skeleton-cells'
import type { GridColumn } from './types'
import { useGridNavStopProps } from './use-grid-nav-stop-props'

/** Props for {@link GridManualGroupRow}. @internal */
type GridManualGroupRowProps<T> = {
	/** The consumer-supplied group-header row datum, carrying the backend's aggregates. */
	row: T
	/** The row's {@link GridGroupHeaderRow} descriptor: group key, shared value, child count. */
	info: GridGroupHeaderRow
	/** The visible columns, in render order: the label span and aggregate cells derive from them. */
	columns: GridColumn<T>[]
	/** The grouped column id, threaded to a `renderHeader` override's context. */
	columnId: string | number
	/** Header-label override; falls back to `value (count)`. */
	renderHeader: GridGroupBy['renderHeader']
	/** Whether this group is expanded (its key is in the binding's expanded set). */
	expanded: boolean
	/** Toggles the group's expansion through the binding. */
	toggle: (key: string | number) => void
	/** Frozen-column controls, so the cells over a pinned column stick like its data cells. `null` when none. */
	pinning: GridColumnPinning | null
	/**
	 * The key of the header in the order of the cursor (see `manualCursorRows`),
	 * or `undefined` for a header that `getKey` gives no key. Such a header is no
	 * stop, and its disclosure button stays in the tab order.
	 */
	navKey: string | undefined
}

/**
 * A manual-mode group-header row, with the same disclosure chrome as the client
 * {@link GridGroupRow}. The group's value and child count (`Developer (3)`) sit
 * at the start. A chevron at the trailing edge points right while collapsed and
 * down while expanded. Every figure comes
 * from the consumer's row rather than the engine. The label reads the
 * {@link GridGroupHeaderRow} descriptor (the backend's child count), and
 * expansion is the binding's controlled key set. Once any column aggregates,
 * each aggregated column's cell shows the backend value carried on the group row
 * itself. The label span ends at a frozen boundary, so each cell over a frozen
 * column sticks with that column (see `aggregateLabelSpan`).
 *
 * The cursor makes the table a treegrid, and the header one stop of its order
 * (see `manualCursorRows`), as on a client group header. The keys of the
 * cursor open and close the group.
 *
 * @internal
 */
function GridManualGroupRowImpl<T>({
	row,
	info,
	columns,
	columnId,
	renderHeader,
	expanded,
	toggle,
	pinning,
	navKey,
}: GridManualGroupRowProps<T>) {
	const stopProps = useGridNavStopProps(navKey ?? '')

	// The cursor makes a manually grouped grid a treegrid. The header is its top level.
	const tree = useGridNavContext().enabled

	const aggregated = hasAggregation(columns)

	const span = aggregated ? aggregateLabelSpan(columns, pinning) : columns.length

	const pinned = pinnedSpanProps(pinning, columns.slice(0, span))

	return (
		<TableRow
			data-group-row
			data-expanded={dataAttr(expanded)}
			aria-level={tree ? 1 : undefined}
			aria-expanded={tree ? expanded : undefined}
		>
			<TableCell
				{...(navKey === undefined ? undefined : stopProps)}
				colSpan={span}
				className={cn(k.row.group.rail.neutral, k.row.group.cell, k.nav.cell, pinned.className)}
				style={pinned.style}
				data-grid-pin={pinned.pin}
			>
				<GridGroupDisclosure
					value={info.value}
					count={info.count}
					columnId={columnId}
					renderHeader={renderHeader}
					expanded={expanded}
					onToggle={() => toggle(info.key)}
				/>
				{navKey !== undefined && <GridNavCell stop={navKey} />}
			</TableCell>

			{aggregated && (
				<GridAggregateCells columns={columns} headerRow={row} from={span} pinning={pinning} />
			)}
		</TableRow>
	)
}

/**
 * Memoized {@link GridManualGroupRowImpl}. A body render that leaves the header's props as they were does not render it again. @internal
 */
export const GridManualGroupRow = memo(GridManualGroupRowImpl) as typeof GridManualGroupRowImpl

/**
 * Placeholder skeleton rows for an expanded manual group whose children are
 * still loading. The group opened the instant its header was toggled, and while
 * the consumer's {@link GridGroupBy.onGroupExpand} fetch is in flight these fill
 * the gap. They are {@link GridSkeletonCells}, the same silhouette the whole-grid
 * loading body draws, so the children arrive in the shape they load into.
 * Rendered `min(count, cap)` deep (see {@link MANUAL_GROUP_PLACEHOLDER_ROWS}),
 * so an enormous group shows a brief affordance rather than thousands of rows.
 * They are `aria-hidden` as a transient filler, like the infinite-scroll pending
 * row. The leading cell carries the group rail, so the loading rows sit under
 * the group as its children will.
 *
 * @internal
 */
export function GridManualGroupPlaceholderRows<T>({
	columns,
	count,
	pinning,
}: {
	/** The visible columns; each takes one skeleton cell per placeholder row. */
	columns: GridColumn<T>[]
	/** The group's backend child count; sets how many placeholders show (capped). */
	count: number
	/** Frozen-column controls, so a pinned column's placeholder sticks like its data cells. `null` when none. */
	pinning: GridColumnPinning | null
}): ReactElement[] {
	const rows = Math.min(count, MANUAL_GROUP_PLACEHOLDER_ROWS)

	return rangeKeys(rows, 'group-placeholder').map((rowKey) => (
		<TableRow key={rowKey} data-group-placeholder aria-hidden="true">
			<GridSkeletonCells
				columns={columns}
				pinning={pinning}
				leadingClassName={k.row.group.rail.neutral}
			/>
		</TableRow>
	))
}

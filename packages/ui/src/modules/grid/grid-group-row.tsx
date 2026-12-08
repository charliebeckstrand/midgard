'use client'
import { memo } from 'react'
import { TableCell, TableRow } from '../../components/table'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import type { PaletteColor } from '../../core/recipe/colors'
import { k } from '../../recipes/kata/grid'
import { useGridNavContext } from './context'
import { aggregateLabelSpan, hasAggregation } from './engine/grid-aggregate'
import type { GridGroup } from './engine/grid-group/tree'
import { groupItemKey } from './engine/grid-items/items'
import { pinnedSpanProps } from './engine/grid-pin/styles'
import type { GridTreePlace, GridWindowRowProps } from './engine/grid-row/shell'
import { treeRowProps } from './engine/grid-row/shell'
import type { GridColumnPinning } from './engine/grid-table/pinning-view'
import { GridAggregateCells } from './grid-aggregate-cells'
import type { GridGroupBy } from './grid-data-types'
import { GridGroupDisclosure } from './grid-group-disclosure'
import { GridNavCell } from './grid-nav-cell'
import type { GridColumn } from './types'
import { useGridNavStopProps } from './use-grid-nav-stop-props'

/** Props for {@link GridGroupRow}. @internal */
type GridGroupRowProps<T> = {
	/** The group this row heads. */
	group: GridGroup<T>
	/** Opens or closes a group, by its id. */
	onToggle: (id: string) => void
	/** The visible columns, in render order: the label span and aggregate cells derive from them. */
	columns: GridColumn<T>[]
	/** The grouped column id, which a `renderHeader` override receives. */
	columnId: string | number
	/** Header-label override; falls back to `value (count)`. */
	renderHeader: GridGroupBy['renderHeader']
	/** The group's overlay color: colors the leading rail; `undefined` leaves it neutral. */
	color?: PaletteColor
	/** Whether the group has a total row. Its expanded header then leaves the figures to that row. */
	totaled: boolean
	/** Frozen-column controls, so the cells over a pinned column stick like its data cells. `null` when none. */
	pinning: GridColumnPinning | null
} & Required<GridTreePlace> &
	GridWindowRowProps

/**
 * A group-header row carrying a bare disclosure button that toggles the group's
 * expansion. The group's shared value and row count (`Developer (3)`) sit at the
 * start. A chevron at the trailing edge points right while collapsed and down
 * while expanded. A
 * {@link GridGroupBy.renderHeader} override replaces the value/count label; the
 * toggle and chevron stay. Without aggregation the row is one full-width cell.
 * Once any column aggregates, the label spans only the columns before the first
 * aggregated one, and each aggregated column carries the group's figure. A
 * collapsed group therefore still reads its totals off its header. When the
 * group has a total row, the figures show in one place only: on the header
 * while the group is collapsed, and on the total row while it is expanded. The
 * label span ends at a frozen boundary, so each cell over a frozen column
 * sticks with that column (see `aggregateLabelSpan`).
 *
 * @internal
 */
function GridGroupRowImpl<T>({
	group,
	onToggle,
	columns,
	columnId,
	renderHeader,
	color,
	totaled,
	pinning,
	place,
	setSize,
	...windowRow
}: GridGroupRowProps<T>) {
	const { expanded, value } = group

	// The group size, after the filters, since filtering prunes the leaves.
	const count = group.leaves.length

	const aggregated = hasAggregation(columns)

	const span = aggregated ? aggregateLabelSpan(columns, pinning) : columns.length

	const pinned = pinnedSpanProps(pinning, columns.slice(0, span))

	const navKey = groupItemKey(group.id)

	const stopProps = useGridNavStopProps(navKey)

	// The cursor makes a client-grouped grid a treegrid. The header is its top level.
	const tree = useGridNavContext().enabled

	return (
		// `data-group-key` (the text key of the group) lets the group-header
		// context menu resolve the right-clicked group for the row manager and its
		// color/expand items.
		<TableRow
			{...windowRow}
			data-group-row
			data-group-key={group.key}
			data-expanded={dataAttr(expanded)}
			{...treeRowProps(tree, 1, { place, setSize })}
			aria-expanded={tree ? expanded : undefined}
		>
			<TableCell
				{...stopProps}
				colSpan={span}
				className={cn(
					k.row.group.rail[color ?? 'neutral'],
					k.row.group.cell,
					k.nav.cell,
					pinned.className,
				)}
				style={pinned.style}
				data-grid-pin={pinned.pin}
			>
				<GridGroupDisclosure
					value={value}
					count={count}
					columnId={columnId}
					renderHeader={renderHeader}
					expanded={expanded}
					onToggle={() => onToggle(group.id)}
				/>
				<GridNavCell stop={navKey} />
			</TableCell>

			{aggregated && (
				<GridAggregateCells
					columns={columns}
					rows={group.rows}
					from={span}
					blank={totaled && expanded}
					pinning={pinning}
				/>
			)}
		</TableRow>
	)
}

/**
 * Memoized {@link GridGroupRowImpl}. A body render that leaves the header's props as they were does not render it again. @internal
 */
export const GridGroupRow = memo(GridGroupRowImpl) as typeof GridGroupRowImpl

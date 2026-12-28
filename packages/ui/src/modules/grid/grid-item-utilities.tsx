'use client'

import type { ReactNode } from 'react'
import type { GridItem, GridItemMotion } from './engine/grid-items/items'
import { getGroupKey } from './engine/grid-items/items'
import type { GridWindowRowProps } from './engine/grid-row/shell'
import { itemAriaRowIndex, itemStripe } from './engine/grid-row/shell'
import type { GridGroupByOptions } from './grid-data-types'
import { GridDetailRow } from './grid-detail-row'
import { GridGroupLeafRow, leafRowProps } from './grid-group-leaf-row'
import { GridGroupPlaceholderRow, GridGroupRow } from './grid-group-row'
import type { GridRowsProps } from './grid-row'
import { renderRow } from './grid-row'
import type { GridRowGroupPresentation } from './grid-row-group-types'
import { GridSectionRow } from './grid-section-row'
import { GridTotalRow } from './grid-total-row'

/**
 * What each item of a Grid body reads to render its row: the shared row
 * wiring, the group header wiring, and the motion of each row of a window.
 *
 * @internal
 */
export type GridItemRowContext<T> = {
	/** The shared row wiring. A window gives the expansion that it applies (see `useGridWindowMotion`). */
	rowsProps: GridRowsProps<T>
	/** The grouped column id, read for each group header's value; `null` when ungrouped. */
	groupColumnId: string | number | null
	/** Group-header label override from the {@link GridGroupByOptions} binding, if any. */
	header: GridGroupByOptions['header']
	/** Whether each client group shows a total row. */
	totaled: boolean
	/** The row-manager overlay presentation (per-group color), or `null` when off. */
	presentation: GridRowGroupPresentation | null
	/** Opens or closes a group by its id: the toggle of the body's grouping, for a header press and for the cursor (see `cursorRows`). */
	toggleCursor: (key: string | number) => void
	/** The motion of each row of a window, by its React key. A body without a window has none. */
	motions: ReadonlyMap<string, GridItemMotion>
}

/**
 * Renders the row of one item of a Grid body. `windowRow` is the measure ref
 * and the index of a windowed row, or `{}` outside a window. A row that
 * assistive tech sees carries its `aria-rowindex` from its position, and a
 * closed or closing row does not move it. A row that the zebra stripes shade
 * carries its parity from its stripe (see `itemStripe`). Each row is keyed by
 * the React key of its item.
 *
 * @internal
 */
export function renderItemRow<T>(
	item: GridItem<T>,
	context: GridItemRowContext<T>,
	windowRow: Pick<GridWindowRowProps, 'ref' | 'data-index'>,
): ReactNode {
	const { rowsProps: props, motions } = context

	const ariaRowIndex = itemAriaRowIndex(props.gridSemantics, props.rowIndexOffset, item.position)

	const open = item.phase === 'open'

	const enter = motions.get(item.reactKey)?.phase === 'entering'

	const stripe = itemStripe(item.stripe)

	const row = { ...windowRow, 'aria-rowindex': ariaRowIndex, 'data-stripe': stripe }

	switch (item.kind) {
		case 'data':
			return renderRow(props, item.row, item.rowKey, item.dataIndex, {
				key: item.reactKey,
				rowIndex: ariaRowIndex,
				windowRow: { ...windowRow, 'data-stripe': stripe },
			})
		case 'section':
			return (
				<GridSectionRow
					key={item.reactKey}
					label={item.label}
					colSpan={props.visibleColumns.length}
					{...windowRow}
				/>
			)
		case 'detail': {
			const expansion = props.expansion

			if (!expansion) return null

			return (
				<GridDetailRow<T>
					key={item.reactKey}
					rowKey={item.rowKey}
					panelId={expansion.panelId(item.rowKey)}
					row={item.row}
					render={expansion.render}
					colSpan={props.visibleColumns.length}
					expanded={open}
					enter={enter}
					{...row}
				/>
			)
		}
		case 'groupHeader': {
			const { group } = item

			return (
				<GridGroupRow<T>
					key={item.reactKey}
					value={item.value}
					count={item.count}
					expanded={item.expanded}
					id={item.id}
					onToggle={context.toggleCursor}
					navKey={item.reactKey}
					groupKey={group?.key}
					columns={props.visibleColumns}
					columnId={context.groupColumnId ?? ''}
					header={context.header}
					color={group ? context.presentation?.color(getGroupKey(group)) : undefined}
					rows={group?.rows}
					headerRow={item.header?.row}
					// A client group with a total row leaves its open figures to that row.
					blank={context.totaled && group !== null && item.expanded}
					pinning={props.pinning}
					place={item.place}
					setSize={item.setSize}
					{...row}
				/>
			)
		}
		case 'total':
			return (
				<GridTotalRow<T>
					key={item.reactKey}
					columns={props.visibleColumns}
					rows={item.group.rows}
					pinning={props.pinning}
					variant="group"
					expanded={open}
					enter={enter}
					color={context.presentation?.color(getGroupKey(item.group))}
					navKey={item.reactKey}
					{...row}
				/>
			)
		case 'leaf':
			return (
				<GridGroupLeafRow<T>
					key={item.reactKey}
					{...leafRowProps(props, item.leaf, {
						expanded: open,
						color: item.group ? context.presentation?.color(getGroupKey(item.group)) : undefined,
						level: item.parent ? 2 : 1,
						place: item.place,
						setSize: item.setSize,
					})}
					enter={enter}
					{...row}
				/>
			)
		default:
			return (
				<GridGroupPlaceholderRow<T>
					key={item.reactKey}
					columns={props.visibleColumns}
					pinning={props.pinning}
					{...windowRow}
				/>
			)
	}
}

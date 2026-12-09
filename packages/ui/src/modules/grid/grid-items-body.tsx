'use client'

import type { ReactNode } from 'react'
import { use, useMemo } from 'react'
import { TableBody } from '../../components/table'
import { MotionRoot } from '../../primitives/motion'
import { GridReorderKitContext } from './context'
import type { GridBodyItem, GridBodySource, GridRowMotion } from './engine/grid-items/items'
import { NO_MOTIONS, getGroupKey, gridBodyItems } from './engine/grid-items/items'
import type { GridWindowRowProps } from './engine/grid-row/shell'
import { itemAriaRowIndex } from './engine/grid-row/shell'
import type { GridGroupBy } from './grid-data-types'
import { GridDetailRow } from './grid-detail-row'
import { GridGroupLeafRow, leafRowProps } from './grid-group-leaf-row'
import { GridGroupRow } from './grid-group-row'
import { GridManualGroupPlaceholderRow, GridManualGroupRow } from './grid-manual-group-row'
import type { GridRowsProps } from './grid-row'
import { renderRow } from './grid-row'
import type { GridRowGroupPresentation } from './grid-row-group-types'
import { GridTotalRow } from './grid-total-row'
import { useGridCursorOrder } from './use-grid-cursor-order'

/**
 * What each item of a Grid body reads to render its row: the shared row
 * wiring, the group header wiring, and the motion of each row of a window.
 *
 * @internal
 */
export type GridItemsRender<T> = {
	/** The shared row wiring. A window gives the expansion that it applies (see `useGridWindowMotion`). */
	rowsProps: GridRowsProps<T>
	/** The grouped column id, read for each group header's value; `null` when ungrouped. */
	groupColumnId: string | number | null
	/** Group-header label override from the {@link GridGroupBy} binding, if any. */
	renderHeader: GridGroupBy['renderHeader']
	/** Whether each client group shows a total row. */
	totaled: boolean
	/** The row-manager overlay presentation (per-group color), or `null` when off. */
	presentation: GridRowGroupPresentation | null
	/** Opens or closes a client group, by its id. */
	toggleGroup: (id: string) => void
	/** Opens or closes a server group, by the key of its header, or `null` outside server grouping. */
	toggleManual: ((key: string | number) => void) | null
	/** Opens or closes a group for the cursor: the toggle of the body's grouping (see `cursorRows`). */
	toggleCursor: (key: string | number) => void
	/** The motion of each row of a window, by its React key. A body without a window has none. */
	motions: ReadonlyMap<string, GridRowMotion>
}

/**
 * Renders the row of one item of a Grid body. `windowRow` is the measure ref
 * and the index of a windowed row, or `{}` outside a window. A row that
 * assistive tech sees carries its `aria-rowindex` from its position, and a
 * closed or closing row does not move it. Each row is keyed by the React key of
 * its item.
 *
 * @internal
 */
export function renderBodyItem<T>(
	item: GridBodyItem<T>,
	context: GridItemsRender<T>,
	windowRow: Pick<GridWindowRowProps, 'ref' | 'data-index'>,
): ReactNode {
	const { rowsProps: props, motions } = context

	const ariaRowIndex = itemAriaRowIndex(props.gridSemantics, props.rowIndexOffset, item.position)

	const open = item.phase === 'open'

	const enter = motions.get(item.reactKey)?.phase === 'entering'

	const row = { ...windowRow, 'aria-rowindex': ariaRowIndex }

	switch (item.kind) {
		case 'data':
			return renderRow(props, item.row, item.dataIndex, {
				key: item.reactKey,
				rowIndex: ariaRowIndex,
				windowRow,
			})
		case 'detail': {
			const expansion = props.expansion

			if (!expansion) return null

			const rowKey = props.rowKeys[item.dataIndex] as string | number

			return (
				<GridDetailRow<T>
					key={item.reactKey}
					rowKey={rowKey}
					panelId={expansion.panelId(rowKey)}
					row={item.row}
					render={expansion.render}
					colSpan={props.visibleColumns.length}
					expanded={open}
					enter={enter}
					{...row}
				/>
			)
		}
		case 'groupHeader':
			return (
				<GridGroupRow<T>
					key={item.reactKey}
					group={item.group}
					onToggle={context.toggleGroup}
					columns={props.visibleColumns}
					columnId={context.groupColumnId ?? ''}
					renderHeader={context.renderHeader}
					color={context.presentation?.color(getGroupKey(item.group))}
					totaled={context.totaled}
					pinning={props.pinning}
					place={item.place}
					setSize={item.setSize}
					{...row}
				/>
			)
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
		case 'manualHeader':
			return (
				<GridManualGroupRow<T>
					key={item.reactKey}
					row={item.header.row}
					info={item.info}
					columns={props.visibleColumns}
					columnId={context.groupColumnId ?? ''}
					renderHeader={context.renderHeader}
					expanded={item.expanded}
					toggle={context.toggleManual ?? context.toggleCursor}
					pinning={props.pinning}
					navKey={item.reactKey}
					place={item.place}
					setSize={item.setSize}
					{...row}
				/>
			)
		default:
			return (
				<GridManualGroupPlaceholderRow<T>
					key={item.reactKey}
					columns={props.visibleColumns}
					pinning={props.pinning}
					{...windowRow}
				/>
			)
	}
}

/** Props for {@link GridItemsBody}. @internal */
type GridItemsBodyProps<T> = Omit<GridItemsRender<T>, 'motions'> & {
	/** What the body shows. */
	source: GridBodySource<T>
}

/**
 * The Grid body without a window. It renders every item of its source (see
 * `gridBodyItems`), and gives their order to the cursor. The rows of a closed
 * group or panel stay mounted as `closed` items, and each animates open and
 * closed with its group or panel. The collapse therefore plays reliably, rather
 * than relying on `AnimatePresence` to track a table row's exit.
 *
 * A flat body wraps its rows in the root of the layout motion of a sort, and
 * in the sortable context of a row reorder. Both wrap a list of data rows
 * only, so a grouped or master-detail body takes neither.
 *
 * @internal
 */
export function GridItemsBody<T>({ source, ...shared }: GridItemsBodyProps<T>) {
	const context: GridItemsRender<T> = { ...shared, motions: NO_MOTIONS }

	const props = context.rowsProps

	// The drag and drop module, or `null` until it is loaded. The rows then render at rest.
	const reorderKit = use(GridReorderKitContext)

	const items = useMemo(
		() => gridBodyItems(source, { keepCollapsed: true, motions: NO_MOTIONS }),
		[source],
	)

	const flat = source.kind === 'flat'

	// A flat body gives no order, so the cursor walks the data rows.
	useGridCursorOrder(flat ? null : items, context.toggleCursor)

	const rows = items.map((item) => renderBodyItem(item, context, {}))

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

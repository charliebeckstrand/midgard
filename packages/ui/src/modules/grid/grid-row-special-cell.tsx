'use client'

import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import { GripVertical } from 'lucide-react'
import type { CSSProperties, ChangeEventHandler, MouseEvent, ReactNode } from 'react'
import { memo, useId } from 'react'
import { Checkbox } from '../../components/checkbox'
import { Icon } from '../../components/icon'
import { cn } from '../../core/cn'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import { SortableGrip } from '../../primitives/sortable/sortable-grip'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { k } from '../../recipes/kata/grid'
import { useGridUnselectable } from './context'
import { gridMessages } from './engine/grid-messages'
import { rowName } from './engine/grid-row/cell'
import { GridRowActions } from './grid-row-actions'
import type { GridColumn } from './types'

/**
 * The dnd-kit sortable bindings a {@link GridReorderableRow} threads into its
 * row. They are the `<tr>` node ref and lifted transform/transition style, plus
 * the activator ref, attributes, and listeners the drag-handle grip carries.
 * The `attributes` are absent until the drag and drop module is loaded.
 *
 * @internal
 */
export type GridRowSortable = {
	setNodeRef: (node: HTMLElement | null) => void
	setActivatorNodeRef: (node: HTMLElement | null) => void
	attributes: DraggableAttributes | undefined
	listeners: DraggableSyntheticListeners
	style: CSSProperties
	dragging: boolean
}

/** Props for {@link GridRowDragHandle}. @internal */
type GridRowDragHandleProps = {
	/** The row's sortable bindings when reordering is live; `undefined` renders an inert grip. */
	sortable: GridRowSortable | undefined
	rowLabel: string | undefined
	rowKey: string | number
}

/**
 * The grip in a {@link GridColumn.handle} cell. When the row is reorderable
 * it carries the sortable's activator ref, attributes, and pointer/keyboard
 * listeners. Otherwise it renders disabled: present for layout, inert because a
 * manual order isn't meaningful right now (a column sort, a filtered view, …).
 *
 * @internal
 */
function GridRowDragHandle({ sortable, rowLabel, rowKey }: GridRowDragHandleProps) {
	const intl = useIntl()

	const label = intl.formatMessage(sortableMessages.reorderHandle, {
		item: rowName(intl, rowLabel, rowKey),
	})

	if (!sortable) {
		return (
			<button
				type="button"
				disabled
				aria-label={label}
				className={cn(k.row.reorder.handle.disabled)}
			>
				<Icon icon={GripVertical} />
			</button>
		)
	}

	return (
		<SortableGrip sortable={sortable} label={label} className={cn(k.row.reorder.handle.base)} />
	)
}

/** Props for {@link GridSelectCheckbox}. @internal */
type GridSelectCheckboxProps = {
	checked: boolean
	/** Shows the partial state of the select-all checkbox. */
	indeterminate?: boolean
	onChange: ChangeEventHandler<HTMLInputElement>
	/** Disables the checkbox of a row that cannot take the selection. */
	disabled?: boolean
	/** The accessible name of the checkbox. */
	label: string
}

/**
 * The selection checkbox of a row or of the header. A second label of the
 * checkbox fills the cell (`k.cell.hit`), so a press anywhere in the cell
 * toggles the checkbox. The cell is the containing block of the label, and
 * the cells of a table do not overlap. Thus the hit area is larger than the
 * box, but it does not overlap the hit area of a different checkbox or the
 * content of a different cell. The label holds the name of the checkbox as
 * hidden text.
 *
 * @internal
 */
export function GridSelectCheckbox({ label, ...props }: GridSelectCheckboxProps) {
	const id = useId()

	return (
		<>
			{/* biome-ignore lint/a11y/useKeyWithClickEvents: the handler only passes a press to the checkbox, which takes the keys itself. */}
			<label htmlFor={id} data-slot="label" className={cn(k.cell.hit)} onClick={pressWithShift}>
				<span className="sr-only">{label}</span>
			</label>
			<Checkbox id={id} {...props} />
		</>
	)
}

/**
 * Passes a click with Shift on the label to the checkbox, with the focus, as a
 * click with no key does. Firefox does not do so, because Shift there extends a text selection. @internal
 */
function pressWithShift(event: MouseEvent<HTMLLabelElement>) {
	if (!event.shiftKey) return

	event.preventDefault()

	const { control } = event.currentTarget

	focusFromInput(control, { preventScroll: true })

	control?.dispatchEvent(
		new window.MouseEvent('click', { bubbles: true, cancelable: true, shiftKey: true }),
	)
}

/**
 * The box around the content of a special cell. It is `max-content` wide, and
 * `data-grid-fit` names its column, so the autosizer sizes the column to its
 * content (see `isContentSized`). The content of an actions cell sits at the
 * start, and every other one in the middle.
 *
 * @internal
 */
export function GridFitBox<T>({ col, children }: { col: GridColumn<T>; children: ReactNode }) {
	return (
		<span
			data-grid-fit={col.id}
			className={cn(col.actions ? k.cell.fit.base : k.cell.fit.centered)}
		>
			{children}
		</span>
	)
}

/** Whether the event that changed a checkbox held Shift. @internal */
function isShiftPress(event: Event): boolean {
	return event instanceof window.MouseEvent && event.shiftKey
}

/**
 * The content of a special cell of a row: the drag grip, the selection
 * checkbox, or the row actions, in its {@link GridFitBox}. The flat row and the
 * grouped leaf row share it.
 * A leaf row gives no `sortable`, so its grip is inert. Any other column gives
 * `null`.
 *
 * @internal
 */
function GridRowSpecialCellImpl<T>({
	col,
	row,
	rowKey,
	selected,
	toggleRow,
	rowLabel,
	sortable,
}: {
	col: GridColumn<T>
	row: T
	rowKey: string | number
	selected: boolean
	/** Toggles the row. With `span`, it sets each row from the last toggled row to this one. */
	toggleRow: (key: string | number, span?: boolean) => void
	rowLabel: string | undefined
	/** The row's sortable bindings while row reorder is live. */
	sortable?: GridRowSortable
}): ReactNode {
	const intl = useIntl()

	const unselectable = useGridUnselectable()

	if (col.handle) {
		return (
			<GridFitBox col={col}>
				<GridRowDragHandle sortable={sortable} rowLabel={rowLabel} rowKey={rowKey} />
			</GridFitBox>
		)
	}

	if (col.selectable) {
		return (
			<GridFitBox col={col}>
				<GridSelectCheckbox
					checked={selected}
					disabled={unselectable.has(rowKey)}
					// A click with Shift selects the span from the last toggled row. The
					// change of a checkbox comes from its click, which carries the key.
					onChange={(event) => toggleRow(rowKey, isShiftPress(event.nativeEvent))}
					label={intl.formatMessage(gridMessages.selectRow, {
						row: rowName(intl, rowLabel, rowKey),
					})}
				/>
			</GridFitBox>
		)
	}

	if (col.actions) {
		return (
			<GridFitBox col={col}>
				<GridRowActions render={col.actions} row={row} rowKey={rowKey} />
			</GridFitBox>
		)
	}

	return null
}

/**
 * Memoized {@link GridRowSpecialCellImpl}. When a row re-renders, a special cell
 * whose own props did not change does not render again. A sort that gives each
 * row a new place therefore does not run the `actions` renderer again. @internal
 */
export const GridRowSpecialCell = memo(GridRowSpecialCellImpl) as typeof GridRowSpecialCellImpl

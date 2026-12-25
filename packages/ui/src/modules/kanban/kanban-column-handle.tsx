'use client'

import { GripVertical } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import { useId } from 'react'
import { Icon } from '../../components/icon'
import { MenuMoveGrip, placeMoveItems } from '../../components/menu/menu-move'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { useIsRtl } from '../../hooks/use-is-rtl'
import { useIntl } from '../../primitives/intl/context'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { k } from '../../recipes/kata/kanban'
import { useKanbanColumnDragContext, useKanbanColumnReorderContext } from './context'

/**
 * Props for {@link KanbanColumnHandle}: optional handle content and an accessible-name override.
 * The handle takes the rest: a `<button>` on an interactive board, or else a `<span>`.
 */
export type KanbanColumnHandleProps = HTMLAttributes<HTMLElement> & {
	/**
	 * Replaces the accessible name of the handle. By default the name is "Move",
	 * followed by the name of the column.
	 * @defaultValue `'Move'`, in the language of the reader.
	 */
	'aria-label'?: string
	/** Content of the handle. @defaultValue a grip icon. */
	children?: ReactNode
}

/**
 * Drag handle of a {@link KanbanColumn}. Put it in the
 * {@link KanbanColumnHeader} of each column of a board with `onColumnReorder`.
 * It is the only part of the column that drags the column. Space lifts the
 * column, the left and right arrows move it, and Escape puts it back. A press
 * with no drag, or Enter, opens the move menu, the path with one pointer and no
 * drag (WCAG 2.2 SC 2.5.7). The menu offers "Move left", "Move right", "Move to
 * start", and "Move to end", and shows only the moves that change the place of
 * the column.
 *
 * @remarks
 * Client component. While no column is lifted, the arrow keys, Home, and End move
 * the focus between the handles of the columns. On a disabled board, the handle
 * is a muted picture with no role. It renders nothing on a board with no
 * `onColumnReorder` and on a board with one column, because those boards have no
 * order of columns to change.
 */
export function KanbanColumnHandle({
	'aria-label': ariaLabel,
	children,
	className,
	onKeyDown,
	onBlur,
	...props
}: KanbanColumnHandleProps) {
	const intl = useIntl()

	const rtl = useIsRtl()

	const labelId = useId()

	const {
		interactive,
		disabled,
		single,
		onKeyDown: onLiftKeyDown,
		onBlur: onLiftBlur,
		menuMoves,
		menuMove,
	} = useKanbanColumnReorderContext()

	const { columnId, nameId, readName, lifted, dragging, ...bindings } = useKanbanColumnDragContext()

	if (single || (!interactive && !disabled)) return null

	const content = children ?? <Icon icon={GripVertical} size="sm" />

	if (!interactive) {
		return (
			<span
				onKeyDown={onKeyDown}
				onBlur={onBlur}
				{...props}
				aria-hidden="true"
				data-slot="kanban-column-handle"
				data-disabled={dataAttr(disabled)}
				className={cn(k().column.handle, className)}
			>
				{content}
			</span>
		)
	}

	// The menu reads the name when it opens, before its items sit in the column.
	const read = () => {
		const name = readName()

		return [
			placeMoveItems(intl, menuMoves(columnId), { orientation: 'horizontal', rtl }, (move) =>
				menuMove(columnId, move, name),
			),
		]
	}

	return (
		<MenuMoveGrip
			{...props}
			// The keyboard finds the handle by this slot, so it comes after the spread.
			data-slot="kanban-column-handle"
			sortable={{ ...bindings, dragging: dragging || lifted }}
			read={read}
			label={ariaLabel}
			aria-labelledby={
				props['aria-labelledby'] ??
				(ariaLabel ? undefined : [labelId, nameId].filter(Boolean).join(' '))
			}
			onKeyDown={composeEventHandlers(onKeyDown, (event) => onLiftKeyDown(columnId, event))}
			onBlur={composeEventHandlers(onBlur, onLiftBlur)}
			data-column-id={columnId}
			className={cn(k({ lifted }).column.handle, className)}
		>
			{ariaLabel ? null : (
				<span id={labelId} hidden>
					{intl.formatMessage(sortableMessages.move)}
				</span>
			)}
			{content}
		</MenuMoveGrip>
	)
}

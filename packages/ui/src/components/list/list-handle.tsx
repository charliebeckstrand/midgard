'use client'

import { GripVertical } from 'lucide-react'
import type { HTMLAttributes, PointerEvent } from 'react'
import { useId } from 'react'
import { cn } from '../../core/cn'
import { dataAttr } from '../../core/data-attr'
import { isRtl } from '../../hooks/a11y/logical-arrow'
import { useIntl } from '../../primitives/intl/context'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { k } from '../../recipes/kata/list'
import { accessibleName } from '../../utilities/accessible-name'
import { Icon } from '../icon'
import { MenuMoveGrip, placeMoveItems } from '../menu/menu-move'
import { useListContext, useListItemContext } from './context'

/**
 * Props for {@link ListHandle}: optional handle content and an accessible-name
 * override. The handle takes the rest: a `<button>` in an interactive list, or
 * else a `<span>`.
 */
export type ListHandleProps = HTMLAttributes<HTMLElement> & {
	/**
	 * Replaces the accessible name of the handle. By default the name is "Move",
	 * followed by the name of the row.
	 * @defaultValue `'Move'` and the name of the row, in the language of the reader.
	 */
	'aria-label'?: string
}

/**
 * Drag handle for a sortable {@link ListItem}, defaulting to a grip icon. A
 * drag from it moves the item. A press with no drag opens the move menu of the
 * item, the path with one pointer and no drag (WCAG 2.2 SC 2.5.7). A vertical
 * list offers "Move up", "Move down", "Move to top", and "Move to bottom". A
 * horizontal list offers "Move left", "Move right", "Move to start", and "Move
 * to end". The menu offers only the moves that change the place of the item.
 *
 * @remarks
 * Client component. In an interactive list the handle is a `<button>` with a tab
 * stop of its own, and Enter or Space opens its menu. The keyboard lift stays on
 * the item. A move from the menu goes through `onReorder`, and the live region
 * announces it as a keyboard step does. The focus then goes back to the handle,
 * which moves with its item. In a disabled list the handle is a muted picture
 * with no role. It renders nothing in a read-only list (no `onReorder`) and in a
 * single-item list, because those lists have no order to change. In a locked
 * scope, such as a `Form` while a submit runs, the handle starts no drag and
 * opens no menu.
 */
export function ListHandle({
	'aria-label': ariaLabel,
	children,
	className,
	...props
}: ListHandleProps) {
	const intl = useIntl()

	const { interactive, disabled, itemCount, orientation, menuMoves, menuMove } = useListContext()

	const { id, contentId, truncated, startDrag, dragging } = useListItemContext()

	const labelId = useId()

	// A list that cannot reorder shows no grip. A disabled list keeps a muted one.
	if (itemCount <= 1 || (!interactive && !disabled)) return null

	const look = cn(k().handle, className)

	const content = children ?? <Icon icon={GripVertical} />

	if (!interactive) {
		return (
			<span
				data-slot="list-handle"
				{...props}
				aria-hidden="true"
				data-disabled={dataAttr(disabled)}
				className={look}
			>
				{content}
			</span>
		)
	}

	// The menu reads the row when it opens, before its items sit in the row.
	const read = () => {
		const area = contentId === undefined ? null : document.getElementById(contentId)

		const name = accessibleName(area)

		return [
			placeMoveItems(intl, menuMoves(id), { orientation, rtl: isRtl(area) }, (move) =>
				menuMove(id, move, name),
			),
		]
	}

	return (
		<MenuMoveGrip
			{...props}
			data-slot="list-handle"
			sortable={{
				listeners: startDrag && {
					onPointerDown: (event: PointerEvent) => startDrag(event),
				},
				dragging,
			}}
			read={read}
			// A row that truncates shows its whole text on the same hover.
			hint={!truncated}
			label={ariaLabel}
			// "Move" and then the name of the content area of the row, not of the whole
			// row, which also holds the names of its other controls, such as a Remove
			// button.
			aria-labelledby={
				props['aria-labelledby'] ?? (ariaLabel ? undefined : `${labelId} ${contentId}`)
			}
			className={look}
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

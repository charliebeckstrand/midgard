'use client'

import { Columns2, GripVertical } from 'lucide-react'
import type { HTMLAttributes, ReactNode } from 'react'
import { useEffect, useId } from 'react'
import { Icon } from '../../components/icon'
import { MenuMoveGrip, placeMoveItems } from '../../components/menu/menu-move'
import { cn } from '../../core/cn'
import { composeEventHandlers } from '../../core/compose-event-handlers'
import { dataAttr } from '../../core/data-attr'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import type { MessageSet } from '../../primitives/intl/types'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { k } from '../../recipes/kata/kanban'
import type { KanbanCardMoves } from './context'
import { useKanbanCardContext, useKanbanContext } from './context'

/** The values that each message of the move menu takes. */
type KanbanMenuValues = {
	moveTo: { column: string }
	column: { position: number }
	noMove: Record<never, never>
}

const messages: MessageSet<KanbanMenuValues> = defineMessages<KanbanMenuValues>({
	moveTo: {
		id: 'ui.kanban.moveTo',
		defaultMessage: 'Move to “{column}”',
		description: 'The menu item that moves a Kanban card to the end of another column.',
	},
	column: {
		id: 'ui.kanban.column',
		defaultMessage: 'Column {position, number}',
		description:
			'The name of a Kanban column that has no name of its own, in the move menu of a card, such as "Column 2".',
	},
	noMove: {
		id: 'ui.kanban.noMove',
		defaultMessage: 'No move',
		description:
			'The disabled item of the move menu of a Kanban card when the card has no place to move to.',
	},
})

/**
 * Props for {@link KanbanCardHandle}: optional handle content and an accessible-name override.
 * The handle takes the rest: a `<button>` on an interactive board, or else a `<span>`.
 */
export type KanbanCardHandleProps = HTMLAttributes<HTMLElement> & {
	/**
	 * Replaces the accessible name of the handle. By default the name is "Move",
	 * followed by the name of the card: the `aria-label` of the card, or else
	 * the text of the card.
	 * @defaultValue `'Move'`, in the language of the reader.
	 */
	'aria-label'?: string
	/** Content of the handle. @defaultValue a grip icon. */
	children?: ReactNode
}

/**
 * Drag handle of a {@link KanbanCard}: the keyboard stop of the card. On an
 * interactive board it is a `<button>` that takes the dnd-kit activator, the
 * pointer listeners, the drag instructions, and the keyboard lift. It is the only
 * part of the card that starts a drag, and the rest of the card scrolls under a
 * finger. A press with no drag, or Enter, opens the move menu of the card, the
 * path with one pointer and no drag (WCAG 2.2 SC 2.5.7). The menu offers "Move
 * up", "Move down", "Move to top", and "Move to bottom" in the column. It shows
 * only the moves that change the place of the card. It also offers "Move to" for
 * each other column, which puts the card at the end of that column. The item of a
 * column that refuses the card (`canMove`) is disabled. The card
 * holds the handle at its start edge, centered on the height of the card, beside
 * its other children.
 *
 * @remarks
 * Client component. Put one handle in each card. A move from the menu goes
 * through `onReorder`, the live region announces it as a keyboard step does, and
 * the focus goes back to the handle. A column with no name takes its position in
 * the menu, such as "Column 2". A card with no place to move to shows one
 * disabled "No move" item. The card itself has no role and no tab stop, so a
 * control or a link inside the card keeps its own role. A card with no handle on
 * an interactive board has no keyboard access, and it warns in development. On a
 * disabled board, and in the drag overlay, the handle renders as a picture with
 * no role. On a read-only board (no `onReorder`) it renders nothing, because the
 * cards have no order to change.
 */
export function KanbanCardHandle({
	'aria-label': ariaLabel,
	id,
	children,
	className,
	onKeyDown,
	onBlur,
	...props
}: KanbanCardHandleProps) {
	const intl = useIntl()

	const { interactive, disabled, onCardKeyDown, onCardBlur, cardMoves, moveCard } =
		useKanbanContext()

	const card = useKanbanCardContext()

	const generatedId = useId()

	// The handle names itself through this id, so a consumer `id` takes its place.
	const handleId = id ?? generatedId

	const registerHandle = card?.registerHandle

	useEffect(() => registerHandle?.(), [registerHandle])

	const content = children ?? <Icon icon={GripVertical} size="sm" />

	// A board that cannot reorder shows no grip. A disabled board keeps a muted one.
	if (card && !interactive && !disabled) return null

	if (!card || !interactive) {
		return (
			<span
				// The drag overlay copies the handle, and one id names one node.
				id={card ? id : undefined}
				onKeyDown={onKeyDown}
				onBlur={onBlur}
				{...props}
				aria-hidden="true"
				// The card selects the handle by this slot, so it comes after the spread.
				data-slot="kanban-card-handle"
				// The drag overlay has no card context, and it shows the held hand.
				data-dragging={dataAttr(!card)}
				data-disabled={dataAttr(!!card && disabled)}
				className={cn(k().card.handle, className)}
			>
				{content}
			</span>
		)
	}

	const { cardId, setActivatorNodeRef, attributes, listeners, dragging, lifted, itemId } = card

	// The word "Move" sits in a hidden span that only the name of the handle reads.
	// The card item is the rest of the name, and it holds the other controls of
	// the card. A hidden span adds nothing to their names, as an `aria-label` would.
	const labelId = `${handleId}-label`

	const columnLabel = (column: KanbanCardMoves['columns'][number]) =>
		column.name || intl.formatMessage(messages.column, { position: column.position })

	// The menu reads the board when it opens, so a closed menu renders no item.
	const read = () => {
		const moves = cardMoves(cardId)

		return [
			[
				...placeMoveItems(intl, moves.places, { orientation: 'vertical', rtl: false }, (place) =>
					moveCard(cardId, { place }, moves.cardName),
				),
				...moves.columns.map((column) => ({
					// The prefix keeps an id such as "first" apart from the key of a place.
					key: `to-${column.id}`,
					label: intl.formatMessage(messages.moveTo, { column: columnLabel(column) }),
					icon: <Glyph icon={Columns2} />,
					disabled: column.disabled,
					onAction: () => moveCard(cardId, { columnId: column.id }, moves.cardName),
				})),
			],
		]
	}

	return (
		<MenuMoveGrip
			{...props}
			// The card and the keyboard select the handle by this slot, so it comes after the spread.
			data-slot="kanban-card-handle"
			sortable={{ setActivatorNodeRef, attributes, listeners, dragging: dragging || lifted }}
			read={read}
			empty={intl.formatMessage(messages.noMove)}
			id={handleId}
			// An explicit name replaces "Move" and the name of the card item.
			label={ariaLabel}
			aria-labelledby={props['aria-labelledby'] ?? (ariaLabel ? undefined : `${labelId} ${itemId}`)}
			onKeyDown={composeEventHandlers(onKeyDown, (event) => onCardKeyDown(cardId, event))}
			onBlur={composeEventHandlers(onBlur, onCardBlur)}
			data-card-id={cardId}
			className={cn(k({ lifted }).card.handle, className)}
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

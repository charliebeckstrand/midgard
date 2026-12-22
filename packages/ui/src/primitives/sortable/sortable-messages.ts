import { defineMessages } from '../intl/intl-messages'
import type { IntlShape, MessageSet } from '../intl/types'

// The values of a message that names an item at its place.
type SlotValues = { item: string; position: number; total: number }

// The values of a message that names an item at its place in a named group.
type ContainerValues = SlotValues & { container: string }

// The values of each reorder message, by key.
type ReorderValues = {
	subject: SlotValues
	subjectIn: ContainerValues
	pickedUp: { subject: string }
	dropped: { subject: string }
	moved: SlotValues
	movedIn: ContainerValues
	returned: SlotValues
	returnedIn: ContainerValues
	returnedBare: { item: string }
	liftHint: Record<never, never>
	liftInstructions: Record<never, never>
	sensorInstructions: Record<never, never>
	reorderHandle: { item: string }
	moveHandle: { item: string }
	move: Record<never, never>
	gripHint: Record<never, never>
	moveUp: Record<never, never>
	moveDown: Record<never, never>
	moveToTop: Record<never, never>
	moveToBottom: Record<never, never>
	moveLeft: Record<never, never>
	moveRight: Record<never, never>
	moveToStart: Record<never, never>
	moveToEnd: Record<never, never>
	unnamedItem: Record<never, never>
	sortableRole: Record<never, never>
	draggableRole: Record<never, never>
}

/**
 * The messages of a reorder. They hold the live-region text of a pick-up, a
 * move, a drop, and a return. They also hold the instructions of the keyboard
 * and the names of the reorder handles. A list, a query builder, a Kanban, and a grid use
 * them, for a pointer drag and for the keyboard. The handle of a dnd-kit item
 * speaks its role with `sortableRole` or `draggableRole`, in place of the
 * English role of dnd-kit.
 *
 * @internal
 */
export const sortableMessages: MessageSet<ReorderValues> = defineMessages<ReorderValues>({
	subject: {
		id: 'ui.reorder.subject',
		defaultMessage: '{item}, position {position, number} of {total, number}',
		description:
			'An item and its place in an ordered list, inside a reorder announcement, such as "Alpha, position 2 of 3".',
	},
	subjectIn: {
		id: 'ui.reorder.subjectIn',
		defaultMessage: '{item}, position {position, number} of {total, number} in {container}',
		description:
			'An item and its place in a named group, such as a card in a Kanban column, inside a reorder announcement.',
	},
	pickedUp: {
		id: 'ui.reorder.pickedUp',
		defaultMessage: 'Picked up {subject}.',
		description:
			'Spoken when the reader picks up an item to move it. The subject is the item, with its place when it has one.',
	},
	dropped: {
		id: 'ui.reorder.dropped',
		defaultMessage: 'Dropped {subject}.',
		description:
			'Spoken when the reader drops a moved item. The subject is the item, with its place when it has one.',
	},
	moved: {
		id: 'ui.reorder.moved',
		defaultMessage: '{item} moved to position {position, number} of {total, number}.',
		description: 'Spoken when an item moves to a new place in an ordered list.',
	},
	movedIn: {
		id: 'ui.reorder.movedIn',
		defaultMessage:
			'{item} moved to position {position, number} of {total, number} in {container}.',
		description:
			'Spoken when an item moves to a new place in a named group, such as a Kanban column.',
	},
	returned: {
		id: 'ui.reorder.returned',
		defaultMessage: 'Returned {item} to position {position, number} of {total, number}.',
		description: 'Spoken when a canceled move puts an item back at its place in an ordered list.',
	},
	returnedIn: {
		id: 'ui.reorder.returnedIn',
		defaultMessage:
			'Returned {item} to position {position, number} of {total, number} in {container}.',
		description: 'Spoken when a canceled move puts an item back at its place in a named group.',
	},
	returnedBare: {
		id: 'ui.reorder.returnedBare',
		defaultMessage: 'Returned {item}.',
		description: 'Spoken when a canceled move puts back an item whose place is not known.',
	},
	liftHint: {
		id: 'ui.reorder.liftHint',
		defaultMessage:
			'Use the arrow keys to move it, then press Space or Enter to drop it, or Escape to put it back.',
		description: 'Spoken after the pick-up of an item with the keyboard.',
	},
	liftInstructions: {
		id: 'ui.reorder.liftInstructions',
		defaultMessage:
			'To pick up an item, press Space. Use the arrow keys to move it, then press Space or Enter to drop it, or Escape to put it back.',
		description:
			'The description of a reorder handle whose keyboard lifts an item with Space, drops it with Space or Enter, and puts it back with Escape.',
	},
	sensorInstructions: {
		id: 'ui.reorder.sensorInstructions',
		defaultMessage:
			'To pick up an item, press Space. Use the arrow keys to move it, then press Space to drop it, or Escape to cancel.',
		description:
			'The description of a drag handle whose keyboard drops an item with Space and cancels the move with Escape.',
	},
	reorderHandle: {
		id: 'ui.reorder.reorderHandle',
		defaultMessage: 'Reorder {item}',
		description: 'The name of the handle that drags an item to a new place in a list.',
	},
	moveHandle: {
		id: 'ui.reorder.moveHandle',
		defaultMessage: 'Move {item}',
		description:
			'The name of a control that moves an item, such as the drag handle of a dashboard tile.',
	},
	move: {
		id: 'ui.reorder.move',
		defaultMessage: 'Move',
		description:
			'The first word of the name of the grip of a list row or a Kanban card, which drags it and opens its move menu. The name of the row or the card follows it.',
	},
	gripHint: {
		id: 'ui.reorder.gripHint',
		defaultMessage: 'Drag to move, press for options',
		description:
			'The tooltip of a drag grip. A drag moves the item, and a press opens a menu with its moves.',
	},
	moveUp: {
		id: 'ui.reorder.moveUp',
		defaultMessage: 'Move up',
		description: 'The menu item that moves an item one place up in its list.',
	},
	moveDown: {
		id: 'ui.reorder.moveDown',
		defaultMessage: 'Move down',
		description: 'The menu item that moves an item one place down in its list.',
	},
	moveToTop: {
		id: 'ui.reorder.moveToTop',
		defaultMessage: 'Move to top',
		description: 'The menu item that moves an item to the first place of its list.',
	},
	moveToBottom: {
		id: 'ui.reorder.moveToBottom',
		defaultMessage: 'Move to bottom',
		description: 'The menu item that moves an item to the last place of its list.',
	},
	moveLeft: {
		id: 'ui.reorder.moveLeft',
		defaultMessage: 'Move left',
		description: 'The menu item that moves an item of a horizontal list one place to the left.',
	},
	moveRight: {
		id: 'ui.reorder.moveRight',
		defaultMessage: 'Move right',
		description: 'The menu item that moves an item of a horizontal list one place to the right.',
	},
	moveToStart: {
		id: 'ui.reorder.moveToStart',
		defaultMessage: 'Move to start',
		description: 'The menu item that moves an item of a horizontal list to its first place.',
	},
	moveToEnd: {
		id: 'ui.reorder.moveToEnd',
		defaultMessage: 'Move to end',
		description: 'The menu item that moves an item of a horizontal list to its last place.',
	},
	unnamedItem: {
		id: 'ui.reorder.unnamedItem',
		defaultMessage: 'the item',
		description: 'The name of an item in a reorder announcement when the item has no name.',
	},
	sortableRole: {
		id: 'ui.reorder.sortableRole',
		defaultMessage: 'sortable',
		description:
			'The role that a screen reader speaks after the name of a handle that moves an item to a new place in a list, such as "Reorder Alpha, sortable". Lowercase.',
	},
	draggableRole: {
		id: 'ui.reorder.draggableRole',
		defaultMessage: 'draggable',
		description:
			'The role that a screen reader speaks after the name of a handle that drags an item, such as "Move Revenue, draggable". Lowercase.',
	},
})

/**
 * The place of an item: its 1-based `position`, the `total` of its list, and
 * the name of the group that holds it. An example group is the column of a
 * Kanban card. An empty `container` counts as no group.
 *
 * @internal
 */
export type SortableSlot = { position: number; total: number; container?: string }

// The values of a message that names an item at a slot.
const slotValues = (item: string, { position, total }: SortableSlot) => ({ item, position, total })

/**
 * The item and its place, as an announcement names them, such as
 * "Alpha, position 2 of 3 in Todo". With no slot, it is the item alone.
 *
 * @internal
 */
export function sortableSubject(intl: IntlShape, item: string, slot?: SortableSlot | null): string {
	if (!slot) return item

	return slot.container
		? intl.formatMessage(sortableMessages.subjectIn, {
				...slotValues(item, slot),
				container: slot.container,
			})
		: intl.formatMessage(sortableMessages.subject, slotValues(item, slot))
}

/**
 * The text of a pick-up, such as "Picked up Alpha, position 2 of 3.".
 *
 * @internal
 */
export function sortablePickedUpText(
	intl: IntlShape,
	item: string,
	slot?: SortableSlot | null,
): string {
	return intl.formatMessage(sortableMessages.pickedUp, {
		subject: sortableSubject(intl, item, slot),
	})
}

/**
 * The text of a drop, such as "Dropped Alpha, position 2 of 3.".
 *
 * @internal
 */
export function sortableDroppedText(
	intl: IntlShape,
	item: string,
	slot?: SortableSlot | null,
): string {
	return intl.formatMessage(sortableMessages.dropped, {
		subject: sortableSubject(intl, item, slot),
	})
}

/**
 * The text of a move to `slot`, such as "Alpha moved to position 3 of 3.".
 *
 * @internal
 */
export function sortableMovedText(intl: IntlShape, item: string, slot: SortableSlot): string {
	return slot.container
		? intl.formatMessage(sortableMessages.movedIn, {
				...slotValues(item, slot),
				container: slot.container,
			})
		: intl.formatMessage(sortableMessages.moved, slotValues(item, slot))
}

/**
 * The text of a cancel that puts an item back at `slot`, such as
 * "Returned Alpha to position 1 of 3.". With no slot, it names the item alone.
 *
 * @internal
 */
export function sortableReturnedText(
	intl: IntlShape,
	item: string,
	slot?: SortableSlot | null,
): string {
	if (!slot) return intl.formatMessage(sortableMessages.returnedBare, { item })

	return slot.container
		? intl.formatMessage(sortableMessages.returnedIn, {
				...slotValues(item, slot),
				container: slot.container,
			})
		: intl.formatMessage(sortableMessages.returned, slotValues(item, slot))
}

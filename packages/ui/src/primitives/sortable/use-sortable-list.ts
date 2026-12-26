'use client'

import type {
	Announcements,
	ClientRect,
	DragEndEvent,
	DragStartEvent,
	Modifier,
	UniqueIdentifier,
} from '@dnd-kit/core'
import { closestCenter } from '@dnd-kit/core'
import type { SortingStrategy } from '@dnd-kit/sortable'
import {
	arrayMove,
	horizontalListSortingStrategy,
	rectSortingStrategy,
	verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useIsRtl } from '../../hooks/use-is-rtl'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import type { Orientation } from '../../types/orientation'
import type { ReorderDetail } from '../../types/reorder-detail'
import { sameElements } from '../../utilities/same-elements'
import { useIntl } from '../intl/context'
import type { IntlShape } from '../intl/types'
import type { SortableSlot } from './sortable-messages'
import {
	sortableDroppedText,
	sortableMessages,
	sortableMovedText,
	sortablePickedUpText,
	sortableReturnedText,
} from './sortable-messages'
import { useSortableContext } from './use-sortable-context'
import type { SortableTouch } from './use-sortable-sensors'

/**
 * dnd-kit modifier that holds a drag on the x-axis. It zeroes the vertical part
 * of the transform. It is the same as `restrictToHorizontalAxis` of
 * `@dnd-kit/modifiers`, without the dependency.
 *
 * @internal
 */
export const restrictToHorizontalAxis: Modifier = ({ transform }) => ({ ...transform, y: 0 })

/**
 * dnd-kit modifier that holds a drag on the y-axis. It zeroes the horizontal part
 * of the transform. It is the same as `restrictToVerticalAxis` of
 * `@dnd-kit/modifiers`, without the dependency.
 *
 * @internal
 */
export const restrictToVerticalAxis: Modifier = ({ transform }) => ({ ...transform, x: 0 })

/**
 * The dnd-kit announcements of a sortable list, in the language of `intl`. Each
 * names the item and its 1-based position, never the generated id that dnd-kit
 * reads by default.
 *
 * @param intl - The intl of the reader.
 * @param itemIds - The ids in their order before the drag.
 * @param name - The name of the item with an id.
 * @param target - The index that a drop of an item over another item gives it.
 * @internal
 */
export function sortableAnnouncements(
	intl: IntlShape,
	itemIds: readonly string[],
	name: (id: string) => string,
	target: (id: string, overId: string) => number,
): Announcements {
	const label = (id: UniqueIdentifier) => name(String(id))

	const slotAt = (index: number): SortableSlot => ({ position: index + 1, total: itemIds.length })

	const start = (id: UniqueIdentifier) => slotAt(itemIds.indexOf(String(id)))

	const landing = (id: UniqueIdentifier, overId: UniqueIdentifier) =>
		slotAt(target(String(id), String(overId)))

	return {
		onDragStart: ({ active }) => sortablePickedUpText(intl, label(active.id), start(active.id)),
		onDragOver: ({ active, over }) =>
			over ? sortableMovedText(intl, label(active.id), landing(active.id, over.id)) : undefined,
		onDragEnd: ({ active, over }) =>
			sortableDroppedText(
				intl,
				label(active.id),
				over ? landing(active.id, over.id) : start(active.id),
			),
		onDragCancel: ({ active }) => sortableReturnedText(intl, label(active.id), start(active.id)),
	}
}

/**
 * Options for {@link useSortableList}: the items, the key extractor, the axis, and the reorder report.
 *
 * @internal
 */
export type SortableListOptions<T> = {
	/** Ordered items. */
	items: T[]
	/** Stable key extractor. */
	getKey: (item: T) => string
	/**
	 * Called with the next ordering and the move whenever the list reorders: the
	 * key of the item, its index before, and its index after. Omit for read-only.
	 */
	onReorder?: (next: T[], detail: ReorderDetail) => void
	/**
	 * The order that {@link onReorder} gives for a next order, when its owner can
	 * settle a move of `item` at another place. The announcements read the place of
	 * the item from it. Without it, the next order holds.
	 */
	settle?: (next: T[], item: T) => T[]
	/** Layout axis, or `'grid'` for items in rows that wrap. @defaultValue 'vertical' */
	orientation?: Orientation | 'grid'
	/**
	 * Disable pointer + keyboard interaction. A drag that runs when the list
	 * turns disabled, or when a lock scope locks it, ends as a cancel at its drop.
	 * @defaultValue false
	 */
	disabled?: boolean
	/** Called when a drag begins, with the item being dragged. */
	onDragStart?: (item: T) => void
	/**
	 * Called with the item that was dragged when a drag concludes: a drop
	 * (whether or not it reordered), a cancel, or an unmount of the list. Fires
	 * after any {@link onReorder}, so the two together bracket the interaction.
	 */
	onDragEnd?: (item: T) => void
	/**
	 * Names an item for the drag announcements, such as its label. Without it,
	 * the announcements read the key of the item.
	 */
	describe?: (item: T) => string
	/**
	 * How the keyboard moves an item (see `useSortableContext`). With `'lift'`,
	 * the owner reorders with keys of its own, and the drag takes only a pointer.
	 * @defaultValue 'sensor'
	 */
	keyboard?: 'sensor' | 'lift'
	/** How a finger starts a drag: with a move on a grip, or with a hold. @defaultValue 'move' */
	touch?: SortableTouch
}

/** A rect seen in a mirror: its left and right edges swap sides of zero. */
function mirror(rect: ClientRect): ClientRect {
	return { ...rect, left: -rect.right, right: -rect.left }
}

/**
 * `horizontalListSortingStrategy` for a row that runs right to left. The
 * strategy of dnd-kit takes the next item to be on the right. This one sorts
 * the mirrored rects and mirrors the shift back, so items of different widths
 * move by the right distance.
 *
 * @internal
 */
export const horizontalRtlSortingStrategy: SortingStrategy = (args) => {
	const shift = horizontalListSortingStrategy({
		...args,
		rects: args.rects.map(mirror),
		activeNodeRect: args.activeNodeRect && mirror(args.activeNodeRect),
	})

	return shift && { ...shift, x: -shift.x }
}

/**
 * Single-list reorder hook backed by @dnd-kit. Owns the drag lifecycle and
 * commits reorders via `arrayMove`, leaving rendering of `<DndContext>` and
 * `<SortableContext>` to the caller. It builds on {@link useSortableContext},
 * and arms the keyboard sensor of dnd-kit only for `keyboard: 'sensor'`. It announces each drag step by the
 * item's name and position, in the language of the reader (see
 * {@link sortableAnnouncements}).
 *
 * @returns `{ itemIds, strategy, activeId, dndContextProps }`: the keyed id
 * list and sorting `strategy` for `<SortableContext>`. `activeId` is the item
 * being dragged (or `null`). `dndContextProps` spreads onto `<DndContext>`: an
 * id that the server and the browser agree on, sensors, collision detection,
 * and drag handlers.
 *
 * @internal
 */
export function useSortableList<T>({
	items,
	getKey,
	onReorder,
	settle: settleOrder,
	orientation = 'vertical',
	disabled = false,
	onDragStart,
	onDragEnd,
	describe,
	keyboard = 'sensor',
	touch,
}: SortableListOptions<T>) {
	const intl = useIntl()

	const interactive = !disabled && !!onReorder

	const [activeId, setActiveId] = useState<string | null>(null)

	// The item picked up at drag start, held so `onDragEnd` fires with it from a
	// drop, a cancel, and an unmount: the cancel event carries no reliable target.
	// Each ending clears it, so a second ending reports no end.
	const draggedItemRef = useRef<T | null>(null)

	// The previous array while the keys do not change. `SortableContext` keys its
	// own memo on this array, so a new array re-renders each sortable item. A
	// caller with an inline `getKey` or derived `items` would give one each render.
	const itemIds = useStableValue(items.map(getKey), sameElements)

	const rtl = useIsRtl()

	const horizontalStrategy = rtl ? horizontalRtlSortingStrategy : horizontalListSortingStrategy

	const strategies = {
		vertical: verticalListSortingStrategy,
		horizontal: horizontalStrategy,
		// It moves each item to the box of another item, so it holds in each direction of the text.
		grid: rectSortingStrategy,
	}

	const strategy = strategies[orientation]

	const handleDragStart = useCallback(
		(event: DragStartEvent) => {
			const id = String(event.active.id)

			setActiveId(id)

			// Resolve and cache the dragged item only when a lifecycle callback wants
			// it, so a plain reorder-only list pays nothing.
			if (onDragStart || onDragEnd) {
				const item = items.find((candidate) => getKey(candidate) === id) ?? null

				draggedItemRef.current = item

				if (item != null) onDragStart?.(item)
			}
		},
		[items, getKey, onDragStart, onDragEnd],
	)

	// The head both endings share: clear the active item and hand back the item
	// the drag carried, so each ending reports it after its own work.
	const settle = useCallback(() => {
		setActiveId(null)

		const dragged = draggedItemRef.current

		draggedItemRef.current = null

		return dragged
	}, [])

	const handleDragCancel = useStableEvent(() => {
		const dragged = settle()

		if (dragged != null) onDragEnd?.(dragged)
	})

	// The unmount ends a live drag as a cancel, which reports no move. The cancel
	// keeps its identity, so only the unmount runs the cleanup.
	useLayoutEffect(() => handleDragCancel, [handleDragCancel])

	const handleDragEnd = useCallback(
		(event: DragEndEvent) => {
			const dragged = settle()

			const { active, over } = event

			if (onReorder && over && active.id !== over.id) {
				const from = itemIds.indexOf(String(active.id))

				const to = itemIds.indexOf(String(over.id))

				if (from !== -1 && to !== -1)
					onReorder(arrayMove(items, from, to), { key: String(active.id), from, to })
			}

			if (dragged != null) onDragEnd?.(dragged)
		},
		[settle, itemIds, items, onReorder, onDragEnd],
	)

	// Read at drag time, so an inline `describe` or `getKey` keeps the announcements.
	const getName = useStableEvent((id: string) => {
		const item = items.find((candidate) => getKey(candidate) === id)

		if (item === undefined) return intl.formatMessage(sortableMessages.unnamedItem)

		return describe?.(item) ?? id
	})

	// Read at drag time, as the names are. A drop over an id that is not in the
	// list commits nothing, so there is no order to settle.
	const getTarget = useStableEvent((id: string, overId: string) => {
		const from = itemIds.indexOf(id)

		const to = itemIds.indexOf(overId)

		const item = items[from]

		if (!settleOrder || item === undefined || to === -1) return to

		return settleOrder(arrayMove(items, from, to), item).indexOf(item)
	})

	const announcements = useMemo(
		() => sortableAnnouncements(intl, itemIds, getName, getTarget),
		[intl, itemIds, getName, getTarget],
	)

	// A drag that runs when the list turns disabled, or when a lock arrives, ends
	// as a cancel at its drop. No drop that commits nothing is announced.
	const { contextProps } = useSortableContext({
		keyboard,
		touch,
		announcements,
		dragging: activeId !== null,
		interactive,
	})

	const dndContextProps = useMemo(
		() => ({
			...contextProps,
			collisionDetection: closestCenter,
			onDragStart: handleDragStart,
			onDragEnd: handleDragEnd,
			onDragCancel: handleDragCancel,
		}),
		[contextProps, handleDragStart, handleDragEnd, handleDragCancel],
	)

	return { itemIds, strategy, activeId, dndContextProps }
}

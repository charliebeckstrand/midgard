'use client'

import type {
	Announcements,
	CollisionDetection,
	DragCancelEvent,
	DragEndEvent,
	DragOverEvent,
	DragStartEvent,
	UniqueIdentifier,
} from '@dnd-kit/core'
import { closestCorners } from '@dnd-kit/core'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useAnimationFrame } from '../../hooks/use-animation-frame'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../intl/context'
import type { IntlShape } from '../intl/types'
import type { BoardNames, BoardReorderDetail, BoardRule, SortableContainer } from './sortable-board'
import {
	currentSlot,
	describeMove,
	describeReturn,
	dropMove,
	indexBoard,
	namedSlot,
	overSlot,
	returnMove,
	reuseContainerIds,
	ruledOverMove,
	targetContainerIndex,
} from './sortable-board'
import { sortableDroppedText, sortablePickedUpText } from './sortable-messages'
import { useSortableContext } from './use-sortable-context'

/**
 * The dnd-kit announcements of a pointer drag on a board. Each names the item,
 * its position, and its container, in the language of `intl`.
 *
 * @param intl - The intl of the reader.
 * @param containers - The containers of the last commit. dnd-kit reads each
 * announcement before the board renders the move of that step.
 * @param startContainers - The containers at the drag start. A cancel puts the
 * item back there.
 * @param getKey - The key of an item.
 * @param names - The names of the items and the containers.
 * @param rule - The rule of the containers that an item can enter. Over a
 * container that refuses the item, the item goes back to its start.
 * @internal
 */
export function boardAnnouncements<T, C extends SortableContainer<T>>(
	intl: IntlShape,
	containers: () => readonly C[],
	startContainers: () => readonly C[],
	getKey: (item: T) => string,
	names: BoardNames,
	rule?: BoardRule<T, C>,
): Announcements {
	const id = (value: UniqueIdentifier) => String(value)

	const board = () => indexBoard(containers(), getKey)

	return {
		onDragStart: ({ active }) => {
			const itemId = id(active.id)

			const slot = currentSlot(board(), itemId)

			return sortablePickedUpText(intl, names.item(itemId), slot && namedSlot(names, slot))
		},
		onDragOver: ({ active, over }) => {
			if (!over) return undefined

			const itemId = id(active.id)

			const now = board()

			const origin = indexBoard(startContainers(), getKey)

			const { refusedId, move } = ruledOverMove(rule, now, origin, itemId, id(over.id))

			if (refusedId !== null)
				return move ? describeReturn(intl, names, itemId, move.slot) : undefined

			const slot = overSlot(now, itemId, id(over.id))

			return slot ? describeMove(intl, names, itemId, slot) : undefined
		},
		onDragEnd: ({ active, over }) => {
			const itemId = id(active.id)

			const now = board()

			const from = currentSlot(now, itemId)

			// A drop commits the slot under the pointer only in the container that
			// holds the item. The drag-over before it moved the item into that
			// container.
			const to = over ? overSlot(now, itemId, id(over.id)) : from

			const slot = to?.containerId === from?.containerId ? to : from

			return sortableDroppedText(intl, names.item(itemId), slot && namedSlot(names, slot))
		},
		onDragCancel: ({ active }) => {
			const itemId = id(active.id)

			const now = board()

			const move = returnMove(now, indexBoard(startContainers(), getKey), itemId)

			if (move) return describeReturn(intl, names, itemId, move.slot)

			// The container of the drag start is gone, so the item stays where it is.
			const slot = currentSlot(now, itemId)

			return sortableDroppedText(intl, names.item(itemId), slot && namedSlot(names, slot))
		},
	}
}

/**
 * Options for {@link useSortableContainers}: the containers, the key
 * extractor, the reorder report, the drag state, and the names for the
 * announcements.
 *
 * @internal
 */
export type SortableContainersOptions<T, C extends SortableContainer<T>> = {
	/** Ordered containers. Each has a stable `id` and an `items` array. */
	containers: C[]
	/** Stable key extractor for items. */
	getKey: (item: T) => string
	/**
	 * Called with the next containers and the move whenever an item moves. Omit
	 * for read-only.
	 */
	onReorder?: (next: C[], detail: BoardReorderDetail) => void
	/**
	 * Disable the pointer drag. A drag that runs when the board turns disabled,
	 * or when a lock scope locks it, ends as a cancel at its drop.
	 * @defaultValue false
	 */
	disabled?: boolean
	/**
	 * The rule of the containers that an item can enter. Over a container that
	 * refuses the item, a drag puts the item back at its start.
	 */
	rule?: BoardRule<T, C>
	/**
	 * The names of the items and the containers for the announcements. The hook
	 * reads them at drag time, so each call can read the DOM of that moment.
	 */
	names: BoardNames
	/**
	 * The collision detection of the board.
	 *
	 * @defaultValue `closestCorners`, which finds the container under the
	 * pointer when the containers are side by side.
	 */
	collisionDetection?: CollisionDetection
	/** Called when a pointer drag begins, with the item that it moves. */
	onDragStart?: (item: T) => void
	/**
	 * Called with the item that was dragged when a drag concludes: a drop
	 * (whether or not it moved the item), a cancel, or an unmount of the board.
	 * An unmount ends the drag as a cancel does. Fires after any
	 * {@link onReorder}, so the two together bracket the interaction.
	 */
	onDragEnd?: (item: T) => void
}

/**
 * A reorder hook over @dnd-kit for more than one container. An item moves
 * within its container and across the containers of a board. It builds on
 * {@link useSortableContext} with no keyboard sensor, because the owner lifts
 * an item with `useKeyboardLifted`. It announces each drag step by the name of
 * the item, its position, and its container, in the language of the reader
 * (see {@link boardAnnouncements}).
 *
 * @remarks
 * A cross-container drag reports the move into the new container on
 * drag-over. The drop then commits the slot that the preview shows, which is
 * the slot of the item under the pointer, in the same way as a drop in the
 * same container. A drop at the slot where the item came into the container
 * reports nothing more. A cancel after a cross-container move reports the move
 * of the item back to its place at the drag start. Each other change to the
 * containers since then stays.
 *
 * After a cross-container move, the hook ignores an over in the container
 * that the item left. It does this until the frame after the moved containers
 * commit. Until then, the collision check can read the container rects from
 * before the move. Thus a drag near the edge of two containers does not flip
 * the item between them.
 *
 * Over a container that `rule` refuses, a drag reports the move of the item back
 * to its place at the drag start, so a drop there changes nothing. It also reports
 * the return when the consumer did not commit the move before it yet.
 *
 * @returns `activeId`, the key of the item that the drag moves (or `null`).
 * `dropContainerId`, the container that the drop goes to when it is not the
 * container of the drag start (or `null`). `refusedContainerId`, the container
 * under the drag that refuses the item (or `null`). `containerItemIds`, the item keys of each container for
 * its `<SortableContext>`. `commits`, which is true while a move can commit.
 * `dndContextProps`, which spreads onto `<DndContext>`.
 *
 * @internal
 */
export function useSortableContainers<T, C extends SortableContainer<T>>({
	containers,
	getKey,
	onReorder,
	disabled = false,
	rule,
	names,
	collisionDetection = closestCorners,
	onDragStart,
	onDragEnd,
}: SortableContainersOptions<T, C>) {
	const interactive = !disabled && !!onReorder

	const [activeId, setActiveId] = useState<string | null>(null)

	// The container that holds the item at the drag start.
	const [originContainerId, setOriginContainerId] = useState<string | null>(null)

	// The container under the drag that refuses the item.
	const [refusedContainerId, setRefusedContainerId] = useState<string | null>(null)

	// A container whose item ids do not change keeps its array. The array is the
	// `items` of the container's `SortableContext`, so a new array renders each
	// item of the container. A move then renders no item in a container that it
	// does not touch.
	const [containerItemIds, setContainerItemIds] = useState(() =>
		reuseContainerIds({}, containers, getKey),
	)

	const [prevContainers, setPrevContainers] = useState(containers)

	if (prevContainers !== containers) {
		setPrevContainers(containers)

		setContainerItemIds((prev) => reuseContainerIds(prev, containers, getKey))
	}

	// The index of the board, for `dragOver`, which fires per pointer move.
	const board = useMemo(() => indexBoard(containers, getKey), [containers, getKey])

	// The id of the container that holds an item, or that a drag target names.
	const getTarget = (id: string) => containers[targetContainerIndex(board, id)]?.id

	const getHolder = (itemId: string) => {
		const place = board.places.get(itemId)

		return place ? containers[place.containerIndex]?.id : undefined
	}

	// The live move on drag-over puts the item in the container that the drop
	// goes to. That container shows the drop, unless the drag started in it.
	const holderId = activeId === null ? null : (getHolder(activeId) ?? null)

	const dropContainerId = holderId === originContainerId ? null : holderId

	// The containers at the drag start. A cancel after a cross-container move
	// reads the place of the item there. `null` when no move occurred.
	const originContainers = useRef<C[] | null>(null)

	const startContainers = useRef<C[]>(containers)

	// The live drag, from its start to its end: the key of the item, and the item,
	// held so `onDragEnd` fires with it from a drop, a cancel, and an unmount.
	// `null` when no drag is live, so a second end of one drag reports no end.
	const live = useRef<{ id: string; item: T | null } | null>(null)

	// The last cross-container move, until the frame after its containers
	// commit. `from` is the container that the item left. `containers` are the
	// containers before the move. `null` when no move waits for that frame.
	const freshMove = useRef<{ from: string; containers: C[] } | null>(null)

	const settleFrame = useAnimationFrame()

	const clearFreshMove = () => {
		settleFrame.clear()

		freshMove.current = null
	}

	// The board measures the moved containers when they commit. An over in the
	// container that the item left is the pointer again from the next frame.
	useEffect(() => {
		const fresh = freshMove.current

		if (fresh === null || fresh.containers === containers) return

		settleFrame.set(() => {
			freshMove.current = null
		})
	}, [containers, settleFrame])

	const handleDragStart = useStableEvent((event: DragStartEvent) => {
		const itemId = String(event.active.id)

		clearFreshMove()

		startContainers.current = containers

		originContainers.current = null

		setActiveId(itemId)

		setOriginContainerId(getHolder(itemId) ?? null)

		const place = board.places.get(itemId)

		const item = place && containers[place.containerIndex]?.items[place.itemIndex]

		live.current = { id: itemId, item: item ?? null }

		if (item !== undefined) onDragStart?.(item)
	})

	const moveOver = (itemId: string, overId: string) => {
		const fresh = freshMove.current

		if (!onReorder) return

		const from = getHolder(itemId)

		const start = indexBoard(startContainers.current, getKey)

		// A consumer can commit a move late, so the item can look at home while a
		// move away from it waits.
		const waits = originContainers.current !== null

		const { refusedId, move } = ruledOverMove(rule, board, start, itemId, overId, waits)

		setRefusedContainerId(refusedId)

		// The collision check can read the rects from before the last move. An
		// over in the container that the item left then moves the item back.
		if (fresh !== null && getTarget(overId) === fresh.from) return

		if (!move) return

		onReorder(move.containers, move.detail)

		// An item that is back at its start has no move for a cancel to undo.
		originContainers.current =
			refusedId === null ? (originContainers.current ?? startContainers.current) : null

		if (from === undefined) return

		settleFrame.clear()

		freshMove.current = { from, containers }
	}

	const handleDragOver = useStableEvent(({ active, over }: DragOverEvent) => {
		if (over) moveOver(String(active.id), String(over.id))
		else setRefusedContainerId(null)
	})

	// The drop, the cancel, and the unmount end the drag the same way. It gives
	// the containers from the drag start, or `null` when no move occurred, and the
	// live drag, or `null` when no drag is live.
	const endDrag = () => {
		clearFreshMove()

		setActiveId(null)

		setOriginContainerId(null)

		setRefusedContainerId(null)

		const start = originContainers.current

		const ended = live.current

		originContainers.current = null

		live.current = null

		return { start, ended }
	}

	const handleDragEnd = useStableEvent((event: DragEndEvent) => {
		const { ended } = endDrag()

		const { active, over } = event

		if (onReorder && over) {
			// The item is in the container under the pointer by now: drag-over moved
			// it there on a cross-container drag. The preview shows the item at the
			// slot of the item under the pointer, so the drop commits that slot.
			const move = dropMove(board, String(active.id), String(over.id))

			if (move) onReorder(move.containers, move.detail)
		}

		if (ended?.item != null) onDragEnd?.(ended.item)
	})

	// A cancel after a cross-container move reports the move of the item back to
	// its place at the drag start. It reads the item of the live
	// drag, so the unmount can call it with no event.
	const handleDragCancel = useStableEvent((_event?: DragCancelEvent) => {
		const { start, ended } = endDrag()

		if (ended === null) return

		const move = start && returnMove(board, indexBoard(start, getKey), ended.id)

		if (move) onReorder?.(move.containers, move.detail)

		if (ended.item !== null) onDragEnd?.(ended.item)
	})

	// The unmount ends a live drag as a cancel, so the item goes back. The cancel
	// keeps its identity, so only the unmount runs the cleanup.
	useLayoutEffect(() => handleDragCancel, [handleDragCancel])

	// Read at drag time, so the announcements keep one identity. dnd-kit reads
	// each announcement before the board renders the move of that step.
	const readContainers = useStableEvent(() => containers)

	const readStartContainers = useStableEvent(() => startContainers.current)

	const readKey = useStableEvent(getKey)

	const itemName = useStableEvent((itemId: string) => names.item(itemId))

	const containerName = useStableEvent((containerId: string) => names.container(containerId))

	const readRule = useStableEvent((item: T, move: { from: C; to: C }) => rule?.(item, move) ?? true)

	const intl = useIntl()

	const announcements = useMemo(
		() =>
			boardAnnouncements(
				intl,
				readContainers,
				readStartContainers,
				readKey,
				{
					item: itemName,
					container: containerName,
				},
				readRule,
			),
		[intl, readContainers, readStartContainers, readKey, itemName, containerName, readRule],
	)

	// A move stops while the board is disabled or locked, such as a `Form` while
	// a submit runs: the live moves of a pointer drag stop, and its drop is a
	// cancel. A drag that started before stays wired to its end and its cancel,
	// so it still ends, and the cancel reverts.
	const { commits, contextProps } = useSortableContext({
		keyboard: 'lift',
		announcements,
		dragging: activeId !== null,
		refused: refusedContainerId !== null,
		interactive,
	})

	const dndContextProps = useMemo(
		() => ({
			...contextProps,
			collisionDetection,
			onDragStart: interactive ? handleDragStart : undefined,
			onDragOver: commits ? handleDragOver : undefined,
			onDragEnd: handleDragEnd,
			onDragCancel: handleDragCancel,
		}),
		[
			contextProps,
			collisionDetection,
			interactive,
			commits,
			handleDragStart,
			handleDragOver,
			handleDragEnd,
			handleDragCancel,
		],
	)

	return {
		activeId,
		dropContainerId,
		refusedContainerId,
		containerItemIds,
		commits,
		dndContextProps,
	}
}

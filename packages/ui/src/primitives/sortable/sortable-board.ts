/**
 * The board model of a sortable list with more than one container. A board is
 * the ordered containers, each with its ordered items, and the key of each
 * item. The index reads the containers once, so each later lookup is a map
 * read. A pointer drag reads the index on each move, so no lookup scans the
 * board.
 *
 * Each move reads a board, and gives the next containers, the slot that the
 * item lands in, and the detail of the move. A move that changes nothing gives `null`, so the caller
 * reports no reorder. Each container that a move does not touch keeps its
 * identity.
 *
 * A pointer drag has two moves. On drag-over, an item moves into the container
 * under the pointer. On the drop, the item takes the slot of the item under the
 * pointer in its container.
 */

import type { ReorderDetail } from '../../types/reorder-detail'
import { findReturnIndex, moveItem } from '../../utilities/move-item'
import { sameElements } from '../../utilities/same-elements'
import type { IntlShape } from '../intl/types'
import type { SortableSlot } from './sortable-messages'
import { sortableMovedText, sortableReturnedText, sortableSubject } from './sortable-messages'

/**
 * Minimum that a container of a board must satisfy: a stable `id` and an
 * `items` array. Extend it with the metadata of the container.
 *
 * @internal
 */
export type SortableContainer<T> = { id: string; items: T[] }

/** The place of an item: the index of its container, and its index in that container. @internal */
export type BoardPlace = { containerIndex: number; itemIndex: number }

/**
 * The containers of a board, its key extractor, and the indexes that find an
 * item and a container by key.
 *
 * @internal
 */
export type SortableBoard<T, C extends SortableContainer<T>> = {
	readonly containers: readonly C[]
	readonly getKey: (item: T) => string
	/** Item key → the place of the item. The last item with a repeated key wins. */
	readonly places: ReadonlyMap<string, BoardPlace>
	/** Container id → the index of the container. */
	readonly containerIndexes: ReadonlyMap<string, number>
}

/**
 * The slot of an item in words that a reader counts: its container, its
 * 1-based position, and the number of items in that container with the item in
 * it.
 *
 * @internal
 */
export type BoardSlot = { containerId: string; position: number; total: number }

/**
 * The move of one item on a board. It gives the key of the item, and its
 * index in its container before and after the move. It also gives the ids of
 * the two containers, which are the same for a move in one container.
 *
 * @internal
 */
export type BoardReorderDetail = ReorderDetail & { fromContainer: string; toContainer: string }

/** The result of a move: the next containers, the slot that the item lands in, and the detail of the move. @internal */
export type BoardMove<C> = { containers: C[]; slot: BoardSlot; detail: BoardReorderDetail }

/**
 * The names that the announcements of a board read. The caller reads them from
 * the DOM of that moment.
 *
 * @internal
 */
export type BoardNames = {
	item: (itemId: string) => string
	container: (containerId: string) => string
}

/**
 * Tells whether an item can go from its container into another one. `from` is
 * the container as it was at the start of the drag or the lift, so it holds the
 * item. `to` is the container as it is now, without the item.
 *
 * @internal
 */
export type BoardRule<T, C> = (item: T, move: { from: C; to: C }) => boolean

/** Indexes `containers` for the lookups of a board. @internal */
export function indexBoard<T, C extends SortableContainer<T>>(
	containers: readonly C[],
	getKey: (item: T) => string,
): SortableBoard<T, C> {
	const places = new Map<string, BoardPlace>()

	const containerIndexes = new Map<string, number>()

	containers.forEach((container, containerIndex) => {
		containerIndexes.set(container.id, containerIndex)

		container.items.forEach((item, itemIndex) => {
			places.set(getKey(item), { containerIndex, itemIndex })
		})
	})

	return { containers, getKey, places, containerIndexes }
}

/**
 * The container that a drag target names: the container with the id `id`, or
 * else the container that holds the item with the key `id`.
 *
 * @returns The index of the container, or `-1` when the id names neither.
 * @internal
 */
export function targetContainerIndex<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	id: string,
): number {
	return board.containerIndexes.get(id) ?? board.places.get(id)?.containerIndex ?? -1
}

/**
 * Whether the item `itemId` can be in the container `containerId` of `now`. The
 * `rule` decides for each container that the item was not in at the start of the
 * drag or the lift (`origin`) and is not in now. The item can always stay, and it
 * can always go back. Without a rule, the item can go into each container.
 *
 * @internal
 */
export function canEnter<T, C extends SortableContainer<T>>(
	rule: BoardRule<T, C> | undefined,
	now: SortableBoard<T, C>,
	origin: SortableBoard<T, C>,
	itemId: string,
	containerId: string,
): boolean {
	const place = origin.places.get(itemId)

	const from = place && origin.containers[place.containerIndex]

	const item = place && from?.items[place.itemIndex]

	const toIndex = now.containerIndexes.get(containerId)

	const to = toIndex === undefined ? undefined : now.containers[toIndex]

	if (!rule || !from || !to || item === undefined) return true

	if (to.id === from.id || toIndex === now.places.get(itemId)?.containerIndex) return true

	return rule(item, { from, to })
}

/**
 * The item keys of each container, keyed by container id. A container whose
 * keys equal its `prev` keys keeps the `prev` array, so a consumer that
 * compares the arrays by identity renders only the containers that changed.
 *
 * @returns `prev` itself when no container changed.
 * @internal
 */
export function reuseContainerIds<T>(
	prev: Readonly<Record<string, string[]>>,
	containers: readonly SortableContainer<T>[],
	getKey: (item: T) => string,
): Record<string, string[]> {
	let changed = Object.keys(prev).length !== containers.length

	const next: Record<string, string[]> = {}

	for (const container of containers) {
		const ids = container.items.map(getKey)

		const prevIds = prev[container.id]

		const same = sameElements(prevIds, ids)

		next[container.id] = same && prevIds ? prevIds : ids

		if (!same) changed = true
	}

	return changed ? next : prev
}

/**
 * The slot of an item where it is now.
 *
 * @returns `null` for an item in no container.
 * @internal
 */
export function currentSlot<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	itemId: string,
): BoardSlot | null {
	const place = board.places.get(itemId)

	const container = place && board.containers[place.containerIndex]

	if (!place || !container) return null

	return { containerId: container.id, position: place.itemIndex + 1, total: container.items.length }
}

/**
 * The slot that a pointer over `overId` gives an item. It is the slot that the
 * drag moves commit. Over an item of the same container, the item takes the
 * slot of that item. Over an item of a different container, the item goes in
 * before that item. Over a different container, the item goes last.
 *
 * @returns The current slot when the target is in no container.
 * @internal
 */
export function overSlot<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	itemId: string,
	overId: string,
): BoardSlot | null {
	const from = currentSlot(board, itemId)

	const container = board.containers[targetContainerIndex(board, overId)]

	if (!from || !container) return from

	// A container id names no item, so a pointer over a container has no item index.
	const overPlace = board.containerIndexes.has(overId) ? undefined : board.places.get(overId)

	const index = overPlace?.itemIndex ?? -1

	if (container.id === from.containerId) {
		return index === -1
			? from
			: { containerId: container.id, position: index + 1, total: from.total }
	}

	const total = container.items.length + 1

	return { containerId: container.id, position: index === -1 ? total : index + 1, total }
}

/**
 * The slot of an item in the words of an announcement: its position, the count
 * of its container, and the name of the container.
 *
 * @internal
 */
export function namedSlot(names: BoardNames, slot: BoardSlot): SortableSlot {
	return {
		position: slot.position,
		total: slot.total,
		container: names.container(slot.containerId),
	}
}

/**
 * The name of an item, then its position and its container when it has a slot.
 *
 * @internal
 */
export function describeItem(
	intl: IntlShape,
	names: BoardNames,
	itemId: string,
	slot: BoardSlot | null,
): string {
	return sortableSubject(intl, names.item(itemId), slot && namedSlot(names, slot))
}

/** The text when an item moves to `slot`. @internal */
export function describeMove(
	intl: IntlShape,
	names: BoardNames,
	itemId: string,
	slot: BoardSlot,
): string {
	return sortableMovedText(intl, names.item(itemId), namedSlot(names, slot))
}

/**
 * The text when a cancel puts an item back at `slot` ({@link returnMove}).
 *
 * @internal
 */
export function describeReturn(
	intl: IntlShape,
	names: BoardNames,
	itemId: string,
	slot: BoardSlot,
): string {
	return sortableReturnedText(intl, names.item(itemId), namedSlot(names, slot))
}

/**
 * The move of the item at `from` to `to`. In a different container,
 * `to.itemIndex` is the index that the item takes in the target container.
 *
 * The caller must give places on the board. Each container that the move does
 * not touch keeps its identity.
 *
 * @internal
 */
export function boardMove<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	from: BoardPlace,
	to: BoardPlace,
): BoardMove<C> | null {
	const source = board.containers[from.containerIndex]

	const target = board.containers[to.containerIndex]

	const item = source?.items[from.itemIndex]

	if (!source || !target || item === undefined) return null

	const detail = {
		key: board.getKey(item),
		from: from.itemIndex,
		to: to.itemIndex,
		fromContainer: source.id,
		toContainer: target.id,
	}

	if (from.containerIndex === to.containerIndex) {
		const items = moveItem(source.items, from.itemIndex, to.itemIndex)

		const containers = board.containers.map((container) =>
			container === source ? { ...container, items } : container,
		)

		const slot = { containerId: source.id, position: to.itemIndex + 1, total: items.length }

		return { containers: containers as C[], slot, detail }
	}

	const sourceItems = source.items.filter((_, index) => index !== from.itemIndex)

	const targetItems = target.items.toSpliced(to.itemIndex, 0, item)

	const containers = board.containers.map((container, index) => {
		if (index === from.containerIndex) return { ...container, items: sourceItems }

		if (index === to.containerIndex) return { ...container, items: targetItems }

		return container
	})

	const slot = { containerId: target.id, position: to.itemIndex + 1, total: targetItems.length }

	return { containers: containers as C[], slot, detail }
}

/**
 * The move of a cancel: the item `itemId` goes back to its place on the board of
 * `origin`, and the board of now keeps each other change since then, such as an
 * item that came or went. See {@link findReturnIndex} for the place in a
 * container that changed. The move can give the place that the item has now,
 * because a consumer can commit the last step late.
 *
 * @returns `null` when the item, or its container on the board of `origin`, is
 * gone from the board of now.
 * @internal
 */
export function returnMove<T, C extends SortableContainer<T>>(
	now: SortableBoard<T, C>,
	origin: SortableBoard<T, C>,
	itemId: string,
): BoardMove<C> | null {
	const from = now.places.get(itemId)

	const place = origin.places.get(itemId)

	const home = place && origin.containers[place.containerIndex]

	const containerIndex = home && now.containerIndexes.get(home.id)

	if (!from || !home || containerIndex === undefined) return null

	const keys = now.containers[containerIndex]?.items.map(now.getKey) ?? []

	const itemIndex = findReturnIndex(home.items.map(origin.getKey), keys, itemId)

	return boardMove(now, from, { containerIndex, itemIndex })
}

/**
 * The move of a drag over a container that refuses the item: the item `itemId`
 * goes back to its place on the board of `origin` ({@link returnMove}).
 *
 * @param waits - Whether the drag reported a move that the board of now can still
 * lack, because a consumer can commit it late.
 * @returns `null` when the item is in its container of `origin` already and no
 * move waits.
 * @internal
 */
export function homeMove<T, C extends SortableContainer<T>>(
	now: SortableBoard<T, C>,
	origin: SortableBoard<T, C>,
	itemId: string,
	waits: boolean,
): BoardMove<C> | null {
	const move = returnMove(now, origin, itemId)

	return waits || move?.detail.fromContainer !== move?.detail.toContainer ? move : null
}

/**
 * The move on drag-over: the item `activeId` goes into the container under the
 * pointer. Over an item, it goes in before that item. Over a container, it goes
 * last.
 *
 * @returns `null` when the pointer is over the container of the item. The drop
 * commits a move in the same container.
 * @internal
 */
export function dragOverMove<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	activeId: string,
	overId: string,
): BoardMove<C> | null {
	if (activeId === overId) return null

	const from = board.places.get(activeId)

	const containerIndex = targetContainerIndex(board, overId)

	const target = board.containers[containerIndex]

	if (!from || !target || from.containerIndex === containerIndex) return null

	const overContainer = board.containerIndexes.has(overId)

	const itemIndex = overContainer
		? target.items.length
		: (board.places.get(overId)?.itemIndex ?? target.items.length)

	return boardMove(board, from, { containerIndex, itemIndex })
}

/**
 * The move of a drag over `overId` under a rule. Over a container that refuses
 * the item, it is the {@link homeMove}, which reads `waits`. Else it is the
 * {@link dragOverMove}.
 *
 * @returns The id of the container when it refuses the item, and the move, or `null` when
 * the item stays where it is.
 * @internal
 */
export function ruledOverMove<T, C extends SortableContainer<T>>(
	rule: BoardRule<T, C> | undefined,
	board: SortableBoard<T, C>,
	origin: SortableBoard<T, C>,
	activeId: string,
	overId: string,
	waits = false,
): { refusedId: string | null; move: BoardMove<C> | null } {
	const target = board.containers[targetContainerIndex(board, overId)]

	if (target && !canEnter(rule, board, origin, activeId, target.id))
		return { refusedId: target.id, move: homeMove(board, origin, activeId, waits) }

	return { refusedId: null, move: dragOverMove(board, activeId, overId) }
}

/**
 * The move on the drop: the item `activeId` takes the slot of the item
 * `overId` in the same container. Drag-over moved the item into the container
 * under the pointer already.
 *
 * @returns `null` when the pointer is over a container, over an item of
 * another container, or over the item itself.
 * @internal
 */
export function dropMove<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	activeId: string,
	overId: string,
): BoardMove<C> | null {
	if (activeId === overId || board.containerIndexes.has(overId)) return null

	const from = board.places.get(activeId)

	const to = board.places.get(overId)

	if (!from || !to || from.containerIndex !== to.containerIndex) return null

	return boardMove(board, from, to)
}

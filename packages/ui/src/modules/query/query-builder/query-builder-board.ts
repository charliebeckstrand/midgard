import type {
	ClientRect,
	CollisionDescriptor,
	CollisionDetection,
	DroppableContainer,
} from '@dnd-kit/core'
import type { SortableContainer } from '../../../primitives/sortable/sortable-board'
import { findParent } from '../engine/query-tree'
import type { QueryGroup, QueryNode } from '../engine/types'
import type { QueryPlace } from './query-builder-move'

/**
 * The board of a pointer drag in a builder. Each group of the tree is a list of
 * the board, in the order of the document, and the items of a list are the
 * children of its group. A nested group is an item of the list of its parent
 * and a list of its own, and the ids of a drag must be unique, so a list takes
 * the id `list:<group id>`.
 */

/** The children of one group, as a list of the board. @internal */
export type QueryList = SortableContainer<QueryNode>

/** The prefix of the id of a list. */
const LIST_PREFIX = 'list:'

/** The id of the list of the group `groupId`. @internal */
export const listId = (groupId: string) => `${LIST_PREFIX}${groupId}`

/** The id of the group of the list `id`, or `null` when `id` names no list. @internal */
export const listGroupId = (id: string) =>
	id.startsWith(LIST_PREFIX) ? id.slice(LIST_PREFIX.length) : null

/** The lists of the board of `root`: `root`, then each nested group in the order of the document. @internal */
export function queryLists(root: QueryGroup): QueryList[] {
	const lists: QueryList[] = []

	const visit = (group: QueryGroup) => {
		lists.push({ id: listId(group.id), items: group.children })

		for (const child of group.children) if (child.type === 'group') visit(child)
	}

	visit(root)

	return lists
}

/** The place of the node `id` in `root`, or `null` for the root or a node that is not in the tree. @internal */
export function findPlace(root: QueryGroup, id: string): QueryPlace | null {
	const parent = findParent(root, id)

	if (parent === undefined) return null

	return { groupId: parent.id, index: parent.children.findIndex((child) => child.id === id) }
}

/**
 * The place of the node `id` on the board `lists`, or `null` when no list holds
 * it.
 *
 * @internal
 */
export function boardPlace(lists: readonly QueryList[], id: string): QueryPlace | null {
	for (const list of lists) {
		const index = list.items.findIndex((item) => item.id === id)

		const groupId = listGroupId(list.id)

		if (index !== -1 && groupId !== null) return { groupId, index }
	}

	return null
}

/** The measured box of each droppable, by its id. */
type DroppableRects = Parameters<CollisionDetection>[0]['droppableRects']

/** The middle height of a rect. */
const middle = (rect: ClientRect) => rect.top + rect.height / 2

/**
 * The innermost list whose box holds the height `y`. A list holds its nested
 * lists, so that list is the one with the smallest box. When no list holds
 * `y`, as at a pointer above or below the builder, it is the outermost list,
 * the one with the largest box.
 */
function targetList(
	droppables: readonly DroppableContainer[],
	rects: DroppableRects,
	y: number,
): DroppableContainer | null {
	let inner: { droppable: DroppableContainer; height: number } | null = null

	let outer: { droppable: DroppableContainer; height: number } | null = null

	for (const droppable of droppables) {
		const rect = rects.get(droppable.id)

		if (listGroupId(String(droppable.id)) === null || !rect) continue

		if (!outer || rect.height > outer.height) outer = { droppable, height: rect.height }

		if (y < rect.top || y > rect.bottom || (inner && rect.height >= inner.height)) continue

		inner = { droppable, height: rect.height }
	}

	return (inner ?? outer)?.droppable ?? null
}

/** The item of `list` whose middle is nearest the height `y`, or `null` when `list` has no item. */
function nearestItem(
	droppables: readonly DroppableContainer[],
	rects: DroppableRects,
	list: DroppableContainer,
	y: number,
): CollisionDescriptor | null {
	let nearest: CollisionDescriptor | null = null

	for (const droppable of droppables) {
		const rect = rects.get(droppable.id)

		if (droppable.data.current?.sortable?.containerId !== list.id || !rect) continue

		const value = Math.abs(middle(rect) - y)

		if (nearest && nearest.data.value <= value) continue

		nearest = { id: droppable.id, data: { droppableContainer: droppable, value } }
	}

	return nearest
}

/**
 * The collision detection of the board. Only the height of the pointer decides,
 * because the nodes move on the y axis.
 *
 * The list is the innermost list whose group holds the height, or the
 * outermost list when no group holds it. The over is
 * then the child of that list whose middle is nearest the height, or the list
 * when it has no child. Each droppable inside the dragged node is out, so a
 * group does not go into itself. The dragged node stays in, so it is the over
 * at its own slot.
 *
 * @internal
 */
export const queryCollision: CollisionDetection = ({
	active,
	collisionRect,
	droppableRects,
	droppableContainers,
	pointerCoordinates,
}) => {
	const y = pointerCoordinates?.y ?? middle(collisionRect)

	const dragged = droppableContainers.find((droppable) => droppable.id === active.id)?.node.current

	const free = droppableContainers.filter(
		(droppable) => droppable.id === active.id || !dragged?.contains(droppable.node.current ?? null),
	)

	const list = targetList(free, droppableRects, y)

	if (list === null) return []

	const item = nearestItem(free, droppableRects, list, y)

	return [item ?? { id: list.id, data: { droppableContainer: list, value: 0 } }]
}

'use client'

import { DndContext, useDndContext, useDroppable } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps, Ref } from 'react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createContext } from '../../../core/create-context'
import { useIntl } from '../../../primitives/intl/context'
import { PortalDragOverlay } from '../../../primitives/portal/portal-drag-overlay'
import type { BoardNames } from '../../../primitives/sortable/sortable-board'
import { useSortableContainers } from '../../../primitives/sortable/use-sortable-containers'
import { useSortableItem } from '../../../primitives/sortable/use-sortable-item'
import { k } from '../../../recipes/kata/query-builder'
import { describeNode } from '../engine/query-announcements'
import { queryMessages } from '../engine/query-messages'
import { findNode, moveChildInto } from '../engine/query-tree'
import type { QueryGroup, QueryNode } from '../engine/types'
import { useQueryBuilderActions, useQueryBuilderMove, useQueryBuilderState } from './context'
import {
	boardPlace,
	findPlace,
	listGroupId,
	listId,
	queryCollision,
	queryLists,
} from './query-builder-board'
import { QueryBuilderGroup } from './query-builder-group'
import { queryBuilderMessages } from './query-builder-messages'
import type { QueryPlace } from './query-builder-move'
import type { QueryBuilderSortableItemProps } from './query-builder-sortable-item'
import { QueryBuilderSortableItem } from './query-builder-sortable-item'

/** The slots of the query builder. */
const slots = k()

/** The state of the board that each list reads. */
type QueryBoardValue = {
	/** The item ids of each list, by the id of the list. */
	containerItemIds: Record<string, string[]>
	/** Whether a pointer drag can start. */
	interactive: boolean
}

const [QueryBoardContext, useQueryBoard] = createContext<QueryBoardValue>('QueryBuilderBoard')

/** The node of a pointer drag and the place that the preview shows it at. */
type QueryPreview = { id: string; place: QueryPlace }

/** The key of a node on the board. */
const getKey = (node: QueryNode) => node.id

/** The place of a node is the same in both. */
const samePlace = (a: QueryPlace | null, b: QueryPlace | null) =>
	a?.groupId === b?.groupId && a?.index === b?.index

/** Props for {@link QueryBuilderBoard}. @internal */
type QueryBuilderBoardProps = {
	/** The query tree of the builder. */
	root: QueryGroup
}

/**
 * The root group of a builder with the pointer drag of `useSortableContainers`.
 * Each group of the tree is a list of the board.
 *
 * @remarks
 * Through a drag, the board shows a preview: the tree of the builder with the
 * node moved to the place under the pointer. The value of the builder does not
 * change until the drop, which commits the move once. A cancel shows the tree
 * of the builder again and commits nothing. The group that the node enters
 * from another group sets `data-over`.
 *
 * The dragged node shows as a gap, and the overlay draws a copy of it under
 * the pointer (see {@link QueryDragCopy}).
 *
 * @internal
 */
function QueryBuilderBoard({ root }: QueryBuilderBoardProps) {
	const { fields, disabled } = useQueryBuilderState()

	const { moveInto } = useQueryBuilderActions()

	const shared = useQueryBuilderMove()

	const intl = useIntl()

	const [preview, setPreview] = useState<QueryPreview | null>(null)

	// The drop reads the place of the last move in the same event.
	const live = useRef<QueryPreview | null>(null)

	const show = (next: QueryPreview | null) => {
		live.current = next

		setPreview(next)
	}

	const tree = useMemo(
		() =>
			preview ? moveChildInto(root, preview.id, preview.place.groupId, preview.place.index) : root,
		[root, preview],
	)

	const lists = useMemo(() => queryLists(tree), [tree])

	const names: BoardNames = {
		item: (id) => {
			const node = findNode(tree, id)

			return node ? describeNode(intl, node, fields) : ''
		},
		container: (id) =>
			intl.formatMessage(
				listGroupId(id) === root.id ? queryBuilderMessages.topLevel : queryMessages.conditionGroup,
			),
	}

	const { dropContainerId, containerItemIds, commits, dndContextProps } = useSortableContainers({
		containers: lists,
		getKey,
		onReorder: (next) => {
			const id = live.current?.id

			const place = id === undefined ? null : boardPlace(next, id)

			if (id !== undefined && place) show({ id, place })
		},
		disabled,
		names,
		collisionDetection: queryCollision,
		onDragStart: (node) => {
			const place = findPlace(root, node.id)

			if (place) show({ id: node.id, place })
		},
		onDragEnd: (node) => {
			const end = live.current

			show(null)

			if (end && !samePlace(end.place, findPlace(root, node.id))) {
				moveInto(node.id, end.place.groupId, end.place.index)
			}
		},
	})

	const over = dropContainerId === null ? null : listGroupId(dropContainerId)

	useEffect(() => shared.setOver(over), [shared, over])

	const board = useMemo(
		() => ({ containerItemIds, interactive: commits }),
		[containerItemIds, commits],
	)

	return (
		<DndContext {...dndContextProps}>
			<QueryBoardContext value={board}>
				<QueryBuilderGroup group={tree} root />
			</QueryBoardContext>
			<QueryDragCopy />
		</DndContext>
	)
}

/** The item ids of a list that the board does not know. */
const NO_ITEMS: string[] = []

/** Props for {@link QueryBuilderList}. @internal */
type QueryBuilderListProps = ComponentProps<'div'> & {
	/** The group whose children the list holds. */
	groupId: string
	ref: Ref<HTMLDivElement>
}

/**
 * The list of the children of one group, as a list of the board. The box of
 * the group, with its header and its actions, takes the drop, so an empty
 * group takes a node too.
 *
 * @internal
 */
function QueryBuilderList({ groupId, ref, ...props }: QueryBuilderListProps) {
	const { containerItemIds, interactive } = useQueryBoard()

	const id = listId(groupId)

	const { setNodeRef } = useDroppable({ id, disabled: !interactive })

	const setGroup = useCallback(
		(list: HTMLDivElement | null) =>
			setNodeRef(list?.closest<HTMLElement>('[data-slot="query-group"]') ?? null),
		[setNodeRef],
	)

	const setList = useComposedRefs(setGroup, ref)

	return (
		<SortableContext
			id={id}
			items={containerItemIds[id] ?? NO_ITEMS}
			strategy={verticalListSortingStrategy}
		>
			<div ref={setList} {...props} />
		</SortableContext>
	)
}

/**
 * One node of the board: {@link QueryBuilderSortableItem} with the pointer drag
 * of dnd-kit. A pointer drag drops a keyboard lift.
 *
 * @internal
 */
function QueryBuilderDragItem(props: QueryBuilderSortableItemProps) {
	const { id, disabled, lifted, onBlur } = props

	const { setNodeRef, setActivatorNodeRef, listeners, style, dragging } = useSortableItem({
		id,
		disabled,
	})

	const pointerDrag = useDndContext().active !== null

	useEffect(() => {
		if (pointerDrag && lifted) onBlur()
	}, [pointerDrag, lifted, onBlur])

	const drag = useMemo(
		() => ({ setNodeRef, setActivatorNodeRef, listeners, style, dragging }),
		[setNodeRef, setActivatorNodeRef, listeners, style, dragging],
	)

	return <QueryBuilderSortableItem {...props} drag={drag} />
}

/**
 * The copy of the dragged node that the overlay draws under the pointer.
 *
 * @remarks
 * A live move puts the dragged node in another group, so the overlay cannot
 * render the node again: a second render of a group holds the dnd-kit ids of
 * its nodes twice. The overlay therefore holds a copy of the DOM of the node.
 * The copy has no ids, and it is `inert`, so it is out of the accessibility
 * tree and the tab order. The copy takes the width of the node where it is
 * now: a node in a nested group is narrower than at the drag start.
 *
 * @internal
 */
function QueryDragCopy() {
	const { activeNode, activeNodeRect } = useDndContext()

	const copy = useCallback(
		(host: HTMLDivElement | null) => {
			if (!host || !activeNode) return

			const node = activeNode.cloneNode(true) as HTMLElement

			// The gap of the dragged node is not part of its copy, and the copy is a
			// held node.
			node.removeAttribute('style')

			node.removeAttribute('data-placeholder')

			node.setAttribute('data-dragging', '')

			for (const element of [node, ...node.querySelectorAll('[id]')]) element.removeAttribute('id')

			host.replaceChildren(node)
		},
		[activeNode],
	)

	return (
		<PortalDragOverlay>
			{activeNode ? (
				<div
					ref={copy}
					inert
					data-slot="query-drag-copy"
					style={{ width: activeNodeRect?.width }}
					className={slots.sortable.copy}
				/>
			) : null}
		</PortalDragOverlay>
	)
}

/**
 * The parts of the pointer drag of a builder, over dnd-kit. They are in a
 * module of their own, which `useQueryBuilderDnd` loads when a builder that
 * reorders mounts, so a builder that does not reorder loads no dnd-kit code.
 *
 * @internal
 */
export const QueryBuilderDnd = {
	Board: QueryBuilderBoard,
	List: QueryBuilderList,
	Item: QueryBuilderDragItem,
}

/** The module that {@link QueryBuilderDnd} is the export of. @internal */
export type QueryBuilderDndParts = typeof QueryBuilderDnd

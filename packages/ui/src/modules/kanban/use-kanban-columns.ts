'use client'

import type { CollisionDetection, DndContextProps, Modifier, UniqueIdentifier } from '@dnd-kit/core'
import { closestCenter } from '@dnd-kit/core'
import type { RefObject } from 'react'
import { useCallback, useMemo } from 'react'
import { isRtl, logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import { useKeyboardReorder } from '../../hooks/use-keyboard-reorder'
import { keyMatcher, useKeyedStore } from '../../hooks/use-keyed-store'
import { useControlLock } from '../../primitives/control/context'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import type { SortableContainer } from '../../primitives/sortable/sortable-board'
import { clampToBoundingRect } from '../../primitives/sortable/sortable-bounds'
import type { SortableContextProps } from '../../primitives/sortable/use-sortable-context'
import { useSortableList } from '../../primitives/sortable/use-sortable-list'
import type { ReorderDetail } from '../../types/reorder-detail'
import { querySlot } from '../../utilities/query-slot'
import { columnName } from './kanban-names'

const COLUMN_PREFIX = 'kanban-column:'

const getColumnId = (column: { id: string }) => column.id

/**
 * The dnd-kit id of a column as an item of the row. A card and a column can have
 * the same key, and dnd-kit holds each item by its id, so the column takes a
 * prefix.
 *
 * @internal
 */
export const columnDragId = (columnId: string) => COLUMN_PREFIX + columnId

const getDragId = (column: { id: string }) => columnDragId(column.id)

const isColumn = (id: UniqueIdentifier) => String(id).startsWith(COLUMN_PREFIX)

/** The props of the `<DndContext>` for the drag of one kind of item. */
type KanbanDndProps = SortableContextProps &
	Pick<
		DndContextProps,
		'collisionDetection' | 'onDragStart' | 'onDragOver' | 'onDragEnd' | 'onDragCancel'
	>

/** The step of an arrow key along the row of the columns, or `null` for another key. */
function columnStep(key: string, board: HTMLElement | null): number | null {
	const logical = logicalArrowKey(key, board)

	if (logical === 'ArrowRight') return 1

	return logical === 'ArrowLeft' ? -1 : null
}

/**
 * Keeps a dragged column on the row of the columns, between the first column and
 * the last. The bounds are the full scroll width of the board, not its visible
 * box, so a column that the board shows in part does not jump when its drag
 * starts. A column past the last one would make the scroll width grow, and the
 * automatic scroll of the drag would not end.
 */
function holdInRow(
	board: HTMLElement | null,
	{ draggingNodeRect: rect, transform }: Parameters<Modifier>[0],
) {
	if (!board || !rect) return transform

	const { scrollLeft, scrollWidth, clientWidth } = board

	// In RTL, `scrollLeft` is 0 at the right end and negative to its left.
	const before = isRtl(board) ? scrollWidth - clientWidth + scrollLeft : scrollLeft

	const left = board.getBoundingClientRect().left - before

	return clampToBoundingRect(transform, rect, {
		...rect,
		left,
		right: left + scrollWidth,
		width: scrollWidth,
	})
}

/**
 * The reorder of the columns of a {@link Kanban}, by pointer drag, by keyboard
 * lift, and from the move menu of a {@link KanbanColumnHandle}. The model of the
 * keyboard and of the menu is `useKeyboardReorder`, as in a horizontal `List`.
 *
 * One `<DndContext>` holds the drag of the cards and the drag of the columns,
 * because a card finds its column in that context. `joinDrag` gives the props of
 * the two drags as one.
 *
 * @internal
 */
export function useKanbanColumns<T, C extends SortableContainer<T>>({
	columns,
	onReorder,
	disabled,
	onDragStart,
	containerRef,
}: {
	columns: C[]
	/** Called with the next columns and the move of the column. Omit it for columns that stay in place. */
	onReorder?: (next: C[], detail: ReorderDetail) => void
	disabled?: boolean
	/** Called when a pointer drag of a column starts. */
	onDragStart: () => void
	/** Board root; scopes the lookups of the columns and their handles. */
	containerRef: RefObject<HTMLElement | null>
}) {
	const interactive = !disabled && onReorder !== undefined

	const locked = useControlLock()

	const focusItem = useCallback(
		(columnId: string) =>
			focusFromInput(
				querySlot(containerRef.current, 'kanban-column-handle', 'column-id', columnId),
			),
		[containerRef],
	)

	const { liftedId, setLiftedId, onItemKeyDown, onItemBlur, menuMoves, menuMove } =
		useKeyboardReorder({
			items: columns,
			getKey: getColumnId,
			onReorder,
			focusItem,
			itemName: (columnId) => columnName(containerRef.current, columnId),
			stepFor: (key) => columnStep(key, containerRef.current),
			// One column has no handle, so a lift would have no control to end it.
			enabled: interactive && !locked && columns.length > 1,
		})

	const liftedStore = useKeyedStore(liftedId, keyMatcher)

	// The move names the column by its own key, not by its dnd-kit id.
	const reorderByDrag =
		onReorder &&
		((next: C[], { from, to }: ReorderDetail) => {
			const key = columns[from]?.id

			if (key !== undefined) onReorder(next, { key, from, to })
		})

	const { itemIds, strategy, activeId, dndContextProps } = useSortableList({
		items: columns,
		getKey: getDragId,
		onReorder: reorderByDrag,
		orientation: 'horizontal',
		disabled,
		onDragStart: () => {
			setLiftedId(null)

			onDragStart()
		},
		describe: (column) => columnName(containerRef.current, column.id),
		keyboard: 'lift',
	})

	const dragging = activeId !== null

	// The ref is read in the drag, after the render.
	const bounds = useCallback<Modifier>(
		(args) => holdInRow(containerRef.current, args),
		[containerRef],
	)

	const joinDrag = (cards: KanbanDndProps): DndContextProps =>
		joinKanbanDrags(cards, dndContextProps, dragging, bounds)

	const reorder = useMemo(
		() => ({
			interactive,
			disabled: !!disabled && onReorder !== undefined,
			single: columns.length <= 1,
			liftedStore,
			onKeyDown: onItemKeyDown,
			onBlur: onItemBlur,
			menuMoves,
			menuMove,
		}),
		[
			interactive,
			disabled,
			onReorder,
			columns.length,
			liftedStore,
			onItemKeyDown,
			onItemBlur,
			menuMoves,
			menuMove,
		],
	)

	return { columnIds: itemIds, strategy, reorder, setLiftedColumnId: setLiftedId, joinDrag }
}

/**
 * The props of one `<DndContext>` for the drag of a card and the drag of a
 * column. The start of a drag reads the id of the item. Each later event reads
 * `dragging`, so a column that the app removes in the drag still ends its drag.
 */
function joinKanbanDrags(
	cards: KanbanDndProps,
	columns: KanbanDndProps,
	dragging: boolean,
	columnBounds: Modifier,
): DndContextProps {
	const spoken = (id: UniqueIdentifier) =>
		(isColumn(id) ? columns : cards).accessibility.announcements

	// A column goes to the place of another column, never into the cards.
	const columnCollision: CollisionDetection = (args) =>
		closestCenter({
			...args,
			droppableContainers: args.droppableContainers.filter(({ id }) => isColumn(id)),
		})

	// A card goes into the cards and the columns, never into the row of the columns.
	const cardCollision: CollisionDetection = (args) =>
		(cards.collisionDetection ?? closestCenter)({
			...args,
			droppableContainers: args.droppableContainers.filter(({ id }) => !isColumn(id)),
		})

	const live = dragging ? columns : cards

	return {
		id: cards.id,
		sensors: cards.sensors,
		cancelDrop: live.cancelDrop,
		modifiers: dragging ? [columnBounds] : undefined,
		collisionDetection: dragging ? columnCollision : cardCollision,
		accessibility: {
			...cards.accessibility,
			announcements: {
				onDragStart: (event) => spoken(event.active.id)?.onDragStart(event),
				onDragOver: (event) => spoken(event.active.id)?.onDragOver(event),
				onDragEnd: (event) => spoken(event.active.id)?.onDragEnd(event),
				onDragCancel: (event) => spoken(event.active.id)?.onDragCancel(event),
			},
		},
		onDragStart: (event) => (isColumn(event.active.id) ? columns : cards).onDragStart?.(event),
		// Each handler is a key in each render, also with no value, because dnd-kit
		// needs one count of props.
		onDragOver: live.onDragOver,
		onDragEnd: live.onDragEnd,
		onDragCancel: live.onDragCancel,
	}
}

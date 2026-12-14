'use client'

import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps, PointerEvent } from 'react'
import { useEffect, useMemo, useRef } from 'react'
import { dataAttr } from '../../core/data-attr'
import { restrictToParentElement } from '../../primitives/sortable/sortable-bounds'
import { useSortableItem } from '../../primitives/sortable/use-sortable-item'
import {
	restrictToHorizontalAxis,
	restrictToVerticalAxis,
	useSortableList,
} from '../../primitives/sortable/use-sortable-list'
import type { Orientation } from '../../types/orientation'
import type { ReorderDetail } from '../../types/reorder-detail'
import { ListItemContext, useListItemContext } from './context'

/**
 * The modifiers of a vertical list. They hold a dragged row on its axis, in the
 * box of its list, so the row does not go over the content around the list.
 */
const COLUMN_MODIFIERS = [restrictToVerticalAxis, restrictToParentElement]

/** The modifiers of a horizontal list. */
const ROW_MODIFIERS = [restrictToHorizontalAxis, restrictToParentElement]

type ListDndGroupProps = ComponentProps<'ul'> & {
	/** The keys of the rows, in their order. */
	ids: string[]
	orientation: Orientation
	/** Whether a drop can commit. A drag that runs when it turns false ends as a cancel. */
	enabled: boolean
	/** Called once, on a drop that changes the order, with the next order of keys and the move. */
	onReorder: (order: string[], detail: ReorderDetail) => void
	/** The name of the row with a key, for the announcements. */
	name: (id: string) => string
	/** Called with the key of the row when a pointer drag starts, so a keyboard lift can drop. */
	onStart: (id: string) => void
	/** Called with the key of the row when a pointer drag ends: a drop, after any `onReorder`, or a cancel. */
	onEnd: (id: string) => void
}

/** The keys are the items of the sortable list. */
const ownKey = (id: string) => id

/**
 * The `<ul>` of a reorderable {@link List}, in one dnd-kit sortable list. The
 * list keeps its own keyboard lift, so the drag takes only a pointer.
 */
function ListDndGroup({
	ids,
	orientation,
	enabled,
	onReorder,
	name,
	onStart,
	onEnd,
	...ul
}: ListDndGroupProps) {
	const { itemIds, strategy, dndContextProps } = useSortableList({
		items: ids,
		getKey: ownKey,
		onReorder,
		orientation,
		disabled: !enabled,
		onDragStart: onStart,
		onDragEnd: onEnd,
		describe: name,
		keyboard: 'lift',
	})

	return (
		<DndContext
			{...dndContextProps}
			modifiers={orientation === 'vertical' ? COLUMN_MODIFIERS : ROW_MODIFIERS}
		>
			<SortableContext items={itemIds} strategy={strategy}>
				<ul {...ul} />
			</SortableContext>
		</DndContext>
	)
}

type ListDndRowProps = ComponentProps<'li'> & { id: string }

/**
 * The `<li>` of a reorderable row, a dnd-kit sortable item. Only the handle
 * starts its drag. The content area stays free for a press or a scroll. The row
 * gives the handle the pointer start through the item context.
 *
 * A keyboard move keeps the focus on the row, so the browser does not scroll
 * the row into view. When a row that holds the focus moves, it scrolls into
 * view, such as in the rail of a horizontal list.
 */
function ListDndRow({ id, ref, style, ...row }: ListDndRowProps) {
	const item = useListItemContext()

	const { setNodeRef, listeners, transform, transition, dragging, index } = useSortableItem({ id })

	const node = useRef<HTMLLIElement>(null)

	const setRef = useComposedRefs(node, setNodeRef, ref)

	useEffect(() => {
		if (index < 0) return

		const current = node.current

		if (current?.contains(document.activeElement))
			current.scrollIntoView({ block: 'nearest', inline: 'nearest' })
	}, [index])

	const value = useMemo(
		() => ({
			...item,
			dragging,
			startDrag: (event: PointerEvent) => listeners?.onPointerDown?.(event),
		}),
		[item, dragging, listeners],
	)

	return (
		<ListItemContext value={value}>
			<li
				{...row}
				ref={setRef}
				data-dragging={dataAttr(dragging)}
				style={{
					...style,
					transform: CSS.Translate.toString(transform),
					transition,
					// The dragged row passes over the rows that it moves.
					zIndex: dragging ? 1 : style?.zIndex,
				}}
			/>
		</ListItemContext>
	)
}

/**
 * The parts of the pointer drag of a reorderable {@link List}, over dnd-kit.
 * They are in a module of their own, which `useListDnd` loads when a
 * reorderable list mounts, so a page with only read-only lists loads no dnd-kit
 * code.
 *
 * @internal
 */
export const ListDnd = { Group: ListDndGroup, Row: ListDndRow }

/** The module that {@link ListDnd} is the export of. @internal */
export type ListDndParts = typeof ListDnd

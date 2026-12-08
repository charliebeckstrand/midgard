'use client'

import type { Modifier } from '@dnd-kit/core'
import { DndContext } from '@dnd-kit/core'
import { SortableContext } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps, PointerEvent } from 'react'
import { useEffect, useMemo, useRef } from 'react'
import { dataAttr } from '../../core/data-attr'
import { useSortableItem } from '../../primitives/sortable/use-sortable-item'
import { useSortableList } from '../../primitives/sortable/use-sortable-list'
import type { Orientation } from '../../types/orientation'
import { clamp } from '../../utilities/clamp'
import { ListItemContext, useListItemContext } from './context'

/** The shift that keeps the span from `start` to `end` in the span from `min` to `max`. */
const hold = (shift: number, start: number, end: number, min: number, max: number) =>
	clamp(shift, min - start, max - end)

/**
 * Holds a dragged row on the vertical axis, in the box of its list. The row
 * does not go over the content around the list.
 */
const holdInColumn: Modifier = ({ transform, draggingNodeRect: row, containerNodeRect: box }) => ({
	...transform,
	x: 0,
	y: row && box ? hold(transform.y, row.top, row.bottom, box.top, box.bottom) : transform.y,
})

/** Holds a dragged row on the horizontal axis, in the box of its list. */
const holdInRow: Modifier = ({ transform, draggingNodeRect: row, containerNodeRect: box }) => ({
	...transform,
	y: 0,
	x: row && box ? hold(transform.x, row.left, row.right, box.left, box.right) : transform.x,
})

/** The modifiers of a vertical list. */
const COLUMN_MODIFIERS = [holdInColumn]

/** The modifiers of a horizontal list. */
const ROW_MODIFIERS = [holdInRow]

type ListDndGroupProps = ComponentProps<'ul'> & {
	/** The keys of the rows, in their order. */
	ids: string[]
	orientation: Orientation
	/** Whether a drop can commit. A drag that runs when it turns false ends as a cancel. */
	enabled: boolean
	/** Called once, on a drop that changes the order, with the next order of keys. */
	onReorder: (order: string[]) => void
	/** The name of the row with a key, for the announcements. */
	name: (id: string) => string
	/** Called when a pointer drag starts, so a keyboard lift can drop. */
	onStart: () => void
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
	...ul
}: ListDndGroupProps) {
	const { itemIds, strategy, dndContextProps } = useSortableList({
		items: ids,
		getKey: ownKey,
		onReorder,
		orientation,
		disabled: !enabled,
		onDragStart: onStart,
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

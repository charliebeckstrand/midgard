'use client'

import { closestCorners, DndContext, type DragStartEvent } from '@dnd-kit/core'
import { useComposedRefs } from 'motion/react'
import { type ComponentProps, useId, useMemo, useRef } from 'react'
import { cn } from '../../core/cn'
import { useDragCursor } from '../../hooks/use-drag-cursor'
import { keyMatcher, useKeyedStore } from '../../hooks/use-keyed-store'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useControlLock } from '../../primitives/control/context'
import { useSortableSensors } from '../../primitives/sortable/use-sortable-sensors'
import { k } from '../../recipes/kata/kanban'
import type { AccessibleName } from '../../types/accessible-name'
import { KanbanContext, KanbanDragStateContext } from './context'
import type { KanbanColumnBase } from './engine/kanban-board'
import { KanbanDragOverlay } from './kanban-drag-overlay'
import { useKanbanDrag } from './use-kanban-drag'
import { useKanbanKeyboard } from './use-kanban-keyboard'

/**
 * Props for {@link Kanban}: the ordered `columns`, an item `getKey`, the
 * `onReorder` reorder sink, and the `disabled` interaction flag.
 *
 * @typeParam T - Item datum carried by each column.
 * @typeParam C - Column shape, extending {@link KanbanColumnBase}.
 */
export type KanbanProps<T, C extends KanbanColumnBase<T>> = AccessibleName &
	Omit<ComponentProps<'section'>, 'aria-label' | 'aria-labelledby'> & {
		/** Ordered columns. Each column must have a stable `id` and an `items` array. */
		columns: C[]
		/** Stable key extractor for items. */
		getKey: (item: T) => string
		/** Fires when the ordering changes, with the next columns. Omit for read-only. */
		onReorder?: (next: C[]) => void
		/**
		 * Disables all drag / keyboard reorder interaction. It has an effect only
		 * when `onReorder` is set. A board with no `onReorder` is read-only.
		 * When the board becomes disabled or read-only during a pointer drag, the
		 * drop does not move the card. The board cancels the drag, and when
		 * `onReorder` is set, it reports the columns from the drag start.
		 * @defaultValue false
		 */
		disabled?: boolean
	}

// A drop on a board that is not interactive becomes a cancel.
const cancelEveryDrop = () => true

/**
 * A board of cards in columns. It is built over `@dnd-kit`. Reorders cards
 * within and across columns by pointer drag (with a drag overlay) or keyboard
 * lift, and emits the next `columns` array through `onReorder`. With no
 * `onReorder`, the board is read-only: each card takes `data-readonly`, and the
 * handles render nothing. With `onReorder` and `disabled`, the board is
 * disabled: each card and each column body take `data-disabled`, each body
 * dims, each column group takes `aria-disabled`, and each handle shows a muted
 * grip. The board gives the state of the
 * drag and of the keyboard to each {@link KanbanColumn} and {@link KanbanCard}
 * below it through context. Compose the header slot and the body slot of each
 * column within. A pointer drags a card, and the keyboard lifts a card, only
 * from its {@link KanbanCardHandle}.
 *
 * @remarks
 * Client component. The board is a named `role="region"` (`<section>`), so the
 * type requires `aria-label` or `aria-labelledby`. While the columns
 * overflow the board, the board is also a tab stop. A consumer `ref` reaches
 * the `<section>` element.
 *
 * **The board takes its data and its structure apart, and the keys join them.**
 * `columns` carries the ordering the board reorders, and the children carry
 * what each column and card renders. A `<KanbanColumn value>` therefore repeats
 * a key from `columns`, and a `<KanbanCard value>` repeats one from that
 * column's `items`. Nothing in the type holds the two together. A key that
 * matches nothing renders and then does nothing: an unknown column takes no
 * drop, and an unknown card never reorders. Both warn in development, at the
 * part that carries the key.
 *
 * @typeParam T - Item datum carried by each column.
 * @typeParam C - Column shape, extending {@link KanbanColumnBase}.
 */
export function Kanban<T, C extends KanbanColumnBase<T>>({
	columns,
	getKey,
	onReorder,
	disabled,
	children,
	className,
	ref,
	...props
}: KanbanProps<T, C>) {
	const interactive = !disabled && !!onReorder

	// Whether a card can move now. A lock, such as a `Form` while a submit runs,
	// stops a move as `disabled` does: it ends a keyboard lift, stops the live
	// moves of a pointer drag, and makes its drop a cancel. The grip stops each
	// new drag, but a drag that started before the lock goes on until its drop.
	// The lock changes no render: the handles and the menus stay.
	const locked = useControlLock()

	const moving = interactive && !locked

	const sensors = useSortableSensors({ keyboard: false })

	// Without an id, dnd-kit makes the id of the drag description from a counter
	// that each render in the process shares, so the server markup and the
	// browser do not agree on it.
	const dndId = useId()

	const containerRef = useRef<HTMLElement>(null)

	const {
		activeId,
		dropColumnId,
		overlayEntry,
		setOverlayEntry,
		columnItemIds,
		handleDragStart: rawDragStart,
		handleDragOver,
		handleDragEnd,
		handleDragCancel,
		accessibility,
	} = useKanbanDrag({ columns, getKey, onReorder, containerRef })

	// dnd-kit sets no cursor, so the element under the pointer sets it. The rule
	// holds the closed hand on the whole page until the drop or the cancel.
	useDragCursor(activeId !== null)

	const { liftedCardId, setLiftedCardId, onCardKeyDown, onCardBlur, cardMoves, moveCard } =
		useKanbanKeyboard({
			columns,
			getKey,
			onReorder,
			enabled: moving,
			containerRef,
		})

	// Each card reads its own lift from the store, so a lift renders only the card
	// that lifts and the card that drops.
	const liftedStore = useKeyedStore(liftedCardId, keyMatcher)

	// Clear keyboard-lifted state when a pointer drag begins.
	const handleDragStart = (event: DragStartEvent) => {
		setLiftedCardId(null)
		rawDragStart(event)
	}

	// The board is a named region already. While its columns overflow, it is
	// also a tab stop, so a keyboard user can scroll it.
	const scrollRegionRef = useScrollRegion()

	const boardRef = useComposedRefs(containerRef, scrollRegionRef, ref)

	// Card-facing value: stays referentially stable through a pointer drag (which
	// moves only activeId and columnItemIds), so cards don't re-render per drag move.
	const contextValue = useMemo(
		() => ({
			interactive,
			// A read-only board has no reorder to disable, so its handles stay hidden.
			disabled: !!disabled && onReorder !== undefined,
			liftedStore,
			setOverlayEntry,
			onCardKeyDown,
			onCardBlur,
			cardMoves,
			moveCard,
		}),
		[
			interactive,
			disabled,
			onReorder,
			liftedStore,
			setOverlayEntry,
			onCardKeyDown,
			onCardBlur,
			cardMoves,
			moveCard,
		],
	)

	// Column-facing drag state: churns every drag-over move; confined to columns.
	const dragStateValue = useMemo(
		() => ({ dropColumnId, columnItemIds }),
		[dropColumnId, columnItemIds],
	)

	return (
		<KanbanContext value={contextValue}>
			<KanbanDragStateContext value={dragStateValue}>
				<DndContext
					id={dndId}
					sensors={sensors}
					collisionDetection={closestCorners}
					accessibility={accessibility}
					onDragStart={interactive ? handleDragStart : undefined}
					onDragOver={moving ? handleDragOver : undefined}
					// dnd-kit reads the handlers and `cancelDrop` at the drop, from the
					// latest props. The end and the cancel stay wired, so a drag that
					// continues after the board turns non-interactive or locked still
					// ends. `cancelDrop` then makes the drop a cancel, and the cancel
					// reverts.
					cancelDrop={moving ? undefined : cancelEveryDrop}
					onDragEnd={handleDragEnd}
					onDragCancel={handleDragCancel}
				>
					<section data-slot="kanban" {...props} ref={boardRef} className={cn(k().base, className)}>
						{children}
					</section>
					{interactive ? <KanbanDragOverlay activeId={activeId} entry={overlayEntry} /> : null}
				</DndContext>
			</KanbanDragStateContext>
		</KanbanContext>
	)
}

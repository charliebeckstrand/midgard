'use client'

import { DndContext } from '@dnd-kit/core'
import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useMemo, useRef, useState } from 'react'
import { cn } from '../../core/cn'
import { keyMatcher, useKeyedStore } from '../../hooks/use-keyed-store'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { useFocusKeep } from '../../primitives/focus/use-focus-keep'
import type { BoardReorderDetail } from '../../primitives/sortable/sortable-board'
import { useSortableContainers } from '../../primitives/sortable/use-sortable-containers'
import { k } from '../../recipes/kata/kanban'
import type { AccessibleName } from '../../types/accessible-name'
import { KanbanContext, KanbanDragStateContext } from './context'
import { KanbanDragOverlay } from './kanban-drag-overlay'
import { cardName, columnName } from './kanban-names'
import type { KanbanColumnBase, KanbanOverlayEntry, KanbanReorderDetail } from './types'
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
		/**
		 * Fires when the ordering changes, with the next columns and the move of
		 * the card. Omit for read-only. A pointer drag across columns calls it when
		 * the card enters a column, and again on the drop when the card takes
		 * another slot there. Each step of a keyboard lift calls it. A cancel calls
		 * it with the move of the card back to its place at the start. Each other
		 * change to `columns` since then stays, such as a new card.
		 */
		onReorder?: (next: C[], detail: KanbanReorderDetail) => void
		/**
		 * Fires when a pointer drag or a keyboard lift starts, with the key of the
		 * card. Pair it with `onReorderEnd` to bracket the reorder. A move from the
		 * menu of a card is not a drag, and fires neither.
		 */
		onReorderStart?: (key: string) => void
		/**
		 * Fires when a pointer drag or a keyboard lift ends, with the key of the
		 * card. A drop ends it, whether or not the card moved, and so does a
		 * cancel or an unmount of the board. An unmount ends a drag as a cancel,
		 * and a lift as a drop. A lift also ends when `columns` no longer holds
		 * its card, as when the app removes the card. Each start has exactly one
		 * end. It fires after the last `onReorder` of the drag or the lift.
		 */
		onReorderEnd?: (key: string) => void
		/**
		 * Disables all drag / keyboard reorder interaction. It has an effect only
		 * when `onReorder` is set. A board with no `onReorder` is read-only.
		 * When the board becomes disabled or read-only during a pointer drag, the
		 * drop does not move the card. The board cancels the drag, and when
		 * `onReorder` is set, it reports the move of the card back to its start.
		 * @defaultValue false
		 */
		disabled?: boolean
	}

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
 * the `<section>` element. When a focused handle leaves the DOM, as when the
 * app removes its card or the board turns disabled, the board takes the focus.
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
	onReorderStart,
	onReorderEnd,
	disabled,
	children,
	className,
	ref,
	...props
}: KanbanProps<T, C>) {
	const interactive = !disabled && !!onReorder

	const containerRef = useRef<HTMLElement>(null)

	// The content of the dragged card. The card writes it while a pointer drags
	// it, so the overlay follows the content that the card has now.
	const [overlayEntry, setOverlayEntry] = useState<KanbanOverlayEntry>()

	// The names of the cards and the columns, read from the board at drag time.
	// Each name reads the ref when it runs, so the render reads no ref.
	const names = {
		item: (cardId: string) => cardName(containerRef.current, cardId),
		container: (columnId: string) => columnName(containerRef.current, columnId),
	}

	// The board reports a move in the words of a board: a column, not a container.
	const reorder = useMemo(
		() =>
			onReorder &&
			((next: C[], { fromContainer, toContainer, ...move }: BoardReorderDetail) =>
				onReorder(next, { ...move, fromColumn: fromContainer, toColumn: toContainer })),
		[onReorder],
	)

	const {
		activeId,
		dropContainerId: dropColumnId,
		containerItemIds: columnItemIds,
		commits: moving,
		dndContextProps,
	} = useSortableContainers({
		containers: columns,
		getKey,
		onReorder: reorder,
		disabled,
		names,
		// A pointer drag drops a keyboard lift, which ends the reorder of the lift
		// before the drag starts its own.
		onDragStart: (item) => {
			setLiftedCardId(null)

			onReorderStart?.(getKey(item))
		},
		onDragEnd: (item) => {
			setOverlayEntry(undefined)

			onReorderEnd?.(getKey(item))
		},
	})

	// A keyboard lift brackets a reorder as a pointer drag does.
	const bracket = useMemo(
		() => ({ onStart: onReorderStart, onEnd: onReorderEnd }),
		[onReorderStart, onReorderEnd],
	)

	// Whether a card can move now. A lock, such as a `Form` while a submit runs,
	// stops a move as `disabled` does: it ends a keyboard lift, stops the live
	// moves of a pointer drag, and makes its drop a cancel. The grip stops each
	// new drag, but a drag that started before the lock goes on until its drop.
	// The lock changes no render: the handles and the menus stay.
	const { liftedCardId, setLiftedCardId, onCardKeyDown, onCardBlur, cardMoves, moveCard } =
		useKanbanKeyboard({
			columns,
			getKey,
			onReorder: reorder,
			bracket,
			enabled: moving,
			containerRef,
		})

	// Each card reads its own lift from the store, so a lift renders only the card
	// that lifts and the card that drops.
	const liftedStore = useKeyedStore(liftedCardId, keyMatcher)

	// The board is a named region already. While its columns overflow, it is
	// also a tab stop, so a keyboard user can scroll it. Else it carries
	// `tabindex="-1"`: the focus keep can focus it, and so can a press on it.
	const scrollRegionRef = useScrollRegion({ focusable: true })

	const [board, setBoard] = useState<HTMLElement | null>(null)

	// A focused handle can leave the DOM: the app removes its card, or the board
	// turns disabled and the handle turns into a picture. The focus then goes to
	// the board, so it never falls to the page.
	useFocusKeep(board)

	const boardRef = useComposedRefs(containerRef, setBoard, scrollRegionRef, ref)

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
		[interactive, disabled, onReorder, liftedStore, onCardKeyDown, onCardBlur, cardMoves, moveCard],
	)

	// Column-facing drag state: churns every drag-over move; confined to columns.
	const dragStateValue = useMemo(
		() => ({ dropColumnId, columnItemIds }),
		[dropColumnId, columnItemIds],
	)

	return (
		<KanbanContext value={contextValue}>
			<KanbanDragStateContext value={dragStateValue}>
				<DndContext {...dndContextProps}>
					<section data-slot="kanban" {...props} ref={boardRef} className={cn(k().base, className)}>
						{children}
					</section>
					{interactive ? <KanbanDragOverlay activeId={activeId} entry={overlayEntry} /> : null}
				</DndContext>
			</KanbanDragStateContext>
		</KanbanContext>
	)
}

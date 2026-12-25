'use client'

import type { DraggableAttributes, DraggableSyntheticListeners } from '@dnd-kit/core'
import type { KeyboardEvent, RefObject } from 'react'
import { createContext } from '../../core/create-context'
import type { ReorderMove } from '../../hooks/use-keyboard-reorder'
import type { KeyedStore } from '../../utilities/keyed-store'
import type { KanbanOverlayEntry } from './types'

/**
 * Card-facing board state: interactivity, the keyboard-lift store, the overlay
 * setter, and card event handlers. Deliberately excludes the pointer-drag `activeId`
 * and per-column ordering; see {@link KanbanDragState}. A pointer drag
 * churns those every move, and must not re-render every card on the board.
 */
export type KanbanContextValue = {
	/** Whether cards in this board can be dragged or keyboard-reordered. */
	interactive: boolean
	/** Whether a reorderable board (one with `onReorder`) is disabled. A read-only board is never disabled. */
	disabled: boolean
	/**
	 * Whether the keyboard lifted each card id. A card reads its own id with
	 * `useKeyedValue`.
	 *
	 * @remarks
	 * The store keeps its identity, so a lift gives the context no new value. A
	 * card that reads its own id renders only when its own lift changes.
	 */
	liftedStore: KeyedStore<string, boolean>
	/**
	 * Sets the content and the `className` that the drag overlay shows. The card
	 * that a pointer drags calls it. It keeps its identity.
	 */
	setOverlayEntry: (entry: KanbanOverlayEntry) => void
	/** Keyboard handler for cards. It keeps its identity. */
	onCardKeyDown: (cardId: string, event: KeyboardEvent) => void
	/** Blur handler; clears lifted state when focus leaves a card. */
	onCardBlur: () => void
	/**
	 * The moves that the "Move to" menu of a card offers. Call it from an event,
	 * such as the open of the menu. It keeps its identity.
	 */
	cardMoves: (cardId: string) => KanbanCardMoves
	/**
	 * Moves a card from its "Move to" menu, and reports the move. The
	 * announcement takes `cardName`, the name that {@link KanbanCardMoves} read
	 * before the menu opened. It keeps its identity.
	 */
	moveCard: (cardId: string, target: KanbanCardTarget, cardName: string) => void
}

/** The moves that the "Move to" menu of a card offers. @internal */
export type KanbanCardMoves = {
	/**
	 * The name of the card before the menu opened. The open menu can sit in the
	 * card, and its items are not part of the name.
	 */
	cardName: string
	/** The moves in the column that change the place of the card, in menu order. */
	places: ReorderMove[]
	/**
	 * Each other column, in the order of the board, with its accessible name and
	 * its 1-based position on the board. The name is `''` for a column with no
	 * name, and the menu then names it by its position. A `disabled` column
	 * refuses the card.
	 */
	columns: { id: string; name: string; position: number; disabled: boolean }[]
}

/** The target of a move from the "Move to" menu: a place in the column, or the end of another column. @internal */
export type KanbanCardTarget = { place: ReorderMove } | { columnId: string }

/**
 * The board context of the cards. `<Kanban>` gives it, and each card below the
 * board reads it. Each column also reads it, for the shared flag of
 * interactivity.
 *
 * @returns The enclosing {@link KanbanContextValue}.
 * @throws When no `<Kanban>` is mounted above the caller.
 */
export const [KanbanContext, useKanbanContext] = createContext<KanbanContextValue>('Kanban')

/** Column-facing pointer-drag state: the drop column and the per-column ordering, both of which change every drag-over move. */
export type KanbanDragState = {
	/**
	 * The column that the dragged card moved into from another column, if any.
	 * `null` while the card is in the column that the drag started in.
	 */
	dropColumnId: string | null
	/** The ids of the columns that refuse the card that the reader holds now, by a pointer or a lift. */
	refusedColumnIds: readonly string[]
	/** Column id → ordered card ids, for `SortableContext`. */
	columnItemIds: Record<string, string[]>
}

/**
 * Column-facing pointer-drag cascade, split from {@link KanbanContext} so its
 * per-move churn is confined to columns and never reaches cards. `<Kanban>`
 * gives it, and each column below the board reads it.
 *
 * @returns The enclosing {@link KanbanDragState}.
 * @throws When no `<Kanban>` is mounted above the caller.
 */
export const [KanbanDragStateContext, useKanbanDragState] = createContext<KanbanDragState>(
	'KanbanDragState',
	{ within: 'Kanban' },
)

/** Per-column state shared with its cards and title: the title-slot registrar driving `aria-labelledby`, the column node, and the card keys of the column. */
export type KanbanColumnContextValue = {
	/** Title-slot registrar; the column emits `aria-labelledby` only while a title is mounted. */
	registerTitle: () => () => void
	/**
	 * The id that the title renders with. The column group refers to it through
	 * `aria-labelledby`. Each column mounts its own id, so two boards
	 * with the same column keys do not share an id.
	 */
	titleId: string
	/**
	 * The node of the column. A hover or a focus in it arms the truncation
	 * measure of the title, and a keyboard focus in it shows the reveal.
	 */
	columnRef: RefObject<HTMLElement | null>
	/**
	 * The card keys the board's `columns` entry holds for this column.
	 *
	 * @remarks
	 * Development only, and empty in a production build. One development check
	 * reads it, and the board's data changes on every drag-over move. Carrying
	 * that here in production would change this value's identity per move.
	 * `KanbanCard`'s memo holds the board still through a drag, and it holds
	 * because this value does not change.
	 */
	itemIds: readonly string[]
}

/**
 * The context of one column. `<KanbanColumn>` gives it, and its cards and its
 * title read it.
 *
 * @returns The enclosing {@link KanbanColumnContextValue}.
 * @throws When no `<KanbanColumn>` is mounted above the caller.
 */
export const [KanbanColumnContext, useKanbanColumnContext] =
	createContext<KanbanColumnContextValue>('KanbanColumn')

/**
 * The reorder of the columns, which each column and each
 * {@link KanbanColumnHandle} reads. No card reads it.
 *
 * @internal
 */
export type KanbanColumnReorder = {
	/** Whether the reader can move the columns. */
	interactive: boolean
	/** Whether a board whose columns reorder is disabled. */
	disabled: boolean
	/** Whether the board has one column or none, so no column has another place. */
	single: boolean
	/** Whether the keyboard lifted each column id. A column reads its own id with `useKeyedValue`. */
	liftedStore: KeyedStore<string, boolean>
	/** Keyboard handler for the column handles. It keeps its identity. */
	onKeyDown: (columnId: string, event: KeyboardEvent) => void
	/** Blur handler; clears the lift when the focus leaves a handle. */
	onBlur: () => void
	/** The moves that the menu of a column offers. Call it from an event. */
	menuMoves: (columnId: string) => ReorderMove[]
	/** Moves a column from its menu. The announcement takes `name`. */
	menuMove: (columnId: string, move: ReorderMove, name: string) => void
}

/**
 * The reorder of the columns. `<Kanban>` gives it, and each column below the
 * board reads it.
 *
 * @internal
 */
export const [KanbanColumnReorderContext, useKanbanColumnReorderContext] =
	createContext<KanbanColumnReorder>('KanbanColumnReorder', { within: 'Kanban' })

/**
 * Per-column drag state shared with its {@link KanbanColumnHandle}. It is apart
 * from {@link KanbanColumnContextValue}, because each step of a column drag
 * changes it, and the cards must not render then.
 *
 * @internal
 */
export type KanbanColumnDrag = Pick<
	KanbanCardContextValue,
	'setActivatorNodeRef' | 'attributes' | 'listeners' | 'dragging' | 'lifted'
> & {
	columnId: string
	/** The ids of the elements that name the column, or `undefined` for a column with no name. */
	nameId: string | undefined
	/** Reads the accessible name and the direction of the column. */
	readColumn: () => { name: string; rtl: boolean }
}

/**
 * The drag state of one column. `<KanbanColumn>` gives it, and its handle reads
 * it.
 *
 * @internal
 */
export const [KanbanColumnDragContext, useKanbanColumnDragContext] =
	createContext<KanbanColumnDrag>('KanbanColumnDrag', { within: 'KanbanColumn' })

/**
 * Per-card state shared with its {@link KanbanCardHandle}: the card key, the
 * dnd-kit activator bindings and pointer listeners, and the id of the list item
 * that names the card.
 *
 * @internal
 */
export type KanbanCardContextValue = {
	cardId: string
	/** dnd-kit activator ref. The handle is the node that dnd-kit focuses again after a drag. */
	setActivatorNodeRef: (node: HTMLElement | null) => void
	/** dnd-kit drag attributes: the role description, the instructions, and the disabled state. */
	attributes: DraggableAttributes
	/** dnd-kit pointer listeners. The handle takes them, so only the handle starts a drag. */
	listeners: DraggableSyntheticListeners
	/** Whether a pointer drags the card now. */
	dragging: boolean
	/** Whether the keyboard lifts the card now. The handle takes focus, so it shows the lift accent. */
	lifted: boolean
	/** The id of the `<li>` of the card. The handle takes the name of the card from it. */
	itemId: string
	/** Handle registrar. The card warns in development when no handle mounts. */
	registerHandle: () => () => void
}

/**
 * The context of one card. `<KanbanCard>` gives it, and its handle reads it.
 * The drag overlay copies the card content outside of a card, so the value
 * there is `null`, and the handle renders as a picture only.
 *
 * @internal
 */
export const [KanbanCardContext, useKanbanCardContext] =
	createContext<KanbanCardContextValue | null>('KanbanCard', { default: null })

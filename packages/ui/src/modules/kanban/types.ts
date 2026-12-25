import type { ReactNode } from 'react'
import type { ReorderDetail } from '../../types/reorder-detail'

/** What the drag overlay copies from a card: its content and its `className`. */
export type KanbanOverlayEntry = { children: ReactNode; className: string | undefined }

/** Minimum a {@link Kanban} column must satisfy: a stable `id` and an `items` array; extend it with column metadata. */
export type KanbanColumnBase<T> = { id: string; items: T[] }

/**
 * The columns of a card move that `canMove` of a {@link Kanban} decides. `from`
 * is the column of the card at the start of the move, with the card in its
 * `items`. `to` is the other column, without the card.
 */
export type KanbanMove<C> = { from: C; to: C }

/**
 * The move of one column in a reorder of the columns of a {@link Kanban}. It
 * gives the id of the column, and the index of the column before and after the
 * move.
 */
export type KanbanColumnReorderDetail = ReorderDetail

/**
 * The move of one card in a reorder of a {@link Kanban}. It gives the key of
 * the card, and the index of the card in its column before and after the
 * move. It also gives the ids of the two columns, which are the same for a
 * move in one column.
 */
export type KanbanReorderDetail = ReorderDetail & {
	/** The id of the column that held the card before the move. */
	fromColumn: string
	/** The id of the column that holds the card after the move. */
	toColumn: string
}

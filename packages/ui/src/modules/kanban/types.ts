import type { ReactNode } from 'react'
import type { ReorderDetail } from '../../types/reorder-detail'

/** What the drag overlay copies from a card: its content and its `className`. */
export type KanbanOverlayEntry = { children: ReactNode; className: string | undefined }

/** Minimum a {@link Kanban} column must satisfy: a stable `id` and an `items` array; extend it with column metadata. */
export type KanbanColumnBase<T> = { id: string; items: T[] }

/**
 * The move of one card in a reorder of a {@link Kanban}: the key of the card,
 * its index in its column before the move, its index in its column after the
 * move, and the ids of the two columns. The columns are the same for a move in
 * one column.
 */
export type KanbanReorderDetail = ReorderDetail & {
	/** The id of the column that held the card before the move. */
	fromColumn: string
	/** The id of the column that holds the card after the move. */
	toColumn: string
}

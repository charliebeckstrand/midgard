/**
 * The keyboard moves of a Kanban card. Each move reads a board, and gives the
 * next columns and the slot that the card lands in, as the moves of a pointer
 * drag in `primitives/sortable` do. A keyboard step goes one slot in the
 * column, to an end of the column, or one column across the board. The "Move to" menu moves a card to
 * the end of a column.
 */

import type {
	BoardMove,
	SortableBoard,
	SortableContainer,
} from '../../../primitives/sortable/sortable-board'
import { boardMove } from '../../../primitives/sortable/sortable-board'

/**
 * The keyboard step in a column: the card `cardId` moves one slot up
 * (`direction` `-1`) or down (`1`).
 *
 * @returns `null` at the end of the column. A step does not wrap.
 */
export function stepInColumn<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	cardId: string,
	direction: -1 | 1,
): BoardMove<C> | null {
	const from = board.places.get(cardId)

	const column = from && board.containers[from.containerIndex]

	if (!from || !column) return null

	const itemIndex = from.itemIndex + direction

	if (itemIndex < 0 || itemIndex >= column.items.length) return null

	return boardMove(board, from, { containerIndex: from.containerIndex, itemIndex })
}

/**
 * The keyboard step to an end of the column: the card `cardId` moves to the
 * first slot (`direction` `-1`) or the last slot (`1`).
 *
 * @returns `null` when the card is at that end.
 */
export function stepToColumnEnd<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	cardId: string,
	direction: -1 | 1,
): BoardMove<C> | null {
	const from = board.places.get(cardId)

	const column = from && board.containers[from.containerIndex]

	if (!from || !column) return null

	const itemIndex = direction === -1 ? 0 : column.items.length - 1

	if (itemIndex === from.itemIndex) return null

	return boardMove(board, from, { containerIndex: from.containerIndex, itemIndex })
}

/**
 * The keyboard step across the board: the card `cardId` moves to the end of
 * the column before it (`direction` `-1`) or after it (`1`) in the order of
 * `columns`. The step goes past each column that `canTake` refuses.
 *
 * @returns `null` when no column on that side takes the card. A step does not
 * wrap.
 */
export function stepAcrossColumns<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	cardId: string,
	direction: -1 | 1,
	canTake: (columnId: string) => boolean = () => true,
): BoardMove<C> | null {
	const from = board.places.get(cardId)

	if (!from) return null

	const { containers } = board

	for (let i = from.containerIndex + direction; i >= 0 && i < containers.length; i += direction) {
		const target = containers[i]

		if (target && canTake(target.id))
			return boardMove(board, from, { containerIndex: i, itemIndex: target.items.length })
	}

	return null
}

/**
 * The move of a "Move to" menu: the card `cardId` moves to the end of the
 * column `columnId`.
 *
 * @returns `null` when the card or the column is not on the board, or when the
 * card is in that column already.
 */
export function moveToColumn<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	cardId: string,
	columnId: string,
): BoardMove<C> | null {
	const from = board.places.get(cardId)

	const columnIndex = board.containerIndexes.get(columnId)

	const target = columnIndex === undefined ? undefined : board.containers[columnIndex]

	if (!from || columnIndex === undefined || !target || columnIndex === from.containerIndex)
		return null

	return boardMove(board, from, { containerIndex: columnIndex, itemIndex: target.items.length })
}

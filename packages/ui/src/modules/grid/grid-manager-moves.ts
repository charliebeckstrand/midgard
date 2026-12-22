import type { MenuMoveItem } from '../../components/menu/menu-move'
import { placeMoveItems } from '../../components/menu/menu-move'
import type { IntlShape } from '../../primitives/intl/types'
import type { GridItemMoves, GridMoveTarget } from './engine/grid-reorder-move'

/** The moves that a manager offers for an item, in menu order. @internal */
const MANAGER_MOVES: readonly GridMoveTarget[] = ['previous', 'next', 'first', 'last']

/**
 * The place moves in the move menu of one row of a manager list: "Move up",
 * "Move down", "Move to top", and "Move to bottom". The menu is the
 * single-pointer path of the drag grip of the row (WCAG 2.5.7). A move commits
 * through the callback that a drop calls, and the live region announces the new
 * place. The menu reads the moves when it opens, and it offers only the moves
 * that change the place of the item. The row manager and the group editor share
 * it.
 *
 * @param key - The key of the item, as the moves read it.
 * @param moves - The menu moves of the list that holds the item, or `null` when
 * the item does not change its place in the list.
 * @internal
 */
export function managerMoveItems(
	intl: IntlShape,
	key: string,
	moves: GridItemMoves | null,
): MenuMoveItem[] {
	if (!moves) return []

	return placeMoveItems(
		intl,
		moves.targets(key, MANAGER_MOVES),
		{ orientation: 'vertical', rtl: false },
		(move) => moves.move(key, move),
	)
}

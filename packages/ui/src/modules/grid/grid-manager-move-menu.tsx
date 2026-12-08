'use client'

import type { ReactElement } from 'react'
import type { MenuMoveItem } from '../../components/menu/menu-move'
import { MenuMove, placeMoveItems } from '../../components/menu/menu-move'
import { useIntl } from '../../primitives/intl/context'
import type { GridItemMoves, GridMoveTarget } from './engine/grid-reorder-move'

/** The moves that a manager offers for an item, in menu order. @internal */
const MANAGER_MOVES: readonly GridMoveTarget[] = ['previous', 'next', 'first', 'last']

/** Props for {@link GridManagerMoveMenu}. @internal */
type GridManagerMoveMenuProps = {
	/** The key of the item, as the moves read it. */
	itemKey: string
	/**
	 * The menu moves of the list that holds the item, or `null` when the item
	 * does not change its place in the list.
	 */
	moves: GridItemMoves | null
	/**
	 * Reads more move items when the menu opens, such as the "Move to" items of
	 * the group editor. They come after the place moves, and a separator divides
	 * the two sets.
	 */
	items?: () => MenuMoveItem[]
	/** The trigger button. It carries the name of the menu, such as "Move Name". */
	children: ReactElement
}

/**
 * The move menu of one row of a manager list: the {@link MenuMove} of a
 * vertical list, with "Move up", "Move down", "Move to top", and "Move to
 * bottom". It is the single-pointer path of the drag grip of the row (WCAG
 * 2.5.7). A move commits through the callback that a drop calls, and the live
 * region announces the new place. The menu reads the moves when it opens, and
 * it offers only the moves that change the place of the item. The column
 * manager, the row manager, and the group editor share it.
 *
 * @internal
 */
export function GridManagerMoveMenu({ itemKey, moves, items, children }: GridManagerMoveMenuProps) {
	const intl = useIntl()

	const read = () => [
		moves
			? placeMoveItems(
					intl,
					moves.targets(itemKey, MANAGER_MOVES),
					{ orientation: 'vertical', rtl: false },
					(move) => moves.move(itemKey, move),
				)
			: [],
		items?.() ?? [],
	]

	return <MenuMove read={read}>{children}</MenuMove>
}

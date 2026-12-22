'use client'

import { useMemo } from 'react'
import { announce } from '../../core/announcer'
import { useIntl } from '../../primitives/intl/context'
import { sortableMovedText } from '../../primitives/sortable/sortable-messages'
import type { ReorderDetail } from '../../types/reorder-detail'
import { sameElements } from '../../utilities/same-elements'
import type { GridItemMoves, GridMoveTarget } from './engine/grid-reorder-move'
import { planMove } from './engine/grid-reorder-move'

/** Options for {@link useGridItemMoves}. @internal */
type GridItemMovesOptions<T> = {
	/** The items in their order: the same list that the drag sorts. */
	items: readonly T[]
	/** The key of an item, as a string: the same key that the drag reads. */
	getKey: (item: T) => string
	/** Commits the next order and the move: the same callback that a drop calls. */
	commit: (next: T[], detail: ReorderDetail) => void
	/**
	 * The order that the commit gives for a planned order, when its owner can
	 * settle a move of `item` at another place. Without it, the planned order holds.
	 */
	settle?: (next: T[], item: T) => T[]
	/** The name of an item for the announcement: the same name that the drag reads. */
	describe: (item: T) => string
}

/**
 * The menu moves of a sortable list (see {@link GridItemMoves}). A move goes
 * through the `commit` of a drop, and the live region announces the new place,
 * such as "Name moved to position 2 of 4.". The words are the words of a drag
 * step, and the announcement is assertive, as a move from the menu of a Kanban
 * card is.
 *
 * @internal
 */
export function useGridItemMoves<T>({
	items,
	getKey,
	commit,
	settle,
	describe,
}: GridItemMovesOptions<T>): GridItemMoves {
	const intl = useIntl()

	return useMemo(() => {
		const findIndex = (key: string) => items.findIndex((item) => getKey(item) === key)

		// The planned move of an item, and the order that its commit gives. A move
		// that settles to the current order is no move.
		const resolveMove = (key: string, target: GridMoveTarget) => {
			const from = findIndex(key)

			const plan = planMove(items, from, target)

			const item = items[from]

			if (!plan || item === undefined) return null

			const settled = settle ? settle(plan.next, item) : plan.next

			return sameElements(settled, items) ? null : { from, plan, item, settled }
		}

		return {
			targets: <M extends GridMoveTarget>(key: string, offered: readonly M[]) =>
				offered.filter((target) => resolveMove(key, target) !== null),
			move: (key: string, target: GridMoveTarget) => {
				const resolved = resolveMove(key, target)

				if (!resolved) return

				const { from, plan, item, settled } = resolved

				commit(plan.next, { key, from, to: plan.position - 1 })

				announce(
					sortableMovedText(intl, describe(item), {
						position: settled.indexOf(item) + 1,
						total: items.length,
					}),
					{ assertive: true },
				)
			},
		}
	}, [items, getKey, commit, settle, describe, intl])
}

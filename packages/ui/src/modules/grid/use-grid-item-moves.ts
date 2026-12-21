'use client'

import { useMemo } from 'react'
import { announce } from '../../core/announcer'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useIntl } from '../../primitives/intl/context'
import { sortableMovedText } from '../../primitives/sortable/sortable-messages'
import type { ReorderDetail } from '../../types/reorder-detail'
import type { GridItemMoves, GridMoveTarget } from './engine/grid-reorder-move'
import { availableMoves, planMove } from './engine/grid-reorder-move'

/** Options for {@link useGridItemMoves}. @internal */
type GridItemMovesOptions<T> = {
	/** The items in their order: the same list that the drag sorts. */
	items: readonly T[]
	/** The key of an item, as a string: the same key that the drag reads. */
	getKey: (item: T) => string
	/** Commits the next order and the move: the same callback that a drop calls. */
	commit: (next: T[], detail: ReorderDetail) => void
	/** The name of an item for the announcement: the same name that the drag reads. */
	describe: (item: T) => string
}

/**
 * The menu moves of a sortable list (see {@link GridItemMoves}). A move goes
 * through the `commit` of a drop, and the live region announces the new place,
 * such as "Name moved to position 2 of 4.". The words are the words of a drag
 * step, and the announcement is assertive, as a move from the menu of a Kanban
 * card is. A menu can stay open while the list changes, so `move` reads the
 * items and the callbacks of the time that it runs.
 *
 * @internal
 */
export function useGridItemMoves<T>({
	items,
	getKey,
	commit,
	describe,
}: GridItemMovesOptions<T>): GridItemMoves {
	const intl = useIntl()

	const move = useStableEvent((key: string, target: GridMoveTarget) => {
		const from = items.findIndex((item) => getKey(item) === key)

		const plan = planMove(items, from, target)

		const item = items[from]

		if (!plan || item === undefined) return

		commit(plan.next, { key, from, to: plan.position - 1 })

		announce(
			sortableMovedText(intl, describe(item), { position: plan.position, total: items.length }),
			{ assertive: true },
		)
	})

	return useMemo(
		() => ({
			targets: <M extends GridMoveTarget>(key: string, offered: readonly M[]) => {
				const from = items.findIndex((item) => getKey(item) === key)

				return availableMoves(from, items.length, offered)
			},
			move,
		}),
		[items, getKey, move],
	)
}

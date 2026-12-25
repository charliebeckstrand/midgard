'use client'

import type { KeyboardEvent, RefObject } from 'react'
import { useCallback, useMemo, useState } from 'react'
import { announce } from '../../core/announcer'
import { logicalArrowKey } from '../../hooks/a11y/logical-arrow'
import type { KeyboardLiftBracket } from '../../hooks/use-keyboard-lifted'
import { useKeyboardLifted } from '../../hooks/use-keyboard-lifted'
import type { ReorderMove } from '../../hooks/use-keyboard-reorder'
import { REORDER_MOVES } from '../../hooks/use-keyboard-reorder'
import { useStableEvent } from '../../hooks/use-stable-event'
import { focusFromInput } from '../../primitives/focus/focus-from-input'
import { useIntl } from '../../primitives/intl/context'
import type {
	BoardMove,
	BoardReorderDetail,
	BoardRule,
	SortableBoard,
	SortableContainer,
} from '../../primitives/sortable/sortable-board'
import {
	canEnter,
	currentSlot,
	describeItem,
	describeMove,
	describeReturn,
	indexBoard,
	returnMove,
} from '../../primitives/sortable/sortable-board'
import { isHeldActivation } from '../../utilities/keyboard-navigation'
import { hasBrowserModifier } from '../../utilities/modifier-keys'
import { querySlot } from '../../utilities/query-slot'
import type { KanbanCardMoves, KanbanCardTarget } from './context'
import {
	moveToColumn,
	stepAcrossColumns,
	stepInColumn,
	stepToColumnEnd,
} from './engine/kanban-move'
import type { KanbanStep } from './engine/kanban-navigation'
import { isNavigationKey, liftedStep, neighborCard } from './engine/kanban-navigation'
import { kanbanNames } from './kanban-names'

/**
 * Not lifted: a navigation key moves the focus to the neighbor card that the
 * engine gives.
 *
 * @internal
 */
function focusNeighbor<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	cardId: string,
	key: string,
	event: KeyboardEvent,
	focusCard: (cardId: string) => void,
) {
	if (!isNavigationKey(key)) return

	const target = neighborCard(board, cardId, key)

	if (target === null) return

	event.preventDefault()

	focusCard(target)
}

/**
 * What a lifted card does: drop the lift, or report a move. A board with no
 * `onReorder` has no `commit`.
 *
 * @internal
 */
type KanbanLiftedActions<C> = {
	drop: () => void
	cancel: () => void
	commit: ((move: BoardMove<C>) => void) | undefined
	/** Whether a column takes the card. */
	canTake: (columnId: string) => boolean
}

/** The move of each step in the column of a card. */
const moves = { slot: stepInColumn, end: stepToColumnEnd }

/** The step of each move that the menu of a card offers in its column. */
const menuSteps: Record<ReorderMove, KanbanStep & { to: 'slot' | 'end' }> = {
	previous: { to: 'slot', direction: -1 },
	next: { to: 'slot', direction: 1 },
	first: { to: 'end', direction: -1 },
	last: { to: 'end', direction: 1 },
}

/** The step of the card `cardId` in its column for a move of the menu, or `null` when it moves nothing. */
function menuStep<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	cardId: string,
	place: ReorderMove,
) {
	const { to, direction } = menuSteps[place]

	return moves[to](board, cardId, direction)
}

/**
 * Lifted: Enter drops the card, Escape cancels the lift, and an arrow steps it
 * in the column or across the board. Home and End move it to the ends of the
 * column.
 *
 * @internal
 */
function carryCard<T, C extends SortableContainer<T>>(
	board: SortableBoard<T, C>,
	cardId: string,
	key: string,
	event: KeyboardEvent,
	{ drop, cancel, commit, canTake }: KanbanLiftedActions<C>,
) {
	if (key === 'Escape' || key === 'Enter') {
		event.preventDefault()

		if (key === 'Escape') cancel()
		else drop()

		return
	}

	const step = liftedStep(key)

	if (!step) return

	event.preventDefault()

	if (!commit) return

	const move =
		step.to === 'column'
			? stepAcrossColumns(board, cardId, step.direction, canTake)
			: moves[step.to](board, cardId, step.direction)

	if (move) commit(move)
}

/**
 * Keyboard reordering and an accessible drag alternative for the {@link Kanban}
 * board (APG grabbed-element pattern). Space lifts a card or drops it, and a
 * live region announces each step. Each step commits through `onReorder`.
 * Enter keeps the moves, and Escape reports the move of the card back to its place
 * at the lift start. While a card is lifted, the arrow keys move it in its column and across columns. While no card is lifted, the arrow keys,
 * Home, and End move the focus between cards. Emits the next columns
 * through `onReorder`. A step across columns goes past each column that `rule`
 * refuses. Home and End move a lifted card to the ends of its column.
 * Returns the lifted-card state, the columns at the start of the lift, and the card
 * `keydown`/`blur` handlers. The handlers keep their identity: `onCardKeyDown`
 * reads the lift and the columns of the last commit through a ref.
 */
export function useKanbanKeyboard<T, C extends SortableContainer<T>>({
	columns,
	getKey,
	onReorder,
	rule,
	bracket,
	enabled,
	containerRef,
}: {
	columns: C[]
	getKey: (item: T) => string
	onReorder?: (next: C[], detail: BoardReorderDetail) => void
	/** The rule of the columns that a card can enter. */
	rule?: BoardRule<T, C>
	/** Called when a lift starts and when it ends. See `useKeyboardLifted`. */
	bracket?: KeyboardLiftBracket
	/** Whether the surface takes a lift. See `useKeyboardLifted`. */
	enabled: boolean
	/** Board root; scopes card lookups so concurrent boards (and the drag overlay clone) don't cross-match. */
	containerRef: RefObject<HTMLElement | null>
}) {
	const intl = useIntl()

	// The handle is the keyboard stop of a card.
	const focusCard = useCallback(
		(cardId: string) => {
			focusFromInput(querySlot(containerRef.current, 'kanban-card-handle', 'card-id', cardId))
		},
		[containerRef],
	)

	// The cards of each column in order, as one string. A consumer can derive
	// `columns` in render, so the identity of the array changes with no move.
	const orderKey = useMemo(
		() => JSON.stringify(columns.map((column) => [column.id, column.items.map(getKey)])),
		[columns, getKey],
	)

	const {
		liftedId: liftedCardId,
		readLifted,
		readOrigin,
		setLiftedId: setLiftedCardId,
		toggleLift,
		drop,
		markMoved,
		cancel: cancelLift,
		refocus: refocusCard,
		endRefocus,
		onBlur: onCardBlur,
	} = useKeyboardLifted<C[]>(focusCard, enabled, orderKey, bracket, (cardId) =>
		columns.some((column) => column.items.some((item) => getKey(item) === cardId)),
	)

	// The columns at the start of the last lift, for the render.
	const [liftOrigin, setLiftOrigin] = useState(columns)

	// A surface that takes no lift, such as a locked board, ignores Space. The
	// arrows still move the focus between the cards.
	const toggleCard = (cardId: string, describe: () => string) => {
		if (!enabled) return

		setLiftOrigin(columns)

		toggleLift(cardId, describe, columns)
	}

	// A stable event, so that the key handler keeps one identity. With `columns`
	// in its dependencies, the handler, and through it the board context, took a
	// new identity for each move, and each card on the board rendered.
	const onCardKeyDown = useStableEvent((cardId: string, event: KeyboardEvent) => {
		// A key from a control inside the card belongs to that control.
		if (event.target !== event.currentTarget) return

		endRefocus()

		if (hasBrowserModifier(event) || event.shiftKey) return

		// One press lifts or drops once, so the repeats of a held key do nothing.
		if (isHeldActivation(event)) {
			event.preventDefault()

			return
		}

		const board = indexBoard(columns, getKey)

		const names = kanbanNames(containerRef)

		// The card's name, its 1-based position, and its column, for announcements.
		const describe = () => describeItem(intl, names, cardId, currentSlot(board, cardId))

		if (event.key === ' ') {
			event.preventDefault()

			toggleCard(cardId, describe)

			return
		}

		// The columns follow the reading order, so the arrows swap in RTL.
		const key = logicalArrowKey(event.key, containerRef.current)

		// The lift of the last write, not the last render, so a second key in the
		// same tick carries the card that the first one lifted.
		if (readLifted() !== cardId) {
			focusNeighbor(board, cardId, key, event, focusCard)

			return
		}

		const start = indexBoard(readOrigin() ?? columns, getKey)

		carryCard(board, cardId, key, event, {
			canTake: (columnId) => canEnter(rule, board, start, cardId, columnId),
			drop: () => drop(describe),
			// Escape puts the card back at its place at the lift, as a pointer cancel
			// does. A lift with no move only drops.
			cancel: () =>
				cancelLift(cardId, describe, (origin) => {
					const move = returnMove(board, indexBoard(origin, getKey), cardId)

					if (!move || !onReorder) return false

					onReorder(move.containers, move.detail)

					announce(describeReturn(intl, names, cardId, move.slot), { assertive: true })

					return true
				}),
			commit:
				onReorder &&
				((move) => {
					onReorder(move.containers, move.detail)

					markMoved()

					announce(describeMove(intl, names, cardId, move.slot), { assertive: true })

					refocusCard(cardId)
				}),
		})
	})

	// The moves that the "Move to" menu of a card offers, read when the menu opens.
	const cardMoves = useStableEvent((cardId: string): KanbanCardMoves => {
		const board = indexBoard(columns, getKey)

		const names = kanbanNames(containerRef)

		const from = board.places.get(cardId)

		return {
			cardName: names.item(cardId),
			places: REORDER_MOVES.filter((place) => menuStep(board, cardId, place) !== null),
			columns: board.containers.flatMap((column, index) =>
				index === from?.containerIndex
					? []
					: [
							{
								id: column.id,
								name: names.container(column.id),
								position: index + 1,
								disabled: !canEnter(rule, board, board, cardId, column.id),
							},
						],
			),
		}
	})

	// A move from the "Move to" menu of a card. It reports the move and announces
	// it as a keyboard step does, and the focus follows the card to its handle. A
	// menu that stays open while a lock arrives starts no move, as the keys do.
	const moveCard = useStableEvent((cardId: string, target: KanbanCardTarget, cardName: string) => {
		if (!onReorder || !enabled) return

		const board = indexBoard(columns, getKey)

		// The rule can change while the menu is open.
		if ('columnId' in target && !canEnter(rule, board, board, cardId, target.columnId)) return

		const move =
			'columnId' in target
				? moveToColumn(board, cardId, target.columnId)
				: menuStep(board, cardId, target.place)

		if (!move) return

		onReorder(move.containers, move.detail)

		const names = { ...kanbanNames(containerRef), item: () => cardName }

		announce(describeMove(intl, names, cardId, move.slot), { assertive: true })

		refocusCard(cardId)
	})

	return {
		liftedCardId,
		liftOrigin,
		setLiftedCardId,
		onCardKeyDown,
		onCardBlur,
		cardMoves,
		moveCard,
	}
}

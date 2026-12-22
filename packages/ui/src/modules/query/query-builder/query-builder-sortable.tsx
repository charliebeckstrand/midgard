'use client'

import { CornerDownLeft, CornerRightDown, CornerRightUp } from 'lucide-react'
import type { KeyboardEvent, ReactNode } from 'react'
import { useCallback, useId, useLayoutEffect, useRef } from 'react'
import type { MenuMoveItem } from '../../../components/menu/menu-move'
import { placeMoveItems } from '../../../components/menu/menu-move'
import { announce } from '../../../core/announcer'
import { logicalArrowKey } from '../../../hooks/a11y/logical-arrow'
import { useKeyboardReorder } from '../../../hooks/use-keyboard-reorder'
import { useStableEvent } from '../../../hooks/use-stable-event'
import { useControlLock } from '../../../primitives/control/context'
import { focusFromInput } from '../../../primitives/focus/focus-from-input'
import { Glyph } from '../../../primitives/glyph/glyph'
import { IntlMessage } from '../../../primitives/intl'
import { useIntl } from '../../../primitives/intl/context'
import {
	sortableMessages,
	sortableMovedText,
	sortableReturnedText,
} from '../../../primitives/sortable/sortable-messages'
import { k } from '../../../recipes/kata/query-builder'
import { hasBrowserModifier } from '../../../utilities/modifier-keys'
import { findReturnIndex } from '../../../utilities/move-item'
import { querySlot } from '../../../utilities/query-slot'
import { describeNode } from '../engine/query-announcements'
import { queryMessages } from '../engine/query-messages'
import { findNode } from '../engine/query-tree'
import type { QueryGroup, QueryNode } from '../engine/types'
import { useQueryBuilderActions, useQueryBuilderMove, useQueryBuilderState } from './context'
import { queryBuilderMessages } from './query-builder-messages'
import type { QueryCarryWay } from './query-builder-move'
import { findCarry } from './query-builder-move'
import { QueryBuilderSortableItem } from './query-builder-sortable-item'

/** The slots of the query builder. */
const slots = k()

/** Props for {@link QueryBuilderSortable}. @internal */
type QueryBuilderSortableProps = {
	/** The group whose children reorder. */
	group: QueryGroup
	/** Whether the group is the root of the tree. */
	root?: boolean
	/** The AND/OR between the slot at the index and the slot before it, or nothing. */
	separator: (index: number) => ReactNode
	/** The rule or the nested group that a child renders. */
	node: (child: QueryNode) => ReactNode
}

/** The key of a node in its group's sortable list. @internal */
const getKey = (node: QueryNode) => node.id

/** The step of a key in the column of nodes, or `null` for a key off it. @internal */
function stepFor(key: string): 1 | -1 | null {
	if (key === 'ArrowDown') return 1

	return key === 'ArrowUp' ? -1 : null
}

/** The items of the move menu that move a node across the nesting of the tree, in menu order. */
const CARRIES = [
	{
		way: 'above',
		label: queryBuilderMessages.moveIntoGroupAbove,
		icon: <Glyph icon={CornerRightUp} />,
	},
	{
		way: 'below',
		label: queryBuilderMessages.moveIntoGroupBelow,
		icon: <Glyph icon={CornerRightDown} />,
	},
	{ way: 'out', label: queryBuilderMessages.moveOutOfGroup, icon: <Glyph icon={CornerDownLeft} /> },
] as const satisfies readonly { way: QueryCarryWay; label: unknown; icon: unknown }[]

/**
 * The reorder of one group: its children reorder with a pointer or with the
 * keyboard. A move in the group commits through the `move` action, and a move
 * into another group through the `moveInto` action.
 *
 * @remarks
 * Only the grip starts a pointer drag, and the board of the builder runs it
 * (`QueryBuilderDnd`), over each group at once. Until the module of the board
 * arrives, the group renders the same markup with no pointer drag. With the
 * keyboard, Space on a grip picks the node up, each arrow key moves it one
 * position, and Space, Enter, or Escape drops it. Each step is announced by the
 * summary text of the node and its position in the group.
 *
 * The AND/OR separators belong to the slots, not to the nodes, because each
 * combinator keeps its position through a move. So a drag moves the nodes
 * between the separators.
 *
 * With the keyboard, the arrow key toward the end of the line moves a lifted
 * node into the group just before it, as its last node, or else into the group
 * just after it, as its first node. The arrow key toward the start of the line
 * moves it out of its group, to the place after the group. The group that then
 * holds the node lifts it and focuses its grip. Under `requireRule`, the sole
 * node of a group does not leave it.
 *
 * The move menu of a node makes the same moves with one pointer and no drag
 * (WCAG 2.2 SC 2.5.7): the steps and the ends of `useKeyboardReorder`, and the
 * moves into the group above or below and out of the group. A move into
 * another group focuses the grip of the node there and does not lift it.
 *
 * @internal
 */
export function QueryBuilderSortable({
	group,
	root = false,
	separator,
	node,
}: QueryBuilderSortableProps) {
	const { fields, disabled, requireRule, dnd } = useQueryBuilderState()

	// A lock, such as `readOnly`, stops a move as `disabled` does. The grip keeps
	// the focus, so no blur ends a lift that the lock finds.
	const locked = useControlLock()

	const enabled = !disabled && !locked

	const { move, moveInto } = useQueryBuilderActions()

	const shared = useQueryBuilderMove()

	const intl = useIntl()

	const listRef = useRef<HTMLDivElement>(null)

	const children = group.children

	const name = useCallback(
		(id: string) => {
			const child = children.find((candidate) => candidate.id === id)

			return child === undefined ? '' : describeNode(intl, child, fields)
		},
		[children, fields, intl],
	)

	// The keyboard moves focus to the grip of a node. The ids are unique in the
	// tree, so the lookup cannot find a node of a nested group. The menu wraps the
	// grip, and the child combinators keep out the grips of the nested nodes.
	const focusItem = useCallback((id: string) => {
		focusFromInput(
			querySlot(listRef.current, 'query-sortable', 'node-id', id)?.querySelector<HTMLElement>(
				':scope > [data-slot="menu"] > [data-slot="query-reorder-handle"]',
			),
		)
	}, [])

	// Under `requireRule` a group keeps its last node.
	const leavable = !requireRule || children.length > 1

	// The name of a group in an announcement of a move into it.
	const groupName = useCallback(
		(target: QueryGroup) =>
			intl.formatMessage(
				target.id === shared.getRoot().id
					? queryBuilderMessages.topLevel
					: queryMessages.conditionGroup,
			),
		[intl, shared],
	)

	const { liftedId, setLiftedId, onItemKeyDown, onItemBlur, menuMoves, menuMove } =
		useKeyboardReorder({
			items: children,
			getKey,
			onReorder: (_next, { key, to }) => {
				shared.markMoved(key)

				move(key, to)
			},
			focusItem,
			itemName: name,
			stepFor,
			enabled,
		})

	// A move into another group. The group that then holds the node focuses its
	// grip, and a keyboard move also lifts the node there.
	const carry = (id: string, target: QueryGroup, index: number, lift = true) => {
		setLiftedId(null)

		shared.markMoved(id)

		shared.carry(id, target.id, lift)

		moveInto(id, target.id, index)

		announce(
			sortableMovedText(intl, name(id), {
				position: index + 1,
				total: target.children.length + 1,
				container: groupName(target),
			}),
			{ assertive: true },
		)
	}

	/**
	 * Escape on a node that the lift moved puts it back at its place at the lift
	 * start, in this group or in another one, as a pointer cancel does. The place
	 * is beside its neighbors at the lift start (`findReturnIndex`), because the
	 * group can change during the lift. It gives `false` when no step moved the
	 * node, or when the node is at that place. `useKeyboardReorder` then ends the
	 * lift.
	 */
	const putBack = (id: string): boolean => {
		const origin = shared.getOrigin(id)

		const from = origin && findNode(shared.getRoot(), origin.groupId)

		if (!origin || from?.type !== 'group') return false

		const now = from.children.map(getKey)

		const here = now.indexOf(id)

		const to = findReturnIndex(origin.ids, now, id)

		if (here === to) return false

		setLiftedId(null)

		shared.setOrigin(null)

		if (here === -1) {
			// The group of the origin focuses the node when it renders it.
			shared.carry(id, from.id, false)

			moveInto(id, from.id, to)
		} else move(id, to)

		announce(
			sortableReturnedText(intl, name(id), {
				position: to + 1,
				total: from.children.length + (here === -1 ? 1 : 0),
				container: groupName(from),
			}),
			{ assertive: true },
		)

		if (here !== -1) focusItem(id)

		return true
	}

	/**
	 * Space lifts a node that is not lifted, and its place then is where Escape
	 * puts it back. Gives `true` when Escape put the node back.
	 */
	const liftEnd = (id: string, key: string): boolean => {
		const lifted = liftedId === id

		if (key === ' ' && !lifted && enabled) {
			shared.setOrigin({ id, groupId: group.id, ids: children.map(getKey) })
		}

		return key === 'Escape' && lifted && putBack(id)
	}

	const onKeyDown = useStableEvent((id: string, event: KeyboardEvent) => {
		if (liftEnd(id, event.key)) {
			event.preventDefault()

			return
		}

		const key = logicalArrowKey(event.key, event.currentTarget)

		const outward = key === 'ArrowLeft' ? 'out' : null

		const way = key === 'ArrowRight' ? 'in' : outward

		if (way === null || liftedId !== id || hasBrowserModifier(event) || event.shiftKey) {
			onItemKeyDown(id, event)

			return
		}

		event.preventDefault()

		const target = leavable ? findCarry(shared.getRoot(), id, way) : null

		if (target) carry(id, target.group, target.index)
	})

	// A move across groups from the move menu. It reads the lock when the item
	// runs, so a menu that stays open while a lock arrives moves nothing, as the
	// keys do. The node keeps no lift in the group that then holds it.
	const carryFromMenu = useStableEvent((id: string, way: QueryCarryWay) => {
		const target = enabled ? findCarry(shared.getRoot(), id, way) : null

		if (target) carry(id, target.group, target.index, false)
	})

	// The items of the move menu of a node, read when the menu opens: the moves in
	// its group, then the moves across the nesting of the tree. Under
	// `requireRule`, the sole node of a group does not leave it.
	const readMoves = useStableEvent((id: string): MenuMoveItem[][] => {
		const label = name(id)

		const place = placeMoveItems(
			intl,
			menuMoves(id),
			{ orientation: 'vertical', rtl: false },
			(way) => menuMove(id, way, label),
		)

		const root = shared.getRoot()

		const carries = leavable
			? CARRIES.filter(({ way }) => findCarry(root, id, way) !== null).map(
					({ way, label: message, icon }) => ({
						key: way,
						label: intl.formatMessage(message),
						icon,
						onAction: () => carryFromMenu(id, way),
					}),
				)
			: []

		return [place, carries]
	})

	// The group that a keyboard move carries a node into lifts it and focuses
	// its grip, so the next arrow key moves it on. The carry ends at the first
	// render of that group.
	useLayoutEffect(() => {
		const carried = shared.take(group.id)

		if (carried === null || !children.some((child) => child.id === carried.id)) return

		if (carried.lift) setLiftedId(carried.id)

		focusItem(carried.id)
	}, [children, group.id, shared, setLiftedId, focusItem])

	const describedBy = useId()

	const Item = dnd?.Item ?? QueryBuilderSortableItem

	const nodes = children.flatMap((child, index) => {
		const between = separator(index)

		return [
			between ? (
				// The separator keeps its slot, so it takes the key of the node in the slot.
				<div key={`${child.id}-separator`} className={slots.sortable.separator}>
					{between}
				</div>
			) : null,
			<Item
				key={child.id}
				id={child.id}
				label={name(child.id)}
				disabled={disabled}
				handle={children.length > 1 || (!root && leavable)}
				lifted={liftedId === child.id}
				readMoves={readMoves}
				describedBy={describedBy}
				onKeyDown={onKeyDown}
				onBlur={onItemBlur}
			>
				{node(child)}
			</Item>,
		]
	})

	const list = { 'data-slot': 'query-sortable-list', className: slots.sortable.list }

	return (
		<>
			{dnd ? (
				<dnd.List {...list} ref={listRef} groupId={group.id}>
					{nodes}
				</dnd.List>
			) : (
				<div {...list} ref={listRef}>
					{nodes}
				</div>
			)}
			<div hidden id={describedBy}>
				<IntlMessage message={sortableMessages.liftInstructions} />
			</div>
		</>
	)
}

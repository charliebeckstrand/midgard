'use client'

import { CornerDownLeft, CornerRightDown, CornerRightUp } from 'lucide-react'
import type { AnimationPlaybackControls } from 'motion'
import { domMax, LazyMotion, Reorder } from 'motion/react'
import {
	type KeyboardEvent,
	type ReactNode,
	type RefObject,
	useCallback,
	useEffect,
	useId,
	useLayoutEffect,
	useMemo,
	useRef,
} from 'react'
import { type MenuMoveItem, placeMoveItems } from '../../../components/menu/menu-move'
import { announce } from '../../../core/announcer'
import { dataAttr } from '../../../core/data-attr'
import { logicalArrowKey } from '../../../hooks/a11y/logical-arrow'
import { rovingRootProps } from '../../../hooks/a11y/roving-root'
import { travelHeight } from '../../../hooks/travel-height'
import { useKeyboardReorder } from '../../../hooks/use-keyboard-reorder'
import { usePrefersReducedMotion } from '../../../hooks/use-prefers-reduced-motion'
import { useReorderDrag } from '../../../hooks/use-reorder-drag'
import { useResizeObserver } from '../../../hooks/use-resize-observer'
import { useStableEvent } from '../../../hooks/use-stable-event'
import { useControlLock } from '../../../primitives/control/context'
import { focusFromInput } from '../../../primitives/focus/focus-from-input'
import { Glyph } from '../../../primitives/glyph/glyph'
import { IntlMessage } from '../../../primitives/intl'
import { useIntl } from '../../../primitives/intl/context'
import {
	sortableDroppedText,
	sortableMessages,
	sortableMovedText,
	sortableReturnedText,
} from '../../../primitives/sortable/sortable-messages'
import { k } from '../../../recipes/kata/query-builder'
import { hasBrowserModifier } from '../../../utilities/modifier-keys'
import { querySlot } from '../../../utilities/query-slot'
import { describeNode } from '../engine/query-announcements'
import { queryMessages } from '../engine/query-messages'
import { findNode } from '../engine/query-tree'
import type { QueryGroup, QueryNode } from '../engine/types'
import { useQueryBuilderActions, useQueryBuilderMove, useQueryBuilderState } from './context'
import { queryBuilderMessages } from './query-builder-messages'
import { findCarry, findDrop, type QueryCarryWay } from './query-builder-move'
import { QueryBuilderSortableItem } from './query-builder-sortable-item'

/** The slots of the query builder. */
const slots = k()

/** Props for {@link QueryBuilderSortable}. @internal */
type QueryBuilderSortableProps = {
	/** The group whose children reorder. */
	group: QueryGroup
	/** Whether the group is the root of the tree. */
	root?: boolean
	/** The index that a pointer drag from another group drops its node at here, or `null`. */
	dropIndex: number | null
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

/** The mark of the node that a drop line borders: the line is above it or below it. @internal */
type DropMark = 'before' | 'after'

/**
 * The mark of the child at `index` for a drop at `dropIndex`. A drop before
 * the first child draws the line above it, and each other drop draws the line
 * below the child before the place.
 *
 * @internal
 */
function dropMark(index: number, dropIndex: number | null): DropMark | undefined {
	if (dropIndex === null) return undefined

	if (dropIndex === 0) return index === 0 ? 'before' : undefined

	return index === dropIndex - 1 ? 'after' : undefined
}

/**
 * Carries the height of a list from its layout before a change of `state` to
 * its layout after the change, so the content below the list moves with the
 * nodes of the list. The nodes glide to their new places on the same tween.
 *
 * The list rests at the height that its content asks for. A `ResizeObserver`
 * records that height. The change commits a new layout, and before the frame
 * paints, the list starts at the recorded height and travels to the new one.
 * A change during a travel starts from the height that the travel reached.
 *
 * Under reduced motion, the list takes its new height at once.
 *
 * @internal
 */
function useListTravel(ref: RefObject<HTMLElement | null>, state: boolean, instant: boolean) {
	const rest = useRef<number | null>(null)

	const travel = useRef<AnimationPlaybackControls | null>(null)

	useResizeObserver(ref, () => {
		if (travel.current === null && ref.current) {
			rest.current = ref.current.getBoundingClientRect().height
		}
	})

	// The state of the last layout that the list traveled to.
	const last = useRef(state)

	useLayoutEffect(() => {
		const list = ref.current

		if (state === last.current) return

		last.current = state

		if (!list || instant) return

		const from = travel.current ? list.getBoundingClientRect().height : rest.current

		travel.current?.stop()

		travel.current = null

		list.style.height = ''

		const to = list.getBoundingClientRect().height

		if (from === null || from === to) return

		travel.current = travelHeight(list, from, to, k.glide, () => {
			travel.current = null

			rest.current = to
		})
	}, [ref, state, instant])

	useEffect(() => () => travel.current?.stop(), [])
}

/**
 * The reorder of one group over Motion's `Reorder`: its children reorder with a
 * pointer or with the keyboard, and each change commits through the `move`
 * action. Each group is its own `Reorder.Group`. A node also moves into another
 * group through the `moveInto` action.
 *
 * @remarks
 * Only the grip starts a pointer drag. The nodes move in a draft order as the
 * pointer passes them, and the drop commits the move once. Escape, a
 * `pointercancel`, and a builder that turns disabled or read-only cancel the
 * drag and put the nodes back. A lift ends the same way. With the keyboard, Space on a grip picks the
 * node up, each arrow key moves it one position, and Space, Enter, or Escape
 * drops it. Each step is announced by the summary text of the node and its
 * position in the group.
 *
 * The AND/OR separators belong to the slots, not to the nodes, because each
 * combinator keeps its position through a move. So a drag moves the nodes
 * between the separators.
 *
 * A pointer drag over another group drops the node into that group: the
 * height of the pointer finds the group and the place (`findDrop`). The group
 * then shows the drop and a line at the place, and the nodes of the group of
 * the node stop their draft moves, so the group under the pointer stays where
 * it is. With the keyboard, the arrow key toward the end of the line moves a
 * lifted node into the group just before it, as its last node, or else into
 * the group just after it, as its first node. The arrow key toward the start
 * of the line moves it out of its group, to the place after the group. The
 * group that then holds the node lifts it and focuses its grip. Under
 * `requireRule`, the sole node of a group does not leave it.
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
	dropIndex,
	separator,
	node,
}: QueryBuilderSortableProps) {
	const { fields, disabled, requireRule } = useQueryBuilderState()

	// A lock, such as `readOnly`, stops a move as `disabled` does. The grip keeps
	// the focus, so no blur ends a lift that the lock finds.
	const locked = useControlLock()

	const enabled = !disabled && !locked

	const { move, moveInto } = useQueryBuilderActions()

	const shared = useQueryBuilderMove()

	const intl = useIntl()

	const listRef = useRef<HTMLDivElement>(null)

	const children = group.children

	const ids = useMemo(() => children.map(getKey), [children])

	const name = useCallback(
		(id: string) => {
			const child = children.find((candidate) => candidate.id === id)

			return child === undefined ? '' : describeNode(intl, child, fields)
		},
		[children, fields, intl],
	)

	// The keyboard moves focus to the grip of a node. The ids are unique in the
	// tree, so the lookup cannot find a node of a nested group.
	const focusItem = useCallback((id: string) => {
		focusFromInput(
			querySlot(listRef.current, 'query-sortable', 'node-id', id)?.querySelector<HTMLElement>(
				':scope > [data-slot="query-reorder-handle"]',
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
			onReorder: (_next, id, index) => move(id, index),
			focusItem,
			itemName: name,
			stepFor,
			enabled,
		})

	// A move into another group. The group that then holds the node focuses its
	// grip, and a keyboard move also lifts the node there.
	const carry = (id: string, target: QueryGroup, index: number, lift = true) => {
		setLiftedId(null)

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
	 * start, in this group or in another one, as a pointer cancel does. It gives
	 * `false` when the node did not move, so the lift only drops.
	 */
	const putBack = (id: string): boolean => {
		const origin = shared.getOrigin(id)

		const from = origin && findNode(shared.getRoot(), origin.groupId)

		if (!origin || from?.type !== 'group') return false

		const here = from.children.findIndex((child) => child.id === id)

		if (here === origin.index) return false

		setLiftedId(null)

		shared.setOrigin(null)

		if (here === -1) {
			// The group of the origin focuses the node when it renders it.
			shared.carry(id, from.id, false)

			moveInto(id, from.id, origin.index)
		} else move(id, origin.index)

		announce(
			sortableReturnedText(intl, name(id), {
				position: origin.index + 1,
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
			shared.setOrigin({
				id,
				groupId: group.id,
				index: children.findIndex((child) => child.id === id),
			})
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

	// Whether the live pointer drag is over another group. Then the nodes of
	// this group stop their draft moves.
	const crossing = useRef(false)

	const onDrop = useCallback(
		(id: string) => {
			const drop = shared.getDrop()

			const target = drop && findNode(shared.getRoot(), drop.groupId)

			if (!drop || target?.type !== 'group') return false

			const index = Math.min(drop.index, target.children.length)

			moveInto(id, target.id, index)

			announce(
				sortableDroppedText(intl, name(id), {
					position: index + 1,
					total: target.children.length + 1,
					container: groupName(target),
				}),
				{ assertive: true },
			)

			return true
		},
		[shared, moveInto, intl, name, groupName],
	)

	const { order, sorting, setDraft, onDragStart, onDragEnd } = useReorderDrag({
		ids,
		onReorder: useCallback((next: string[], id: string) => move(id, next.indexOf(id)), [move]),
		onDrop,
		name,
		// A pointer drag drops a keyboard lift.
		onStart: useCallback(() => setLiftedId(null), [setLiftedId]),
		enabled,
	})

	const onDrag = useStableEvent((id: string, y: number) => {
		const item = querySlot(listRef.current, 'query-sortable', 'node-id', id)

		const drop = leavable && item ? findDrop(item, y) : null

		const was = crossing.current

		crossing.current = drop !== null

		shared.setDrop(drop)

		// Motion makes no draft move while the last one waits for a render of new
		// values. Over another group the draft does not take the moves, so back
		// over this group a new draft array lets Motion move the nodes again.
		if (was && drop === null) setDraft([...order])
	})

	const endDrag = useCallback(
		(event: Event) => {
			onDragEnd(event)

			crossing.current = false

			shared.setDrop(null)
		},
		[onDragEnd, shared],
	)

	const onDraft = useCallback(
		(next: string[]) => {
			if (!crossing.current) setDraft(next)
		},
		[setDraft],
	)

	const describedBy = useId()

	// Motion's `MotionConfig` leaves `layout` animations running, so the nodes
	// read the preference themselves (WCAG 2.3.3).
	const instant = usePrefersReducedMotion()

	useListTravel(listRef, sorting, instant)

	const byKey = new Map(children.map((child) => [child.id, child]))

	return (
		<>
			{/* `Reorder` renders the full `motion` element. A strict `LazyMotion` of a
			`MotionRoot` above the builder throws in development, so this
			`LazyMotion` is not strict. `Reorder` already loads each feature of `domMax`,
			so the bundle adds no code. */}
			<LazyMotion features={domMax}>
				<Reorder.Group
					ref={listRef}
					as="div"
					axis="y"
					values={order}
					onReorder={onDraft}
					data-slot="query-sortable-list"
					data-sorting={dataAttr(sorting)}
					{...rovingRootProps(enabled)}
					className={slots.sortable.list}
				>
					{order.flatMap((id, index) => {
						const child = byKey.get(id)

						if (child === undefined) return []

						const between = separator(index)

						return [
							between ? (
								// The separator keeps its slot through the drag, so it takes the
								// key of the node that the slot holds before the drag.
								<div
									key={`${children[index]?.id}-separator`}
									data-sorting={dataAttr(sorting)}
									className={slots.sortable.separator}
								>
									{between}
								</div>
							) : null,
							<QueryBuilderSortableItem
								key={id}
								id={id}
								label={name(id)}
								disabled={disabled}
								handle={children.length > 1 || (!root && leavable)}
								lifted={liftedId === id}
								readMoves={readMoves}
								drop={dropMark(index, dropIndex)}
								describedBy={describedBy}
								instant={instant}
								onKeyDown={onKeyDown}
								onBlur={onItemBlur}
								onDragStart={onDragStart}
								onDrag={onDrag}
								onDragEnd={endDrag}
							>
								{node(child)}
							</QueryBuilderSortableItem>,
						]
					})}
				</Reorder.Group>
			</LazyMotion>
			<div hidden id={describedBy}>
				<IntlMessage message={sortableMessages.liftInstructions} />
			</div>
		</>
	)
}

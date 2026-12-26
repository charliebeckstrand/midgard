'use client'

import {
	ArrowDown,
	ArrowLeftToLine,
	ArrowRightToLine,
	ArrowUp,
	ChevronDown,
	ChevronLeft,
	ChevronRight,
	ChevronUp,
	GripVertical,
} from 'lucide-react'
import type { ReactElement, ReactNode } from 'react'
import { Fragment, useState } from 'react'
import { cn } from '../../core/cn'
import type { ReorderMove } from '../../hooks/use-keyboard-reorder'
import { Glyph } from '../../primitives/glyph/glyph'
import { useIntl } from '../../primitives/intl/context'
import type { IntlShape } from '../../primitives/intl/types'
import type { SortableGripProps } from '../../primitives/sortable/sortable-grip'
import { SortableGrip } from '../../primitives/sortable/sortable-grip'
import { sortableMessages } from '../../primitives/sortable/sortable-messages'
import { TouchTarget } from '../../primitives/touch'
import { TOUCH_TAP_THRESHOLD } from '../../primitives/touch/use-touch-tap'
import type { Orientation } from '../../types/orientation'
import { Icon } from '../icon'
import { Tooltip, TooltipContent, TooltipTrigger } from '../tooltip'
import { Menu } from './menu'
import { MenuContent } from './menu-content'
import { MenuItem } from './menu-item'
import { MenuTrigger } from './menu-trigger'
import { MenuLabel, MenuSeparator } from './slots'

/** One item of a {@link MenuMove}. An item with no `icon` shows its label alone. @internal */
export type MenuMoveItem = {
	key: string
	label: string
	icon?: ReactElement
	/** Whether the item shows a move that the list refuses now. */
	disabled?: boolean
	onAction: () => void
}

/** The label and the glyph of each move of a vertical list. A chevron moves one place, and an arrow moves to an end. */
const VERTICAL = {
	previous: { label: sortableMessages.moveUp, icon: <Glyph icon={ChevronUp} /> },
	next: { label: sortableMessages.moveDown, icon: <Glyph icon={ChevronDown} /> },
	first: { label: sortableMessages.moveToTop, icon: <Glyph icon={ArrowUp} /> },
	last: { label: sortableMessages.moveToBottom, icon: <Glyph icon={ArrowDown} /> },
} as const

/** The moves of a horizontal list that name the physical side, by the reading direction. */
const left = { label: sortableMessages.moveLeft, icon: <Glyph icon={ChevronLeft} /> }

const right = { label: sortableMessages.moveRight, icon: <Glyph icon={ChevronRight} /> }

/**
 * The label and the glyph of each move of a horizontal list. "Move left" and
 * "Move right" name the physical side, as the column menu of a grid does, so in
 * a right-to-left layout the move to the previous place reads "Move right".
 */
const horizontal = (rtl: boolean) => ({
	previous: rtl ? right : left,
	next: rtl ? left : right,
	first: {
		label: sortableMessages.moveToStart,
		icon: <Glyph icon={rtl ? ArrowRightToLine : ArrowLeftToLine} />,
	},
	last: {
		label: sortableMessages.moveToEnd,
		icon: <Glyph icon={rtl ? ArrowLeftToLine : ArrowRightToLine} />,
	},
})

/**
 * The items of the place moves of an item, in menu order: one for each move
 * in `moves`. A vertical list offers "Move up", "Move down", "Move to top",
 * and "Move to bottom". A horizontal list offers "Move left", "Move right",
 * "Move to start", and "Move to end". The `key` option gives the key of the
 * item of a move. With no `key`, the key is the move.
 *
 * @param run - Commits a move.
 * @internal
 */
export function placeMoveItems(
	intl: IntlShape,
	moves: readonly ReorderMove[],
	{
		orientation,
		rtl,
		key = (move) => move,
	}: { orientation: Orientation; rtl: boolean; key?: (move: ReorderMove) => string },
	run: (move: ReorderMove) => void,
): MenuMoveItem[] {
	const choices = orientation === 'horizontal' ? horizontal(rtl) : VERTICAL

	return moves.map((move) => ({
		key: key(move),
		label: intl.formatMessage(choices[move].label),
		icon: choices[move].icon,
		onAction: () => run(move),
	}))
}

/** The items of a move menu, with a separator between two sections. */
function MenuMoveSections({ sections }: { sections: MenuMoveItem[][] }) {
	return sections.map((section, index) => (
		<Fragment key={section[0]?.key}>
			{index > 0 && <MenuSeparator />}
			{section.map((item) => (
				<MenuItem key={item.key} disabled={item.disabled} onAction={item.onAction}>
					{item.icon && <Icon icon={item.icon} />}
					<MenuLabel>{item.label}</MenuLabel>
				</MenuItem>
			))}
		</Fragment>
	))
}

/** Props for {@link MenuMove}. @internal */
type MenuMoveProps = {
	/**
	 * Reads the items of the menu when it opens, in sections. A separator
	 * divides two sections that both have items.
	 */
	read: () => MenuMoveItem[][]
	/**
	 * The label of one disabled item that the menu shows when no section has an
	 * item, such as "No move". Without it, such a menu opens empty.
	 */
	empty?: string
	/** Whether a drag or a keyboard lift holds the item, which closes the menu. */
	held?: boolean
	/** Whether ArrowDown opens the menu. The arrow keys of a grip move its item. @defaultValue true */
	arrowOpens?: boolean
	/** The trigger button. It carries the name of the menu, such as "Move Alpha". */
	children: ReactElement
}

/**
 * The move menu of an item of a list that reorders: the single-pointer path of
 * the drag of the item (WCAG 2.2 SC 2.5.7). The menu reads its items when it
 * opens, so a closed menu renders no item and reads no state of the list.
 *
 * @internal
 */
export function MenuMove({ read, empty, held = false, arrowOpens, children }: MenuMoveProps) {
	// The sections when the menu opened, or `null` while it is closed.
	const [sections, setSections] = useState<MenuMoveItem[][] | null>(null)

	// A press on the grip of an open menu can start a drag.
	if (held && sections !== null) setSections(null)

	const filled = sections?.filter((section) => section.length > 0) ?? []

	return (
		<Menu
			placement="bottom-auto"
			open={sections !== null}
			onOpenChange={(open) => setSections(open ? read() : null)}
		>
			<MenuTrigger arrowOpens={arrowOpens}>{children}</MenuTrigger>
			<MenuContent>
				{sections !== null && filled.length === 0 && empty !== undefined && (
					<MenuItem disabled>
						<MenuLabel>{empty}</MenuLabel>
					</MenuItem>
				)}
				<MenuMoveSections sections={filled} />
			</MenuContent>
		</Menu>
	)
}

/** Travel, in CSS px, past which a held item is on its way, so its menu closes. */
const HELD_SLOP = TOUCH_TAP_THRESHOLD

/** Props for {@link MenuMoveSurface}. @internal */
type MenuMoveSurfaceProps = Pick<MenuMoveProps, 'read'> & {
	/** Whether the item takes no move now. The native menu of the browser then opens. */
	disabled: boolean
	/** How far a drag moved the item from its place, or `null` at rest. */
	offset: { x: number; y: number } | null
	/** The item, which drags with no grip. It holds a focusable element, from which a key opens the menu. */
	children: ReactNode
}

/**
 * The move menu of an item that drags with no grip: the single-pointer path of
 * the drag (WCAG 2.2 SC 2.5.7). The menu opens on a right-click, on the
 * ContextMenu key or Shift+F10, and on a long press. A press that then moves the
 * item closes the menu, and the drag goes on.
 *
 * @internal
 */
export function MenuMoveSurface({ read, disabled, offset, children }: MenuMoveSurfaceProps) {
	const [sections, setSections] = useState<MenuMoveItem[][]>([])

	const moved = offset !== null && Math.hypot(offset.x, offset.y) > HELD_SLOP

	return (
		<Menu
			disabled={disabled || moved}
			onOpenChange={(open) => {
				if (open) setSections(read())
			}}
		>
			{children}
			<MenuContent>
				<MenuMoveSections sections={sections} />
			</MenuContent>
		</Menu>
	)
}

/** Props for {@link MenuMoveGrip}. The grip takes the rest. @internal */
type MenuMoveGripProps = SortableGripProps &
	Pick<MenuMoveProps, 'read' | 'empty'> & {
		/** Whether the grip shows its tooltip. Turn it off where another tooltip opens on the same hover. @defaultValue true */
		hint?: boolean
	}

/**
 * The drag grip of an item that also opens its move menu. A drag moves the
 * item, and a press with no drag opens the menu, so one control holds the drag
 * and its single-pointer path (WCAG 2.2 SC 2.5.7). dnd-kit takes the click that
 * ends a drag, so a drop opens nothing.
 *
 * Enter opens the menu, as a screen reader press does. Space lifts the item when
 * the grip takes the reorder keys, and opens the menu when the item takes them,
 * as a list row does. The arrow keys never open the menu.
 *
 * The tooltip tells a mouse or keyboard user of the two uses. It adds no
 * description, because `aria-haspopup` and the reorder instructions tell AT.
 *
 * @internal
 */
export function MenuMoveGrip({
	read,
	empty,
	hint = true,
	sortable,
	size,
	className,
	children,
	...props
}: MenuMoveGripProps) {
	const intl = useIntl()

	const held = sortable.dragging

	return (
		<Tooltip echo disabled={held || !hint}>
			<MenuMove read={read} empty={empty} held={held} arrowOpens={false}>
				<TooltipTrigger>
					<SortableGrip {...props} sortable={sortable} className={cn('relative', className)}>
						<TouchTarget>{children ?? <Icon icon={GripVertical} size={size} />}</TouchTarget>
					</SortableGrip>
				</TooltipTrigger>
			</MenuMove>
			<TooltipContent>{intl.formatMessage(sortableMessages.gripHint)}</TooltipContent>
		</Tooltip>
	)
}

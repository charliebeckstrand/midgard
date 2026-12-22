'use client'

import { GripVertical } from 'lucide-react'
import type { Ref } from 'react'
import { Icon } from '../../components/icon'
import type { MenuMoveItem } from '../../components/menu/menu-move'
import { MenuMoveGrip } from '../../components/menu/menu-move'
import type { SortableGripBindings } from '../../primitives/sortable/sortable-grip'
import { SortableGrip } from '../../primitives/sortable/sortable-grip'
import { k } from '../../recipes/kata/grid-group'

/** Props for {@link GridManagerGrip}. @internal */
type GridManagerGripProps = {
	sortable: SortableGripBindings
	/** The accessible name of the grip, and of its move menu. */
	label: string
	/** Reads the items of the move menu when it opens. Without it, a press opens nothing. */
	read?: () => MenuMoveItem[][]
	ref?: Ref<HTMLButtonElement>
}

/**
 * The drag grip of a row or a group in a manager dialog. A drag from it moves
 * the item, and a press opens the move menu of the item.
 *
 * @internal
 */
export function GridManagerGrip({ read, ...props }: GridManagerGripProps) {
	const className = k().manager.row.grip

	return read ? (
		<MenuMoveGrip {...props} read={read} className={className} />
	) : (
		<SortableGrip {...props} className={className} />
	)
}

/** The static grip of a drag overlay, which shows the held hand. @internal */
export function GridManagerOverlayGrip() {
	return (
		<span data-dragging="" className={k().manager.row.grip}>
			<Icon icon={GripVertical} />
		</span>
	)
}

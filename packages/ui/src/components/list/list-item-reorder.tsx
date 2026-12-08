'use client'

import type { ReactNode } from 'react'
import { useId, useMemo } from 'react'
import { noop } from '../../utilities/noop'
import { ListItemContext } from './context'

type ListItemReorderProps = {
	id: string
	/** The id of the hidden reorder instructions. */
	describedBy: string
	children: ReactNode
}

/**
 * The row bindings of a reorderable list: the id of the row, and the ids that
 * name it. The dnd-kit row adds the pointer drag after its parts arrive.
 *
 * @internal
 */
export function ListItemReorder({ id, describedBy, children }: ListItemReorderProps) {
	const contentId = useId()

	const value = useMemo(
		() => ({ id, setNodeRef: noop, describedBy, contentId, dragging: false }),
		[id, describedBy, contentId],
	)

	return <ListItemContext value={value}>{children}</ListItemContext>
}

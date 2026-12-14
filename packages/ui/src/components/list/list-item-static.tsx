'use client'

import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { noop } from '../../utilities/noop'
import type { ListRowPosition } from './context'
import { ListItemContext } from './context'

type ListItemStaticProps = {
	id: string
	children: ReactNode
	/** The place of the row in a windowed list. */
	position?: ListRowPosition
}

/**
 * Everything except `id` is constant for a static (non-sortable) item.
 *
 * @internal
 */
export const STATIC_CONTEXT = {
	setNodeRef: noop,
	dragging: false,
} as const

export function ListItemStatic({ id, children, position }: ListItemStaticProps) {
	const index = position?.index

	const count = position?.count

	const gap = position?.gap

	const value = useMemo(
		() =>
			index === undefined || count === undefined || gap === undefined
				? { id, ...STATIC_CONTEXT }
				: { id, ...STATIC_CONTEXT, position: { index, count, gap } },
		[id, index, count, gap],
	)

	return <ListItemContext value={value}>{children}</ListItemContext>
}

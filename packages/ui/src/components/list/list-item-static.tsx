'use client'

import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { noop } from '../../utilities/noop'
import { ListItemContext } from './context'

type ListItemStaticProps = {
	id: string
	children: ReactNode
	/** The place of the row in a windowed list. */
	position?: { index: number; count: number }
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

	const value = useMemo(
		() =>
			index === undefined || count === undefined
				? { id, ...STATIC_CONTEXT }
				: { id, ...STATIC_CONTEXT, position: { index, count } },
		[id, index, count],
	)

	return <ListItemContext value={value}>{children}</ListItemContext>
}

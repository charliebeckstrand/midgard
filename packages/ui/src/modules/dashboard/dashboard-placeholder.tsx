'use client'

import { useRef } from 'react'
import { cn } from '../../core/cn'
import { k } from '../../recipes/kata/dashboard'
import { gridArea, shelfPaint } from './engine/dashboard-layout'
import { useDashboardFlip } from './use-dashboard-flip'
import { useDashboardStore } from './use-dashboard-store'

/**
 * The landing cell of a dragged tile. It shows where a drop now puts the tile:
 * the start cell when a drop changes nothing. It renders nothing when no drag is
 * live, also during a resize. In the re-pack, it fills the shelf of the tile.
 *
 * @internal
 */
export function DashboardPlaceholder() {
	const ref = useRef<HTMLDivElement>(null)

	const cell = useDashboardStore((view) => view.placeholder)

	const projected = useDashboardStore((view) => view.projected)

	const sized = useDashboardStore((_, state) => state.room === true)

	// On a board that stays full, the landing cell changes its size, so it glides with the tiles.
	useDashboardFlip(ref, {
		cell: cell ?? undefined,
		carried: null,
		snap: projected || !sized,
		stacked: false,
		sized,
	})

	if (cell === null) return null

	return (
		<div
			ref={ref}
			data-slot="dashboard-placeholder"
			aria-hidden
			// The canvas publishes the gutter, and the placeholder insets half of it on each side, as a tile does.
			style={{
				gridArea: projected ? shelfPaint(cell).gridArea : gridArea(cell),
				padding: 'calc(var(--dashboard-gap) / 2)',
			}}
			className="pointer-events-none"
		>
			<div className={cn('size-full', k().placeholder)} />
		</div>
	)
}

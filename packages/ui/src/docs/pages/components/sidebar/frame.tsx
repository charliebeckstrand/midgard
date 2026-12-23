import type { ReactNode } from 'react'
import { cn } from 'ui/core'

// The heights of a frame that has the height of a layout, so a footer or a
// spacer has room. Each height lets all the content of its example show with
// space left for the spacer, so the example does not scroll.
const HEIGHTS = { tall: 'h-108', taller: 'h-168' } as const

/** The edge and the height that an app gives a sidebar in its layout. */
export default function SidebarFrame({
	height,
	children,
}: {
	height?: keyof typeof HEIGHTS
	children: ReactNode
}) {
	return (
		<div
			className={cn(
				'overflow-hidden rounded-lg border border-zinc-200 dark:border-zinc-800',
				height && HEIGHTS[height],
			)}
		>
			{children}
		</div>
	)
}

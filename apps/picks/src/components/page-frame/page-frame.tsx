import type { ReactNode } from 'react'
import { StackedLayout } from 'ui/layouts'

/** Props for {@link PageFrame}. */
export type PageFrameProps = {
	/** The bar at the top of the page (`PicksHeader` or `WeekHeaderSkeleton`). */
	header: ReactNode
	children: ReactNode
}

/**
 * The frame of a page: the header on top, and the body under it. The frame is
 * at least as tall as the viewport, and the page scrolls (see
 * `StackedLayout`).
 */
export function PageFrame({ header, children }: PageFrameProps) {
	return (
		<StackedLayout className="min-h-dvh" header={header}>
			{children}
		</StackedLayout>
	)
}

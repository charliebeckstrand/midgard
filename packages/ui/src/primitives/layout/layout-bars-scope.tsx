'use client'

import type { ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { LayoutBarsContext } from './context'
import { useLayoutBars } from './use-layout-bars'

/** Props for {@link LayoutBarsScope}. @internal */
export type LayoutBarsScopeProps = {
	/**
	 * Whether the layout lets a {@link LayoutBar} in the scope stick. A change
	 * measures the bars again, because a bar that starts or stops to stick
	 * keeps its size, and no resize tells the scope about it. @defaultValue false
	 */
	stickyBars?: boolean
	children?: ReactNode
}

/**
 * The scope of the sticky bars of a layout. It is a client part of a static
 * layout, and it renders no element. Each {@link LayoutBar} in it joins its
 * bars.
 *
 * @remarks
 * The top `scroll-padding` of the scroller of the bars is the height that the
 * bars which stick cover ({@link useLayoutBars}). The scroller is the page, or
 * the nearest box around the layout that scrolls, such as the frame of a demo.
 * A scroll into view, a jump to an anchor, and the flight of a `Lightbox` photo
 * then keep clear of the bars.
 *
 * @internal
 */
export function LayoutBarsScope({ stickyBars = false, children }: LayoutBarsScopeProps) {
	const { bar, measure } = useLayoutBars()

	// The mount needs no measure, as the bars measure as they attach.
	const measuredStickyRef = useRef(stickyBars)

	useLayoutEffect(() => {
		if (measuredStickyRef.current === stickyBars) return

		measuredStickyRef.current = stickyBars

		measure()
	}, [measure, stickyBars])

	return <LayoutBarsContext value={bar}>{children}</LayoutBarsContext>
}

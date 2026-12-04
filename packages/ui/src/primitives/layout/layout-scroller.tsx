'use client'

import { useComposedRefs } from 'motion/react'
import { type ComponentProps, createElement, useLayoutEffect, useRef } from 'react'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { Landmark } from '../landmark/landmark'
import { LayoutBarsContext } from './context'
import { useLayoutBars } from './use-layout-bars'

/** Props for {@link LayoutScroller}: the attributes of its element. `ref` reaches the element. @internal */
export type LayoutScrollerProps = ComponentProps<'main'> & {
	/**
	 * The element: `main` for a box that is the main landmark, or `div` for a
	 * box that holds the main landmark. @defaultValue 'main'
	 */
	as?: 'main' | 'div'
	/**
	 * Whether the layout lets a {@link LayoutBar} in the box stick. A change
	 * measures the bars again, because a bar that starts or stops to stick
	 * keeps its size, and no resize tells the box about it. @defaultValue false
	 */
	stickyBars?: boolean
}

/**
 * The box of a layout that scrolls. It is a client part of a static layout:
 * the layout renders it, and gives it the slot, the classes, and the
 * children.
 *
 * @remarks
 * While the box scrolls and holds no control, it is a tab stop
 * ({@link useScrollRegion}), so a keyboard can scroll content that has no
 * control in it. While it holds a control, the keyboard scrolls it from that
 * control, so the box adds no tab stop. A page shell thus shows no ring around
 * the whole box. As the main landmark inside the main landmark of another
 * layout, it renders a `<div>` ({@link Landmark}).
 *
 * The top `scroll-padding` of the box is the height that the bars which stick
 * cover ({@link useLayoutBars}). A scroll into view, a jump to an anchor, and
 * the flight of a `Lightbox` photo then keep clear of the bars.
 *
 * @internal
 */
export function LayoutScroller({
	as = 'main',
	stickyBars = false,
	ref,
	children,
	...props
}: LayoutScrollerProps) {
	const scrollRegionRef = useScrollRegion({ onlyWithoutControls: true })

	const { scroller, bar, measure } = useLayoutBars()

	const composedRef = useComposedRefs<HTMLElement>(scroller, scrollRegionRef, ref)

	// The mount needs no measure, as the refs measure as they attach.
	const measuredStickyRef = useRef(stickyBars)

	useLayoutEffect(() => {
		if (measuredStickyRef.current === stickyBars) return

		measuredStickyRef.current = stickyBars

		measure()
	}, [measure, stickyBars])

	const content = <LayoutBarsContext value={bar}>{children}</LayoutBarsContext>

	// JSX checks the `ref` of a `<div>` against the `ref` of `<main>`, so the
	// element comes from `createElement`.
	if (as === 'div') return createElement('div', { ...props, ref: composedRef }, content)

	return (
		<Landmark as="main" {...props} ref={composedRef}>
			{content}
		</Landmark>
	)
}

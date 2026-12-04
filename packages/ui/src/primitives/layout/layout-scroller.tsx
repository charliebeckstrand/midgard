'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { useScrollRegion } from '../../hooks/use-scroll-region'
import { Landmark } from '../landmark/landmark'

/** Props for {@link LayoutScroller}: the attributes of the landmark. `ref` reaches the element. @internal */
export type LayoutScrollerProps = ComponentProps<'main'>

/**
 * The box of a layout that scrolls, as the main landmark of the page. It is a
 * client part of a static layout: the layout renders it, and gives it the
 * slot, the classes, and the children.
 *
 * @remarks
 * While the box scrolls and holds no control, it is a tab stop
 * ({@link useScrollRegion}), so a keyboard can scroll content that has no
 * control in it. While it holds a control, the keyboard scrolls it from that
 * control, so the box adds no tab stop. A page shell thus shows no ring around
 * the whole box. Inside the main landmark of another layout, it renders a
 * `<div>` ({@link Landmark}).
 *
 * @internal
 */
export function LayoutScroller({ ref, ...props }: LayoutScrollerProps) {
	const scrollRegionRef = useScrollRegion({ onlyWithoutControls: true })

	const composedRef = useComposedRefs<HTMLElement>(scrollRegionRef, ref)

	return <Landmark as="main" {...props} ref={composedRef} />
}

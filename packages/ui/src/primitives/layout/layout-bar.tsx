'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { use } from 'react'
import type { MessageDescriptor } from '../intl/types'
import { Landmark } from '../landmark/landmark'
import { LayoutBarsContext } from './context'

/** Props for {@link LayoutBar}: the attributes of the element. `ref` reaches the element. @internal */
export type LayoutBarProps = ComponentProps<'header'> & {
	/**
	 * The name of the bar as a region of the page. With a name, the bar is a
	 * named `<section>` ({@link Landmark}). Without one, it is a `<header>`.
	 */
	region?: MessageDescriptor
}

/**
 * A bar of a static layout that can stick to the top of its scroller: a
 * `<header>`, or a region. In a {@link LayoutBarsScope}, it joins the sticky
 * bars of the page, so the scroller keeps a scroll into view clear of
 * the bar while it sticks. CSS decides whether it sticks. Outside a scope, it
 * is a plain element.
 *
 * @internal
 */
export function LayoutBar({ region, ref, ...props }: LayoutBarProps) {
	const bar = use(LayoutBarsContext)

	const composedRef = useComposedRefs<HTMLElement>(bar ?? undefined, ref)

	if (region) return <Landmark as="section" label={region} {...props} ref={composedRef} />

	return <header {...props} ref={composedRef} />
}

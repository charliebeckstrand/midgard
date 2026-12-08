'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { use } from 'react'
import { LayoutBarsContext } from './context'

/** Props for {@link LayoutBar}: the attributes of the `<header>`. `ref` reaches the element. @internal */
export type LayoutBarProps = ComponentProps<'header'>

/**
 * A bar of a static layout that can stick to the top of the nearest
 * {@link LayoutScroller}: a `<header>`. It joins the sticky bars of that
 * scroller, so the scroller keeps a scroll into view clear of the bar while it
 * sticks. CSS decides whether it sticks. Outside a scroller, it is a plain
 * `<header>`.
 *
 * @internal
 */
export function LayoutBar({ ref, ...props }: LayoutBarProps) {
	const bar = use(LayoutBarsContext)

	const composedRef = useComposedRefs<HTMLElement>(bar ?? undefined, ref)

	return <header {...props} ref={composedRef} />
}

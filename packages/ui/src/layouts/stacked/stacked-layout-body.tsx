'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { Landmark } from '../../primitives/landmark/landmark'
import { k } from '../../recipes/kata/stacked-layout'
import { useLayoutScrollStop } from '../use-layout-scroll-stop'

/** Props for {@link StackedLayoutBody} (`<main>` attributes); `ref` reaches the scrolling element. */
export type StackedLayoutBodyProps = ComponentProps<'main'>

/**
 * Flexible, vertically scrolling main slot for {@link StackedLayout}
 * (`data-slot="body"`). Takes the remaining height between header and footer.
 * It scrolls only when a parent bounds the height of {@link StackedLayout}.
 * It is the containing block of each positioned element in it, so the scroll
 * clips them and they do not make the page taller. In print, it does not
 * scroll, so it prints whole. Inside the main slot of
 * another layout, it renders a `<div>`, so the page keeps one main landmark.
 *
 * @remarks Client component. Inside the main slot of another layout, the body
 * is a Tab stop while it scrolls, so a keyboard can scroll content that has no
 * control in it. As the shell of the page, it takes the place of the document,
 * so it is not a Tab stop ({@link useLayoutScrollStop}). It keeps its main
 * landmark and takes no name of its own.
 */
export function StackedLayoutBody({ className, ref, ...props }: StackedLayoutBodyProps) {
	const scrollStopRef = useLayoutScrollStop()

	const composedRef = useComposedRefs<HTMLElement>(scrollStopRef, ref)

	return (
		<Landmark
			as="main"
			data-slot="body"
			{...props}
			ref={composedRef}
			className={cn(k().body, className)}
		/>
	)
}

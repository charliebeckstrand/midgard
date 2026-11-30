'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { Landmark } from '../../primitives/landmark/landmark'
import { k } from '../../recipes/kata/stacked-layout'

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
 * @remarks Client component. While the body scrolls, it takes the place of
 * the document, so it is not a tab stop. The arrow keys scroll it from each
 * control in it. It keeps its main landmark and takes no name of its own.
 */
export function StackedLayoutBody({ className, ...props }: StackedLayoutBodyProps) {
	return <Landmark as="main" data-slot="body" {...props} className={cn(k().body, className)} />
}

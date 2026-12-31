'use client'

import type { ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { Control } from 'ui/control'
import { cn } from 'ui/core'
import { Flex } from 'ui/structure/flex'

/**
 * The bar of the search under a header: the header of an election, or the
 * header of the Drawer. It holds one field with no box of its own, and it has
 * the same height for each field, so the content under it stays in place when
 * the field changes. The place of the bar gives its borders, and it insets the
 * field with an element in the bar, not around it.
 *
 * The bar draws the focus ring of its field, from edge to edge. The ring has
 * square corners and is inside the bar, so an edge of the page or of the Drawer
 * does not clip it.
 *
 * A pick can change the field, such as a pick that shows another page. The
 * field that had the focus then goes away, and the bar takes the focus, so a
 * reader with a keyboard keeps the place (WCAG 2.4.3).
 */
export function SearchBar({ children }: { children: ReactNode }) {
	const bar = useRef<HTMLDivElement>(null)

	// React sends no blur for a field that it removes, so the mark stays then.
	const focused = useRef(false)

	useLayoutEffect(() => {
		const { current } = bar

		if (focused.current && current?.ownerDocument.activeElement === current?.ownerDocument.body) {
			current?.focus()
		}
	})

	return (
		<Flex
			ref={bar}
			role="search"
			tabIndex={-1}
			align="center"
			className={cn(
				'h-12',
				FOCUS_RING,
				'rounded-none focus-visible:-outline-offset-2',
				'has-focus-visible:-outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-focus-600 has-focus-visible:focus-hue dark:has-focus-visible:outline-focus-500',
			)}
			onFocus={() => {
				focused.current = true
			}}
			onBlur={() => {
				focused.current = false
			}}
		>
			{children}
		</Flex>
	)
}

/** Props for {@link SearchBarField}. */
export type SearchBarFieldProps = {
	/** One control, such as a SearchInput. */
	children: ReactNode
}

/**
 * One field of a {@link SearchBar}, as tall as the bar. The control draws no
 * frame (`bare`), so the bar draws its focus ring.
 */
export function SearchBarField({ children }: SearchBarFieldProps) {
	return (
		<div className="h-full has-disabled:opacity-50">
			<Control variant="bare" className="h-full">
				{children}
			</Control>
		</div>
	)
}

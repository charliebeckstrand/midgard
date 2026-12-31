'use client'

import type { ReactNode } from 'react'
import { useLayoutEffect, useRef } from 'react'
import { FOCUS_RING } from 'shared/focus-ring'
import { Control } from 'ui/control'
import { cn } from 'ui/core'
import { Flex } from 'ui/structure/flex'

/**
 * The bar of the search under a header: the header of an election, or the
 * header of the Drawer. It is one row of fields with no box of their own, and it
 * has the same height for each content, so the content under it stays in place
 * when the fields change. The place of the bar gives its borders.
 *
 * A pick can change the fields, such as a pick that shows another page. The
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
			gap="md"
			className={cn('h-12', FOCUS_RING, 'focus-visible:-outline-offset-2')}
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
	/** The width of the field. A field with no class takes the free width. */
	className?: string
	/** One control, such as a Select or a SearchInput. */
	children: ReactNode
}

/**
 * One field of a {@link SearchBar}. The control draws no frame (`bare`), so the
 * field draws its focus ring, inside the bar. The padding at each side gives the
 * ring its room, and the margin takes it back, so the text stays in line with
 * the header.
 */
export function SearchBarField({ className = 'min-w-0 flex-1', children }: SearchBarFieldProps) {
	return (
		<div
			className={cn(
				'-mx-2 h-full rounded-sm px-2 has-disabled:opacity-50 has-focus-visible:-outline-offset-2 has-focus-visible:outline-2 has-focus-visible:outline-focus-600 has-focus-visible:focus-hue dark:has-focus-visible:outline-focus-500',
				className,
			)}
		>
			<Control variant="bare" className="h-full">
				{children}
			</Control>
		</div>
	)
}

'use client'

import type { ComponentProps } from 'react'
import { cn } from '../../core/cn'
import { MarkScope } from '../../primitives/mark'
import { k } from '../../recipes/kata/nav'
import type { Orientation } from '../../types/orientation'
import { useNavBar } from './context'

/** Props for {@link NavList}: an optional `orientation` plus native `<ul>` attributes. */
export type NavListProps = ComponentProps<'ul'> & {
	/**
	 * Layout axis for the items.
	 * @defaultValue `'vertical'`, or `'horizontal'` inside a {@link NavBar}.
	 */
	orientation?: Orientation
}

/**
 * `<ul>` of navigation links; scopes the `Mark` of the current
 * item, so it travels between siblings. Each link is individually
 * Tab-focusable (a link list, not a roving menubar) with the current one marked
 * `aria-current`.
 */
export function NavList({ orientation, className, children, ...props }: NavListProps) {
	const inNavBar = useNavBar()

	const resolvedOrientation = orientation ?? (inNavBar ? 'horizontal' : 'vertical')

	// A `<ul>` of links inside the enclosing `<nav>` landmark. Each link is
	// individually Tab-focusable with the current one marked
	// `aria-current`: a link list, not a roving-tabindex menubar. The
	// list element preserves count/position semantics; Tailwind preflight
	// zeroes its default margin/padding/marker.
	return (
		<MarkScope>
			<ul
				data-slot="nav-list"
				data-orientation={resolvedOrientation}
				className={cn(k({ orientation: resolvedOrientation }).base, className)}
				{...props}
			>
				{children}
			</ul>
		</MarkScope>
	)
}

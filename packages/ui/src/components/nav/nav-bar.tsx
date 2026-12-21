'use client'

import type { ComponentProps } from 'react'
import { useMemo } from 'react'
import { cn } from '../../core/cn'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { MarkScope } from '../../primitives/mark'
import type { NavBarVariants } from '../../recipes/kata/nav'
import { k } from '../../recipes/kata/nav'
import { NavBarContext } from './context'

const messages = defineMessages({
	label: {
		id: 'ui.navBar.label',
		defaultMessage: 'Main',
		description:
			'The name of the main navigation landmark of a page, which a screen reader speaks with its role, as in "Main navigation".',
	},
})

/** Props for {@link NavBar}: recipe `variant` plus native `<nav>` attributes. */
export type NavBarProps = NavBarVariants &
	Omit<ComponentProps<'nav'>, 'aria-label'> & {
		/**
		 * The accessible name of the landmark. Give each navigation landmark its
		 * own name when a page shows more than one.
		 * @defaultValue `'Main'`, in the language of the reader.
		 */
		'aria-label'?: string
		/**
		 * Whether the mark of the current item moves: it travels to the next
		 * current item, and dips on a press. Set `false` to paint it at its item
		 * with no motion. Each `NavList` in the bar takes this value, unless it
		 * sets its own. Under reduced motion, the mark fades to the next item and does not travel.
		 *
		 * @defaultValue true
		 */
		animate?: boolean
	}

/**
 * Horizontal top-level navigation landmark; scopes the `Mark` of the
 * current item, so it travels only between its own items. The items scroll in a row inside the frame. While
 * they overflow, the edge with more items behind it fades. The item that is
 * current at the mount is the initial scroll target of the row
 * (`scroll-initial-target`): where the browser supports it, the first layout
 * puts the item in view, so the server markup and the hydrated page agree. An
 * item that becomes current later scrolls into view.
 *
 * @remarks
 * A `NavItem` always sits inside a `NavList`, which opens a nearer scope of its
 * own. Thus this scope holds only a `Mark` that the app puts in the bar
 * outside a list.
 */
export function NavBar({
	variant = 'solid',
	'aria-label': ariaLabel,
	animate = true,
	className,
	children,
	...props
}: NavBarProps) {
	const intl = useIntl()

	const slots = k({ variant })

	const bar = useMemo(() => ({ animate }), [animate])

	return (
		<NavBarContext value={bar}>
			<MarkScope animate={animate}>
				<nav
					data-slot="nav-bar"
					aria-label={ariaLabel ?? intl.formatMessage(messages.label)}
					className={cn(slots.bar.base, className)}
					{...props}
				>
					<div data-slot="nav-bar-rail" className={slots.bar.rail}>
						{children}
					</div>
				</nav>
			</MarkScope>
		</NavBarContext>
	)
}

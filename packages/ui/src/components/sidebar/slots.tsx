'use client'

import { X } from 'lucide-react'
import type { ComponentProps } from 'react'
import { use } from 'react'
import { cn } from '../../core/cn'
import { keepFocusOnClosePress } from '../../primitives/focus/focus-press'
import { useIntl } from '../../primitives/intl/context'
import { defineMessages } from '../../primitives/intl/intl-messages'
import { OffcanvasContext } from '../../primitives/offcanvas/context'
import { k } from '../../recipes/kata/sidebar'
import { createSlot } from '../../utilities/create-slot'
import { IconButton } from '../icon-button'

const messages = defineMessages({
	closeNavigation: {
		id: 'ui.sidebar.closeNavigation',
		defaultMessage: 'Close navigation',
		description:
			'The name of the button that closes the navigation panel over the page: the drawer of a narrow page, or the sheet that a button opens on a wide page.',
	},
})

/** Props for {@link SidebarHeader} (`<div>` attributes). */
export type SidebarHeaderProps = ComponentProps<'div'>

/** Props for {@link SidebarBody} (`<div>` attributes). */
export type SidebarBodyProps = ComponentProps<'div'>

/** Props for {@link SidebarFooter} (`<div>` attributes). */
export type SidebarFooterProps = ComponentProps<'div'>

/**
 * Top region of a `Sidebar` for brand or affordances. Inside an offcanvas,
 * such as the drawer of a `SidebarLayout`, it adds a close button that closes
 * the offcanvas. The button is named "Close navigation", in the language of the reader.
 */
export function SidebarHeader({ className, children, ...props }: SidebarHeaderProps) {
	const offcanvas = use(OffcanvasContext)

	const intl = useIntl()

	return (
		<div data-slot="sidebar-header" className={cn(k().header, className)} {...props}>
			{children}
			{offcanvas && (
				<IconButton
					// A close writes no field, so a locked scope, such as a submitting
					// form, leaves it live.
					lockable={false}
					aria-label={intl.formatMessage(messages.closeNavigation)}
					className="ms-auto"
					icon={X}
					onClick={offcanvas.close}
					onMouseDown={keepFocusOnClosePress}
				/>
			)}
		</div>
	)
}

/**
 * Main region of a `Sidebar` holding its sections and lists. It scrolls on the
 * vertical axis only, and clips the horizontal axis, as the sidebar does.
 */
export const SidebarBody = createSlot('div', 'sidebar-body', k().body)

/** Bottom region of a `Sidebar`, pinned below the body for footer content. */
export const SidebarFooter = createSlot('div', 'sidebar-footer', k().footer)

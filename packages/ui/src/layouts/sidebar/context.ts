'use client'

import type { RefObject } from 'react'
import { use } from 'react'
import { createContext } from '../../core/create-context'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import type { Responsive } from '../../utilities/responsive'

/** The state of a `SidebarLayoutScope`, which the client parts of the layout read. @internal */
export type SidebarLayoutScopeContextValue = {
	/** The layout at each breakpoint, with the `initial` value filled. */
	layout: Responsive<OffcanvasLayout>
	/** Whether the inline panel shows while the layout is inline. */
	locked: boolean
	/** Whether the floating sheet is open. */
	floatingOpen: boolean
	/** Opens or closes the floating sheet. */
	setFloatingOpen: (open: boolean) => void
	/** The value that the copies of the sidebar share. */
	shared: { value: string | null | undefined; setValue: (value: string | null) => void }
	/** The id of the main landmark, which the skip link names. */
	mainId: string
	/** The main landmark, the target of the skip link. */
	mainRef: RefObject<HTMLElement | null>
	/** The inline panel, which takes the focus of the drawer when the layout becomes inline. */
	panelRef: RefObject<HTMLDivElement | null>
}

/**
 * The placement of the enclosing `SidebarLayout`: its layout at each
 * breakpoint, or `null` outside one. It changes only with the layout, so a
 * reader does not render again when the state of the layout changes.
 *
 * @internal
 */
export const [SidebarLayoutContext] = createContext<Responsive<OffcanvasLayout> | null>(
	'SidebarLayout',
	{ default: null },
)

/**
 * The state of the enclosing `SidebarLayoutScope`. A part of the layout
 * outside one throws.
 *
 * @internal
 */
export const [SidebarLayoutScopeContext, useSidebarLayoutScope] =
	createContext<SidebarLayoutScopeContextValue>('SidebarLayoutScope', {
		error: 'A part of a SidebarLayout must be rendered inside a SidebarLayout',
	})

/**
 * The `layout` of the enclosing `SidebarLayout`, or `null` outside one.
 * A part that shows only beside the inline panel, such as the Sidebar picker
 * of `AppearanceSettings`, resolves its classes from
 * it, so it shows at the same breakpoints as the panel.
 *
 * @internal
 */
export function useSidebarLayoutPlacement(): Responsive<OffcanvasLayout> | null {
	return use(SidebarLayoutContext)
}

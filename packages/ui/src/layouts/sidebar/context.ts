'use client'

import { type ReactNode, type RefObject, use } from 'react'
import { createContext } from '../../core/create-context'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import type { Responsive } from '../../utilities/responsive'

/** The state of a `SidebarLayoutScope`, which the client parts of the layout read. @internal */
export type SidebarLayoutScopeValue = {
	/** The `actions` of the layout, which the header shows in the inline layout. */
	actions?: ReactNode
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
	/** The inline panel of the sidebar. */
	panelRef: RefObject<HTMLDivElement | null>
}

export const [SidebarLayoutContext] = createContext<SidebarLayoutScopeValue | null>(
	'SidebarLayout',
	{ default: null },
)

/**
 * The state of the enclosing `SidebarLayoutScope`. A part of the layout
 * outside one throws.
 *
 * @internal
 */
export function useSidebarLayoutScope(): SidebarLayoutScopeValue {
	const scope = use(SidebarLayoutContext)

	if (!scope) throw new Error('A part of a SidebarLayout must be rendered inside a SidebarLayout')

	return scope
}

/**
 * The `layout` of the enclosing `SidebarLayout`, or `null` outside one.
 * A part that shows only beside the inline panel, such as the Sidebar picker
 * of `AppearanceSettings`, resolves its classes from
 * it, so it shows at the same breakpoints as the panel.
 *
 * @internal
 */
export function useSidebarLayoutPlacement(): Responsive<OffcanvasLayout> | null {
	return use(SidebarLayoutContext)?.layout ?? null
}

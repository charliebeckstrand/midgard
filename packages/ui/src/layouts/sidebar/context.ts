'use client'

import { type ReactNode, use } from 'react'
import { createContext } from '../../core/create-context'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import type { Responsive } from '../../utilities/responsive'
import type { StickyBars } from './use-sticky-bars'

export const [SidebarLayoutContext] = createContext<{
	actions?: ReactNode
	bar?: StickyBars['bar']
	layout: Responsive<OffcanvasLayout>
	stickyHeader: boolean
} | null>('SidebarLayout', {
	default: null,
})

/**
 * The `layout` of the enclosing {@link SidebarLayout}, or `null` outside one.
 * A part that shows only beside the inline panel, such as the Sidebar picker
 * of `AppearanceSettings`, resolves its classes from
 * it, so it shows at the same breakpoints as the panel.
 *
 * @internal
 */
export function useSidebarLayoutPlacement(): Responsive<OffcanvasLayout> | null {
	return use(SidebarLayoutContext)?.layout ?? null
}

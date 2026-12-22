'use client'

import type { ReactNode } from 'react'
import { useRef } from 'react'
import { useFocusHide } from '../../primitives/focus/use-focus-hide'
import { useLayoutOffcanvas } from '../../primitives/layout/context'
import { LayoutOffcanvasHold } from '../../primitives/layout/layout-offcanvas'
import { Stack } from '../../structure/stack'

/** Props for {@link DashboardLayoutRail}. @internal */
export type DashboardLayoutRailProps = {
	/** The classes that show the rail in the inline layout only. */
	className: string
	/** The filters. */
	children: ReactNode
}

/**
 * The inline copy of the filters of `DashboardLayout`. In the drawer layout, CSS
 * hides it, and its content rests in a hidden `Activity`. A focus in it then
 * goes to the button of the drawer.
 *
 * @internal
 */
export function DashboardLayoutRail({ className, children }: DashboardLayoutRailProps) {
	const railRef = useRef<HTMLDivElement>(null)

	useFocusHide(railRef, useLayoutOffcanvas().inline)

	return (
		<Stack ref={railRef} className={className}>
			<LayoutOffcanvasHold name="dashboard-layout-filters">{children}</LayoutOffcanvasHold>
		</Stack>
	)
}

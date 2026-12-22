'use client'

import { useResponsiveValue } from '../../hooks/use-responsive-value'
import { useLayoutOffcanvas } from './context'

/**
 * Whether the nearest `LayoutOffcanvas` is inline at the viewport. The server
 * reads the layout at the widest breakpoint, so a part that shows in one layout
 * only takes its display from the CSS.
 *
 * @internal
 */
export function useLayoutInline(): boolean {
	return useResponsiveValue(useLayoutOffcanvas(), 'drawer') === 'inline'
}

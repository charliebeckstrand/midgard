'use client'

import { createContext } from '../../core/create-context'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import type { Responsive } from '../../utilities/responsive'
import type { LayoutBars } from './use-layout-bars'

/** The state of a `LayoutOffcanvas`, which its parts read. @internal */
export type LayoutOffcanvasContextValue = {
	/** Whether the drawer is open. It is false while the layout is inline. */
	open: boolean
	/** Opens or closes the drawer. */
	setOpen: (open: boolean) => void
	/** Closes the drawer. */
	close: () => void
	/** Whether the layout at the viewport is inline. */
	inline: boolean
	/** The layout at each breakpoint, with the `initial` value filled. */
	layout: Responsive<OffcanvasLayout>
}

/**
 * The state of the nearest `LayoutOffcanvas`. A reader outside one throws, so
 * a part that the layout puts outside its offcanvas root fails at once.
 *
 * @internal
 */
export const [LayoutOffcanvasContext, useLayoutOffcanvas] =
	createContext<LayoutOffcanvasContextValue>('LayoutOffcanvas', {
		error: 'A part of a layout offcanvas must be rendered inside a LayoutOffcanvas',
	})

/**
 * The ref of a sticky bar of the nearest `LayoutBarsScope`, or `null` outside
 * one. A `LayoutBar` joins the bars of the scope with it.
 *
 * @internal
 */
export const [LayoutBarsContext] = createContext<LayoutBars['bar'] | null>('LayoutBars', {
	default: null,
})

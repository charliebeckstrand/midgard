'use client'

import { createContext } from '../../core/create-context'
import type { OffcanvasLayout } from '../../utilities/offcanvas-layout'
import type { Responsive } from '../../utilities/responsive'
import type { LayoutBars } from './layout-bars'

/**
 * The layout of the nearest `LayoutOffcanvas` at each breakpoint, with the
 * `initial` value filled. A reader outside one throws, so a part that the
 * layout puts outside its offcanvas root fails at once.
 *
 * @remarks
 * The context holds only what each viewport shares. The content of the page is
 * under it, and React hydrates each Suspense boundary that still waits when a
 * context above it changes. A part thus reads the layout at the viewport with
 * `useLayoutInline`, and `LayoutOffcanvasDrawer` holds the open state.
 *
 * @internal
 */
export const [LayoutOffcanvasContext, useLayoutOffcanvas] = createContext<
	Responsive<OffcanvasLayout>
>('LayoutOffcanvas', {
	error: 'A part of a layout offcanvas must be rendered inside a LayoutOffcanvas',
})

/**
 * The ref of a sticky bar in a `LayoutBarsScope`, or `null` outside one. A
 * `LayoutBar` joins the sticky bars of the page with it.
 *
 * @internal
 */
export const [LayoutBarsContext] = createContext<LayoutBars['bar'] | null>('LayoutBars', {
	default: null,
})

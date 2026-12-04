'use client'

import { createContext } from '../../core/create-context'

/**
 * Whether the offcanvas panel of a layout shows inline at the viewport, from
 * the nearest {@link LayoutOffcanvas}. `false` outside one.
 *
 * @internal
 */
export const [LayoutOffcanvasContext, useLayoutOffcanvas] = createContext<boolean>(
	'LayoutOffcanvas',
	{ default: false },
)

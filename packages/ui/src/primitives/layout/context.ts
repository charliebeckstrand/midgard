'use client'

import { createContext } from '../../core/create-context'

/**
 * Whether the offcanvas panel of a layout shows inline at the viewport, from
 * the nearest `LayoutOffcanvas`. A reader outside one throws, so a hold that
 * sits outside its root does not hide its panel with no error.
 *
 * @internal
 */
export const [LayoutOffcanvasContext, useLayoutOffcanvas] = createContext<boolean>(
	'LayoutOffcanvas',
	{ error: 'A LayoutOffcanvasHold must be rendered inside a LayoutOffcanvas' },
)

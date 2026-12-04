'use client'

import { createContext } from '../../core/create-context'

/**
 * The {@link NavBar} that encloses its descendants, or `undefined` outside one.
 * `useNavBar` reads it, so a {@link NavList} defaults to the horizontal
 * orientation and to the `animate` of the bar. Cross-component within `ui`
 * (CONVENTIONS §3.5), not part of the public surface.
 *
 * @internal
 */
export const [NavBarContext, useNavBar] = createContext<{ animate: boolean } | undefined>(
	'NavBar',
	{ default: undefined },
)

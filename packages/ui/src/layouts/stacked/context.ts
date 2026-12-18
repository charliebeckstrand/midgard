'use client'

import { createContext } from '../../core/create-context'

/**
 * The id of the main landmark of the enclosing `StackedLayoutScope`, which the
 * skip link names. A part of the layout outside one throws.
 *
 * @internal
 */
export const [StackedLayoutScopeContext, useStackedLayoutScope] = createContext<string>(
	'StackedLayoutScope',
	{ error: 'A part of a StackedLayout must be rendered inside a StackedLayout' },
)

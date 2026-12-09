'use client'

import type { ReactNode } from 'react'
import { useMemo } from 'react'
import { createContext } from '../../core/create-context'
import { usePortalScope } from '../portal/context'

/** A box that can take the height of its content, and the portal scope that holds it (`usePortalScope`). */
type ContentHeightBox = { scope: string | null }

const contentHeight = createContext<ContentHeightBox | null>('ContentHeight', { default: null })

const ContentHeightContext = contentHeight[0]

/** Props for {@link ContentHeightProvider}. */
export type ContentHeightProviderProps = {
	/** Whether the box can take the height of its content. `false` keeps its size, as a box of fixed height does. */
	value: boolean
	children: ReactNode
}

/**
 * Marks the enclosing box as a box that can take the height of its content,
 * such as a dashboard tile that its `mount` does not hold back, while `value`
 * is `true`. A widget claims the height
 * with `useContentHeightClaim`.
 *
 * @remarks
 * React context crosses a portal, but the box ends at one. A dialog or a
 * popover that the box opens is another surface, so a widget in it claims
 * nothing.
 */
export function ContentHeightProvider({ value, children }: ContentHeightProviderProps) {
	const scope = usePortalScope()

	// The box keeps its identity across renders. A new value of a context makes
	// React hydrate each Suspense boundary under it that did not hydrate yet, all
	// at once, in one long task.
	const box = useMemo(() => (value ? { scope } : null), [value, scope])

	return <ContentHeightContext value={box}>{children}</ContentHeightContext>
}

/**
 * The box around the reader that can take the height of its content, or
 * `null` outside such a box.
 *
 * @internal `useContentHeightClaim` is the one reader.
 */
export const useContentHeightBox = contentHeight[1]

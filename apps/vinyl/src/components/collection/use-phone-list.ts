'use client'

import { useDeferredValue } from 'react'
import { useHydrated, useIdleLoad, useMediaQuery } from 'ui/hooks'

/** Loads the Grid, which is a large part of the code of the page. The wall does not need it. */
export const loadGrid = () => import('../record-grid')

/**
 * Whether the screen shows the list of a phone and not the Grid. The server and the first
 * hydration render do not know, and leave the choice to CSS.
 */
export function usePhoneList(): boolean | undefined {
	// Rotation can also request the lazy Grid. Keep the phone rows until it is ready.
	const hydrated = useHydrated()
	const narrow = useMediaQuery('(width < 40rem)')
	const phone = useDeferredValue(hydrated ? narrow : undefined)

	useIdleLoad(phone === false ? loadGrid : null)

	return phone
}

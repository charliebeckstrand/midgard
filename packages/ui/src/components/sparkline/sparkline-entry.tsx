'use client'

import type { ReactNode } from 'react'
import { useEntryWindow } from '../../hooks/use-entry-window'
import { useHydrated } from '../../hooks/use-hydrated'

/**
 * The group of the marks of an animated {@link Sparkline}, which holds their
 * entry window ({@link useEntryWindow}). A sparkline that the client mounts
 * opens the window, so its marks enter through CSS. A sparkline that the server
 * painted opens no window, so its marks rest, and they do not enter again after
 * hydration.
 * @internal
 */
export function SparklineEntry({ children }: { children: ReactNode }) {
	const { props } = useEntryWindow(useHydrated())

	return (
		<g data-slot="sparkline-marks" {...props}>
			{children}
		</g>
	)
}

'use client'

import type { RefObject } from 'react'
import { useA11yRoving } from '../../../../hooks/a11y/use-a11y-roving'
import type { Orientation } from '../../../../types/orientation'

/**
 * The toolbar props of a legend: one Tab stop named `label`, with the arrow
 * keys on `orientation` roving between the `itemSelector` controls, and Escape
 * that drops the focus. A legend that is not `interactive` takes none.
 *
 * @internal
 */
export function useLegendToolbar(
	ref: RefObject<HTMLElement | null>,
	{
		itemSelector,
		orientation,
		label,
		interactive,
	}: { itemSelector: string; orientation: Orientation; label: string; interactive: boolean },
) {
	const onKeyDown = useA11yRoving(ref, {
		itemSelector,
		orientation,
		manageTabIndex: true,
		escapeBlurs: true,
	})

	if (!interactive) return {}

	return {
		role: 'toolbar',
		'aria-label': label,
		'aria-orientation': orientation,
		onKeyDown,
	} as const
}

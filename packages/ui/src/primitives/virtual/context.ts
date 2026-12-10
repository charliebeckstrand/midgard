'use client'

import type { RefObject } from 'react'
import { useRef, useState } from 'react'
import { createContext } from '../../core/create-context'
import type { VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import { useStableEvent } from '../../hooks/use-stable-event'

/**
 * Whether the part is in a scroll region, such as the body of a dialog, a
 * sheet, or a drawer. A long list windows its rows over the scroller of the
 * region. The list reads the context in its first render, so a server render
 * windows the same rows as the hydration render. Each portal ends the region,
 * because a surface in a portal does not scroll with the region that opened
 * it.
 *
 * @internal
 */
export const [ScrollRegionContext, useInScrollRegion] = createContext<boolean>('ScrollRegion', {
	default: false,
})

/**
 * The registration point that a roving owner gives to a `VirtualOptions` below
 * it. `register` publishes a source, and the function that it returns removes
 * that source.
 *
 * @internal
 */
export type VirtualItemSourceRegistry = {
	register: (source: VirtualItemSource) => () => void
}

/**
 * Transport for `VirtualOptions` to publish its windowed item source up to an
 * ancestor's `useA11yRoving` call. The ancestor (the `PopoverPanel` of a
 * `Listbox`, `Combobox`, `CommandPalette`) owns the roving hook. It cannot
 * consume a context that its own descendant provides, so it gives a registry
 * down through this context instead (`useVirtualItemSourceRegistry`). `null`
 * outside such an ancestor: `VirtualOptions` then windows without a keyboard
 * source, and the roving stops at the edge of the window.
 *
 * @internal
 */
export const [VirtualItemSourceContext] = createContext<VirtualItemSourceRegistry | null>(
	'VirtualItemSource',
	{ default: null },
)

/**
 * The owner side of {@link VirtualItemSourceContext}. Gives the `registry` to
 * provide, and the `sourceRef` that `useA11yRoving` reads as its `itemSource`.
 *
 * Each registration sets `sourceRef` and then calls `onRegister` with the
 * source. A registration is the signal that the source changed by identity or
 * by count. `VirtualOptions` registers in a passive effect. An observer of the
 * listbox can report the new rows before that effect, and then reads the prior
 * source. `onRegister` sees the new one. The removal of a source sets
 * `sourceRef` to `null` while that source is current, and calls nothing.
 *
 * @param onRegister - Called after each registration, with the new source.
 * @internal
 */
export function useVirtualItemSourceRegistry(onRegister?: (source: VirtualItemSource) => void): {
	sourceRef: RefObject<VirtualItemSource | null>
	registry: VirtualItemSourceRegistry
} {
	const sourceRef = useRef<VirtualItemSource | null>(null)

	const notify = useStableEvent((source: VirtualItemSource) => onRegister?.(source))

	const [registry] = useState<VirtualItemSourceRegistry>(() => ({
		register: (source) => {
			sourceRef.current = source

			notify(source)

			return () => {
				if (sourceRef.current === source) sourceRef.current = null
			}
		},
	}))

	return { sourceRef, registry }
}

'use client'

import type { RefObject } from 'react'
import { useId, useRef, useState } from 'react'
import { createContext } from '../../core/create-context'
import type { VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import { useStableEvent } from '../../hooks/use-stable-event'
import { isScrollOverflow } from '../../utilities/scroll-overflow'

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
 * The scroller that a long list in a scroll region windows over: the nearest
 * ancestor of the list that scrolls on the block axis, up to the scroll
 * region. A box in the region that scrolls on its own, such as a box with a
 * maximum height, holds the list in place of the region. The list knows that
 * it is in a region from its first render ({@link ScrollRegionContext}), and
 * the region marks its scroller with `data-scroll-region`. The ref of the
 * region attaches after the layout effects of the list in a commit, so the
 * list finds the scroller in the DOM.
 *
 * @internal
 */
export function findRegionScroller(list: HTMLElement | null): HTMLElement | null {
	const region = list?.closest<HTMLElement>('[data-scroll-region]') ?? null

	for (let node = list?.parentElement ?? null; node && node !== region; node = node.parentElement) {
		if (isScrollOverflow(getComputedStyle(node).overflowY)) return node
	}

	return region
}

/**
 * The registration point that a roving owner gives to a `VirtualOptions` below
 * it. `register` publishes a source, and the function that it returns removes
 * that source. `idPrefix` starts the id of each option of each list below the
 * owner, so the owner reads the key of an item back from an id
 * ({@link optionRowKey}).
 *
 * @internal
 */
export type VirtualItemSourceRegistry = {
	register: (source: VirtualItemSource) => () => void
	idPrefix: string
}

/**
 * The id of the option of the item with `key` in one list: `prefix`, a colon,
 * and the encoded key. `prefix` is unique to the list, and it starts with the
 * `idPrefix` of the owner. The encoding holds no white space and no colon, so
 * the id names one element in `aria-activedescendant`, and
 * {@link optionRowKey} reads the key back.
 *
 * @internal
 */
export function optionRowId(prefix: string, key: string): string {
	return `${prefix}:${encodeURIComponent(key)}`
}

/**
 * The key of the item whose option has the id `id`, when {@link optionRowId}
 * made it below the owner with `idPrefix`, else `null`.
 *
 * @internal
 */
export function optionRowKey(idPrefix: string, id: string): string | null {
	return id.startsWith(idPrefix) ? decodeURIComponent(id.slice(id.lastIndexOf(':') + 1)) : null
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
 * `sourceRef` to `null` while that source is current, and calls nothing. The
 * registry also gives the id prefix of the options of the list.
 *
 * @param onRegister - Called after each registration, with the new source.
 * @param idPrefix - The id prefix, for an owner that reads the key of an item
 * back from an id ({@link optionRowKey}). Without it, the registry makes one.
 * @internal
 */
export function useVirtualItemSourceRegistry(
	onRegister?: (source: VirtualItemSource) => void,
	idPrefix?: string,
): {
	sourceRef: RefObject<VirtualItemSource | null>
	registry: VirtualItemSourceRegistry
} {
	const sourceRef = useRef<VirtualItemSource | null>(null)

	const notify = useStableEvent((source: VirtualItemSource) => onRegister?.(source))

	const ownPrefix = useId()

	const [registry] = useState<VirtualItemSourceRegistry>(() => ({
		idPrefix: idPrefix ?? ownPrefix,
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

/**
 * The id and the set position of the item of one row of `VirtualOptions`.
 * `setSize` is the count of the items, and `posInSet` the 1-based position of
 * the item. A windowed `role="listbox"` otherwise loses the "n of m" context
 * for a screen reader, because only the rendered rows are in the
 * accessibility tree.
 *
 * @internal
 */
export type OptionRowContextValue = { id: string; setSize: number; posInSet: number }

/**
 * Gives the option in a row of `VirtualOptions` its id and set position. The
 * roving owner points `aria-activedescendant` at the id, and finds the row by
 * it, before the row mounts, so the option takes this id over its own. `null`
 * outside such a row.
 *
 * @internal
 */
export const [OptionRowContext] = createContext<OptionRowContextValue | null>('OptionRow', {
	default: null,
})

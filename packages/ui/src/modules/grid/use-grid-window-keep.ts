'use client'

import type { RefObject } from 'react'
import { useSyncExternalStore } from 'react'
import type { VirtualFocusKeepOptions } from '../../primitives/virtual/use-virtual-focus-keep'
import { useVirtualFocusKeep } from '../../primitives/virtual/use-virtual-focus-keep'
import { useGridNavContext } from './context'

/**
 * The items that a windowed body keeps mounted out of view: the row of the
 * cursor and the row that holds focus (APG grid, WCAG 2.4.3 and 4.1.2). The
 * rule is `useVirtualFocusKeep`. The cursor is its active item, and it names
 * its row by the key that the body scrolls by (see `GridNavStore.activeKey`).
 *
 * @param bodyRef - The `<tbody>`. Each row carries its index in `data-index`.
 * @returns The indices to pass to `useVirtualWindow` as `keep`.
 * @internal
 */
export function useGridWindowKeep(
	bodyRef: RefObject<HTMLTableSectionElement | null>,
	items: Omit<VirtualFocusKeepOptions, 'activeKey'>,
): number[] {
	const nav = useGridNavContext()

	const activeKey = useSyncExternalStore(nav.subscribe, nav.activeKey, nav.activeKey)

	return useVirtualFocusKeep(bodyRef, { ...items, activeKey }).keep
}

'use client'

import type { RefObject } from 'react'
import { useEffect, useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'

/** The key by which a windowed list names one of its items. @internal */
export type VirtualItemKey = string | number

/** Options for {@link useVirtualFocusKeep}. @internal */
export type VirtualFocusKeepOptions = {
	/** The key of the item at an index of the list. */
	getItemKey: (index: number) => VirtualItemKey
	/** The index of the item with a key, or -1 for a key that is not in the list. */
	findIndex: (key: VirtualItemKey) => number
	/**
	 * The key of the item that the roving owner marks as active, such as the
	 * item that `aria-activedescendant` names, else `null`.
	 *
	 * @defaultValue null
	 */
	activeKey?: VirtualItemKey | null
}

/**
 * The index of the row of `list` that holds `target`, else `null`. A row is
 * the outermost element below `list` that carries the index of its item in
 * `data-index`. It can be a child of `list`, or sit in a group inside it. A
 * row of a nested list, or a control with a `data-index` of its own, is inside
 * a row of this list, so it is not a row of this list.
 *
 * @internal
 */
export function readRowIndex(target: EventTarget | null, list: Element): number | null {
	let index: string | null = null

	for (
		let node = target instanceof Element ? target : null;
		node && node !== list;
		node = node.parentElement
	) {
		index = node.getAttribute('data-index') ?? index
	}

	return index === null ? null : Number(index)
}

/**
 * The items that a windowed list keeps mounted out of view: the item whose row
 * holds the focus, and the active item (`activeKey`). The list passes `keep`
 * to `useVirtualWindow`. Each row is below `listRef`, and it carries the
 * index of its item in `data-index` (see {@link readRowIndex}).
 *
 * A scroll by the wheel or the scrollbar moves the window, and does not move
 * the focus or the active item. Without this rule, the window unmounts the
 * focused row, and the focus goes to the page (WCAG 2.4.3). The window also
 * unmounts the active row, and `aria-activedescendant` names an element that
 * is not in the document (WCAG 4.1.2).
 *
 * The list records the key of the focused item from its focus events. Thus the
 * item stays kept when the list changes around it. Focus that leaves the list
 * clears the key. A blur of the window keeps the key, because the focus comes
 * back to the same element. A row that the list removes, as at a filter, loses
 * the focus to the page. `useFocusKeep` owns that loss.
 *
 * @param listRef - The element that holds the rows (see {@link readRowIndex}).
 * @returns `keep`, the indices to keep, and `focusedIndex`, the index of the
 * focused item, else -1.
 * @internal
 */
export function useVirtualFocusKeep(
	listRef: RefObject<HTMLElement | null>,
	{ getItemKey, findIndex, activeKey = null }: VirtualFocusKeepOptions,
) {
	const [focusedKey, setFocusedKey] = useState<VirtualItemKey | null>(null)

	const readKey = useStableEvent((target: EventTarget | null, list: Element) => {
		const index = readRowIndex(target, list)

		return index === null ? null : getItemKey(index)
	})

	useEffect(() => {
		const list = listRef.current

		if (!list) return

		const onFocusIn = (event: FocusEvent) => setFocusedKey(readKey(event.target, list))

		const onFocusOut = (event: FocusEvent) => {
			const next = event.relatedTarget

			if (next instanceof Node && list.contains(next)) return

			if (next === null && !document.hasFocus()) return

			setFocusedKey(null)
		}

		list.addEventListener('focusin', onFocusIn)

		list.addEventListener('focusout', onFocusOut)

		return () => {
			list.removeEventListener('focusin', onFocusIn)

			list.removeEventListener('focusout', onFocusOut)
		}
	}, [listRef, readKey])

	const focusedIndex = focusedKey === null ? -1 : findIndex(focusedKey)

	const activeIndex = activeKey === null ? -1 : findIndex(activeKey)

	const keep = [focusedIndex, activeIndex].filter((index) => index >= 0)

	return { keep, focusedIndex }
}

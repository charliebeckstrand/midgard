'use client'

import type { RefObject } from 'react'
import { useEffect, useState, useSyncExternalStore } from 'react'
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
	/**
	 * Whether the list windows its items. A list that renders each item keeps
	 * none, and does not render on each move of the focus. The hook records the
	 * focus all the same, so the render that starts to window keeps the row
	 * that holds the focus.
	 *
	 * @defaultValue true
	 */
	enabled?: boolean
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
 * The key of the item whose row holds the focus, and the listeners of its
 * changes. @internal
 */
type FocusStore = {
	key: VirtualItemKey | null
	set: (key: VirtualItemKey | null) => void
	subscribe: (listener: () => void) => () => void
}

/** Creates the store of the focused key of one list. @internal */
function createFocusStore(): FocusStore {
	const listeners = new Set<() => void>()

	const store: FocusStore = {
		key: null,
		set: (key) => {
			if (store.key === key) return

			store.key = key

			for (const listener of listeners) listener()
		},
		subscribe: (listener) => {
			listeners.add(listener)

			return () => listeners.delete(listener)
		},
	}

	return store
}

/**
 * Returns the `findIndex` of a list of `count` items. It builds the index of
 * each key at its first call, so a list with no focused item and no active item
 * builds none. Where a key repeats, it gives the first index.
 *
 * @internal
 */
export function createKeyFinder(
	count: number,
	getItemKey: (index: number) => VirtualItemKey,
): (key: VirtualItemKey) => number {
	let index: Map<VirtualItemKey, number> | undefined

	return (key) => {
		if (!index) {
			index = new Map()

			for (let at = count - 1; at >= 0; at--) index.set(getItemKey(at), at)
		}

		return index.get(key) ?? -1
	}
}

/**
 * The items that a windowed list keeps mounted out of view: the item whose row
 * holds the focus, and the active item (`activeKey`). A list that
 * windows through `useVirtualWindow` passes `keep` to it. Each row is below `listRef`, and it carries the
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
	{ getItemKey, findIndex, activeKey = null, enabled = true }: VirtualFocusKeepOptions,
) {
	const [focus] = useState(createFocusStore)

	// A list that does not window reads no key, so a move of the focus does not
	// render it. The store records each move all the same, so the render that
	// starts to window keeps the row that holds the focus.
	const focusedKey = useSyncExternalStore(
		focus.subscribe,
		() => (enabled ? focus.key : null),
		() => null,
	)

	const readKey = useStableEvent((target: EventTarget | null, list: Element) => {
		const index = readRowIndex(target, list)

		return index === null ? null : getItemKey(index)
	})

	useEffect(() => {
		const list = listRef.current

		if (!list) return

		const onFocusIn = (event: FocusEvent) => focus.set(readKey(event.target, list))

		const onFocusOut = (event: FocusEvent) => {
			const next = event.relatedTarget

			if (next instanceof Node && list.contains(next)) return

			if (next === null && !document.hasFocus()) return

			focus.set(null)
		}

		list.addEventListener('focusin', onFocusIn)

		list.addEventListener('focusout', onFocusOut)

		return () => {
			list.removeEventListener('focusin', onFocusIn)

			list.removeEventListener('focusout', onFocusOut)
		}
	}, [focus, listRef, readKey])

	const focusedIndex = focusedKey === null ? -1 : findIndex(focusedKey)

	const activeIndex = activeKey === null || !enabled ? -1 : findIndex(activeKey)

	const keep = [focusedIndex, activeIndex].filter((index) => index >= 0)

	return { keep, focusedIndex }
}

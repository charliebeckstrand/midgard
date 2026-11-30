'use client'

import { type RefObject, useEffect, useMemo, useState } from 'react'
import { useStableEvent } from '../../hooks/use-stable-event'

/** The key by which `VirtualOptions` names one of its items. @internal */
type OptionKey = string | number

/** A kept item: its key, and the index where the list recorded it. @internal */
type KeptOption = { key: OptionKey; index: number }

/** The selector of the option that the roving owner marks as active. @internal */
const ACTIVE_OPTION = '[role="option"][data-active]'

/**
 * The row of the list that holds `target`: the ancestor whose parent is the
 * list. A row of a nested list is not a row of this list.
 * @internal
 */
function listRow(target: EventTarget | null, list: Element): Element | null {
	let node = target instanceof Element ? target : null

	while (node && node.parentElement !== list) node = node.parentElement

	return node
}

/** Whether two records name the same item at the same index. @internal */
function sameOption(a: KeptOption | null, b: KeptOption | null): boolean {
	return a === b || (a !== null && b !== null && a.key === b.key && a.index === b.index)
}

/** The index of the item with the key of `kept` in the list, or -1 when it left the list. @internal */
function findOption(
	{ key, index }: KeptOption,
	count: number,
	getItemKey: (index: number) => OptionKey,
): number {
	if (index < count && getItemKey(index) === key) return index

	for (let at = 0; at < count; at++) if (getItemKey(at) === key) return at

	return -1
}

/**
 * The items that `VirtualOptions` keeps mounted out of view: the option that
 * holds focus, and the option that the roving owner marks as active
 * (`data-active`, the option that `aria-activedescendant` names).
 *
 * A scroll by the wheel or the scrollbar moves the window and does not move
 * the focus or the highlight. Without this, the window unmounts the focused
 * option of a `Listbox`, and focus goes to the page (WCAG 2.4.3). It also
 * unmounts the active option of a `Combobox`, and `aria-activedescendant`
 * names an option that is not in the document (WCAG 4.1.2).
 *
 * Each option is recorded by its key, so it stays kept when the list changes
 * around it. The list records the key of the focused option from its focus
 * events. Focus that leaves the list clears that key. A blur of the window
 * keeps it, because focus comes back to the same element. The list records the
 * key of the active option each time a `data-active` marker changes in it.
 *
 * @param listRef - The element whose children are the rows. Each row carries
 * the index of its item in `data-index`.
 * @param count - The number of items.
 * @param getItemKey - The key of the item at an index.
 * @returns The indices to pass to `useVirtualWindow` as `keep`.
 * @internal
 */
export function useVirtualKeep(
	listRef: RefObject<HTMLElement | null>,
	count: number,
	getItemKey: (index: number) => OptionKey,
) {
	const [focused, setFocused] = useState<KeptOption | null>(null)

	const [active, setActive] = useState<KeptOption | null>(null)

	const record = useStableEvent((target: EventTarget | null): KeptOption | null => {
		const list = listRef.current

		const attribute = list ? listRow(target, list)?.getAttribute('data-index') : null

		if (attribute == null) return null

		const index = Number(attribute)

		return { key: getItemKey(index), index }
	})

	useEffect(() => {
		const list = listRef.current

		if (!list) return

		// The roving owner moves `data-active` from one option to the next, and it
		// marks a windowed-out target once that target mounts. Each move records
		// the new active option, and a cleared marker clears the record. A new
		// record of the same option keeps the state, so it renders nothing.
		const readActive = () => {
			const next = record(list.querySelector(ACTIVE_OPTION))

			setActive((prev) => (sameOption(prev, next) ? prev : next))
		}

		const onFocusIn = (event: FocusEvent) => {
			const next = record(event.target)

			setFocused((prev) => (sameOption(prev, next) ? prev : next))
		}

		const onFocusOut = (event: FocusEvent) => {
			const next = event.relatedTarget

			if (next instanceof Node && list.contains(next)) return

			if (next === null && !document.hasFocus()) return

			setFocused(null)
		}

		readActive()

		const observer = new MutationObserver(readActive)

		observer.observe(list, { attributes: true, attributeFilter: ['data-active'], subtree: true })

		list.addEventListener('focusin', onFocusIn)

		list.addEventListener('focusout', onFocusOut)

		return () => {
			observer.disconnect()

			list.removeEventListener('focusin', onFocusIn)

			list.removeEventListener('focusout', onFocusOut)
		}
	}, [listRef, record])

	// Each kept item resolves to its index in the list of this render. The index
	// where the list recorded it is the first guess, so a list that does not
	// change around it needs no search.
	const keep = useMemo(() => {
		const indexes: number[] = []

		for (const kept of [focused, active]) {
			const index = kept ? findOption(kept, count, getItemKey) : -1

			if (index >= 0) indexes.push(index)
		}

		return indexes
	}, [focused, active, count, getItemKey])

	return keep
}

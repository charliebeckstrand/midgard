'use client'

import type { RefObject } from 'react'
import { useRef } from 'react'
import type { VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import {
	queryItems,
	resolveVirtualItemIndex,
	setVirtualActive,
	setVirtualActiveIndexed,
	virtualTopMatchIndex,
} from '../../hooks/a11y/use-a11y-roving'
import { useVirtualHighlight } from '../../hooks/a11y/use-virtual-highlight'
import { OPTION_SELECTOR } from './combobox-constants'

/**
 * Puts the highlight on the current selection for an arrow-key open, so the
 * menu opens with the active value. A plain open leaves the highlight
 * empty, and so does an arrow-key open with nothing selected. Single mode
 * only: `multiple` carries no single selection.
 *
 * A registered `source` with no selected option in the document seats the first
 * option that `isDisabled` does not mark (`virtualTopMatchIndex`). A windowed
 * list always holds the selected option that `isSelected` names. Without the
 * prop, it holds a selected option only in view. The key is an explicit move, so
 * this does not seed the top match (`seedVirtualTopMatch`), which clears the
 * highlight on a device with no hover.
 *
 * @internal
 */
export function highlightSelection(
	node: HTMLElement,
	source: VirtualItemSource | null,
	multiple: boolean,
	inputRef: RefObject<HTMLInputElement | null>,
): void {
	const items = queryItems(node, OPTION_SELECTOR)

	const selectedIndex = multiple ? -1 : items.findIndex((item) => item.matches('[data-selected]'))

	if (source) {
		const index = resolveVirtualItemIndex(source, items[selectedIndex]?.id)

		setVirtualActiveIndexed(
			node,
			source,
			index === -1 ? virtualTopMatchIndex(source) : index,
			inputRef,
			{ ariaSelected: false },
		)

		return
	}

	setVirtualActive(items, selectedIndex, inputRef, { ariaSelected: false })
}

/**
 * The text of the development warning of {@link warnOnMixedSource}.
 *
 * @internal
 */
const MIXED_SOURCE_WARNING =
	'Combobox: an option is outside the `items` of the `ComboboxOptions` that registers the keyboard source. Arrow keys move through those items by index, so they do not reach the option. Put each option into the items, a create row too.'

/**
 * Warns in development when a registered `source` and an option outside its
 * items are in `node` together. The roving hook moves through the items of a
 * registered source by index, and does not query the DOM. Thus an arrow key or
 * type-ahead does not reach an option whose `id` is not a key of the source,
 * such as a create row after `ComboboxOptions`. That mix is not supported.
 *
 * It warns one time for each combobox: `warnedRef` holds the flag.
 *
 * @internal
 */
function warnOnMixedSource(
	node: HTMLElement | null,
	source: VirtualItemSource | null,
	warnedRef: RefObject<boolean>,
): void {
	if (process.env.NODE_ENV === 'production' || warnedRef.current || !source) return

	const options = queryItems(node, OPTION_SELECTOR)

	if (options.length === 0) return

	const keys = new Set(Array.from({ length: source.count }, (_, index) => source.getKey(index)))

	if (options.every((option) => keys.has(option.id))) return

	warnedRef.current = true

	console.warn(MIXED_SOURCE_WARNING)
}

/** Options for {@link useComboboxHighlight}. @internal */
type ComboboxHighlightOptions = {
	/** Whether the panel is open. */
	open: boolean
	/** Whether the combobox takes more than one value. */
	multiple: boolean
	/** The deferred query. A change seeds the highlight on the top match. */
	deferredQuery: string
	/** The input. Its `aria-activedescendant` points at the highlight. */
	inputRef: RefObject<HTMLInputElement | null>
	/** The options container, for the key handlers. */
	optionsRef: RefObject<HTMLDivElement | null>
	/**
	 * The options container as state. It attaches a commit after the open, so
	 * the effects key on it.
	 */
	optionsNode: HTMLDivElement | null
}

/**
 * The virtual highlight of a `Combobox` ({@link useVirtualHighlight}). The
 * options own `aria-selected` for the stored value, so the highlight writes only
 * `data-active` and the `aria-activedescendant` of the input. An arrow-key open
 * puts the highlight on the selection ({@link highlightSelection}).
 *
 * @internal
 */
export function useComboboxHighlight({
	open,
	multiple,
	deferredQuery,
	inputRef,
	optionsRef,
	optionsNode,
}: ComboboxHighlightOptions) {
	// Set when `warnOnMixedSource` warns, so that it warns one time.
	const mixedSourceWarnedRef = useRef(false)

	return useVirtualHighlight({
		open,
		query: deferredQuery,
		listRef: optionsRef,
		list: optionsNode,
		inputRef,
		itemSelector: OPTION_SELECTOR,
		manageAriaSelected: false,
		onAnchor: (node, source) => highlightSelection(node, source, multiple, inputRef),
		onSettle: (source) => {
			if (open) warnOnMixedSource(optionsNode, source, mixedSourceWarnedRef)
		},
	})
}

'use client'

import type { KeyboardEvent, RefObject } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import type { HighlightOrigin, VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import {
	clearVirtualActive,
	clearVirtualActiveIndexed,
	followVirtualHighlight,
	queryItems,
	runRovingKey,
	seedVirtualTopMatch,
	setVirtualActive,
	setVirtualActiveIndexed,
	useA11yRoving,
	virtualTopMatchIndex,
} from '../../hooks/a11y/use-a11y-roving'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useVirtualItemSourceRegistry } from '../../primitives/virtual/context'
import { OPTION_SELECTOR } from './combobox-constants'

/**
 * Seeds the virtual highlight to the top match via {@link seedVirtualTopMatch},
 * with this combobox's selector and `ariaSelected: false` (options own their
 * selection state) applied, for the highlight-anchoring effect of
 * {@link useComboboxHighlight}.
 *
 * @internal
 */
function seedTopMatch(
	node: HTMLElement | null,
	source: VirtualItemSource | null,
	activeIndexRef: RefObject<number>,
	inputRef: RefObject<HTMLInputElement | null>,
): void {
	seedVirtualTopMatch(node, OPTION_SELECTOR, source, activeIndexRef, inputRef, {
		ariaSelected: false,
	})
}

/**
 * Puts the highlight on the current selection for an arrow-key open, so the
 * menu opens with the active value. A plain open leaves the highlight
 * empty, and so does an arrow-key open with nothing selected. Single mode
 * only: `multiple` carries no single selection.
 *
 * A windowed selection cannot be found without the DOM, so a registered
 * `source` seats the first option that `isDisabled` does not mark
 * (`virtualTopMatchIndex`) instead of guessing. The key is an explicit
 * move, so this does not go through {@link seedTopMatch}, which clears the
 * highlight on a device with no hover.
 *
 * @internal
 */
export function highlightSelection(
	node: HTMLElement,
	source: VirtualItemSource | null,
	multiple: boolean,
	activeIndexRef: RefObject<number>,
	inputRef: RefObject<HTMLInputElement | null>,
): void {
	if (source) {
		setVirtualActiveIndexed(node, source, virtualTopMatchIndex(source), activeIndexRef, inputRef, {
			ariaSelected: false,
		})

		return
	}

	const items = queryItems(node, OPTION_SELECTOR)

	const selectedIndex = multiple ? -1 : items.findIndex((item) => item.matches('[data-selected]'))

	setVirtualActive(items, selectedIndex, inputRef, { ariaSelected: false })
}

/**
 * Moves the highlight with the options when the rows change under an unchanged
 * query, as when async data arrives. `originRef` decides the move:
 *
 * - An empty highlight stays empty. A change to the window of a source does
 *   not seed row 0 after a plain open.
 * - A seeded highlight follows the top match. The first row that mounts after
 *   a filter change that found no row takes it. A new top match that mounts
 *   above it also takes it.
 * - A moved highlight stays while its row exists. Without a source, the row
 *   exists while it is in the DOM. Under a registered `source`, a row
 *   out of the window is not in the DOM, and `setVirtualActiveIndexed` watches
 *   for it to mount. There the row exists while `activeIndexRef` is below the
 *   live `count` of the source. When the row goes, the top match takes a seed.
 *
 * @internal
 */
export function followOptions(
	node: HTMLElement,
	source: VirtualItemSource | null,
	activeIndexRef: RefObject<number>,
	inputRef: RefObject<HTMLInputElement | null>,
	originRef: RefObject<HighlightOrigin>,
): void {
	followVirtualHighlight(originRef, node, OPTION_SELECTOR, source, activeIndexRef, inputRef, {
		ariaSelected: false,
	})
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
	node: HTMLElement,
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
 * The virtual highlight of a `Combobox`. The hook is the one writer of
 * the highlight: the arrow keys move it, a filter change seeds it on the top
 * match, an arrow-key open puts it on the selection, and an option swap under
 * an unchanged query moves it with the options (`followOptions`). A close
 * clears it.
 *
 * @returns `virtualSources`, the registry that a `VirtualOptions` registers
 * its source in; `rovingKeyDown`, the key handler of the input; and
 * `anchorSelectionOnOpen`, which an arrow-key open calls before it opens the
 * panel.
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
	// Logical active index for the virtual source, since a windowed-out active
	// row has no DOM `data-active` marker to read it back off of.
	const activeIndexRef = useRef(-1)

	// Where the highlight came from. The observer of option swaps below reads it.
	const highlightOriginRef = useRef<HighlightOrigin>('empty')

	// Set when `warnOnMixedSource` warns, so that it warns one time.
	const mixedSourceWarnedRef = useRef(false)

	// The deferred query that the highlight of the open panel follows. The
	// anchoring effect below reads and writes it. A closed panel holds the empty
	// query, so a panel that opens on a query seeds, as a filter change in an
	// open panel does. Such a query is one typed while a controlled `open` held
	// the panel closed, or a controlled query that the owner filled in or kept
	// across a close.
	const lastQueryRef = useRef('')

	// A source that registers in the commit of a filter change registers before
	// the anchoring effect of that commit, which seeds the same source. Thus only
	// a registration under an unchanged query follows the options. The observer
	// of option swaps below can run before the registration, and then reads the
	// prior source.
	const onRegister = useStableEvent((source: VirtualItemSource) => {
		if (!open || !optionsNode || lastQueryRef.current !== deferredQuery) return

		followOptions(optionsNode, source, activeIndexRef, inputRef, highlightOriginRef)
	})

	// A `VirtualOptions` inside `children` registers its item source here. With
	// none, the roving below queries the DOM.
	const { sourceRef: virtualSourceRef, registry: virtualSources } =
		useVirtualItemSourceRegistry(onRegister)

	// Editable combobox (APG): DOM focus stays on the input; the highlight is
	// tracked virtually. Arrow keys move `data-active` and repoint the input's
	// `aria-activedescendant`. `aria-selected` is owned by each option (the
	// stored value), keeping the highlight as a pure focus cue.
	const handleKeyDown = useA11yRoving(optionsRef, {
		mode: 'virtual',
		itemSelector: OPTION_SELECTOR,
		paging: true,
		activeDescendantRef: inputRef,
		manageAriaSelected: false,
		itemSource: virtualSourceRef,
		activeIndexRef,
	})

	// A key that moves the highlight makes it the user's, so a new top match does
	// not take it.
	const rovingKeyDown = useCallback(
		(event: KeyboardEvent<HTMLInputElement>) => {
			runRovingKey(highlightOriginRef, inputRef.current, () => handleKeyDown(event))
		},
		[handleKeyDown, inputRef],
	)

	// Set when an arrow-key open must seat the highlight on the current
	// selection rather than leave it empty. The anchoring effect below reads it
	// when the options of the panel attach, after the open commits, and clears it.
	const anchorSelectedOnOpenRef = useRef(false)

	const anchorSelectionOnOpen = useCallback(() => {
		anchorSelectedOnOpenRef.current = true
	}, [])

	// Keeps the virtual highlight anchored to a real option: clears
	// `aria-activedescendant` while the menu is closed, on each filter change
	// seeds it through `seedTopMatch`, and on an arrow-key open puts it on the
	// selection through `highlightSelection`. An open on the empty query does
	// not seed; the first arrow key then picks the first option. Passes
	// `ariaSelected: false`; options own their selection state. Each path
	// records the origin of the highlight in `highlightOriginRef`.
	//
	// Under a registered `virtualSourceRef`, index math replaces the DOM query
	// (a windowed-out option isn't in the DOM to find), via
	// `setVirtualActiveIndexed`/`clearVirtualActiveIndexed`.
	//
	// The effect also gives the open options to `warnOnMixedSource`. It runs
	// after the effects of `children`, so a `VirtualOptions` that the same
	// commit changes has registered its new source.
	useEffect(() => {
		const source = virtualSourceRef.current

		if (!open) {
			if (source) clearVirtualActiveIndexed(optionsRef.current, activeIndexRef, inputRef)
			else clearVirtualActive(inputRef)

			lastQueryRef.current = ''

			anchorSelectedOnOpenRef.current = false

			highlightOriginRef.current = 'empty'

			return
		}

		// The panel is open, but its options are not attached yet. Keep the
		// arrow-key flag until they attach and this effect runs again.
		if (!optionsNode) return

		warnOnMixedSource(optionsNode, source, mixedSourceWarnedRef)

		const anchorSelected = anchorSelectedOnOpenRef.current

		anchorSelectedOnOpenRef.current = false

		if (anchorSelected) {
			lastQueryRef.current = deferredQuery

			highlightSelection(optionsNode, source, multiple, activeIndexRef, inputRef)

			highlightOriginRef.current = 'moved'

			return
		}

		// A plain open re-seeds only once the query actually changes.
		if (lastQueryRef.current === deferredQuery) return

		lastQueryRef.current = deferredQuery

		seedTopMatch(optionsNode, source, activeIndexRef, inputRef)

		highlightOriginRef.current = 'seeded'
	}, [open, optionsNode, deferredQuery, multiple, inputRef, optionsRef, virtualSourceRef])

	// Async option swaps for an unchanged query (e.g. address suggestions
	// resolving) unmount the highlighted option while `deferredQuery`, the key
	// of the effect above, never changes; `aria-activedescendant` dangles.
	// The swap can also originate below this root (a query-context consumer
	// re-rendering on its own async state), where no render of this component
	// observes it; a MutationObserver on the options wrapper does.
	//
	// The origin of the highlight decides the move (see `followOptions`).
	// An empty highlight stays empty, a seeded one follows the top match, and a
	// moved one stays while its row exists.
	useEffect(() => {
		if (!open) return

		const node = optionsNode

		if (!node) return

		const observer = new MutationObserver(() =>
			followOptions(node, virtualSourceRef.current, activeIndexRef, inputRef, highlightOriginRef),
		)

		observer.observe(node, { childList: true, subtree: true })

		return () => observer.disconnect()
	}, [open, optionsNode, inputRef, virtualSourceRef])

	return { virtualSources, rovingKeyDown, anchorSelectionOnOpen }
}

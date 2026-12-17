'use client'

import { useComposedRefs } from 'motion/react'
import type { KeyboardEvent, RefCallback } from 'react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { HighlightOrigin, VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import {
	clearVirtualActiveIndexed,
	followVirtualHighlight,
	runRovingKey,
	seedVirtualTopMatch,
	useA11yRoving,
} from '../../hooks/a11y/use-a11y-roving'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { useEmptyResults } from '../../hooks/use-empty-results'
import { useReportedChangeEvent } from '../../hooks/use-reported-change'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useDeferredQueryValue } from '../../primitives/query/use-query-value'
import { optionRowKey, useVirtualItemSourceRegistry } from '../../primitives/virtual/context'
import { isReservedTextboxKey } from '../combobox/use-combobox-input'

type CommandPaletteStateOptions = {
	open: boolean
	/** The controlled query, or `undefined` for a query that the palette holds. */
	query?: string
	onQueryChange?: (query: string) => void
	onActiveChange?: (optionKey: string | null) => void
}

const ITEM_SELECTOR = '[data-slot="command-palette-item"]:not([data-disabled])'

/**
 * Query, deferred query, and virtual-roving wiring for {@link CommandPalette}.
 * It returns the search value plus the refs and `onKeyDown` that drive
 * `aria-activedescendant` highlighting over options while focus stays on the
 * input. Resets a query that it holds on close, and keeps the highlight on the top result as
 * the filtered set changes, through `seedVirtualTopMatch`. A seeded highlight
 * also follows a change of the results under an unchanged query: the observer
 * of the listbox and the registration of a source tell of it. A highlight that
 * is empty by design on open stays empty. A highlight that an arrow key moved
 * stays while its row exists, and the top result takes it when the row goes.
 * `virtualSources` is the registry that a `VirtualOptions` inside `children`
 * registers its item source in, so the arrow keys reach items outside a
 * windowed list. Navigation is arrow-only:
 * roving `typeahead` stays off, since the search input owns printable keys.
 * `onActiveChange` reports the key of the highlighted option after each route that
 * moves it: an arrow key, a filter change, a change of the results, and the
 * close that clears it.
 * `empty` is true while the listbox holds no result. It drives the no-results
 * text and `aria-expanded`, and `attachList` attaches the listbox it reads.
 * An Enter that lands while the deferred query lags the input waits for the
 * results of the query, and then runs the highlighted row. A new keystroke,
 * Escape, a close, or a change of the query drops it.
 *
 * @internal
 * @see {@link useA11yRoving}
 */
export function useCommandPaletteState({
	open,
	query: queryProp,
	onQueryChange,
	onActiveChange,
}: CommandPaletteStateOptions) {
	const [heldQuery, setHeldQuery] = useState('')

	const controlled = useControlledLatch(queryProp)

	const query = controlled ? (queryProp ?? '') : heldQuery

	// An edit of the reader. A controlled palette holds no query, so it only reports.
	const setQuery = useStableEvent((next: string) => {
		if (!controlled) setHeldQuery(next)

		onQueryChange?.(next)
	})

	const deferredQuery = useDeferredQueryValue(query)

	// True while the deferred query lags the input. The listbox then holds the
	// results of an earlier query, and the highlight sits on one of them.
	const lagging = query !== deferredQuery

	// An Enter that landed while the deferred query lagged, and the query that it
	// landed on. It waits for the results of that query.
	const heldEnterRef = useRef<{ event: KeyboardEvent<HTMLInputElement>; query: string } | null>(
		null,
	)

	const listboxId = useId()

	const inputRef = useRef<HTMLInputElement>(null)

	const listRef = useRef<HTMLDivElement>(null)

	// The listbox mounts with the portal of the dialog, after the open commits.
	// The emptiness probe keys on this state, so that it reads the listbox when
	// it attaches. The ref serves the key handlers and the seed.
	const [listNode, setListNode] = useState<HTMLDivElement | null>(null)

	const attachList: RefCallback<HTMLDivElement> = useComposedRefs(listRef, setListNode)

	// Logical active index for the virtual source; see `Combobox` for why this
	// can't be read back off the DOM.
	const activeIndexRef = useRef(-1)

	/*
	 * The highlight's one readout, reported after each route that moves it.
	 *
	 * The roving hook writes `aria-activedescendant` on the input imperatively
	 * rather than through state, so there is no committed React value to watch.
	 * The attribute IS the state. It is read back rather than tracked in parallel,
	 * because the index and the DOM part company under a windowed list. The id of
	 * an item of `CommandPaletteItems` gives the key of the item back, and the id
	 * of another option is its key.
	 */
	const reportActive = useReportedChangeEvent<string | null>(null, onActiveChange)

	// The id prefix of the options of a `VirtualOptions` inside `children`.
	const optionIdPrefix = useId()

	const reportActiveFromDom = useStableEvent(() => {
		if (onActiveChange === undefined) return

		const id = inputRef.current?.getAttribute('aria-activedescendant') ?? null

		reportActive(id === null ? null : (optionRowKey(optionIdPrefix, id) ?? id))
	})

	// Where the highlight came from. It is empty on open, by design. A filter
	// change seeds it, and a key moves it. The close empties it for the next
	// open.
	const originRef = useRef<HighlightOrigin>('empty')

	// Seeds the top result again when the results change under an unchanged
	// query, as when data arrives after a filter ran. A seeded highlight follows
	// the results. A change that keeps the top result does not seed, so the list
	// does not scroll back to it. A highlight that a key moved stays while its
	// row exists, and the top result takes it when the row goes, as in Combobox.
	const followResults = useStableEvent((source: VirtualItemSource | null) => {
		if (!open) return

		const list = listRef.current

		if (followVirtualHighlight(originRef, list, ITEM_SELECTOR, source, activeIndexRef, inputRef)) {
			reportActiveFromDom()
		}
	})

	// The deferred query of the last seed. The seed effect below reads and writes
	// it.
	const lastDeferredRef = useRef(deferredQuery)

	// A source that registers in the commit of a filter change runs before the
	// seed effect of that commit, which seeds the same source. Thus only a
	// registration under an unchanged query follows the results.
	const onRegister = useStableEvent((source: VirtualItemSource) => {
		if (lastDeferredRef.current === deferredQuery) followResults(source)
	})

	// A `VirtualOptions` inside `children` registers its item source here. With
	// none, the roving below queries the DOM. Each registration is a change of
	// the source, by identity or by count.
	const { sourceRef: virtualSourceRef, registry: virtualSources } = useVirtualItemSourceRegistry(
		onRegister,
		optionIdPrefix,
	)

	// The observer of the listbox sees each change of the rows. That is the
	// signal for a palette with no registered source.
	const onListChange = useStableEvent(() => followResults(virtualSourceRef.current))

	const empty = useEmptyResults(listNode, onListChange)

	const rovingKeyDown = useA11yRoving(listRef, {
		mode: 'virtual',
		itemSelector: ITEM_SELECTOR,
		paging: true,
		activeDescendantRef: inputRef,
		itemSource: virtualSourceRef,
		activeIndexRef,
	})

	// The roving handler drives an `aria-activedescendant` highlight while focus
	// stays in the search textbox. Reserve the keys that belong to the textbox
	// itself, so they don't move the option highlight or run the active item:
	// Home/End move the caret, Shift+Arrow extends the selection, and an IME
	// composition takes Enter and the arrows (shared with Combobox).
	const onKeyDown = useCallback(
		(event: KeyboardEvent<HTMLInputElement>) => {
			// A new keystroke drops a held Enter, and so does Escape.
			heldEnterRef.current = null

			if (isReservedTextboxKey(event)) return

			// An Enter that lands before the results of the query render would run a
			// result of an earlier query. The palette takes the key and holds it until
			// the results catch up.
			if (event.key === 'Enter' && lagging) {
				event.preventDefault()

				heldEnterRef.current = { event, query }

				return
			}

			// A key that moves the highlight makes it the reader's, so a change of the
			// results leaves it.
			runRovingKey(originRef, inputRef.current, () => rovingKeyDown(event))

			reportActiveFromDom()
		},
		[lagging, query, rovingKeyDown, reportActiveFromDom],
	)

	// The listbox and the open state of the last seed effect, so that the effect
	// can tell an attach and an open.
	const lastListRef = useRef(listNode)

	const lastOpenRef = useRef(open)

	// On each filter change, moves the keyboard highlight to the top result so
	// `data-active` / `aria-selected` / `aria-activedescendant` point at a live
	// option (or are cleared when nothing matches). Skipped on the initial
	// value; the first arrow key on open picks the first item. A palette that
	// opens on a query, as a controlled query held across a close, seeds when
	// its listbox attaches, as the same query typed in does. A reopen during the
	// exit keeps the listbox, and the close cleared its highlight, so the open
	// seeds too. Under a
	// registered `virtualSourceRef`, index math replaces the DOM query (a
	// windowed-out item isn't in the DOM to find).
	useEffect(() => {
		const attached = listNode !== null && listNode !== lastListRef.current

		lastListRef.current = listNode

		const opened = open && !lastOpenRef.current

		lastOpenRef.current = open

		const changed = lastDeferredRef.current !== deferredQuery

		lastDeferredRef.current = deferredQuery

		// A closing palette resets its own highlight in the close effect below.
		// Don't re-seed on the close-time query→'' transition: the options are
		// still mounted through the exit animation, so seeding would write the
		// index back to 0 and reopen at the second item. `deferredQuery` lags
		// `query`, so this transition's effect can run while `open` is already
		// false; guard on it directly.
		if (!open) return

		// A listbox that the reader sees for the first time in this open.
		const shown = attached || (opened && listNode !== null)

		const arrived = shown && deferredQuery.trim() !== ''

		if (!changed && !arrived) return

		seedVirtualTopMatch(
			listRef.current,
			ITEM_SELECTOR,
			virtualSourceRef.current,
			activeIndexRef,
			inputRef,
		)

		originRef.current = 'seeded'

		reportActiveFromDom()
	}, [deferredQuery, listNode, open, reportActiveFromDom, virtualSourceRef])

	// Runs a held Enter when the deferred query catches up. The seed effect above
	// runs first in the same commit, so the Enter runs the highlighted row of the
	// new results. A caught-up list with no result has no highlighted row, so the
	// Enter runs nothing. A close drops the Enter, and so does a change of the
	// query that no keystroke made, such as a paste from the mouse.
	useEffect(() => {
		const held = heldEnterRef.current

		if (!held) return

		const live = open && held.query === query

		if (live && lagging) return

		heldEnterRef.current = null

		if (live) rovingKeyDown(held.event)
	}, [lagging, open, query, rovingKeyDown])

	// Resets the query when closed, during render rather than in an effect, so
	// the closing palette paints no stale filter. The owner of a controlled
	// query keeps it or clears it.
	const [prevOpen, setPrevOpen] = useState(open)

	if (open !== prevOpen) {
		setPrevOpen(open)

		if (!open && !controlled) setHeldQuery('')
	}

	// The close clears the highlight: the index, the `data-active` row, and the
	// `aria-activedescendant` of the input. The panel keeps its subtree through
	// the exit animation, and a reopen during the exit keeps the same input and
	// rows. Without the clear, that reopen shows the row of the last session and
	// points the input at it. The seed effect above then gives the reopen the
	// highlight of a fresh open: none, or the top row of a held query. A stale
	// index also makes the first arrow of a virtualized palette land at
	// `index + 1` instead of the first item (as the close reset of Combobox). The
	// report is a side effect, so it waits for the commit. `reportActive`
	// dedupes, so a palette that closed with no highlight is silent.
	useEffect(() => {
		if (open) return

		clearVirtualActiveIndexed(listRef.current, activeIndexRef, inputRef)

		originRef.current = 'empty'

		reportActive(null)
	}, [open, reportActive])

	return {
		query,
		deferredQuery,
		setQuery,
		listboxId,
		inputRef,
		attachList,
		empty,
		onKeyDown,
		virtualSources,
	}
}

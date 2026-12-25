'use client'

import { useComposedRefs } from 'motion/react'
import type { KeyboardEvent, PointerEvent, RefCallback } from 'react'
import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useVirtualHighlight } from '../../hooks/a11y/use-virtual-highlight'
import { useControlledLatch } from '../../hooks/use-controlled-latch'
import { useEmptyResults } from '../../hooks/use-empty-results'
import { useReportedChangeEvent } from '../../hooks/use-reported-change'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useDeferredQueryValue } from '../../primitives/query/use-query-value'
import { optionRowKey } from '../../primitives/virtual/context'
import { isReservedTextboxKey } from '../combobox/use-combobox-input'
import { useCommandPalettePreview } from './use-command-palette-preview'

type CommandPaletteStateOptions = {
	open: boolean
	/** The controlled query, or `undefined` for a query that the palette holds. */
	query?: string
	onQueryChange?: (query: string) => void
	onActiveChange?: (optionKey: string | null) => void
}

const ITEM_SELECTOR = '[data-slot="command-palette-item"]:not([data-disabled])'

/**
 * Query, deferred query, and highlight wiring for {@link CommandPalette}.
 * It returns the search value plus the refs and `onKeyDown` that drive
 * `aria-activedescendant` highlighting over options while focus stays on the
 * input. Resets a query that it holds on close. The highlight follows the query,
 * the keys, and the results as {@link useVirtualHighlight} tells.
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
 * @see {@link useVirtualHighlight}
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

	const { previewStore, showPreview, hidePreview } = useCommandPalettePreview()

	// An edit of the reader. A controlled palette holds no query, so it only reports.
	const setQuery = useStableEvent((next: string) => {
		hidePreview()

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
	// The emptiness probe and the highlight key on this state, so that they read
	// the listbox when it attaches. The ref serves the key handler.
	const [listNode, setListNode] = useState<HTMLDivElement | null>(null)

	const attachList: RefCallback<HTMLDivElement> = useComposedRefs(listRef, setListNode)

	/*
	 * The report of the highlight, after each step that can move it. The highlight
	 * hook writes `aria-activedescendant` on the input and no React state, so the
	 * report reads the attribute. `reportActive` drops a repeat. The id of an item
	 * of `CommandPaletteItems` gives the key of the item back, and the id of
	 * another option is its key.
	 */
	const reportActive = useReportedChangeEvent<string | null>(null, onActiveChange)

	// The id prefix of the options of a `VirtualOptions` inside `children`.
	const optionIdPrefix = useId()

	const reportActiveFromDom = () => {
		const id = inputRef.current?.getAttribute('aria-activedescendant') ?? null

		if (onActiveChange === undefined) return

		reportActive(id === null ? null : (optionRowKey(optionIdPrefix, id) ?? id))
	}

	const empty = useEmptyResults(listNode)

	const {
		virtualSources,
		onKeyDown: highlightKeyDown,
		highlight,
	} = useVirtualHighlight({
		open,
		query: deferredQuery,
		listRef,
		list: listNode,
		inputRef,
		itemSelector: ITEM_SELECTOR,
		idPrefix: optionIdPrefix,
		onSettle: reportActiveFromDom,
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

			const before = inputRef.current?.getAttribute('aria-activedescendant') ?? null

			highlightKeyDown(event)

			const after = inputRef.current?.getAttribute('aria-activedescendant') ?? null

			if (after !== before) showPreview(after)
		},
		[lagging, query, highlightKeyDown, showPreview],
	)

	// The highlight follows a mouse or a pen, so the row under the pointer is the
	// row that Enter runs and that shows its preview. A scroll under a still
	// pointer is no move, so it takes no highlight from the arrow keys.
	const onPointerMove = useStableEvent((event: PointerEvent<HTMLElement>) => {
		if (event.pointerType === 'touch' || (event.movementX === 0 && event.movementY === 0)) return

		const option = (event.target as Element).closest<HTMLElement>(ITEM_SELECTOR)

		if (!option) return

		highlight(option)

		showPreview(option.id)
	})

	// Runs a held Enter when the deferred query catches up. The effects of the
	// highlight run first in the same commit, so the Enter runs the highlighted
	// row of the new results. A caught-up list with no result has no highlighted
	// row, so the Enter runs nothing. A close drops the Enter, and so does a change of the
	// query that no keystroke made, such as a paste from the mouse.
	useEffect(() => {
		const held = heldEnterRef.current

		if (!held) return

		const live = open && held.query === query

		if (live && lagging) return

		heldEnterRef.current = null

		if (live) highlightKeyDown(held.event)
	}, [lagging, open, query, highlightKeyDown])

	useEffect(() => {
		if (!open) hidePreview()
	}, [open, hidePreview])

	// Resets the query when closed, during render rather than in an effect, so
	// the closing palette paints no stale filter. The owner of a controlled
	// query keeps it or clears it.
	const [prevOpen, setPrevOpen] = useState(open)

	if (open !== prevOpen) {
		setPrevOpen(open)

		if (!open && !controlled) setHeldQuery('')
	}

	return {
		query,
		deferredQuery,
		setQuery,
		listboxId,
		inputRef,
		attachList,
		empty,
		onKeyDown,
		onPointerMove,
		onPointerLeave: hidePreview,
		previewStore,
		virtualSources,
	}
}

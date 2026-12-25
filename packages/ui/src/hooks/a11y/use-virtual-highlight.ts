'use client'

import type { RefObject } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { useVirtualItemSourceRegistry } from '../../primitives/virtual/context'
import { useStableEvent } from '../use-stable-event'
import type { HighlightOrigin, RovingKeyEvent, VirtualItemSource } from './use-a11y-roving'
import {
	clearVirtualActiveIndexed,
	followVirtualHighlight,
	runRovingKey,
	seedVirtualTopMatch,
	setVirtualActive,
	useA11yRoving,
} from './use-a11y-roving'

/** Options for {@link useVirtualHighlight}. @internal */
export type VirtualHighlightOptions = {
	/** Whether the panel is open. A close clears the highlight. */
	open: boolean
	/** The deferred query. A change seeds the highlight on the top match. */
	query: string
	/** The list, for the key handler and the clear of a close. */
	listRef: RefObject<HTMLElement | null>
	/**
	 * The list as state. It attaches with the portal of the panel, a commit
	 * after the open, so the effects key on it.
	 */
	list: HTMLElement | null
	/** The input. Its `aria-activedescendant` holds the id of the highlight. */
	inputRef: RefObject<HTMLElement | null>
	/** The selector of the options that the highlight can take. */
	itemSelector: string
	/**
	 * Whether the highlight writes `aria-selected`. Set `false` when the options
	 * own it for a stored value.
	 * @defaultValue true
	 */
	manageAriaSelected?: boolean
	/** The id prefix of the options, for an owner that reads a key back from an id. */
	idPrefix?: string
	/** Puts the highlight on the selection, at an open that `anchorOnOpen` announced. */
	onAnchor?: (list: HTMLElement, source: VirtualItemSource | null) => void
	/**
	 * Runs after each step that can move or clear the highlight: an open, a
	 * change of the query, a key, a new seed, and a close. It takes the source of
	 * the options.
	 */
	onSettle?: (source: VirtualItemSource | null) => void
}

/**
 * The highlight of a list whose focus stays on an input, as in `Combobox` and
 * `CommandPalette`. The hook is the one writer of the highlight. Under a windowed
 * list, the id in `aria-activedescendant` of the input is the one record of it,
 * because its row can be out of the DOM:
 *
 * - An open with no query has no highlight. The first arrow key picks the first
 *   option. A query of only white space is no query.
 * - An open on a query seeds the highlight on the top match, and so does each
 *   change of the query while the panel is open.
 * - A key moves it.
 * - A change of the options under an unchanged query moves it as its origin
 *   tells ({@link followVirtualHighlight}).
 * - A close clears it. A panel keeps its rows for the exit, and an open in that
 *   exit thus starts with no highlight.
 *
 * @returns `virtualSources`, the registry that a `VirtualOptions` registers its
 * source in; `onKeyDown`, the key handler of the input; and `anchorOnOpen`,
 * which an owner calls before an open that starts on the selection; and
 * `highlight`, which puts the highlight on a rendered option.
 * @internal
 */
export function useVirtualHighlight({
	open,
	query,
	listRef,
	list,
	inputRef,
	itemSelector,
	manageAriaSelected = true,
	idPrefix,
	onAnchor,
	onSettle,
}: VirtualHighlightOptions) {
	const originRef = useRef<HighlightOrigin>('empty')

	// The query that the highlight of the open panel follows, or `null` before the
	// list of an open attaches.
	const followedQueryRef = useRef<string | null>(null)

	// Set when the next open must start on the selection. The seed effect reads
	// it when the list attaches.
	const anchorsRef = useRef(false)

	const settle = useStableEvent((source: VirtualItemSource | null) => onSettle?.(source))

	const anchor = useStableEvent((node: HTMLElement, source: VirtualItemSource | null) =>
		onAnchor?.(node, source),
	)

	const follow = useStableEvent((source: VirtualItemSource | null) => {
		if (!open || !list) return

		const seeded = followVirtualHighlight(originRef, list, itemSelector, source, inputRef, {
			ariaSelected: manageAriaSelected,
		})

		if (seeded) settle(source)
	})

	// A source that registers in the commit of a query change registers before
	// the seed effect of that commit, which seeds the same source. Thus only a
	// registration under an unchanged query follows the options. The observer
	// below can run before the registration, and then reads the prior source.
	const onRegister = useStableEvent((source: VirtualItemSource) => {
		if (followedQueryRef.current === query) follow(source)
	})

	const { sourceRef, registry: virtualSources } = useVirtualItemSourceRegistry(onRegister, idPrefix)

	const rove = useA11yRoving(listRef, {
		mode: 'virtual',
		itemSelector,
		paging: true,
		activeDescendantRef: inputRef,
		manageAriaSelected,
		itemSource: sourceRef,
	})

	const onKeyDown = useCallback(
		(event: RovingKeyEvent) => {
			runRovingKey(originRef, inputRef.current, () => rove(event))

			settle(sourceRef.current)
		},
		[inputRef, rove, settle, sourceRef],
	)

	// The pointer sets the highlight as a key does, so the highlight is the reader's.
	const highlight = useStableEvent((option: HTMLElement) => {
		if (option.id === inputRef.current?.getAttribute('aria-activedescendant')) return

		setVirtualActive([option], 0, inputRef, {
			ariaSelected: manageAriaSelected,
			container: listRef.current,
		})

		originRef.current = 'moved'

		settle(sourceRef.current)
	})

	const anchorOnOpen = useCallback(() => {
		anchorsRef.current = true
	}, [])

	// The effect runs after the effects of the options, so a `VirtualOptions`
	// that the same commit changes has registered its new source.
	useEffect(() => {
		if (!open) {
			clearVirtualActiveIndexed(listRef.current, inputRef, { ariaSelected: manageAriaSelected })

			originRef.current = 'empty'

			followedQueryRef.current = null

			anchorsRef.current = false

			settle(sourceRef.current)

			return
		}

		// The list is not attached yet. The effect runs again when it is.
		if (!list) return

		const anchors = anchorsRef.current

		anchorsRef.current = false

		const followed = followedQueryRef.current

		const changed = followed === null ? query.trim() !== '' : followed !== query

		followedQueryRef.current = query

		if (anchors) {
			anchor(list, sourceRef.current)

			originRef.current = 'moved'
		} else if (changed) {
			seedVirtualTopMatch(list, itemSelector, sourceRef.current, inputRef, {
				ariaSelected: manageAriaSelected,
			})

			originRef.current = 'seeded'
		} else {
			// A list that attaches again in one open has new rows.
			follow(sourceRef.current)
		}

		settle(sourceRef.current)
	}, [
		open,
		list,
		query,
		listRef,
		inputRef,
		itemSelector,
		manageAriaSelected,
		sourceRef,
		anchor,
		follow,
		settle,
	])

	// The options can change with no render of the owner, as when a consumer below
	// it renders on its own async state. An observer of the list sees that change.
	useEffect(() => {
		if (!open || !list) return

		const observer = new MutationObserver(() => follow(sourceRef.current))

		observer.observe(list, { childList: true, subtree: true })

		return () => observer.disconnect()
	}, [open, list, follow, sourceRef])

	return { virtualSources, onKeyDown, anchorOnOpen, highlight }
}

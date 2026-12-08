'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode, RefObject } from 'react'
import {
	Fragment,
	use,
	useCallback,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from 'react'
import { dataAttr } from '../../core/data-attr'
import type { VirtualItemSource } from '../../hooks/a11y/use-a11y-roving'
import { useStableEvent } from '../../hooks/use-stable-event'
import { useStableValue } from '../../hooks/use-stable-value'
import { getScroller } from '../../utilities/get-scroller'
import { observeAncestors, readScrollMargin } from '../../utilities/scroll-margin'
import { VirtualItemSourceContext } from './context'
import { readRowIndex, useVirtualFocusKeep } from './use-virtual-focus-keep'
import { useVirtualWindow } from './use-virtual-window'

/**
 * Per-row attributes that {@link VirtualOptions} passes to `children`. Spread
 * them onto the rendered option (`{...meta}`).
 *
 * `id` is the id that `getOptionId` gives for the row. The roving owner points
 * `aria-activedescendant` at it, and finds the row by it, before the row
 * mounts. `aria-setsize` and `aria-posinset` give the true size of the list and
 * the 1-based position of the row in it. A windowed `role="listbox"` otherwise
 * loses the "n of m" context for a screen reader, because only the rendered
 * rows are in the accessibility tree.
 */
export type VirtualOptionMeta = {
	id: string
	'aria-setsize': number
	'aria-posinset': number
}

/**
 * Props for {@link VirtualOptions}. The wrapper `<div>` takes the rest.
 *
 * @typeParam T - Item type; flows through to the `children` render function.
 */
export type VirtualOptionsProps<T> = Omit<ComponentProps<'div'>, 'children'> & {
	/** Items to render. The current filtered/sorted set, in order. */
	items: T[]
	/**
	 * The first guess at the height of a row, in pixels. Each rendered row
	 * measures its real height, so the guess only places the rows that have not
	 * rendered yet. A guess near the real height keeps the scrollbar steady.
	 *
	 * @defaultValue 36
	 */
	estimateSize?: number
	/**
	 * The stable id of the option at `index`, unique in the document. `meta`
	 * gives it to the row as `id`. The roving owner (`Listbox`, `Combobox`,
	 * `CommandPalette`) moves through the items by these ids, so the arrow keys
	 * and type-ahead reach an option outside the rendered window. The id is also
	 * the key of the row and of its measured height, so a height stays with its
	 * option when the list filters. The list reads the ids again on each change
	 * of `items` or of this function. It keeps the prior ids while they are the
	 * same, so an inline function does not lay out the rows again.
	 */
	getOptionId: (item: T, index: number) => string
	/** Whether the option at `index` is disabled; a registered item source skips it during navigation. */
	isDisabled?: (item: T, index: number) => boolean
	/** Text value for type-ahead matching at `index`, read off `item` instead of the (possibly unmounted) DOM row. */
	getTextValue?: (item: T, index: number) => string
	/** Render function for each item, given the a11y `meta` to spread onto the rendered option. */
	children: (item: T, index: number, meta: VirtualOptionMeta) => ReactNode
}

// Whether two id lists hold the same ids in the same order.
function sameIds(prev: string[], next: string[]): boolean {
	return prev.length === next.length && prev.every((id, index) => id === next[index])
}

/** The selector of the option that the roving owner marks as active. */
const ACTIVE_OPTION = '[role="option"][data-active]'

/**
 * The id of the option that the roving owner marks as active (`data-active`,
 * the option that `aria-activedescendant` names), else `null`. The owner moves
 * the marker from one option to the next, and marks a windowed-out target once
 * that target mounts. Each move reads the new active option, and a cleared
 * marker clears it. A read of the same option keeps the state, so it renders
 * nothing.
 */
function useActiveOptionId(
	listRef: RefObject<HTMLElement | null>,
	getItemKey: (index: number) => string,
): string | null {
	const [active, setActive] = useState<string | null>(null)

	const readKey = useStableEvent((list: HTMLElement) => {
		const index = readRowIndex(list.querySelector(ACTIVE_OPTION), list)

		return index === null ? null : getItemKey(index)
	})

	useEffect(() => {
		const list = listRef.current

		if (!list) return

		const read = () => setActive(readKey(list))

		read()

		const observer = new MutationObserver(read)

		observer.observe(list, { attributes: true, attributeFilter: ['data-active'], subtree: true })

		return () => observer.disconnect()
	}, [listRef, readKey])

	return active
}

// Rows rendered outside the viewport on each side. Fixed for option lists,
// whose rows are small.
const OVERSCAN = 10

/**
 * Virtualized list for option lists inside a `PopoverPanel` (Combobox, Listbox)
 * or a `CommandPalette`.
 *
 * Finds its scroll container by walking up to the nearest ancestor with a
 * scrollable `overflow-y`. In a select-like panel, that is `PopoverPanel`'s own
 * `overflow-y-auto` + `max-h-*` styling, not the plain `role="listbox"` element
 * `PopoverPanel` wraps. In a `CommandPalette`, it is the `DialogBody`, which
 * the cap of the panel bounds. Renders only rows in the
 * viewport plus overscan; the rest are represented by top/bottom spacer divs.
 * Each rendered row sits in a presentational wrapper that measures its real
 * height. A row height changes with the density and with a description line,
 * so the window and `scrollToIndex` follow the rows and not `estimateSize`.
 * The list also measures its distance from the top of the scroll content, such
 * as the padding of the panel. A key that moves the active option past an edge
 * thus shows the full option.
 * Passes `id`, `aria-setsize`, and `aria-posinset` to `children` in `meta`, so a
 * screen reader still reports the true "n of m" position for a windowed-out
 * row.
 *
 * The option that holds focus and the option that the roving owner marks as
 * active (`data-active`) stay mounted when a scroll moves them out of view. A
 * wheel scroll thus does not drop the focus of a `Listbox` to the page, and
 * `aria-activedescendant` of a `Combobox` keeps naming an option in the
 * document. Each kept option renders at its true position.
 *
 * Registers a keyboard-navigable item source with the nearest roving owner
 * (`Listbox`, `Combobox`, `CommandPalette`). The arrow keys and type-ahead then
 * move by index and scroll the target into the window, so they reach options
 * outside it.
 *
 * @typeParam T - Item type passed to `children`.
 */
export function VirtualOptions<T>({
	items,
	estimateSize = 36,
	getOptionId,
	isDisabled,
	getTextValue,
	children,
	ref,
	...props
}: VirtualOptionsProps<T>) {
	const containerRef = useRef<HTMLDivElement>(null)

	// The scroll-ancestor walk reads `containerRef`, so a consumer `ref` joins it.
	const setContainer = useComposedRefs(containerRef, ref)

	// The scroll container is stable while mounted, but the virtualizer calls
	// `getScrollElement` after every commit (its own layout effect plus
	// `useVirtualWindow`'s resync guard), including each scroll-driven window
	// change. Cache the resolved element so the getComputedStyle-per-ancestor
	// walk runs once, not per scroll frame; re-walk only if the cached node
	// left the document (panel remount).
	const scrollElementRef = useRef<HTMLElement | null>(null)

	// The scroll element is the nearest ancestor with a scrollable `overflow-y`,
	// whether or not it overflows now. Unlike a scroll-into-view search, the virtualizer needs
	// this element even before any rows are measured. It decides how many rows to
	// render from this element's bounded height in the first place, so "is it
	// already overflowing" isn't yet decidable. The `role="listbox"` isn't a
	// reliable landmark for it. `ComboboxPanel`/`ListboxPanel` put the scrollable
	// `overflow-y-auto` + `max-h-*` styling on the floating panel that *wraps*
	// the `role="listbox"` element, not on that element itself.
	//
	// While the window is empty, the bottom spacer holds the height of every
	// row, so an ancestor that only a `max-height` bounds grows to its cap and
	// the first window resolves. `CommandPalette`'s `DialogBody` is such an
	// ancestor: the cap of the panel bounds it.
	const getScrollElement = useCallback(() => {
		const cached = scrollElementRef.current

		if (cached?.isConnected) return cached

		scrollElementRef.current = getScroller(containerRef.current?.parentElement ?? null)

		return scrollElementRef.current
	}, [])

	// The ids of the items, held while their content is the same. An inline
	// `getOptionId` thus does not give a new key getter on each render, and the
	// virtualizer does not lay out the rows again.
	const readIds = useMemo(
		() => items.map((item, index) => getOptionId(item, index)),
		[items, getOptionId],
	)

	const ids = useStableValue(readIds, sameIds)

	const getItemKey = useCallback((index: number) => ids[index] ?? '', [ids])

	// The distance from the top of the scroll content to the list: the padding of
	// the panel, and any content above the list. The virtualizer places each row
	// by it, so a step that aligns an option to the bottom edge does not leave the
	// option that far below the edge.
	const [scrollMargin, setScrollMargin] = useState(0)

	// A resize of each ancestor up to the scroller measures again, so content
	// above the list that grows or shrinks moves the rows too, also when the list
	// does not render. A change under one pixel moves no row, so it does not
	// render again.
	useLayoutEffect(() => {
		const container = containerRef.current

		const scroller = getScrollElement()

		if (!container || !scroller) return

		const measure = () => {
			const next = readScrollMargin(container, scroller)

			setScrollMargin((prev) => (Math.abs(prev - next) < 1 ? prev : next))
		}

		measure()

		if (typeof ResizeObserver === 'undefined') return

		const observer = new ResizeObserver(measure)

		observeAncestors(observer, container, scroller)

		return () => observer.disconnect()
	}, [getScrollElement])

	// The position of each id, so a kept option resolves to its index in the
	// list of this render.
	const indexById = useMemo(() => new Map(ids.map((id, index) => [id, index])), [ids])

	const activeId = useActiveOptionId(containerRef, getItemKey)

	// The option that holds focus and the active option stay mounted out of
	// view, so a scroll does not drop the focus or the highlight.
	const { keep } = useVirtualFocusKeep(containerRef, {
		getItemKey,
		findIndex: (key) => (typeof key === 'string' ? (indexById.get(key) ?? -1) : -1),
		activeKey: activeId,
	})

	const { virtualItems, topSpacer, bottomSpacer, gaps, scrollToIndex, measureRef } =
		useVirtualWindow({
			count: items.length,
			getScrollElement,
			estimateSize,
			overscan: OVERSCAN,
			scrollMargin,
			getItemKey,
			keep,
		})

	// The source runs these in events and effects, never in render, so each keeps
	// one identity, and an inline callback of a consumer does not build a new
	// source on each render. The source holds one only while its prop is there,
	// so no fallback runs.
	const isIndexDisabled = useStableEvent(
		(index: number) => isDisabled?.(items[index] as T, index) ?? false,
	)

	const getIndexText = useStableEvent(
		(index: number) => getTextValue?.(items[index] as T, index) ?? '',
	)

	const hasIsDisabled = isDisabled !== undefined

	const hasTextValue = getTextValue !== undefined

	const source = useMemo<VirtualItemSource>(
		() => ({
			count: items.length,
			getKey: getItemKey,
			isDisabled: hasIsDisabled ? isIndexDisabled : undefined,
			getTextValue: hasTextValue ? getIndexText : undefined,
			scrollToIndex,
		}),
		[items, getItemKey, hasIsDisabled, isIndexDisabled, hasTextValue, getIndexText, scrollToIndex],
	)

	const registry = use(VirtualItemSourceContext)

	useEffect(() => registry?.register(source), [registry, source])

	return (
		// role="presentation" flattens this wrapper and the spacers out of
		// the a11y tree; the listbox ancestor owns the option rows directly.
		//
		// `data-empty` is the emptiness signal for the listbox ancestor. The
		// wrapper mounts even at zero items, because the scroll-ancestor walk
		// needs `containerRef`, so the listbox is never CSS `:empty` under
		// virtualization and a bare `:empty` rule can never fire.
		//
		// The `has-[]` rules of the listbox read the anchor, so it comes after the
		// spread (CONVENTIONS.md §3.9).
		<div
			{...props}
			ref={setContainer}
			role="presentation"
			data-slot="virtual-options"
			data-empty={dataAttr(items.length === 0)}
		>
			{topSpacer > 0 && (
				<div role="presentation" data-slot="virtual-options-spacer" style={{ height: topSpacer }} />
			)}
			{virtualItems.map((virtualItem, at) => {
				// A kept option out of view sits at its true position: a spacer holds
				// the rows between it and the window.
				const gap = gaps[at] ?? 0

				return (
					<Fragment key={virtualItem.key}>
						{gap > 0 && (
							<div role="presentation" data-slot="virtual-options-spacer" style={{ height: gap }} />
						)}
						<div
							ref={measureRef}
							role="presentation"
							data-slot="virtual-options-row"
							data-index={virtualItem.index}
						>
							{children(items[virtualItem.index] as T, virtualItem.index, {
								id: ids[virtualItem.index] ?? '',
								'aria-setsize': items.length,
								'aria-posinset': virtualItem.index + 1,
							})}
						</div>
					</Fragment>
				)
			})}
			{bottomSpacer > 0 && (
				<div
					role="presentation"
					data-slot="virtual-options-spacer"
					style={{ height: bottomSpacer }}
				/>
			)}
		</div>
	)
}

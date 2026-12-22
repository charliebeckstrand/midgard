'use client'

import { useComposedRefs } from 'motion/react'
import type { ComponentProps, ReactNode, RefObject } from 'react'
import {
	Fragment,
	use,
	useCallback,
	useEffect,
	useId,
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
import type { OptionRowContextValue } from './context'
import { OptionRowContext, VirtualItemSourceContext, optionRowId } from './context'
import { readRowIndex, useVirtualFocusKeep } from './use-virtual-focus-keep'
import { useVirtualWindow } from './use-virtual-window'
import { OVERSCAN, WINDOW_ABOVE } from './virtual-policy'

/**
 * Props for {@link VirtualOptions}. The wrapper `<div>` takes the rest.
 *
 * @typeParam T - Item type; flows through to the `children` render function.
 * @internal
 */
export type VirtualOptionsProps<T> = Omit<ComponentProps<'div'>, 'children'> & {
	/** Items to render. The current filtered/sorted set, in order. */
	items: readonly T[]
	/**
	 * The stable key of an item, unique in the list. The option id is made from
	 * it, so the roving owner moves through the items by key, and the highlight
	 * and the measured height of a row stay with their item when the list filters.
	 */
	getKey: (item: T) => string
	/** Whether an item is disabled. The arrow keys skip it in a windowed list. */
	isDisabled?: (item: T) => boolean
	/** The text of an item for type-ahead, read off the item instead of a row that is not mounted. */
	getTextValue?: (item: T) => string
	/**
	 * Whether an item is selected. The first selected item that is not disabled
	 * stays mounted in a windowed list, so an open scrolls to it and starts on it.
	 */
	isSelected?: (item: T) => boolean
	/** Render function for each item. */
	children: (item: T, index: number) => ReactNode
}

/**
 * The first guess at the height of a row, in pixels. Each rendered row
 * measures its real height, so the guess only places the rows that have not
 * rendered yet.
 */
const ESTIMATED_ROW_HEIGHT = 36

/**
 * One row of {@link VirtualOptions}: it gives the option in it the id and the
 * set position of its item ({@link OptionRowContext}). The value keeps its
 * identity while they are the same, so a memoized option does not render again
 * when the window moves.
 */
function OptionRow({
	id,
	setSize,
	posInSet,
	children,
}: OptionRowContextValue & { children: ReactNode }) {
	const row = useMemo(() => ({ id, setSize, posInSet }), [id, setSize, posInSet])

	return <OptionRowContext value={row}>{children}</OptionRowContext>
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

/**
 * The data list of the option parts (`ComboboxOptions`, `ListboxOptions`,
 * `CommandPaletteItems`). It renders each item up to {@link WINDOW_ABOVE}
 * items, and past that, only the rows in view plus {@link OVERSCAN}. Both
 * tiers render the rows in the same keyed wrappers, so an option keeps its
 * node, and its focus, when a filter moves the count across the threshold.
 *
 * Finds its scroll container by walking up to the nearest ancestor with a
 * scrollable `overflow-y`. In a select-like panel, that is `PopoverPanel`'s own
 * `overflow-y-auto` + `max-h-*` styling, not the plain `role="listbox"` element
 * `PopoverPanel` wraps. In a `CommandPalette`, it is the `DialogBody`, which
 * the cap of the panel bounds. Spacer divs stand in for the rows outside the
 * window. Each rendered row sits in a presentational wrapper that measures its
 * real height. A row height changes with the density and with a description
 * line, so the window and `scrollToIndex` follow the rows and not a guess.
 * The list also measures its distance from the top of the scroll content, such
 * as the padding of the panel. A key that moves the active option past an edge
 * thus shows the full option.
 *
 * Each row gives its option an id made from `getKey` (`optionRowId`), and the true
 * `aria-setsize` and `aria-posinset` ({@link OptionRowContext}), so a screen
 * reader reports the "n of m" position of a windowed list.
 *
 * The option that holds focus and the option that the roving owner marks as
 * active (`data-active`) stay mounted when a scroll moves them out of view. A
 * wheel scroll thus does not drop the focus of a `Listbox` to the page, and
 * `aria-activedescendant` of a `Combobox` keeps naming an option in the
 * document. The first option that `isSelected` marks and `isDisabled` does not
 * stays mounted too, from the first commit. The list thus opens on the selection
 * as a short list does. Each kept option renders at its true position.
 *
 * While it windows, it registers a keyboard-navigable item source with the
 * nearest roving owner (`Listbox`, `Combobox`, `CommandPalette`). The arrow
 * keys and type-ahead then move by index and scroll the target into the
 * window, so they reach options outside it. Up to the threshold, each option is
 * in the document, and the owner moves through the rows.
 *
 * @typeParam T - Item type passed to `children`.
 * @internal
 */
export function VirtualOptions<T>({
	items,
	getKey,
	isDisabled,
	getTextValue,
	isSelected,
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
	// While the window is empty, the spacers hold the height of the rows. An
	// ancestor that only a `max-height` bounds thus grows to its cap, and the first
	// window resolves. `CommandPalette`'s `DialogBody` is such an
	// ancestor: the cap of the panel bounds it.
	const getScrollElement = useCallback(() => {
		const cached = scrollElementRef.current

		if (cached?.isConnected) return cached

		scrollElementRef.current = getScroller(containerRef.current?.parentElement ?? null)

		return scrollElementRef.current
	}, [])

	const registry = use(VirtualItemSourceContext)

	// The ids of the options (`optionRowId`). The prefix of the list follows the
	// prefix of the roving owner, so the owner reads the key of an item back from
	// an id, and two lists of one owner give no id twice. The ids are held while
	// their content is the same, so an inline `getKey` does not give a new key
	// getter on each render, and the virtualizer does not lay out the rows again.
	const listPrefix = useId()

	const prefix = `${registry?.idPrefix ?? ''}${listPrefix}`

	const readIds = useMemo(
		() => items.map((item) => optionRowId(prefix, getKey(item))),
		[items, getKey, prefix],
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
	const { keep: focusKeep } = useVirtualFocusKeep(containerRef, {
		getItemKey,
		findIndex: (key) => (typeof key === 'string' ? (indexById.get(key) ?? -1) : -1),
		activeKey: activeId,
	})

	const count = items.length

	const windowed = count > WINDOW_ABOVE

	// The first selected option stays mounted too, so an owner that opens on the
	// selection finds the option in the document, as in a short list. The
	// focus and the highlight of an owner pass over a disabled option, so an
	// enabled one comes first.
	const selectedIndex = useMemo(() => {
		if (!windowed || !isSelected) return -1

		const enabled = items.findIndex((item) => isSelected(item) && !isDisabled?.(item))

		return enabled === -1 ? items.findIndex((item) => isSelected(item)) : enabled
	}, [windowed, items, isSelected, isDisabled])

	// Up to the threshold, the window holds no item, and the list renders each one.
	const { virtualItems, topSpacer, bottomSpacer, gaps, scrollToIndex, measureRef } =
		useVirtualWindow({
			count: windowed ? count : 0,
			getScrollElement,
			estimateSize: ESTIMATED_ROW_HEIGHT,
			overscan: OVERSCAN,
			scrollMargin,
			getItemKey,
			keep: [...focusKeep, selectedIndex],
		})

	// The window is empty until the scroller measures, one commit after the mount.
	// An owner scrolls to the selection and focuses it in the mount commit, so
	// that commit renders the selected option alone, at its estimated position.
	const alone = virtualItems.length === 0 && selectedIndex >= 0

	// The rows to render. Both tiers render them in the same keyed wrappers, so an
	// option keeps its node, and its focus, when the count crosses the threshold.
	const rows = useMemo(() => {
		if (!windowed) return ids.map((key, index) => ({ key, index }))

		return alone ? [{ key: ids[selectedIndex] ?? '', index: selectedIndex }] : virtualItems
	}, [windowed, alone, selectedIndex, virtualItems, ids])

	// The estimate can place the option past an edge, as with the taller rows of a
	// touch screen. The virtualizer corrects its own scroll as the rows measure,
	// and it does not correct the scroll of an owner. The layout effect of the list
	// runs before the ref and the effects of the owner. The list thus scrolls
	// first, and the scroll of the owner moves nothing. From the top of the list, `'end'`
	// is the nearest edge.
	useLayoutEffect(() => {
		if (alone) scrollToIndex(selectedIndex, { align: 'end' })
	}, [alone, selectedIndex, scrollToIndex])

	const above = alone ? selectedIndex * ESTIMATED_ROW_HEIGHT : topSpacer

	const below = alone ? (count - selectedIndex - 1) * ESTIMATED_ROW_HEIGHT : bottomSpacer

	// The source runs these in events and effects, never in render, so each keeps
	// one identity, and an inline callback of a consumer does not build a new
	// source on each render. The source holds one only while its prop is there,
	// so no fallback runs.
	const isIndexDisabled = useStableEvent(
		(index: number) => isDisabled?.(items[index] as T) ?? false,
	)

	const getIndexText = useStableEvent((index: number) => getTextValue?.(items[index] as T) ?? '')

	const hasIsDisabled = isDisabled !== undefined

	const hasTextValue = getTextValue !== undefined

	const source = useMemo<VirtualItemSource | null>(
		() =>
			windowed
				? {
						count,
						getKey: getItemKey,
						isDisabled: hasIsDisabled ? isIndexDisabled : undefined,
						getTextValue: hasTextValue ? getIndexText : undefined,
						scrollToIndex,
					}
				: null,
		[
			windowed,
			count,
			getItemKey,
			hasIsDisabled,
			isIndexDisabled,
			hasTextValue,
			getIndexText,
			scrollToIndex,
		],
	)

	useEffect(() => (source ? registry?.register(source) : undefined), [registry, source])

	return (
		// role="presentation" flattens this wrapper and the spacers out of
		// the a11y tree; the listbox ancestor owns the option rows directly.
		//
		// `data-empty` is the emptiness signal for the listbox ancestor. The
		// wrapper mounts even at zero items, because the scroll-ancestor walk
		// needs `containerRef`, so the listbox is never CSS `:empty` under
		// this list and a bare `:empty` rule can never fire.
		//
		// The `has-[]` rules of the listbox read the anchor, so it comes after the
		// spread (CONVENTIONS.md §3.9).
		<div
			{...props}
			ref={setContainer}
			role="presentation"
			data-slot="virtual-options"
			data-empty={dataAttr(count === 0)}
		>
			{above > 0 && (
				<div role="presentation" data-slot="virtual-options-spacer" style={{ height: above }} />
			)}
			{rows.map((row, at) => {
				// A kept option out of view sits at its true position: a spacer holds
				// the rows between it and the window.
				const gap = windowed ? (gaps[at] ?? 0) : 0

				return (
					<Fragment key={row.key}>
						{gap > 0 && (
							<div role="presentation" data-slot="virtual-options-spacer" style={{ height: gap }} />
						)}
						<div
							ref={windowed ? measureRef : undefined}
							role="presentation"
							data-slot="virtual-options-row"
							data-index={row.index}
						>
							<OptionRow id={ids[row.index] ?? ''} setSize={count} posInSet={row.index + 1}>
								{children(items[row.index] as T, row.index)}
							</OptionRow>
						</div>
					</Fragment>
				)
			})}
			{below > 0 && (
				<div role="presentation" data-slot="virtual-options-spacer" style={{ height: below }} />
			)}
		</div>
	)
}

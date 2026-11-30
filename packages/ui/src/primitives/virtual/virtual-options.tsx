'use client'

import { useComposedRefs } from 'motion/react'
import {
	type ComponentProps,
	Fragment,
	type ReactNode,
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
import { getScroller } from '../../utilities/get-scroller'
import { observeAncestors, readScrollMargin } from '../../utilities/scroll-margin'
import { VirtualItemSourceContext } from './context'
import { useVirtualKeep } from './use-virtual-keep'
import { useVirtualWindow } from './use-virtual-window'

/**
 * Per-row a11y attributes {@link VirtualOptions} passes to `children`: the
 * windowed list's true size, and the row's 1-based position in it. A windowed
 * `role="listbox"` otherwise loses "n of m" context for screen readers, because
 * only the rendered rows are in the accessibility tree. Spread onto
 * the rendered option.
 */
export type VirtualOptionMeta = {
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
	 * Stable id for the option at `index`, matching the `id` the rendered
	 * option carries. Registers a keyboard-navigable item source with the
	 * nearest roving owner (`Listbox`, `Combobox`, `CommandPalette`). Arrow /
	 * type-ahead therefore reach options outside the rendered window, instead of
	 * stopping at its edge. The id is also the key of the measured height of the
	 * row, so a height stays with its option when the list filters. Omit to keep
	 * the prior DOM-only-roving behavior. The index is then the key.
	 */
	getOptionId?: (item: T, index: number) => string
	/** Whether the option at `index` is disabled; a registered item source skips it during navigation. */
	isDisabled?: (item: T, index: number) => boolean
	/** Text value for type-ahead matching at `index`, read off `item` instead of the (possibly unmounted) DOM row. */
	getTextValue?: (item: T, index: number) => string
	/** Render function for each item, given the a11y `meta` to spread onto the rendered option. */
	children: (item: T, index: number, meta: VirtualOptionMeta) => ReactNode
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
 * Passes `aria-setsize` / `aria-posinset` to `children` so a screen reader
 * still reports the true "n of m" position for a windowed-out row.
 *
 * The option that holds focus and the option that the roving owner marks as
 * active (`data-active`) stay mounted when a scroll moves them out of view. A
 * wheel scroll thus does not drop the focus of a `Listbox` to the page, and
 * `aria-activedescendant` of a `Combobox` keeps naming an option in the
 * document. Each kept option renders at its true position.
 *
 * With `getOptionId`, registers a keyboard-navigable item source with the
 * nearest roving owner (`Listbox`, `Combobox`, `CommandPalette`). Arrow /
 * type-ahead then navigate by index and scroll the target into the window,
 * reaching options outside it. Without it, keyboard navigation stays DOM-only, capped at the
 * rendered window (the pre-existing behavior).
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

	const getItemKey = useCallback(
		(index: number) => (getOptionId ? getOptionId(items[index] as T, index) : index),
		[items, getOptionId],
	)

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

	// The option that holds focus and the active option stay mounted out of
	// view, so a scroll does not drop the focus or the highlight.
	const keep = useVirtualKeep(containerRef, items.length, getItemKey)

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
	const getKey = useStableEvent((index: number) => getOptionId?.(items[index] as T, index) ?? '')

	const isIndexDisabled = useStableEvent(
		(index: number) => isDisabled?.(items[index] as T, index) ?? false,
	)

	const getIndexText = useStableEvent(
		(index: number) => getTextValue?.(items[index] as T, index) ?? '',
	)

	const hasOptionId = getOptionId !== undefined

	const hasIsDisabled = isDisabled !== undefined

	const hasTextValue = getTextValue !== undefined

	const source = useMemo<VirtualItemSource | null>(() => {
		if (!hasOptionId) return null

		return {
			count: items.length,
			getKey,
			isDisabled: hasIsDisabled ? isIndexDisabled : undefined,
			getTextValue: hasTextValue ? getIndexText : undefined,
			scrollToIndex,
		}
	}, [
		items,
		hasOptionId,
		getKey,
		hasIsDisabled,
		isIndexDisabled,
		hasTextValue,
		getIndexText,
		scrollToIndex,
	])

	const registryRef = use(VirtualItemSourceContext)

	useEffect(() => {
		if (!registryRef) return

		registryRef.current = source

		return () => {
			registryRef.current = null
		}
	}, [registryRef, source])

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

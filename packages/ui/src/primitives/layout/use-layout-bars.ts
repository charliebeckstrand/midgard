'use client'

import { useState } from 'react'
import { getScroller } from '../../utilities/get-scroller'
import { markStickyBar } from '../../utilities/sticky-cover'

/** The ref callback and the measure that {@link useLayoutBars} gives. @internal */
export type LayoutBars = {
	/** The ref of a bar that sticks at some widths. */
	bar: (node: HTMLElement | null) => (() => void) | undefined
	/**
	 * Measures the bars again. Call it when a bar starts or stops to stick and
	 * keeps its size, because no resize then tells the layout about the change.
	 */
	measure: () => void
}

/**
 * The height from the top of the scroller that a bar covers, or 0 when it does
 * not stick. The bottom margin of the bar counts. A bar can paint no fill in its
 * margin, so that an outset focus ring below the bar shows there. An element
 * that stops under the bar then has its ring in the margin too.
 */
function measureCover(bar: HTMLElement): number {
	const style = getComputedStyle(bar)

	if (style.position !== 'sticky' && style.position !== 'fixed') return 0

	const top = Number.parseFloat(style.top)

	if (Number.isNaN(top)) return 0

	return top + bar.getBoundingClientRect().height + Number.parseFloat(style.marginBottom)
}

/**
 * The scroller of `bar`: the nearest box around it that scrolls, or the root
 * of the document, whose `scroll-padding` is the `scroll-padding` of the page.
 */
function findBarScroller(bar: HTMLElement): HTMLElement {
	return getScroller(bar.parentElement) ?? bar.ownerDocument.documentElement
}

function createBars(): LayoutBars {
	const bars = new Set<HTMLElement>()

	// A bar shows, hides, or sticks at a breakpoint, and each of those changes
	// its size.
	let observer: ResizeObserver | undefined

	// The scroller whose padding is the cover of the bars. The scroller clears
	// only a padding that it wrote, so a scroller with no bar that sticks keeps
	// the `scroll-padding` of its consumer.
	let padded: HTMLElement | null = null

	const clear = () => {
		if (padded) padded.style.scrollPaddingTop = ''

		padded = null
	}

	const measure = () => {
		let cover = 0

		let scroller: HTMLElement | null = null

		for (const bar of bars) {
			const covers = measureCover(bar)

			markStickyBar(bar, covers > 0)

			if (covers > cover) {
				cover = covers

				scroller = findBarScroller(bar)
			}
		}

		if (scroller !== padded) clear()

		if (!scroller) return

		scroller.style.scrollPaddingTop = `${cover}px`

		padded = scroller
	}

	return {
		bar: (node) => {
			if (!node) return

			bars.add(node)

			observer ??= typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)

			observer?.observe(node)

			measure()

			return () => {
				bars.delete(node)

				markStickyBar(node, false)

				observer?.unobserve(node)

				measure()
			}
		},
		measure,
	}
}

/**
 * Names the edge that the sticky bars of a layout cover, as the top
 * `scroll-padding` of their scroller: the page, or the nearest box around the
 * layout that scrolls. A scroll into view, a jump to
 * an anchor, and the flight of a `Lightbox` photo then keep clear of the bars.
 * It also marks each bar that sticks with `markStickyBar`, so a floating panel
 * whose reference is under a bar hides.
 * The padding follows the bar that sticks at the current width, and it clears
 * when the last bar unmounts.
 *
 * @internal
 */
export function useLayoutBars(): LayoutBars {
	const [bars] = useState(createBars)

	return bars
}

'use client'

import { useState } from 'react'
import { markStickyBar } from '../../utilities/sticky-cover'

/** The ref callbacks that {@link useLayoutBars} gives. @internal */
export type LayoutBars = {
	/** The ref of the scroller of the layout, which takes the scroll padding. */
	scroller: (node: HTMLElement | null) => (() => void) | undefined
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

function createBars(): LayoutBars {
	const bars = new Set<HTMLElement>()

	let scroller: HTMLElement | null = null

	let observer: ResizeObserver | undefined

	// Whether the padding of the scroller is the cover of the bars. The scroller
	// clears only a padding that it wrote, so a scroller with no bar that sticks
	// keeps the `scroll-padding` of its consumer.
	let padded = false

	const measure = () => {
		if (!scroller) return

		let cover = 0

		for (const bar of bars) {
			const covers = measureCover(bar)

			markStickyBar(bar, covers > 0)

			cover = Math.max(cover, covers)
		}

		if (cover > 0) {
			scroller.style.scrollPaddingTop = `${cover}px`

			padded = true
		} else if (padded) {
			scroller.style.scrollPaddingTop = ''

			padded = false
		}
	}

	return {
		scroller: (node) => {
			if (!node) return

			scroller = node

			// A bar shows, hides, or sticks at a breakpoint, and each of those
			// changes its size.
			observer = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(measure)

			for (const bar of bars) observer?.observe(bar)

			measure()

			return () => {
				observer?.disconnect()

				observer = undefined

				if (padded) node.style.scrollPaddingTop = ''

				padded = false

				scroller = null
			}
		},
		bar: (node) => {
			if (!node) return

			bars.add(node)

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
 * `scroll-padding` of the scroller of the layout. A scroll into view, a jump to
 * an anchor, and the flight of a `Lightbox` photo then keep clear of the bars.
 * It also marks each bar that sticks with `markStickyBar`, so a floating panel
 * whose reference is under a bar hides.
 * The padding follows the bar that sticks at the current width, and it clears
 * when the layout unmounts.
 *
 * @internal
 */
export function useLayoutBars(): LayoutBars {
	const [bars] = useState(createBars)

	return bars
}

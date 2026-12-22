import { getScroller } from '../../utilities/get-scroller'
import { markStickyBar } from '../../utilities/sticky-cover'

/** The ref callback and the measure of {@link layoutBars}. @internal */
export type LayoutBars = {
	/** The ref of a bar that sticks at some widths. */
	bar: (node: HTMLElement | null) => (() => void) | undefined
	/**
	 * Measures the bars again. Call it when a bar starts or stops to stick and
	 * keeps its size, because no resize then tells the store about the change.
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

// Every sticky bar on the page. The bars of two layouts can share one scroller,
// so one store writes its padding.
const bars = new Set<HTMLElement>()

// The scrollers whose padding is the cover of their bars. The store clears only
// a padding that it wrote, so a scroller with no bar that sticks keeps the
// `scroll-padding` of its consumer.
let padded: ReadonlySet<HTMLElement> = new Set()

// A bar shows, hides, or sticks at a breakpoint, and each of those changes its
// size.
let observer: ResizeObserver | undefined

function measure() {
	const covers = new Map<HTMLElement, number>()

	for (const bar of bars) {
		const cover = measureCover(bar)

		markStickyBar(bar, cover > 0)

		if (cover === 0) continue

		const scroller = findBarScroller(bar)

		covers.set(scroller, Math.max(cover, covers.get(scroller) ?? 0))
	}

	for (const scroller of padded) {
		if (!covers.has(scroller)) scroller.style.scrollPaddingTop = ''
	}

	for (const [scroller, cover] of covers) scroller.style.scrollPaddingTop = `${cover}px`

	padded = new Set(covers.keys())
}

function bar(node: HTMLElement | null) {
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
}

/**
 * Names the edge that the sticky bars of the layouts cover, as the top
 * `scroll-padding` of their scroller: the page, or the nearest box around the
 * layout that scrolls. A scroll into view, a jump to
 * an anchor, and the flight of a `Lightbox` photo then keep clear of the bars.
 * It also marks each bar that sticks with `markStickyBar`, so a floating panel
 * whose reference is under a bar hides.
 * The padding follows the bars that stick at the current width. The bar that
 * covers the most gives the padding of a scroller, also when the bars are in two
 * layouts. The padding clears when the last bar of the scroller unmounts.
 *
 * @internal
 */
export const layoutBars: LayoutBars = { bar, measure }

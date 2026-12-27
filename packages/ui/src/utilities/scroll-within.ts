import { getScroller } from './get-scroller'

/** Where a node must land within the scroller, per axis. Mirrors native `scrollIntoView`. */
type ScrollAlignment = 'start' | 'center' | 'end' | 'nearest'

/** Options for {@link scrollWithin}: the motion of the scroll and the alignment on each axis. */
export type ScrollWithinOptions = {
	/**
	 * How the scroller moves to the node, as in native `scrollIntoView`.
	 * @defaultValue 'auto'
	 */
	behavior?: ScrollBehavior
	/**
	 * Block-axis (vertical) alignment.
	 * @defaultValue 'nearest'
	 */
	block?: ScrollAlignment
	/**
	 * Inline-axis (horizontal) alignment. Omitted means the horizontal scroll position is
	 * left alone, which is every caller that only ever scrolls a list.
	 */
	inline?: ScrollAlignment
	/**
	 * Whether the node stays clear of the `scroll-padding` of the scroller, as in native
	 * `scrollIntoView`. A scroll fade also sets that padding, and a node under a fade shows. A
	 * control that scrolls on a press thus leaves it off, or it can move out from under the pointer.
	 * @defaultValue false
	 */
	clearPadding?: boolean
	/**
	 * The part of the node that must show when the node is taller than the scroller, such as
	 * the line of the caret. It gives the top and the bottom edge, in pixels from the top of
	 * the layout viewport. A node that fits ignores it.
	 */
	keep?: { top: number; bottom: number } | null
}

/**
 * Scroll position that shows as much of a node as the viewport holds, with the
 * smallest move. The result is `undefined` when the node is fully visible, or when it
 * covers the full viewport. `slack` is the viewport less the node, so it is negative for
 * a node that is taller than the viewport.
 */
function resolveNearest(offset: number, slack: number, currentScroll: number): number | undefined {
	const startOut = offset < 0

	const endOut = offset > slack

	if (startOut === endOut) return undefined

	// A node that fits aligns the edge that is out. A taller node aligns the edge that is in.
	const toStart = slack < 0 ? endOut : startOut

	return currentScroll + (toStart ? offset : offset - slack)
}

/**
 * Scroll position that puts `offset` at `alignment` along one axis. The result is
 * `undefined` when the axis was not asked for, or when `'nearest'` finds that the node is
 * fully visible or covers the full viewport.
 *
 * @internal
 */
function resolveOffset(
	alignment: ScrollAlignment | undefined,
	offset: number,
	nodeSize: number,
	viewportSize: number,
	currentScroll: number,
): number | undefined {
	if (!alignment) return undefined

	const slack = viewportSize - nodeSize

	switch (alignment) {
		case 'start':
			return currentScroll + offset
		case 'center':
			return currentScroll + offset - slack / 2
		case 'end':
			return currentScroll + offset - slack
		default:
			return resolveNearest(offset, slack, currentScroll)
	}
}

/** The length of a computed `scroll-margin` or `scroll-padding` side, in px. An empty value and `auto` are 0. */
function parseSide(value: string) {
	return Number.parseFloat(value) || 0
}

/**
 * Scrolls `node` into view within `scroller` per `block`/`inline`. An axis left out keeps its
 * scroll position. Use it when the caller already owns the scroller. An ancestor walk could
 * reach past it and scroll an outer container. As native `scrollIntoView` does, the scroll
 * aligns the box of the node with its `scroll-margin` added.
 *
 * @internal
 */
export function scrollNodeWithin(
	scroller: HTMLElement,
	node: HTMLElement,
	options: ScrollWithinOptions,
) {
	const { behavior = 'auto', block, inline, clearPadding = false, keep } = options

	const style = getComputedStyle(node)

	const rect = node.getBoundingClientRect()

	const marginTop = parseSide(style.scrollMarginTop)

	const marginLeft = parseSide(style.scrollMarginLeft)

	const nodeRect = {
		top: rect.top - marginTop,
		left: rect.left - marginLeft,
		height: rect.height + marginTop + parseSide(style.scrollMarginBottom),
		width: rect.width + marginLeft + parseSide(style.scrollMarginRight),
	}

	const scrollerRect = scroller.getBoundingClientRect()

	const scrollerStyle = getComputedStyle(scroller)

	const readPadding = (value: string) => (clearPadding ? parseSide(value) : 0)

	const paddingTop = readPadding(scrollerStyle.scrollPaddingTop)

	const paddingLeft = readPadding(scrollerStyle.scrollPaddingLeft)

	// scrollTop/clientHeight are padding-box metrics while the rect edges are
	// border-box; subtract the leading border so a bordered scroller doesn't
	// overstate the offset and over-scroll.
	const roomTop = scrollerRect.top + scroller.clientTop + paddingTop

	const roomHeight =
		scroller.clientHeight - paddingTop - readPadding(scrollerStyle.scrollPaddingBottom)

	let top = resolveOffset(
		block,
		nodeRect.top - roomTop,
		nodeRect.height,
		roomHeight,
		scroller.scrollTop,
	)

	if (keep && nodeRect.height > roomHeight) {
		// The scroll to the node comes first, and the part moves with it.
		const aligned = top ?? scroller.scrollTop

		const offset = keep.top - roomTop - (aligned - scroller.scrollTop)

		top = resolveNearest(offset, roomHeight - (keep.bottom - keep.top), aligned) ?? top
	}

	const left = resolveOffset(
		inline,
		nodeRect.left - scrollerRect.left - scroller.clientLeft - paddingLeft,
		nodeRect.width,
		scroller.clientWidth - paddingLeft - readPadding(scrollerStyle.scrollPaddingRight),
		scroller.scrollLeft,
	)

	if (top === undefined && left === undefined) return

	// An axis that was not requested is `undefined`, and passing it is the same as omitting
	// it: `ScrollToOptions.top`/`left` are optional WebIDL members with no default, so an
	// undefined value is treated as absent and the algorithm keeps the current offset for
	// that axis. Verified in-browser: a horizontal reveal does not reset `scrollTop`.
	scroller.scrollTo({ top, left, behavior })
}

/**
 * Scrolls `node` into view within its nearest scrollable ancestor, and leaves
 * each outer scroller as it is. The options mirror `block`, `inline`, and
 * `behavior` of native `scrollIntoView`.
 *
 * The walk stops at the first ancestor that overflows on a requested axis, and
 * at a clip (`overflow: hidden` or `clip`). Thus a node in a wrapper that does
 * not overflow never scrolls the page. `inline` is opt in: with no `inline`,
 * the horizontal position does not change. A `null` node does nothing.
 *
 * @internal
 */
export function scrollWithin(node: HTMLElement | null, options: ScrollWithinOptions = {}) {
	if (!node) return

	const { block = 'nearest', inline } = options

	// The scroller must overflow now: scrollTo no-ops on a wrapper that does not.
	// An ancestor that clips a requested axis ends the walk, because a further
	// walk would scroll an outer container that the caller never meant to touch.
	// One scroller serves both axes, so when the vertical and horizontal
	// scrollers are different ancestors, the nearer one wins.
	const scroller = getScroller(node.parentElement, {
		inline: inline !== undefined,
		overflowing: true,
		stopAtClip: true,
	})

	if (scroller) scrollNodeWithin(scroller, node, { ...options, block })
}

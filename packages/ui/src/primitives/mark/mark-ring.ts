import { k } from '../../recipes/kata/mark'
import { lastKeyTarget } from '../../utilities/last-input'
import { FORCED_COLORS_QUERY, matchesMediaQuery } from '../../utilities/media-query'
import { alignHue } from '../focus/focus-hue'
import type { Box, MarkCorners, TravelFrame } from './mark-springs'
import { measureCorners } from './mark-springs'

/**
 * The focus ring that one travel carries. The travel gives each frame to
 * `paint`, and calls `rest` when the mark rests or stops.
 *
 * @internal
 */
export type MarkRing = { paint: (frame: TravelFrame) => void; rest: () => void }

/** The marks that carry a ring now, so that a mark that takes its own handoff carries it on. */
const carriers = new WeakSet<Element>()

/**
 * Whether `marker` carries the focus ring of its item now (`rideRing`).
 *
 * @internal
 */
export function carriesRing(marker: Element): boolean {
	return carriers.has(marker)
}

/** The distance in px from each edge of the box of a mark at rest to the outer edge of the ring. */
type Edges = { left: number; top: number; right: number; bottom: number }

/** The handoff that a mark travels from, as `rideRing` reads it. */
type RingHandoff = { marker: Element; item: Element; ring: boolean }

/**
 * Whether the focus came to the item of `marker` with the mark: the key that
 * moves the mark was in the item that the mark leaves. A mark that takes its
 * own handoff, as under StrictMode, carries the ring on when it carried it.
 */
function cameWithMark(marker: HTMLElement, handoff: RingHandoff): boolean {
	if (handoff.marker === marker) return handoff.ring

	const key = lastKeyTarget()

	return key instanceof Node && handoff.item.contains(key)
}

/**
 * The element in `item` that has the keyboard focus and paints its ring with a
 * solid outline, as `sen.focus.ring` does, or `null`.
 */
function findOutlined(item: Element): HTMLElement | null {
	const focused = item.ownerDocument.activeElement

	if (!(focused instanceof HTMLElement) || !item.contains(focused)) return null

	if (!focused.matches(':focus-visible')) return null

	const style = getComputedStyle(focused)

	return style.outlineStyle === 'solid' && Number.parseFloat(style.outlineWidth) > 0
		? focused
		: null
}

/**
 * Lets a mark that travels carry the focus ring of its item, so that the ring
 * and the mark arrive together. The mark carries the ring when the key that
 * moves the mark moves the focus with it: the reader pressed the key in the
 * item that the mark leaves, and the focus is now in the item of `marker`, as
 * an arrow key in a Segment does. Each other focus stays native and paints
 * at once, such as a focus that came to the item before the mark, or a focus
 * in an item with no mark.
 *
 * The focused element must paint its ring with a solid outline, as
 * `sen.focus.ring` does. The outline hides while the mark travels, and a box
 * after the mark in its item paints the same ring around the mark, in the
 * focus colors (`sen.focus.carried`). The box takes the frame of the mark with
 * no scale, so the ring keeps the width, the gap, and the corners of the
 * outline on the screen. When the mark rests, the box goes away and the
 * outline shows again, at the same place. Under forced colors, the outline
 * stays.
 *
 * @param marker - The mark that travels.
 * @param handoff - The mark that left, its item, and whether it carried a ring.
 * @param to - The box of the mark at rest.
 * @param toCorners - The corners of the mark at rest.
 * @returns The ring, or `undefined` when the mark carries no ring.
 * @internal
 */
export function rideRing(
	marker: HTMLElement,
	handoff: RingHandoff,
	to: Box,
	toCorners: MarkCorners,
): MarkRing | undefined {
	const item = marker.parentElement

	if (item === null || matchesMediaQuery(FORCED_COLORS_QUERY)) return undefined

	if (!cameWithMark(marker, handoff)) return undefined

	const focused = findOutlined(item)

	if (focused === null) return undefined

	const style = getComputedStyle(focused)

	const width = Number.parseFloat(style.outlineWidth)

	// The outer edge of an outline is its offset and its width past the box.
	const grow = (Number.parseFloat(style.outlineOffset) || 0) + width

	const box = focused.getBoundingClientRect()

	const edges: Edges = {
		left: to.left - box.left + grow,
		top: to.top - box.top + grow,
		right: box.right + grow - to.left - to.width,
		bottom: box.bottom + grow - to.top - to.height,
	}

	// An outline follows the radius of its box, grown to its outer edge, and a
	// square box keeps a square ring. Each corner of the ring is the corner of
	// the mark in the frame, and the difference at rest.
	const shift = measureCorners(focused, box).map(
		(corner, index) => (corner > 0 ? corner + grow : 0) - (toCorners[index] ?? 0),
	)

	// The mark and the box share their containing block, the item. The layout
	// box of the mark leaves out the transform of the travel.
	const origin = { left: marker.offsetLeft - to.left, top: marker.offsetTop - to.top }

	const ring = marker.ownerDocument.createElement('span')

	ring.dataset.slot = 'mark-ring'

	ring.className = k().ring

	ring.style.borderWidth = `${width}px`

	marker.after(ring)

	carriers.add(marker)

	const outline = focused.style.outlineStyle

	focused.style.outlineStyle = 'none'

	// The ring paints in the frame of the travel, so its hue starts in phase
	// with each other ring before its first frame (`alignHue`).
	alignHue(ring)

	const paint = ({ box: frame, corners }: TravelFrame) => {
		ring.style.left = `${origin.left + frame.left - edges.left}px`

		ring.style.top = `${origin.top + frame.top - edges.top}px`

		ring.style.width = `${frame.width + edges.left + edges.right}px`

		ring.style.height = `${frame.height + edges.top + edges.bottom}px`

		ring.style.borderRadius = corners
			.map((corner, index) => `${Math.max(corner + (shift[index] ?? 0), 0)}px`)
			.join(' ')
	}

	const rest = () => {
		focused.removeEventListener('blur', rest)

		ring.remove()

		carriers.delete(marker)

		focused.style.outlineStyle = outline
	}

	// A focus that leaves the item takes its ring off the mark at once.
	focused.addEventListener('blur', rest)

	return { paint, rest }
}

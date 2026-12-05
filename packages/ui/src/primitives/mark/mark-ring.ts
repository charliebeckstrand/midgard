import { k } from '../../recipes/kata/mark'
import { lastKeyTarget } from '../../utilities/last-input'
import { FORCED_COLORS_QUERY, matchesMediaQuery } from '../../utilities/media-query'
import { alignHue } from '../focus/focus-hue'
import {
	type Box,
	type MarkCorners,
	measureCorners,
	scaledRadius,
	type TravelFrame,
} from './mark-springs'

/**
 * The focus ring that one travel carries. The travel gives each frame and the
 * scale of the mark in that frame to `paint`, and calls `rest` when the mark
 * rests or stops.
 *
 * @internal
 */
export type MarkRing = {
	paint: (frame: TravelFrame, sx: number, sy: number) => void
	rest: () => void
}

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

/**
 * Lets a mark that travels carry the focus ring of its item, so that the ring
 * and the mark arrive together. The mark carries the ring when the key that
 * moves the mark moves the focus with it: the reader pressed the key in the
 * item that the mark leaves, and the focus is now in the item of `marker`, as
 * an arrow key in a Segment does. Each other focus stays native and paints
 * at once, such as a focus that came to the item before the mark, or a focus
 * in an item with no mark. A mark that takes its own handoff, as under
 * StrictMode, carries the ring on when it carried it.
 *
 * The focused element must paint its ring with an outline, as `sen.focus.ring`
 * does. The ring hides its outline while the mark travels, and an element
 * that `marker` holds paints the same ring around the mark. The ring keeps
 * the width, the gap, and the corners of the outline on the screen in each
 * frame, so the scale of the travel does not change its width. When the mark
 * rests, the element goes away and the outline shows again, at the same
 * place. Under forced colors, the outline stays.
 *
 * @param marker - The mark that travels.
 * @param handoff - The item of the mark that left, and whether that mark
 * carried a ring.
 * @param to - The box of the mark at rest.
 * @param toCorners - The corners of the mark at rest.
 * @returns The ring, or `undefined` when the mark carries no ring.
 * @internal
 */
export function rideRing(
	marker: HTMLElement,
	handoff: { item: Element; ring: boolean },
	to: Box,
	toCorners: MarkCorners,
): MarkRing | undefined {
	const item = marker.parentElement

	const active = marker.ownerDocument.activeElement

	const key = lastKeyTarget()

	if (item === null || !(active instanceof HTMLElement) || !item.contains(active)) return undefined

	// A function declaration does not keep the narrowing of `active`.
	const focused: HTMLElement = active

	const moved = key instanceof Node && handoff.item.contains(key)

	if (!(moved || handoff.ring)) return undefined

	if (!focused.matches(':focus-visible') || matchesMediaQuery(FORCED_COLORS_QUERY)) return undefined

	const style = getComputedStyle(focused)

	const width = Number.parseFloat(style.outlineWidth)

	if (style.outlineStyle === 'none' || !(width > 0)) return undefined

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

	const ring = marker.ownerDocument.createElement('span')

	ring.dataset.slot = 'mark-ring'

	ring.className = k().ring

	marker.append(ring)

	carriers.add(marker)

	const outline = focused.style.outlineStyle

	focused.style.outlineStyle = 'none'

	// The ring paints in the frame of the travel, so its hue starts in phase
	// with each other ring before its first frame (`alignHue`).
	alignHue(ring)

	function paint({ corners }: TravelFrame, sx: number, sy: number) {
		if (sx <= 0 || sy <= 0) return

		ring.style.inset = `${-edges.top / sy}px ${-edges.right / sx}px ${-edges.bottom / sy}px ${-edges.left / sx}px`

		ring.style.borderWidth = `${width / sy}px ${width / sx}px`

		const outer = corners.map((corner, index) => Math.max(corner + (shift[index] ?? 0), 0))

		ring.style.borderRadius = scaledRadius(outer, sx, sy)
	}

	function rest() {
		focused.removeEventListener('blur', rest)

		ring.remove()

		carriers.delete(marker)

		focused.style.outlineStyle = outline
	}

	// A focus that leaves the item takes its ring off the mark at once.
	focused.addEventListener('blur', rest)

	return { paint, rest }
}

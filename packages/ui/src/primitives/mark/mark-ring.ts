import { k } from '../../recipes/kata/mark'
import { lastKeyTarget } from '../../utilities/last-input'
import { FORCED_COLORS_QUERY, matchesMediaQuery } from '../../utilities/media-query'
import { alignHue } from '../focus/focus-hue'
import type { Box, MarkCorners, TravelFrame } from './mark-springs'
import { measureCorners } from './mark-springs'

/**
 * A box that follows one travel: the focus ring that the mark carries
 * (`rideRing`), or the outline of the mark (`holdOutline`). The travel gives
 * each frame to `paint`, and calls `rest` when the mark rests or stops.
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

/** The distance in px from each edge of the box of a mark at rest to the outer edge of the box that follows it. */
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
 * The shape of a ring around the box `to` of a mark at rest: the distance of
 * each edge of the ring, and the difference of each corner from the corner of
 * the mark.
 */
type RingShape = { edges: Edges; shift: number[] }

/**
 * The shape of the outline of `element`. The outer edge of an outline is its
 * offset and its width past the box of the element. An outline follows the
 * radius of its box, grown to its outer edge, and a square box keeps a square
 * ring.
 */
function outlineShape(element: HTMLElement, to: Box, toCorners: MarkCorners): RingShape {
	const style = getComputedStyle(element)

	const grow = (Number.parseFloat(style.outlineOffset) || 0) + Number.parseFloat(style.outlineWidth)

	const box = element.getBoundingClientRect()

	return {
		edges: {
			left: to.left - box.left + grow,
			top: to.top - box.top + grow,
			right: box.right + grow - to.left - to.width,
			bottom: box.bottom + grow - to.top - to.height,
		},
		shift: measureCorners(element, box).map(
			(corner, index) => (corner > 0 ? corner + grow : 0) - (toCorners[index] ?? 0),
		),
	}
}

/**
 * Puts `box` after `marker`, and gives the function that puts it around each
 * frame of the travel of the mark, in its shape. The box takes the
 * frame with no scale, so its stroke keeps its width on the screen. Each
 * corner of the box is the corner of the mark in the frame, and the
 * difference at rest.
 */
function followFrame(
	marker: HTMLElement,
	box: HTMLElement,
	to: Box,
	{ edges, shift }: RingShape,
): (frame: TravelFrame) => void {
	// The mark and the box share their containing block, the item. The layout
	// box of the mark leaves out the transform of the travel.
	const origin = { left: marker.offsetLeft - to.left, top: marker.offsetTop - to.top }

	marker.after(box)

	return ({ box: frame, corners }) => {
		box.style.left = `${origin.left + frame.left - edges.left}px`

		box.style.top = `${origin.top + frame.top - edges.top}px`

		box.style.width = `${frame.width + edges.left + edges.right}px`

		box.style.height = `${frame.height + edges.top + edges.bottom}px`

		box.style.borderRadius = corners
			.map((corner, index) => `${Math.max(corner + (shift[index] ?? 0), 0)}px`)
			.join(' ')
	}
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

	const ring = marker.ownerDocument.createElement('span')

	ring.dataset.slot = 'mark-ring'

	ring.className = k().ring

	ring.style.borderWidth = getComputedStyle(focused).outlineWidth

	const paint = followFrame(marker, ring, to, outlineShape(focused, to, toCorners))

	const outline = focused.style.outlineStyle

	focused.style.outlineStyle = 'none'

	carriers.add(marker)

	// The ring paints in the frame of the travel, so its hue starts in phase
	// with each other ring before its first frame (`alignHue`).
	alignHue(ring)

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

/**
 * Paints the outline of `marker` on a box that follows the mark while it
 * travels, so that the outline keeps its width and its gap on the screen. The
 * mark moves with a scale, and a scale changes the width of an outline on
 * each axis by its own factor, which no counter-scale of the outline can undo.
 * A mark that marks its item with an outline, such as the ring of the current
 * thumbnail of a Lightbox, and each mark under forced colors
 * (`sen.forced.outline`), has one.
 *
 * The outline of the mark hides while the box shows. The box takes the
 * style, the width, and the stacking of the outline, and the
 * shape and the color of the outline around the mark in each frame. When the mark rests,
 * the box goes away and the outline shows again, at the same place.
 *
 * Call it after the mark gets `data-traveling`, so the box takes the stacking
 * of the mark while it travels.
 *
 * @param marker - The mark that travels.
 * @param to - The box of the mark at rest.
 * @param toCorners - The corners of the mark at rest.
 * @returns The outline, or `undefined` when the mark has no outline.
 * @internal
 */
export function holdOutline(
	marker: HTMLElement,
	to: Box,
	toCorners: MarkCorners,
): MarkRing | undefined {
	if (marker.parentElement === null) return undefined

	// A mark whose hue turns, such as an aurora mark, gives the hue of the
	// document from the first frame (`alignHue`).
	alignHue(marker)

	const style = getComputedStyle(marker)

	const width = Number.parseFloat(style.outlineWidth)

	if (style.outlineStyle === 'none' || !(width > 0)) return undefined

	const box = marker.ownerDocument.createElement('span')

	box.dataset.slot = 'mark-outline'

	box.className = k().outline

	box.style.borderWidth = style.outlineWidth

	// The `::before` of the box paints the border, from the outer edge of the box.
	box.style.setProperty('--mark-outline-width', style.outlineWidth)

	box.style.borderStyle = style.outlineStyle

	box.style.zIndex = style.zIndex

	const follow = followFrame(marker, box, to, outlineShape(marker, to, toCorners))

	const outline = marker.style.outlineStyle

	marker.style.outlineStyle = 'none'

	return {
		paint(frame) {
			// The color can turn while the mark travels, so each frame reads it.
			box.style.borderColor = style.outlineColor

			follow(frame)
		},
		rest() {
			box.remove()

			marker.style.outlineStyle = outline
		},
	}
}

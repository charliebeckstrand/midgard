import { k } from '../../recipes/kata/mark'
import { FORCED_COLORS_QUERY, matchesMediaQuery } from '../../utilities/media-query'
import { alignHue } from '../focus/focus-hue'
import type { Box, MarkCorners, TravelFrame } from './mark-springs'
import { isEmpty } from './mark-springs'

/** The slot of a copy of a label, so that a selector of the items of a host does not find it. */
const COPY_SLOT = 'mark-ink'

/** A box that holds each area outside of a hole: far past each edge of a label. */
const OUTSIDE = 'M-100000,-100000 H100000 V100000 H-100000 Z'

/**
 * One label that a travel crosses, and its two copies: `rest` paints the ink
 * of a label that is not current outside the mark, and `mark` paints the ink
 * of the current label inside it.
 */
type Split = {
	label: HTMLElement
	rest: HTMLElement
	mark: HTMLElement
	/** The start corner of the label, from the start corner of the item of the mark. */
	offset: { left: number; top: number }
	/** The inline `opacity` of the label before the split, which the copies take and the label gets back. */
	opacity: string
}

/** The box of a label: on the screen, and in its containing block, where its copies go. */
type Place = { box: DOMRect; left: number; top: number }

/**
 * The split of the ink of the labels that one travel crosses. The travel gives
 * each frame to `paint`, and calls `rest` when the mark rests or stops.
 *
 * @internal
 */
export type MarkSplit = { paint: (frame: TravelFrame) => void; rest: () => void }

/** `value` to a hundredth of a px, so that each path stays short. */
function hundredths(value: number): number {
	return Math.round(value * 100) / 100
}

/**
 * The SVG path of a box with the corners `corners` (top left, top right,
 * bottom right, bottom left), in the space of the box of a label. The frame
 * of a travel holds each corner inside half of the short side of the box.
 */
function roundedPath(box: Box, corners: MarkCorners): string {
	const [tl, tr, br, bl] = corners.map(hundredths) as [number, number, number, number]

	const left = hundredths(box.left)

	const top = hundredths(box.top)

	const right = hundredths(box.left + box.width)

	const bottom = hundredths(box.top + box.height)

	return [
		`M${left + tl},${top}`,
		`H${right - tr}`,
		`A${tr},${tr} 0 0 1 ${right},${top + tr}`,
		`V${bottom - br}`,
		`A${br},${br} 0 0 1 ${right - br},${bottom}`,
		`H${left + bl}`,
		`A${bl},${bl} 0 0 1 ${left},${bottom - bl}`,
		`V${top + tl}`,
		`A${tl},${tl} 0 0 1 ${left + tl},${top}`,
		'Z',
	].join(' ')
}

/** Whether two boxes share an area. */
function meets(a: Box, b: Box): boolean {
	return (
		a.left < b.left + b.width &&
		b.left < a.left + a.width &&
		a.top < b.top + b.height &&
		b.top < a.top + a.height
	)
}

/**
 * The area that a mark can paint on a travel from `from` to `to`: the two
 * boxes and the area between them, with a margin of the longer side of the
 * two boxes. The stretch and the give of the spring stay inside the margin.
 */
function reach(from: Box, to: Box): Box {
	const margin = Math.max(from.width, from.height, to.width, to.height)

	const left = Math.min(from.left, to.left) - margin

	const top = Math.min(from.top, to.top) - margin

	const right = Math.max(from.left + from.width, to.left + to.width) + margin

	const bottom = Math.max(from.top + from.height, to.top + to.height) + margin

	return { left, top, width: right - left, height: bottom - top }
}

/**
 * A copy of `label` that paints over it: `inert`, hidden from the
 * accessibility tree, and with no `id`. Its slot is not the slot of the label,
 * so a selector of the items of a host does not find it. The `mark` copy has
 * `data-marked`, so it paints in the ink of the label on the mark. The
 * `rest` copy has no `data-marked`, so it paints in the ink of a label that
 * is not current. Each copy takes the inline `opacity` that the label had
 * before the split.
 */
function inkCopy(label: HTMLElement, ink: 'rest' | 'mark', opacity: string): HTMLElement {
	const copy = label.cloneNode(true) as HTMLElement

	for (const node of [copy, ...copy.querySelectorAll('[id]')]) node.removeAttribute('id')

	copy.removeAttribute('data-mark-ink')

	copy.setAttribute('data-slot', COPY_SLOT)

	copy.setAttribute('aria-hidden', 'true')

	copy.inert = true

	copy.style.opacity = opacity

	copy.style.position = 'absolute'

	copy.style.margin = '0'

	copy.style.pointerEvents = 'none'

	if (ink === 'mark') {
		copy.setAttribute('data-marked', '')

		return copy
	}

	copy.removeAttribute('data-marked')

	// The label hides during the split, so the copy of its ink at rest draws
	// the focus ring of the label. The copy takes the shape of the ring, and
	// the focus colors from a class, so that with the `aurora` Focus setting
	// its hue turns as the hue of the ring of the label does (`sen.focus.copied`).
	if (label.matches(':focus-visible')) {
		const ring = getComputedStyle(label)

		copy.classList.add(...k().ink.split(' '))

		copy.style.outlineWidth = ring.outlineWidth

		copy.style.outlineStyle = ring.outlineStyle

		copy.style.outlineOffset = ring.outlineOffset
	}

	return copy
}

/**
 * The place of `label`. Its copies are its siblings, so they have the same
 * containing block: the nearest positioned ancestor, which `offsetParent`
 * gives.
 */
function measurePlace(label: HTMLElement): Place {
	const box = label.getBoundingClientRect()

	const parent = label.offsetParent

	if (parent === null) return { box, left: 0, top: 0 }

	const base = parent.getBoundingClientRect()

	return {
		box,
		left: box.left - base.left - parent.clientLeft + parent.scrollLeft,
		top: box.top - base.top - parent.clientTop + parent.scrollTop,
	}
}

/** Puts `copy` at `place`, over its label. */
function place(copy: HTMLElement, { box, left, top }: Place): void {
	copy.style.left = `${left}px`

	copy.style.top = `${top}px`

	copy.style.width = `${box.width}px`

	copy.style.height = `${box.height}px`
}

/** The splits whose label React changed, as `records` give them. */
function changedSplits(splits: readonly Split[], records: readonly MutationRecord[]): Set<Split> {
	const changed = new Set<Split>()

	for (const record of records) {
		const split = splits.find(({ label }) => label.contains(record.target))

		if (split) changed.add(split)
	}

	return changed
}

/**
 * Splits the ink of each label of the mark scope `scope` that a travel of
 * `marker` crosses, at the edge of the mark. The travel goes from the box
 * `from` to the box `to` of the mark at rest. A label of the scope has
 * `data-mark-ink`, which holds the id of its scope (`useMarkLabel`), and
 * takes its ink on the mark from `data-marked`.
 *
 * Each label near the route gets two copies over it, and hides while they
 * show. In each frame, the copy with no `data-marked` shows only outside the
 * mark, and the copy with `data-marked` only inside it. Thus each glyph
 * changes its ink at the edge of the mark, with the corners of the mark, in
 * the same frame. The label still takes each press and hover. When React
 * changes a label, or the focus moves to it or from it, its copies follow.
 * When React removes a label, its copies go with it. The copies take the
 * inline `opacity` of the label, and the label gets it back at rest.
 *
 * Under forced colors, the mark has no fill, so no label splits.
 *
 * @returns The split, or `undefined` when no label splits.
 * @internal
 */
export function splitInk(
	marker: HTMLElement,
	scope: string,
	from: Box,
	to: Box,
): MarkSplit | undefined {
	const item = marker.parentElement

	if (item === null || matchesMediaQuery(FORCED_COLORS_QUERY)) return undefined

	return splitLabels(item, marker.getRootNode() as Document | ShadowRoot, scope, reach(from, to))
}

/**
 * Splits each label of `scope` in `root` whose box meets `area`, for a travel
 * of the mark of `item` (`splitInk`).
 */
function splitLabels(
	item: HTMLElement,
	root: Document | ShadowRoot,
	scope: string,
	area: Box,
): MarkSplit | undefined {
	// Each place is read before the first copy goes in, so the reads cause one layout.
	const base = item.getBoundingClientRect()

	const labels = root.querySelectorAll<HTMLElement>(`[data-mark-ink="${CSS.escape(scope)}"]`)

	const found = Array.from(labels).flatMap((label) => {
		const spot = measurePlace(label)

		return isEmpty(spot.box) || !meets(spot.box, area) ? [] : [{ label, spot }]
	})

	if (found.length === 0) return undefined

	const splits: Split[] = found.map(({ label, spot }) => {
		const opacity = label.style.opacity

		const rest = inkCopy(label, 'rest', opacity)

		const mark = inkCopy(label, 'mark', opacity)

		place(rest, spot)

		place(mark, spot)

		label.after(rest, mark)

		// The ring of a copy paints in the frame of the travel, so its hue starts
		// in phase with each other ring before its first frame (`alignHue`).
		alignHue(rest)

		const offset = { left: spot.box.left - base.left, top: spot.box.top - base.top }

		return { label, rest, mark, offset, opacity }
	})

	// The label hides after each copy reads its focus ring. It keeps its box,
	// so it still takes each press.
	for (const { label } of splits) label.style.opacity = '0'

	let last: TravelFrame | undefined

	let rested = false

	function clip(split: Split, frame: TravelFrame) {
		const { box, corners } = frame

		const hole = roundedPath(
			{
				left: box.left - base.left - split.offset.left,
				top: box.top - base.top - split.offset.top,
				width: box.width,
				height: box.height,
			},
			corners,
		)

		split.mark.style.clipPath = `path('${hole}')`

		split.rest.style.clipPath = `path(evenodd, '${OUTSIDE} ${hole}')`
	}

	// A label that changes during the travel gets new copies: a change by
	// React, or a move of the focus, which the ring of the copy follows. A
	// change can move each label, so each copy takes the new place of its
	// label. The frame stays in the place of the item at the start of the
	// travel.
	function copyAgain(changed: ReadonlySet<Split>) {
		if (changed.size === 0) return

		for (const split of changed) {
			// React can write the opacity of the label during the travel, as a
			// `style` prop that changes does. The copies take the new value, and
			// the label hides again.
			if (split.label.style.opacity !== '0') {
				split.opacity = split.label.style.opacity

				split.label.style.opacity = '0'
			}

			const rest = inkCopy(split.label, 'rest', split.opacity)

			const mark = inkCopy(split.label, 'mark', split.opacity)

			split.rest.replaceWith(rest)

			split.mark.replaceWith(mark)

			alignHue(rest)

			split.rest = rest

			split.mark = mark
		}

		// The writes above are not a change of the label.
		observer.takeRecords()

		const now = item.getBoundingClientRect()

		const spots = splits.map(({ label }) => measurePlace(label))

		splits.forEach((split, index) => {
			const spot = spots[index] ?? measurePlace(split.label)

			place(split.rest, spot)

			place(split.mark, spot)

			split.offset = { left: spot.box.left - now.left, top: spot.box.top - now.top }

			if (last) clip(split, last)
		})
	}

	// React can remove a label during the travel, and keep its parent, as a
	// stepper does with the glyph of a step that turns invalid. Its copies then
	// go with it. A removed parent takes the copies with it.
	function dropRemoved() {
		for (const split of splits.filter(({ label }) => !label.isConnected)) {
			split.rest.remove()

			split.mark.remove()

			splits.splice(splits.indexOf(split), 1)
		}
	}

	const observer = new MutationObserver((records) => {
		dropRemoved()

		copyAgain(changedSplits(splits, records))
	})

	for (const { label } of splits) {
		observer.observe(label, {
			subtree: true,
			childList: true,
			characterData: true,
			attributes: true,
		})

		if (label.parentNode) observer.observe(label.parentNode, { childList: true })
	}

	// The focus moves to its target before `focusin`, so the copies of the
	// label that takes it and of the label that loses it read the new state.
	const refocus = (event: Event) => {
		const { target, relatedTarget } = event as FocusEvent

		const holds = (label: HTMLElement, node: EventTarget | null) =>
			node instanceof Node && label.contains(node)

		copyAgain(
			new Set(splits.filter(({ label }) => holds(label, target) || holds(label, relatedTarget))),
		)
	}

	root.addEventListener('focusin', refocus)

	return {
		paint(frame) {
			last = frame

			for (const split of splits) clip(split, frame)
		},
		rest() {
			if (rested) return

			rested = true

			observer.disconnect()

			root.removeEventListener('focusin', refocus)

			for (const { label, rest, mark, opacity } of splits) {
				rest.remove()

				mark.remove()

				label.style.opacity = opacity
			}
		},
	}
}

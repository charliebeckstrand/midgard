import { mix } from 'motion'
import type { PageDim } from '../core/overlay/base'
import { HELD_DIM_ATTRIBUTE, PAGE_DIM_ATTRIBUTE, PAGE_DIM_SHARE } from '../core/overlay/base'
import type { Playing } from './motion-clock'
import { play } from './motion-clock'
import type { OverlayDim } from './overlay-dim'

/** The dim that one overlay gives to an element. */
type Mark = {
	dim: PageDim
	/** The share of the dim that the panel of the overlay leaves. */
	share: number
	/** Whether the panel moves, or is about to move. */
	held: boolean
}

/**
 * The marks of the overlays that dim the page. An element can be under more
 * than one overlay, such as the page under a Dialog over a Sheet, so each
 * element keeps the dim of each overlay that marks it. The element shows the
 * strongest of them. Thus the page is dim once, and the dim goes away when the
 * last overlay releases it. A panel that moves changes an element only when no
 * other overlay dims it more.
 */
const marks = new Map<Element, Set<Mark>>()

/** The travel of the filter of each element. The last overlay that starts one takes the element over. */
const travels = new WeakMap<Element, { playing: Playing; mark: Mark }>()

/** How much each dim covers of the page (`core/overlay/base.ts`). */
const strength: Record<PageDim, number> = { flat: 0.5, glass: 0.75 }

/** The root of an `Overlay`. The root paints nothing, and its panel is a child. */
const OVERLAY_ROOT = '[data-slot="overlay"]'

/** The time in ms in which an element goes to the dim of another overlay, when its own overlay leaves with no exit. */
const HANDOVER = 150

const level = ({ dim, share }: Mark) => strength[dim] * share

/** Writes the strongest dim of `element` to it, or takes the dim off with no mark. */
function show(element: Element) {
	// An overlay at rest wins a tie, so an element that does not change needs no layer.
	const [strongest] = [...(marks.get(element) ?? [])].sort(
		(a, b) => level(b) - level(a) || Number(a.held) - Number(b.held),
	)

	// An SVG element has a style too, and it can be in another window.
	const { style } = element as Element & ElementCSSInlineStyle

	element.toggleAttribute(HELD_DIM_ATTRIBUTE, strongest?.held === true)

	if (!strongest || strongest.share === 1) style.removeProperty(PAGE_DIM_SHARE)
	else style.setProperty(PAGE_DIM_SHARE, String(strongest.share))

	if (!strongest) {
		marks.delete(element)

		element.removeAttribute(PAGE_DIM_ATTRIBUTE)
	} else if (element.getAttribute(PAGE_DIM_ATTRIBUTE) !== strongest.dim) {
		// An unchanged value is not written, because a swipe calls this for each move.
		element.setAttribute(PAGE_DIM_ATTRIBUTE, strongest.dim)
	}
}

const readFilter = (element: Element) => getComputedStyle(element).filter

/** Ends the travel that `mark` runs on `element`, or the travel of any overlay with no `mark`. */
function endTravel(element: Element, mark?: Mark) {
	const travel = travels.get(element)

	if (!travel || (mark && travel.mark !== mark)) return

	travel.playing.cancel()

	travels.delete(element)
}

/** A dim of the page that an overlay holds. @internal */
export type PageDimHandle = OverlayDim & {
	/** Sets the strength of the dim. */
	set: (dim: PageDim) => void
	/** Takes the marks of the overlay off the page. */
	release: () => void
}

/**
 * Creates the dim of the elements `page` of the page under the overlay `box`
 * (`core/overlay/base.ts`). The page shows it whole, until a panel moves it.
 *
 * @remarks An element that stacks above the overlay, such as the toasts, is
 * not under it, so it is not marked.
 *
 * A `filter` makes an element the containing block of each `fixed` element in
 * it. A fixed bar of the page would then move with the element, for example on
 * a page that scrolls. So an element is not marked when its filter would move
 * a fixed element in it. Its children are, each by the same rule. The paint of
 * the element itself, such as a border, then stays clear. A fixed element in a
 * box that is already its containing block, such as a frame with
 * `contain: layout`, does not move, so it does not stop the mark.
 *
 * The root of an overlay under this one is not marked. Its panel is. A filter
 * takes the page from the `backdrop-filter` of each element in it, but not from
 * the one of the element itself. With a filter on the root, a glass panel loses
 * its blur, and the page shows sharp through the panel.
 *
 * A travel takes each element from the filter that it paints to the filter of
 * the last share. Thus an element that another overlay dims as much does not
 * change, and an element that another overlay moves goes on from its place.
 *
 * @param page - The elements of the page outside the overlay.
 * @param box - The box of the overlay.
 * @param dim - The strength of the dim.
 * @internal
 */
export function createPageDim(page: Iterable<Element>, box: Element, dim: PageDim): PageDimHandle {
	const layer = zIndex(box)

	const elements: Element[] = []

	for (const element of page) collect(element, layer, elements)

	// All elements share one mark, because the overlay gives each the same dim.
	const mark: Mark = { dim, share: 1, held: false }

	function write(change: Partial<Mark>) {
		Object.assign(mark, change)

		for (const element of elements) show(element)
	}

	/**
	 * Takes `element` over from its travel, and through `places` in `duration` ms:
	 * 0 is `filter`, and 1 is the filter that the element has now.
	 */
	function run(element: Element, filter: string, places: readonly number[], duration: number) {
		endTravel(element)

		const end = readFilter(element)

		if (filter === end) return

		const mixed = mix(filter, end)

		const keyframes = places.map((place) => ({ filter: mixed(place) }))

		travels.set(element, { playing: play(element, keyframes, duration), mark })
	}

	function hold(share: number) {
		for (const element of elements) endTravel(element, mark)

		write({ share, held: true })
	}

	for (const element of elements) marks.set(element, (marks.get(element) ?? new Set()).add(mark))

	write({})

	return {
		set: (next) => write({ dim: next }),
		hold,
		travel: (shares, duration) => {
			const first = shares[0] ?? 1

			const last = shares.at(-1) ?? 1

			// The exit of a hidden panel moves no dim, so the travel of another overlay goes on.
			if (first === last) {
				hold(last)

				return
			}

			const places = shares.map((share) => (share - first) / (last - first))

			const filters = elements.map(readFilter)

			write({ share: last, held: true })

			for (const [index, element] of elements.entries()) {
				run(element, filters[index] ?? '', places, duration)
			}
		},
		rest: () => {
			for (const element of elements) endTravel(element, mark)

			write({ share: 1, held: false })
		},
		release: () => {
			const filters = elements.map(readFilter)

			for (const element of elements) {
				endTravel(element, mark)

				marks.get(element)?.delete(mark)

				show(element)
			}

			// An overlay can leave with no exit, as when its owner unmounts. An element
			// under another overlay then goes to the dim of that one.
			for (const [index, element] of elements.entries()) {
				if (marks.has(element) && !travels.has(element)) {
					run(element, filters[index] ?? '', [0, 1], HANDOVER)
				}
			}
		},
	}
}

/** The `z-index` of `element`, or `null` for `auto`. @internal */
function zIndex(element: Element): number | null {
	const value = Number.parseInt(getComputedStyle(element).zIndex, 10)

	return Number.isNaN(value) ? null : value
}

/**
 * Adds `element` to `elements`, or its children when it has no box of its own
 * (`display: contents`), when it is the root of an overlay, or when its filter
 * would move a fixed element. A filter on an element with no box paints
 * nothing. An element above the layer `layer` of the overlay is not added.
 *
 * @internal
 */
function collect(element: Element, layer: number | null, elements: Element[]) {
	const z = zIndex(element)

	if (layer !== null && z !== null && z > layer) return

	const passes =
		getComputedStyle(element).display === 'contents' ||
		element.matches(OVERLAY_ROOT) ||
		movesFixed(element)

	if (!passes) {
		elements.push(element)

		return
	}

	for (const child of element.children) collect(child, layer, elements)
}

/**
 * Whether a filter on `element` moves or resizes a fixed element in it. The
 * fixed element changes when the filter makes `element` its containing block, in
 * place of the viewport or of a containing block that is already in `element`. A
 * fixed overlay in a portal at the top of the page keeps its place, but it takes
 * the height of the portal, so the check reads the size too. The check sets a
 * filter that paints nothing, reads the boxes, and sets the old filter back,
 * before a paint.
 *
 * @internal
 */
function movesFixed(element: Element): boolean {
	if (!(element instanceof HTMLElement)) return false

	const fixed = [...element.querySelectorAll('*')].filter(
		(descendant) => getComputedStyle(descendant).position === 'fixed',
	)

	if (fixed.length === 0) return false

	const before = fixed.map((descendant) => descendant.getBoundingClientRect())

	const filter = element.style.filter

	element.style.filter = 'opacity(1)'

	const moved = fixed.some((descendant, index) => {
		const box = descendant.getBoundingClientRect()

		const old = before[index]

		return (
			box.top !== old?.top ||
			box.left !== old.left ||
			box.width !== old.width ||
			box.height !== old.height
		)
	})

	element.style.filter = filter

	return moved
}

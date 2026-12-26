import type { PageDim } from '../core/overlay/base'
import { PAGE_DIM_ATTRIBUTE } from '../core/overlay/base'
import type { DimSwipe } from './dim-swipe'
import { createDimSwipe, writeDimShare } from './dim-swipe'
import { forceStyleFlush } from './force-style-flush'

/** The dim that one overlay gives to an element. */
type Mark = {
	dim: PageDim
	/** The share of the dim that a swipe leaves, or `null` with no swipe. */
	share: number | null
	/** Ends the travel of the share, for another overlay that opens or closes over the page. */
	stop: () => void
}

/**
 * The marks of the overlays that dim the page. An element can be under more
 * than one overlay, such as the page under a Dialog over a Sheet, so each
 * element keeps the dim of each overlay that marks it. The element shows the
 * strongest of them (`glass`, then `flat`, then `clear`). Thus the page is dim
 * once, at the strength of the strongest overlay, and the dim goes away when
 * the last overlay releases it. A swipe on an overlay lightens an element only
 * when no other overlay dims it.
 */
const marks = new Map<Element, Map<object, Mark>>()

const order: Record<PageDim, number> = { clear: 0, flat: 1, glass: 2 }

/** Writes the strongest dim of `element` to its attribute, or removes the attribute with no mark. */
function show(element: Element) {
	const dims = marks.get(element)

	if (!dims || dims.size === 0) {
		marks.delete(element)

		element.removeAttribute(PAGE_DIM_ATTRIBUTE)

		writeDimShare(element, null)

		return
	}

	const [strongest, next] = [...dims.values()].sort((a, b) => order[b.dim] - order[a.dim])

	const dim = strongest?.dim ?? 'clear'

	const alone = !next || next.dim === 'clear'

	// An unchanged value is not written, because a swipe calls this for each move.
	if (element.getAttribute(PAGE_DIM_ATTRIBUTE) !== dim) {
		element.setAttribute(PAGE_DIM_ATTRIBUTE, dim)
	}

	writeDimShare(element, alone && strongest ? strongest.share : null)
}

/**
 * Gives the elements with no mark the `clear` dim, and puts it in place with a
 * style flush, so the filter fades from it.
 */
function clearFresh(elements: readonly Element[]) {
	const fresh = elements.filter((element) => !marks.has(element))

	if (fresh.length === 0) return

	for (const element of fresh) {
		element.setAttribute(PAGE_DIM_ATTRIBUTE, 'clear')

		// A held dim has no fade, so the change from no filter to `clear` is not one.
		writeDimShare(element, 1)
	}

	forceStyleFlush()
}

/** Ends the travel of each other overlay that dims one of `elements`. `own` is the mark of the caller. */
function stopOthers(elements: readonly Element[], own: Mark) {
	const all = new Set(elements.flatMap((element) => [...(marks.get(element)?.values() ?? [])]))

	for (const mark of all) if (mark !== own) mark.stop()
}

/** A dim of the page that an overlay holds. @internal */
export type PageDimHandle = {
	/**
	 * Sets the dim of the overlay: its strength, or `clear` for its exit. While a
	 * swipe holds the dim, its share takes the dim to clear in place of the fade.
	 */
	set: (dim: PageDim) => void
	/** The swipe of the dim. */
	swipe: DimSwipe
	/** Takes the marks of the overlay off the page. */
	release: () => void
}

/**
 * Creates the dim of the elements `page` of the page under the overlay `box`.
 * The page shows the dim that the handle sets (`core/overlay/base.ts`).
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
 * The handle finds the elements once. A change of the dim then writes only the
 * attribute, so the style of the old dim, and its `transition`, are in place
 * when the browser reads the new dim, and the filter fades.
 *
 * @param page - The elements of the page outside the overlay.
 * @param box - The box of the overlay.
 * @returns The handle of the dim. It marks nothing until `set`.
 * @internal
 */
export function createPageDim(page: Iterable<Element>, box: Element): PageDimHandle {
	const owner = {}

	const layer = zIndex(box)

	const elements: Element[] = []

	for (const element of page) collect(element, layer, elements)

	let current: PageDim = 'clear'

	// The strength of the last dim that is not clear. A swipe holds a share of it.
	let strength: PageDim = 'clear'

	// All elements share one mark, because the overlay gives each the same dim.
	const mark: Mark = { dim: current, share: null, stop: () => stop() }

	function write() {
		mark.dim = mark.share === null ? current : strength

		for (const element of elements) {
			const dims = marks.get(element) ?? new Map<object, Mark>()

			marks.set(element, dims)

			dims.set(owner, mark)

			show(element)
		}
	}

	const { stop, endReturn, ...swipe } = createDimSwipe(elements, 'filter', (share) => {
		mark.share = share

		write()
	})

	return {
		swipe,
		set: (dim) => {
			// An overlay that opens or closes ends a travel on the page, and the filter fades from there.
			stopOthers(elements, mark)

			clearFresh(elements)

			current = dim

			// A close ends a return to the whole dim, and the filter fades to clear.
			if (dim === 'clear') endReturn()
			else strength = dim

			write()
		},
		release: () => {
			// An overlay that leaves with its dim closes with no `set`.
			if (current !== 'clear') stopOthers(elements, mark)

			stop()

			for (const element of elements) {
				marks.get(element)?.delete(owner)

				show(element)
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
 * (`display: contents`), or when its filter would move a fixed element. A
 * filter on an element with no box paints nothing. An element above the layer
 * `layer` of the overlay is not added.
 *
 * @internal
 */
function collect(element: Element, layer: number | null, elements: Element[]) {
	const z = zIndex(element)

	if (layer !== null && z !== null && z > layer) return

	if (getComputedStyle(element).display !== 'contents' && !movesFixed(element)) {
		elements.push(element)

		return
	}

	for (const child of element.children) collect(child, layer, elements)
}

/**
 * Whether a filter on `element` moves a fixed element in it. The fixed element
 * moves when the filter makes `element` its containing block, in place of the
 * viewport or of a containing block that is already in `element`. The check
 * sets a filter that paints nothing, reads the boxes, and sets the old filter
 * back, before a paint.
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

		return box.top !== before[index]?.top || box.left !== before[index]?.left
	})

	element.style.filter = filter

	return moved
}

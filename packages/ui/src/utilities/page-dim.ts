import type { PageDim } from '../core/overlay/base'
import { PAGE_DIM_ATTRIBUTE } from '../core/overlay/base'

/**
 * The marks of the overlays that dim the page. An element can be under more
 * than one overlay, such as the page under a Dialog over a Sheet, so each
 * element keeps the dim of each overlay that marks it. The element shows the
 * strongest of them (`glass`, then `flat`, then `clear`). Thus the page is dim
 * once, at the strength of the strongest overlay, and the dim goes away when
 * the last overlay releases it.
 */
const marks = new Map<Element, Map<object, PageDim>>()

const order: Record<PageDim, number> = { clear: 0, flat: 1, glass: 2 }

/** Writes the strongest dim of `element` to its attribute, or removes the attribute with no mark. */
function show(element: Element) {
	const dims = marks.get(element)

	if (!dims || dims.size === 0) {
		marks.delete(element)

		element.removeAttribute(PAGE_DIM_ATTRIBUTE)

		return
	}

	let strongest: PageDim = 'clear'

	for (const dim of dims.values()) if (order[dim] > order[strongest]) strongest = dim

	element.setAttribute(PAGE_DIM_ATTRIBUTE, strongest)
}

/**
 * Dims the elements of the page `page` at the strength `dim`
 * (`core/overlay/base.ts`).
 *
 * @remarks A `filter` makes an element the containing block of each `fixed`
 * element in it. A fixed bar of the page would then move with the element,
 * for example on a page that scrolls. So an element is not marked when its
 * filter would move a fixed element in it. Its children are, each by the same
 * rule. The paint of the element itself, such as a border, then stays clear.
 * A fixed element in a box that is already its containing block, such as a
 * frame with `contain: layout`, does not move, so it does not stop the mark.
 *
 * @param page - The elements of the page under the overlay.
 * @param dim - The strength of the dim.
 * @returns The function that takes the marks of this call off the page.
 * @internal
 */
export function dimPage(page: Iterable<Element>, dim: PageDim): () => void {
	const owner = {}

	const elements: Element[] = []

	for (const element of page) collect(element, elements)

	for (const element of elements) {
		let dims = marks.get(element)

		if (!dims) {
			dims = new Map()

			marks.set(element, dims)
		}

		dims.set(owner, dim)

		show(element)
	}

	return () => {
		for (const element of elements) {
			marks.get(element)?.delete(owner)

			show(element)
		}
	}
}

/**
 * Adds `element` to `elements`, or its children when it has no box of its own
 * (`display: contents`), or when its filter would move a fixed element.
 * A filter on an element with no box paints nothing.
 *
 * @internal
 */
function collect(element: Element, elements: Element[]) {
	if (getComputedStyle(element).display !== 'contents' && !movesFixed(element)) {
		elements.push(element)

		return
	}

	for (const child of element.children) collect(child, elements)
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

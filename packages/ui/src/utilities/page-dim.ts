import { mix } from 'motion'
import type { PageDim } from '../core/overlay/base'
import { HELD_DIM_ATTRIBUTE, PAGE_DIM_ATTRIBUTE, PAGE_DIM_SHARE } from '../core/overlay/base'
import { forceStyleFlush } from './force-style-flush'

/** The dim that one overlay gives to an element. */
type Mark = {
	dim: PageDim
	/** The share of the dim that a swipe leaves, or `null` with no swipe. */
	share: number | null
	/** Ends the travel of the share on `element`, which another overlay dims. */
	stop: (element: Element) => void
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

/** Writes the share of the dim that a swipe leaves on `element`, or takes it off with `null`. */
function writeShare(element: Element, share: number | null) {
	// An SVG element has a style too, and it can be in another window.
	const { style } = element as Element & ElementCSSInlineStyle

	element.toggleAttribute(HELD_DIM_ATTRIBUTE, share !== null)

	if (share === null) style.removeProperty(PAGE_DIM_SHARE)
	else style.setProperty(PAGE_DIM_SHARE, String(share))
}

/** Writes the strongest dim of `element` to its attribute, or removes the attribute with no mark. */
function show(element: Element) {
	const dims = marks.get(element)

	if (!dims || dims.size === 0) {
		marks.delete(element)

		element.removeAttribute(PAGE_DIM_ATTRIBUTE)

		writeShare(element, null)

		return
	}

	const all = [...dims.values()]

	let strongest: PageDim = 'clear'

	for (const { dim } of all) if (order[dim] > order[strongest]) strongest = dim

	const held = all.find(({ share }) => share !== null)

	const alone = all.filter(({ dim }) => dim !== 'clear').length === 1

	// The filter then fades from its place to the dim of the other overlay.
	if (held && !alone) held.stop(element)

	// An unchanged value is not written, because a swipe calls this for each move.
	if (element.getAttribute(PAGE_DIM_ATTRIBUTE) !== strongest) {
		element.setAttribute(PAGE_DIM_ATTRIBUTE, strongest)
	}

	writeShare(element, held && alone ? held.share : null)
}

/** The part of a dim that a swipe on the panel of its overlay moves. @internal */
export type DimSwipe = {
	/** Holds the dim at `share` of its strength: 1 for the whole dim, and 0 for none. */
	hold: (share: number) => void
	/**
	 * Takes the dim through `shares`, at even steps over `duration` ms. The dim
	 * stays at the last share. At 1, the swipe then lets the dim go.
	 */
	travel: (shares: readonly number[], duration: number) => void
}

/**
 * Creates the swipe of the dim that `elements` paint. `write` gives them the share.
 * The travel animates `property`: the `filter` of the page runs in the animation
 * engine of the browser, so it keeps its frames, in step with the panel, while
 * React renders the close.
 *
 * When another overlay dims an element during a travel, its travel stops, and its
 * filter fades from there. The element gets the share of that place first, and a
 * flush puts it in place, because Chromium starts no transition of a property in
 * the change that ends an animation of it.
 */
function createDimSwipe(
	elements: readonly Element[],
	property: 'filter' | typeof PAGE_DIM_SHARE,
	write: (share: number | null) => void,
): DimSwipe & { stop: (element: Element) => void; close: () => void } {
	let running: {
		animations: Map<Element, Animation>
		shares: readonly number[]
		last: number
	} | null = null

	/** The share that the travel of `animation` paints now. */
	function readShare(animation: Animation, shares: readonly number[]) {
		const progress = animation.effect?.getComputedTiming().progress ?? 1

		return shares[Math.round(progress * (shares.length - 1))] ?? 1
	}

	function put(share: number | null) {
		for (const animation of running?.animations.values() ?? []) animation.cancel()

		running = null

		write(share)
	}

	/** Ends at the last share of a travel. The flush puts the whole dim in place, so letting it go starts no fade. */
	function land(last: number) {
		put(last)

		if (last !== 1) return

		forceStyleFlush()

		write(null)
	}

	const readValues = () =>
		elements.map((element) => getComputedStyle(element).getPropertyValue(property))

	return {
		stop: (element) => {
			const animation = running?.animations.get(element)

			if (!running || !animation) return

			const share = readShare(animation, running.shares)

			animation.cancel()

			writeShare(element, share)

			forceStyleFlush()

			running.animations.delete(element)

			if (running.animations.size === 0) put(null)
		},
		close: () => {
			const [animation] = running?.animations.values() ?? []

			if (running?.last !== 1 || !animation) return

			put(readShare(animation, running.shares))

			forceStyleFlush()

			write(null)
		},
		hold: put,
		travel: (shares, duration) => {
			const first = shares[0] ?? 1

			const last = shares.at(-1) ?? 1

			put(last)

			const to = readValues()

			put(first)

			const from = readValues()

			const animations = new Map<Element, Animation>()

			for (const [index, element] of elements.entries()) {
				const start = from[index] ?? ''

				const end = to[index] ?? ''

				// An element that another overlay dims does not change.
				if (start === end) continue

				const step = mix(start, end)

				const animation = element.animate(
					shares.map((share) => ({ [property]: step((share - first) / (last - first)) })),
					{ duration, fill: 'forwards' },
				)

				if (last === 1) animation.onfinish = () => land(last)

				animations.set(element, animation)
			}

			if (animations.size > 0) running = { animations, shares, last }
			else land(last)
		},
	}
}

/** Creates the swipe of the dim of an overlay that paints a scrim, its backdrop. @internal */
export function createScrimSwipe(scrim: HTMLElement): DimSwipe {
	return createDimSwipe([scrim], PAGE_DIM_SHARE, (share) => writeShare(scrim, share))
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
 * when the browser reads the new dim, and the filter fades. An element with no
 * mark gets the `clear` dim first, and a style flush puts that in place.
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

	// All elements share one object, so a write in a write shows the last values.
	const mark: Mark = { dim: current, share: null, stop: (element) => stop(element) }

	function write() {
		mark.dim = mark.share === null ? current : strength

		for (const element of elements) {
			const dims = marks.get(element) ?? new Map<object, Mark>()

			marks.set(element, dims)

			dims.set(owner, mark)

			show(element)
		}
	}

	const { stop, close, ...swipe } = createDimSwipe(elements, 'filter', (share) => {
		mark.share = share

		write()
	})

	return {
		swipe,
		set: (dim) => {
			const fresh = elements.filter((element) => !marks.has(element))

			for (const element of fresh) {
				element.setAttribute(PAGE_DIM_ATTRIBUTE, 'clear')

				// A held dim has no fade, so the change from no filter to `clear` is not one.
				writeShare(element, 1)
			}

			if (fresh.length > 0) forceStyleFlush()

			current = dim

			// A close ends a return to the whole dim, and the filter fades to clear.
			if (dim === 'clear') close()
			else strength = dim

			write()
		},
		release: () => {
			for (const element of elements) stop(element)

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

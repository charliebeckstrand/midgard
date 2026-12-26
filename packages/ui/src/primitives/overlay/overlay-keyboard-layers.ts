import type { RefObject } from 'react'
import { travelHeight } from '../../hooks/travel-height'
import { k } from '../../recipes/kata/overlay'
import { closestFloatingPortal, portalReference } from '../../utilities/floating-portal-registry'
import { opensKeyboard } from '../focus/focus-keyboard'
import type { MotionHeightHost } from '../motion/context'

/**
 * The overlays fixed to the viewport, and the one rule that sets how each
 * overlay follows the on-screen keyboard.
 *
 * On iOS, the keyboard does not make the layout viewport smaller. It covers
 * the bottom of the page, and only the visual viewport gets smaller. iOS can
 * also pan the visual viewport down the page while the keyboard is up. A box
 * that is fixed to the viewport then goes behind the keyboard, and it moves
 * up the screen with the pan.
 *
 * The rule: the keyboard belongs to the layer of the focused field. That layer
 * alone fits its box to the visual viewport, so it stays above the keyboard.
 * Each other layer keeps its full box and cancels the pan, so it does not move
 * on the screen. A layer is not resized or moved for a keyboard that it does
 * not own.
 *
 * The layer of a field is the overlay that holds the field. A field in a
 * floating surface, such as a popover, is in the layer that the surface
 * opened from. A Dialog that opens from a Drawer is a layer of its own, so a
 * field in the Dialog moves the Dialog, and the Drawer under it stays.
 *
 * One set of listeners serves each layer, so each event gives one decision for
 * the whole stack.
 */

/** The box of a layer, in pixels from the top of the layout viewport. A `null` height keeps the full height. @internal */
type LayerBox = { top: number; height: number | null }

/** How a layer that holds its fit gives its box back. @internal */
export type KeyboardHold = {
	/**
	 * The `fit` panel in the box, or `null`. It follows the travel of the box and
	 * starts no travel of its own.
	 */
	host: MotionHeightHost | null
	/** Whether the reader asks for reduced motion. The box then does not travel. */
	readReducedMotion: () => boolean
}

/** A layer that {@link registerKeyboardLayer} adds. @internal */
type KeyboardLayer = {
	/** The root of the overlay, fixed to the viewport. */
	node: HTMLElement
	/** The backdrop in the root. It has the height of the largest viewport. */
	backdrop: RefObject<HTMLElement | null>
	/** The hold of a layer that holds its smallest fit while the keyboard goes down, or `null`. */
	hold: KeyboardHold | null
	/** The box of the last write, or `null` while the layer has its full box. */
	box: LayerBox | null
	/** The height that the layer holds, and the width of the screen that it fits, or `null`. */
	held: { height: number; width: number } | null
	/** The timer that ends the hold, or `undefined` while none runs. */
	rest: ReturnType<typeof setTimeout> | undefined
	/** Stops the travel of the box to its new height, or `null` while it does not travel. */
	stopTravel: (() => void) | null
}

/**
 * The time in ms with no change of the visual viewport after which the keyboard
 * is at rest. iOS Chrome changes the visual viewport on each frame while the
 * keyboard moves, and no event tells the end of the move.
 */
const KEYBOARD_REST = 100

const layers = new Set<KeyboardLayer>()

/** The focused element, while the page has the focus. */
let focused: Element | null = null

/** The layer that owns the keyboard on screen, or `null`. */
let owner: KeyboardLayer | null = null

/** Removes the listeners. Set while a layer is registered. */
let stop: (() => void) | undefined

/**
 * Adds the overlay `node` as a layer, and sets its box at once and at each
 * change of the visual viewport and of the focus. Returns the call that removes
 * the layer and clears its box.
 *
 * @param node - The root of the overlay, fixed to the viewport.
 * @param backdrop - The backdrop in the root.
 * @param hold - The hold of a layer that holds its fit as the keyboard goes
 * down, or `null`. A floating panel, such as a Dialog, holds its fit, so it does
 * not move with the keyboard. When the keyboard is at rest, the box travels
 * back to its full height. A panel docked to an edge follows the keyboard, so it
 * stays on its edge.
 * @internal
 */
export function registerKeyboardLayer(
	node: HTMLElement,
	backdrop: RefObject<HTMLElement | null>,
	hold: KeyboardHold | null,
): () => void {
	const layer: KeyboardLayer = {
		node,
		backdrop,
		hold,
		box: null,
		held: null,
		rest: undefined,
		stopTravel: null,
	}

	layers.add(layer)

	if (!stop) {
		focused = document.activeElement

		stop = listen()
	}

	if (backdrop.current) setBackdrop(backdrop.current, 0)

	update()

	return () => {
		layers.delete(layer)

		if (owner === layer) owner = null

		clearTimeout(layer.rest)

		layer.stopTravel?.()

		setBox(node, null)

		if (backdrop.current) clearBackdrop(backdrop.current)

		if (layers.size === 0) {
			stop?.()

			stop = undefined

			focused = null
		} else {
			update()
		}
	}
}

/**
 * The layer of `element`: the layer that holds it, or the layer of the place
 * that its floating surface opened from. A field on the page has no layer. A
 * loop of references ends the search.
 */
function findLayer(element: Element): KeyboardLayer | null {
	const visited = new Set<Element>()

	let current: Element | null = element

	while (current) {
		for (const layer of layers) if (layer.node.contains(current)) return layer

		const portal = closestFloatingPortal(current)

		if (!portal || visited.has(portal)) return null

		visited.add(portal)

		current = portalReference(portal)
	}

	return null
}

/** Whether the visual viewport has a pinch zoom. A zoom makes the page larger, not covered. */
function zoomed(viewport: VisualViewport): boolean {
	return Math.abs(viewport.scale - 1) > 0.01
}

/**
 * Whether the browser covers a part of the largest viewport, with a keyboard
 * or a toolbar. The backdrop of `layer` has the height of the largest
 * viewport. A horizontal scrollbar of the page is not in the visual viewport,
 * so its height goes back in. Less than one pixel is layout rounding. A
 * desktop browser covers no part of it, also after a resize of the window.
 */
function covered(layer: KeyboardLayer, viewport: VisualViewport): boolean {
	const backdrop = layer.backdrop.current

	if (backdrop === null || zoomed(viewport)) return false

	const scrollbar = window.innerHeight - document.documentElement.clientHeight

	return viewport.height + scrollbar < backdrop.offsetHeight - 1
}

/**
 * Finds the owner of the keyboard, and writes the box of each layer.
 *
 * A focused field takes the keyboard, so its layer owns it. A field on the
 * page gives the keyboard to no layer. A focus that moves to an element that
 * opens no keyboard, such as a button, keeps the owner. A tap on Save takes the
 * focus from the field when the press starts. If the box moved then, the
 * button would move out from under the finger, and the tap would not click it.
 * The owner lets the keyboard go when the visual viewport fills the window
 * again.
 */
function update() {
	const viewport = window.visualViewport

	if (!viewport) return

	if (opensKeyboard(focused)) owner = findLayer(focused)
	else if (window.innerHeight - viewport.height < 1) owner = null

	for (const layer of layers) write(layer, holdFit(layer, fitLayer(layer, viewport), viewport))
}

/** The box that `layer` takes for the keyboard on screen, or `null` for its full box. */
function fitLayer(layer: KeyboardLayer, viewport: VisualViewport): LayerBox | null {
	// The box reads the visual viewport alone. On iOS, the window and the visual
	// viewport change at different times for the keyboard, so a box that mixes
	// the two is wrong between the two changes. iOS Chrome gives a negative
	// offset while it pans the page to the field, and the box then stays at the
	// top.
	const pan = zoomed(viewport) ? 0 : Math.max(0, viewport.offsetTop)

	if (layer === owner && !zoomed(viewport)) return { top: pan, height: viewport.height }

	return owner !== null && pan > 0 ? { top: pan, height: null } : null
}

/**
 * The box that `layer` takes for `next`. A layer that holds its fit takes no
 * taller box, and no full box: it keeps the height of its fit, and its top
 * follows the pan. The hold ends when the keyboard is at rest at a taller visual
 * viewport ({@link giveBack}). A screen that turns ends the hold at once, because
 * the held height belongs to the other orientation. The keyboard does not change the width. A fit
 * holds only when the keyboard made it, that is, when
 * the browser covers a part of the largest viewport. A desktop browser covers
 * no part of it, so there the box follows the window.
 */
function holdFit(
	layer: KeyboardLayer,
	next: LayerBox | null,
	viewport: VisualViewport,
): LayerBox | null {
	clearTimeout(layer.rest)

	const height = next?.height ?? null

	// A pinch zoom makes the visual viewport narrower, and the scale puts that back.
	const width = viewport.width * viewport.scale

	// Less than one pixel is rounding.
	const held =
		layer.held !== null && Math.abs(layer.held.width - width) < 1 ? layer.held.height : null

	if (held !== null && (height === null || height > held)) {
		// The keyboard of the address bar covers as much as the keyboard of the
		// field did, so the visual viewport is not taller and the hold goes on.
		if (viewport.height > held + 1) {
			layer.rest = setTimeout(() => giveBack(layer, viewport), KEYBOARD_REST)
		}

		return { top: next?.top ?? 0, height: held }
	}

	layer.held =
		layer.hold !== null && height !== null && covered(layer, viewport) ? { height, width } : null

	return next
}

/**
 * Ends the hold of `layer` when the keyboard is at rest. The box travels from the
 * held height to the height that it takes now, and the panel in it moves with
 * it. Under reduced motion, the box changes in one step.
 */
function giveBack(layer: KeyboardLayer, viewport: VisualViewport) {
	const { node, hold } = layer

	const from = node.offsetHeight

	layer.held = null

	write(layer, holdFit(layer, fitLayer(layer, viewport), viewport))

	const to = node.offsetHeight

	if (from === to || hold === null || hold.readReducedMotion()) return

	const land = hold.host?.move()

	const travel = travelHeight(node, from, to, k.fit, () => {
		layer.stopTravel = null

		// The travel takes its inline height off, so the box writes its own again.
		setBox(node, layer.box)

		land?.()
	})

	layer.stopTravel = () => {
		layer.stopTravel = null

		travel.stop()

		land?.()
	}
}

/** Writes `box` to `layer`, and moves its backdrop with it. A write that changes nothing is skipped. */
function write(layer: KeyboardLayer, box: LayerBox | null) {
	const last = layer.box

	if (last === box || (last && box && last.top === box.top && last.height === box.height)) return

	layer.box = box

	layer.stopTravel?.()

	setBox(layer.node, box)

	if (layer.backdrop.current) setBackdrop(layer.backdrop.current, box?.top ?? 0)
}

/** Adds the listeners of the visual viewport and of the focus. Returns the call that removes them. */
function listen(): () => void {
	const listeners = new AbortController()

	const { signal } = listeners

	window.visualViewport?.addEventListener('resize', update, { signal })

	window.visualViewport?.addEventListener('scroll', update, { signal })

	// The listeners are on the document, because a floating surface that opens
	// from a layer is not in the layer. The target of `focusin` has the focus.
	// The related target of `focusout` gets the focus next.
	document.addEventListener(
		'focusin',
		(event) => {
			focused = event.target instanceof Element ? event.target : null

			update()
		},
		{ signal },
	)

	document.addEventListener(
		'focusout',
		(event) => {
			focused = event.relatedTarget instanceof Element ? event.relatedTarget : null

			update()
		},
		{ signal },
	)

	// The browser takes the focus, for example for its address bar, and the
	// keyboard on screen is then the browser's. The button of iOS Chrome that
	// hides the keyboard also takes the focus from the page, but it leaves the
	// field as the focused element. The next tap then gives the focus back to the
	// field. So the edit of a field in the owner ends here.
	window.addEventListener(
		'blur',
		() => {
			const viewport = window.visualViewport

			if (owner && viewport && opensKeyboard(focused) && covered(owner, viewport)) focused.blur()

			focused = null

			owner = null

			update()
		},
		{ signal },
	)

	window.addEventListener(
		'focus',
		() => {
			focused = document.activeElement

			update()
		},
		{ signal },
	)

	return () => listeners.abort()
}

/**
 * Sets the box of a layer: its top and height for a fit, its top and the full
 * height for a canceled pan, or no inline edges for `null`.
 */
function setBox(element: HTMLElement, box: LayerBox | null) {
	element.style.top = box ? `${box.top}px` : ''

	element.style.height = box && box.height !== null ? `${box.height}px` : ''

	element.style.bottom = box ? boxBottom(box) : ''
}

/** The bottom edge of `box`: free for a fit, and moved down with the top for a canceled pan, so the height stays. */
function boxBottom(box: LayerBox): string {
	return box.height === null ? `${-box.top}px` : 'auto'
}

/**
 * Moves the backdrop up to the top of the layout viewport from a box at `top`,
 * and makes it as tall as the largest viewport. A press anywhere on the page
 * thus goes to the backdrop, and {@link covered} reads the largest viewport
 * from it.
 */
function setBackdrop(element: HTMLElement, top: number) {
	element.style.top = `${-top}px`

	element.style.height = '100lvh'

	element.style.bottom = 'auto'
}

/** Clears the inline edges of the backdrop. */
function clearBackdrop(element: HTMLElement) {
	element.style.top = ''

	element.style.height = ''

	element.style.bottom = ''
}

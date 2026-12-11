import type { RefObject } from 'react'
import { closestFloatingPortal, portalReference } from '../../utilities/floating-portal-registry'
import { opensKeyboard } from '../focus/focus-keyboard'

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
 * On iOS Chrome, the window also gets smaller with the keyboard, so a box
 * that is fixed to the bottom edge moves up with the keyboard.
 *
 * The rule: the keyboard belongs to the layer of the focused field. That layer
 * alone fits its box to the visual viewport, so it stays above the keyboard.
 * Each other layer keeps the height that it had before the keyboard came up,
 * and its top follows the pan, so it does not move on the screen. A layer is
 * not resized or moved for a keyboard that it does not own.
 *
 * The layer of a field is the overlay that holds the field. A field in a
 * floating surface, such as a popover, is in the layer that the surface
 * opened from. A Dialog that opens from a Drawer is a layer of its own, so a
 * field in the Dialog moves the Dialog, and the Drawer under it stays.
 *
 * One set of listeners serves each layer, so each event gives one decision for
 * the whole stack.
 */

/** The box of a layer, in pixels from the top of the layout viewport. @internal */
type LayerBox = { top: number; height: number }

/** A layer that {@link registerKeyboardLayer} adds. @internal */
type KeyboardLayer = {
	/** The root of the overlay, fixed to the viewport. */
	node: HTMLElement
	/** The backdrop in the root. It has the height of the largest viewport. */
	backdrop: RefObject<HTMLElement | null>
	/** Whether the layer holds its smallest fit until it closes. */
	hold: boolean
	/** The box of the last write, or `null` while the layer has its full box. */
	box: LayerBox | null
	/** The height that the layer holds, or `null`. */
	held: number | null
	/** The height of the box before the keyboard of another layer came up. */
	rest: number
}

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
 * @param hold - Whether the layer holds its fit as the keyboard goes down.
 * A floating panel, such as a Dialog, holds its fit, so it does not move with
 * the keyboard. A panel docked to an edge follows the keyboard, so it stays on
 * its edge.
 * @internal
 */
export function registerKeyboardLayer(
	node: HTMLElement,
	backdrop: RefObject<HTMLElement | null>,
	hold: boolean,
): () => void {
	const layer: KeyboardLayer = { node, backdrop, hold, box: null, held: null, rest: 0 }

	layers.add(layer)

	// A layer that opens while a keyboard is up keeps the box that it opens with.
	layer.rest = node.getBoundingClientRect().height

	if (!stop) {
		focused = document.activeElement

		stop = listen()
	}

	if (backdrop.current) setBackdrop(backdrop.current, 0)

	update()

	return () => {
		layers.delete(layer)

		if (owner === layer) owner = null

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

	updateOwner(viewport)

	// The box reads the visual viewport alone. On iOS, the window and the visual
	// viewport change at different times for the keyboard, so a box that mixes
	// the two is wrong between the two changes. iOS Chrome gives a negative
	// offset while it pans the page to the field, and the box then stays at the
	// top.
	const pan = zoomed(viewport) ? 0 : Math.max(0, viewport.offsetTop)

	// A keyboard is on screen for the owner when the browser covers a part of
	// the largest viewport. A desktop browser covers no part of it, so there a
	// layer under the owner follows the window.
	const shown = owner !== null && covered(owner, viewport)

	for (const layer of layers) {
		if (layer !== owner) {
			write(layer, keepHeld(layer, shown ? { top: pan, height: layer.rest } : null))
		} else {
			const fit = zoomed(viewport) ? null : { top: pan, height: viewport.height }

			write(layer, holdFit(layer, fit, viewport))
		}
	}
}

/** Sets the owner of the keyboard from the focused field and the visual viewport. */
function updateOwner(viewport: VisualViewport) {
	const before = owner

	if (opensKeyboard(focused)) owner = findLayer(focused)
	else if (window.innerHeight - viewport.height < 1) owner = null

	// A keyboard comes up: each layer has its full box still, before the window
	// gets smaller, so its height is the height to keep.
	if (before === null && owner !== null) {
		for (const layer of layers) layer.rest = layer.node.getBoundingClientRect().height
	}
}

/**
 * The box of a layer under the owner: `next`, or the height of a fit that the
 * layer holds from a keyboard of its own.
 */
function keepHeld(layer: KeyboardLayer, next: LayerBox | null): LayerBox | null {
	if (layer.held === null || (next !== null && next.height <= layer.held)) return next

	return { top: next?.top ?? 0, height: layer.held }
}

/**
 * The box that the owner `layer` takes for its fit `next`. A layer that holds its fit takes no
 * taller box, and no full box: it keeps the height of its fit, and its top
 * follows the pan. A fit holds only when the keyboard made it, that is, when
 * the browser covers a part of the largest viewport. A desktop browser covers
 * no part of it, so there the box follows the window.
 */
function holdFit(
	layer: KeyboardLayer,
	next: LayerBox | null,
	viewport: VisualViewport,
): LayerBox | null {
	const kept = keepHeld(layer, next)

	if (kept !== next) return kept

	layer.held = layer.hold && next !== null && covered(layer, viewport) ? next.height : null

	return next
}

/** Writes `box` to `layer`, and moves its backdrop with it. A write that changes nothing is skipped. */
function write(layer: KeyboardLayer, box: LayerBox | null) {
	const last = layer.box

	if (last === box || (last && box && last.top === box.top && last.height === box.height)) return

	layer.box = box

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

/** Sets the top and the height of the box of a layer, or clears the inline edges for `null`. */
function setBox(element: HTMLElement, box: LayerBox | null) {
	element.style.top = box ? `${box.top}px` : ''

	element.style.height = box ? `${box.height}px` : ''

	element.style.bottom = box ? 'auto' : ''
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

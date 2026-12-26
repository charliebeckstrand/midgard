import type { MotionValue } from 'motion'
import { springValue } from 'motion'
import type { RefObject } from 'react'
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
 * not own. One layer is an exception: the box of a Dialog that goes back from
 * its own fit. It goes only as far as the keyboard on screen lets it, also when
 * that keyboard is for another field, such as the address bar.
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

/** The box of a fit, which always has a height. @internal */
type FitBox = LayerBox & { height: number }

/** How the box of a layer travels back as the keyboard goes down. @internal */
export type KeyboardTravel = {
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
	/** The travel of a floating panel, or `null` for a panel that follows the keyboard down. */
	travel: KeyboardTravel | null
	/** The box on the screen, or `null` while the layer has its full box. */
	box: LayerBox | null
	/** The fit for the keyboard, and the width of the screen that it fits, or `null` with no such fit. */
	fit: { box: FitBox; width: number } | null
	/** The travel in flight: the box that it left, its height now, and the call that ends it. */
	flight: { from: FitBox; height: MotionValue<number>; end: () => void } | null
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
 * @param travel - The travel of a layer whose box goes back in one motion as the
 * keyboard goes down, or `null`. The box of a floating panel, such as a Dialog,
 * travels. A panel docked to an edge follows the keyboard, so it stays on its
 * edge.
 * @internal
 */
export function registerKeyboardLayer(
	node: HTMLElement,
	backdrop: RefObject<HTMLElement | null>,
	travel: KeyboardTravel | null,
): () => void {
	const layer: KeyboardLayer = {
		node,
		backdrop,
		travel,
		box: null,
		fit: null,
		flight: null,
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

		layer.flight?.end()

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

/** Whether the visual viewport fills the window. */
function fillsWindow(viewport: VisualViewport): boolean {
	return window.innerHeight - viewport.height < 1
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
	else if (fillsWindow(viewport)) owner = null

	for (const layer of layers) fitLayer(layer, viewport)
}

/** The box that `layer` takes for the keyboard on screen, or `null` for its full box. */
function findBox(layer: KeyboardLayer, viewport: VisualViewport): LayerBox | null {
	const top = pan(viewport)

	// The box reads the visual viewport alone. On iOS, the window and the visual
	// viewport change at different times for the keyboard, so a box that mixes
	// the two is wrong between the two changes.
	if (layer === owner && !zoomed(viewport)) return { top, height: viewport.height }

	return owner !== null && top > 0 ? { top, height: null } : null
}

/**
 * The pan of the visual viewport down the page. iOS Chrome gives a negative
 * offset while it pans the page to the field, and the box then stays at the top.
 */
function pan(viewport: VisualViewport): number {
	return zoomed(viewport) ? 0 : Math.max(0, viewport.offsetTop)
}

/**
 * Writes the box of `layer` for the visual viewport.
 *
 * A layer that travels keeps its fit from the time that the keyboard covers a
 * part of the largest viewport. The fit then goes to each height of the visual
 * viewport: at once to a shorter one, and in one travel to a taller one
 * ({@link startTravel}). Only the owner of the keyboard gets shorter. A screen
 * that turns ends the fit, because the keyboard does not change the width. A
 * desktop browser covers no part of the largest viewport, so there the box
 * follows the window.
 */
function fitLayer(layer: KeyboardLayer, viewport: VisualViewport) {
	// A pinch zoom makes the visual viewport smaller, and the scale puts that back.
	const width = viewport.width * viewport.scale

	const height = viewport.height * viewport.scale

	const last = layer.fit

	// Less than one pixel is rounding.
	if (last === null || Math.abs(last.width - width) >= 1) {
		layer.flight?.end()

		startFit(layer, viewport, width)

		return
	}

	const next = {
		top: pan(viewport),
		height: layer === owner ? height : Math.max(last.box.height, height),
	}

	if (sameBox(last.box, next)) return

	layer.fit = { box: next, width }

	const from = layer.box

	if (from && isFit(from) && next.height > from.height && !layer.travel?.readReducedMotion()) {
		startTravel(layer, from, next.height, viewport)

		return
	}

	layer.flight?.end()

	write(layer, next)

	if (next.height > last.box.height) endFit(layer, viewport)
}

/** Writes the box that `layer` takes now, and keeps it as a fit when it is for the keyboard. */
function startFit(layer: KeyboardLayer, viewport: VisualViewport, width: number) {
	const next = findBox(layer, viewport)

	layer.fit =
		layer.travel !== null && next !== null && isFit(next) && covered(layer, viewport)
			? { box: next, width }
			: null

	write(layer, next)
}

/**
 * Takes the box of `layer` from `from` to its fit on one spring. It starts at the
 * first change of the visual viewport, while the keyboard still goes down. The
 * spring starts slower than the keyboard, so the panel stays clear of the band
 * that the keyboard uncovers, where iOS Chrome paints no fixed box.
 *
 * iOS can report the visual viewport one time, or on each frame of the
 * keyboard. A report during the travel steers the spring, which keeps its speed.
 * The top goes with the height. The pan of the page ends with the keyboard, and a
 * top that goes back at once makes the panel jump up the screen.
 */
function startTravel(layer: KeyboardLayer, from: FitBox, to: number, viewport: VisualViewport) {
	if (layer.flight) {
		layer.flight.from = from

		layer.flight.height.set(to)

		return
	}

	// The spring is at rest when no pixel moves, and a panel that follows it is then free.
	const height = springValue(from.height, { ...k.fit, restDelta: 0.5, restSpeed: 2 })

	const land = layer.travel?.host?.move()

	layer.flight = {
		from,
		height,
		end: () => {
			layer.flight = null

			height.destroy()

			land?.()
		},
	}

	height.on('change', (at) => {
		if (!layer.flight || !layer.fit) return

		const { from: start } = layer.flight

		const { box: end } = layer.fit

		const left = (end.height - at) / (end.height - start.height)

		// iOS moves the pan back with the keyboard, about two times as fast as the
		// spring. The square of the way that is left has that tempo.
		write(layer, { top: end.top + (start.top - end.top) * left ** 2, height: at })
	})

	height.on('animationComplete', () => {
		if (layer.fit) write(layer, layer.fit.box)

		endFit(layer, viewport)

		layer.flight?.end()
	})

	height.set(to)
}

/**
 * Ends the fit of `layer` when the visual viewport fills the window. The box has
 * that height then, so it does not move. The owner keeps its fit while the
 * browser covers a part of the largest viewport, with a keyboard or a toolbar.
 * A shorter keyboard, such as the keyboard of the address bar, keeps the fit too.
 */
function endFit(layer: KeyboardLayer, viewport: VisualViewport) {
	if (layer.fit && fillsWindow(viewport)) startFit(layer, viewport, layer.fit.width)
}

/** Whether `box` is a fit, and not the full height. */
function isFit(box: LayerBox): box is FitBox {
	return box.height !== null
}

/** Whether `a` and `b` are the same box. */
function sameBox(a: LayerBox | null, b: LayerBox | null): boolean {
	return a?.top === b?.top && a?.height === b?.height
}

/** Writes `box` to `layer`, and moves its backdrop with it. A write that changes nothing is skipped. */
function write(layer: KeyboardLayer, box: LayerBox | null) {
	if (sameBox(layer.box, box)) return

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

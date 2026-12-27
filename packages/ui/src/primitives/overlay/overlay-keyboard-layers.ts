import type { MotionValue } from 'motion'
import { springValue } from 'motion'
import type { RefObject } from 'react'
import { k } from '../../recipes/kata/overlay'
import { isApplePlatform } from '../../utilities/apple-platform'
import { closestFloatingPortal, portalReference } from '../../utilities/floating-portal-registry'
import { getScroller } from '../../utilities/get-scroller'
import type { ScrollBand } from '../../utilities/scroll-within'
import { scrollNodeWithin } from '../../utilities/scroll-within'
import { focusFromInput } from '../focus/focus-from-input'
import { opensKeyboard, takesText } from '../focus/focus-keyboard'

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
 * alone takes the height of the visual viewport, so it stays above the keyboard.
 * Each other layer keeps its full height. One layer is an exception: the box of
 * a Dialog that goes back from its own fit. It goes only as far as the keyboard
 * on screen lets it, also when that keyboard is for another field, such as the
 * address bar.
 *
 * A tap on a field of a layer does not pan the page ({@link holdPage}), because the
 * layer itself fits the room over the keyboard. A finger can still pan the page.
 * Each layer cancels that pan with its top, so no layer moves on the screen with the
 * page. It does so from the time that a layer owns the keyboard until the page is
 * back at its place. The pan is one value for the whole stack ({@link followPan}).
 *
 * In a pinch zoom, the browser pans to the field, also in a layer. So no box gets
 * shorter for the keyboard in a zoom, because a shorter panel can hide the field from
 * that pan. A box that fits the keyboard before the zoom keeps its fit.
 *
 * The panel in a shorter box is shorter too, so its body can hide the field that the
 * reader tapped. The body then scrolls to the field ({@link revealField}). The panel does
 * not move for it.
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

/** A layer that {@link registerKeyboardLayer} adds. @internal */
type KeyboardLayer = {
	/** The root of the overlay, fixed to the viewport. */
	node: HTMLElement
	/** The backdrop in the root. It has the height of the largest viewport. */
	backdrop: RefObject<HTMLElement | null>
	/** Whether the box travels back as the keyboard goes down. If not, it follows the keyboard. */
	travels: boolean
	/** Whether the reader asks for reduced motion. The box then does not travel, and the body does not glide. */
	readReducedMotion: () => boolean
	/** The box on the screen, or `null` while the layer has its full box. */
	box: LayerBox | null
	/** The height that the box goes to, or `null` for the full height. */
	height: number | null
	/** Whether the height is a fit for the keyboard, which the layer keeps until the keyboard is gone. */
	fitted: boolean
	/** The height of the box now, while it travels to `height`. */
	flight: MotionValue<number> | null
}

/** The place in a field that a tap presses, as the keyboard opens. @internal */
type FieldPress = {
	field: HTMLElement
	/** The distance from the top of the field to the finger, in pixels. */
	top: number
	/** The caret at the first reveal, or `undefined` before it. A caret that moved is on another line. */
	caret?: number
}

/** The room on each side of a press, in pixels. It holds the pressed line, also for a press on the edge of the line. */
const PRESS_ROOM = 32

const layers = new Set<KeyboardLayer>()

/** The focused element, while the page has the focus. */
let focused: Element | null = null

/** The press that opens the keyboard, or `null`. The next press and a turn of the screen end it. */
let press: FieldPress | null = null

/** The layer that owns the keyboard on screen, or `null`. */
let owner: KeyboardLayer | null = null

/**
 * Whether the layers cancel the pan of the page. They do from the time that a
 * layer owns the keyboard until the page is back at its place. The owner can go
 * first, because the page loses the focus before iOS moves it back.
 */
let cancels = false

/** The pan that the layers cancel, in pixels. */
let pan = 0

/** The size of the visual viewport at the last report, with no pinch zoom. */
let screen = { width: 0, height: 0 }

/** Removes the listeners. Set while a layer is registered. */
let stop: (() => void) | undefined

/**
 * Adds the overlay `node` as a layer, and sets its box at once and at each
 * change of the visual viewport and of the focus. Returns the call that removes
 * the layer and clears its box.
 *
 * @param node - The root of the overlay, fixed to the viewport.
 * @param backdrop - The backdrop in the root.
 * @param travels - Whether the box goes back in one motion as the keyboard goes
 * down. The box of a floating panel, such as a Dialog, travels. A panel docked to an
 * edge follows the keyboard, so it stays on its edge.
 * @param readReducedMotion - The motion setting of the reader.
 * @internal
 */
export function registerKeyboardLayer(
	node: HTMLElement,
	backdrop: RefObject<HTMLElement | null>,
	travels: boolean,
	readReducedMotion: () => boolean,
): () => void {
	const layer: KeyboardLayer = {
		node,
		backdrop,
		travels,
		readReducedMotion,
		box: null,
		height: null,
		fitted: false,
		flight: null,
	}

	layers.add(layer)

	if (!stop) {
		focused = document.activeElement

		if (window.visualViewport) screen = readScreen(window.visualViewport)

		stop = listen()
	}

	if (backdrop.current) setBackdrop(backdrop.current, 0)

	update()

	return () => {
		layers.delete(layer)

		if (owner === layer) owner = null

		land(layer)

		setBox(node, null)

		if (backdrop.current) clearBackdrop(backdrop.current)

		if (layers.size === 0) {
			stop?.()

			stop = undefined

			focused = null

			press = null

			cancels = false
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
 * Finds the owner of the keyboard, and sets the box of each layer.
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

	const last = screen

	screen = readScreen(viewport)

	// Less than one pixel is rounding.
	const turned = Math.abs(screen.width - last.width) >= 1

	if (turned) press = null

	followPan(viewport)

	for (const layer of layers) {
		fitLayer(layer, viewport, turned)

		write(layer)
	}

	if (last.height - screen.height >= 1) revealField(viewport)
}

/**
 * Scrolls the body of the owner to the focused field, when the keyboard takes the
 * room that shows the field. A field in view does not move.
 *
 * iOS would pan the page to the field, but {@link holdPage} stops that pan. The scroll
 * is only for a visual viewport that gets shorter, not for each focus. A tap on
 * a field while the keyboard is up thus moves nothing under the finger. A field that the
 * reader scrolls away comes back only when the viewport gets shorter again, as for a taller
 * keyboard or a turn of the phone.
 *
 * Each scroller around the field shows the field, from the nearest one out. A field that is
 * taller than its scroller, such as a long text, cannot show in full. That scroller and each
 * one outside it then show the pressed line, while the caret is there ({@link pressBand}). With
 * no press, such a field fills its scroller, and the next one shows that scroller. Only the last
 * scroller glides. The others move at once, so each one measures the field at its new place.
 */
function revealField(viewport: VisualViewport) {
	if (!owner || !opensKeyboard(focused) || !covered(owner, viewport)) return

	const behavior = owner.readReducedMotion() ? 'auto' : 'smooth'

	const pressed = pressBand(focused)

	let target = focused

	let band: ScrollBand | undefined

	let scroller = getScroller(target.parentElement, { overflowing: true })

	while (scroller) {
		const outer = getScroller(scroller.parentElement, { overflowing: true })

		const tall = target.offsetHeight > scroller.clientHeight

		if (tall) band = pressed

		scrollNodeWithin(scroller, target, {
			block: 'nearest',
			behavior: outer ? 'instant' : behavior,
			clearPadding: true,
			band,
		})

		if (tall && !pressed) target = scroller

		scroller = outer
	}
}

/**
 * The band of `field` that holds the pressed line. It is `undefined` for a field of one line,
 * for a press on another field, and after the caret moves. The first reveal reads the caret,
 * because the caret can get to the finger after the click. iOS can report each frame of the
 * keyboard, so one press serves more than one reveal.
 */
function pressBand(field: HTMLElement): ScrollBand | undefined {
	if (press?.field !== field || !(field instanceof HTMLTextAreaElement)) return undefined

	press.caret ??= field.selectionStart

	if (press.caret !== field.selectionStart) return undefined

	return { top: press.top - PRESS_ROOM, height: 2 * PRESS_ROOM }
}

/** The size of `viewport`. A pinch zoom makes the visual viewport smaller, and the scale puts that back. */
function readScreen({ width, height, scale }: VisualViewport): { width: number; height: number } {
	return { width: width * scale, height: height * scale }
}

/**
 * Sets the pan of the layers to the pan of the visual viewport.
 *
 * iOS Chrome gives a negative offset while it pans the page to the field, and
 * the layers then stay at the top.
 */
function followPan(viewport: VisualViewport) {
	const top = zoomed(viewport) ? 0 : Math.max(0, viewport.offsetTop)

	cancels = owner !== null || (cancels && top > 0)

	pan = cancels ? top : 0
}

/**
 * Sets the height of `layer` for the visual viewport.
 *
 * A layer that travels keeps its fit from the time that the keyboard covers a
 * part of the largest viewport. The fit then goes to each height of the visual
 * viewport: at once to a shorter one, and in one travel to a taller one
 * ({@link startTravel}). Only the owner of the keyboard gets shorter, and not in a
 * pinch zoom. A screen that turns ends the fit, because the keyboard does not
 * change the width. A desktop browser covers no part of the largest viewport, so
 * there the box follows the window.
 */
function fitLayer(layer: KeyboardLayer, viewport: VisualViewport, turned: boolean) {
	if (turned) layer.height = null

	if (!layer.fitted || layer.height === null) {
		land(layer)

		startFit(layer, viewport)

		return
	}

	const shortens = layer === owner && !zoomed(viewport)

	const next = shortens ? screen.height : Math.max(layer.height, screen.height)

	if (next === layer.height) return

	const from = layer.flight?.get() ?? layer.height

	layer.height = next

	if (next > from && !layer.readReducedMotion()) {
		startTravel(layer, from, next, viewport)
	} else {
		land(layer)

		endFit(layer, viewport)
	}
}

/**
 * Gives `layer` the height that it takes now, and keeps it as a fit when it is
 * for the keyboard. The height comes from the visual viewport alone. On iOS, the
 * window and the visual viewport change at different times for the keyboard, so
 * a height that mixes the two is wrong between the two changes.
 */
function startFit(layer: KeyboardLayer, viewport: VisualViewport) {
	layer.height = layer === owner ? ownerHeight(layer, viewport) : null

	layer.fitted = layer.travels && layer.height !== null && covered(layer, viewport)
}

/**
 * The height that the owner `layer` takes now. In a pinch zoom, a box that fits the
 * keyboard gets no shorter. A box as tall as the largest viewport takes no height, so it
 * follows the window.
 */
function ownerHeight(layer: KeyboardLayer, viewport: VisualViewport): number | null {
	if (!zoomed(viewport)) return viewport.height

	const backdrop = layer.backdrop.current

	if (layer.height === null || backdrop === null) return null

	const height = Math.max(layer.height, screen.height)

	return height < backdrop.offsetHeight - 1 ? height : null
}

/**
 * Takes the box of `layer` from the height `from` to `to` on one spring. It starts
 * at the first change of the visual viewport, while the keyboard still goes down.
 * The spring starts slower than the keyboard, so the panel stays clear of the band
 * that the keyboard uncovers, where iOS Chrome paints no fixed box.
 *
 * iOS can report the visual viewport one time, or on each frame of the
 * keyboard. A report during the travel steers the spring, which keeps its speed.
 */
function startTravel(layer: KeyboardLayer, from: number, to: number, viewport: VisualViewport) {
	if (!layer.flight) {
		// The spring is at rest when no pixel moves.
		layer.flight = springValue(from, { ...k.fit, restDelta: 0.5, restSpeed: 2 })

		layer.flight.on('change', () => write(layer))

		layer.flight.on('animationComplete', () => {
			endFit(layer, viewport)

			land(layer)
		})
	}

	layer.flight.set(to)
}

/** Ends the travel of `layer` at the height that the box goes to. */
function land(layer: KeyboardLayer) {
	if (!layer.flight) return

	layer.flight.destroy()

	layer.flight = null

	write(layer)
}

/**
 * Ends the fit of `layer` when the visual viewport fills the window. The box has
 * that height then, so it does not move. The owner keeps its fit while the
 * browser covers a part of the largest viewport, with a keyboard or a toolbar.
 * A shorter keyboard, such as the keyboard of the address bar, keeps the fit too.
 */
function endFit(layer: KeyboardLayer, viewport: VisualViewport) {
	if (fillsWindow(viewport)) startFit(layer, viewport)
}

/** Whether `a` and `b` are the same box. */
function sameBox(a: LayerBox | null, b: LayerBox | null): boolean {
	return a?.top === b?.top && a?.height === b?.height
}

/** Writes the box of `layer` now, and moves its backdrop with it. A write that changes nothing is skipped. */
function write(layer: KeyboardLayer) {
	const height = layer.flight?.get() ?? layer.height

	const box = height === null && pan === 0 ? null : { top: pan, height }

	if (sameBox(layer.box, box)) return

	layer.box = box

	setBox(layer.node, box)

	if (layer.backdrop.current) setBackdrop(layer.backdrop.current, pan)
}

/**
 * Focuses the field of a layer that a tap presses, with no pan of the page.
 *
 * On iOS, the focus of a tap pans the page. The field goes to the center of the room
 * over the keyboard, also when it is in view. iOS reports only the end
 * of the pan, so no box can follow it, and the panel moves on the screen. A focus
 * with `preventScroll` pans nothing.
 *
 * The browser focuses the field as the default action of `mousedown`, with no
 * `preventScroll`. When two focuses follow each other, iOS takes the options of one.
 * With the keyboard down, iOS 27 takes the last one. In each other case, iOS takes the
 * first one. So the field gets this focus before the default action, and again at the
 * click, which is in the same task. The default action still puts the caret at the
 * finger. A tap on editable content is on an element in the field, so it keeps the
 * pan. A tap in a pinch zoom keeps the pan too, because no layer gets shorter for it.
 */
function holdPage(event: MouseEvent) {
	const viewport = window.visualViewport

	if (event.type === 'mousedown') press = null

	if (!viewport || zoomed(viewport)) return

	const field = event.target instanceof Element ? event.target : null

	if (!takesText(field) || !findLayer(field)) return

	// A handler that stops the default action keeps the focus where it is.
	const focuses =
		event.type === 'click' ? field === document.activeElement : !event.defaultPrevented

	if (!focuses) return

	// With the keyboard up, the press opens nothing, and a later reveal is not for it.
	if (event.type === 'mousedown' && !(owner && covered(owner, viewport))) {
		press = { field, top: event.clientY - field.getBoundingClientRect().top }
	}

	focusFromInput(field, { preventScroll: true })
}

/** Adds the listeners of the visual viewport and of the focus. Returns the call that removes them. */
function listen(): () => void {
	const listeners = new AbortController()

	const { signal } = listeners

	window.visualViewport?.addEventListener('resize', update, { signal })

	window.visualViewport?.addEventListener('scroll', update, { signal })

	// Of the platforms of Apple, only iOS has an on-screen keyboard.
	if (isApplePlatform()) {
		document.addEventListener('mousedown', holdPage, { signal })

		document.addEventListener('click', holdPage, { signal, capture: true })
	}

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

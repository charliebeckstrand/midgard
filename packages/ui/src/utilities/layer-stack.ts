import { subscribeDocumentEvent } from './document-listener'
import { createEmitter } from './emitter'
import { closestFloatingPortal, isOutsidePress, portalReference } from './floating-portal-registry'
import { isComposing } from './is-composing'
import { callEach } from './listener-registry'
import { hasBrowserModifier } from './modifier-keys'

/**
 * Stack of the open surfaces and the live gestures, in open order. One
 * document listener routes each Escape press through the stack, and one routes
 * each outside press. Stacked surfaces close one per press, innermost first. A
 * menu inside a dialog, or a dialog over a sheet, each consume their own press
 * instead of every open surface closing at once.
 *
 * A layer registers from an effect, and React runs the effects of one commit
 * child first. A parent and a child that open in the same commit therefore
 * register child first, which puts the parent on top. An `order` from
 * {@link takeLayerOrder} fixes this. The render that opens a layer takes the
 * order, and React renders a parent before its child and an earlier open
 * before a later open. The stack sorts on that order.
 *
 * The stack also gives the order of the overlays that cover a box of the page
 * ({@link isCoveredByOverlay}), the arrival of their backdrops
 * ({@link isUnderEnteringOverlay}), and the overlay signal that closes a
 * tooltip when a surface opens ({@link subscribeOverlaySignal}).
 */

/**
 * The phase of a layer. An `entering` overlay is open, and its backdrop still
 * comes in with its panel. A `leaving` overlay is closed and plays its exit. It still covers
 * its box, but no Escape press and no outside press go to it, and it sends no
 * overlay signal.
 *
 * @internal
 */
export type LayerPhase = 'entering' | 'open' | 'leaving'

/** A layer on the stack: an open surface, a live gesture, or an overlay that plays its exit. @internal */
export type Layer = {
	/**
	 * A transient layer, such as a tooltip, is never the top layer. It closes on
	 * each Escape press, and the layer below still gets the press.
	 */
	transient?: boolean
	/** Runs on an Escape press while the layer is the top layer, or on each press for a transient layer. */
	onEscape?: (event: KeyboardEvent) => void
	/** The node that bounds an outside press, or `null` before the surface mounts. */
	node?: () => Element | null
	/** The element that a modal layer focuses first, or none for its node. */
	initialFocus?: () => HTMLElement | null | undefined
	/** The trigger of a floating surface, which is part of its boundary. */
	reference?: () => Element | null
	/** Runs on a press outside the boundary that the layers above let go (see {@link registerLayer}). */
	onOutsidePress?: (event: PointerEvent) => void
	/**
	 * A modal layer covers the page under its node, backdrop included. It takes
	 * each press in its node, and the layers below do not get the press. It
	 * closes on a press on its backdrop, so it takes no `onOutsidePress`.
	 */
	modal?: boolean
	/**
	 * The box that an overlay covers: the `scope` container, or the viewport
	 * when `scope` is `null`. A float anchored under the overlay hides
	 * ({@link isCoveredByOverlay}). `dims` tells whether the overlay dims the box. The
	 * viewer of a Lightbox covers the page and does not dim it.
	 */
	cover?: { scope: Element | null; dims?: boolean }
	/**
	 * The surface that the layer belongs to. A listener of the overlay signal
	 * with the same owner does not get the signal of the layer.
	 */
	owner?: object
}

type LayerEntry = { layer: Layer; order: number | undefined; phase: LayerPhase }

/** The layers on the stack, from the lowest to the highest. */
const entries: LayerEntry[] = []

let lastOrder = 0

/** Removes the document listeners. Set while the stack holds a layer. */
let unsubscribe: (() => void) | undefined

const changes = createEmitter()

/**
 * Gives the next open order for {@link registerLayer}. Call it in the render
 * that opens a layer, so that the order follows the render order.
 *
 * @internal
 */
export function takeLayerOrder(): number {
	lastOrder += 1

	return lastOrder
}

/**
 * Puts `layer` on the stack. Returns the call that removes it. A second call of
 * the removal does nothing.
 *
 * A `pointerdown` goes down the stack from the top layer, and one layer takes
 * it ({@link isPressTarget}). The layers below that layer do not get it:
 *
 * - A layer with an `onOutsidePress` takes a press outside its node. So a
 *   press outside a menu in a dialog closes the menu only, as Escape does.
 * - A layer that holds the press lets it go on. So a press in a popover beside
 *   a non-modal sheet still closes the sheet.
 * - A layer with no `onOutsidePress`, or with no node, lets the press go on.
 * - A modal layer takes each press in its node, backdrop included.
 *
 * Each transient layer that the press is outside of gets the press too. The
 * test of a boundary is `isOutsidePress`.
 *
 * A layer that is not `leaving` takes the presses. When it is a surface, it
 * also sends the overlay signal ({@link subscribeOverlaySignal}).
 *
 * @param order - The open order from {@link takeLayerOrder}. The layer goes
 * below each layer with a higher order. With no order, the layer goes on top,
 * and no later layer goes below it.
 * @param phase - The first phase of the layer ({@link setLayerPhase}).
 * @internal
 */
export function registerLayer(
	layer: Layer,
	order?: number,
	phase: LayerPhase = 'open',
): () => void {
	const entry: LayerEntry = { layer, order, phase }

	let at = entries.length

	while (order !== undefined && at > 0) {
		const below = entries[at - 1]?.order

		if (below === undefined || below < order) break

		at -= 1
	}

	entries.splice(at, 0, entry)

	unsubscribe ??= subscribe()

	if (isOpenSurface(entry)) signal(layer.owner)

	changes.emit()

	return () => {
		const index = entries.indexOf(entry)

		if (index === -1) return

		entries.splice(index, 1)

		if (isOpenSurface(entry)) settle()

		changes.emit()

		if (entries.length > 0) return

		unsubscribe?.()

		unsubscribe = undefined
	}
}

/**
 * Sets the phase of `layer` ({@link LayerPhase}). A surface that opens again
 * from `leaving` sends the overlay signal again.
 *
 * @internal
 */
export function setLayerPhase(layer: Layer, phase: LayerPhase): void {
	const entry = entries.find((candidate) => candidate.layer === layer)

	if (!entry || entry.phase === phase) return

	const prevOpen = isOpenSurface(entry)

	entry.phase = phase

	const nextOpen = isOpenSurface(entry)

	if (!prevOpen && nextOpen) signal(layer.owner)

	if (prevOpen && !nextOpen) settle()

	changes.emit()
}

/**
 * Subscribes to the changes of the stack: each layer that opens or closes, and
 * each change of phase. Returns the unsubscribe call.
 *
 * @internal
 */
export function subscribeLayers(listener: () => void): () => void {
	return changes.subscribe(listener)
}

/** Adds the document listeners of the stack. Returns the call that removes them. */
function subscribe(): () => void {
	const unsubscribeKeyDown = subscribeDocumentEvent('keydown', onKeyDown)

	const unsubscribePointerDown = subscribeDocumentEvent('pointerdown', onPointerDown)

	return () => {
		unsubscribeKeyDown()

		unsubscribePointerDown()
	}
}

/** Whether `entry` takes Escape presses and outside presses: each phase but `leaving`. */
function isLive(entry: LayerEntry): boolean {
	return entry.phase !== 'leaving'
}

/** The live transient layers. */
function transientLayers(): Layer[] {
	return entries
		.filter((entry) => isLive(entry) && entry.layer.transient)
		.map((entry) => entry.layer)
}

/** The top layer: the highest live layer that is not transient. */
function topLayer(): Layer | undefined {
	return entries.findLast((entry) => isLive(entry) && !entry.layer.transient)?.layer
}

/**
 * Routes an Escape press to the top layer and to each transient layer. A
 * layer whose handler throws does not stop the others ({@link callEach}).
 *
 * A press that a consumer already handled (`preventDefault`) goes to no layer.
 * Neither does an Escape that is part of an IME composition, because the IME
 * uses that key to cancel the composition. An Escape with Ctrl, Meta, or Alt
 * belongs to the browser, so it also goes to no layer.
 */
function onKeyDown(event: KeyboardEvent): void {
	if (event.key !== 'Escape' || hasBrowserModifier(event)) return

	if (event.defaultPrevented || isComposing(event)) return

	// A copy of the stack: a layer that a handler opens or closes changes the
	// next press, not this one.
	const layers = [topLayer(), ...transientLayers()]

	const handlers = layers.flatMap((layer) => (layer?.onEscape ? [layer.onEscape] : []))

	callEach(handlers, event)
}

/** Whether `event` presses outside the node of `layer`. A layer with no node has no boundary. */
function pressesOutside(layer: Layer, event: PointerEvent): boolean {
	const node = layer.node?.()

	return node != null && isOutsidePress(event, node, layer.reference?.() ?? null)
}

/** Whether `layer` takes `event` and stops it, as {@link registerLayer} gives the rules. */
function takesPress(layer: Layer, event: PointerEvent): boolean {
	if (layer.modal) {
		const node = layer.node?.()

		return node != null && !isOutsidePress(event, node)
	}

	return layer.onOutsidePress !== undefined && pressesOutside(layer, event)
}

/** The layer that takes `event`, from the top of the stack down. A transient layer takes none. */
function pressedLayer(event: PointerEvent): Layer | undefined {
	return entries.findLast(
		(entry) => isLive(entry) && !entry.layer.transient && takesPress(entry.layer, event),
	)?.layer
}

/**
 * Whether `layer` takes the press `event` (see {@link registerLayer}). A modal
 * overlay asks it for a press on its backdrop.
 *
 * @internal
 */
export function isPressTarget(layer: Layer, event: PointerEvent): boolean {
	return pressedLayer(event) === layer
}

/**
 * Routes a `pointerdown` to the layer that it reaches first, and to each
 * transient layer that it is outside of (see {@link registerLayer}).
 */
function onPointerDown(event: PointerEvent): void {
	const layers = [
		pressedLayer(event),
		...transientLayers().filter((layer) => pressesOutside(layer, event)),
	]

	const handlers = layers.flatMap((layer) => (layer?.onOutsidePress ? [layer.onOutsidePress] : []))

	callEach(handlers, event)
}

/**
 * The listener of an Escape claim: the window of the gesture, and the cancel
 * that an Escape press runs.
 *
 * @internal
 */
export type EscapeClaimListener = {
	/** The window of the gesture. */
	view: Window
	/** Cancels the gesture. */
	onEscape: (event: KeyboardEvent) => void
}

/**
 * Claims Escape for a live gesture, such as a pointer drag or a pointer resize, or for a
 * part of an overlay that closes before the overlay, such as the aside of a lightbox.
 * The claim puts a layer on top of the stack, so a dialog or a sheet around the
 * gesture lets the press go. Each gesture claims Escape only in this way.
 *
 * With a `listener`, the claim also listens on its `view`, in the capture
 * phase, and thus before each listener of the page. While the claim is on top,
 * an Escape press gets `preventDefault` and then goes to `onEscape`. Without a
 * listener, the claim only holds the top, for an owner that reads the key
 * itself, such as a sensor of dnd-kit.
 *
 * A keyboard lift does not claim Escape. Its focused item takes the press
 * first and marks it with `preventDefault`.
 *
 * @returns The release of the claim. Call it when the gesture ends. A second call does nothing.
 * @internal
 */
export function claimEscape(listener?: EscapeClaimListener): () => void {
	const layer: Layer = {}

	const unregister = registerLayer(layer)

	if (listener === undefined) return unregister

	const { view, onEscape } = listener

	const onCapture = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || topLayer() !== layer) return

		event.preventDefault()

		onEscape(event)
	}

	view.addEventListener('keydown', onCapture, true)

	return () => {
		view.removeEventListener('keydown', onCapture, true)

		unregister()
	}
}

/**
 * A listener of the overlay signal. It can give a function that runs when no
 * surface is open any more.
 *
 * @internal
 */
export type OverlaySignalListener = () => (() => void) | undefined

/** Each listener of the overlay signal, with the surface that it belongs to, if any. */
const signalListeners = new Map<OverlaySignalListener, object | undefined>()

/**
 * The functions that the listeners gave while a surface was open. They run
 * when the last open surface closes. A set, so a listener that gives the same
 * function for two signals runs it one time.
 */
const restores = new Set<() => void>()

/**
 * Whether `entry` is an open surface: a live layer with a node that is not
 * transient. An `Overlay` and each floating surface that is not a tooltip are
 * surfaces. A claim of Escape has no node, so it is not a surface.
 */
function isOpenSurface(entry: LayerEntry): boolean {
	return isLive(entry) && !entry.layer.transient && entry.layer.node !== undefined
}

/** Sends the overlay signal of a surface that opens, to each listener that `owner` does not own. */
function signal(owner: object | undefined): void {
	// A copy of the map: a listener that subscribes or unsubscribes during the
	// call changes the next signal, not this one.
	for (const [listener, listenerOwner] of [...signalListeners]) {
		if (owner !== undefined && listenerOwner === owner) continue

		const restore = listener()

		if (restore) restores.add(restore)
	}
}

/** Runs the functions that the listeners gave, when no surface is open any more. */
function settle(): void {
	if (entries.some(isOpenSurface)) return

	const pending = [...restores]

	restores.clear()

	for (const restore of pending) restore()
}

/**
 * Subscribes to the overlay signal. The listener runs when a surface opens: an
 * `Overlay` (dialog, sheet, drawer), or a floating surface that is not
 * transient, such as a popover, a menu, or a listbox. A tooltip closes on the
 * signal. A listener can give a function that runs when no surface is open any
 * more.
 *
 * A surface can open in another surface, such as a Listbox in a Popover. The
 * functions that the listeners gave therefore run only when the last open
 * surface closes, so a tooltip does not open again over the outer surface.
 *
 * @param owner - The surface that the listener belongs to. The signal of a
 * layer with the same `owner` does not go to the listener, so a surface does
 * not close itself.
 * @returns The call that removes the listener. It does not stop
 * a function that the listener gave for an earlier signal.
 *
 * @internal
 */
export function subscribeOverlaySignal(
	listener: OverlaySignalListener,
	owner?: object,
): () => void {
	signalListeners.set(listener, owner)

	return () => {
		signalListeners.delete(listener)
	}
}

/** The node of `layer`, or `null` before its portal mounts it. */
function readNode(layer: Layer): Element | null {
	return layer.node?.() ?? null
}

/** Whether `layer` covers `element`, which is not in the node of the layer. */
function covers(layer: Layer, element: Element): boolean {
	if (!layer.cover) return false

	const { scope } = layer.cover

	return !scope || scope.contains(element)
}

/**
 * Whether the backdrop of an overlay that covers `element` still comes in (an
 * `entering` layer). An overlay does not cover an element in its own node.
 * Before its portal mounts the node, the overlay holds nothing, so it covers
 * each element in its scope.
 *
 * @internal
 */
export function isUnderEnteringOverlay(element: Element): boolean {
	return entries.some(
		({ layer, phase }) =>
			phase === 'entering' && !readNode(layer)?.contains(element) && covers(layer, element),
	)
}

/**
 * Whether an open overlay is above `anchor`, the anchor of a float. A float
 * (tooltip, popover, menu) paints on the `float` rung of the stacking order,
 * above each overlay, because a float often opens from inside a panel. The
 * rung alone cannot tell where the anchor is, so `useFloatingPosition` hides a
 * float while an overlay above its anchor is open. A `leaving` overlay still
 * covers, so a float does not paint over the panel while the panel leaves.
 *
 * The anchor is in an overlay when the node of the overlay holds it. When an
 * overlay holds an overlay of its own, the higher overlay holds the anchor.
 * Only an overlay above that overlay can cover the anchor. An anchor in a
 * floating surface belongs to the place that the surface opened from, so the
 * search goes on from the reference of the surface. An anchor in no overlay
 * and in no surface is on the page, and each overlay can cover it.
 *
 * A surface that published no reference can belong to any overlay. Its anchors
 * are not covered, and their floats keep the `float` rung. So are the anchors
 * of surfaces whose references make a loop.
 *
 * The DOM order cannot give the order of the overlays. Under a `<UIProvider>`
 * with a `portalContainer`, each portal is a sibling node of one container, and
 * that container can come before the page.
 *
 * @internal
 */
export function isCoveredByOverlay(anchor: Element): boolean {
	return hasOverlayAbove(anchor, () => true)
}

/**
 * Whether an overlay above `anchor` dims it. An overlay with no backdrop, such as the
 * viewer of a Lightbox, covers the anchor ({@link isCoveredByOverlay}) and does not dim it.
 *
 * @internal
 */
export function isDimmedByOverlay(anchor: Element): boolean {
	return hasOverlayAbove(anchor, ({ cover }) => cover?.dims === true)
}

/**
 * The nodes of the overlays above the overlay of `box`. An overlay that seals the page does not
 * seal them. Two overlays can mount at the same time, so the lower one can find the higher one
 * in the page.
 *
 * @param box - The node of an overlay on the stack.
 * @internal
 */
export function overlaysAbove(box: Element): Element[] {
	const nodes = entries.flatMap(({ layer }) => {
		const node = layer.cover && readNode(layer)

		return node ? [node] : []
	})

	return nodes.slice(nodes.indexOf(box) + 1)
}

/**
 * The element that gets the focus in the top modal overlay that is open, not in its exit, and
 * over the whole page, if any. An overlay in a container does not count, because the page
 * outside the container is live.
 *
 * @internal
 */
export function topModalTarget(): Element | null {
	const entry = entries.findLast(
		({ layer, phase }) => layer.modal && layer.cover?.scope === null && phase !== 'leaving',
	)

	return entry ? (entry.layer.initialFocus?.() ?? readNode(entry.layer)) : null
}

/** Whether an overlay that covers `anchor` passes `test`. {@link isCoveredByOverlay} gives the rules. */
function hasOverlayAbove(anchor: Element, test: (layer: Layer) => boolean): boolean {
	const overlays = entries.flatMap(({ layer }) => (layer.cover ? [layer] : []))

	if (overlays.length === 0) return false

	const counts = (layer: Layer, element: Element) => covers(layer, element) && test(layer)

	let element: Element = anchor

	const visited = new Set<Element>()

	for (;;) {
		const index = overlays.findLastIndex((layer) => readNode(layer)?.contains(element) ?? false)

		if (index !== -1) return overlays.slice(index + 1).some((layer) => counts(layer, element))

		const portal = closestFloatingPortal(element)

		if (!portal) return overlays.some((layer) => counts(layer, element))

		if (visited.has(portal)) return false

		visited.add(portal)

		const reference = portalReference(portal)

		if (!reference) return false

		element = reference
	}
}

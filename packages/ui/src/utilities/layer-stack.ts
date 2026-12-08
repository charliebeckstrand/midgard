import { subscribeDocumentEvent } from './document-listener'
import { isOutsidePress } from './floating-portal-registry'
import { isComposing } from './is-composing'
import { callEach } from './listener-registry'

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
 */

/** An open layer on the stack. @internal */
export type Layer = {
	/**
	 * A transient layer, such as a tooltip, is never the top layer. It closes on
	 * each Escape press, and the layer below still gets the press.
	 */
	transient?: boolean
	/** Runs on an Escape press while the layer is the top layer, or on each press for a transient layer. */
	onEscape?: (event: KeyboardEvent) => void
	/** The boundary of an outside press, or `null` before the surface mounts. */
	element?: () => Element | null
	/** The trigger of a floating surface, which is part of its boundary. */
	reference?: () => Element | null
	/** Runs on a press outside the boundary that the layers above let go (see {@link registerLayer}). */
	onOutsidePress?: (event: PointerEvent) => void
	/**
	 * A modal layer covers the page under its element, backdrop included. It
	 * takes each press in its element, and the layers below do not get the
	 * press. It closes on a press on its backdrop, not through `onOutsidePress`.
	 */
	modal?: boolean
}

type LayerEntry = { layer: Layer; order: number | undefined }

/** The open layers, from the lowest to the highest. */
const entries: LayerEntry[] = []

let lastOrder = 0

/** Removes the document listeners. Set while the stack holds a layer. */
let unsubscribe: (() => void) | undefined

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
 * - A layer with an `onOutsidePress` takes a press outside its element. So a
 *   press outside a menu in a dialog closes the menu only, as Escape does.
 * - A layer that holds the press lets it go on. So a press in a popover beside
 *   a non-modal sheet still closes the sheet.
 * - A layer with no `onOutsidePress`, or with no element, lets the press go on.
 * - A modal layer takes each press in its element, backdrop included.
 *
 * Each transient layer that the press is outside of gets the press too. The
 * test of a boundary is `isOutsidePress`.
 *
 * @param order - The open order from {@link takeLayerOrder}. The layer goes
 * below each layer with a higher order. With no order, the layer goes on top,
 * and no later layer goes below it.
 * @internal
 */
export function registerLayer(layer: Layer, order?: number): () => void {
	const entry: LayerEntry = { layer, order }

	let at = entries.length

	while (order !== undefined && at > 0) {
		const below = entries[at - 1]?.order

		if (below === undefined || below < order) break

		at -= 1
	}

	entries.splice(at, 0, entry)

	unsubscribe ??= subscribe()

	return () => {
		const index = entries.indexOf(entry)

		if (index === -1) return

		entries.splice(index, 1)

		if (entries.length > 0) return

		unsubscribe?.()

		unsubscribe = undefined
	}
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

/** The top layer: the highest layer that is not transient. */
function topLayer(): Layer | undefined {
	return entries.findLast((entry) => !entry.layer.transient)?.layer
}

/**
 * Routes an Escape press to the top layer and to each transient layer. A
 * layer whose handler throws does not stop the others ({@link callEach}).
 *
 * A press that a consumer already handled (`preventDefault`) goes to no layer.
 * Neither does an Escape that is part of an IME composition, because the IME
 * uses that key to cancel the composition.
 */
function onKeyDown(event: KeyboardEvent): void {
	if (event.key !== 'Escape' || event.defaultPrevented || isComposing(event)) return

	// A copy of the stack: a layer that a handler opens or closes changes the
	// next press, not this one.
	const layers = [
		topLayer(),
		...entries.filter((entry) => entry.layer.transient).map((entry) => entry.layer),
	]

	const handlers = layers.flatMap((layer) => (layer?.onEscape ? [layer.onEscape] : []))

	callEach(handlers, event)
}

/** Whether `event` presses outside the boundary of `layer`. A layer with no element has no boundary. */
function pressesOutside(layer: Layer, event: PointerEvent): boolean {
	const element = layer.element?.()

	return element != null && isOutsidePress(event, element, layer.reference?.() ?? null)
}

/** Whether `layer` takes `event` and stops it, as {@link registerLayer} gives the rules. */
function takesPress(layer: Layer, event: PointerEvent): boolean {
	if (layer.modal) {
		const element = layer.element?.()

		return element != null && !isOutsidePress(event, element)
	}

	return layer.onOutsidePress !== undefined && pressesOutside(layer, event)
}

/** The layer that takes `event`, from the top of the stack down. A transient layer takes none. */
function pressedLayer(event: PointerEvent): Layer | undefined {
	return entries.findLast(({ layer }) => !layer.transient && takesPress(layer, event))?.layer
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
	const target = pressedLayer(event)

	const layers = [
		target?.modal ? undefined : target,
		...entries
			.map((entry) => entry.layer)
			.filter((layer) => layer.transient && pressesOutside(layer, event)),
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
 * Claims Escape for a live gesture, such as a pointer drag or a pointer resize.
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

import { subscribeDocumentEvent } from './document-listener'
import { isComposing } from './is-composing'
import { callEach } from './listener-registry'

/**
 * Stack of the open surfaces and the live gestures, in open order. One
 * document listener routes each Escape press through the stack, so stacked
 * surfaces close one per press, innermost first. A menu inside a dialog, or a
 * dialog over a sheet, each consume their own press instead of every open
 * surface closing at once.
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
}

type LayerEntry = { layer: Layer; order: number | undefined }

/** The open layers, from the lowest to the highest. */
const entries: LayerEntry[] = []

let lastOrder = 0

/** Removes the document listener. Set while the stack holds a layer. */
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

	unsubscribe ??= subscribeDocumentEvent('keydown', onKeyDown)

	return () => {
		const index = entries.indexOf(entry)

		if (index === -1) return

		entries.splice(index, 1)

		if (entries.length > 0) return

		unsubscribe?.()

		unsubscribe = undefined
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

/**
 * Stack of open Escape-dismissable surfaces. Layered dismissal closes one
 * surface per Escape press, innermost first. A menu inside a dialog, or a
 * dialog over a sheet, each consume their own press instead of every open
 * surface closing at once. The topmost layer alone responds to Escape.
 *
 * A layer registers from an effect, and React runs the effects of one commit
 * child first. A parent and a child that open in the same commit therefore
 * register child first, which puts the parent on top. An `order` from
 * {@link takeDismissOrder} fixes this. The render that opens a layer takes the
 * order, and React renders a parent before its child and an earlier open
 * before a later open. The stack sorts on that order.
 */
type DismissEntry = { layer: object; order: number | undefined }

const layers: DismissEntry[] = []

let lastOrder = 0

/**
 * Gives the next open order for {@link registerDismissLayer}. Call it in the
 * render that opens a layer, so that the order follows the render order.
 *
 * @internal
 */
export function takeDismissOrder(): number {
	lastOrder += 1

	return lastOrder
}

/**
 * Puts `layer` on the dismiss stack; returns the matching unregister fn.
 *
 * @param order - The open order from {@link takeDismissOrder}. The layer goes
 * below each layer with a higher order. With no order, the layer goes on top,
 * and no later layer goes below it.
 * @internal
 */
export function registerDismissLayer(layer: object, order?: number): () => void {
	const entry: DismissEntry = { layer, order }

	let at = layers.length

	while (order !== undefined && at > 0) {
		const below = layers[at - 1]?.order

		if (below === undefined || below < order) break

		at -= 1
	}

	layers.splice(at, 0, entry)

	return () => {
		const index = layers.indexOf(entry)

		if (index !== -1) layers.splice(index, 1)
	}
}

/** True when `layer` is the topmost layer on the dismiss stack. @internal */
export function isTopDismissLayer(layer: object): boolean {
	return layers.at(-1)?.layer === layer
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
 * The claim puts a layer on top of the dismiss stack, so a dialog or a sheet
 * around the gesture lets the press go. Each gesture claims Escape only in this
 * way.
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
	const layer = {}

	const unregister = registerDismissLayer(layer)

	if (listener === undefined) return unregister

	const { view, onEscape } = listener

	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key !== 'Escape' || !isTopDismissLayer(layer)) return

		event.preventDefault()

		onEscape(event)
	}

	view.addEventListener('keydown', onKeyDown, true)

	return () => {
		view.removeEventListener('keydown', onKeyDown, true)

		unregister()
	}
}

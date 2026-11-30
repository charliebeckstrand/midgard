'use client'

/**
 * Calls `update` when the scroll extent of `node` can change. A resize of the
 * node or of a direct child can change it, and so can a child addition or
 * removal.
 *
 * The call does not run `update` at once. The first report of the observer
 * runs it after the layout of the frame and before its paint. Thus the caller
 * does not measure on attach.
 *
 * @param node - The scroll container to watch.
 * @param update - The measurement to run again.
 * @returns A function that stops the watch.
 * @internal
 */
export function observeScrollExtent(node: HTMLElement, update: () => void): () => void {
	const resizes = new ResizeObserver(update)

	const observeChildren = () => {
		resizes.disconnect()

		resizes.observe(node)

		for (const child of node.children) resizes.observe(child)
	}

	observeChildren()

	// Children added or removed after mount change the scroll extent without
	// resizing any observed element. Re-seat the observer: the new observation
	// reports the new extent before the paint.
	const mutations = new MutationObserver(observeChildren)

	mutations.observe(node, { childList: true })

	return () => {
		mutations.disconnect()

		resizes.disconnect()
	}
}

import { subscribeDocumentEvent } from '../../utilities/document-listener'

/** Finds the child of `parent` that holds `node`, or `null`. */
function findChild(parent: Element, node: Node | null): Element | null {
	for (let at = node; at; at = at.parentNode) {
		if (at.parentNode === parent) return at as Element
	}

	return null
}

/** Whether the moving end of `selection` is before its fixed end. */
function isBackward({ anchorNode, anchorOffset, focusNode, focusOffset }: Selection): boolean {
	if (!anchorNode || !focusNode) return false

	if (anchorNode === focusNode) return focusOffset < anchorOffset

	const order = anchorNode.compareDocumentPosition(focusNode)

	return (order & Node.DOCUMENT_POSITION_PRECEDING) !== 0
}

/**
 * Keeps a selection where it is while its end is over the clear space between the runs of a
 * page.
 *
 * Each run is on its own in the page, so the browser finds no text near a point between two
 * runs, and it takes the start or the end of the page in its place. A drag from line to line
 * would then flash the whole page. A backstop fills the page under the runs. It sits in the
 * document next to the run that holds the moving end of the selection, so a point between the
 * runs resolves to that end.
 *
 * @remarks The backstop is there only from a change of the selection to the end of the press. A
 * press that starts between two runs then starts at the page, and not at an old selection.
 *
 * @param runs - The element whose children are the runs of the page.
 * @returns A function that stops the hold.
 * @internal
 */
export function steadySelection(runs: HTMLElement): () => void {
	const backstop = document.createElement('div')

	backstop.dataset.slot = 'pdf-viewer-text-backstop'

	function place() {
		const selection = document.getSelection()

		const run = findChild(runs, selection?.focusNode ?? null)

		if (!selection || !run || run === backstop) return

		// An end at the start of a run holds none of its text, so it is the end of the run before.
		const before = selection.focusOffset === 0 || isBackward(selection)

		const neighbor = before ? run.previousSibling : run.nextSibling

		if (neighbor !== backstop)
			run.insertAdjacentElement(before ? 'beforebegin' : 'afterend', backstop)
	}

	const remove = () => backstop.remove()

	const stops = [
		subscribeDocumentEvent('selectionchange', place),
		subscribeDocumentEvent('pointerdown', remove),
		subscribeDocumentEvent('pointerup', remove),
		subscribeDocumentEvent('pointercancel', remove),
		remove,
	]

	return () => {
		for (const stop of stops) stop()
	}
}

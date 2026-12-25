import { subscribeDocumentEvent } from '../../utilities/document-listener'
import { isPrimaryPress } from '../../utilities/primary-press'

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
 * runs. It takes the start or the end of the page in its place, so a drag from line to line
 * would flash the whole page. A backstop fills the page under the runs. In the document, it is
 * next to the run that holds the moving end of the selection. A point between the runs thus
 * resolves to that end.
 *
 * @remarks The backstop is there only while the reader drags. While it is there, the
 * highlighted regions let the pointer through to the text under them (the `highlights` slot of
 * the kata). A backstop that stayed would thus take the next press from a region. A finger drags the
 * handles of a selection with no pointer event, so on touch the backstop goes at the next press.
 *
 * @param runs - The element whose children are the runs of the page.
 * @returns A function that stops the hold.
 * @internal
 */
export function steadySelection(runs: HTMLElement): () => void {
	const backstop = document.createElement('div')

	backstop.dataset.slot = 'pdf-viewer-text-backstop'

	let pressed = false

	let pressedRun = false

	let touch = false

	/**
	 * Whether the change of `selection` is a drag, or the start of one. A press on a run places
	 * the backstop before the pointer moves, so the first move holds too. A press between two
	 * runs waits for text, because a backstop under a plain click would change its target, and
	 * WebKit then sends no click.
	 */
	function isDragged(selection: Selection) {
		return selection.isCollapsed ? pressedRun : pressed || touch
	}

	function place() {
		const selection = document.getSelection()

		const run = findChild(runs, selection?.focusNode ?? null)

		if (!selection || !run || run === backstop || !isDragged(selection)) return

		// An end at the start of a run holds none of its text, so it is the end of the run before.
		const before = selection.focusOffset === 0 || isBackward(selection)

		const neighbor = before ? run.previousSibling : run.nextSibling

		if (neighbor !== backstop)
			run.insertAdjacentElement(before ? 'beforebegin' : 'afterend', backstop)
	}

	function handleDown(event: PointerEvent) {
		// A context menu can take the release of a secondary press, so such a press starts no drag.
		pressed = isPrimaryPress(event)

		pressedRun = pressed && event.target !== runs && runs.contains(event.target as Node)

		touch = event.pointerType === 'touch'

		backstop.remove()
	}

	function handleRelease() {
		pressed = false

		pressedRun = false

		backstop.remove()
	}

	const stops = [
		subscribeDocumentEvent('selectionchange', place),
		subscribeDocumentEvent('pointerdown', handleDown),
		subscribeDocumentEvent('pointerup', handleRelease),
		subscribeDocumentEvent('pointercancel', handleRelease),
		handleRelease,
	]

	return () => {
		for (const stop of stops) stop()
	}
}

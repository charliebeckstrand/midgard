import { subscribeDocumentEvent } from '../../utilities/document-listener'
import { isPrimaryPress } from '../../utilities/primary-press'

/**
 * Marks the runs of a page with `data-selecting` while the reader selects their text.
 *
 * The kata reads the mark. The highlighted regions then let the pointer through to the text
 * under them, and the space around the page takes no selection. A drag that crosses a region
 * or leaves the page thus holds its end.
 *
 * @remarks A finger drags the handles of a selection with no pointer event. On touch, the mark
 * thus stays while the page has selected text.
 *
 * @param runs - The element whose children are the runs of the page.
 * @returns A function that stops the marks.
 * @internal
 */
export function markSelecting(runs: HTMLElement): () => void {
	let pressed = false

	let pressedRun = false

	let touch = false

	function mark(selecting: boolean) {
		if (selecting) runs.dataset.selecting = ''
		else delete runs.dataset.selecting
	}

	/** Whether the page has selected text. */
	function isSelected() {
		const selection = document.getSelection()

		return (
			selection !== null &&
			!selection.isCollapsed &&
			selection.rangeCount > 0 &&
			selection.getRangeAt(0).intersectsNode(runs)
		)
	}

	function handleChange() {
		const held = pressed || touch

		mark(pressedRun || (held && isSelected()))
	}

	function handleDown(event: PointerEvent) {
		// A context menu can take the release of a secondary press, so such a press starts no drag.
		pressed = isPrimaryPress(event)

		pressedRun = pressed && runs.contains(event.target as Node)

		touch = event.pointerType === 'touch'

		// A press on a region keeps its target, also while the page has selected text.
		mark(pressedRun)
	}

	function handleRelease() {
		pressed = false

		pressedRun = false

		mark(false)
	}

	function handleCancel() {
		handleRelease()

		// The hold that selects text cancels the pointer of the finger.
		handleChange()
	}

	const stops = [
		subscribeDocumentEvent('selectionchange', handleChange),
		subscribeDocumentEvent('pointerdown', handleDown),
		subscribeDocumentEvent('pointerup', handleRelease),
		subscribeDocumentEvent('pointercancel', handleCancel),
	]

	return () => {
		for (const stop of stops) stop()

		delete runs.dataset.selecting
	}
}

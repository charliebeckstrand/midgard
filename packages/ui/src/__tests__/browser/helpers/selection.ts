/**
 * The text that the browser selects for a triple click on `word`: its paragraph.
 * The selection has no input event, so a case can read it during a motion.
 */
export function readParagraph(word: Element): string {
	const selection = window.getSelection() as Selection

	selection.collapse(word.lastChild, 1)

	selection.modify('move', 'backward', 'paragraphboundary')

	selection.modify('extend', 'forward', 'paragraphboundary')

	const text = String(selection)

	selection.removeAllRanges()

	return text.trim()
}

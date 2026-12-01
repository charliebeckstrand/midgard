/**
 * Makes a floating element only as wide as the longest line of its text.
 *
 * A box that wraps its text keeps the full width that is available to it. A
 * line that wraps at a max-width thus leaves an empty band at the end of the
 * box, as wide as the part of the next word that did not fit. CSS has no width
 * that shrinks to the wrapped lines: `text-wrap: balance` and `pretty` move the
 * breaks, and the box keeps its width.
 *
 * The function clears the width, reads the line boxes of the content, and
 * writes the widest line, plus the padding and the border of the panel, as the
 * width of the floating element. The lines then break at the same points. The
 * write only makes the element narrower. Content that holds a block child gives
 * a line box as wide as the panel, so the element keeps its width.
 *
 * The panel is the first element child of the floating element, and it holds
 * the padding. The line boxes of a range include each transform, for example
 * the scale of an entrance, so the function scales them back to the layout of
 * the panel.
 *
 * @internal
 */
export function fitWidthToText(floating: HTMLElement) {
	floating.style.width = ''

	const panel = floating.firstElementChild

	if (!(panel instanceof HTMLElement)) return

	const range = floating.ownerDocument.createRange()

	range.selectNodeContents(panel)

	let start = Number.POSITIVE_INFINITY

	let end = Number.NEGATIVE_INFINITY

	for (const line of range.getClientRects()) {
		if (line.width === 0) continue

		start = Math.min(start, line.left)

		end = Math.max(end, line.right)
	}

	const drawn = panel.getBoundingClientRect().width

	if (end <= start || drawn === 0) return

	const scale = panel.offsetWidth / drawn

	const { paddingLeft, paddingRight } = getComputedStyle(panel)

	const content =
		panel.clientWidth - Number.parseFloat(paddingLeft) - Number.parseFloat(paddingRight)

	const width = Math.ceil((end - start) * scale + floating.offsetWidth - content)

	if (width < floating.offsetWidth) floating.style.width = `${width}px`
}

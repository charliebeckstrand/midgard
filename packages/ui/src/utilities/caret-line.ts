/** The top and the bottom edge of a caret line, in pixels from the top of the layout viewport. @internal */
export type CaretLine = { top: number; bottom: number }

/**
 * Measures the part of the caret line that `field` shows. The result is `null` for a field
 * of one line, and for a field that does not hold the selection. It is also `null` when the
 * field scrolls its own text and the caret is out of its view.
 *
 * @param field - The focused field: a text area, or editable content.
 * @internal
 */
export function readCaretLine(field: HTMLElement): CaretLine | null {
	const line = readLine(field)

	if (!line) return null

	const box = field.getBoundingClientRect()

	const top = Math.max(line.top, box.top)

	const bottom = Math.min(line.bottom, box.bottom)

	return top < bottom ? { top, bottom } : null
}

/** The line of the caret in `field`, also where the field scrolls it out of view. */
function readLine(field: HTMLElement): CaretLine | null {
	if (field instanceof HTMLTextAreaElement) return readTextareaLine(field)

	return field.isContentEditable ? readEditableLine(field) : null
}

/**
 * No browser gives the place of the caret in a text area. So a copy of the field takes the
 * text before the caret, and the height of that text gives the line. The copy is a text
 * area too, because each browser gives the text of one its own inset and line breaks.
 *
 * The browser can put the start of a word at the end of a line and the full word on the
 * next line. The text before the caret does not show which, so the result also covers the
 * line after it, when the text has one.
 */
function readTextareaLine(field: HTMLTextAreaElement): CaretLine {
	const copy = field.cloneNode() as HTMLTextAreaElement

	// The copy is in the document only for the measure, in the same task. It must not give
	// the form a second control, or the page a second id. A placeholder adds its own height.
	for (const name of ['id', 'name', 'form', 'required', 'autofocus', 'placeholder'])
		copy.removeAttribute(name)

	// The border takes no part in the scroll height, and a scrollbar of the field takes width.
	Object.assign(copy.style, {
		position: 'absolute',
		top: '0',
		visibility: 'hidden',
		boxSizing: 'border-box',
		width: `${field.clientWidth}px`,
		minWidth: '0',
		maxWidth: 'none',
		height: '0',
		minHeight: '0',
		border: '0',
		overflow: 'hidden',
	})

	field.after(copy)

	const { paddingTop, paddingBottom } = getComputedStyle(copy)

	const readBottom = (text: string) => {
		copy.value = text

		return copy.scrollHeight - Number.parseFloat(paddingBottom)
	}

	const line = readBottom('') - Number.parseFloat(paddingTop)

	const { value, selectionStart, selectionEnd, selectionDirection } = field

	const bottom = readBottom(
		value.slice(0, selectionDirection === 'backward' ? selectionStart : selectionEnd),
	)

	const end = readBottom(value)

	copy.remove()

	const origin = field.getBoundingClientRect().top + field.clientTop - field.scrollTop

	return { top: origin + bottom - line, bottom: origin + Math.min(bottom + line, end) }
}

/**
 * The line of the caret in editable content. A caret between two nodes, such as in an
 * empty block, can have no box. The first line of the content after the caret then gives the
 * line. A caret after all the content takes the last line.
 */
function readEditableLine(field: HTMLElement): CaretLine | null {
	const { focusNode, focusOffset } = field.ownerDocument.getSelection() ?? {}

	if (!focusNode || focusOffset === undefined || !field.contains(focusNode)) return null

	const range = field.ownerDocument.createRange()

	range.setStart(focusNode, focusOffset)

	const box = range.getClientRects()[0]

	if (box) return box

	const next = focusNode.childNodes[focusOffset]

	let leaf: Node = next ?? focusNode

	for (let child: Node | null = leaf; child; child = next ? child.firstChild : child.lastChild)
		leaf = child

	if (leaf instanceof Element) return leaf.getBoundingClientRect()

	range.selectNode(leaf)

	return [...range.getClientRects()].at(next ? 0 : -1) ?? null
}

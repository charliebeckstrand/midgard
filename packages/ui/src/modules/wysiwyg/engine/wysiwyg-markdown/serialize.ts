import type { Node, Slice } from 'prosemirror-model'
import type { MarkdownRange } from '../../../../components/markdown/markdown-ranges'
import { schema } from '../wysiwyg-schema'
import { blocks } from './block'
import type { RangeMarks } from './inline'
import { inline } from './inline'

/**
 * The Markdown of a doc, in one normal form: `**strong**`, `*em*`,
 * `~~strike~~`, `-` bullets, `1.` items, and fenced code. Text that would read
 * as syntax is escaped, so a message shows what the field shows. A `raw` atom
 * goes out as its source.
 *
 * @internal
 */
export function serializeMarkdown(doc: Node): string {
	return blocks(doc, false, undefined)
}

/**
 * The plain text of a copy. A slice in one textblock is the inline content of
 * that block: the code of a code block, so a line that the reader copies
 * pastes as the field shows it, such as into a terminal, and the inline
 * Markdown of each other block, so a word of a heading or a list item does not
 * paste as a heading or an item. A selected inline atom, such as an image, is
 * the inline Markdown of the atom. Each other slice is its Markdown, so a paste
 * into a field keeps its formatting.
 *
 * @internal
 */
export function clipboardText(slice: Slice): string {
	let content = slice.content

	// The textblock is in the slice when each node above it is open on both sides.
	for (let depth = 0; depth < Math.min(slice.openStart, slice.openEnd); depth++) {
		const only = content.childCount === 1 ? content.firstChild : null

		if (!only) break

		if (only.isTextblock) return only.type.spec.code ? only.textContent : inline(only, undefined)

		content = only.content
	}

	if (content.firstChild?.isInline) {
		return inline(schema.nodes.paragraph.create(null, content), undefined)
	}

	const doc = schema.topNodeType.createAndFill(null, slice.content)

	return doc ? serializeMarkdown(doc) : slice.content.textBetween(0, slice.content.size, '\n\n')
}

/**
 * The Markdown of a doc, as {@link serializeMarkdown} gives it, and the range
 * of each `range` mark in it. A range starts at its first piece and ends after
 * its last piece. The white space at either end of a piece is not in it.
 *
 * @remarks The serializer marks the edges of each piece with two characters
 * that the doc does not hold, and then reads their offsets and removes them.
 * The marks thus move with each change that the serializer makes to a line,
 * such as the `> ` of a quote or the indent of a list item.
 * @param ranged - Whether the doc holds a `range` mark. A caller that keeps
 *   this state gives it, so the serializer does not read the whole doc for it.
 * @internal
 */
export function serializeMarkdownRanges(
	doc: Node,
	ranged = doc.rangeHasMark(0, doc.content.size, schema.marks.range),
): {
	markdown: string
	ranges: MarkdownRange[]
} {
	const marks = ranged ? rangeMarks(doc) : undefined

	if (!marks) return { markdown: serializeMarkdown(doc), ranges: [] }

	const marked = blocks(doc, false, marks)

	const spans = new Map<string, { start: number; end: number }>()

	let markdown = ''

	let piece = 0

	for (const char of marked) {
		if (char === marks.open) {
			const id = marks.ids[piece++] as string

			if (!spans.has(id)) spans.set(id, { start: markdown.length, end: markdown.length })
		} else if (char === marks.close) {
			const span = spans.get(marks.ids[piece - 1] as string)

			if (span) span.end = markdown.length
		} else {
			markdown += char
		}
	}

	const ranges = [...spans].map(([id, { start, end }]) => ({
		id,
		start,
		end,
		quote: markdown.slice(start, end),
	}))

	return { markdown, ranges }
}

/**
 * The edge marks of a doc that holds a range. Each mark is a character of the
 * private use area that no text and no attribute of the doc holds, or
 * `undefined` when the doc holds each of them.
 *
 * @internal
 */
function rangeMarks(doc: Node): RangeMarks | undefined {
	const used = new Set<string>()

	doc.descendants((node) => {
		for (const text of [
			node.text,
			...Object.values(node.attrs),
			...node.marks.flatMap((mark) => Object.values(mark.attrs)),
		]) {
			if (typeof text === 'string') for (const char of text) used.add(char)
		}
	})

	const free: string[] = []

	for (let code = 0xe000; code <= 0xf8ff && free.length < 2; code++) {
		const char = String.fromCharCode(code)

		if (!used.has(char)) free.push(char)
	}

	const [open, close] = free

	return open && close ? { open, close, ids: [] } : undefined
}

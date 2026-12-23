/**
 * The text of a review and the selection in it. `start` and `end` are the
 * offsets of the selection, and they are equal for a caret.
 */
export type ReviewEdit = {
	value: string
	start: number
	end: number
}

/** The Markdown marker of each inline format of the review toolbar. */
const REVIEW_MARKERS = {
	bold: '**',
	italic: '_',
} as const

/** A letter or a digit of any script: a character that continues a word. */
const WORD = /[\p{L}\p{M}\p{N}]/u

/** An inline format of the review toolbar. */
export type ReviewMarker = keyof typeof REVIEW_MARKERS

/**
 * Puts the marker of `format` on each side of the selection, or removes it when
 * it is there.
 *
 * The selection shrinks past its spaces first, because Markdown does not read
 * `** word **` as bold. A caret gets a pair of markers with the caret between
 * them, so the next text that the reader types has the format.
 *
 * Markdown reads `_` as italic only at the bounds of a word, so `wo_r_d` stays
 * plain text. Thus for italic, a selection that touches a word grows to the
 * bounds of that word first. A caret grows only when it is in a word, and it
 * stays a caret, so the next text that the reader types does not replace the
 * word. A caret at the end of a word gets a pair of markers.
 *
 * @param edit - The text and the selection.
 * @param format - The format to put on or take off.
 * @returns The new text, with the selection on the same words.
 */
export function toggleMarker(edit: ReviewEdit, format: ReviewMarker): ReviewEdit {
	const marker = REVIEW_MARKERS[format]

	const { value } = edit

	let { start, end } = edit

	while (start < end && /\s/.test(value.charAt(start))) start++

	while (end > start && /\s/.test(value.charAt(end - 1))) end--

	const caret = start === end ? start : undefined

	if (format === 'italic') [start, end] = growToWord(value, start, end)

	const result = applyMarker(value, start, end, marker)

	if (caret === undefined || start === end) return result

	// The caret grew to its word. It moves with the marker in front of it.
	const at = caret + (result.value.length - value.length) / 2

	return { value: result.value, start: at, end: at }
}

/**
 * The range from `start` to `end`, grown to the bounds of the words that it
 * touches. A caret grows only when it is in a word.
 */
function growToWord(value: string, start: number, end: number): [number, number] {
	const isWord = (at: number) => WORD.test(value.charAt(at))

	if (start === end && !(isWord(start - 1) && isWord(start))) return [start, end]

	let from = start

	let to = end

	while (isWord(from - 1)) from--

	while (isWord(to)) to++

	return [from, to]
}

/** Removes the marker around the range from `start` to `end`, or puts it there. */
function applyMarker(value: string, start: number, end: number, marker: string): ReviewEdit {
	const size = marker.length

	// The markers are outside the selection.
	if (value.slice(start - size, start) === marker && value.slice(end, end + size) === marker) {
		return {
			value: value.slice(0, start - size) + value.slice(start, end) + value.slice(end + size),
			start: start - size,
			end: end - size,
		}
	}

	const selected = value.slice(start, end)

	// The markers are the ends of the selection.
	if (selected.length >= size * 2 && selected.startsWith(marker) && selected.endsWith(marker)) {
		return {
			value: value.slice(0, start) + selected.slice(size, -size) + value.slice(end),
			start,
			end: end - size * 2,
		}
	}

	return {
		value: value.slice(0, start) + marker + selected + marker + value.slice(end),
		start: start + size,
		end: end + size,
	}
}

/** A list format of the review toolbar. */
export type ReviewList = 'bulleted' | 'numbered'

const LIST_PREFIX = /^(?:- |\d+\. )/

const PREFIX: Record<ReviewList, RegExp> = {
	bulleted: /^- /,
	numbered: /^\d+\. /,
}

/**
 * Makes each line of the selection an item of a list, or makes the lines text
 * again when each one is already an item of that kind.
 *
 * A line in the other kind of list changes to this kind, so a bulleted list
 * becomes a numbered list in one press. A numbered list counts from 1.
 *
 * @param edit - The text and the selection.
 * @param kind - The kind of list.
 * @returns The new text. A caret stays on its text, and a range selects the
 * lines.
 */
export function toggleList(edit: ReviewEdit, kind: ReviewList): ReviewEdit {
	const { value, start, end } = edit

	// At the start of the text there is no line break before the caret. A search
	// from -1 reads the first character, and finds the break of an empty first line.
	const from = start === 0 ? 0 : value.lastIndexOf('\n', start - 1) + 1

	// A selection that ends just after a line break holds no character of the
	// next line, so the next line stays as it is.
	const next = value.indexOf('\n', end > start && value.charAt(end - 1) === '\n' ? end - 1 : end)

	const to = next === -1 ? value.length : next

	const lines = value.slice(from, to).split('\n')

	const shouldRemove = lines.every((line) => PREFIX[kind].test(line))

	const changed = lines.map((line, index) => {
		const text = line.replace(LIST_PREFIX, '')

		if (shouldRemove) return text

		return `${kind === 'bulleted' ? '- ' : `${index + 1}. `}${text}`
	})

	const block = changed.join('\n')

	const result = value.slice(0, from) + block + value.slice(to)

	if (start === end) {
		const caret = Math.max(from, start + (changed[0] ?? '').length - (lines[0] ?? '').length)

		return { value: result, start: caret, end: caret }
	}

	return { value: result, start: from, end: from + block.length }
}

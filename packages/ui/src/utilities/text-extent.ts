import { TEXT_METRICS } from '../fonts/text-metrics'

/** A face of the sans family that the table of text widths holds. @internal */
export type TextFace = keyof typeof TEXT_METRICS.faces

/**
 * The extent of one line of text, in pixels.
 *
 * @internal
 */
export type TextExtent = {
	/** The sum of the advances, with the kerning: the length that `getComputedTextLength` gives. */
	advance: number
	/** The box of the advances and of the ink, which can paint past the advance at each end. */
	width: number
}

/** One face of the table, as numbers. @internal */
type FaceTable = {
	scale: number
	advances: number[]
	inkStarts: number[]
	inkEnds: number[]
	kerning: number[]
}

/** The table as numbers: each list of the module is a string, so each list parses once, on first use. @internal */
type Table = {
	indexByPoint: Map<number, number>
	firstClasses: number[]
	secondClasses: number[]
	faces: Map<TextFace, FaceTable>
}

let table: Table | undefined

/** The numbers of a list of the table. */
function numbers(list: string): number[] {
	return list.split(',').map(Number)
}

/** The index in the table of each code point, from the ranges of the table. */
function pointIndexes(ranges: string): Map<number, number> {
	const indexes = new Map<number, number>()

	for (const range of ranges.split(',')) {
		const [first = '', last = first] = range.split('-')

		for (let point = Number.parseInt(first, 16); point <= Number.parseInt(last, 16); point++) {
			indexes.set(point, indexes.size)
		}
	}

	return indexes
}

/** The table, parsed on first use. */
function getTable(): Table {
	table ??= {
		indexByPoint: pointIndexes(TEXT_METRICS.codePoints),
		firstClasses: numbers(TEXT_METRICS.firstClasses),
		secondClasses: numbers(TEXT_METRICS.secondClasses),
		faces: new Map(),
	}

	return table
}

/** The table of `face`, parsed on first use. */
function getFace({ faces }: Table, face: TextFace): FaceTable {
	let parsed = faces.get(face)

	if (!parsed) {
		const source = TEXT_METRICS.faces[face]

		parsed = {
			scale: source.size / TEXT_METRICS.unitsPerEm,
			advances: numbers(source.advances),
			inkStarts: numbers(source.inkStarts),
			inkEnds: numbers(source.inkEnds),
			kerning: numbers(source.kerning),
		}

		faces.set(face, parsed)
	}

	return parsed
}

/**
 * A combining mark: it draws on the letter before it, so it adds no advance,
 * and the kerning of that letter is with the next letter.
 */
const MARK = /\p{M}/u

/** A character that draws nothing and adds no advance, such as a soft hyphen. */
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/u

/**
 * The index in the table of each character of `text` that adds an advance,
 * or `null` when the table does not hold a character of `text`.
 */
function drawnIndexes({ indexByPoint }: Table, text: string): number[] | null {
	const indexes: number[] = []

	for (const char of text) {
		const index = indexByPoint.get(char.codePointAt(0) ?? 0)

		// A mark or an ignorable character that the subset does not hold draws in another font.
		if (index === undefined) return null

		if (!IGNORABLE.test(char) && !MARK.test(char)) indexes.push(index)
	}

	return indexes
}

/** The cell of the kerning list of a face for the pair of `first` and `second`. */
function pairCell({ firstClasses, secondClasses }: Table, first: number, second: number): number {
	return (firstClasses[first] ?? 0) * TEXT_METRICS.secondClassCount + (secondClasses[second] ?? 0)
}

/**
 * The extent of `text` in `face`, from the table of the font that
 * `pnpm fonts` writes. The extent is the extent of the text as the browser
 * shapes it in the font of ui, with the kerning and the tabular figures of the
 * face. It does not need the DOM, so the server and the browser give the
 * same extent.
 *
 * @remarks The table holds the code points of the `basic` and `latin`
 * subsets. For text with any other code point, the browser draws in another
 * subset or in a system font, so the function gives `null`. The extent is for
 * a root font size of 16 px, and for the white space of the text as given: it
 * does not collapse a run of spaces.
 * @internal
 */
export function textExtent(text: string, face: TextFace): TextExtent | null {
	const table = getTable()

	const indexes = drawnIndexes(table, text)

	if (!indexes) return null

	const { scale, advances, inkStarts, inkEnds, kerning } = getFace(table, face)

	let pen = 0

	let inkStart = 0

	let inkEnd = 0

	indexes.forEach((index, i) => {
		if (i > 0) pen += kerning[pairCell(table, indexes[i - 1] ?? 0, index)] ?? 0

		const start = inkStarts[index] ?? 0

		const end = inkEnds[index] ?? 0

		// A glyph with no outline, such as a space, has no ink.
		if (end > start) {
			inkStart = Math.min(inkStart, pen + start)

			inkEnd = Math.max(inkEnd, pen + end)
		}

		pen += advances[index] ?? 0
	})

	return { advance: pen * scale, width: (Math.max(pen, inkEnd) - inkStart) * scale }
}

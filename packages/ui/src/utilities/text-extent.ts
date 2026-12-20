import { TEXT_METRICS } from '../fonts/text-metrics'
import { getOrCompute } from './get-or-compute'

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

/** One rule of a chained context: the glyphs before, of, and after the input. @internal */
type Context = {
	/** The glyphs before the input, from the nearest glyph back. */
	back: Set<number>[]
	input: Set<number>[]
	ahead: Set<number>[]
	/** Each substitution to apply, as the position in the input and the index of the substitution. */
	lookups: [number, number][]
}

/**
 * One substitution of the font, with the glyphs of the table. The kinds are
 * the lookup types of `GSUB` that the table holds.
 *
 * @internal
 */
type Substitution =
	/** Replaces one glyph with another. */
	| { single: Map<number, number> }
	/** Replaces a sequence of glyphs with one glyph: by the first glyph, the next glyphs, then the ligature. */
	| { ligatures: Map<number, number[][]> }
	/** Applies other substitutions where glyphs match a context. */
	| { contexts: Context[] }

/** A substitution as the table writes it. @internal */
type SubstitutionSource =
	| { single: number[] }
	| { ligatures: number[][] }
	| {
			contexts: {
				back: number[][]
				input: number[][]
				ahead: number[][]
				lookups: [number, number][]
			}[]
	  }

/** One face of the table, as numbers. @internal */
type FaceTable = {
	scale: number
	/** The substitutions that the face applies, in the order that HarfBuzz applies them. */
	substitutions: Substitution[]
	advances: number[]
	inkStarts: number[]
	inkEnds: number[]
	kerning: number[]
}

/** The table as numbers: each list of the module is a string, so each list parses once, on first use. @internal */
type Table = {
	glyphByPoint: Map<number, number>
	substitutions: Substitution[]
	firstClasses: number[]
	secondClasses: number[]
	faces: Map<TextFace, FaceTable>
}

let table: Table | undefined

/** The numbers of a list of the table. */
function numbers(list: string): number[] {
	return list === '' ? [] : list.split(',').map(Number)
}

/** The glyph of each code point, from the ranges of the table and the glyph list. */
function pointGlyphs(ranges: string, glyphs: number[]): Map<number, number> {
	const glyphByPoint = new Map<number, number>()

	for (const range of ranges.split(',')) {
		const [first = '', last = first] = range.split('-')

		for (let point = Number.parseInt(first, 16); point <= Number.parseInt(last, 16); point++) {
			glyphByPoint.set(point, glyphs[glyphByPoint.size] ?? 0)
		}
	}

	return glyphByPoint
}

/** A substitution of the table, with a map or a set for each lookup by glyph. */
function toSubstitution(source: SubstitutionSource): Substitution {
	if ('single' in source) {
		const single = new Map<number, number>()

		for (let i = 0; i < source.single.length; i += 2) {
			single.set(source.single[i] ?? 0, source.single[i + 1] ?? 0)
		}

		return { single }
	}

	if ('ligatures' in source) {
		const ligatures = new Map<number, number[][]>()

		for (const [first = 0, ...rest] of source.ligatures) {
			ligatures.set(first, [...(ligatures.get(first) ?? []), rest])
		}

		return { ligatures }
	}

	const sets = (glyphs: number[][]) => glyphs.map((list) => new Set(list))

	return {
		contexts: source.contexts.map(({ back, input, ahead, lookups }) => ({
			back: sets(back),
			input: sets(input),
			ahead: sets(ahead),
			lookups,
		})),
	}
}

/** The table, parsed on first use. */
function getTable(): Table {
	table ??= {
		glyphByPoint: pointGlyphs(TEXT_METRICS.codePoints, numbers(TEXT_METRICS.glyphs)),
		substitutions: (JSON.parse(TEXT_METRICS.substitutions) as SubstitutionSource[]).map(
			toSubstitution,
		),
		firstClasses: numbers(TEXT_METRICS.firstClasses),
		secondClasses: numbers(TEXT_METRICS.secondClasses),
		faces: new Map(),
	}

	return table
}

/** The table of `face`, parsed on first use. */
function getFace({ faces, substitutions }: Table, face: TextFace): FaceTable {
	let parsed = faces.get(face)

	if (!parsed) {
		const source = TEXT_METRICS.faces[face]

		parsed = {
			scale: source.size / TEXT_METRICS.unitsPerEm,
			substitutions: numbers(source.substitutions).flatMap((index) => substitutions[index] ?? []),
			advances: numbers(source.advances),
			inkStarts: numbers(source.inkStarts),
			inkEnds: numbers(source.inkEnds),
			kerning: numbers(source.kerning),
		}

		faces.set(face, parsed)
	}

	return parsed
}

/** A character that draws nothing and adds no advance, such as a soft hyphen. */
const IGNORABLE = /\p{Default_Ignorable_Code_Point}/u

/** A combining mark, which draws on the letter before it. */
const MARK = /\p{M}/u

/**
 * The letter that `letter` and the combining `mark` make, with its glyph, or
 * `null` when the table does not hold one letter for the pair. HarfBuzz
 * composes the pair into one glyph where the font holds that glyph.
 */
function composedLetter({ glyphByPoint }: Table, letter: string, mark: string) {
	const composed = (letter + mark).normalize('NFC')

	const glyph = glyphByPoint.get(composed.codePointAt(0) ?? 0)

	return letter && [...composed].length === 1 && glyph !== undefined ? { composed, glyph } : null
}

/**
 * The glyph of each character of `text` that draws, or `null` when the table
 * cannot give the glyphs of `text`. HarfBuzz skips an ignorable character
 * when it matches a substitution, so the list leaves it out.
 */
function textGlyphs(table: Table, text: string): number[] | null {
	const glyphs: number[] = []

	let letter = ''

	for (const char of text) {
		const glyph = table.glyphByPoint.get(char.codePointAt(0) ?? 0)

		// A character that the subset does not hold draws in another font.
		if (glyph === undefined) return null

		if (IGNORABLE.test(char)) continue

		if (MARK.test(char)) {
			// The font applies rules to a mark that does not compose, and the table does not hold them.
			const composed = composedLetter(table, letter, char)

			if (!composed) return null

			letter = composed.composed

			glyphs[glyphs.length - 1] = composed.glyph
		} else {
			letter = char

			glyphs.push(glyph)
		}
	}

	return glyphs
}

/** Whether the glyphs at `at` match the input of `context`, and the glyphs around it match its context. */
function inContext(
	{ back, input, ahead }: Context,
	glyphs: readonly number[],
	at: number,
): boolean {
	return (
		back.every((set, k) => set.has(glyphs[at - 1 - k] ?? -1)) &&
		input.every((set, k) => set.has(glyphs[at + k] ?? -1)) &&
		ahead.every((set, k) => set.has(glyphs[at + input.length + k] ?? -1))
	)
}

/**
 * Applies `substitution` to the glyph at `at`, as HarfBuzz does, and returns
 * the number of glyphs to step past.
 */
function substituteAt(
	substitutions: readonly Substitution[],
	substitution: Substitution,
	glyphs: number[],
	at: number,
): number {
	const glyph = glyphs[at] ?? 0

	if ('single' in substitution) {
		glyphs[at] = substitution.single.get(glyph) ?? glyph

		return 1
	}

	if ('ligatures' in substitution) {
		// The first ligature of the font that matches wins, as HarfBuzz reads them in order.
		const match = substitution.ligatures
			.get(glyph)
			?.find((sequence) => sequence.slice(0, -1).every((next, k) => glyphs[at + 1 + k] === next))

		if (match) glyphs.splice(at, match.length, match.at(-1) ?? glyph)

		return 1
	}

	const context = substitution.contexts.find((rule) => inContext(rule, glyphs, at))

	if (!context) return 1

	for (const [position, lookup] of context.lookups) {
		const nested = substitutions[lookup]

		if (nested) substituteAt(substitutions, nested, glyphs, at + position)
	}

	return context.input.length
}

/** Applies each substitution of `face` to `glyphs`, in order, from the first glyph to the last. */
function substitute(
	{ substitutions }: Table,
	{ substitutions: applied }: FaceTable,
	glyphs: number[],
) {
	for (const substitution of applied) {
		for (let at = 0; at < glyphs.length; ) {
			at += substituteAt(substitutions, substitution, glyphs, at)
		}
	}
}

/** The cell of the kerning list of a face for the pair of `first` and `second`. */
function pairCell({ firstClasses, secondClasses }: Table, first: number, second: number): number {
	return (firstClasses[first] ?? 0) * TEXT_METRICS.secondClassCount + (secondClasses[second] ?? 0)
}

/** The most extents of one face that {@link textExtent} keeps. Past it, the face starts again. */
const EXTENT_LIMIT = 4096

/** The extents that {@link textExtent} found, by face and then by text. */
const extents = new Map<TextFace, Map<string, TextExtent | null>>()

/**
 * The extent of `text` in `face`, from the table of the font that
 * `pnpm fonts` writes. The extent is the extent of the text as the browser
 * shapes it in the font of ui. It has the ligatures, the contextual glyphs,
 * the kerning, and the tabular figures of the face. It does not need the DOM,
 * so the server and the browser give the same extent.
 *
 * @remarks The table holds the code points of the `basic` and `latin`
 * subsets. For text with any other code point, the browser draws in another
 * subset or in a system font, so the function gives `null`. A combining mark
 * makes one letter with the letter before it, as HarfBuzz composes them. For a
 * mark that makes no letter of the table, the function gives `null`. The
 * extent is for a root font size of 16 px, and for the white space of the text
 * as given: it does not collapse a run of spaces. The function keeps each
 * extent that it finds, so a chart that measures the same label at each width
 * of its step search shapes the label one time.
 * @internal
 */
export function textExtent(text: string, face: TextFace): Readonly<TextExtent> | null {
	const byText = getOrCompute(extents, face, () => new Map<string, TextExtent | null>())

	return getOrCompute(byText, text, () => {
		// A chart with live data can give a new label at each update.
		if (byText.size >= EXTENT_LIMIT) byText.clear()

		return shapedExtent(text, face)
	})
}

/** The extent of `text` in `face`, shaped from the table ({@link textExtent}). */
function shapedExtent(text: string, face: TextFace): TextExtent | null {
	const table = getTable()

	const glyphs = textGlyphs(table, text)

	if (!glyphs) return null

	const faceTable = getFace(table, face)

	substitute(table, faceTable, glyphs)

	const { scale, advances, inkStarts, inkEnds, kerning } = faceTable

	let pen = 0

	let inkStart = 0

	let inkEnd = 0

	let prev: number | undefined

	for (const glyph of glyphs) {
		if (prev !== undefined) pen += kerning[pairCell(table, prev, glyph)] ?? 0

		const start = inkStarts[glyph] ?? 0

		const end = inkEnds[glyph] ?? 0

		// A glyph with no outline, such as a space, has no ink.
		if (end > start) {
			inkStart = Math.min(inkStart, pen + start)

			inkEnd = Math.max(inkEnd, pen + end)
		}

		pen += advances[glyph] ?? 0

		prev = glyph
	}

	return { advance: pen * scale, width: (Math.max(pen, inkEnd) - inkStart) * scale }
}

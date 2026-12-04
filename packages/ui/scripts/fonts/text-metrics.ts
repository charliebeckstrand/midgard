/**
 * Writes the table of text widths of the sans family, `src/fonts/text-metrics.ts`.
 *
 * `build.ts` runs this script with the code points of the `basic` and `latin`
 * subsets of the sans family in one font (`textSubset`), which are the faces
 * that the browser uses for latin text. HarfBuzz shapes the text in the
 * browser too, so a width that HarfBuzz gives here is the width of the drawn
 * text. The browser shapes each face apart, so a pair of code points kerns
 * only when one face holds both. `fonts-boundary.test.ts` compares the table with the output of
 * this script.
 *
 * The table has one face for each size and weight in {@link TEXT_FACES}. A face
 * holds, for each code point of the subset, its advance and the left and right
 * edges of its ink. It also holds the kerning of each pair of code points. The
 * kerning of the font is by class, so the table keeps a class of each code
 * point on each side of a pair, and one value for each pair of classes.
 *
 * The browser sets the optical size from the font size in pixels, so the table
 * shapes each face at an optical size equal to its size. Each face sets
 * tabular figures (`tnum`), as each text that a chart measures does.
 */

import { Blob, Face, Feature, Font, Buffer as GlyphBuffer, shape, Variation } from 'harfbuzzjs'

/**
 * The size, in pixels, and the weight of one face of the table. A face has
 * tabular figures, unless `proportional` is set.
 */
export type TextFaceSpec = { size: number; weight: number; proportional?: boolean }

/**
 * The faces of the table, by name. A name is the size utility of Tailwind and
 * the weight utility, as `xs-semibold` is for `text-xs font-semibold`. A face
 * with proportional figures adds the figure utility, as
 * `sm-semibold-proportional` is for `text-sm font-semibold proportional-nums`.
 * The size in pixels is for a root font size of 16 px.
 */
export const TEXT_FACES = {
	sm: { size: 14, weight: 400 },
	'sm-medium': { size: 14, weight: 500 },
	'sm-semibold-proportional': { size: 14, weight: 600, proportional: true },
	'xs-medium': { size: 12, weight: 500 },
	'xs-semibold': { size: 12, weight: 600 },
} satisfies Record<string, TextFaceSpec>

/**
 * The features that a face with tabular figures applies besides the defaults
 * of HarfBuzz. The font has proportional figures by default, and `tnum` also
 * widens the space.
 */
const TABULAR_FEATURES = ['tnum']

/** The features that a face of `spec` applies besides the defaults of HarfBuzz. */
export function faceFeatures({ proportional = false }: TextFaceSpec): string[] {
	return proportional ? [] : TABULAR_FEATURES
}

/** A font of the subset at the size and the weight of `spec`. */
function faceFont(face: Face, { size, weight }: TextFaceSpec): Font {
	const font = new Font(face)

	font.setVariations([new Variation('wght', weight), new Variation('opsz', size)])

	return font
}

/** The glyphs of `text` in `font` with `features`, with their positions, in font units. */
function shaped(font: Font, text: string, features: readonly string[]) {
	const buffer = new GlyphBuffer()

	buffer.addText(text)

	buffer.guessSegmentProperties()

	shape(
		font,
		buffer,
		features.map((tag) => new Feature(tag)),
	)

	return buffer.getGlyphInfosAndPositions()
}

/** The advance of `text` in `font` with `features`, in font units. */
function advance(font: Font, text: string, features: readonly string[]): number {
	return shaped(font, text, features).reduce((sum, glyph) => sum + (glyph.xAdvance ?? 0), 0)
}

/**
 * The kerning of each pair of code points, in font units, with the first code
 * point as the row. A pair that no one face holds does not kern.
 */
function pairKerning(
	font: Font,
	features: readonly string[],
	codePoints: readonly number[],
	advances: readonly number[],
	faceCodePoints: readonly ReadonlySet<number>[],
) {
	return codePoints.map((first, i) =>
		codePoints.map((second, j) => {
			if (!faceCodePoints.some((held) => held.has(first) && held.has(second))) return 0

			return (
				advance(font, String.fromCodePoint(first, second), features) -
				(advances[i] ?? 0) -
				(advances[j] ?? 0)
			)
		}),
	)
}

/** One face of the table, before the kerning goes into classes. */
type FaceRows = {
	advances: number[]
	inkStarts: number[]
	inkEnds: number[]
	kerning: number[][]
}

/** The advance, the ink, and the pair kerning of each code point in one face. */
function faceRows(
	face: Face,
	spec: TextFaceSpec,
	codePoints: readonly number[],
	faceCodePoints: readonly ReadonlySet<number>[],
): FaceRows {
	const font = faceFont(face, spec)

	const features = faceFeatures(spec)

	const glyphs = codePoints.map((point) => shaped(font, String.fromCodePoint(point), features)[0])

	const advances = glyphs.map((glyph) => glyph?.xAdvance ?? 0)

	// A glyph with no outline, such as a space, has no ink.
	const extents = glyphs.map((glyph) => (glyph ? font.glyphExtents(glyph.codepoint) : undefined))

	const inked = extents.map((extent) => (extent && extent.width > 0 ? extent : undefined))

	return {
		advances,
		inkStarts: inked.map((extent) => (extent ? Math.floor(extent.xBearing) : 0)),
		inkEnds: inked.map((extent) => (extent ? Math.ceil(extent.xBearing + extent.width) : 0)),
		kerning: pairKerning(font, features, codePoints, advances, faceCodePoints),
	}
}

/**
 * The class of each code point on one side of a pair: two code points share a
 * class when they kern the same with each code point in each face.
 */
function kerningClasses(keys: readonly string[]) {
	const classes = [...new Set(keys)]

	return { count: classes.length, byPoint: keys.map((key) => classes.indexOf(key)) }
}

/** Writes a list of integers as one string, so the formatter keeps the table on one line. */
function list(values: readonly number[]): string {
	return `'${values.map((value) => Math.round(value)).join(',')}'`
}

/** Writes `name` as a key of an object, with quotes only where it needs them, as Biome does. */
function propertyKey(name: string): string {
	return /^[A-Za-z_$][\w$]*$/.test(name) ? name : `'${name}'`
}

/** Writes the code points as hexadecimal ranges, `20-7E,A0-FF`. */
function pointRanges(codePoints: readonly number[]): string {
	const spans: { first: number; last: number }[] = []

	for (const point of codePoints) {
		const span = spans.at(-1)

		if (span && point === span.last + 1) span.last = point
		else spans.push({ first: point, last: point })
	}

	const hex = (point: number) => point.toString(16).toUpperCase()

	return spans
		.map(({ first, last }) => (first === last ? hex(first) : `${hex(first)}-${hex(last)}`))
		.join(',')
}

/**
 * Returns the text of `src/fonts/text-metrics.ts` from the bytes of the `basic`
 * and `latin` subsets of the sans family, as an SFNT file.
 *
 * @param faceCodePoints - The code points of each face that the browser loads
 * for the text: the `basic` and the `latin` subsets.
 */
export function textMetrics(
	sfnt: Uint8Array,
	faceCodePoints: readonly ReadonlySet<number>[],
): string {
	const face = new Face(new Blob(sfnt))

	// The control characters draw nothing, so text never measures them.
	const codePoints = [...face.collectUnicodes()]
		.filter((point) => point >= 0x20)
		.sort((a, b) => a - b)

	const faces = Object.entries(TEXT_FACES).map(
		([name, spec]) => [name, spec, faceRows(face, spec, codePoints, faceCodePoints)] as const,
	)

	const firsts = kerningClasses(
		codePoints.map((_, i) => faces.map(([, , rows]) => rows.kerning[i]?.join(',')).join('|')),
	)

	const seconds = kerningClasses(
		codePoints.map((_, j) =>
			faces.map(([, , rows]) => rows.kerning.map((row) => row[j]).join(',')).join('|'),
		),
	)

	// One row for each class of the first code point, one column for each class of the second.
	const classKerning = (kerning: number[][]) =>
		Array.from({ length: firsts.count }, (_, first) => {
			const row = kerning[firsts.byPoint.indexOf(first)] ?? []

			return Array.from(
				{ length: seconds.count },
				(_, second) => row[seconds.byPoint.indexOf(second)] ?? 0,
			)
		}).flat()

	const faceEntries = faces.map(
		([name, { size, weight }, rows]) =>
			`${propertyKey(name)}: { size: ${size}, weight: ${weight}, advances: ${list(rows.advances)}, inkStarts: ${list(rows.inkStarts)}, inkEnds: ${list(rows.inkEnds)}, kerning: ${list(classKerning(rows.kerning))}, },`,
	)

	return [
		'/* Do not edit. `pnpm fonts` (`scripts/fonts/text-metrics.ts`) writes this file from the basic and latin subsets of the sans family. */',
		'',
		'/**',
		' * The widths of text in the faces of the sans family, in font units. Read',
		' * them through `utilities/text-extent.ts`.',
		' *',
		' * @internal',
		' */',
		'export const TEXT_METRICS = {',
		`unitsPerEm: ${face.upem},`,
		`codePoints: '${pointRanges(codePoints)}',`,
		`firstClasses: ${list(firsts.byPoint)},`,
		`secondClasses: ${list(seconds.byPoint)},`,
		`secondClassCount: ${seconds.count},`,
		'faces: {',
		...faceEntries,
		'},',
		'} as const',
		'',
	].join('\n')
}

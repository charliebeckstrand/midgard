/**
 * Writes the table of text widths of the sans family, `src/fonts/text-metrics.ts`.
 *
 * `build.ts` runs this script with the code points of the `basic` and `latin`
 * subsets of the sans family in one font (`textSubset`), which are the faces
 * that the browser uses for latin text. HarfBuzz shapes the text
 * in the browser too, so a width that HarfBuzz gives here is the width of the
 * drawn text. `fonts-boundary.test.ts` compares the table with the output of
 * this script.
 *
 * The table holds glyphs, not characters, because the font replaces some
 * glyphs before it measures them. A ligature replaces `ffi` with one glyph,
 * and the font gives a raised colon between two figures. A table of character
 * pairs cannot hold a rule that reads three characters or more. Thus the table
 * holds the substitutions of the font ({@link SUBSTITUTIONS}).
 * `utilities/text-extent.ts` applies them before it measures.
 *
 * The table has one face for each size and weight in {@link TEXT_FACES}. A face
 * holds, for each glyph, its advance and the left and right edges of its ink.
 * It also holds the kerning of each pair of glyphs. The kerning of the font is
 * by class, so the table keeps a class of each glyph on each side of a pair,
 * and one value for each pair of classes.
 *
 * The browser sets the optical size from the font size in pixels, so the table
 * shapes each face at an optical size equal to its size. A face sets tabular
 * figures (`tnum`) unless it asks for proportional figures.
 */

import { create } from 'fontkitten'
import {
	Blob,
	Face,
	Feature,
	Font,
	FontFuncs,
	Buffer as GlyphBuffer,
	Variation,
	shape,
} from 'harfbuzzjs'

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
	'sm-semibold': { size: 14, weight: 600 },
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

/**
 * The features of the font that replace glyphs in each face, besides the
 * features of the face ({@link faceFeatures}). The browser applies them to
 * latin text by default.
 */
const SUBSTITUTIONS = ['liga', 'calt']

/**
 * The features of `GSUB` that HarfBuzz applies by default, and that the table
 * does not hold. `ccmp` replaces a letter only before a combining mark that
 * does not compose with it, and `textExtent` gives no extent for such text.
 * `locl` is for languages that the default language system does not hold.
 */
const UNHELD_DEFAULTS = ['ccmp', 'locl']

/** The features of `GSUB` that HarfBuzz applies to latin text by default. */
const DEFAULT_SUBSTITUTIONS = ['rvrn', 'ccmp', 'locl', 'rlig', 'calt', 'clig', 'liga', 'rclt']

/** The feature index of a language system that has no required feature. */
const NO_REQUIRED_FEATURE = 0xffff

/** A coverage table of the font: a list of glyphs, or ranges of glyphs. */
type Coverage = {
	glyphs?: number[]
	rangeRecords?: { start: number; end: number }[]
}

/** A list of the font that fontkitten reads only when the script asks for an item. */
type LazyList<T> = { length: number; get(index: number): T; toArray(): T[] }

/** A subtable of a lookup of the font, with the fields of the formats that the table can hold. */
type Subtable = {
	version: number
	coverage: Coverage
	deltaGlyphID?: number
	substitute?: LazyList<number>
	ligatureSets?: LazyList<{ glyph: number; components: number[] }[]>
	backtrackCoverage?: Coverage[]
	inputCoverage?: Coverage[]
	lookaheadCoverage?: Coverage[]
	lookupRecords?: { sequenceIndex: number; lookupListIndex: number }[]
}

/** A lookup of the font. */
type Lookup = {
	lookupType: number
	flags: { markAttachmentType: number; flags: Record<string, boolean> }
	subTables: Subtable[]
}

/** The `GSUB` table of the font, as fontkitten reads it. */
type Gsub = {
	scriptList: {
		tag: string
		script: { defaultLangSys: { reqFeatureIndex: number; featureIndexes: number[] } }
	}[]
	featureList: { tag: string; feature: { lookupListIndexes: number[] } }[]
	lookupList: LazyList<Lookup>
}

/** The lookup types of `GSUB` that the table holds. */
const SINGLE = 1

const LIGATURE = 4

const CHAINED_CONTEXT = 6

/** One substitution of the table, with glyphs of the font. The kinds are the lookup types of `GSUB`. */
type Substitution =
	/** Replaces one glyph with another. */
	| { single: Map<number, number> }
	/** Replaces a sequence of glyphs with one glyph: each entry is the sequence, then the glyph. */
	| { ligatures: number[][] }
	/** Applies other substitutions where glyphs match a context. */
	| { contexts: Context[] }

/** One rule of a chained context, with the glyphs before, of, and after the input. */
type Context = {
	/** The glyphs before the input, from the nearest glyph back. */
	back: number[][]
	input: number[][]
	ahead: number[][]
	/** Each substitution to apply, as the position in the input and the index of the substitution. */
	lookups: [number, number][]
}

/** The glyphs of a coverage table. */
function coverageGlyphs({ glyphs, rangeRecords = [] }: Coverage): number[] {
	return (
		glyphs ??
		rangeRecords.flatMap(({ start, end }) =>
			Array.from({ length: end - start + 1 }, (_, i) => start + i),
		)
	)
}

/** Fails when a lookup of the font is of a kind that the table cannot hold. */
function unsupported(index: number, reason: string): never {
	throw new Error(
		`Lookup ${index} of GSUB ${reason}. Make the table of text widths hold it, or the widths are wrong.`,
	)
}

/** The substitution of lookup `index` of the font. */
function readLookup(gsub: Gsub, index: number): Substitution {
	const { lookupType, flags, subTables } = gsub.lookupList.get(index)

	// A flag makes a lookup skip some glyphs, and the table does not hold skipped glyphs.
	if (flags.markAttachmentType !== 0 || Object.values(flags.flags).some(Boolean)) {
		unsupported(index, 'skips glyphs')
	}

	if (lookupType === SINGLE) {
		const single = new Map<number, number>()

		for (const { coverage, deltaGlyphID, substitute } of subTables) {
			coverageGlyphs(coverage).forEach((glyph, i) => {
				// Format 1 adds a delta to each glyph, and format 2 lists each substitute.
				const to = deltaGlyphID === undefined ? substitute?.get(i) : glyph + deltaGlyphID

				if (to !== undefined && !single.has(glyph)) single.set(glyph, to)
			})
		}

		return { single }
	}

	if (lookupType === LIGATURE) {
		return {
			ligatures: subTables.flatMap(({ coverage, ligatureSets }) => {
				const firsts = coverageGlyphs(coverage)

				return (ligatureSets?.toArray() ?? []).flatMap((set, i) =>
					set.map(({ glyph, components }) => [firsts[i] ?? 0, ...components, glyph]),
				)
			}),
		}
	}

	if (lookupType === CHAINED_CONTEXT) {
		return {
			contexts: subTables.map((subtable) => {
				const { backtrackCoverage, inputCoverage, lookaheadCoverage, lookupRecords } = subtable

				if (subtable.version !== 3 || !backtrackCoverage || !inputCoverage || !lookaheadCoverage) {
					unsupported(index, 'has a chained context that is not of format 3')
				}

				return {
					back: backtrackCoverage.map(coverageGlyphs),
					input: inputCoverage.map(coverageGlyphs),
					ahead: lookaheadCoverage.map(coverageGlyphs),
					lookups: (lookupRecords ?? []).map(
						({ sequenceIndex, lookupListIndex }) =>
							[sequenceIndex, lookupListIndex] as [number, number],
					),
				}
			}),
		}
	}

	return unsupported(index, `is of type ${lookupType}`)
}

/**
 * The lookups of the font that each feature of `features` applies, by the tag
 * of the feature. The function fails when the font has a default feature that
 * the table does not hold, because the browser applies it.
 */
function featureLookups(gsub: Gsub, features: readonly string[]) {
	const script = gsub.scriptList.find(({ tag }) => tag === 'latn') ?? gsub.scriptList[0]

	const langSys = script?.script.defaultLangSys

	if (langSys && langSys.reqFeatureIndex !== NO_REQUIRED_FEATURE) {
		throw new Error('GSUB has a required feature. Make the table of text widths hold it.')
	}

	const lookupsByFeature = new Map<string, number[]>()

	for (const index of langSys?.featureIndexes ?? []) {
		const { tag = '', feature } = gsub.featureList[index] ?? {}

		if (DEFAULT_SUBSTITUTIONS.includes(tag) && ![...features, ...UNHELD_DEFAULTS].includes(tag)) {
			throw new Error(`GSUB has the default feature ${tag}. Make the table of text widths hold it.`)
		}

		if (feature && features.includes(tag)) {
			lookupsByFeature.set(tag, [
				...(lookupsByFeature.get(tag) ?? []),
				...feature.lookupListIndexes,
			])
		}
	}

	return lookupsByFeature
}

/**
 * The substitution of each lookup of `indexes`, by the index of the lookup.
 * The map also holds each substitution that a chained context applies.
 */
function readSubstitutions(gsub: Gsub, indexes: Iterable<number>) {
	const substitutions = new Map<number, Substitution>()

	for (const index of indexes) {
		const substitution = readLookup(gsub, index)

		substitutions.set(index, substitution)

		const contexts = 'contexts' in substitution ? substitution.contexts : []

		for (const [, nested] of contexts.flatMap(({ lookups }) => lookups)) {
			const applied = readLookup(gsub, nested)

			// `textExtent` steps past the input of a context, so a nested lookup must keep the count of glyphs.
			if (!('single' in applied))
				unsupported(nested, 'is in a chained context, but it is not single')

			substitutions.set(nested, applied)
		}
	}

	return substitutions
}

/** The glyphs that `substitution` gives from the glyphs of `reached`. */
function givenGlyphs(substitution: Substitution, reached: ReadonlySet<number>): number[] {
	if ('single' in substitution) {
		return [...substitution.single].flatMap(([from, to]) => (reached.has(from) ? [to] : []))
	}

	if ('ligatures' in substitution) {
		return substitution.ligatures.flatMap((sequence) =>
			sequence.slice(0, -1).every((glyph) => reached.has(glyph)) ? sequence.slice(-1) : [],
		)
	}

	// A chained context gives only the glyphs of the substitutions that it applies.
	return []
}

/**
 * The glyphs that `substitutions` can give from `glyphs`, with `glyphs`. The
 * list ignores the context of a substitution, so it can hold a glyph that no
 * text gives. Such a glyph only makes the table larger.
 */
function reachableGlyphs(substitutions: readonly Substitution[], glyphs: readonly number[]) {
	const reached = new Set(glyphs)

	for (let size = 0; size !== reached.size; ) {
		size = reached.size

		for (const substitution of substitutions) {
			for (const glyph of givenGlyphs(substitution, reached)) reached.add(glyph)
		}
	}

	return [...reached]
}

/** A font of the subset at the size and the weight of `spec`. */
function faceFont(face: Face, { size, weight }: TextFaceSpec): Font {
	const font = new Font(face)

	font.setVariations([new Variation('wght', weight), new Variation('opsz', size)])

	return font
}

/** The first code point of the private range that {@link glyphAdvance} reads as a glyph of the font. */
const GLYPH_BASE = 0xf0000

/**
 * A function that gives the advance of a sequence of glyphs of `font`, in
 * font units. It turns off each feature of `substitutions` so that the font
 * measures the glyphs as they are.
 */
function glyphAdvance(font: Font, substitutions: readonly string[]) {
	const glyphFont = font.subFont()

	const funcs = new FontFuncs()

	funcs.setNominalGlyphFunc((_, point) => (point >= GLYPH_BASE ? point - GLYPH_BASE : undefined))

	glyphFont.setFuncs(funcs)

	const features = substitutions.map((tag) => new Feature(tag, 0))

	const buffer = new GlyphBuffer()

	return (glyphs: readonly number[]) => {
		buffer.reset()

		buffer.addCodePoints(glyphs.map((glyph) => glyph + GLYPH_BASE))

		buffer.setScript('Latn')

		buffer.guessSegmentProperties()

		shape(glyphFont, buffer, features)

		return buffer.getGlyphPositions().reduce((sum, glyph) => sum + glyph.xAdvance, 0)
	}
}

/** One face of the table, before the kerning goes into classes. */
type FaceRows = {
	advances: number[]
	inkStarts: number[]
	inkEnds: number[]
	kerning: number[][]
}

/** The advance, the ink, and the pair kerning of each glyph of `glyphs` in one face. */
function faceRows(
	face: Face,
	spec: TextFaceSpec,
	glyphs: readonly number[],
	substitutions: readonly string[],
): FaceRows {
	const font = faceFont(face, spec)

	const advance = glyphAdvance(font, substitutions)

	const advances = glyphs.map((glyph) => advance([glyph]))

	// A glyph with no outline, such as a space, has no ink.
	const inked = glyphs.map((glyph) => {
		const extent = font.glyphExtents(glyph)

		return extent && extent.width > 0 ? extent : undefined
	})

	return {
		advances,
		inkStarts: inked.map((extent) => (extent ? Math.floor(extent.xBearing) : 0)),
		inkEnds: inked.map((extent) => (extent ? Math.ceil(extent.xBearing + extent.width) : 0)),
		kerning: glyphs.map((first, i) =>
			glyphs.map((second, j) => advance([first, second]) - (advances[i] ?? 0) - (advances[j] ?? 0)),
		),
	}
}

/**
 * The class of each glyph on one side of a pair: two glyphs share a class when
 * they kern the same with each glyph in each face.
 */
function kerningClasses(keys: readonly string[]) {
	const classes = [...new Set(keys)]

	return { count: classes.length, byGlyph: keys.map((key) => classes.indexOf(key)) }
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
 * Writes the substitutions as JSON. The JSON has the glyphs of the table and
 * the indexes of the list in place of the glyphs and the lookups of the font.
 * A glyph that is not in the table drops out, because no text gives it.
 */
function substitutionsJson(
	substitutions: readonly Substitution[],
	tableGlyph: Map<number, number>,
	tableLookup: Map<number, number>,
): string {
	const glyphList = (glyphs: readonly number[]) =>
		glyphs.flatMap((glyph) => tableGlyph.get(glyph) ?? [])

	const entries = substitutions.map((substitution) => {
		if ('single' in substitution) {
			// A pair drops out as one, so that each later pair keeps its place in the list.
			const pairs = [...substitution.single].filter(([from]) => tableGlyph.has(from))

			return { single: glyphList(pairs.flat()) }
		}

		if ('ligatures' in substitution) {
			return {
				ligatures: substitution.ligatures
					.filter((sequence) => sequence.every((glyph) => tableGlyph.has(glyph)))
					.map(glyphList),
			}
		}

		return {
			contexts: substitution.contexts.map(({ back, input, ahead, lookups }) => ({
				back: back.map(glyphList),
				input: input.map(glyphList),
				ahead: ahead.map(glyphList),
				lookups: lookups.map(([position, lookup]) => [position, tableLookup.get(lookup) ?? 0]),
			})),
		}
	})

	return `'${JSON.stringify(entries)}'`
}

/**
 * Returns the text of `src/fonts/text-metrics.ts` from the bytes of the `basic`
 * and `latin` subsets of the sans family, as an SFNT file.
 */
export function textMetrics(sfnt: Uint8Array): string {
	const face = new Face(new Blob(sfnt))

	const font = create(Buffer.from(sfnt))

	if (font.isCollection) throw new Error('The subset is a font collection, not one font.')

	// fontkitten reads the `GSUB` table, but it gives the table no type.
	const gsub = (font as unknown as { GSUB: Gsub }).GSUB

	const faceSpecs = Object.entries(TEXT_FACES) as [string, TextFaceSpec][]

	const features = [...SUBSTITUTIONS, ...faceSpecs.flatMap(([, spec]) => faceFeatures(spec))]

	const lookupsByFeature = featureLookups(gsub, features)

	const substitutions = readSubstitutions(gsub, new Set([...lookupsByFeature.values()].flat()))

	// The control characters draw nothing, so text never measures them.
	const codePoints = [...face.collectUnicodes()]
		.filter((point) => point >= 0x20)
		.sort((a, b) => a - b)

	const pointGlyphs = codePoints.map((point) => font.glyphForCodePoint(point).id)

	// The glyphs of the code points come first, in the order of the code points.
	const glyphs = [
		...new Set([
			...pointGlyphs,
			...reachableGlyphs([...substitutions.values()], pointGlyphs).sort((a, b) => a - b),
		]),
	]

	const tableGlyph = new Map(glyphs.map((glyph, index) => [glyph, index]))

	// HarfBuzz applies the lookups of each feature in the order of the lookups of the font.
	const lookups = [...substitutions].sort(([a], [b]) => a - b)

	const tableLookup = new Map(lookups.map(([lookup], index) => [lookup, index]))

	const gsubFeatures = [...new Set(gsub.featureList.map(({ tag }) => tag))]

	// Faces with the same size and weight share measurements. The choice of
	// figures changes the substitutions, which faceLookups reads for each face.
	const rowsBySizeAndWeight = new Map<string, FaceRows>()

	const faces = faceSpecs.map(([name, spec]) => {
		const key = `${spec.size}:${spec.weight}`

		const rows = rowsBySizeAndWeight.get(key) ?? faceRows(face, spec, glyphs, gsubFeatures)

		rowsBySizeAndWeight.set(key, rows)

		return [name, spec, rows] as const
	})

	const firsts = kerningClasses(
		glyphs.map((_, i) => faces.map(([, , rows]) => rows.kerning[i]?.join(',')).join('|')),
	)

	const seconds = kerningClasses(
		glyphs.map((_, j) =>
			faces.map(([, , rows]) => rows.kerning.map((row) => row[j]).join(',')).join('|'),
		),
	)

	// One row for each class of the first glyph, one column for each class of the second.
	const classKerning = (kerning: number[][]) =>
		Array.from({ length: firsts.count }, (_, first) => {
			const row = kerning[firsts.byGlyph.indexOf(first)] ?? []

			return Array.from(
				{ length: seconds.count },
				(_, second) => row[seconds.byGlyph.indexOf(second)] ?? 0,
			)
		}).flat()

	const faceLookups = (spec: TextFaceSpec) =>
		[...SUBSTITUTIONS, ...faceFeatures(spec)]
			.flatMap((feature) => lookupsByFeature.get(feature) ?? [])
			.flatMap((lookup) => tableLookup.get(lookup) ?? [])
			.sort((a, b) => a - b)

	const faceEntries = faces.map(
		([name, spec, rows]) =>
			`${propertyKey(name)}: { size: ${spec.size}, weight: ${spec.weight}, substitutions: ${list([...new Set(faceLookups(spec))])}, advances: ${list(rows.advances)}, inkStarts: ${list(rows.inkStarts)}, inkEnds: ${list(rows.inkEnds)}, kerning: ${list(classKerning(rows.kerning))}, },`,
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
		`glyphs: ${list(pointGlyphs.map((glyph) => tableGlyph.get(glyph) ?? 0))},`,
		`substitutions: ${substitutionsJson(
			lookups.map(([, substitution]) => substitution),
			tableGlyph,
			tableLookup,
		)},`,
		`firstClasses: ${list(firsts.byGlyph)},`,
		`secondClasses: ${list(seconds.byGlyph)},`,
		`secondClassCount: ${seconds.count},`,
		'faces: {',
		...faceEntries,
		'},',
		'} as const',
		'',
	].join('\n')
}
